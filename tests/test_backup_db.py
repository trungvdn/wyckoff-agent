"""scripts/backup_db.py: tên blob, đọc danh sách blob, địa chỉ database. Không gọi mạng, không gọi docker."""
from __future__ import annotations

import importlib.util
from datetime import datetime
from pathlib import Path

import pytest

SPEC = importlib.util.spec_from_file_location("backup_db", Path(__file__).resolve().parents[1] / "scripts" / "backup_db.py")
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)

LIST_XML = """<?xml version="1.0" encoding="utf-8"?>
<EnumerationResults><Blobs>
<Blob><Name>wyckoff-2026-12-02T02-30-00.dump</Name><Properties><Content-Length>2048</Content-Length></Properties></Blob>
<Blob><Name>wyckoff-2026-12-01T02-30-00.dump</Name><Properties><Content-Length>1024</Content-Length></Properties></Blob>
</Blobs></EnumerationResults>"""


def test_ten_blob_sap_theo_thoi_gian():
    a = mod.blob_name(datetime(2026, 12, 1, 2, 30))
    b = mod.blob_name(datetime(2026, 12, 2, 2, 30))
    assert a == "wyckoff-2026-12-01T02-30-00.dump" and a < b


def test_doc_danh_sach_blob_sap_tang_dan():
    assert mod.parse_blob_list(LIST_XML) == [("wyckoff-2026-12-01T02-30-00.dump", 1024), ("wyckoff-2026-12-02T02-30-00.dump", 2048)]
    assert mod.parse_blob_list("<EnumerationResults><Blobs/></EnumerationResults>") == []


def test_dia_chi_database_tu_bien_moi_truong(monkeypatch):
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", "postgresql://u:p@h:5432/d")
    assert mod.database_url().startswith("postgresql://")


def test_thieu_dia_chi_database_la_loi(monkeypatch, tmp_path):
    monkeypatch.delenv("WYCKOFF_DATABASE_URL", raising=False)
    monkeypatch.setattr(mod, "SECRET_FILE", tmp_path / "khong-co")
    with pytest.raises(mod.BackupError):
        mod.database_url()


def test_yeu_cau_blob_dung_url_va_khong_dung_khoa_tai_khoan():
    req = mod.blob_request("acc", "pgbackups", "/x.dump", "TOKEN", method="PUT", data=b"1")
    assert req.full_url == "https://acc.blob.core.windows.net/pgbackups/x.dump"
    assert req.get_header("Authorization") == "Bearer TOKEN" and req.get_method() == "PUT"


def test_loi_dump_khong_lo_dia_chi_database(monkeypatch, tmp_path):
    url = "postgresql://u:matkhau@h:5432/d"

    class Res:
        returncode = 1
        stderr = f"connection to {url} failed".encode()

    monkeypatch.setattr(mod.subprocess, "run", lambda *a, **k: Res())
    with pytest.raises(mod.BackupError) as e:
        mod.dump(url, tmp_path / "b.dump")
    assert "matkhau" not in str(e.value)
