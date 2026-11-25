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


def test_depth_them_ba_kenh_buoc_gia():
    """--depth đăng ký thêm top_price, tick_extra, foreign cùng bảng G1 (#89); không có cờ thì giữ bốn kênh cũ."""
    probe = load_probe()
    assert [c["name"] for c in probe.channels(["HPG"], "G1")] == \
        ["ohlc.1D.json", "ohlc.1W.json", "security_definition.G1.json", "tick.G1.json"]
    names = [c["name"] for c in probe.channels(["HPG"], "G1", depth=True)]
    assert names[:3] == ["top_price.G1.json", "tick_extra.G1.json", "foreign.G1.json"] and len(names) == 7


TOP = {"symbol": "HPG", "bid": [{"price": 19.7, "qtty": 3610}, {"price": 19.65, "qtty": 15020}],
       "offer": [{"price": 19.75, "qtty": 55230}], "totalBidQtty": 48460, "totalOfferQtty": 74610}


def test_phan_loai_message_buoc_gia_va_tong_ket(capsys):
    """Nhận ra từng loại message theo trường riêng; tổng kết in tên trường và các số để chốt đơn vị."""
    probe = load_probe()
    p = probe.Probe(["HPG"], None)
    p.refs = {"HPG": "19.6 (HOSE)"}
    extra = {"symbol": "HPG", "matchPrice": 19.7, "avgPrice": 19.62, "side": "SELL"}
    foreign = {"symbol": "HPG", "totalBuyVolume": 677500, "totalSellVolume": 744050, "foreignerOrderLimitQuantity": 1}
    tick = {"symbol": "HPG", "matchPrice": 19.7, "matchQtty": 10, "totalVolumeTraded": 496900}
    assert [p.kind(m) for m in (TOP, extra, foreign, tick)] == ["top_price", "tick_extra", "foreign", "tick"]
    for m in (TOP, extra, foreign, tick):
        p.on_data(m)
    p.summary()
    out = capsys.readouterr().out
    assert "mua=19.7x3610 19.65x15020" in out
    assert "bid, offer, symbol, totalBidQtty, totalOfferQtty" in out
    assert "tham chiếu REST=19.6 (HOSE)  giá mua đầu=19.7  số mức mua=2 bán=1  KL các mức mua=18630 / dư mua=48460" in out



def test_muc_gia_hose_that_dung_qtty_khong_co_du_mua():
    """Message top_price thật của HPG phiên 25/11/2026: mức giá có `qtty`, HOSE không gửi dư mua, dư bán."""
    probe = load_probe()
    hose = {"T": "q", "symbol": "HPG", "boardId": "G1", "marketId": "STO",
            "bid": [{"price": 20.5, "qtty": 4500}, {"price": 20.45, "qtty": 19870}, {"price": 20.4, "qtty": 23580}],
            "offer": [{"price": 20.55, "qtty": 6660}, {"price": 20.6, "qtty": 2370}, {"price": 20.65, "qtty": 2710}]}
    p = probe.Probe(["HPG"], None)
    assert p.kind(hose) == "top_price"
    assert probe.levels(hose["bid"]) == "20.5x4500 20.45x19870 20.4x23580"
    assert probe.qty_sum(hose["offer"]) == 11740 and "totalBidQtty" not in hose

def test_env_file_doc_khoa_tu_file_khac(monkeypatch, tmp_path):
    """--env-file đọc khóa từ file chỉ định thay cho .env cạnh script (chạy trong worktree)."""
    probe = load_probe()
    other = tmp_path / "khac.env"
    other.write_text(MD, encoding="utf-8")
    seen = run_main(monkeypatch, tmp_path, "", ["HPG", "--depth", "--env-file", str(other)])
    assert seen == {"url": probe.DEFAULT_URL, "key": "md"}
