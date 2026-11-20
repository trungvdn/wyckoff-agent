"""Script thử luồng WebSocket của DNSE (#70): đọc cấu hình, không kết nối mạng."""
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NAMES = ("WYCKOFF_DNSE_WS_URL", "WYCKOFF_DNSE_API_KEY", "WYCKOFF_DNSE_API_SECRET",
         "WYCKOFF_DNSE_MD_WS_URL", "WYCKOFF_DNSE_MD_API_KEY", "WYCKOFF_DNSE_MD_API_SECRET")


def load_probe():
    spec = importlib.util.spec_from_file_location("dnse_stream_probe", ROOT / "scripts" / "dnse_stream_probe.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_main(monkeypatch, tmp_path, env_text, argv):
    probe = load_probe()
    for name in NAMES:  # setenv rồi delenv để monkeypatch trả lại môi trường cũ, kể cả biến do .env nạp vào
        monkeypatch.setenv(name, "x")
        monkeypatch.delenv(name)
    (tmp_path / ".env").write_text(env_text, encoding="utf-8")
    monkeypatch.setattr(probe, "ROOT", tmp_path)
    seen = {}

    async def fake_run(args, api_key, api_secret):
        seen.update(url=args.url, key=api_key)
        return 0

    monkeypatch.setattr(probe, "run", fake_run)
    monkeypatch.setattr(sys, "argv", ["dnse_stream_probe.py", *argv])
    assert probe.main() == 0
    return seen


def test_url_websocket_doc_tu_env_file(monkeypatch, tmp_path):
    """WYCKOFF_DNSE_WS_URL chỉ có trong .env vẫn được dùng: khóa Sandbox phải tới máy chủ Sandbox."""
    seen = run_main(monkeypatch, tmp_path, "WYCKOFF_DNSE_API_KEY=k\nWYCKOFF_DNSE_API_SECRET=s\n"
                    "WYCKOFF_DNSE_WS_URL=wss://ws-sb-openapi.dnse.test/v1/stream\n", ["HPG"])
    assert seen == {"url": "wss://ws-sb-openapi.dnse.test/v1/stream", "key": "k"}


def test_tham_so_url_uu_tien_hon_env_file(monkeypatch, tmp_path):
    """--url trên dòng lệnh thắng giá trị trong .env."""
    seen = run_main(monkeypatch, tmp_path, "WYCKOFF_DNSE_API_KEY=k\nWYCKOFF_DNSE_API_SECRET=s\n"
                    "WYCKOFF_DNSE_WS_URL=wss://ws-sb-openapi.dnse.test/v1/stream\n",
                    ["HPG", "--url", "wss://khac.dnse.test/v1/stream"])
    assert seen["url"] == "wss://khac.dnse.test/v1/stream"


def test_khong_co_env_dung_url_production(monkeypatch, tmp_path):
    """Không đặt WYCKOFF_DNSE_WS_URL thì dùng máy chủ production như trước."""
    probe = load_probe()
    seen = run_main(monkeypatch, tmp_path, "WYCKOFF_DNSE_API_KEY=k\nWYCKOFF_DNSE_API_SECRET=s\n", ["HPG"])
    assert seen["url"] == probe.DEFAULT_URL


SANDBOX = ("WYCKOFF_DNSE_API_KEY=sb\nWYCKOFF_DNSE_API_SECRET=sb\n"
           "WYCKOFF_DNSE_WS_URL=wss://ws-sb-openapi.dnse.test/v1/stream\n")
MD = "WYCKOFF_DNSE_MD_API_KEY=md\nWYCKOFF_DNSE_MD_API_SECRET=mds\n"


def test_khoa_market_data_uu_tien_va_mac_dinh_production(monkeypatch, tmp_path):
    """Có khóa WYCKOFF_DNSE_MD_* thì dùng nó với máy chủ production, bỏ qua khóa và URL Sandbox (#70)."""
    probe = load_probe()
    seen = run_main(monkeypatch, tmp_path, SANDBOX + MD, ["HPG"])
    assert seen == {"url": probe.DEFAULT_URL, "key": "md"}


def test_khoa_market_data_doc_url_rieng(monkeypatch, tmp_path):
    """WYCKOFF_DNSE_MD_WS_URL đổi máy chủ cho khóa market data."""
    seen = run_main(monkeypatch, tmp_path, SANDBOX + MD + "WYCKOFF_DNSE_MD_WS_URL=wss://md.dnse.test/v1/stream\n", ["HPG"])
    assert seen == {"url": "wss://md.dnse.test/v1/stream", "key": "md"}


def test_thieu_mot_khoa_market_data_ve_bo_ten_cu(monkeypatch, tmp_path):
    """Chỉ có WYCKOFF_DNSE_MD_API_KEY mà thiếu secret thì không trộn khóa: dùng trọn bộ tên cũ."""
    seen = run_main(monkeypatch, tmp_path, SANDBOX + "WYCKOFF_DNSE_MD_API_KEY=md\n", ["HPG"])
    assert seen == {"url": "wss://ws-sb-openapi.dnse.test/v1/stream", "key": "sb"}


def test_thieu_ca_hai_bo_khoa_bao_loi(monkeypatch, tmp_path, capsys):
    """Không có khóa nào thì thoát mã 2 và nhắc tên biến market data, không kết nối."""
    probe = load_probe()
    for name in NAMES:
        monkeypatch.setenv(name, "x")
        monkeypatch.delenv(name)
    (tmp_path / ".env").write_text("", encoding="utf-8")
    monkeypatch.setattr(probe, "ROOT", tmp_path)
    monkeypatch.setattr(sys, "argv", ["dnse_stream_probe.py"])
    assert probe.main() == 2
    assert "WYCKOFF_DNSE_MD_API_KEY" in capsys.readouterr().err
