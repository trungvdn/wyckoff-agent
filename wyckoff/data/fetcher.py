"""Lấy dữ liệu OHLCV ngày và chuẩn hóa: DNSE Open API trực tiếp (`data.provider: dnse`, #46) hoặc vnstock 6.

`price_source` / `index_price_source` chọn nguồn theo `DataConfig.provider`. Với `dnse`, nguồn chính là
`wyckoff/data/dnse_ohlc.py`; vnstock (nếu có cài và `vnstock_fallback`) chỉ là dự phòng khi DNSE lỗi.

vnstock 6 (từ 11/2026) chỉ lấy dữ liệu qua Open API chính thức của công ty chứng khoán
(`dnse`, `ssi`, `tcbs`, `fhsc`), mỗi nguồn cần khóa riêng của người dùng
(`vnstock-oapi keys set <nguồn>`). Không còn `Quote`, `Vnstock`, `Listing` và nguồn VCI, KBS.

`Market(nguồn).equity(mã).ohlcv(start, end, interval="1D", compat="v6")` trả giá theo nghìn đồng.
Một nguồn có thể trả về ít lịch sử hơn yêu cầu, nên `vnstock_source` thử lần lượt nhiều chiến
lược và chọn kết quả đầu tiên phủ đủ khoảng ngày; nếu không có, trả về kết quả phủ xa nhất kèm
cảnh báo. Nguồn thiếu khóa thì bỏ qua các chiến lược còn lại của nguồn đó.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Callable
from zoneinfo import ZoneInfo

import pandas as pd

if TYPE_CHECKING:
    from wyckoff.config import DataConfig

logger = logging.getLogger(__name__)

# (symbol, start 'YYYY-MM-DD', end 'YYYY-MM-DD') -> DataFrame thô
OHLCVSource = Callable[[str, str, str], pd.DataFrame]

OHLCV_COLUMNS = ["open", "high", "low", "close", "volume"]
_DATE_ALIASES = ("time", "date", "tradingdate", "trading_date", "datetime")


# ------------------------------------------------------------------ chuẩn hóa

def normalize_ohlcv(raw: pd.DataFrame) -> pd.DataFrame:
    """Chuẩn về index `date` (tz-naive, chuẩn hóa về 00:00) + cột open/high/low/close/volume."""
    df = raw.copy()
    df.columns = [str(c).strip().lower() for c in df.columns]
    if df.index.name and str(df.index.name).lower() in _DATE_ALIASES:
        df = df.reset_index()
        df.columns = [str(c).strip().lower() for c in df.columns]
    date_col = next((c for c in _DATE_ALIASES if c in df.columns), None)
    if date_col is None:
        raise ValueError(f"Không tìm thấy cột ngày trong {list(df.columns)}")
    missing = [c for c in OHLCV_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Thiếu cột {missing}")
    dates = pd.to_datetime(df[date_col])
    if getattr(dates.dt, "tz", None) is not None:
        dates = dates.dt.tz_localize(None)
    out = df[OHLCV_COLUMNS].astype(float)
    out.index = pd.DatetimeIndex(dates.dt.normalize(), name="date")
    out = out[~out.index.duplicated(keep="last")].sort_index()
    return out


def covers(df: pd.DataFrame, start: str, tolerance_days: int = 15) -> bool:
    """Dữ liệu có bắt đầu không muộn hơn `start` + tolerance_days (bù nghỉ Tết, lễ)?"""
    return len(df) > 0 and df.index[0] <= pd.Timestamp(start) + pd.Timedelta(days=tolerance_days)


# ------------------------------------------------------------ giới hạn lượt gọi

class RateLimitError(RuntimeError):
    """Hết hạn mức lượt gọi theo phút: chờ rồi thử lại sẽ được."""


class QuotaExhaustedError(RuntimeError):
    """Hết hạn mức theo ngày / tháng: chờ vài phút không giúp được."""


def classify_quota_error(exc: Exception) -> type[RuntimeError] | None:
    if getattr(exc, "kind", None) == "rate_limit":   # vnstock 6: errors.RateLimitError
        return RateLimitError
    msg = str(exc).lower()
    if "hạn mức" in msg or "quota" in msg or "rate limit" in msg or "too many requests" in msg or " 429" in msg:
        if any(k in msg for k in ("theo ngày", "theo tháng", "per day", "per month", "daily", "monthly")):
            return QuotaExhaustedError
        return RateLimitError
    return None


# ------------------------------------------------------------ chiến lược tải

@dataclass(frozen=True)
class Strategy:
    name: str
    fetch: OHLCVSource
    source: str = ""        # nguồn của chiến lược: thiếu khóa thì bỏ qua các chiến lược cùng nguồn
    final: bool = False     # có dữ liệu là dùng luôn dù không phủ từ start (mã niêm yết muộn): nguồn chính thức


# Lỗi vnstock 6 (thuộc tính `kind`) mà thử lại cùng nguồn không giúp được: thiếu khóa, sai khóa, nguồn bị tắt
_SKIP_SOURCE_KINDS = frozenset({"credential", "auth", "policy", "unsupported"})

KEY_HINT = (
    "vnstock 6 cần khóa của nguồn: chạy `vnstock-oapi keys set <nguồn>` (dnse, ssi, tcbs, fhsc) "
    "rồi `python scripts/check_vnstock.py`"
)


def fetch_with_fallback(
    symbol: str, start: str, end: str, strategies: list[Strategy], tolerance_days: int = 15
) -> pd.DataFrame:
    """Thử từng chiến lược; trả về kết quả đầu tiên phủ đủ, nếu không thì kết quả phủ xa nhất."""
    best: tuple[str, pd.DataFrame] | None = None
    errors: list[str] = []
    skipped: set[str] = set()
    for st in strategies:
        if st.source and st.source in skipped:
            continue
        try:
            df = normalize_ohlcv(st.fetch(symbol, start, end))
        except Exception as exc:  # noqa: BLE001 - ghi lại rồi thử chiến lược kế tiếp
            quota = classify_quota_error(exc)
            if quota is not None:   # các chiến lược khác cũng sẽ bị chặn và tốn thêm lượt gọi -> dừng ngay
                raise quota(f"{symbol}: {type(exc).__name__}: {str(exc).splitlines()[0]}") from exc
            errors.append(f"{st.name}: {type(exc).__name__}: {exc}")
            logger.info("Chiến lược '%s' lỗi: %s", st.name, exc)
            if st.source and getattr(exc, "kind", None) in _SKIP_SOURCE_KINDS:
                skipped.add(st.source)
            continue
        if df.empty:
            errors.append(f"{st.name}: rỗng")
            continue
        logger.info("Chiến lược '%s': %d phiên, %s -> %s", st.name, len(df), df.index[0].date(), df.index[-1].date())
        if st.final or covers(df, start, tolerance_days):
            return df
        if best is None or df.index[0] < best[1].index[0]:
            best = (st.name, df)
    if best is None:
        hint = f" {KEY_HINT}." if skipped - {DNSE_API} else ""
        raise RuntimeError(f"Không lấy được dữ liệu {symbol}. " + " | ".join(errors) + hint)
    logger.warning(
        "%s: không chiến lược nào phủ từ %s; dùng '%s' (từ %s). Kiểm tra nguồn và khóa vnstock "
        "bằng `python scripts/check_vnstock.py %s`.",
        symbol, start, best[0], best[1].index[0].date(), symbol,
    )
    return best[1]


class VnstockVersionError(RuntimeError):
    """Bản vnstock đang cài không phải thế hệ 6."""

    kind = "unsupported"


def _market(source: str):  # noqa: ANN202 - vnstock.Market, import muộn để test và server không cần gói
    import vnstock

    version = str(getattr(vnstock, "__version__", "6"))
    if not version.split(".")[0].isdigit() or int(version.split(".")[0]) < 6:
        raise VnstockVersionError(f"Cần vnstock >= 6, đang cài {version}")
    return vnstock.Market(source.lower())


def _equity_ohlcv(source: str) -> OHLCVSource:
    """Nến ngày của cổ phiếu: Market(nguồn).equity(mã).ohlcv, giá nghìn đồng (hồ sơ v6)."""

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return _market(source).equity(symbol).ohlcv(start=start, end=end, interval="1D", compat="v6")

    return _fetch


def _index_ohlcv(source: str) -> OHLCVSource:
    """Nến ngày của chỉ số (VNINDEX, HNXINDEX...): Market(nguồn).index(mã).ohlcv, đơn vị điểm."""

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return _market(source).index(symbol).ohlcv(start=start, end=end, interval="1D", compat="v6")

    return _fetch


def _strategies(make: Callable[[str], OHLCVSource], label: str, sources: tuple[str, ...], chunk_days: int) -> list[Strategy]:
    """Mỗi nguồn hai chiến lược: cả khoảng ngày một lần, rồi chia đoạn `chunk_days` ngày."""
    out: list[Strategy] = []
    seen: set[str] = set()
    for src in sources:
        key = src.lower()
        if key in seen:
            continue
        seen.add(key)
        out += [
            Strategy(f"{label}[{key}]", make(key), key),
            Strategy(f"{label} chia đoạn {chunk_days} ngày[{key}]", chunked(make(key), chunk_days), key),
        ]
    return out


def chunked(fetch: OHLCVSource, chunk_days: int = 365, overlap_days: int = 7) -> OHLCVSource:
    """Tải theo từng đoạn `chunk_days` ngày (phòng khi nguồn giới hạn độ dài mỗi lần gọi)."""

    if chunk_days <= overlap_days:
        raise ValueError("chunk_days phải lớn hơn overlap_days")

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        parts: list[pd.DataFrame] = []
        s, e_all = pd.Timestamp(start), pd.Timestamp(end)
        while s <= e_all:
            e = min(s + timedelta(days=chunk_days), e_all)
            raw = fetch(symbol, s.strftime("%Y-%m-%d"), e.strftime("%Y-%m-%d"))
            if raw is not None and len(raw):
                parts.append(normalize_ohlcv(raw))
            if e >= e_all:
                break
            s = e - timedelta(days=overlap_days)  # chồng lấn để kiểm tra giá nối giữa hai đoạn
        if not parts:
            return pd.DataFrame(columns=["time", *OHLCV_COLUMNS])
        for a, b in zip(parts, parts[1:]):
            common = a.index.intersection(b.index)
            if len(common) and ((a.loc[common, "close"] / b.loc[common, "close"] - 1).abs() > 1e-3).any():
                logger.warning("Giá ở vùng nối giữa hai đoạn không khớp (%s) -> kiểm tra điều chỉnh giá", common[0].date())
        out = pd.concat(parts)
        out = out[~out.index.duplicated(keep="last")].sort_index()
        return out.reset_index().rename(columns={"date": "time"})

    return _fetch


def vnstock_source(
    source: str = "DNSE",
    fallback_sources: tuple[str, ...] = ("SSI",),
    chunk_days: int = 365,
    tolerance_days: int = 15,
) -> OHLCVSource:
    """Nguồn cổ phiếu với chuỗi dự phòng (dừng ở chiến lược đầu tiên phủ đủ): nguồn chính cả khoảng
    ngày, nguồn chính chia đoạn theo năm, rồi lần lượt từng nguồn dự phòng như vậy.
    Giá phải là giá đã điều chỉnh; `check_adjustment` và vùng chồng lấn khi cập nhật cache tự kiểm tra.
    """
    strategies = _strategies(_equity_ohlcv, "Market.equity.ohlcv", (source, *fallback_sources), chunk_days)

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return fetch_with_fallback(symbol, start, end, strategies, tolerance_days)

    return _fetch


DNSE_API = "dnse_api"   # nhãn nguồn của DNSE trực tiếp, khác "dnse" của vnstock


def _vnstock_installed() -> bool:
    import importlib.util

    return importlib.util.find_spec("vnstock") is not None


def price_source(cfg: "DataConfig") -> OHLCVSource:
    """Nguồn cổ phiếu theo cấu hình: `dnse` thì DNSE trực tiếp, dự phòng vnstock; còn lại vnstock như cũ."""
    if cfg.provider != "dnse":
        return vnstock_source(cfg.source, cfg.fallback_sources, cfg.chunk_days, cfg.coverage_tolerance_days)
    from wyckoff.data.dnse_ohlc import dnse_ohlcv

    strategies = [Strategy("DNSE /price/ohlc", dnse_ohlcv("STOCK"), DNSE_API, final=True)]
    if cfg.vnstock_fallback and _vnstock_installed():
        strategies += _strategies(_equity_ohlcv, "Market.equity.ohlcv", (cfg.source, *cfg.fallback_sources), cfg.chunk_days)

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return fetch_with_fallback(symbol, start, end, strategies, cfg.coverage_tolerance_days)

    return _fetch


def index_price_source(cfg: "DataConfig", index_source: str = "DNSE") -> OHLCVSource:
    """Nguồn chỉ số theo cấu hình, cùng thứ tự như `price_source` (`type=INDEX` với DNSE trực tiếp)."""
    if cfg.provider != "dnse":
        return vnstock_index_source(index_source, cfg.chunk_days, cfg.coverage_tolerance_days,
                                    fallback_sources=cfg.fallback_sources)
    from wyckoff.data.dnse_ohlc import dnse_ohlcv

    strategies = [Strategy("DNSE /price/ohlc INDEX", dnse_ohlcv("INDEX"), DNSE_API, final=True)]
    if cfg.vnstock_fallback and _vnstock_installed():
        strategies += _strategies(_index_ohlcv, "Market.index.ohlcv", (index_source, *cfg.fallback_sources), cfg.chunk_days)

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return fetch_with_fallback(symbol, start, end, strategies, cfg.coverage_tolerance_days)

    return _fetch


def vnstock_index_source(
    source: str = "DNSE",
    chunk_days: int = 365,
    tolerance_days: int = 15,
    fallback_sources: tuple[str, ...] = ("SSI",),
) -> OHLCVSource:
    """Nguồn chỉ số với chuỗi dự phòng, cùng thứ tự như `vnstock_source`."""
    strategies = _strategies(_index_ohlcv, "Market.index.ohlcv", (source, *fallback_sources), chunk_days)

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        return fetch_with_fallback(symbol, start, end, strategies, tolerance_days)

    return _fetch


# ------------------------------------------------------------ kiểm tra dữ liệu

def validate_ohlcv(df: pd.DataFrame) -> list[str]:
    """Trả về danh sách cảnh báo chất lượng dữ liệu (không sửa dữ liệu)."""
    issues: list[str] = []
    if df[OHLCV_COLUMNS].isna().any().any():
        issues.append(f"Có {int(df[OHLCV_COLUMNS].isna().any(axis=1).sum())} phiên chứa NaN")
    bad_hl = df["high"] < df["low"]
    if bad_hl.any():
        issues.append(f"high < low ở {list(df.index[bad_hl].strftime('%Y-%m-%d'))}")
    out_of_bar = (df["close"] > df["high"]) | (df["close"] < df["low"]) | (df["open"] > df["high"]) | (
        df["open"] < df["low"]
    )
    if out_of_bar.any():
        issues.append(f"open/close nằm ngoài [low, high] ở {int(out_of_bar.sum())} phiên")
    zero_vol = df["volume"] <= 0
    if zero_vol.any():
        issues.append(f"volume <= 0 ở {int(zero_vol.sum())} phiên")
    return issues


def check_adjustment(df: pd.DataFrame, price_limit: float = 0.07, tolerance: float = 0.005) -> pd.DataFrame:
    """Phát hiện dấu hiệu giá CHƯA điều chỉnh.

    Trên HOSE, |close_t / close_{t-1} - 1| không thể vượt biên độ 7% (giá tham chiếu = close
    phiên trước). Chuỗi đã điều chỉnh giữ nguyên tỉ lệ này. Vi phạm thường là ngày GDKHQ
    chưa được điều chỉnh (hoặc phiên đầu sau khi tạm ngừng giao dịch).
    """
    change = df["close"].pct_change()
    mask = change.abs() > price_limit + tolerance
    return pd.DataFrame({"prev_close": df["close"].shift(1)[mask], "close": df["close"][mask], "change": change[mask]})


def drop_incomplete_today(
    df: pd.DataFrame, now: datetime | None = None, close_hour: int = 15, tz: str = "Asia/Ho_Chi_Minh"
) -> pd.DataFrame:
    """Bỏ nến của ngày hôm nay nếu phiên chưa đóng cửa (tránh dùng nến dang dở)."""
    now = now or datetime.now(ZoneInfo(tz))
    if now.tzinfo is None:
        now = now.replace(tzinfo=ZoneInfo(tz))
    now = now.astimezone(ZoneInfo(tz))
    today = pd.Timestamp(now.date())
    if now.hour < close_hour and len(df) and df.index[-1] >= today:
        logger.info("Bỏ nến %s vì phiên chưa kết thúc", today.date())
        return df[df.index < today]
    return df
