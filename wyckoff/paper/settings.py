"""Cấu hình Đầu tư giả lập (#85): `config/paper.yaml` ghi đè giá trị mặc định, khóa sai thì báo lỗi."""
from __future__ import annotations

from dataclasses import dataclass, fields, replace
from datetime import time
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "config" / "paper.yaml"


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
    cfg = replace(cfg, **raw)
    cfg.settle_clock  # noqa: B018 - kiểm tra định dạng HH:MM ngay khi nạp
    return cfg
