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
