"""Cấu hình Đầu tư giả lập (#85): `config/paper.yaml` ghi đè giá trị mặc định, khóa sai thì báo lỗi."""
from __future__ import annotations

from dataclasses import dataclass, fields, replace
from datetime import time
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "config" / "paper.yaml"


# Rổ VN30 theo DNSE `/instruments` (`indexName`) ngày 26/12/2026: nhóm VN30, mã được cấp Margin (`margin_symbols`) và mã
# lưu lệnh khớp cả phiên cho Bước giá (#89). Đổi rổ thì sửa cả `tape_symbols` trong config/paper.yaml
VN30 = ("ACB", "BID", "BSR", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG", "LPB", "MBB", "MCH", "MSN", "MWG", "SAB",
        "SHB", "SSB", "SSI", "STB", "TCB", "TCX", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VPL", "VRE")
# Rổ VN100 theo DNSE `/instruments` (`indexName`) ngày 26/12/2026: nhóm VN100 của Bảng giá và độ rộng trên thẻ VN100
VN100 = ("ACB", "ANV", "BAF", "BCM", "BID", "BMP", "BSI", "BSR", "BVH", "BWE", "CII", "CMG", "CTD", "CTG", "CTR",
         "CTS", "DBC", "DCM", "DGW", "DIG", "DPM", "DSE", "DXG", "EIB", "EVF", "FPT", "FRT", "FTS", "GAS", "GEE",
         "GEX", "GMD", "GVR", "HAG", "HCM", "HDB", "HDG", "HHV", "HPG", "HSG", "HT1", "KBC", "KDC", "KDH", "KOS",
         "LPB", "MBB", "MCH", "MSB", "MSN", "MWG", "NAB", "NKG", "NLG", "NT2", "NVL", "OCB", "PAN", "PC1", "PDR",
         "PHR", "PLX", "PNJ", "POW", "PVD", "PVT", "REE", "SAB", "SBT", "SHB", "SIP", "SJS", "SSB", "SSI", "STB",
         "TAL", "TCB", "TCH", "TCX", "TPB", "VCB", "VCG", "VCI", "VCK", "VGC", "VHC", "VHM", "VIB", "VIC", "VIX",
         "VJC", "VND", "VNM", "VPB", "VPI", "VPL", "VPX", "VRE", "VSC", "VTP")


@dataclass(frozen=True)
class PaperConfig:
    capital_vnd: int = 100_000_000   # vốn ban đầu của tài khoản tập luyện, đồng
    fee_pct: float = 0.15            # phí giao dịch mỗi chiều, % giá trị khớp
    sell_tax_pct: float = 0.1        # thuế thu nhập khi bán, % giá trị bán
    liquidity_pct: float = 10.0      # khớp tối đa % khối lượng thật của mỗi nến phút
    touch_fraction: float = 0.5      # giá chạm đúng giá đặt: phần của giới hạn thanh khoản được lấy
    max_open_orders: int = 50        # số lệnh chờ tối đa một lúc
    settle_days: int = 2             # T+2 theo ngày giao dịch
    settle_time: str = "13:00"       # giờ cổ phiếu, tiền về khả dụng ngày T+2
    # Bước giá (#89, wyckoff/ticks.py): mã máy chủ nghe và lưu lệnh khớp cả phiên dù không ai xem (cộng mã đang giữ,
    # có lệnh chờ trong tài khoản giả lập và mã có người mở Bước giá trong ngày); chỉ chạy khi bật nến realtime
    tape_symbols: tuple[str, ...] = VN30
    # Bảng giá (#85, docs/paper-trading.md#bảng-giá): nghe thêm 3 bước giá và nước ngoài (`top_price`, `foreign`) cả phiên
    # cho `tape_symbols` và mã đang giữ, lưu ảnh chụp cuối phiên để mọi người thấy sau khi đóng cửa; tắt thì chỉ mã có
    # người mở Bước giá mới có
    board_depth: bool = True
    # Nhóm và thẻ chỉ số VN100 trên Bảng giá (wyckoff/market_indices.py); rổ VN30 dùng margin_symbols
    vn100_symbols: tuple[str, ...] = VN100
    # Margin của tài khoản Tập luyện (wyckoff/paper/margin.py, docs/paper-trading.md#margin); tài khoản giải luôn tắt
    margin_symbols: tuple[str, ...] = VN30   # mã được cấp margin
    margin_ratio_pct: float = 50.0           # tỷ lệ cho vay trên giá trị cổ phiếu được cấp margin
    margin_rate_pct: float = 12.0            # lãi vay năm, tính theo ngày lịch (dư nợ × lãi / 365)
    margin_call_pct: float = 40.0            # Rtt dưới mức này là Call margin; bán giải chấp đưa Rtt về mức này
    margin_force_pct: float = 30.0           # Rtt dưới mức này thì bán giải chấp sau phiên

    @property
    def settle_clock(self) -> time:
        h, m = self.settle_time.split(":")
        return time(int(h), int(m))


def load_paper_config(path: str | Path | None = DEFAULT_PATH) -> PaperConfig:
    """Đọc YAML (không có file thì dùng mặc định). Khóa không có trong `PaperConfig` thì báo lỗi."""
    cfg = PaperConfig()
    if path is None or not Path(path).exists():
        return cfg
    with open(path, encoding="utf-8") as fh:
        raw = yaml.safe_load(fh) or {}
    known = {f.name for f in fields(PaperConfig)}
    unknown = set(raw) - known
    if unknown:
        raise ValueError(f"Khóa không hợp lệ trong {path}: {', '.join(sorted(unknown))}")
    if "tape_symbols" in raw:
        raw["tape_symbols"] = tuple(str(x).upper() for x in raw["tape_symbols"] or ())
    if "vn100_symbols" in raw:
        raw["vn100_symbols"] = tuple(str(x).upper() for x in raw["vn100_symbols"] or ())
    if "margin_symbols" in raw:
        raw["margin_symbols"] = tuple(str(x).upper() for x in raw["margin_symbols"] or ())
    cfg = replace(cfg, **raw)
    cfg.settle_clock  # noqa: B018 - kiểm tra định dạng HH:MM ngay khi nạp
    return cfg
