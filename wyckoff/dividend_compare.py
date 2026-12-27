"""Cổ tức hay gửi tiết kiệm (#110, docs/dividend-deposit.md): cùng một số vốn, mua một mã rồi nhận cổ tức hay gửi tiết kiệm
kỳ hạn 12 tháng thì tới hôm nay mỗi bên có bao nhiêu. Chỉ mô tả quá khứ, không dự báo, không khuyến nghị.

Phần tính là hàm thuần. Mọi số tiền trả về là tỷ lệ trên vốn ban đầu (1.0 = đúng số vốn): mô phỏng tuyến tính theo vốn, nên
giao diện nhân với số tiền đang nhập (`web/lib/dividends.ts`) và số tiền không gửi lên server.

Dữ liệu đợt chia và lãi suất đi qua `DividendSource`, `DepositSource`. Bản mặc định đọc `config/*.csv` nhập tay; nối API thật
thì viết một lớp có cùng hàm rồi truyền vào, phần tính không đổi.
"""
from __future__ import annotations

import csv
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

import numpy as np
import pandas as pd

from wyckoff.indicators.ticks import tick_bands

CONFIG_DIR = Path(__file__).resolve().parents[1] / "config"
YEARS = (1, 3, 5, 10)
MAX_RATE_PCT = 20.0
DIVIDEND_TAX_PCT = 5.0       # thuế thu nhập cá nhân trên cổ tức tiền mặt, công ty khấu trừ lúc trả
STALE_TOLERANCE = 0.003      # giá trong cache lệch quá 0,3% so với giá sau đợt chia gần nhất: có đợt mới chưa nhập


@dataclass(frozen=True)
class Dividend:
    ex_day: pd.Timestamp                 # ngày giao dịch không hưởng quyền
    pay_day: pd.Timestamp                # ngày tiền hoặc cổ phiếu về tài khoản
    cash: float                          # đồng mỗi cổ phiếu, trước thuế
    stock: float                         # số cổ phiếu được chia thêm cho mỗi cổ phiếu đang giữ (0.15 = 15%)
    close_before: float | None = None    # giá đóng cửa thật của phiên liền trước, đồng; đợt chưa tới thì để trống
    rights: float = 0.0                  # quyền mua thêm cho mỗi cổ phiếu đang giữ, chốt cùng ngày (0.1 = 10 cổ phiếu được mua 1); không phải cổ tức
    rights_price: float = 0.0            # giá mua theo quyền, đồng
    anchor: tuple[pd.Timestamp, float] | None = None    # phiên khác và giá đóng cửa thật của nó để quy giá, khi giá nguồn ở phiên liền trước bị sai

    def reference(self, close: float) -> float:
        """Giá tham chiếu của ngày không hưởng quyền, từ giá đóng cửa phiên liền trước."""
        return (close - self.cash + self.rights * self.rights_price) / (1 + self.stock + self.rights)

    def rights_shares(self, close: float) -> float:
        """Bán quyền mua ở giá lý thuyết rồi mua lại cổ phiếu ngay thì mỗi cổ phiếu có thêm bao nhiêu; không phải bỏ thêm vốn."""
        ref = self.reference(close)
        return self.rights * max(0.0, 1 - self.rights_price / ref) if self.rights else 0.0


@dataclass(frozen=True)
class DepositRate:
    day: pd.Timestamp
    pct: float                           # %/năm, kỳ hạn 12 tháng
    estimated: bool = False              # chưa có nguồn, tạm lấy mức gần nhất


class DividendSource(Protocol):
    def symbols(self) -> list[str]: ...
    def events(self, symbol: str) -> list[Dividend]: ...
    def early_closes(self, symbol: str) -> pd.Series | None:
        """Giá đóng cửa thật (đồng) của các phiên trước khi cache/ có dữ liệu; None khi không cần."""


class DepositSource(Protocol):
    def rates(self) -> list[DepositRate]: ...


class DividendDataError(ValueError):
    """Chưa đủ dữ liệu để tính; thông báo hiện thẳng cho người dùng."""


class ShortHistory(DividendDataError):
    """Giá chưa lùi đủ số năm đang chọn; chọn ít năm hơn thì tính được."""


class StaleDividends(DividendDataError):
    """Giá đã điều chỉnh theo một đợt chia chưa có trong bảng: tính tiếp sẽ thiếu tiền của đợt đó."""


def _rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


class CsvData:
    """Nguồn mặc định: `dividends.csv`, `dividend_prices.csv`, `deposit_rates.csv` trong một thư mục, đọc một lần."""

    def __init__(self, folder: Path = CONFIG_DIR) -> None:
        self._events: dict[str, list[Dividend]] = {}
        for r in _rows(folder / "dividends.csv"):
            self._events.setdefault(r["symbol"], []).append(Dividend(
                pd.Timestamp(r["ex_date"]), pd.Timestamp(r["pay_date"]), float(r["cash_vnd"]), float(r["stock_ratio"]),
                float(r["close_before_vnd"]) if r["close_before_vnd"] else None, float(r["rights_ratio"] or 0), float(r["rights_price_vnd"] or 0),
                (pd.Timestamp(r["anchor_date"]), float(r["anchor_close_vnd"])) if r["anchor_date"] else None))
        early: dict[str, dict[pd.Timestamp, float]] = {}
        for r in _rows(folder / "dividend_prices.csv"):
            early.setdefault(r["symbol"], {})[pd.Timestamp(r["date"])] = float(r["close_vnd"])
        self._early = {s: pd.Series(v).sort_index() for s, v in early.items()}
        self._rates = [DepositRate(pd.Timestamp(r["day"]), float(r["rate_pct"]), r["estimated"] == "1") for r in _rows(folder / "deposit_rates.csv")]

    def symbols(self) -> list[str]:
        return sorted(self._events)

    def events(self, symbol: str) -> list[Dividend]:
        return self._events.get(symbol, [])

    def early_closes(self, symbol: str) -> pd.Series | None:
        return self._early.get(symbol)

    def rates(self) -> list[DepositRate]:
        return self._rates


@lru_cache(maxsize=1)
def default_data() -> CsvData:
    return CsvData()


def _snap(prices: np.ndarray, exchange: str) -> np.ndarray:
    """Về bước giá gần nhất của sàn (đồng), vì giá điều chỉnh trong cache chỉ có hai số lẻ của nghìn đồng."""
    step = np.zeros(len(prices))
    for start, tick in tick_bands(exchange):
        step[prices >= start * 1000 - tick * 500] = tick * 1000
    return np.round(prices / step) * step


def real_closes(adjusted: pd.Series, events: Sequence[Dividend], exchange: str = "HOSE") -> pd.Series:
    """Giá đóng cửa thật (đồng) từ giá đã điều chỉnh (đồng). Giữa hai đợt chia, giá điều chỉnh chỉ khác giá thật một hệ số;
    hệ số lấy từ giá thật của phiên trước mỗi đợt (`close_before`, hoặc `anchor` nếu có) nên không phụ thuộc cách nguồn giá điều chỉnh."""
    a = adjusted.to_numpy(dtype=float)
    out, hi, scale, newest = np.empty(len(a)), len(a), 1.0, True
    for e in sorted(events, key=lambda e: e.ex_day, reverse=True):
        i = int(adjusted.index.searchsorted(e.ex_day))
        if i >= len(a):
            continue                                        # đợt đã công bố nhưng chưa tới ngày
        if i == 0:
            break
        out[i:hi] = a[i:hi] * scale
        before = a[i - 1] * scale * (1 + e.stock + e.rights) + e.cash - e.rights * e.rights_price      # giá phiên trước suy ngược từ giá tham chiếu
        if newest and e.close_before and before < e.close_before * (1 - STALE_TOLERANCE):
            raise StaleDividends("Bảng cổ tức chưa có đợt chia mới nhất của mã này.")
        scale, hi, newest = (e.close_before or before) / a[i - 1], i, False
        if e.anchor and e.anchor[0] in adjusted.index:
            scale = e.anchor[1] / adjusted[e.anchor[0]]
    out[:hi] = a[:hi] * scale
    return pd.Series(_snap(out, exchange), index=adjusted.index)


def deposit_rate(rates: Sequence[DepositRate], day: pd.Timestamp) -> DepositRate:
    """Mức lãi suất có ngày gần `day` nhất (bảng ghi mỗi năm một mức vào cuối tháng 12)."""
    return min(rates, key=lambda r: abs((r.day - day).days))


def _books(opens: Sequence[pd.Timestamp], rates: Sequence[DepositRate], fixed_pct: float | None, compound: bool) -> list[dict[str, Any]]:
    """Các sổ 12 tháng nối nhau, lãi suất chốt lúc mở sổ. `base`: tổng tiền lúc mở sổ (gốc và lãi đã nhận)."""
    out, principal, paid = [], 1.0, 0.0
    for day in opens:
        r = DepositRate(day, fixed_pct) if fixed_pct is not None else deposit_rate(rates, day)
        interest = principal * r.pct / 100
        out.append({"rate": r.pct, "estimated": r.estimated, "base": principal + paid, "principal": principal, "interest": interest})
        if compound:
            principal += interest
        else:
            paid += interest
    return out


def simulate(closes: pd.Series, events: Sequence[Dividend], rates: Sequence[DepositRate], *, years: int, reinvest: bool, tax: bool,
             fixed_pct: float | None = None, fee_pct: float) -> dict[str, Any]:
    """Mua hết 1.0 vốn ở giá đóng cửa của phiên cuối cùng không sau ngày này `years` năm trước. Giữ trước ngày không hưởng quyền thì
    có quyền; tiền tính vào tài sản từ ngày đó (đang chờ về), tới ngày trả thì mua thêm ở giá đóng cửa hoặc giữ tiền mặt.

    `moves`: từng bước đã làm trong mỗi kỳ, theo thứ tự thời gian, để trang kể lại cách tính. `held_at`: số cổ phiếu ở đầu kỳ đầu
    (vừa mua xong) và cuối mỗi kỳ."""
    days, px = closes.index, closes.to_numpy(dtype=float)
    marks = [days[-1] - pd.DateOffset(years=years - k) for k in range(years + 1)]
    s = int(days.searchsorted(marks[0], side="right")) - 1
    if s < 0:
        raise ShortHistory(f"Giá mới có từ {days[0]:%d/%m/%Y}, chưa đủ {years} năm.")
    fee, keep = 1 + fee_pct / 100, 1 - (DIVIDEND_TAX_PCT / 100 if tax else 0)
    books = _books(marks[:-1], rates, fixed_pct, reinvest)
    # Sự kiện theo vị trí phiên: ngày không hưởng quyền không có trong giá thì tính ở phiên kế tiếp
    due: dict[int, list[Dividend]] = {}
    for e in events:
        if (i := int(days.searchsorted(e.ex_day))) > s and i < len(days):
            due.setdefault(i, []).append(e)
    held = held_once = 1 / fee / px[s]                       # held_once: chỉ cổ phiếu mua lúc đầu và phần được chia thêm từ đó
    cash, waiting = 0.0, []
    dividends, shares, stock, bank, k = [0.0] * years, [1.0] * years, [], [], 0      # shares: số cổ phiếu tăng mấy lần trong kỳ nhờ được chia thêm
    rights: list[pd.Timestamp] = []
    held_at, moves = [held], [[] for _ in range(years)]
    moves[0].append({"kind": "buy", "day": days[s], "price": px[s], "shares": held})
    for i in range(s, len(days)):
        day = days[i]
        while k < years - 1 and day > marks[k + 1]:
            k += 1
            held_at.append(held)
        for e in due.get(i, ()):
            if e.cash:
                amount = held * e.cash * keep
                waiting.append((e.pay_day, amount, e.ex_day))
                dividends[k] += amount
                moves[k].append({"kind": "cash", "day": e.ex_day, "pay_day": e.pay_day, "held": held, "per_share": e.cash, "amount": amount})
            bought = e.rights_shares(px[i - 1])
            if e.stock:
                moves[k].append({"kind": "stock", "day": e.ex_day, "held": held, "ratio_pct": e.stock * 100, "shares": held * e.stock})
            if e.rights:
                rights.append(e.ex_day)
                moves[k].append({"kind": "rights", "day": e.ex_day, "held": held, "ratio_pct": e.rights * 100, "price": e.rights_price,
                                 "reference": e.reference(px[i - 1]), "shares": held * bought})
            more = 1 + e.stock + bought
            held, held_once, shares[k] = held * more, held_once * more, shares[k] * (1 + e.stock)
        for w in [w for w in waiting if w[0] <= day]:
            waiting.remove(w)
            amount = w[1]
            if reinvest:
                got = amount / fee / px[i]
                held += got
                moves[k].append({"kind": "reinvest", "day": day, "ex_day": w[2], "amount": amount, "price": px[i], "shares": got})
            else:
                cash += amount
        stock.append(held * px[i] + cash + sum(w[1] for w in waiting))
        b, span = books[k], (marks[k + 1] - marks[k]).days
        bank.append(b["base"] + b["interest"] * min(1.0, max(0, (day - marks[k]).days) / span))
    return {
        "days": days[s:], "stock": stock, "bank": bank, "price_only": held_once * px[-1],
        "dividends": dividends, "shares": shares, "books": books, "marks": marks, "rights": rights, "held_at": [*held_at, held], "moves": moves,
        "pending": sum(w[1] for w in waiting), "pending_day": min((w[0] for w in waiting), default=None),
    }


def first_day(path: Path) -> pd.Timestamp | None:
    """Ngày của phiên đầu trong một file `cache/`, chỉ đọc hai dòng đầu."""
    try:
        with path.open(encoding="utf-8") as f:
            f.readline()
            text = f.readline().split(",")[0]
    except OSError:
        return None
    return pd.Timestamp(text) if text.strip() else None


def longest_years(first: pd.Timestamp | None, last: str | pd.Timestamp) -> int:
    """Số năm dài nhất trong `YEARS` tính được với giá từ `first`; chưa có giá hay chưa đủ một năm thì 0."""
    return max((y for y in YEARS if first is not None and pd.Timestamp(last) - pd.DateOffset(years=y) >= first), default=0)


def _iso(day: pd.Timestamp | None) -> str | None:
    return None if day is None else day.strftime("%Y-%m-%d")


def _r(x: float, digits: int = 12) -> float:
    return round(float(x), digits) + 0.0


def _move(m: dict[str, Any]) -> dict[str, Any]:
    """Một bước tính cho giao diện. Số cổ phiếu trên 1 đồng vốn rất nhỏ nên giữ 18 số lẻ: vốn 100 tỷ vẫn đúng tới phần mười triệu."""
    small = {"held", "shares", "amount"}
    return {key: _iso(v) if isinstance(v, pd.Timestamp) else v if isinstance(v, str) else _r(v, 18 if key in small else 6) for key, v in m.items()}


def compare_view(symbol: str, adjusted: pd.Series, dividends: DividendSource, deposits: DepositSource, *, years: int, reinvest: bool, tax: bool,
                 fixed_pct: float | None = None, fee_pct: float, exchange: str = "HOSE") -> dict[str, Any]:
    """Dữ liệu cho `/api/stocks/{mã}/dividends-vs-deposit`. `adjusted`: giá đóng cửa đã điều chỉnh, đồng."""
    if years not in YEARS:
        raise ValueError(f"Thời gian nắm giữ không hỗ trợ: {years}")
    events = dividends.events(symbol)
    closes, early = real_closes(adjusted, events, exchange), dividends.early_closes(symbol)
    if early is not None and len(closes):
        closes = pd.concat([early[early.index < closes.index[0]], closes])
    if closes.empty:
        raise DividendDataError("Chưa có dữ liệu giá.")
    r = simulate(closes, events, deposits.rates(), years=years, reinvest=reinvest, tax=tax, fixed_pct=fixed_pct, fee_pct=fee_pct)
    return {
        "symbol": symbol, "years": years, "reinvest": reinvest, "tax": tax, "fixed_rate_pct": fixed_pct,
        "from": _iso(r["days"][0]), "to": _iso(r["days"][-1]), "fee_pct": fee_pct, "tax_pct": DIVIDEND_TAX_PCT,
        "stock": {"total": _r(r["stock"][-1]), "price_only": _r(r["price_only"]), "dividends": _r(sum(r["dividends"])),
                  "pending": _r(r["pending"]), "pending_day": _iso(r["pending_day"])},
        "bank": {"total": _r(r["bank"][-1]), "interest": _r(sum(b["interest"] for b in r["books"]))},
        "periods": [{"from": _iso(start), "to": _iso(end), "dividend": _r(d), "stock_pct": _r((n - 1) * 100, 6), "interest": _r(b["interest"]),
                     "principal": _r(b["principal"]), "rate_pct": b["rate"], "estimated": b["estimated"],
                     "held": [_r(h, 18) for h in held], "moves": [_move(m) for m in moves]}
                    for start, end, d, n, b, held, moves in zip(r["marks"], r["marks"][1:], r["dividends"], r["shares"], r["books"],
                                                               zip(r["held_at"], r["held_at"][1:]), r["moves"])],
        "rights_days": [_iso(d) for d in r["rights"]],
        "series": {"days": [_iso(d) for d in r["days"]], "stock": [_r(v, 8) for v in r["stock"]], "bank": [_r(v, 8) for v in r["bank"]]},
    }
