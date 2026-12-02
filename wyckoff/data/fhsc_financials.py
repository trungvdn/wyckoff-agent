"""Ba báo cáo tài chính từ FHSC Open API qua `vnstock` 6 cho `scripts/sync_financials.py` (docs/financials.md).

`Fundamental().equity(mã).income_statement / balance_sheet / cash_flow(period=None, source="fhsc")`: lấy cả kỳ năm và
kỳ quý trong một lời gọi, bảng dạng `long`, mã dòng chuẩn VAS, đồng. `df.attrs["template"]` là mẫu biểu (`DN`, `TCTD`,
`CTCK`, `DNPNT`), `df.attrs["taxonomy"]["variant"]` là bộ chỉ tiêu (`reduced` khi máy chưa đăng nhập gói vnstock, chỉ có
chỉ tiêu cấp 1; `full` có cả cấp 2, 3). Giới hạn tần suất, thử lại và phân loại lỗi dùng chung với
`wyckoff/data/fhsc_fundamentals.py` (`Caller`, `FatalSourceError`).
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Callable, Iterable, Protocol

from wyckoff.data.fhsc_fundamentals import SOURCE, Caller, FatalSourceError
from wyckoff.financials import STATEMENTS, FinancialStore, Item, parse_frame

log = logging.getLogger("fhsc_financials")


class Client(Protocol):
    def statement(self, symbol: str, statement: str) -> Any: ...


class VnstockClient:
    """Import vnstock khi tạo để phần không mạng của script chạy được khi thiếu gói."""

    def __init__(self) -> None:
        import warnings

        warnings.filterwarnings("ignore", message="Đã có bản vnstock mới")
        from vnstock import Fundamental

        self._fundamental = Fundamental()

    def statement(self, symbol: str, statement: str) -> Any:
        return getattr(self._fundamental.equity(symbol), statement)(period=None, source=SOURCE)


def read_report(df_by_statement: dict[str, Any]) -> tuple[str, str, list[Item]]:
    """Ba bảng của một mã -> (mẫu biểu, bộ chỉ tiêu, các dòng). Mẫu biểu lấy theo bảng đầu tiên có `attrs`."""
    template, taxonomy, items = "", "", []
    for statement in STATEMENTS:
        df = df_by_statement.get(statement)
        if df is None:
            continue
        attrs = getattr(df, "attrs", {}) or {}
        template = template or str(attrs.get("template") or "")
        tax = attrs.get("taxonomy")
        taxonomy = taxonomy or str((tax.get("variant") if isinstance(tax, dict) else tax) or "")
        items += parse_frame(df, statement)
    return template or "DN", taxonomy or "unknown", items


@dataclass
class SyncReport:
    universe: int = 0
    fetched: int = 0
    skipped_fresh: int = 0
    rows: int = 0
    failed: list[str] = field(default_factory=list)
    templates: dict[str, int] = field(default_factory=dict)
    aborted: str | None = None


def sync(client: Client, store: FinancialStore | None, symbols: Iterable[str], *, max_age_days: float = 30,
         limit: int | None = None, caller: Caller | None = None, dry_run: bool = False,
         now: Callable[[], datetime] = datetime.now) -> SyncReport:
    """Tải từng mã rồi ghi ngay (bị ngắt thì chạy lại tiếp từ mã chưa có). `dry_run`: tải nhưng không ghi;
    `store` None chỉ được phép khi `dry_run`."""
    caller = caller or Caller()
    rep = SyncReport()
    todo = sorted(set(symbols))
    rep.universe = len(todo)
    fresh: dict[str, str] = store.fetched() if store is not None else {}
    cutoff = now() - timedelta(days=max_age_days)
    for sym in todo:
        if limit is not None and rep.fetched + len(rep.failed) >= limit:
            break
        at = fresh.get(sym)
        if max_age_days > 0 and at and datetime.fromisoformat(at) >= cutoff:
            rep.skipped_fresh += 1
            continue
        try:
            frames = {s: caller(f"{sym} {s}", lambda s=s: client.statement(sym, s)) for s in STATEMENTS}
        except FatalSourceError as e:
            rep.aborted = str(e)
            break
        except Exception as e:  # noqa: BLE001 - lỗi một mã không dừng cả lượt
            log.warning("%s: %s: %s", sym, type(e).__name__, str(e)[:200])
            rep.failed.append(sym)
            continue
        template, taxonomy, items = read_report(frames)
        if not items:
            log.info("%s: nguồn không có số liệu", sym)
            rep.failed.append(sym)
            continue
        rep.templates[template] = rep.templates.get(template, 0) + 1
        rep.fetched += 1
        rep.rows += len(items)
        log.info("%s: mẫu %s, %s, %d dòng", sym, template, taxonomy, len(items))
        if not dry_run and store is not None:
            store.replace(sym, template, taxonomy, items, now().isoformat(timespec="seconds"))
    return rep
