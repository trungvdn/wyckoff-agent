"""wyckoff/schema_manifest.py phải liệt kê mọi phần dữ liệu có migration: thiếu một phần thì deploy tự động
không thấy migration của phần đó và tự đưa bản đổi schema lên server (docs/release.md#deploy-tự-động)."""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

from wyckoff import schema_manifest

ROOT = Path(__file__).resolve().parents[1]


def _migrated_areas() -> set[str]:
    found = set()
    for path in (ROOT / "wyckoff").rglob("*.py"):
        found |= set(re.findall(r"\.migrate\(\s*\"(\w+)\"", path.read_text(encoding="utf-8")))
    return found


def test_manifest_covers_every_migrate_call():
    found = _migrated_areas()
    assert found, "không tìm thấy lời gọi db.migrate nào: sửa test"
    # admin.py gọi migrate trong vòng lặp qua tên phần; "admin" là phần riêng của nó
    assert found | {"admin"} == set(schema_manifest.manifest())


def test_manifest_versions_are_unique_and_sorted():
    for area, versions in schema_manifest.manifest().items():
        assert versions, area
        assert versions == sorted(set(versions)), area


def test_module_prints_json():
    out = subprocess.run([sys.executable, "-m", "wyckoff.schema_manifest"], cwd=ROOT, capture_output=True,
                         text=True, check=True).stdout
    assert json.loads(out) == schema_manifest.manifest()
