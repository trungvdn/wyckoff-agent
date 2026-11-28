"""Điều chỉnh quyền cho tài khoản ảo (#86 bước 2, docs/paper-trading.md#hạch-toán-và-thanh-toán-t2).

Không có nguồn dữ liệu sự kiện quyền, nên phát hiện qua giá đã điều chỉnh của `cache/`: sau ngày giao dịch không hưởng
quyền (cổ tức tiền, cổ phiếu thưởng, chia tách), lần đồng bộ giá hạ giá đóng cửa của mọi phiên trước theo cùng tỷ lệ.

- Mỗi lần chạy, mã đang có trong tài khoản ảo được ghi mốc giá đóng cửa của phiên mới nhất trong cache (`paper_marks`,
  không ghi đè).
- So mốc của phiên liền trước với giá cache hiện tại của cùng phiên đó. Lệch quá `TOLERANCE` thì phiên mới nhất là ngày
  không hưởng quyền: mỗi tài khoản giữ mã cuối phiên liền trước được bù tiền = số cổ phiếu × (mốc − giá đã điều chỉnh),
  ghi `paper_rights` và dòng sổ cái `rights`. Tổng tài sản không đổi vì quyền, nên ROI của giải công bằng.
- Mọi loại quyền đều quy ra tiền (không cộng thêm cổ phiếu); giá tăng vì gộp cổ phiếu thì trừ tiền.
- Chạy lặp an toàn: mỗi (tài khoản, mã, ngày) chỉ ghi một lần. Thiếu mốc của phiên liền trước (job không chạy hôm đó)
  thì không đoán, chỉ báo trong kết quả.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

from wyckoff.data.cache import cache_path, load_cache
from wyckoff.paper.quotes import CloseSource
from wyckoff.paper.store import PaperStore

logger = logging.getLogger(__name__)

TOLERANCE = 0.005          # lệch dưới 0,5% coi là sửa số liệu nhỏ, không phải quyền


@dataclass
class RightsResult:
    symbol: str
    ex_day: date | None = None
    mark_k: float | None = None
    adjusted_k: float | None = None
    accounts: int = 0          # số tài khoản được điều chỉnh (lần chạy này)
    amount_vnd: int = 0        # tổng tiền bù (lần chạy này)
    note: str | None = None    # thiếu mốc, thiếu giá
    holdings: list = field(default_factory=list)


def cache_closes(cache_dir: str | Path) -> CloseSource:
    """(ngày, đóng cửa) tăng dần từ `cache/<MÃ>_1D.csv`; không có file thì rỗng. Mỗi mã chỉ đọc đĩa một lần cho cả đời
    hàm trả về (quyền rồi Margin trong `paper_match.py` dùng chung), nên tạo hàm mới cho mỗi lần chạy job; danh sách trả
    về dùng chung, không sửa."""
    memo: dict[str, list[tuple[date, float]]] = {}

    def closes(symbol: str) -> list[tuple[date, float]]:
        key = symbol.upper()
        if key not in memo:
            df = load_cache(cache_path(cache_dir, symbol))
            memo[key] = [] if df is None else [(ts.date(), float(c)) for ts, c in df["close"].items()]
        return memo[key]
    return closes


def adjustment(mark_k: float, now_k: float, tolerance: float = TOLERANCE) -> bool:
    """Giá cache của một phiên cũ lệch khỏi mốc đã ghi quá ngưỡng: có điều chỉnh quyền."""
    return mark_k > 0 and abs(now_k / mark_k - 1) > tolerance


def apply_rights(store: PaperStore, closes: CloseSource, now: datetime, *, dry_run: bool = False,
                 tolerance: float = TOLERANCE) -> list[RightsResult]:
    """Ghi mốc và bù quyền cho mọi mã đang có trong tài khoản ảo. `dry_run`: tính, không ghi."""
    out = []
    for symbol in store.held_symbols():
        rows = closes(symbol)
        if not rows:
            out.append(RightsResult(symbol, note="không có giá trong cache"))
            continue
        latest, latest_k = rows[-1]
        res = RightsResult(symbol)
        mark = store.last_mark(symbol, latest)
        if len(rows) >= 2 and mark is not None:
            prev_day = rows[-2][0]
            m_day, m_k = mark
            if m_day != prev_day:
                res.note = f"thiếu mốc phiên {prev_day:%d/%m/%Y}, không xét quyền"
            else:
                now_k = float(rows[-2][1])
                if adjustment(m_k, now_k, tolerance):
                    res.ex_day, res.mark_k, res.adjusted_k = latest, m_k, now_k
                    for h in store.holdings_at(symbol, prev_day):
                        amount = round(h.quantity * (m_k - now_k) * 1000)
                        res.holdings.append((h, amount))
                        if dry_run or store.add_rights(h, symbol, latest, m_k, now_k, amount, now):
                            res.accounts += 1
                            res.amount_vnd += amount
                    logger.info("Quyền %s ngày %s: mốc %s, đã điều chỉnh %s, %d tài khoản", symbol, latest, m_k, now_k,
                                res.accounts)
        if not dry_run:
            store.add_mark(symbol, latest, float(latest_k), now)
        out.append(res)
    return out
