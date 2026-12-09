"""Dockerfile và .dockerignore phải khớp nhau: file Dockerfile chép vào image mà bị .dockerignore loại thì workflow Images lỗi."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_scripts_copied_into_image_are_not_dockerignored():
    dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    allowed = {line.strip()[1:] for line in (ROOT / ".dockerignore").read_text(encoding="utf-8").splitlines()
               if line.strip().startswith("!")}
    copied = [src for line in dockerfile.splitlines() if line.startswith("COPY ")
              for src in line.split()[1:-1] if src.startswith("scripts/")]
    assert copied, "Dockerfile không còn chép script nào: sửa test"
    assert [s for s in copied if s not in allowed] == [], "thêm dòng !scripts/... vào .dockerignore"
    assert all(re.fullmatch(r"scripts/\w+\.py", s) for s in copied)


def test_scripts_run_by_systemd_units_are_in_image():
    """Unit systemd chạy `exec api python scripts/X.py` trong container: X phải được chép vào image (lỗi #83: sync_macro.py)."""
    dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    copied = {src for line in dockerfile.splitlines() if line.startswith("COPY ")
              for src in line.split()[1:-1] if src.startswith("scripts/")}
    used = {m for unit in (ROOT / "deploy").glob("*.service")
            for m in re.findall(r"exec -T api python (scripts/\w+\.py)", unit.read_text(encoding="utf-8"))}
    assert used, "không tìm thấy unit nào chạy script trong container: sửa test"
    assert sorted(used - copied) == [], "thêm script vào lệnh COPY của Dockerfile và dòng !scripts/... của .dockerignore"


def test_scripts_docs_tell_to_run_in_api_container_are_in_image():
    """Tài liệu hướng dẫn `exec -T api python scripts/X.py` (lệnh chạy tay trên VM): X phải được chép vào image,
    nếu không container báo không thấy file (lỗi paper_verify.py, 09/12/2026)."""
    dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    copied = {src for line in dockerfile.splitlines() if line.startswith("COPY ")
              for src in line.split()[1:-1] if src.startswith("scripts/")}
    used = {m for doc in (ROOT / "docs").glob("*.md")
            for m in re.findall(r"exec -T api python\s+(scripts/\w+\.py)", doc.read_text(encoding="utf-8"))}
    assert used, "không thấy tài liệu nào nêu lệnh chạy script trong container: sửa test"
    assert sorted(used - copied) == [], "thêm script vào lệnh COPY của Dockerfile và dòng !scripts/... của .dockerignore"
