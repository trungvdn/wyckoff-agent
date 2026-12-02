"""scripts/check_prod_config.py: kiểm tra cấu hình VM beta. Không gọi mạng, không gọi docker."""
from __future__ import annotations

import importlib.util
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("check_prod_config", Path(__file__).resolve().parents[1] / "scripts" / "check_prod_config.py")
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)


def status(results):
    return {name: ok for name, ok, _ in results}


def test_parse_env_bo_chu_thich_va_dau_nhay():
    env = mod.parse_env('# ghi chú\nA=1\n\nB="x y"\nC=\nkhong_co_dau_bang\n')
    assert env == {"A": "1", "B": "x y", "C": ""}


def test_env_sach_dat():
    res = status(mod.check_env({"WYCKOFF_MFA_ENFORCE": "1"}, 0o600))
    assert all(res.values()), res


def test_phat_hien_khoa_chu_ro_mfa_tat_va_thanh_toan_that():
    env = {"WYCKOFF_DATA_KEY": "abc", "WYCKOFF_MFA_ENFORCE": "0", "WYCKOFF_PAYMENTS_LIVE": "1", "WYCKOFF_PAYMENT_GATEWAY": "payos"}
    res = status(mod.check_env(env, 0o644))
    assert not any(res.values()), res


def test_khoa_rong_trong_env_khong_tinh_la_lo():
    assert status(mod.check_env({"WYCKOFF_DATA_KEY": ""}, 0o600))["không còn khóa bí mật chữ rõ trong .env"]


def test_thieu_env_la_loi():
    assert not status(mod.check_env({}, None))[".env quyền 600"]


def test_file_khoa_thieu_bao_loi(tmp_path):
    (tmp_path / "WYCKOFF_DATABASE_URL").write_text("x")
    res = mod.check_secret_files(tmp_path)
    assert any("thiếu file" in d for _, ok, d in res if not ok)       # còn hai file chưa có


def test_file_khoa_dung_quyen_dat(tmp_path):
    import os
    if os.name == "nt":
        return   # quyền POSIX không kiểm được trên Windows
    for name in mod.REQUIRED_FILES:
        f = tmp_path / name
        f.write_text("x")
        f.chmod(0o400)
    assert all(ok for _, ok, _ in mod.check_secret_files(tmp_path))
    (tmp_path / "TUNNEL_TOKEN").chmod(0o644)
    assert not all(ok for _, ok, _ in mod.check_secret_files(tmp_path))


def test_truy_van_admin_hop_le_cu_phap():
    compile(mod.ADMIN_QUERY, "<admin>", "exec")


def test_danh_sach_khoa_khop_keyvault():
    import sys
    sys.path.insert(0, str(Path(mod.__file__).parent))
    import keyvault_secrets
    assert {s.env for s in keyvault_secrets.SECRETS if s.env.endswith(("KEY", "SECRET", "TOKEN", "URL", "HASH", "OLD"))} >= {"WYCKOFF_DATA_KEY", "WYCKOFF_DATABASE_URL"}
    assert set(mod.REQUIRED_FILES) <= {s.env for s in keyvault_secrets.SECRETS if s.required}
