"""Điều khoản, quyền riêng tư, miễn trừ (#40): văn bản, ghi đồng ý, chặn API khi chưa đồng ý. Không gọi mạng."""
from __future__ import annotations

import re
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from tests.test_auth import HASH, agree, login, settings
from wyckoff.legal import CONTACT_PLACEHOLDER, OPERATOR_PLACEHOLDER, ConsentStore, LegalError, load_docs
from wyckoff.web.app import create_app


def _copy_docs(tmp_path, bump: str | None = None):
    src = load_docs.__globals__["LEGAL_DIR"]
    for f in src.glob("*.md"):
        text = f.read_text(encoding="utf-8")
        if f.stem == bump:
            m = re.search(r"^version: (\d+)", text, re.M)
            text = text.replace(m.group(0), f"version: {int(m.group(1)) + 1}", 1)
        (tmp_path / f.name).write_text(text, encoding="utf-8")
    return tmp_path


def test_van_ban_co_phan_dau_va_thay_thong_tin_lien_he():
    docs = load_docs()
    assert list(docs) == ["dieu-khoan", "quyen-rieng-tu", "mien-tru"]
    assert all(d.version >= 1 and d.updated for d in docs.values())
    assert docs["quyen-rieng-tu"].missing_contact and CONTACT_PLACEHOLDER in docs["quyen-rieng-tu"].body
    assert "Nghị định 13/2023" in docs["quyen-rieng-tu"].body and "không phải lời khuyên đầu tư" in docs["mien-tru"].body
    filled = load_docs("Công ty Thử", "lienhe@vd.vn")
    assert not filled["dieu-khoan"].missing_contact and "lienhe@vd.vn" in filled["dieu-khoan"].body
    assert OPERATOR_PLACEHOLDER not in filled["quyen-rieng-tu"].body and "{{" not in filled["quyen-rieng-tu"].body
    assert not docs["mien-tru"].missing_contact   # văn bản không dùng thông tin liên hệ


def test_van_ban_sai_phan_dau_thi_bao_loi(tmp_path):
    _copy_docs(tmp_path)
    (tmp_path / "mien-tru.md").write_text("không có phần đầu", encoding="utf-8")
    with pytest.raises(LegalError):
        load_docs(directory=tmp_path)


def test_dong_y_theo_phien_ban(db, tmp_path):
    now = lambda: datetime(2026, 11, 12, 9, 0)
    docs = load_docs()
    store = ConsentStore(db, docs, now)
    assert [d.slug for d in store.pending("trung")] == ["dieu-khoan", "quyen-rieng-tu", "mien-tru"]
    with pytest.raises(LegalError):
        store.accept("trung", {"dieu-khoan": 1})                       # thiếu văn bản
    store.accept("trung", {d.slug: d.version for d in docs.values()})
    store.accept("trung", {d.slug: d.version for d in docs.values()})  # bấm lại không ghi trùng
    assert store.pending("trung") == [] and len(store.history("trung")) == 3
    # Tăng phiên bản điều khoản: phải đồng ý lại đúng văn bản đó
    bumped = load_docs(directory=_copy_docs(tmp_path, bump="dieu-khoan"))
    store2 = ConsentStore(db, bumped, now)
    assert [(d.slug, d.version) for d in store2.pending("trung")] == [("dieu-khoan", docs["dieu-khoan"].version + 1)]
    with pytest.raises(LegalError, match="bản mới"):
        store2.accept("trung", {d.slug: d.version for d in docs.values()})   # trang cũ gửi phiên bản cũ


def test_api_chan_du_lieu_cho_toi_khi_dong_y(tmp_path, db_url):
    c = TestClient(create_app(settings(tmp_path, db_url, auth_user="trung", auth_password_hash=HASH)))
    assert c.get("/api/legal/dieu-khoan").json()["draft"] is False    # đọc được khi chưa đăng nhập
    assert c.get("/api/legal/consent").status_code == 401              # đồng ý thì phải đăng nhập
    login(c)
    r = c.get("/api/portfolio")
    assert r.status_code == 403 and r.json()["code"] == "consent_required"
    status = c.get("/api/legal/consent").json()
    assert len(status["pending"]) == 3 and status["required"] is True
    assert c.post("/api/legal/consent", json={"versions": {}}).status_code == 422   # thiếu confirm
    assert c.post("/api/legal/consent", json={"confirm": True, "versions": {"dieu-khoan": 1}}).status_code == 409
    agree(c)
    assert c.get("/api/portfolio").status_code == 200
    assert c.get("/api/auth/session").json()["consent_pending"] is False


def test_khong_bat_dang_nhap_thi_khong_chan(tmp_path, db_url):
    c = TestClient(create_app(settings(tmp_path, db_url)))
    assert c.get("/api/portfolio").status_code == 200
    assert c.get("/api/legal/consent").json()["required"] is False
