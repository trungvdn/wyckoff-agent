"""Đồng bộ khóa học lên server (#57): chọn file, đóng gói, lệnh chạy trên server. Không gọi ssh."""
from __future__ import annotations

import io
import sys
import tarfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import sync_course  # noqa: E402


def make_tree(tmp_path: Path) -> tuple[Path, Path]:
    docs, slides = tmp_path / "docs", tmp_path / "course"
    (slides / "quiz").mkdir(parents=True)
    (slides / "video" / ".work").mkdir(parents=True)
    docs.mkdir()
    for name in ["chapter-01-introduction.md", "chapter-02-composite-man.md", "ghi-chu.md"]:
        (docs / name).write_text("# x", encoding="utf-8")
    for name in ["1-1.json", "2-p1.json", "exercises.json", "t.mp3"]:
        (slides / name).write_text("{}", encoding="utf-8")
    (slides / "quiz" / "1-1.json").write_text("{}", encoding="utf-8")
    for name in ["1-1.mp4", "1-1.vtt", "1-1.json", "2-p1.mp4", "1-1.edge.mp4", "1-1.azure-hoaimy.vtt"]:
        (slides / "video" / name).write_bytes(b"v")
    (slides / "video" / ".work" / "seg.mp3").write_bytes(b"v")
    return docs, slides


def test_chi_chon_file_khoa_hoc_dung(tmp_path):
    docs, slides = make_tree(tmp_path)
    names = [i.arcname for i in sync_course.collect(docs, slides)]
    assert names == [
        "docs/chapter-01-introduction.md", "docs/chapter-02-composite-man.md",
        "slides/1-1.json", "slides/2-p1.json", "slides/exercises.json",
        "slides/quiz/1-1.json",
        "slides/video/1-1.json", "slides/video/1-1.mp4", "slides/video/1-1.vtt", "slides/video/2-p1.mp4",
    ]


def test_bo_video_khi_khong_gui_video(tmp_path):
    docs, slides = make_tree(tmp_path)
    names = [i.arcname for i in sync_course.collect(docs, slides, video=False)]
    assert not any(n.startswith("slides/video/") for n in names)
    assert "slides/quiz/1-1.json" in names


def test_thieu_thu_muc_slide_van_gui_tai_lieu(tmp_path):
    docs, _ = make_tree(tmp_path)
    names = [i.arcname for i in sync_course.collect(docs, tmp_path / "khong-co")]
    assert names == ["docs/chapter-01-introduction.md", "docs/chapter-02-composite-man.md"]


def test_goi_co_thu_muc_va_quyen_doc_cho_moi_user(tmp_path):
    docs, slides = make_tree(tmp_path)
    buf = io.BytesIO()
    sync_course.write_archive(buf, sync_course.collect(docs, slides))
    buf.seek(0)
    with tarfile.open(fileobj=buf, mode="r:gz") as tar:
        members = {m.name: m for m in tar.getmembers()}
    for d in ["docs", "slides", "slides/quiz", "slides/video"]:
        assert members[d].isdir() and members[d].mode == 0o755
    assert members["slides/video/1-1.mp4"].mode == 0o644
    assert all(m.uid == 0 and m.uname == "" for m in members.values())
    # Thư mục có trước file của nó, để tar trên server tạo đúng quyền
    names = list(members)
    assert names.index("slides/video") < names.index("slides/video/1-1.mp4")


def test_lenh_tren_server_thay_bang_mv_va_giu_video_khi_can():
    full = sync_course.remote_script("/opt/wyckoff agent/data/course", keep_video=False)
    assert full.startswith("set -e; mkdir -p '/opt/wyckoff agent/data/course'; cd '/opt/wyckoff agent/data/course';")
    assert 'mv "$tmp/$d" "$d"' in full and "cp -al" not in full
    keep = sync_course.remote_script("/srv/course", keep_video=True)
    assert 'cp -al slides/video "$tmp/slides/video"' in keep
    assert keep.index("cp -al") < keep.index("for d in docs slides")
