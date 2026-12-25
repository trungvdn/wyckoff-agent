"""Lấy khóa từ Azure Key Vault ra file (#21 bước 2): scripts/keyvault_secrets.py và wyckoff/secret_files.py.

Không gọi mạng: IMDS và Key Vault thay bằng hàm fetch giả.
"""
from __future__ import annotations

import importlib.util
import json
import os
import sys
from pathlib import Path

import pytest

from wyckoff.secret_files import load_secret_files, read_secret

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("keyvault_secrets", ROOT / "scripts" / "keyvault_secrets.py")
kv = importlib.util.module_from_spec(_spec)
sys.modules["keyvault_secrets"] = kv
_spec.loader.exec_module(kv)

TOKEN = "token-imds-gia-khong-duoc-in"
VAULT_VALUES = {
    "wyckoff-database-url": "postgresql://wyckoff:MatKhauGia123@srv.postgres.database.azure.com:5432/wyckoff?sslmode=require",
    "wyckoff-auth-password-hash": "scrypt$gia$hash",
    "tunnel-token": "tunnel-token-gia-abcdef",
    "anthropic-api-key": "sk-ant-gia-0123456789",
    # wyckoff-smtp-password: chưa có trong vault
}


def fake_fetch(values=VAULT_VALUES, imds_status=200, kv_status=None):
    calls = []

    def fetch(url, headers):
        calls.append((url, headers))
        if url.startswith("http://169.254.169.254/"):
            assert headers == {"Metadata": "true"}
            return imds_status, json.dumps({"access_token": TOKEN}).encode()
        assert headers == {"Authorization": f"Bearer {TOKEN}"}
        if kv_status:
            return kv_status, b""
        name = url.split("/secrets/")[1].split("?")[0]
        if name not in values:
            return 404, b""
        return 200, json.dumps({"value": values[name], "id": f"https://kv/secrets/{name}/1"}).encode()

    fetch.calls = calls
    return fetch


def test_ten_trong_vault_doi_gach_duoi_thanh_gach_ngang():
    names = {s.env: s.vault_name for s in kv.SECRETS}
    assert names["ANTHROPIC_API_KEY"] == "anthropic-api-key"
    assert names["WYCKOFF_DATABASE_URL"] == "wyckoff-database-url"
    assert all(n.replace("-", "").isalnum() for n in names.values())


def test_ghi_moi_khoa_mot_file_khoa_thieu_khong_bat_buoc_ghi_file_rong(tmp_path, capsys):
    out = tmp_path / "secrets"
    assert kv.run("kv-thu", out, dry_run=False, fetch=fake_fetch()) == 0
    assert (out / "WYCKOFF_DATABASE_URL").read_text(encoding="utf-8") == VAULT_VALUES["wyckoff-database-url"]
    assert (out / "TUNNEL_TOKEN").read_text(encoding="utf-8") == VAULT_VALUES["tunnel-token"]
    assert (out / "WYCKOFF_SMTP_PASSWORD").read_text(encoding="utf-8") == ""
    assert not list(out.glob(".*.tmp"))
    if os.name == "posix":
        assert oct((out / "ANTHROPIC_API_KEY").stat().st_mode & 0o777) == "0o400"
        assert oct(out.stat().st_mode & 0o777) == "0o700"
    printed = capsys.readouterr()
    for value in [*VAULT_VALUES.values(), TOKEN]:
        assert value not in printed.out and value not in printed.err


def test_thieu_khoa_bat_buoc_thi_khong_ghi_gi(tmp_path, capsys):
    values = {k: v for k, v in VAULT_VALUES.items() if k != "tunnel-token"}
    out = tmp_path / "secrets"
    assert kv.run("kv-thu", out, dry_run=False, fetch=fake_fetch(values)) == 2
    assert not out.exists()
    assert "tunnel-token" in capsys.readouterr().err


def test_dry_run_chi_bao_trang_thai(tmp_path, capsys):
    out = tmp_path / "secrets"
    assert kv.run("kv-thu", out, dry_run=True, fetch=fake_fetch()) == 0
    assert not out.exists()
    text = capsys.readouterr().out
    assert "ANTHROPIC_API_KEY" in text and "có" in text and VAULT_VALUES["anthropic-api-key"] not in text


@pytest.mark.parametrize("status", [401, 403])
def test_vault_tu_choi_bao_loi_khong_lo_token(tmp_path, status):
    with pytest.raises(kv.SecretsError) as exc:
        kv.run("kv-thu", tmp_path / "s", dry_run=False, fetch=fake_fetch(kv_status=status))
    assert "Key Vault Secrets User" in str(exc.value) and TOKEN not in str(exc.value)


def test_vm_chua_bat_managed_identity(tmp_path):
    with pytest.raises(kv.SecretsError, match="Managed Identity"):
        kv.run("kv-thu", tmp_path / "s", dry_run=False, fetch=fake_fetch(imds_status=400))


def test_main_thieu_ten_vault(monkeypatch, capsys):
    monkeypatch.delenv("WYCKOFF_KEYVAULT", raising=False)
    assert kv.main([]) == 2
    assert "WYCKOFF_KEYVAULT" in capsys.readouterr().err


# ------------------------------------------------------------------ đọc file trong container

def _write(directory: Path, **values: str) -> Path:
    directory.mkdir(exist_ok=True)
    for name, value in values.items():
        (directory / name).write_text(value, encoding="utf-8")
    return directory


def test_nap_khoa_tu_file_cho_bien_con_trong(tmp_path):
    d = _write(tmp_path / "run", ANTHROPIC_API_KEY="sk-ant-tu-file\n", WYCKOFF_DATABASE_URL="postgresql://u:p@h/db",
               WYCKOFF_SMTP_PASSWORD="", LA_LUNG="khong-nap")
    env = {"WYCKOFF_DATABASE_URL": "postgresql://tu-bien-moi-truong", "ANTHROPIC_API_KEY": ""}
    loaded = load_secret_files(d, env)
    assert loaded == ["ANTHROPIC_API_KEY"]
    assert env["ANTHROPIC_API_KEY"] == "sk-ant-tu-file"                       # biến rỗng: file thắng, bỏ xuống dòng
    assert env["WYCKOFF_DATABASE_URL"] == "postgresql://tu-bien-moi-truong"   # biến có giá trị: giữ nguyên
    assert "WYCKOFF_SMTP_PASSWORD" not in env and "LA_LUNG" not in env       # file rỗng, tên lạ: bỏ qua


def test_khong_co_thu_muc_khoa_thi_khong_lam_gi(tmp_path):
    env: dict[str, str] = {}
    assert load_secret_files(tmp_path / "khong-co", env) == [] and env == {}
    assert read_secret("ANTHROPIC_API_KEY", tmp_path / "khong-co") is None


def test_settings_doc_chuoi_ket_noi_tu_file_khi_bien_rong(tmp_path, monkeypatch):
    """conftest đặt WYCKOFF_DATABASE_URL rỗng; trên Azure biến này không có, file trong /run/secrets thay thế."""
    from wyckoff.web.store import Settings
    d = _write(tmp_path / "run", WYCKOFF_DATABASE_URL="postgresql://wyckoff:p@h:5432/wyckoff",
               WYCKOFF_SMTP_PASSWORD="smtp-tu-file")
    monkeypatch.setenv("WYCKOFF_SECRETS_DIR", str(d))
    s = Settings()
    assert s.database_url == "postgresql://wyckoff:p@h:5432/wyckoff"
    assert s.smtp_password == "smtp-tu-file"
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", "postgresql://bien-thang")
    assert Settings().database_url == "postgresql://bien-thang"


# ------------------------------------------------------------------ khóa phải đi đủ đường: vault -> file -> container

def test_moi_khoa_cua_api_trong_vault_deu_toi_duoc_container():
    """Thiếu một chỗ (docs/deploy.md#thêm-khóa-mới) thì khóa không vào container và app chạy như chưa đặt khóa."""
    from wyckoff.secret_files import NAMES
    compose = (ROOT / "docker-compose.azure.yml").read_text(encoding="utf-8").splitlines()
    for s in kv.SECRETS:
        assert any(line.strip().endswith(f"target: {s.env}}}") for line in compose), s.env
        assert any(line.strip().endswith(f"/{s.env}") for line in compose), s.env
        if s.uid == kv.API_UID:
            assert s.env in NAMES, s.env
    assert "TELEGRAM_BOT_TOKEN" in {s.env for s in kv.SECRETS}


def test_khoa_realtime_qua_vault_va_mac_dinh_tat_tren_azure():
    """#70: khóa market data đi qua Key Vault, không bắt buộc; compose không tự bật realtime (chờ Access và #78)."""
    md = {s.env: s for s in kv.SECRETS if s.env.startswith("WYCKOFF_DNSE_MD_")}
    assert set(md) == {"WYCKOFF_DNSE_MD_API_KEY", "WYCKOFF_DNSE_MD_API_SECRET"}
    assert not any(s.required for s in md.values())
    assert md["WYCKOFF_DNSE_MD_API_SECRET"].vault_name == "wyckoff-dnse-md-api-secret"
    compose = (ROOT / "docker-compose.azure.yml").read_text(encoding="utf-8")
    assert "WYCKOFF_REALTIME: ${WYCKOFF_REALTIME:-}" in compose
    assert "WYCKOFF_DNSE_MD_API_KEY: " not in compose     # khóa không nằm trong environment của container


def test_compose_truyen_du_cau_hinh_r2_vao_container():
    """Hai giá trị không bí mật đi qua environment, hai khóa đi qua secrets; thiếu một thì Settings.r2() là None."""
    compose = (ROOT / "docker-compose.azure.yml").read_text(encoding="utf-8")
    for name in ("WYCKOFF_R2_ACCOUNT_ID", "WYCKOFF_R2_BUCKET"):
        assert f"{name}: ${{{name}:-}}" in compose, name
    for name in ("WYCKOFF_R2_ACCESS_KEY_ID", "WYCKOFF_R2_SECRET_ACCESS_KEY"):
        assert f"target: {name}}}" in compose, name
        assert f"{name}: " not in compose, name     # khóa không nằm trong environment của container


def _alerts_script():
    spec = importlib.util.spec_from_file_location("send_alerts_kv", ROOT / "scripts" / "send_alerts.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_send_alerts_doc_token_tu_file_khoa_va_ghi_log_vao_out_dir(tmp_path, monkeypatch, capsys):
    """Trên VM, `exec api python scripts/send_alerts.py` không đi qua serve.py: script tự nạp /run/secrets."""
    import logging
    d = _write(tmp_path / "run", TELEGRAM_BOT_TOKEN="123:token-tu-file")
    monkeypatch.setenv("WYCKOFF_SECRETS_DIR", str(d))
    monkeypatch.setenv("WYCKOFF_OUT_DIR", str(tmp_path / "out"))
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "")      # rỗng như trong container; monkeypatch trả lại sau test
    monkeypatch.setenv("TELEGRAM_CHAT_ID", "42")
    monkeypatch.chdir(tmp_path)                      # main() chdir về gốc dự án; trả lại thư mục cũ sau test
    monkeypatch.setattr(sys, "argv", ["send_alerts.py", "--test"])
    job = _alerts_script()
    sent = []

    class FakeSender:
        def __init__(self, token, chat_id):
            self.token, self.chat_id = token, chat_id

        def send(self, text):
            sent.append((self.token, self.chat_id, text))

    monkeypatch.setattr(job, "TelegramSender", FakeSender)
    root = logging.getLogger()
    before = list(root.handlers)
    try:
        assert job.main() == 0
    finally:
        for h in root.handlers[len(before):]:
            root.removeHandler(h)
            h.close()
    assert [(t, c) for t, c, _ in sent] == [("123:token-tu-file", "42")]
    assert job.log_path() == tmp_path / "out" / "alerts.log"
    assert "123:token-tu-file" not in capsys.readouterr().out
