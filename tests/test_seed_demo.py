"""scripts/seed_demo.py (#67): tài khoản thử chỉ tạo trên database của máy này, chạy lại không nhân đôi dữ liệu."""
from __future__ import annotations

import importlib.util
import json
from datetime import datetime
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("seed_demo", ROOT / "scripts" / "seed_demo.py")
seed = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(seed)


@pytest.mark.parametrize("url", ["postgresql://u:p@localhost/db", "postgresql://u:p@127.0.0.1:5432/db?options=x",
                                 "postgresql://u:p@[::1]:5432/db"])
def test_chap_nhan_database_tren_may_nay(url: str) -> None:
    assert seed.local_only(url) is None


@pytest.mark.parametrize("url", ["postgresql://u:p@wyckoff.postgres.database.azure.com/db", "postgresql://u:p@10.0.0.5/db",
                                 "postgresql://u:p@db/db"])
def test_tu_choi_database_tren_may_khac(url: str) -> None:
    assert "Chỉ chạy với Postgres trên máy này" in seed.local_only(url)


def test_main_tu_choi_database_tu_xa_truoc_khi_ket_noi(monkeypatch, capsys) -> None:
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", "postgresql://u:p@prod.example.com/db")
    monkeypatch.setattr("sys.argv", ["seed_demo.py"])
    assert seed.main() == 2
    assert "prod.example.com" in capsys.readouterr().err


def test_main_can_bat_dang_nhap(monkeypatch, capsys) -> None:
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", "postgresql://u:p@127.0.0.1/db")
    monkeypatch.setattr("sys.argv", ["seed_demo.py"])
    assert seed.main() == 2
    assert "chưa bật đăng nhập" in capsys.readouterr().err


def _seed_env(monkeypatch, db_url: str) -> None:
    from wyckoff.web.auth import hash_password
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", db_url)
    monkeypatch.setenv("WYCKOFF_AUTH_USER", "admin")
    monkeypatch.setenv("WYCKOFF_AUTH_PASSWORD_HASH", hash_password("mat-khau-admin-thu"))


def test_seed_hai_lan_cho_cung_trang_thai(db_url: str, monkeypatch, tmp_path: Path) -> None:
    from wyckoff.billing import BillingStore
    from wyckoff.db import open_database
    from wyckoff.forward_test import ForwardTestStore
    from wyckoff.portfolio import PortfolioStore
    from wyckoff.web.auth import Auth

    _seed_env(monkeypatch, db_url)
    out = tmp_path / "ui.json"
    for _ in range(2):
        monkeypatch.setattr("sys.argv", ["seed_demo.py", "--out", str(out)])
        assert seed.main() == 0
    creds = json.loads(out.read_text(encoding="utf-8"))

    db = open_database(db_url)
    auth = Auth("admin", __import__("os").environ["WYCKOFF_AUTH_PASSWORD_HASH"], db)
    assert auth.authenticate(seed.PAID_EMAIL, creds["paid"]["password"]) is not None   # mật khẩu của lần chạy sau
    assert auth.authenticate(seed.FREE_EMAIL, creds["free"]["password"]) is not None
    portfolio = PortfolioStore(db, "admin", "admin").for_user(seed.PAID_EMAIL)
    assert [h.symbol for h in portfolio.list()] == ["DEMO"]
    assert len(portfolio.rules()["DEMO"]) == len(seed.HOLDING_RULES)
    assert len(ForwardTestStore(db, "admin").for_user(seed.PAID_EMAIL).list()) == 1
    billing = BillingStore(db, now=lambda: datetime.now(seed.TZ))
    assert billing.has_active_plan(seed.PAID_EMAIL)
    assert len(billing.periods(seed.PAID_EMAIL)) == 1   # chạy lại không cộng thêm hạn
    assert not billing.has_active_plan(seed.FREE_EMAIL)
