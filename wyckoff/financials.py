"""Báo cáo tài chính cho trang Phân tích cơ bản (docs/financials.md): ba báo cáo theo quý và năm, số đo trực quan.

Nguồn: FHSC Open API qua `vnstock` 6 (`Fundamental().equity(mã).income_statement / balance_sheet / cash_flow`), số liệu đã
chuẩn hóa về cây chỉ tiêu VAS với mã dòng cố định (`IS_NET_REVENUE`, `BS_TOTAL_ASSETS`...), tính bằng đồng, khoản giảm
trừ (giá vốn, chi phí, thuế) mang dấu âm, số quý là số riêng của quý đó. `scripts/sync_financials.py` tải rồi ghi vào
Postgres; server chỉ đọc bảng (không gọi FHSC).

Bảng:
- `financial_items`: mỗi dòng một chỉ tiêu của một kỳ (`period` "2026-Q3" hoặc "2025"), giá trị số nguyên đồng.
- `financial_reports`: mỗi mã một dòng: mẫu biểu (`DN`, `TCTD`, `CTCK`, `DNPNT`), bộ chỉ tiêu (`reduced` / `full`),
  lúc tải. Tải lại một mã thì thay toàn bộ dòng của mã đó.

Giai đoạn 1 chỉ dựng hình cho mẫu doanh nghiệp thường (`DN`); ngân hàng, chứng khoán, bảo hiểm trả `supported: false`.
Mọi con số trên trang do `financial_view` tính (biên lợi nhuận, tăng trưởng, ROE, cơ cấu tài sản, cầu dòng tiền, dấu hiệu
cần đọc kỹ của bài 6.2); giao diện chỉ hiển thị. Không có nhận định mua bán: mỗi dấu hiệu chỉ ghi "có" hay "không thấy"
theo một quy tắc viết rõ.

Số liệu không có ngày công bố từng kỳ (FHSC không trả), nên trang chỉ hiển thị kỳ mới nhất đã có; không dùng cho
backtest hay so với giá trong quá khứ.

Mã `DEMO` dùng báo cáo tổng hợp tất định (`demo_items`) để test và demo chạy không cần mạng, không cần database.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Iterable, Sequence

from wyckoff.db import Database, sql_step
from wyckoff.fmt import vn_g, vn_num

STATEMENTS = ("income_statement", "balance_sheet", "cash_flow")
SUPPORTED_TEMPLATES = ("DN",)
QUARTERS_SHOWN = 8
YEARS_SHOWN = 5

MIGRATIONS = [
    sql_step(1, "báo cáo tài chính",
             """CREATE TABLE IF NOT EXISTS financial_items (
                 symbol TEXT NOT NULL,
                 statement TEXT NOT NULL,
                 period TEXT NOT NULL,
                 item_id TEXT NOT NULL,
                 item_name TEXT NOT NULL,
                 item_level INTEGER NOT NULL,
                 item_order INTEGER NOT NULL,
                 value BIGINT,
                 PRIMARY KEY (symbol, statement, period, item_id))""",
             """CREATE TABLE IF NOT EXISTS financial_reports (
                 symbol TEXT PRIMARY KEY,
                 template TEXT NOT NULL,
                 taxonomy TEXT NOT NULL,
                 fetched_at TEXT NOT NULL)"""),
]


@dataclass(frozen=True)
class Item:
    statement: str
    period: str
    item_id: str
    name: str
    level: int
    order: int
    value: int | None


@dataclass(frozen=True)
class Report:
    symbol: str
    template: str
    taxonomy: str
    fetched_at: str
    items: tuple[Item, ...]


# ------------------------------------------------------------------ kỳ báo cáo

def parse_period(period: str) -> tuple[int, int] | None:
    """"2026-Q3" -> (2026, 3); "2025" -> (2025, 0); khác -> None."""
    p = period.strip().upper()
    if len(p) == 4 and p.isdigit():
        return int(p), 0
    if len(p) == 7 and p[:4].isdigit() and p[4:6] == "-Q" and p[6] in "1234":
        return int(p[:4]), int(p[6])
    return None


def period_label(period: str) -> str:
    """"2026-Q3" -> "Q3/2026"; "2025" -> "2025"."""
    y, q = parse_period(period) or (0, 0)
    return f"Q{q}/{y}" if q else str(y)


def _shift(period: str, quarters: int) -> str:
    """Kỳ cách `quarters` quý (kỳ năm: cách `quarters` năm)."""
    y, q = parse_period(period) or (0, 0)
    if not q:
        return str(y + quarters)
    n = y * 4 + (q - 1) + quarters
    return f"{n // 4}-Q{n % 4 + 1}"


# ------------------------------------------------------------------ đọc bảng của vnstock

def _num(v: Any) -> float | None:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def parse_frame(df: Any, statement: str) -> list[Item]:
    """Bảng dạng `long` của vnstock 6 (cột hồ sơ v5 `period, id, name, order, level, value` hoặc v6 `report_period,
    item_id, item_name, item_order, item_level, item_value`) -> các dòng. Dòng ngoại bảng và kỳ không đọc được bị bỏ."""
    if df is None or getattr(df, "empty", True):
        return []
    cols = set(df.columns)
    v6 = "item_id" in cols
    key = (lambda a, b: b) if v6 else (lambda a, b: a)
    out: list[Item] = []
    for r in df.to_dict("records"):
        if r.get("off_balance") is True:
            continue
        period = str(r.get(key("period", "report_period")) or "")
        item_id = str(r.get(key("id", "item_id")) or "").strip()
        if not item_id or parse_period(period) is None:
            continue
        value = _num(r.get(key("value", "item_value")))
        order, level = _num(r.get(key("order", "item_order"))), _num(r.get(key("level", "item_level")))
        out.append(Item(statement, parse_period_norm(period), item_id, str(r.get(key("name", "item_name")) or item_id).strip(),
                        int(level or 1), int(order or 0), int(round(value)) if value is not None else None))
    return out


def parse_period_norm(period: str) -> str:
    y, q = parse_period(period) or (0, 0)
    return f"{y}-Q{q}" if q else str(y)


# ------------------------------------------------------------------ lưu trữ

class FinancialStore:
    """Đọc, ghi báo cáo tài chính trong Postgres. Server chỉ gọi `report`; script gọi `replace`, `fetched`."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def _ready(self) -> None:
        self.db.migrate("financials", MIGRATIONS)

    def replace(self, symbol: str, template: str, taxonomy: str, items: Sequence[Item], fetched_at: str) -> int:
        """Thay toàn bộ báo cáo của một mã (xóa dòng cũ rồi ghi), trả số dòng đã ghi."""
        self._ready()
        rows = {(i.statement, i.period, i.item_id): i for i in items}   # một kỳ một dòng mỗi chỉ tiêu
        with self.db.connect(write=True) as c:
            c.execute("DELETE FROM financial_items WHERE symbol = ?", (symbol,))
            c.executemany("INSERT INTO financial_items (symbol, statement, period, item_id, item_name, item_level, "
                          "item_order, value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                          [(symbol, i.statement, i.period, i.item_id, i.name, i.level, i.order, i.value)
                           for i in rows.values()])
            c.execute("INSERT INTO financial_reports (symbol, template, taxonomy, fetched_at) VALUES (?, ?, ?, ?) "
                      "ON CONFLICT (symbol) DO UPDATE SET template = EXCLUDED.template, taxonomy = EXCLUDED.taxonomy, "
                      "fetched_at = EXCLUDED.fetched_at", (symbol, template, taxonomy, fetched_at))
        return len(rows)

    def fetched(self) -> dict[str, str]:
        """Mã -> lúc tải gần nhất (cho script bỏ qua mã vừa tải)."""
        self._ready()
        with self.db.connect() as c:
            return dict(c.execute("SELECT symbol, fetched_at FROM financial_reports").fetchall())

    def report(self, symbol: str) -> Report | None:
        if symbol == DEMO_SYMBOL:
            return demo_report()
        self._ready()
        with self.db.connect() as c:
            meta = c.execute("SELECT template, taxonomy, fetched_at FROM financial_reports WHERE symbol = ?",
                             (symbol,)).fetchone()
            if meta is None:
                return None
            rows = c.execute("SELECT statement, period, item_id, item_name, item_level, item_order, value "
                             "FROM financial_items WHERE symbol = ?", (symbol,)).fetchall()
        return Report(symbol, meta[0], meta[1], meta[2], tuple(Item(*r) for r in rows))


# ------------------------------------------------------------------ tính số đo

class _Book:
    """Tra giá trị theo (báo cáo, kỳ, mã dòng)."""

    def __init__(self, items: Iterable[Item]) -> None:
        self.v: dict[tuple[str, str, str], int | None] = {}
        self.rows: dict[str, dict[str, tuple[str, int, int]]] = {s: {} for s in STATEMENTS}
        for i in items:
            self.v[(i.statement, i.period, i.item_id)] = i.value
            self.rows.setdefault(i.statement, {})[i.item_id] = (i.name, i.level, i.order)

    def get(self, statement: str, period: str, *ids: str) -> int | None:
        """Giá trị của mã dòng đầu tiên có số."""
        for item_id in ids:
            x = self.v.get((statement, period, item_id))
            if x is not None:
                return x
        return None

    def periods(self, statement: str, annual: bool) -> list[str]:
        ps = {p for (s, p, _), x in self.v.items() if s == statement and x is not None}
        return sorted((p for p in ps if bool((parse_period(p) or (0, 1))[1] == 0) == annual),
                      key=lambda p: parse_period(p) or (0, 0))


def _pct(a: float | None, b: float | None) -> float | None:
    """a / b × 100, 2 chữ số thập phân; thiếu số hoặc b = 0 -> None."""
    if a is None or b is None or b == 0:
        return None
    return round(a / b * 100, 2)


def _growth(now: float | None, before: float | None) -> float | None:
    """Tăng trưởng % so với kỳ trước; kỳ trước âm hoặc bằng 0 thì không tính (dấu không có nghĩa)."""
    if now is None or before is None or before <= 0:
        return None
    return round((now - before) / before * 100, 2)


def _ratio(a: float | None, b: float | None) -> float | None:
    if a is None or b is None or b == 0:
        return None
    return round(a / b, 2)


IS = "income_statement"
BS = "balance_sheet"
CF = "cash_flow"
REVENUE = ("IS_NET_REVENUE", "IS_REVENUE")
NET_PROFIT = ("IS_NET_PROFIT_AFTER_TAX",)
PARENT_PROFIT = ("IS_PROFIT_AFTER_TAX_FOR_SHAREHOLDERS_OF_PARENT_COMPANY", "IS_NET_PROFIT_AFTER_TAX")
EQUITY = ("BS_EQUITY", "BS_OWNERS_EQUITY")


def _sum(values: Sequence[int | None]) -> int | None:
    return None if any(v is None for v in values) else sum(v for v in values if v is not None)


class _Ctx:
    """Một chế độ xem (quý hoặc năm): kỳ hiển thị và số trượt 12 tháng (TTM)."""

    def __init__(self, book: _Book, annual: bool) -> None:
        self.b, self.annual = book, annual

    def flow(self, statement: str, period: str, *ids: str) -> int | None:
        """Số của dòng chảy (kết quả kinh doanh, dòng tiền) trong 12 tháng tới hết `period`: kỳ năm là chính nó, kỳ
        quý là tổng 4 quý liên tiếp (thiếu một quý -> None)."""
        if self.annual:
            return self.b.get(statement, period, *ids)
        return _sum([self.b.get(statement, _shift(period, -k), *ids) for k in range(4)])

    def year_ago(self, period: str) -> str:
        return _shift(period, -1 if self.annual else -4)

    def parent_equity(self, period: str) -> int | None:
        eq = self.b.get(BS, period, *EQUITY)
        mi = self.b.get(BS, period, "BS_MINORITY_INTEREST") or 0
        return eq - mi if eq is not None else None


def _income(ctx: _Ctx, periods: list[str]) -> dict[str, Any]:
    b = ctx.b
    series = []
    for p in periods:
        rev, gp, np_ = b.get(IS, p, *REVENUE), b.get(IS, p, "IS_GROSS_PROFIT"), b.get(IS, p, *NET_PROFIT)
        prev = ctx.year_ago(p)
        series.append({
            "period": p, "label": period_label(p), "revenue": rev, "gross_profit": gp, "net_profit": np_,
            "gross_margin": _pct(gp, rev), "net_margin": _pct(np_, rev),
            "revenue_yoy": _growth(rev, b.get(IS, prev, *REVENUE)),
            "profit_yoy": _growth(np_, b.get(IS, prev, *NET_PROFIT)),
        })
    latest = periods[-1] if periods else None
    waterfall: list[dict[str, Any]] = []
    if latest:
        rev = b.get(IS, latest, *REVENUE)
        gp = b.get(IS, latest, "IS_GROSS_PROFIT")
        cogs = b.get(IS, latest, "IS_COST_OF_GOODS_SOLD")
        npat = b.get(IS, latest, *NET_PROFIT)
        if rev and rev > 0 and gp is not None and npat is not None:
            cogs = cogs if cogs is not None else gp - rev
            selling = b.get(IS, latest, "IS_SELLING_EXPENSES") or 0
            admin = b.get(IS, latest, "IS_GENERAL_AND_ADMINISTRATIVE_EXPENSES") or 0
            fin = sum(b.get(IS, latest, k) or 0 for k in ("IS_FINANCIAL_INCOME", "IS_FINANCIAL_EXPENSES",
                                                           "IS_SHARE_OF_ASSOCIATES_AND_JOINT_VENTURES_RESULT"))
            tax = b.get(IS, latest, "IS_CORPORATE_INCOME_TAX_EXPENSES") or 0
            other = npat - gp - selling - admin - fin - tax   # phần còn lại (thu nhập khác...) để các bước cộng đúng
            steps = [("revenue", "Doanh thu thuần", rev, "total"), ("cogs", "Giá vốn", cogs, "step"),
                     ("gross", "Lợi nhuận gộp", gp, "total"), ("selling", "Chi phí bán hàng", selling, "step"),
                     ("admin", "Chi phí quản lý", admin, "step"), ("financial", "Hoạt động tài chính", fin, "step"),
                     ("other", "Thu nhập khác", other, "step"), ("tax", "Thuế TNDN", tax, "step"),
                     ("net", "Lợi nhuận sau thuế", npat, "total")]
            waterfall = [{"key": k, "label": lb, "value": v, "per100": round(v / rev * 100, 1), "kind": kind}
                         for k, lb, v, kind in steps if kind == "total" or v != 0]
    last = series[-1] if series else {}
    ago = ctx.year_ago(latest) if latest else None
    rev_ago = b.get(IS, ago, *REVENUE) if ago else None
    np_ago = b.get(IS, ago, *NET_PROFIT) if ago else None
    kpis = {"revenue": last.get("revenue"), "revenue_year_ago": rev_ago, "revenue_yoy": last.get("revenue_yoy"),
            "net_profit": last.get("net_profit"), "net_profit_year_ago": np_ago, "profit_yoy": last.get("profit_yoy"),
            "gross_margin": last.get("gross_margin"), "net_margin": last.get("net_margin"),
            "gross_margin_year_ago": _pct(b.get(IS, ago, "IS_GROSS_PROFIT"), rev_ago) if ago else None,
            "net_margin_year_ago": _pct(np_ago, rev_ago)}
    return {"period": latest, "label": period_label(latest) if latest else None, "waterfall": waterfall,
            "series": series, "kpis": kpis, "insight": income_insight(kpis)}


MARGIN_FLAT_PP = 0.5   # biên gộp đổi dưới 0,5 điểm % so với cùng kỳ thì coi là "gần như giữ nguyên" trong Nhận xét nhanh


def _signed(x: float) -> str:
    """+14,75% / -1,21% / 0,00% cho câu Nhận xét nhanh."""
    return f"{'+' if x > 0 else ''}{vn_num(x)}%"


def income_insight(k: dict[str, Any]) -> dict[str, str] | None:
    """Nhận xét nhanh ở tab Kết quả kinh doanh: một câu mô tả theo mẫu từ `kpis` (doanh thu, lợi nhuận so cùng kỳ, biên gộp),
    kèm bài học nên đọc. Chỉ mô tả số đã có, không đánh giá tốt xấu, không khuyến nghị; thiếu số thì không có câu (None)."""
    rev_g, np_, np_ago = k.get("revenue_yoy"), k.get("net_profit"), k.get("net_profit_year_ago")
    gm, gm_ago = k.get("gross_margin"), k.get("gross_margin_year_ago")
    if rev_g is None or np_ is None or np_ago is None:
        return None
    rev = f"Doanh thu {'tăng' if rev_g > 0 else 'giảm' if rev_g < 0 else 'đi ngang'} {_signed(rev_g)} so với cùng kỳ"
    margin = ""
    if gm is not None and gm_ago is not None:
        d = gm - gm_ago
        if abs(d) < MARGIN_FLAT_PP:
            margin = f"biên lợi nhuận gộp gần như giữ nguyên ({vn_num(gm)}%)"
        elif d < 0:
            margin = f"biên lợi nhuận gộp thu hẹp từ {vn_num(gm_ago)}% xuống {vn_num(gm)}%"
        else:
            margin = f"biên lợi nhuận gộp mở rộng từ {vn_num(gm_ago)}% lên {vn_num(gm)}%"
    if np_ago > 0 and np_ < 0:
        return {"text": f"{rev}, nhưng kỳ này lỗ sau thuế trong khi cùng kỳ có lãi" + (f"; {margin}." if margin else "."),
                "lesson": "2-3", "lesson_label": "Bài 2.3 Chi phí và lợi nhuận ròng"}
    if np_ago < 0 and np_ > 0:
        return {"text": f"{rev}; kỳ này có lãi sau thuế trong khi cùng kỳ lỗ" + (f"; {margin}." if margin else "."),
                "lesson": "2-3", "lesson_label": "Bài 2.3 Chi phí và lợi nhuận ròng"}
    if np_ago <= 0 or np_ <= 0:
        return {"text": f"{rev}; lợi nhuận sau thuế âm ở cả kỳ này và cùng kỳ" + (f"; {margin}." if margin else "."),
                "lesson": "2-3", "lesson_label": "Bài 2.3 Chi phí và lợi nhuận ròng"}
    np_g = k.get("profit_yoy")
    prof = f"lợi nhuận sau thuế {'tăng' if np_g > 0 else 'giảm' if np_g < 0 else 'đi ngang'} {_signed(np_g)}"
    if (rev_g > 0) != (np_g > 0):
        # Hai chiều ngược nhau: chỉ ra biên gộp nếu nó đổi cùng chiều với lợi nhuận, không thì gợi đọc chi phí bên dưới
        if margin and gm is not None and gm_ago is not None and abs(gm - gm_ago) >= MARGIN_FLAT_PP and (gm > gm_ago) == (np_g > 0):
            return {"text": f"{rev} nhưng {prof}; {margin}.", "lesson": "2-2",
                    "lesson_label": "Bài 2.2 Giá vốn và biên lợi nhuận gộp"}
        return {"text": f"{rev} nhưng {prof}" + (f"; {margin}" if margin else "") +
                ". Xem các bước chi phí trên biểu đồ thác để thấy phần chênh nằm ở đâu.",
                "lesson": "2-3", "lesson_label": "Bài 2.3 Chi phí và lợi nhuận ròng"}
    pace = ("nhanh hơn doanh thu" if abs(np_g) > abs(rev_g) else "chậm hơn doanh thu") if np_g != rev_g else "cùng nhịp doanh thu"
    return {"text": f"{rev}, {prof} ({pace})" + (f"; {margin}." if margin else "."), "lesson": "2-4",
            "lesson_label": "Bài 2.4 Tăng trưởng: so cùng kỳ và so kỳ trước"}


ASSET_PARTS = [  # (khóa, nhãn, mã dòng, nhóm)
    ("cash", "Tiền và tương đương tiền", "BS_CASH_AND_PRECIOUS_METALS", "short"),
    ("investments", "Đầu tư tài chính ngắn hạn", "BS_SHORT_TERM_INVESTMENTS", "short"),
    ("receivables", "Phải thu ngắn hạn", "BS_SHORT_TERM_RECEIVABLES", "short"),
    ("inventory", "Hàng tồn kho", "BS_INVENTORIES", "short"),
    ("fixed", "Tài sản cố định", "BS_FIXED_ASSETS", "long"),
]


def _balance(ctx: _Ctx, periods: list[str]) -> dict[str, Any]:
    b = ctx.b
    latest = periods[-1] if periods else None

    def parts(p: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int | None]:
        total = b.get(BS, p, "BS_TOTAL_ASSETS", "BS_TOTAL_LIABILITIES_AND_EQUITY")
        if not total or total <= 0:
            return [], [], None
        short, long_ = b.get(BS, p, "BS_SHORT_TERM_ASSETS"), b.get(BS, p, "BS_LONG_TERM_ASSETS")
        assets: list[tuple[str, str, int]] = []
        used = {"short": 0, "long": 0}
        for key, label, item_id, group in ASSET_PARTS:
            v = b.get(BS, p, item_id)
            if v:
                assets.append((key, label, v))
                used[group] += v
        if short is not None:
            assets.append(("other_short", "Tài sản ngắn hạn khác", short - used["short"]))
        if long_ is not None:
            assets.append(("other_long", "Tài sản dài hạn khác", long_ - used["long"]))
        if short is None or long_ is None:   # thiếu nhóm: phần còn lại của tổng
            assets.append(("other", "Tài sản khác", total - sum(v for _, _, v in assets)))
        st, lt = b.get(BS, p, "BS_SHORT_TERM_LIABILITIES"), b.get(BS, p, "BS_LONG_TERM_LIABILITIES")
        eq = b.get(BS, p, *EQUITY)
        sources = [("short_liab", "Nợ ngắn hạn", st), ("long_liab", "Nợ dài hạn", lt), ("equity", "Vốn chủ sở hữu", eq)]
        out_a = [{"key": k, "label": lb, "value": v, "pct": _pct(v, total)} for k, lb, v in assets if v and v > 0]
        out_s = [{"key": k, "label": lb, "value": v, "pct": _pct(v, total)} for k, lb, v in sources if v and v > 0]
        return out_a, out_s, total

    series = []
    for p in periods:
        total = b.get(BS, p, "BS_TOTAL_ASSETS")
        liab = b.get(BS, p, "BS_TOTAL_LIABILITIES")
        eq = b.get(BS, p, *EQUITY)
        series.append({"period": p, "label": period_label(p), "total_assets": total, "liabilities": liab, "equity": eq,
                       "liabilities_to_equity": _ratio(liab, eq),
                       "current_ratio": _ratio(b.get(BS, p, "BS_SHORT_TERM_ASSETS"),
                                               b.get(BS, p, "BS_SHORT_TERM_LIABILITIES"))})
    assets, sources, total = parts(latest) if latest else ([], [], None)
    return {"period": latest, "label": period_label(latest) if latest else None, "total": total,
            "assets": assets, "sources": sources, "series": series,
            "history": [{"period": p, "label": period_label(p), "assets": a, "sources": s}
                        for p in periods for a, s, _ in [parts(p)] if a]}


def _cashflow(ctx: _Ctx, periods: list[str]) -> dict[str, Any]:
    b = ctx.b
    latest = periods[-1] if periods else None
    bridge: list[dict[str, Any]] = []
    if latest:
        begin = b.get(CF, latest, "CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD")
        end = b.get(CF, latest, "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD")
        flows = [("operating", "Kinh doanh", b.get(CF, latest, "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES")),
                 ("investing", "Đầu tư", b.get(CF, latest, "CF_NET_CASH_FLOWS_FROM_INVESTING_ACTIVITIES")),
                 ("financing", "Tài chính", b.get(CF, latest, "CF_NET_CASH_FLOWS_FROM_FINANCING_ACTIVITIES"))]
        if begin is not None and end is not None and all(v is not None for _, _, v in flows):
            other = end - begin - sum(v for _, _, v in flows if v is not None)
            bridge = ([{"key": "begin", "label": "Tiền đầu kỳ", "value": begin, "kind": "total"}]
                      + [{"key": k, "label": lb, "value": v, "kind": "step"} for k, lb, v in flows]
                      + ([{"key": "other", "label": "Tỷ giá, khác", "value": other, "kind": "step"}] if other else [])
                      + [{"key": "end", "label": "Tiền cuối kỳ", "value": end, "kind": "total"}])
    series = []
    for p in periods:
        cfo = b.get(CF, p, "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES")
        cfi = b.get(CF, p, "CF_NET_CASH_FLOWS_FROM_INVESTING_ACTIVITIES")
        np_ = b.get(IS, p, *NET_PROFIT)
        series.append({"period": p, "label": period_label(p), "net_profit": np_, "operating": cfo, "investing": cfi,
                       "financing": b.get(CF, p, "CF_NET_CASH_FLOWS_FROM_FINANCING_ACTIVITIES"),
                       "after_investing": cfo + cfi if cfo is not None and cfi is not None else None})
    cfo_ttm = ctx.flow(CF, latest, "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES") if latest else None
    np_ttm = ctx.flow(IS, latest, *NET_PROFIT) if latest else None
    return {"period": latest, "label": period_label(latest) if latest else None, "bridge": bridge, "series": series,
            "cfo_ttm": cfo_ttm, "net_profit_ttm": np_ttm, "cfo_to_profit": _ratio(cfo_ttm, np_ttm) if np_ttm and np_ttm > 0 else None}


# Dấu hiệu cần đọc kỹ (bài 6.2 khóa Phân tích cơ bản). Ngưỡng là mốc tham khảo để mô tả, không phải đánh giá doanh nghiệp.
RECEIVABLE_GAP_PCT = 10.0   # phải thu, tồn kho tăng nhanh hơn doanh thu quá chừng này (điểm %) so cùng kỳ
CFO_TO_PROFIT_MIN = 0.5     # tiền thu từ kinh doanh dưới một nửa lợi nhuận (12 tháng)
MARGIN_DOWN_PERIODS = 3     # biên gộp giảm liên tiếp chừng này kỳ


def _signals(ctx: _Ctx, periods: list[str], income: dict[str, Any], cash: dict[str, Any]) -> list[dict[str, Any]]:
    """Mỗi dấu hiệu: `status` "flag" (có), "ok" (không thấy) hoặc "na" (thiếu số); `metrics` là số để hiển thị
    (`unit`: "change" % thay đổi, "pct" %, "times" lần, "sign" dấu của số), `rule` là quy tắc viết bằng chữ."""
    b = ctx.b
    latest = periods[-1] if periods else None
    out: list[dict[str, Any]] = []

    def add(key: str, label: str, flagged: bool | None, metrics: list[dict[str, Any]], rule: str, lesson: str) -> None:
        out.append({"key": key, "label": label, "status": "na" if flagged is None else ("flag" if flagged else "ok"),
                    "metrics": metrics, "rule": rule, "lesson": lesson})

    if latest is None:
        return out
    prev = ctx.year_ago(latest)
    rev_g = _growth(ctx.flow(IS, latest, *REVENUE), ctx.flow(IS, prev, *REVENUE))
    for key, label, item_id in (("receivables", "Phải thu", "BS_SHORT_TERM_RECEIVABLES"),
                                ("inventory", "Hàng tồn kho", "BS_INVENTORIES")):
        g = _growth(b.get(BS, latest, item_id), b.get(BS, prev, item_id))
        add(f"{key}_vs_revenue", f"{label} tăng nhanh hơn doanh thu",
            None if g is None or rev_g is None else g - rev_g > RECEIVABLE_GAP_PCT,
            [{"label": label, "value": g, "unit": "change"}, {"label": "Doanh thu 12 tháng", "value": rev_g, "unit": "change"}],
            f"{label} cuối kỳ so với cùng kỳ năm trước tăng nhanh hơn doanh thu 12 tháng quá "
            f"{vn_g(RECEIVABLE_GAP_PCT)} điểm %", "3-2")
    ratio = cash.get("cfo_to_profit")
    np_ttm = cash.get("net_profit_ttm")
    add("cfo_vs_profit", "Tiền thu từ kinh doanh thấp hơn nhiều so với lợi nhuận",
        None if np_ttm is None or cash.get("cfo_ttm") is None else (np_ttm > 0 and (ratio or 0) < CFO_TO_PROFIT_MIN),
        [{"label": "Dòng tiền kinh doanh / lợi nhuận", "value": ratio, "unit": "times"}],
        f"Dòng tiền kinh doanh 12 tháng dưới {vn_g(CFO_TO_PROFIT_MIN)} lần lợi nhuận sau thuế 12 tháng", "4-2")
    add("loss", "Lợi nhuận sau thuế 12 tháng âm", None if np_ttm is None else np_ttm < 0,
        [{"label": "Lợi nhuận sau thuế 12 tháng", "value": np_ttm, "unit": "vnd"}],
        "Tổng lợi nhuận sau thuế 12 tháng gần nhất nhỏ hơn 0", "2-3")
    margins = [s["gross_margin"] for s in income["series"]][-(MARGIN_DOWN_PERIODS + 1):]
    down = None if len(margins) < MARGIN_DOWN_PERIODS + 1 or any(m is None for m in margins) else         all(margins[i + 1] < margins[i] for i in range(MARGIN_DOWN_PERIODS))
    add("margin_down", "Biên lợi nhuận gộp giảm liên tiếp", down,
        [{"label": s["label"], "value": s["gross_margin"], "unit": "pct"}
         for s in income["series"][-(MARGIN_DOWN_PERIODS + 1):]],
        f"Biên gộp giảm {MARGIN_DOWN_PERIODS} kỳ liên tiếp", "2-2")
    cr = _ratio(b.get(BS, latest, "BS_SHORT_TERM_ASSETS"), b.get(BS, latest, "BS_SHORT_TERM_LIABILITIES"))
    add("current_ratio", "Tài sản ngắn hạn ít hơn nợ ngắn hạn", None if cr is None else cr < 1,
        [{"label": "Tỷ số thanh toán hiện hành", "value": cr, "unit": "times"}],
        "Tỷ số thanh toán hiện hành dưới 1", "3-4")
    return out


def _health(ctx: _Ctx, periods: list[str]) -> list[dict[str, Any]]:
    """ROE, ROA theo lợi nhuận 12 tháng chia vốn, tài sản bình quân đầu và cuối 12 tháng."""
    b = ctx.b
    out = []
    for p in periods:
        prev = ctx.year_ago(p)
        np_parent = ctx.flow(IS, p, *PARENT_PROFIT)
        np_all = ctx.flow(IS, p, *NET_PROFIT)
        eq = [x for x in (ctx.parent_equity(p), ctx.parent_equity(prev)) if x is not None]
        ta = [x for x in (b.get(BS, p, "BS_TOTAL_ASSETS"), b.get(BS, prev, "BS_TOTAL_ASSETS")) if x is not None]
        out.append({"period": p, "label": period_label(p),
                    "roe": _pct(np_parent, sum(eq) / len(eq)) if eq and ctx.parent_equity(p) is not None else None,
                    "roa": _pct(np_all, sum(ta) / len(ta)) if ta and b.get(BS, p, "BS_TOTAL_ASSETS") is not None else None})
    return out


def _table(book: _Book, statement: str, periods: list[str]) -> list[dict[str, Any]]:
    rows = sorted(book.rows.get(statement, {}).items(), key=lambda kv: kv[1][2])
    out = []
    for item_id, (name, level, _order) in rows:
        values = [book.get(statement, p, item_id) for p in periods]
        if any(v is not None for v in values):
            out.append({"id": item_id, "name": name, "level": level, "values": values})
    return out


def _overview(ctx: _Ctx, periods: list[str], signals: list[dict[str, Any]], ratios: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Thẻ Bức tranh nhanh của tab Tổng quan: số 12 tháng tới kỳ gần nhất (chế độ năm: cả năm) so với 12 tháng trước đó."""
    latest = periods[-1] if periods else None
    if latest is None:
        return None
    prev = ctx.year_ago(latest)
    rev, rev_prev = ctx.flow(IS, latest, *REVENUE), ctx.flow(IS, prev, *REVENUE)
    np_, np_prev = ctx.flow(IS, latest, *NET_PROFIT), ctx.flow(IS, prev, *NET_PROFIT)
    gp, gp_prev = ctx.flow(IS, latest, "IS_GROSS_PROFIT"), ctx.flow(IS, prev, "IS_GROSS_PROFIT")
    b = ctx.b
    roe = {r["period"]: r for r in ratios}
    return {"period": latest, "label": period_label(latest),
            "revenue_ttm": rev, "revenue_ttm_yoy": _growth(rev, rev_prev),
            "profit_ttm": np_, "profit_ttm_yoy": _growth(np_, np_prev),
            "gross_margin_ttm": _pct(gp, rev), "gross_margin_ttm_year_ago": _pct(gp_prev, rev_prev),
            "net_margin_ttm": _pct(np_, rev),
            "roe": roe.get(latest, {}).get("roe"), "roa": roe.get(latest, {}).get("roa"),
            "liabilities_to_equity": _ratio(b.get(BS, latest, "BS_TOTAL_LIABILITIES"), b.get(BS, latest, *EQUITY)),
            "current_ratio": _ratio(b.get(BS, latest, "BS_SHORT_TERM_ASSETS"), b.get(BS, latest, "BS_SHORT_TERM_LIABILITIES")),
            "flagged": [x["label"] for x in signals if x["status"] == "flag"],
            # Chuỗi nhỏ cho đường sparkline của bốn thẻ, mỗi kỳ trong `periods`: doanh thu, biên gộp là số riêng của kỳ, ROE như tab Sức khỏe
            "spark": [{"period": p,
                       "revenue": ctx.b.get(IS, p, *REVENUE),
                       "gross_margin": _pct(ctx.b.get(IS, p, "IS_GROSS_PROFIT"), ctx.b.get(IS, p, *REVENUE)),
                       "roe": roe.get(p, {}).get("roe"),
                       "liabilities_to_equity": _ratio(b.get(BS, p, "BS_TOTAL_LIABILITIES"), b.get(BS, p, *EQUITY))}
                      for p in periods]}


def book_value(report: Report | None) -> int | None:
    """Vốn chủ của cổ đông công ty mẹ (đồng) ở kỳ cân đối kế toán gần nhất, quý hoặc năm; cho P/B của trang Phân tích cơ bản."""
    if report is None or report.template not in SUPPORTED_TEMPLATES:
        return None
    book = _Book(report.items)

    def end(p: str) -> tuple[int, int]:   # kỳ năm khép lại cùng lúc quý 4
        y, q = parse_period(p) or (0, 0)
        return (y, q or 4)

    for p in sorted(book.periods(BS, False) + book.periods(BS, True), key=end, reverse=True):
        eq = _Ctx(book, False).parent_equity(p)
        if eq is not None:
            return eq
    return None


def financial_view(report: Report | None, annual: bool = False) -> dict[str, Any]:
    """JSON cho `/api/stocks/{mã}/financials`: kỳ quý (8 kỳ gần nhất) hoặc năm (5 năm), tiền bằng đồng (số nguyên)."""
    if report is None:
        return {"available": False}
    base = {"available": True, "symbol": report.symbol, "template": report.template, "taxonomy": report.taxonomy,
            "fetched_at": report.fetched_at, "mode": "year" if annual else "quarter",
            "supported": report.template in SUPPORTED_TEMPLATES}
    if not base["supported"]:
        return base
    book = _Book(report.items)
    ctx = _Ctx(book, annual)
    periods = book.periods(IS, annual)[-(YEARS_SHOWN if annual else QUARTERS_SHOWN):]
    income = _income(ctx, periods)
    cash = _cashflow(ctx, periods)
    signals = _signals(ctx, periods, income, cash)
    ratios = _health(ctx, periods)
    return {**base, "periods": [{"period": p, "label": period_label(p)} for p in periods],
            "income": income, "balance": _balance(ctx, periods), "cashflow": cash,
            "ratios": ratios, "signals": signals, "overview": _overview(ctx, periods, signals, ratios),
            "tables": {s: _table(book, s, periods) for s in STATEMENTS}}


# ------------------------------------------------------------------ dữ liệu tổng hợp cho DEMO

DEMO_SYMBOL = "DEMO"
_DEMO_NAMES = {
    "IS_NET_REVENUE": "Doanh thu thuần", "IS_COST_OF_GOODS_SOLD": "Giá vốn hàng bán", "IS_GROSS_PROFIT": "Lợi nhuận gộp",
    "IS_FINANCIAL_INCOME": "Doanh thu hoạt động tài chính", "IS_FINANCIAL_EXPENSES": "Chi phí tài chính",
    "IS_SELLING_EXPENSES": "Chi phí bán hàng", "IS_GENERAL_AND_ADMINISTRATIVE_EXPENSES": "Chi phí quản lý doanh nghiệp",
    "IS_OPERATING_PROFIT": "Lợi nhuận thuần từ hoạt động kinh doanh", "IS_OTHER_PROFIT": "Lợi nhuận khác",
    "IS_PROFIT_BEFORE_TAX": "Tổng lợi nhuận kế toán trước thuế", "IS_CORPORATE_INCOME_TAX_EXPENSES": "Chi phí thuế TNDN",
    "IS_NET_PROFIT_AFTER_TAX": "Lợi nhuận sau thuế thu nhập doanh nghiệp",
    "IS_PROFIT_AFTER_TAX_FOR_SHAREHOLDERS_OF_PARENT_COMPANY": "Lợi nhuận sau thuế của cổ đông công ty mẹ",
    "BS_CASH_AND_PRECIOUS_METALS": "Tiền và các khoản tương đương tiền", "BS_SHORT_TERM_RECEIVABLES": "Các khoản phải thu ngắn hạn",
    "BS_INVENTORIES": "Hàng tồn kho", "BS_SHORT_TERM_ASSETS": "TÀI SẢN NGẮN HẠN", "BS_FIXED_ASSETS": "Tài sản cố định",
    "BS_LONG_TERM_ASSETS": "TÀI SẢN DÀI HẠN", "BS_TOTAL_ASSETS": "TỔNG CỘNG TÀI SẢN",
    "BS_SHORT_TERM_LIABILITIES": "Nợ ngắn hạn", "BS_LONG_TERM_LIABILITIES": "Nợ dài hạn",
    "BS_TOTAL_LIABILITIES": "NỢ PHẢI TRẢ", "BS_EQUITY": "VỐN CHỦ SỞ HỮU", "BS_MINORITY_INTEREST": "Lợi ích cổ đông không kiểm soát",
    "BS_TOTAL_LIABILITIES_AND_EQUITY": "TỔNG CỘNG NGUỒN VỐN",
    "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES": "Lưu chuyển tiền thuần từ hoạt động kinh doanh",
    "CF_NET_CASH_FLOWS_FROM_INVESTING_ACTIVITIES": "Lưu chuyển tiền thuần từ hoạt động đầu tư",
    "CF_NET_CASH_FLOWS_FROM_FINANCING_ACTIVITIES": "Lưu chuyển tiền thuần từ hoạt động tài chính",
    "CF_NET_CASH_FLOWS_DURING_THE_PERIOD": "Lưu chuyển tiền thuần trong kỳ",
    "CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD": "Tiền và tương đương tiền đầu kỳ",
    "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD": "Tiền và tương đương tiền cuối kỳ",
}
_DEMO_STATEMENT = {"IS": IS, "BS": BS, "CF": CF}
_TY = 1_000_000_000


def _demo_period(rev_ty: float, gm: float, cash_begin: int, equity: int, k: int) -> tuple[dict[str, int], int, int]:
    """Một kỳ tổng hợp khớp các đẳng thức kế toán; trả (số theo mã dòng, tiền cuối kỳ, vốn chủ cuối kỳ)."""
    rev = int(rev_ty * _TY)
    gross = int(rev * gm)
    cogs = gross - rev
    selling, admin = -int(rev * 0.04), -int(rev * 0.025)
    fin_inc, fin_exp = int(rev * 0.006), -int(rev * 0.018)
    op = gross + selling + admin + fin_inc + fin_exp
    other = int(rev * 0.002)
    pbt = op + other
    tax = -int(max(pbt, 0) * 0.2)
    npat = pbt + tax
    parent = int(npat * 0.97)
    cfo = int(npat * (1.15 if k % 3 else 0.7))
    cfi = -int(rev * 0.05)
    cff = -int(npat * 0.3)
    end = cash_begin + cfo + cfi + cff
    equity_end = equity + npat - int(npat * 0.3)
    receivable, inventory = int(rev * 0.55), int(rev * 0.8)
    short = end + receivable + inventory + int(rev * 0.1)
    fixed = int(rev * 2.2)
    long_ = fixed + int(rev * 0.4)
    total = short + long_
    st_liab = int(short / 1.35)
    lt_liab = total - st_liab - equity_end
    v = {"IS_NET_REVENUE": rev, "IS_COST_OF_GOODS_SOLD": cogs, "IS_GROSS_PROFIT": gross, "IS_FINANCIAL_INCOME": fin_inc,
         "IS_FINANCIAL_EXPENSES": fin_exp, "IS_SELLING_EXPENSES": selling, "IS_GENERAL_AND_ADMINISTRATIVE_EXPENSES": admin,
         "IS_OPERATING_PROFIT": op, "IS_OTHER_PROFIT": other, "IS_PROFIT_BEFORE_TAX": pbt,
         "IS_CORPORATE_INCOME_TAX_EXPENSES": tax, "IS_NET_PROFIT_AFTER_TAX": npat,
         "IS_PROFIT_AFTER_TAX_FOR_SHAREHOLDERS_OF_PARENT_COMPANY": parent,
         "BS_CASH_AND_PRECIOUS_METALS": end, "BS_SHORT_TERM_RECEIVABLES": receivable, "BS_INVENTORIES": inventory,
         "BS_SHORT_TERM_ASSETS": short, "BS_FIXED_ASSETS": fixed, "BS_LONG_TERM_ASSETS": long_, "BS_TOTAL_ASSETS": total,
         "BS_SHORT_TERM_LIABILITIES": st_liab, "BS_LONG_TERM_LIABILITIES": lt_liab, "BS_TOTAL_LIABILITIES": st_liab + lt_liab,
         "BS_EQUITY": equity_end, "BS_MINORITY_INTEREST": int(equity_end * 0.03), "BS_TOTAL_LIABILITIES_AND_EQUITY": total,
         "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES": cfo, "CF_NET_CASH_FLOWS_FROM_INVESTING_ACTIVITIES": cfi,
         "CF_NET_CASH_FLOWS_FROM_FINANCING_ACTIVITIES": cff, "CF_NET_CASH_FLOWS_DURING_THE_PERIOD": cfo + cfi + cff,
         "CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD": cash_begin,
         "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD": end}
    return v, end, equity_end


def demo_items() -> list[Item]:
    """Báo cáo tổng hợp tất định của mã DEMO: 16 quý (2022-Q4 đến 2026-Q3) và 4 năm (2022–2025)."""
    items: list[Item] = []
    order = {k: i for i, k in enumerate(_DEMO_NAMES)}

    def emit(period: str, values: dict[str, int]) -> None:
        for item_id, value in values.items():
            items.append(Item(_DEMO_STATEMENT[item_id[:2]], period, item_id, _DEMO_NAMES[item_id],
                              1 if _DEMO_NAMES[item_id].isupper() else 2, order[item_id], value))

    cash, equity = 1_200 * _TY, 9_000 * _TY
    year_vals: dict[int, list[dict[str, int]]] = {}
    for k in range(16):
        n = 2022 * 4 + 3 + k          # 2022-Q4 ...
        y, q = n // 4, n % 4 + 1
        rev = 2_400 * (1.035 ** k) * (1.08 if q == 4 else 1.0)
        gm = 0.19 - 0.004 * max(0, k - 11)   # biên gộp giảm dần ở các quý gần nhất
        vals, cash, equity = _demo_period(rev, gm, cash, equity, k)
        emit(f"{y}-Q{q}", vals)
        year_vals.setdefault(y, []).append(vals)
    for y, qs in year_vals.items():
        if len(qs) != 4:
            continue
        flows = {k: sum(v[k] for v in qs) for k in qs[0] if k.startswith(("IS_", "CF_NET"))}
        stock = {k: qs[-1][k] for k in qs[-1] if k.startswith("BS_")}
        emit(str(y), {**flows, **stock, "CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD":
                      qs[0]["CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD"],
                      "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD": qs[-1]["CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD"]})
    return items


def demo_report() -> Report:
    return Report(DEMO_SYMBOL, "DN", "demo", datetime(2026, 11, 30, 18, 0).isoformat(timespec="seconds"),
                  tuple(demo_items()))
