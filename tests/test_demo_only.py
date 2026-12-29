"""Phân tích cổ phiếu chỉ mở mã DEMO khi chưa có hợp đồng nguồn dữ liệu (`WYCKOFF_ANALYSIS_DEMO_ONLY`).

Người dùng thường xem được DEMO đầy đủ; mã khác (kể cả chỉ số) trả 403 `demo_only` trước khi phân tích, nên test
không cần dữ liệu thật hay mạng. Admin được miễn; tắt cờ thì mở lại như cũ.
"""
from __future__ import annotations

import importlib.util
from pathlib import Path

from tests.test_accounts import make, new_user
from tests.test_auth import login
from wyckoff.web.app import DEMO_ONLY_MESSAGE

MESSAGE = "Đang đàm phán nguồn dữ liệu, vui lòng thử lại sau!"


def blocked(r) -> bool:
    return r.status_code == 403 and r.json().get("code") == "demo_only"


def test_nguoi_dung_chi_xem_duoc_ma_demo(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    session = c.get("/api/auth/session").json()
    assert session["analysis_demo_only"] is True
    r = c.get("/api/analysis/HPG")
    assert blocked(r) and r.json()["detail"] == MESSAGE == DEMO_ONLY_MESSAGE
    assert blocked(c.get("/api/analysis/VNINDEX?tf=1W"))         # chỉ số cũng chặn
    assert blocked(c.get("/api/explanation/FPT"))
    assert blocked(c.get("/api/analysis/DEMO/after-events?scope=watchlist"))   # đúng lý do, không mời mua gói
    assert blocked(c.get("/api/stocks/HPG/financials"))
    assert blocked(c.post("/api/ask", json={"symbol": "HPG", "timeframe": "1D", "question": "Pha hiện tại?"}))
    # DEMO xem đủ: phân tích khung ngày (dữ liệu tổng hợp chưa đủ nến cho khung tuần), Agent, báo cáo tài chính tổng hợp
    r = c.get("/api/analysis/DEMO")
    assert r.status_code == 200, r.text
    assert r.json()["symbol"] == "DEMO"
    assert c.get("/api/explanation/DEMO").status_code == 200
    assert c.post("/api/ask", json={"symbol": "DEMO", "timeframe": "1D", "question": "Pha hiện tại?"}).status_code == 200
    r = c.get("/api/stocks/DEMO/financials")
    assert r.status_code == 200 and r.json()["available"] is True
    # Tóm tắt giá vẫn mở mọi mã: tab Thông tin của Đặt lệnh ở Đầu tư giả lập dùng chung route này
    assert not blocked(c.get("/api/stocks/HPG/summary"))


def test_admin_va_tat_co_khong_bi_gioi_han(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/auth/session").json()["analysis_demo_only"] is False   # chưa đăng nhập
    assert login(c).status_code == 200
    assert c.get("/api/auth/session").json()["analysis_demo_only"] is False   # admin
    assert not blocked(c.get("/api/stocks/HPG/financials"))
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/auth/session").json()["analysis_demo_only"] is False
    assert not blocked(c.get("/api/stocks/HPG/financials"))


def load_sync_demo():
    spec = importlib.util.spec_from_file_location("sync_demo", Path(__file__).resolve().parents[1] / "scripts" / "sync_demo.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_compose_azure_truyen_du_co_mo_trang():
    """Thiếu dòng trong environment thì đặt cờ trong .env trên VM không có tác dụng, người dùng chỉ thấy hai mục Công cụ."""
    compose = (Path(__file__).resolve().parents[1] / "docker-compose.azure.yml").read_text(encoding="utf-8")
    for name in ("WYCKOFF_SOON_PAGES", "WYCKOFF_ANALYSIS_DEMO_ONLY"):
        assert f"{name}: ${{{name}:-}}" in compose, name


def test_sync_demo_dry_run_chi_in_lenh(monkeypatch, capsys):
    mod = load_sync_demo()
    monkeypatch.setattr(mod.subprocess, "run", lambda *a, **k: (_ for _ in ()).throw(AssertionError("không được gọi ssh")))
    assert mod.main(["--host", "azureuser@vm", "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert out.startswith("ssh azureuser@vm ")
    assert "cd /opt/wyckoff-agent && docker compose -f docker-compose.azure.yml exec -T api" in out
    assert "python scripts/sync_demo.py --local" in out


def test_sync_demo_local_dung_duoc_demo(monkeypatch, capsys):
    monkeypatch.setenv("WYCKOFF_ANALYSIS_DEMO_ONLY", "1")
    assert load_sync_demo().main(["--local"]) == 0
    out = capsys.readouterr().out
    assert "Phân tích DEMO 1D" in out and "Báo cáo tài chính DEMO: có số liệu" in out
    assert "WYCKOFF_ANALYSIS_DEMO_ONLY: bật" in out
