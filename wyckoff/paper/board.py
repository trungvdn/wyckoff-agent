"""Tab Bảng giá của Đầu tư giả lập (#85, docs/paper-trading.md#bảng-giá): giá cuối phiên của mọi mã có nến ngày trong
`cache/`, kiểu bảng điện (Trần, Sàn, TC, Giá khớp, +/-, Tổng KL).

Giá khớp = đóng cửa phiên mới nhất của mã, TC = đóng cửa phiên liền trước, Trần / Sàn tính từ TC theo biên độ và bước giá
của sàn (`price_band`), Cao / Thấp của phiên mới nhất. Chỉ đọc hai dòng cuối mỗi file CSV (đệm theo thời điểm sửa file),
không chạy phân tích Wyckoff. 3 bước giá mua bán và nước ngoài (NN mua, NN bán, Room) ghép từ Bước giá (`merge_depth`):
ảnh chụp cuối phiên cùng phiên với giá trong `cache/`, hoặc trong phiên là dữ liệu trực tiếp (chỉ admin, route quyết).
Giá trong `cache/` là giá đã điều chỉnh, nên ngày không hưởng quyền TC có thể khác giá tham chiếu thật của sàn.
Không gọi mạng; không có dữ liệu người dùng (cờ "đang giữ" do route thêm).
"""
from __future__ import annotations

import os
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from wyckoff.data.cache import cache_path
from wyckoff.paper.rules import BANDS_PCT, price_band, to_vnd

GROUPS = ("vn30", "vn100", "hose", "upcom", "held")
# UPCOM (và mã HNX chuyển sang HOSE từ 28/12/2026) chỉ đồng bộ mã đủ thanh khoản (scripts/sync_liquid.py): trung vị giá
# trị khớp `LIQUID_SESSIONS` phiên gần nhất
LIQUID_MIN_VALUE_BN = 0.5       # tỷ đồng mỗi phiên
LIQUID_SESSIONS = 20
LIQUID_GROUPS = ("upcom",)


@dataclass(frozen=True)
class Tail:
    """Hai phiên cuối của một mã: (ngày, đóng cửa nghìn đồng, khối lượng, cao, thấp)."""
    last: tuple[date, float, float, float, float]
    prev: tuple[date, float, float, float, float] | None


_TAILS: dict[str, tuple[float, Tail | None]] = {}


def _parse(line: str) -> tuple[date, float, float, float, float] | None:
    parts = line.strip().split(",")
    if len(parts) < 6:
        return None
    try:
        return (date.fromisoformat(parts[0][:10]), float(parts[4]), float(parts[5] or 0), float(parts[2]),
                float(parts[3]))
    except ValueError:
        return None


def read_tail(path: Path) -> Tail | None:
    """Hai dòng cuối của file nến ngày (đệm theo mtime). File thiếu hay hỏng thì None."""
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        return None
    key = str(path)
    hit = _TAILS.get(key)
    if hit is not None and hit[0] == mtime:
        return hit[1]
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            size = f.tell()
            f.seek(max(0, size - 400))
            lines = [x for x in f.read().decode("utf-8", "replace").splitlines() if x.strip()]
    except OSError:
        return None
    rows = [r for r in (_parse(x) for x in lines[-3:]) if r is not None]
    tail = Tail(rows[-1], rows[-2] if len(rows) > 1 else None) if rows else None
    _TAILS[key] = (mtime, tail)
    return tail


SPARK_SESSIONS = 30       # số phiên của đường giá nhỏ ở cột mã trang Đặt lệnh
_SPARKS: dict[str, tuple[float, list[float]]] = {}


def read_closes(path: Path, sessions: int = SPARK_SESSIONS) -> list[float]:
    """Đóng cửa `sessions` phiên cuối của file nến ngày (đệm theo mtime), cũ trước mới sau. File thiếu hay hỏng thì rỗng."""
    try:
        mtime = os.path.getmtime(path)
        hit = _SPARKS.get(str(path))
        if hit is not None and hit[0] == mtime:
            return hit[1][-sessions:]
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            f.seek(max(0, f.tell() - SPARK_SESSIONS * 160))
            lines = f.read().decode("utf-8", "replace").splitlines()[1:]    # dòng đầu có thể bị cắt giữa chừng (hoặc là tiêu đề)
    except OSError:
        return []
    out = [r[1] for r in (_parse(x) for x in lines) if r is not None][-SPARK_SESSIONS:]
    _SPARKS[str(path)] = (mtime, out)
    return out[-sessions:]


CANDLE_SESSIONS = 60      # số nến ngày của ngăn chi tiết mã ở Bảng giá
AVG_SESSIONS = 20         # số phiên của khối lượng trung bình (cột So TB20)


def read_candles(path: Path, sessions: int = CANDLE_SESSIONS) -> list[dict[str, Any]]:
    """`sessions` nến ngày cuối của file, cũ trước mới sau: t, o, h, l, c (nghìn đồng), v (cổ phiếu). File thiếu thì rỗng."""
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            f.seek(max(0, f.tell() - (sessions + 1) * 160))
            lines = f.read().decode("utf-8", "replace").splitlines()[1:]    # dòng đầu có thể bị cắt, hoặc là tiêu đề
    except OSError:
        return []
    out = []
    for line in lines:
        row = _parse(line)
        if row is None:
            continue
        try:
            opened = float(line.split(",")[1])
        except ValueError:
            continue
        out.append({"t": row[0].isoformat(), "o": opened, "h": row[3], "l": row[4], "c": row[1], "v": int(row[2])})
    return out[-sessions:]


_AVGS: dict[str, tuple[float, tuple[float | None, float | None]]] = {}


def volume_averages(path: Path) -> tuple[float | None, float | None]:
    """Khối lượng trung bình `AVG_SESSIONS` phiên (đệm theo mtime): (các phiên trước phiên cuối của file, tính cả phiên
    cuối). Số đầu so với giá cuối phiên, số sau so với phiên hôm nay đang chạy. Thiếu phiên thì None."""
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        return None, None
    hit = _AVGS.get(str(path))
    if hit is not None and hit[0] == mtime:
        return hit[1]
    vols = [x["v"] for x in read_candles(path, AVG_SESSIONS + 1)]

    def mean(xs: list[int]) -> float | None:
        return sum(xs) / len(xs) if len(xs) == AVG_SESSIONS and sum(xs) > 0 else None

    out = (mean(vols[:-1]), mean(vols[-AVG_SESSIONS:]))
    _AVGS[str(path)] = (mtime, out)
    return out


def finish_row(row: dict[str, Any], session_day: str | None) -> dict[str, Any]:
    """Số suy ra sau khi đã ghép Bước giá: % khối lượng so với trung bình 20 phiên, giá trị khớp ước tính (đồng), tổng dư
    mua, dư bán của 3 mức giá, nước ngoài mua ròng. `stale`: giá của phiên cũ hơn `session_day`, kể cả khi mã khác trong
    nhóm đang trực tiếp còn mã này chưa có giá hôm nay. Bỏ hai trường trung bình nội bộ."""
    out = {k: v for k, v in row.items() if k not in ("avg_volume", "avg_volume_next")}
    avg = row.get("avg_volume_next") if row["live"] and row["session"] != row.get("cache_session") else row.get("avg_volume")
    out.pop("cache_session", None)
    f = row["foreign"]
    out.update(volume_pct=round(row["volume"] / avg * 100) if avg else None,
               value=to_vnd(row["price"]) * row["volume"] if row["price"] is not None else None,
               bid_total=sum(int(x["qty"] or 0) for x in row["bid"]) if row["bid"] else None,
               offer_total=sum(int(x["qty"] or 0) for x in row["offer"]) if row["offer"] else None,
               foreign_net=f["buy"] - f["sell"] if f and f["buy"] is not None and f["sell"] is not None else None,
               stale=row["session"] != session_day)
    return out


def sparks(cache_dir: str | Path, symbols: Iterable[str]) -> dict[str, list[float]]:
    """Đường giá nhỏ theo mã; mã chưa có nến thì không có trong kết quả."""
    rows = {s: read_closes(cache_path(cache_dir, s)) for s in symbols}
    return {s: v for s, v in rows.items() if len(v) > 1}


def board(cache_dir: str | Path, symbols: Iterable[str], exchange_of: dict[str, str],
          names: dict[str, str] | None = None, sector_of: dict[str, str] | None = None,
          exchange_on: Callable[[str, date], str | None] | None = None) -> dict[str, Any]:
    """Một dòng mỗi mã có nến trong `cache_dir`. `exchange_of`: sàn theo mã (HOSE, HNX, UPCOM); thiếu thì không có Trần,
    Sàn. `exchange_on(mã, phiên)`: sàn của mã ở phiên đang hiện, để Trần, Sàn của phiên trước khi chuyển sàn vẫn theo biên
    độ sàn cũ; không truyền thì dùng `exchange_of`. `names`: tên công ty cho ô tìm. `sector_of`: tên ngành theo mã (`config/sectors.yaml`) cho bản đồ nhiệt.
    `session_day`: phiên mới nhất trong cả bảng; dòng có phiên cũ hơn (mã tạm ngừng, chưa đồng bộ) có `stale`."""
    rows = []
    for sym in sorted(set(symbols)):
        tail = read_tail(cache_path(cache_dir, sym))
        if tail is None:
            continue
        day, close, volume, high, low = tail.last
        ref = tail.prev[1] if tail.prev else None
        ex = exchange_of.get(sym, "").upper() or None
        floor = ceiling = None
        band_ex = (exchange_on(sym, day) or "").upper() if exchange_on else ex
        if ref and band_ex in BANDS_PCT:
            floor, ceiling = price_band(ref, band_ex)
        change = round(close - ref, 4) if ref else None
        avg, avg_next = volume_averages(cache_path(cache_dir, sym))
        rows.append({"symbol": sym, "name": (names or {}).get(sym), "exchange": ex, "session": day.isoformat(), "price": close, "ref": ref,
                     "floor": floor, "ceiling": ceiling, "change": change,
                     "change_pct": round((close - ref) / ref * 100, 2) if ref else None,
                     "volume": int(volume), "high": high, "low": low, "bid": [], "offer": [], "foreign": None,
                     "last_qty": None, "live": False, "sector": (sector_of or {}).get(sym),
                     "avg_volume": avg, "avg_volume_next": avg_next, "cache_session": day.isoformat()})
    session = max((r["session"] for r in rows), default=None)
    for r in rows:
        r["stale"] = r["session"] != session
    return {"session_day": session, "rows": rows}


def merge_depth(row: dict[str, Any], data: dict[str, Any], *, live: bool) -> dict[str, Any]:
    """Ghép Bước giá (`depth_view` hoặc ảnh chụp cuối phiên) vào một dòng bảng giá: 3 mức giá mua, bán tốt nhất và nước
    ngoài. `live`: dữ liệu trong phiên hôm nay, khi đó giá khớp, Tổng KL, Cao, Thấp cũng lấy từ lệnh khớp và TC là giá
    tham chiếu hôm nay (`secdef`, thiếu thì đóng cửa phiên trước trong `cache/`). Trong phiên mà mã chưa khớp lệnh nào
    (mới có dư mua bán, nước ngoài) thì vẫn là dòng của hôm nay: Trần, Sàn, TC hôm nay, giá khớp, Cao, Thấp trống, Tổng
    KL 0, thay vì giá và TC của phiên trước lẫn với bước giá hôm nay. Không đổi `row` gốc."""
    out = {**row, "bid": [dict(x) for x in (data.get("bid") or [])[:3]],
           "offer": [dict(x) for x in (data.get("offer") or [])[:3]]}
    f = data.get("foreign")
    out["foreign"] = {"buy": f.get("buy"), "sell": f.get("sell"), "room": f.get("room")} if f else None
    trade = data.get("trade")
    out["last_qty"] = int(trade["qty"]) if trade and trade.get("qty") is not None else None   # KL lệnh khớp cuối
    if not live:
        return out
    ref = data.get("ref") or row["price"]
    floor, ceiling = data.get("floor"), data.get("ceiling")
    if (floor is None or ceiling is None) and row["exchange"] in BANDS_PCT:
        floor, ceiling = price_band(ref, row["exchange"])
    session = data.get("session") or row["session"]
    if not (trade and trade.get("price")):
        out.update(price=None, ref=ref, floor=floor, ceiling=ceiling, change=None, change_pct=None, volume=0,
                   high=None, low=None, live=True, stale=False, session=session)
        return out
    price = trade["price"]
    out.update(price=price, ref=ref, floor=floor, ceiling=ceiling, change=round(price - ref, 4),
               change_pct=round((price - ref) / ref * 100, 2),
               volume=int(trade["volume"]) if trade.get("volume") is not None else 0,
               high=trade.get("high") if trade.get("high") is not None else price,
               low=trade.get("low") if trade.get("low") is not None else price,
               live=True, stale=False, session=session)
    return out
