"""Ngành và EPS từ FHSC Open API qua `vnstock` 6 cho `scripts/sync_fundamentals.py --fetch` (docs/data-source.md#chỉ-số-cơ-bản).

Hàm của vnstock 6.0.0 đã dò trên máy ngày 28/11/2026 (`help(...)` và schema route):

- `Market("fhsc").equity.screener(exchange=...)`: mọi cổ phiếu của một sàn (FHSC phân trang 50 dòng, vnstock tự gom), cột
  `symbol, name, exchange, sector_slug, close, market_cap, outstanding_shares, pe, pb, eps, ...`. Dùng làm danh sách mã.
  `Reference().equity.list` có `icb_code`, `icb_name` nhưng chỉ có nguồn dnse, ssi, và bản dnse trả hai cột này rỗng;
  fhsc chỉ có `Reference().equity.catalog` (symbol, name).
- `Market("fhsc").sector.comparison()`: `sector_slug, name, sector_level` để đổi slug ra tên ngành.
- `Fundamental().equity(mã).ratio(period="quarter", source="fhsc")`: mỗi kỳ một dòng, khóa `year, quarter`, có `eps` (đồng).
  Schema không nói `eps` của dòng quý là 4 quý gần nhất hay riêng quý đó, nên `eps_mode="auto"` so hai cách với `eps` của
  screener trên vài mã đầu rồi chốt một cách cho cả lượt chạy.

Khóa: `FHSC_API_KEY` (biến môi trường, `.env` ở thư mục đang chạy, hoặc `vnstock-oapi keys set fhsc`). vnstock tự giới
hạn khoảng 0,6 lần gọi/giây cho fhsc; module thêm khoảng nghỉ tối thiểu giữa hai lần gọi, thử lại khi bị giới hạn tần
suất hoặc lỗi mạng, và dừng hẳn khi lỗi khóa, quyền.

Tiến độ ghi dần vào file trạng thái JSON (mặc định `data/fundamentals/fhsc.json`, không commit): bị ngắt thì chạy lại
sẽ bỏ qua mã đã lấy trong `max_age_days` ngày. Server không đọc file này; `wyckoff/fundamentals.py` gộp nó vào
`cache/fundamentals.csv`.
"""
from __future__ import annotations

import json
import logging
import math
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Iterable, Protocol

import pandas as pd

log = logging.getLogger("fhsc_fundamentals")

SOURCE = "fhsc"
EXCHANGES = ("HOSE", "HNX", "UPCOM")
STATE_VERSION = 1
DEFAULT_STATE = Path(__file__).resolve().parents[2] / "data" / "fundamentals" / "fhsc.json"

# Lỗi theo tên lớp của vnstock.errors (so tên để test không cần vnstock)
FATAL_ERRORS = {"CredentialError", "AuthError", "LoginRequiredError", "ChallengeRequiredError", "OtpRequiredError",
                "AccessDeniedError", "EntitlementError", "DataSourceBlockedError", "PolicyError", "ClockSkewError"}
RETRY_ERRORS = {"RateLimitError", "RateLimitedError", "NetworkError", "ProviderError", "InternalError",
                "TimeoutError", "ConnectionError", "URLError", "OSError"}
AUTO_PROBES = 15          # số mã dùng để chọn cách đọc EPS ở chế độ auto
AUTO_TOLERANCE = 0.03     # lệch tương đối tối đa để coi hai EPS là một


class FatalSourceError(RuntimeError):
    """Lỗi khóa, quyền, bị chặn: dừng cả lượt chạy (tiến độ đã lưu vẫn giữ)."""


class Client(Protocol):
    def screener(self, exchange: str) -> pd.DataFrame: ...
    def sectors(self) -> pd.DataFrame: ...
    def ratio(self, symbol: str) -> pd.DataFrame: ...


class VnstockClient:
    """Gọi vnstock 6 với nguồn fhsc. Import vnstock khi tạo để script chạy được phần không mạng khi thiếu gói."""

    def __init__(self) -> None:
        import warnings

        warnings.filterwarnings("ignore", message="Đã có bản vnstock mới")   # in ở lần gọi đầu, không liên quan
        from vnstock import Fundamental, Market

        self._market = Market(SOURCE)
        self._fundamental = Fundamental()

    def screener(self, exchange: str) -> pd.DataFrame:
        return self._market.equity.screener(exchange=exchange)

    def sectors(self) -> pd.DataFrame:
        return self._market.sector.comparison()

    def ratio(self, symbol: str) -> pd.DataFrame:
        return self._fundamental.equity(symbol).ratio(period="quarter", source=SOURCE)


# ------------------------------------------------------------------ gọi có giới hạn tần suất, thử lại

@dataclass
class Caller:
    """Mỗi lần gọi cách lần trước ít nhất `min_interval` giây; lỗi tạm thời thì thử lại với thời gian chờ tăng dần."""

    min_interval: float = 1.7
    retries: int = 3
    backoff: float = 5.0
    sleep: Callable[[float], None] = time.sleep
    clock: Callable[[], float] = time.monotonic
    calls: int = 0
    _last: float = field(default=-math.inf, repr=False)

    def __call__(self, label: str, fn: Callable[[], Any]) -> Any:
        for attempt in range(self.retries + 1):
            wait = self._last + self.min_interval - self.clock()
            if wait > 0:
                self.sleep(wait)
            self._last = self.clock()
            self.calls += 1
            try:
                return fn()
            except Exception as e:  # noqa: BLE001 - phân loại theo tên lớp
                kind = classify(e)
                if kind == "fatal":
                    raise FatalSourceError(f"{label}: {type(e).__name__}: {e}") from e
                if kind != "retry" or attempt == self.retries:
                    raise
                delay = _retry_after(e) or self.backoff * (3 ** attempt)
                log.warning("%s: %s (%s), thử lại lần %d sau %.0f giây", label, type(e).__name__,
                            str(e)[:160], attempt + 1, delay)
                self.sleep(delay)
        raise AssertionError("không tới được")


def classify(e: BaseException) -> str:
    names = {c.__name__ for c in type(e).__mro__}
    if names & FATAL_ERRORS:
        return "fatal"
    if names & RETRY_ERRORS:
        return "retry"
    return "skip"


def _retry_after(e: BaseException) -> float | None:
    for attr in ("retry_after", "retry_after_seconds"):
        v = getattr(e, attr, None)
        if isinstance(v, (int, float)) and 0 < v <= 600:
            return float(v)
    return None


# ------------------------------------------------------------------ đọc bảng trả về

def _num(v: Any) -> float | None:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def _int(v: Any) -> int | None:
    x = _num(v)
    return int(x) if x is not None else None


def parse_screener(df: pd.DataFrame, exchange: str) -> dict[str, dict[str, Any]]:
    """Mã 3 ký tự -> sàn, tên, ngành (slug), cổ phiếu lưu hành, EPS của screener."""
    out: dict[str, dict[str, Any]] = {}
    if df is None or df.empty or "symbol" not in df.columns:
        return out
    for r in df.to_dict("records"):
        sym = str(r.get("symbol") or "").strip().upper()
        if len(sym) != 3 or not sym.isalnum():       # bỏ chứng quyền, ETF mã dài
            continue
        ex = str(r.get("exchange") or exchange).strip().upper()
        if ex not in EXCHANGES:
            continue
        shares = _int(r.get("outstanding_shares"))
        out[sym] = {"exchange": ex, "name": str(r.get("name") or "").strip(),
                    "sector_slug": str(r.get("sector_slug") or "").strip(),
                    "shares": shares if shares and shares > 0 else None,
                    "screener_eps": _num(r.get("eps"))}
    return out


def parse_sectors(df: pd.DataFrame) -> dict[str, str]:
    """`sector_slug` -> tên ngành; slug trùng ở nhiều cấp thì giữ tên đầu tiên."""
    if df is None or df.empty or "sector_slug" not in df.columns:
        return {}
    out: dict[str, str] = {}
    for r in df.to_dict("records"):
        slug, name = str(r.get("sector_slug") or "").strip(), str(r.get("name") or "").strip()
        if slug and name:
            out.setdefault(slug, name)
    return out


def quarters(df: pd.DataFrame) -> list[tuple[int, int, float]]:
    """Các dòng quý có EPS, mới nhất trước: (năm, quý, eps). Dòng năm (quarter rỗng hoặc 0) bỏ."""
    if df is None or df.empty or not {"year", "quarter", "eps"} <= set(df.columns):
        return []
    rows = []
    for r in df.to_dict("records"):
        y, q, eps = _int(r.get("year")), _int(r.get("quarter")), _num(r.get("eps"))
        if y and q and 1 <= q <= 4 and eps is not None:
            rows.append((y, q, eps))
    rows = sorted(set(rows), key=lambda t: (t[0], t[1]), reverse=True)
    seen, out = set(), []
    for y, q, eps in rows:                 # một kỳ một dòng
        if (y, q) not in seen:
            seen.add((y, q))
            out.append((y, q, eps))
    return out


def sum_last4(qs: list[tuple[int, int, float]]) -> float | None:
    """Tổng EPS 4 quý liên tiếp gần nhất; thiếu quý thì None."""
    if len(qs) < 4:
        return None
    y, q = qs[0][0], qs[0][1]
    expect = []
    for _ in range(4):
        expect.append((y, q))
        y, q = (y, q - 1) if q > 1 else (y - 1, 4)
    if [(a, b) for a, b, _ in qs[:4]] != expect:
        return None
    return sum(e for _, _, e in qs[:4])


def eps_ttm(qs: list[tuple[int, int, float]], mode: str) -> tuple[float | None, str]:
    """(EPS 4 quý, kỳ "Q3/2026") theo cách đọc `ttm` (dòng quý mới nhất đã là 4 quý) hoặc `sum4`."""
    if not qs:
        return None, ""
    period = f"Q{qs[0][1]}/{qs[0][0]}"
    value = qs[0][2] if mode == "ttm" else sum_last4(qs)
    return (round(value, 2) if value is not None else None), period


def _close(a: float, b: float) -> bool:
    return abs(a - b) <= AUTO_TOLERANCE * max(abs(a), abs(b), 1.0)


def vote_mode(samples: Iterable[tuple[list[tuple[int, int, float]], float | None]]) -> tuple[str | None, dict[str, int]]:
    """Chọn `ttm` hay `sum4` bằng cách so với EPS của screener; không đủ phiếu thì None."""
    votes = {"ttm": 0, "sum4": 0}
    for qs, ref in samples:
        if not qs or ref is None or ref == 0:
            continue
        latest, s4 = qs[0][2], sum_last4(qs)
        hit_ttm, hit_sum = _close(latest, ref), s4 is not None and _close(s4, ref)
        if hit_ttm != hit_sum:             # cả hai cùng khớp (lãi đều) hoặc cùng lệch thì không tính
            votes["ttm" if hit_ttm else "sum4"] += 1
    if max(votes.values()) >= 3 and votes["ttm"] != votes["sum4"]:
        return max(votes, key=lambda k: votes[k]), votes
    return None, votes


# ------------------------------------------------------------------ file trạng thái (checkpoint)

def load_state(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"version": STATE_VERSION, "universe": {}, "sectors": {}, "symbols": {}}
    if data.get("version") != STATE_VERSION:
        raise ValueError(f"{path}: phiên bản trạng thái {data.get('version')} khác {STATE_VERSION}, xóa file để lấy lại")
    for k in ("universe", "sectors", "symbols"):
        data.setdefault(k, {})
    return data


def save_state(state: dict[str, Any], path: Path) -> None:
    """Ghi file tạm rồi đổi tên: bị ngắt giữa chừng không làm hỏng file cũ."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=1, sort_keys=True), encoding="utf-8")
    os.replace(tmp, path)


def _fresh(stamp: str | None, now: datetime, max_age_days: float) -> bool:
    if not stamp:
        return False
    try:
        return now - datetime.fromisoformat(stamp) < timedelta(days=max_age_days)
    except ValueError:
        return False


# ------------------------------------------------------------------ một lượt đồng bộ

@dataclass
class FetchReport:
    universe: int = 0
    fetched: int = 0
    skipped_fresh: int = 0
    with_eps: int = 0
    failed: list[str] = field(default_factory=list)
    eps_mode: str = ""
    aborted: str = ""
    calls: int = 0


def fetch(client: Client, state_path: Path = DEFAULT_STATE, *, symbols: list[str] | None = None,
          exchanges: Iterable[str] = EXCHANGES, eps_mode: str = "auto", max_age_days: float = 7.0,
          limit: int | None = None, caller: Caller | None = None, save_every: int = 20,
          now: Callable[[], datetime] = datetime.now) -> FetchReport:
    """Lấy danh sách mã, ngành, rồi EPS từng mã; ghi `state_path` dần. Không ném lỗi theo mã, chỉ ném khi hỏng file."""
    call = caller or Caller()
    state = load_state(state_path)
    rep = FetchReport()
    started = now()
    mode = eps_mode if eps_mode != "auto" else state.get("eps_mode") or ""

    try:
        # 1. Danh sách mã và ngành: làm lại khi cũ hơn 1 ngày (vài chục lần gọi)
        if not _fresh(state.get("universe_at"), started, 1.0) or not state["universe"]:
            universe: dict[str, dict[str, Any]] = {}
            for ex in exchanges:
                try:
                    got = parse_screener(call(f"screener {ex}", lambda ex=ex: client.screener(ex)), ex)
                except FatalSourceError:
                    raise
                except Exception as e:  # noqa: BLE001
                    log.error("screener %s lỗi: %s: %s", ex, type(e).__name__, str(e)[:200])
                    continue
                log.info("screener %s: %d mã", ex, len(got))
                universe.update(got)
            if universe:
                state["universe"], state["universe_at"] = universe, started.isoformat(timespec="seconds")
            elif not state["universe"] and not symbols:
                raise FatalSourceError("không lấy được danh sách mã từ screener ở sàn nào")
            try:
                sectors = parse_sectors(call("sector.comparison", client.sectors))
                if sectors:
                    state["sectors"] = sectors
                log.info("ngành: %d slug", len(sectors))
            except FatalSourceError:
                raise
            except Exception as e:  # noqa: BLE001 - thiếu tên ngành thì dùng slug
                log.warning("sector.comparison lỗi, ngành để theo slug: %s: %s", type(e).__name__, str(e)[:200])
            save_state(state, state_path)

        universe = state["universe"]
        todo = sorted(s.upper() for s in symbols) if symbols else sorted(universe)
        rep.universe = len(todo)

        # 2. Cách đọc EPS: chưa chốt thì bỏ phiếu bằng các mã lấy được (cả mã đã lưu từ lượt trước)
        pending = [] if mode else _stored(state)

        # 3. EPS từng mã, có checkpoint
        done_since_save = 0
        for sym in todo:
            if limit is not None and rep.fetched >= limit:
                break
            rec = state["symbols"].get(sym, {})
            if _fresh(rec.get("fetched_at"), started, max_age_days) and not rec.get("error"):
                rep.skipped_fresh += 1
                continue
            try:
                qs = quarters(call(f"ratio {sym}", lambda sym=sym: client.ratio(sym)))
                rec = {"quarters": [[y, q, e] for y, q, e in qs[:8]], "error": ""}
            except FatalSourceError:
                raise
            except Exception as e:  # noqa: BLE001 - lỗi riêng một mã: ghi lại, chạy tiếp
                log.warning("ratio %s lỗi: %s: %s", sym, type(e).__name__, str(e)[:200])
                rec = {"quarters": rec.get("quarters", []), "error": f"{type(e).__name__}: {str(e)[:200]}"}
                rep.failed.append(sym)
            rec["fetched_at"] = now().isoformat(timespec="seconds")
            state["symbols"][sym] = rec
            rep.fetched += 1
            if not mode and not rec["error"]:
                pending.append((sym, qs))
                if len(pending) >= AUTO_PROBES:
                    mode = _decide(pending, universe, final=False)
            done_since_save += 1
            if done_since_save >= save_every:
                state["eps_mode"] = mode or state.get("eps_mode", "")
                save_state(state, state_path)
                log.info("đã lưu tiến độ: %d mã lấy mới", rep.fetched)
                done_since_save = 0
        if not mode and pending:
            mode = _decide(pending, universe, final=True)
    except FatalSourceError as e:
        rep.aborted = str(e)
        log.error("Dừng: %s", e)

    state["eps_mode"] = mode
    _apply_eps(state)
    state["fetched_at"] = now().isoformat(timespec="seconds")
    save_state(state, state_path)
    rep.eps_mode = state["eps_mode"]
    rep.with_eps = sum(1 for r in state["symbols"].values() if r.get("eps_ttm") is not None)
    rep.calls = call.calls
    return rep


def _stored(state: dict[str, Any]) -> list[tuple[str, list[tuple[int, int, float]]]]:
    return [(sym, [(int(y), int(q), float(e)) for y, q, e in rec.get("quarters", [])])
            for sym, rec in state["symbols"].items() if rec.get("quarters") and not rec.get("error")]


def _decide(pending: list[tuple[str, list[tuple[int, int, float]]]], universe: dict[str, dict[str, Any]], *,
            final: bool) -> str:
    """Chốt cách đọc EPS; chưa đủ phiếu thì "" (bỏ phiếu tiếp ở mã sau), tới cuối lượt vẫn chưa đủ thì tạm `ttm`
    nhưng không lưu làm lựa chọn để lượt sau bỏ phiếu lại."""
    mode, votes = vote_mode((qs, (universe.get(sym) or {}).get("screener_eps")) for sym, qs in pending)
    if mode:
        log.info("Cách đọc EPS: %s (phiếu %s)", mode, votes)
        return mode
    if final:
        log.warning("Chưa chọn được cách đọc EPS (phiếu %s): tạm tính theo ttm; nếu sai chạy lại với --eps-mode ttm|sum4",
                    votes)
    return ""


def _apply_eps(state: dict[str, Any]) -> None:
    """Tính `eps_ttm`, `eps_period` cho mọi mã theo `eps_mode` (đổi mode không cần gọi lại mạng); chưa chốt thì `ttm`."""
    mode = state.get("eps_mode") or "ttm"
    for rec in state["symbols"].values():
        qs = [(int(y), int(q), float(e)) for y, q, e in rec.get("quarters", [])]
        rec["eps_ttm"], rec["eps_period"] = eps_ttm(qs, mode)


# ------------------------------------------------------------------ cho wyckoff/fundamentals.py

def read_state(path: Path = DEFAULT_STATE) -> dict[str, dict[str, Any]]:
    """Mã -> {industry, shares, eps_ttm, eps_period, exchange} từ file trạng thái; thiếu file thì rỗng."""
    if not Path(path).exists():
        return {}
    state = load_state(Path(path))
    sectors = state.get("sectors", {})
    out: dict[str, dict[str, Any]] = {}
    for sym, u in state["universe"].items():
        slug = u.get("sector_slug") or ""
        out[sym] = {"industry": sectors.get(slug, slug), "shares": u.get("shares"), "exchange": u.get("exchange", ""),
                    "eps_ttm": None, "eps_period": ""}
    for sym, rec in state["symbols"].items():
        row = out.setdefault(sym, {"industry": "", "shares": None, "exchange": "", "eps_ttm": None, "eps_period": ""})
        row["eps_ttm"], row["eps_period"] = rec.get("eps_ttm"), rec.get("eps_period") or ""
    return out
