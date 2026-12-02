"""/api/status: công khai, chỉ nhãn ok; dữ liệu giá quá hạn thì degraded. Không gọi mạng."""
from __future__ import annotations

import os
import time
from datetime import datetime

from fastapi.testclient import TestClient

from tests.test_auth import HASH, settings
from wyckoff.web.app import create_app
from wyckoff.web.status import STALE_DAYS, newest_price_file, system_status


def _csv(folder, name="HPG.csv", age_days=0):
    f = folder / name
    f.write_text("date,close\n2026-12-01,1\n")
    t = time.time() - age_days * 86400
    os.utime(f, (t, t))


def test_khong_co_cache_la_degraded(db, tmp_path):
    res = system_status(db, tmp_path / "chua-co", datetime.now())
    assert res["status"] == "degraded"
    assert {c["key"]: c["ok"] for c in res["components"]} == {"database": True, "prices": False}


def test_cache_moi_la_ok_va_cache_cu_la_degraded(db, tmp_path):
    _csv(tmp_path)
    assert system_status(db, tmp_path, datetime.now())["status"] == "ok"
    _csv(tmp_path, age_days=STALE_DAYS + 1)   # chỉ file cũ nhất còn lại? không: lấy file mới nhất nên vẫn ok
    assert newest_price_file(tmp_path) is not None
    for f in tmp_path.glob("*.csv"):
        t = time.time() - (STALE_DAYS + 1) * 86400
        os.utime(f, (t, t))
    assert system_status(db, tmp_path, datetime.now())["status"] == "degraded"


def test_api_status_cong_khai_va_khong_lo_chi_tiet(tmp_path, db_url):
    c = TestClient(create_app(settings(tmp_path, db_url, auth_user="trung", auth_password_hash=HASH, cache_dir=str(tmp_path))))
    r = c.get("/api/status")   # chưa đăng nhập vẫn đọc được
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"status", "checked", "components"}
    assert all(set(x) == {"key", "label", "ok"} for x in body["components"])
    assert "postgres" not in r.text.lower() and db_url not in r.text
