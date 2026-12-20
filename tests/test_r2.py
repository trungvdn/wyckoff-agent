"""Video bài học trên Cloudflare R2: chữ ký SigV4, URL có hạn, chỉ mục, đường lùi về file trên đĩa, script tải lên
và sync_course bỏ mp4 đã lên R2. Không gọi mạng: HEAD, PUT thay bằng bản giả."""
from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from wyckoff import r2
from wyckoff.course import BuildResult, load_chapters, save_slides
from wyckoff.course_video import load_video, video_paths
from wyckoff.web.app import Settings, create_app

from tests.test_course import dirs, good_slides  # noqa: F401  (fixture dùng chung)
from tests.test_course_video import write_video

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import sync_course  # noqa: E402
import upload_course_video  # noqa: E402

# Ví dụ chuẩn trong tài liệu AWS "Authenticating Requests: Using Query Parameters" và "Using the Authorization Header"
AWS_AK, AWS_SK = "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
AWS_NOW = datetime(2013, 5, 24, tzinfo=timezone.utc)
CFG = r2.R2Config("acc123", "paper2pro-course", "AKTEST", "bimat-khong-duoc-lo")
NO_R2 = {"r2_account_id": "", "r2_bucket": "", "r2_access_key_id": "", "r2_secret_access_key": ""}
WITH_R2 = {"r2_account_id": CFG.account_id, "r2_bucket": CFG.bucket, "r2_access_key_id": CFG.access_key_id,
           "r2_secret_access_key": CFG.secret_access_key}


def test_presign_dung_vi_du_chuan_aws():
    url = r2.presign("GET", "examplebucket.s3.amazonaws.com", "/test.txt", AWS_AK, AWS_SK, expires=86400,
                     region="us-east-1", now=AWS_NOW)
    assert url.endswith("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404")
    assert "X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" in url


def test_ky_header_dung_vi_du_chuan_aws():
    h = r2.sign_headers("GET", "examplebucket.s3.amazonaws.com", "/test.txt", AWS_AK, AWS_SK, {"Range": "bytes=0-9"},
                        region="us-east-1", now=AWS_NOW)
    assert h["Authorization"] == (
        "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, "
        "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, "
        "Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41")


def test_url_video_co_han_khong_lo_khoa_bi_mat():
    url = r2.presign_get(CFG, "course/co-ban/1-1.mp4", now=AWS_NOW)
    parts = urlsplit(url)
    q = parse_qs(parts.query)
    assert parts.netloc == "acc123.r2.cloudflarestorage.com"
    assert parts.path == "/paper2pro-course/course/co-ban/1-1.mp4"
    assert q["X-Amz-Expires"] == [str(r2.URL_TTL_S)] and q["X-Amz-Credential"][0].startswith("AKTEST/20130524/auto/s3/")
    assert CFG.secret_access_key not in url
    assert CFG.secret_access_key not in repr(CFG) and CFG.access_key_id not in repr(CFG)
    # Ký lại khác thời điểm thì chữ ký khác (URL cũ hết hạn theo X-Amz-Date của nó)
    assert r2.presign_get(CFG, "course/co-ban/1-1.mp4") != url


def test_thieu_mot_gia_tri_thi_khong_bat_r2():
    assert r2.make_config("acc", "bucket", "ak", "sk") is not None
    for i in range(4):
        vals = ["acc", "bucket", "ak", "sk"]
        vals[i] = "  "
        assert r2.make_config(*vals) is None
    assert Settings(**NO_R2).r2() is None
    assert Settings(**WITH_R2).r2() == CFG


def test_chi_muc_ghi_doc_lai_va_file_hong(tmp_path):
    assert r2.read_index(tmp_path) == {}
    r2.write_index(tmp_path, {"1-1": {"key": "course/wyckoff/1-1.mp4", "sha256": "ab", "size": 3, "mtime_ns": 1}})
    assert r2.read_index(tmp_path)["1-1"]["key"] == "course/wyckoff/1-1.mp4"
    assert not (tmp_path / "r2.tmp").exists()
    (tmp_path / "r2.json").write_text("{hỏng", encoding="utf-8")
    assert r2.read_index(tmp_path) == {}


def put_on_r2(slides_dir: Path, lesson_id: str) -> None:
    """Giả lập đã tải lên R2: ghi chỉ mục theo file mp4 hiện có rồi xóa mp4 khỏi đĩa (như trên server)."""
    vdir = Path(slides_dir) / "video"
    mp4 = video_paths(slides_dir, lesson_id).mp4
    old = r2.read_index(vdir)
    old[lesson_id] = upload_course_video.entry_for(mp4, f"course/wyckoff/{lesson_id}.mp4", r2.file_sha256(mp4))
    r2.write_index(vdir, old)
    mp4.unlink()


def test_load_video_nhan_mp4_tren_r2_chi_khi_bat_r2(tmp_path):
    slides = good_slides()
    write_video(tmp_path, "7-3", slides)
    put_on_r2(tmp_path, "7-3")
    assert load_video(tmp_path, "7-3", slides) is None                  # chưa cấu hình R2: như cũ, thiếu mp4
    assert load_video(tmp_path, "7-3", slides, remote=True) is not None
    video_paths(tmp_path, "7-3").vtt.unlink()                             # phụ đề vẫn phải có trên đĩa
    assert load_video(tmp_path, "7-3", slides, remote=True) is None


def test_api_chuyen_huong_toi_r2_va_duong_lui(dirs, pg_env):  # noqa: F811
    src, out = dirs
    lesson = load_chapters(src)[1].lessons[-1]
    save_slides(out, lesson, BuildResult(good_slides(), "llm", "fake-model", []))
    write_video(out, "7-3", good_slides())
    common = {"no_llm": True, "no_market": True, "course_dir": str(src), "course_slides_dir": str(out)}

    # Bật R2 nhưng bài chưa lên R2: vẫn trả file trên đĩa
    c = TestClient(create_app(Settings(**common, **WITH_R2)))
    r = c.get("/api/courses/wyckoff/7-3/video.mp4", headers={"Range": "bytes=0-7"})
    assert r.status_code == 206 and len(r.content) == 8

    put_on_r2(out, "7-3")
    r = c.get("/api/courses/wyckoff/7-3/video.mp4", follow_redirects=False)
    assert r.status_code == 302 and r.headers["cache-control"] == "private, no-store"
    loc = urlsplit(r.headers["location"])
    assert loc.netloc == "acc123.r2.cloudflarestorage.com" and loc.path == "/paper2pro-course/course/wyckoff/7-3.mp4"
    assert "X-Amz-Signature=" in loc.query and CFG.secret_access_key not in r.headers["location"]
    assert c.get("/api/courses/wyckoff/7-3").json()["video"] is not None
    r = c.get("/api/courses/wyckoff/7-3/video.vtt")                     # phụ đề vẫn từ đĩa, cùng tên miền
    assert r.status_code == 200 and r.text.startswith("WEBVTT")
    assert c.get("/api/courses/wyckoff/7-99/video.mp4", follow_redirects=False).status_code == 404

    # Đường lùi: chưa cấu hình R2 mà mp4 không còn trên đĩa thì bài coi như chưa có video
    c = TestClient(create_app(Settings(**common, **NO_R2)))
    assert c.get("/api/courses/wyckoff/7-3").json()["video"] is None
    assert c.get("/api/courses/wyckoff/7-3/video.mp4", follow_redirects=False).status_code == 404


def test_api_video_r2_van_can_dang_nhap(dirs, pg_env, monkeypatch):  # noqa: F811
    src, out = dirs
    lesson = load_chapters(src)[1].lessons[-1]
    save_slides(out, lesson, BuildResult(good_slides(), "llm", "fake-model", []))
    write_video(out, "7-3", good_slides())
    put_on_r2(out, "7-3")
    from wyckoff.web.auth import hash_password
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out),
                                       auth_user="admin", auth_password_hash=hash_password("mat-khau-dai-1"),
                                       **WITH_R2)))
    r = c.get("/api/courses/wyckoff/7-3/video.mp4", follow_redirects=False)
    assert r.status_code == 401 and "location" not in r.headers


# ------------------------------------------------------------------ scripts/upload_course_video.py
class FakeR2:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[str, int]] = {}
        self.puts: list[str] = []

    def head(self, cfg, key):
        if key not in self.objects:
            return None
        sha, size = self.objects[key]
        return {r2.SHA_META: sha, "content-length": str(size)}

    def put_file(self, cfg, key, path, sha256, content_type):
        assert content_type == "video/mp4" and r2.file_sha256(path) == sha256
        self.objects[key] = (sha256, path.stat().st_size)
        self.puts.append(key)


@pytest.fixture
def fake_r2(monkeypatch):
    fake = FakeR2()
    monkeypatch.setattr(r2, "head", fake.head)
    monkeypatch.setattr(r2, "put_file", fake.put_file)
    return fake


def make_videos(vdir: Path, names: list[str]) -> None:
    vdir.mkdir(parents=True, exist_ok=True)
    for n in names:
        (vdir / n).write_bytes(f"noi dung {n}".encode())


def test_tai_len_chi_file_moi_hoac_da_doi(tmp_path, fake_r2):
    vdir = tmp_path / "co-ban" / "video"
    make_videos(vdir, ["1-1.mp4", "1-1.vtt", "1-1.json", "1-2.mp4", "1-1.edge.mp4"])
    quiet = [].append

    # Dry-run: không tải, không ghi chỉ mục
    assert upload_course_video.plan_course(vdir, "co-ban", "course", CFG, apply=False, log=quiet)[0] == 2
    assert fake_r2.puts == [] and not (vdir / "r2.json").exists()

    todo, nbytes, same = upload_course_video.plan_course(vdir, "co-ban", "course", CFG, apply=True, log=quiet)
    assert (todo, same) == (2, 0) and nbytes == (vdir / "1-1.mp4").stat().st_size + (vdir / "1-2.mp4").stat().st_size
    assert fake_r2.puts == ["course/co-ban/1-1.mp4", "course/co-ban/1-2.mp4"]      # không tải file thử giọng
    idx = r2.read_index(vdir)
    assert set(idx) == {"1-1", "1-2"} and idx["1-1"]["sha256"] == r2.file_sha256(vdir / "1-1.mp4")

    # Lần sau: không đổi thì không tải lại
    assert upload_course_video.plan_course(vdir, "co-ban", "course", CFG, apply=True, log=quiet)[:1] == (0,)
    assert len(fake_r2.puts) == 2

    # Đổi một file: chỉ tải file đó; xóa một file: bỏ khỏi chỉ mục
    (vdir / "1-2.mp4").write_bytes(b"ban dung lai dai hon")
    (vdir / "1-1.mp4").unlink()
    assert upload_course_video.plan_course(vdir, "co-ban", "course", CFG, apply=True, log=quiet)[0] == 1
    assert fake_r2.puts[-1] == "course/co-ban/1-2.mp4" and set(r2.read_index(vdir)) == {"1-2"}


def test_tai_len_khong_khoa_chi_so_voi_chi_muc(tmp_path, fake_r2):
    vdir = tmp_path / "video"
    make_videos(vdir, ["1-1.mp4"])
    assert upload_course_video.plan_course(vdir, "wyckoff", "course", None, apply=False, log=[].append)[0] == 1
    assert upload_course_video.object_key("course", "wyckoff", "1-1") == "course/wyckoff/1-1.mp4"
    assert upload_course_video.video_dir(tmp_path, "wyckoff") == tmp_path / "video"
    assert upload_course_video.video_dir(tmp_path, "co-ban") == tmp_path / "co-ban" / "video"


# ------------------------------------------------------------------ scripts/sync_course.py
def course_tree(tmp_path: Path) -> tuple[Path, Path]:
    docs, slides = tmp_path / "docs", tmp_path / "course"
    docs.mkdir()
    (docs / "chapter-01-a.md").write_text("# x", encoding="utf-8")
    make_videos(slides / "co-ban" / "video", ["1-1.mp4", "1-1.vtt", "1-1.json", "1-2.mp4", "1-2.vtt", "1-2.json"])
    return docs, slides


def test_sync_bo_mp4_da_len_r2(tmp_path, fake_r2):
    docs, slides = course_tree(tmp_path)
    vdir = slides / "co-ban" / "video"
    # Chỉ 1-1 đã lên R2
    (vdir / "1-2.mp4").rename(tmp_path / "giu.mp4")
    upload_course_video.plan_course(vdir, "co-ban", "course", CFG, apply=True, log=[].append)
    (tmp_path / "giu.mp4").rename(vdir / "1-2.mp4")

    on_r2: list[Path] = []
    names = [i.arcname for i in sync_course.collect(docs, slides, fundamental_dir=tmp_path / "khong-co", on_r2=on_r2)
             if "/video/" in i.arcname]
    assert names == ["slides/co-ban/video/1-1.json", "slides/co-ban/video/1-1.vtt", "slides/co-ban/video/1-2.json",
                     "slides/co-ban/video/1-2.mp4", "slides/co-ban/video/1-2.vtt", "slides/co-ban/video/r2.json"]
    assert on_r2 == [vdir / "1-1.mp4"]

    names = [i.arcname for i in sync_course.collect(docs, slides, fundamental_dir=tmp_path / "khong-co",
                                                    with_mp4=True)]
    assert "slides/co-ban/video/1-1.mp4" in names

    # mp4 đã đổi sau lần tải lên: dừng để server không trả video cũ kèm phụ đề mới
    (vdir / "1-1.mp4").write_bytes(b"ban moi khac han")
    with pytest.raises(sync_course.StaleR2Video) as e:
        sync_course.collect(docs, slides, fundamental_dir=tmp_path / "khong-co")
    assert e.value.paths == [vdir / "1-1.mp4"]
