"""Video bài học trên Cloudflare R2 (docs/course.md#video-trên-r2).

R2 có API tương thích S3. App chỉ cần một việc: ký URL GET có hạn (presigned) cho file `.mp4` của bài, để trình duyệt
tải thẳng từ R2 mà không tốn băng thông ra của VM. Bucket để private; route `/api/courses/.../video.mp4` vẫn kiểm tra
đăng nhập rồi mới chuyển hướng tới URL có chữ ký. Script `scripts/upload_course_video.py` dùng thêm HEAD và PUT.

Chữ ký AWS Signature Version 4 viết bằng thư viện chuẩn (không thêm boto3 vào image), test bằng ví dụ chuẩn của AWS.
Không hàm nào in hay trả về khóa bí mật.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

REGION = "auto"             # R2 nhận region "auto"
SERVICE = "s3"
URL_TTL_S = 6 * 3600        # URL video hết hạn sau 6 giờ: đủ cho một buổi học, trình duyệt xin lại mỗi lần mở bài
UNSIGNED = "UNSIGNED-PAYLOAD"
EMPTY_SHA256 = hashlib.sha256(b"").hexdigest()
INDEX_NAME = "r2.json"      # chỉ mục video đã lên R2, cạnh manifest: <slides>/video/r2.json
INDEX_VERSION = 1
SHA_META = "x-amz-meta-sha256"


@dataclass(frozen=True)
class R2Config:
    account_id: str
    bucket: str
    access_key_id: str = field(repr=False)
    secret_access_key: str = field(repr=False)

    @property
    def host(self) -> str:
        return f"{self.account_id}.r2.cloudflarestorage.com"

    def path(self, key: str) -> str:
        """Đường dẫn kiểu path-style `/<bucket>/<key>`, mỗi đoạn mã hóa theo quy tắc của SigV4."""
        return "/" + "/".join(_uri(p) for p in [self.bucket, *key.split("/")])


def make_config(account_id: str, bucket: str, access_key_id: str, secret_access_key: str) -> R2Config | None:
    """None khi thiếu một trong bốn giá trị: app trả video từ file trên VM như cũ."""
    vals = [v.strip() for v in (account_id, bucket, access_key_id, secret_access_key)]
    return R2Config(*vals) if all(vals) else None


def _uri(segment: str) -> str:
    return quote(segment, safe="-_.~")


def _hmac(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _signing_key(secret: str, day: str, region: str, service: str) -> bytes:
    k = _hmac(("AWS4" + secret).encode("utf-8"), day)
    k = _hmac(k, region)
    k = _hmac(k, service)
    return _hmac(k, "aws4_request")


def _canonical_query(params: dict[str, str]) -> str:
    return "&".join(f"{_uri(k)}={_uri(v)}" for k, v in sorted(params.items()))


def _signature(secret: str, stamp: str, scope: str, region: str, service: str, canonical: str) -> str:
    to_sign = "\n".join(["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(canonical.encode("utf-8")).hexdigest()])
    return hmac.new(_signing_key(secret, stamp[:8], region, service), to_sign.encode("utf-8"), hashlib.sha256).hexdigest()


def _stamp(now: datetime | None) -> str:
    return (now or datetime.now(timezone.utc)).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def presign(method: str, host: str, path: str, access_key_id: str, secret: str, *, expires: int = URL_TTL_S,
            region: str = REGION, service: str = SERVICE, now: datetime | None = None) -> str:
    """URL có chữ ký trong query (X-Amz-*), chỉ ký header host."""
    stamp = _stamp(now)
    scope = f"{stamp[:8]}/{region}/{service}/aws4_request"
    params = {"X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": f"{access_key_id}/{scope}",
              "X-Amz-Date": stamp, "X-Amz-Expires": str(expires), "X-Amz-SignedHeaders": "host"}
    query = _canonical_query(params)
    canonical = "\n".join([method, path, query, f"host:{host}\n", "host", UNSIGNED])
    sig = _signature(secret, stamp, scope, region, service, canonical)
    return f"https://{host}{path}?{query}&X-Amz-Signature={sig}"


def sign_headers(method: str, host: str, path: str, access_key_id: str, secret: str, headers: dict[str, str], *,
                 payload_sha256: str = EMPTY_SHA256, region: str = REGION, service: str = SERVICE,
                 now: datetime | None = None) -> dict[str, str]:
    """Header cần gửi (gồm Authorization) cho một yêu cầu ký bằng header. `headers` là header thêm sẽ được ký."""
    stamp = _stamp(now)
    scope = f"{stamp[:8]}/{region}/{service}/aws4_request"
    all_h = {"host": host, "x-amz-content-sha256": payload_sha256, "x-amz-date": stamp,
             **{k.lower(): " ".join(str(v).split()) for k, v in headers.items()}}
    names = sorted(all_h)
    canonical = "\n".join([method, path, "", "".join(f"{k}:{all_h[k]}\n" for k in names), ";".join(names),
                           payload_sha256])
    sig = _signature(secret, stamp, scope, region, service, canonical)
    out = {k: v for k, v in all_h.items() if k != "host"}
    out["Authorization"] = (f"AWS4-HMAC-SHA256 Credential={access_key_id}/{scope}, SignedHeaders={';'.join(names)}, "
                            f"Signature={sig}")
    return out


def presign_get(cfg: R2Config, key: str, *, expires: int = URL_TTL_S, now: datetime | None = None) -> str:
    """URL tải `key` có hạn `expires` giây, cho trình duyệt (route video.mp4 chuyển hướng tới đây)."""
    return presign("GET", cfg.host, cfg.path(key), cfg.access_key_id, cfg.secret_access_key, expires=expires, now=now)


# ------------------------------------------------------------------ HEAD, PUT cho scripts/upload_course_video.py
def head(cfg: R2Config, key: str, timeout: float = 30) -> dict[str, str] | None:
    """Header của object (chữ thường), None khi chưa có. Lỗi khác (403, mạng) thì ném R2Error."""
    h = sign_headers("HEAD", cfg.host, cfg.path(key), cfg.access_key_id, cfg.secret_access_key, {})
    req = urllib.request.Request(f"https://{cfg.host}{cfg.path(key)}", method="HEAD", headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return {k.lower(): v for k, v in resp.headers.items()}
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise R2Error(f"HEAD {key}: R2 trả {e.code}") from None
    except urllib.error.URLError as e:
        raise R2Error(f"HEAD {key}: không kết nối được R2 ({e.reason})") from None


def put_file(cfg: R2Config, key: str, path: Path, sha256: str, content_type: str, timeout: float = 600) -> None:
    """Tải cả file lên trong một PUT (R2 nhận tới 5 GB một lần), ký cả mã băm nội dung và ghi sha256 vào metadata."""
    size = path.stat().st_size
    extra = {"content-length": str(size), "content-type": content_type, SHA_META: sha256}
    h = sign_headers("PUT", cfg.host, cfg.path(key), cfg.access_key_id, cfg.secret_access_key, extra,
                     payload_sha256=sha256)
    with path.open("rb") as f:
        req = urllib.request.Request(f"https://{cfg.host}{cfg.path(key)}", data=f, method="PUT", headers=h)
        try:
            with urllib.request.urlopen(req, timeout=timeout):
                pass
        except urllib.error.HTTPError as e:
            raise R2Error(f"PUT {key}: R2 trả {e.code}") from None
        except urllib.error.URLError as e:
            raise R2Error(f"PUT {key}: không kết nối được R2 ({e.reason})") from None


class R2Error(RuntimeError):
    pass


# ------------------------------------------------------------------ chỉ mục video đã lên R2
def index_path(video_dir: str | Path) -> Path:
    return Path(video_dir) / INDEX_NAME


def read_index(video_dir: str | Path) -> dict[str, dict[str, Any]]:
    """`{mã bài: {key, sha256, size, mtime_ns, uploaded}}`; rỗng khi chưa có file hoặc file hỏng."""
    try:
        doc = json.loads(index_path(video_dir).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(doc, dict) or doc.get("version") != INDEX_VERSION or not isinstance(doc.get("files"), dict):
        return {}
    return {k: v for k, v in doc["files"].items() if isinstance(v, dict) and isinstance(v.get("key"), str)}


def write_index(video_dir: str | Path, files: dict[str, dict[str, Any]]) -> Path:
    """Ghi qua file tạm rồi đổi tên: dừng giữa chừng cũng không để lại chỉ mục hỏng."""
    path = index_path(video_dir)
    tmp = path.with_suffix(".tmp")
    doc = {"version": INDEX_VERSION, "files": dict(sorted(files.items()))}
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return path


def file_sha256(path: Path, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(chunk):
            h.update(block)
    return h.hexdigest()


def known_sha256(path: Path, entry: dict[str, Any] | None) -> str:
    """sha256 của file, dùng lại giá trị trong chỉ mục khi kích thước và thời điểm sửa không đổi (khỏi băm lại 1,4 GB)."""
    st = path.stat()
    if entry and entry.get("size") == st.st_size and entry.get("mtime_ns") == st.st_mtime_ns and entry.get("sha256"):
        return str(entry["sha256"])
    return file_sha256(path)


def unchanged(path: Path, entry: dict[str, Any] | None) -> bool:
    """File trên máy còn đúng bản đã tải lên R2 theo chỉ mục."""
    return bool(entry) and path.is_file() and known_sha256(path, entry) == entry.get("sha256")

