"""Sao lưu Postgres lên Azure Blob và diễn tập khôi phục (roadmap ra mắt, mục 1.2).

Chạy trên VM Azure bằng python3 của hệ điều hành (chỉ dùng thư viện chuẩn), cần Docker. Đăng nhập Blob bằng
Managed Identity của VM (vai Storage Blob Data Contributor trên container), nên không có khóa nào để lộ.
`pg_dump` chạy trong container postgres:16-alpine; địa chỉ database truyền qua biến môi trường, không nằm trên dòng lệnh.

    sudo python3 scripts/backup_db.py                       # dump -> tải lên Blob (lịch hằng đêm: deploy/wyckoff-backup.timer)
    sudo python3 scripts/backup_db.py --dry-run             # chỉ dump ra file tạm, in kích thước, không tải lên
    sudo python3 scripts/backup_db.py --list                # liệt kê bản sao lưu trên Blob
    sudo python3 scripts/backup_db.py --restore-test latest # tải bản mới nhất, khôi phục vào Postgres tạm, in số dòng và thời gian

Biến: WYCKOFF_BACKUP_ACCOUNT (tên storage account, bắt buộc), WYCKOFF_BACKUP_CONTAINER (mặc định pgbackups).
Địa chỉ database lấy từ /run/wyckoff/secrets/WYCKOFF_DATABASE_URL (hoặc biến WYCKOFF_DATABASE_URL). Không in giá trị khóa.
Dọn bản cũ do chính sách vòng đời của storage account (docs/runbook.md#sao-lưu-và-khôi-phục), script không xóa gì.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

SECRET_FILE = Path("/run/wyckoff/secrets/WYCKOFF_DATABASE_URL")
IMDS_URL = ("http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource="
            + urllib.parse.quote("https://storage.azure.com/", safe=""))
BLOB_API = "2023-11-03"
PG_IMAGE = "postgres:16-alpine"
PREFIX = "wyckoff-"


class BackupError(RuntimeError):
    pass


def blob_name(now: datetime) -> str:
    """wyckoff-2026-12-02T02-30-00.dump: sắp theo tên là sắp theo thời gian."""
    return f"{PREFIX}{now.strftime('%Y-%m-%dT%H-%M-%S')}.dump"


def parse_blob_list(xml_text: str) -> list[tuple[str, int]]:
    """(tên, byte) của từng blob trong kết quả List Blobs, sắp theo tên tăng dần."""
    root = ET.fromstring(xml_text)
    out = []
    for b in root.iter("Blob"):
        name = b.findtext("Name") or ""
        size = int(b.findtext("Properties/Content-Length") or 0)
        out.append((name, size))
    return sorted(out)


def database_url() -> str:
    url = os.environ.get("WYCKOFF_DATABASE_URL", "").strip()
    if not url and SECRET_FILE.is_file():
        url = SECRET_FILE.read_text(encoding="utf-8").strip()
    if not url.startswith(("postgresql://", "postgres://")):
        raise BackupError("Không tìm thấy địa chỉ database (/run/wyckoff/secrets/WYCKOFF_DATABASE_URL).")
    return url


def storage_token() -> str:
    req = urllib.request.Request(IMDS_URL, headers={"Metadata": "true"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return json.load(res)["access_token"]
    except (urllib.error.URLError, KeyError, ValueError) as exc:
        raise BackupError(f"Không lấy được token Managed Identity ({exc.__class__.__name__}): chạy trên VM Azure có identity.") from None


def blob_request(account: str, container: str, path: str, token: str, *, method: str = "GET", data: bytes | None = None,
                 query: str = "", headers: dict[str, str] | None = None) -> urllib.request.Request:
    url = f"https://{account}.blob.core.windows.net/{container}{path}{query}"
    h = {"Authorization": f"Bearer {token}", "x-ms-version": BLOB_API, **(headers or {})}
    return urllib.request.Request(url, data=data, method=method, headers=h)


def call(req: urllib.request.Request, timeout: int = 300) -> bytes:
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.read()
    except urllib.error.HTTPError as exc:
        raise BackupError(f"Blob trả {exc.code} cho {req.get_method()} (kiểm vai Storage Blob Data Contributor và tên container).") from None
    except urllib.error.URLError as exc:
        raise BackupError(f"Không nối được Blob: {exc.reason}") from None


def dump(url: str, out: Path) -> None:
    """pg_dump định dạng custom (đã nén) vào `out`, chạy trong container; địa chỉ truyền bằng biến môi trường."""
    env = {**os.environ, "DATABASE_URL": url}
    cmd = ["docker", "run", "--rm", "-e", "DATABASE_URL", PG_IMAGE, "sh", "-c", 'pg_dump --format=custom --no-owner "$DATABASE_URL"']
    with out.open("wb") as fh:
        res = subprocess.run(cmd, stdout=fh, stderr=subprocess.PIPE, env=env)
    if res.returncode != 0 or out.stat().st_size == 0:
        raise BackupError("pg_dump lỗi: " + res.stderr.decode("utf-8", "replace").replace(url, "***")[-400:])


def blob_size(account: str, container: str, name: str, token: str) -> int:
    req = blob_request(account, container, f"/{name}", token, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return int(res.headers.get("Content-Length", "0"))
    except urllib.error.HTTPError as exc:
        raise BackupError(f"Blob trả {exc.code} khi kiểm kích thước.") from None


def upload(account: str, container: str, name: str, file: Path, token: str) -> None:
    data = file.read_bytes()
    call(blob_request(account, container, f"/{name}", token, method="PUT", data=data,
                      headers={"x-ms-blob-type": "BlockBlob", "Content-Type": "application/octet-stream"}))
    size = blob_size(account, container, name, token)
    if size != len(data):
        raise BackupError(f"Kích thước trên Blob ({size}) khác file đã dump ({len(data)}).")


def list_blobs(account: str, container: str, token: str) -> list[tuple[str, int]]:
    q = f"?restype=container&comp=list&prefix={PREFIX}"
    return parse_blob_list(call(blob_request(account, container, "", token, query=q)).decode("utf-8"))


def restore_test(dump_file: Path) -> dict[str, float | int]:
    """Khôi phục vào Postgres tạm (container, xóa sau khi xong) và đếm bảng, dòng. Trả số đo để ghi biên bản."""
    name = f"wyckoff-restore-{int(time.time())}"

    def run(*a: str) -> subprocess.CompletedProcess:
        return subprocess.run(list(a), capture_output=True)

    run("docker", "run", "-d", "--name", name, "-e", "POSTGRES_PASSWORD=restore", PG_IMAGE)
    try:
        for _ in range(30):
            if run("docker", "exec", name, "pg_isready", "-U", "postgres").returncode == 0:
                break
            time.sleep(1)
        else:
            raise BackupError("Postgres tạm không khởi động được.")
        run("docker", "cp", str(dump_file), f"{name}:/tmp/b.dump")
        t0 = time.time()
        res = run("docker", "exec", name, "pg_restore", "-U", "postgres", "-d", "postgres", "--no-owner", "/tmp/b.dump")
        seconds = time.time() - t0
        if res.returncode not in (0, 1):   # 1 = có cảnh báo (vai trò, extension) nhưng vẫn khôi phục được
            raise BackupError("pg_restore lỗi: " + res.stderr.decode("utf-8", "replace")[-400:])
        run("docker", "exec", name, "psql", "-U", "postgres", "-c", "ANALYZE")
        q = "SELECT count(*), coalesce(sum(n_live_tup), 0) FROM pg_stat_user_tables"
        out = run("docker", "exec", name, "psql", "-U", "postgres", "-At", "-F", ",", "-c", q).stdout.decode().strip()
        tables, rows = (int(x) for x in out.split(","))
        return {"seconds": round(seconds, 1), "tables": tables, "rows": rows}
    finally:
        run("docker", "rm", "-f", name)


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Sao lưu Postgres lên Azure Blob, diễn tập khôi phục")
    p.add_argument("--dry-run", action="store_true", help="chỉ dump ra file tạm và in kích thước, không tải lên")
    p.add_argument("--list", action="store_true", help="liệt kê bản sao lưu trên Blob")
    p.add_argument("--restore-test", metavar="TÊN|latest", help="tải bản sao lưu, khôi phục vào Postgres tạm, in số đo")
    args = p.parse_args(argv)
    account = os.environ.get("WYCKOFF_BACKUP_ACCOUNT", "")
    container = os.environ.get("WYCKOFF_BACKUP_CONTAINER", "pgbackups")
    try:
        if args.dry_run:
            with tempfile.TemporaryDirectory() as tmp:
                f = Path(tmp) / "b.dump"
                dump(database_url(), f)
                print(f"--dry-run: dump {f.stat().st_size} byte, không tải lên.")
            return 0
        if not account:
            raise BackupError("Thiếu WYCKOFF_BACKUP_ACCOUNT (tên storage account).")
        token = storage_token()
        if args.list:
            for n, size in list_blobs(account, container, token):
                print(f"{n}\t{size} byte")
            return 0
        if args.restore_test:
            name = args.restore_test
            if name == "latest":
                blobs = list_blobs(account, container, token)
                if not blobs:
                    raise BackupError("Chưa có bản sao lưu nào trên Blob.")
                name = blobs[-1][0]
            with tempfile.TemporaryDirectory() as tmp:
                f = Path(tmp) / "b.dump"
                f.write_bytes(call(blob_request(account, container, f"/{name}", token), timeout=900))
                res = restore_test(f)
            print(f"Khôi phục {name}: {res['seconds']} giây, {res['tables']} bảng, khoảng {res['rows']} dòng.")
            return 0
        name = blob_name(datetime.now())
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "b.dump"
            dump(database_url(), f)
            upload(account, container, name, f, token)
            print(f"Đã sao lưu {name} ({f.stat().st_size} byte).")
        return 0
    except BackupError as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
