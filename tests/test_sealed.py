"""Mã hóa token của người dùng (#21 bước 3): đúng giá trị, tách người dùng, không lộ, đổi khóa."""
from __future__ import annotations

import logging
import pickle

import pytest

from wyckoff import logredact
from wyckoff.sealed import (DataKeyInvalid, DataKeyMissing, Keyring, SecretStore, SecretUnreadable, SecretValue,
                            new_key, rotate)

TOKEN = "dnse-token-thu-nghiem-0123456789abcdef"
KEY_A, KEY_B = new_key(), new_key()


@pytest.fixture
def ring() -> Keyring:
    return Keyring.from_values(KEY_A)


@pytest.fixture
def clean_redact():
    saved = logging.root.manager.disable
    logging.disable(logging.NOTSET)
    logredact.uninstall()
    logredact.install({})
    yield
    logredact.uninstall()
    logging.disable(saved)


def test_ma_hoa_roi_giai_ma_ra_dung_gia_tri(ring):
    sealed = ring.seal(TOKEN, "an", "dnse")
    assert TOKEN not in sealed
    assert sealed.startswith("v1." + ring.current_id + ".")
    assert ring.open(sealed, "an", "dnse") == TOKEN
    assert ring.seal(TOKEN, "an", "dnse") != sealed   # nonce mới mỗi lần ghi


def test_sai_nguoi_dung_sai_loai_sai_khoa_hay_bi_sua_thi_bao_loi(ring):
    sealed = ring.seal(TOKEN, "an", "dnse")
    with pytest.raises(SecretUnreadable):
        ring.open(sealed, "binh", "dnse")
    with pytest.raises(SecretUnreadable):
        ring.open(sealed, "an", "oauth")
    with pytest.raises(SecretUnreadable):
        Keyring.from_values(KEY_B).open(sealed, "an", "dnse")
    head, body = sealed.rsplit(".", 1)
    tampered = head + "." + body[:-4] + ("AAAA" if body[-4:] != "AAAA" else "BBBB")
    with pytest.raises(SecretUnreadable):
        ring.open(tampered, "an", "dnse")
    with pytest.raises(SecretUnreadable):
        ring.open("khong-phai-ban-ma", "an", "dnse")


def test_khoa_sai_dinh_dang_khong_lo_gia_tri():
    with pytest.raises(DataKeyInvalid) as e:
        Keyring.from_values("ngan-qua")
    assert "ngan-qua" not in str(e.value)
    with pytest.raises(DataKeyInvalid):
        Keyring.from_values(KEY_A[:-8])


def test_thieu_khoa_thi_bao_data_key_missing():
    ring = Keyring.from_values("")
    assert not ring.configured
    with pytest.raises(DataKeyMissing):
        ring.seal(TOKEN, "an", "dnse")
    assert not Keyring.from_env({}).configured


def test_from_env_doc_khoa_hien_tai_va_khoa_cu():
    ring = Keyring.from_env({"WYCKOFF_DATA_KEY": KEY_B, "WYCKOFF_DATA_KEY_OLD": f"{KEY_A}, {KEY_B}"})
    assert ring.current_id == Keyring.from_values(KEY_B).current_id
    assert len(ring.old) == 1   # khóa cũ trùng khóa hiện tại bị bỏ
    old_sealed = Keyring.from_values(KEY_A).seal(TOKEN, "an", "dnse")
    assert ring.open(old_sealed, "an", "dnse") == TOKEN


def test_secret_value_khong_lo_khi_in():
    v = SecretValue(TOKEN)
    for text in (str(v), repr(v), f"{v}", f"{v!r}", "%s" % v, str([v]), str({"t": v})):
        assert TOKEN not in text
    assert v.reveal() == TOKEN
    with pytest.raises(TypeError):
        pickle.dumps(v)


def test_register_che_gia_tri_trong_log(clean_redact, caplog):
    logredact.register(TOKEN)
    logredact.register("ngan")   # dưới 8 ký tự thì bỏ qua
    with caplog.at_level(logging.INFO):
        logging.getLogger("thu").info("gọi DNSE với %s, mã ngan", TOKEN)
    assert TOKEN not in caplog.text and "***" in caplog.text and "ngan" in caplog.text
    logredact.install({})   # đọc lại môi trường không làm mất giá trị đã đăng ký
    with caplog.at_level(logging.INFO):
        logging.getLogger("thu").info("lần nữa %s", TOKEN)
    assert TOKEN not in caplog.text


def test_register_co_tran(clean_redact, monkeypatch):
    monkeypatch.setattr(logredact, "MAX_RUNTIME", 3)
    for i in range(5):
        logredact.register(f"gia-tri-so-{i}")
    assert logredact.redact("gia-tri-so-0 gia-tri-so-4", logredact._all_secrets()) == "gia-tri-so-0 ***"


def test_store_luu_ban_ma_doc_lai_va_tach_nguoi_dung(db, ring, clean_redact):
    an = SecretStore(db, "an", ring)
    info = an.put("dnse", TOKEN)
    assert info.kind == "dnse"
    with db.connect() as c:
        rows = c.execute("SELECT user_key, kind, ciphertext, key_id FROM user_secrets").fetchall()
    assert len(rows) == 1 and TOKEN not in rows[0][2] and rows[0][3] == ring.current_id
    got = an.get("dnse")
    assert isinstance(got, SecretValue) and got.reveal() == TOKEN
    assert TOKEN in logredact._all_secrets()   # đọc ra thì được che trong log
    binh = an.for_user("binh")
    assert binh.get("dnse") is None and binh.list() == []
    assert [s.kind for s in an.list()] == ["dnse"]
    an.put("dnse", TOKEN + "-moi")
    assert an.get("dnse").reveal() == TOKEN + "-moi" and len(an.list()) == 1


def test_store_chep_ban_ma_sang_nguoi_khac_khong_doc_duoc(db, ring):
    SecretStore(db, "an", ring).put("dnse", TOKEN)
    with db.connect(write=True) as c:
        c.execute("INSERT INTO user_secrets (user_key, kind, ciphertext, key_id, updated) "
                  "SELECT 'binh', kind, ciphertext, key_id, updated FROM user_secrets WHERE user_key = 'an'")
    with pytest.raises(SecretUnreadable):
        SecretStore(db, "binh", ring).get("dnse")


def test_store_xoa(db, ring):
    s = SecretStore(db, "an", ring)
    s.put("dnse", TOKEN)
    s.put("oauth", TOKEN)
    SecretStore(db, "binh", ring).put("dnse", TOKEN)
    assert s.delete("dnse") and not s.delete("dnse")
    assert s.delete_all() == 1
    assert SecretStore(db, "binh", ring).get("dnse").reveal() == TOKEN


def test_store_thieu_khoa_khong_ghi(db):
    s = SecretStore(db, "an", Keyring.from_values(""))
    with pytest.raises(DataKeyMissing):
        s.put("dnse", TOKEN)
    assert s.list() == []


def test_doi_khoa_ma_hoa_lai_va_giu_dung_gia_tri(db):
    old = Keyring.from_values(KEY_A)
    for user in ("an", "binh"):
        SecretStore(db, user, old).put("dnse", f"{TOKEN}-{user}")
    both = Keyring.from_values(KEY_B, KEY_A)

    dry = rotate(db, both, dry_run=True)
    assert (dry.total, dry.current, dry.rewrapped, dry.unreadable) == (2, 0, 2, 0)
    with db.connect() as c:
        assert {r[0] for r in c.execute("SELECT key_id FROM user_secrets").fetchall()} == {old.current_id}

    done = rotate(db, both, dry_run=False)
    assert done.rewrapped == 2
    assert rotate(db, both, dry_run=True).current == 2
    new_only = Keyring.from_values(KEY_B)
    assert SecretStore(db, "binh", new_only).get("dnse").reveal() == f"{TOKEN}-binh"


def test_doi_khoa_dem_dong_khong_doc_duoc(db):
    SecretStore(db, "an", Keyring.from_values(KEY_A)).put("dnse", TOKEN)
    r = rotate(db, Keyring.from_values(KEY_B), dry_run=False)
    assert (r.total, r.rewrapped, r.unreadable) == (1, 0, 1)
    with pytest.raises(SecretUnreadable):
        SecretStore(db, "an", Keyring.from_values(KEY_B)).get("dnse")


def test_script_doi_khoa_khong_in_token(pg_env, monkeypatch, capsys):
    import importlib.util
    from pathlib import Path
    spec = importlib.util.spec_from_file_location(
        "rotate_data_key", Path(__file__).resolve().parents[1] / "scripts" / "rotate_data_key.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    from wyckoff.db import open_database
    SecretStore(open_database(pg_env), "an", Keyring.from_values(KEY_A)).put("dnse", TOKEN)
    monkeypatch.setenv("WYCKOFF_DATA_KEY", KEY_B)
    monkeypatch.setenv("WYCKOFF_DATA_KEY_OLD", KEY_A)
    assert script.main(["--dry-run"]) == 0
    assert script.main([]) == 0
    out = capsys.readouterr()
    assert "1 đã mã hóa lại" in out.out
    for secret in (TOKEN, KEY_A, KEY_B):
        assert secret not in out.out and secret not in out.err
    monkeypatch.setattr(script.Keyring, "from_env", classmethod(lambda cls, environ=None: cls.from_values("")))
    assert script.main([]) == 2
    assert "Chưa đặt WYCKOFF_DATA_KEY" in capsys.readouterr().err
