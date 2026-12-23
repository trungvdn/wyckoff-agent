"""Thực hành trên số liệu thật cho khóa Phân tích cơ bản (#100 giai đoạn 3, docs/financials.md#thực-hành-trên-số-liệu-thật).

Mỗi bài có hình ở trang Phân tích cơ bản được 3 câu trắc nghiệm sinh từ `financial_view` (chế độ quý) của một mã: code
tính đáp án, các phương án sai lấy từ lỗi hay gặp (nhầm biên ròng với biên gộp, so kỳ trước thay vì cùng kỳ, nhầm điểm %
với %...). Không dùng LLM, không hỏi "có nên mua".

Đề tất định theo (bài, mã, kỳ báo cáo, ngày giá với bài định giá): trình duyệt chỉ nhận câu hỏi và phương án; lúc chấm,
server dựng lại đề từ cùng số liệu và so `key` (băm nội dung đề) để biết số liệu chưa đổi giữa lúc xem và lúc nộp.
Câu thiếu số thì bỏ; còn dưới `MIN_QUESTIONS` câu thì mã đó không dùng được cho bài.
"""
from __future__ import annotations

import hashlib
import json
import random
from typing import Any, Callable, Sequence

from wyckoff.course import FUNDAMENTAL_CHARTS, FUNDAMENTAL_PRACTICE_ONLY
from wyckoff.financials import (CASH_PATTERNS, CFO_TO_PROFIT_MIN, CURRENT_COVERED_MIN, LEVERAGE_HIGH_ABOVE,
                                LEVERAGE_LOW_BELOW, MARGIN_FLAT_PP)
from wyckoff.fmt import vn_g, vn_int, vn_num

PASS_RATIO = 0.7      # đạt khi đúng từ 70% số câu, cùng mốc quiz (wyckoff/journey.py::QUIZ_PASS)
MIN_QUESTIONS = 2     # ít hơn chừng này câu có đủ số thì báo chọn mã khác
MAX_OPTIONS = 4
CHART_TABS = {chart: tab for chart, tab, _ in FUNDAMENTAL_CHARTS} | {c: t for c, t in FUNDAMENTAL_PRACTICE_ONLY.values()}
WRONG_NOTE = "Số này không khớp phép tính trên hình."   # phương án sai thêm cho đủ 4 khi không còn lỗi hay gặp nào khác


class PracticeUnavailable(ValueError):
    """Mã không đủ số liệu cho bài (thiếu báo cáo, mẫu biểu không hỗ trợ, quá ít câu có số)."""


# ------------------------------------------------------------------ định dạng (chuỗi trong đề, kiểu Việt Nam)

def _pct(x: float) -> str:
    """17.4 -> '17,40%'."""
    return f"{vn_num(x)}%"


def _chg(x: float) -> str:
    """14.75 -> '+14,75%'; -1.21 -> '-1,21%'; 0 -> '0,00%'."""
    return f"{'+' if x > 0 else ''}{vn_num(x)}%"


def _pp(x: float) -> str:
    """-1.6 -> '-1,60 điểm %'."""
    return f"{'+' if x > 0 else ''}{vn_num(x)} điểm %"


def _times(x: float) -> str:
    """0.92 -> '0,92 lần'."""
    return f"{vn_num(x)} lần"


def _ty(v: float) -> str:
    """Đồng -> '4.020,8 tỷ đồng'; số âm giữ dấu: '-201,0 tỷ đồng'."""
    return f"{vn_num(v / 1e9, 1)} tỷ đồng"


def _dong(v: float) -> str:
    """20358.4 -> '20.358 đồng'."""
    return f"{vn_int(v)} đồng"


def _r(x: float | None, d: int = 2) -> float | None:
    return None if x is None else round(x, d)


# ------------------------------------------------------------------ dựng câu hỏi

Wrong = tuple[Any, str]   # (giá trị sai, vì sao người làm hay chọn nhầm)


def _seed(*parts: str) -> random.Random:
    return random.Random(int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:16], 16))


class _Builder:
    """Gom câu hỏi của một đề; thứ tự phương án trộn cố định theo (bài, mã, kỳ, mã câu)."""

    def __init__(self, seed: str) -> None:
        self.seed = seed
        self.questions: list[dict[str, Any]] = []

    def choice(self, qid: str, prompt: str, correct: str, wrongs: Sequence[tuple[str, str]], explain: str,
               chart: str) -> None:
        """Câu chọn một: `correct` là chữ của đáp án, `wrongs` các (chữ, ghi chú vì sao sai). Trùng chữ thì bỏ."""
        options = [correct]
        notes = {correct: ""}
        for text, why in wrongs:
            if text not in notes and len(options) < MAX_OPTIONS:
                options.append(text)
                notes[text] = why
        if len(options) < 2:
            return
        _seed(self.seed, qid).shuffle(options)
        self.questions.append({"id": qid, "prompt": prompt, "options": options, "answer": options.index(correct),
                               "notes": [notes[o] for o in options], "explain": explain, "chart": chart,
                               "tab": CHART_TABS[chart]})

    def number(self, qid: str, prompt: str, value: float | None, fmt: Callable[[float], str], wrongs: Sequence[Wrong],
               explain: str | Callable[[], str], chart: str, signed: bool = True) -> None:
        """Câu tính số: thiếu `value` thì bỏ câu. Không đủ 4 phương án khác nhau sau khi định dạng thì thêm số lệch
        (×1,5, ×0,5, ×2, đổi dấu nếu `signed`)."""
        if value is None:
            return
        text = fmt(value)
        opts = [(fmt(v), why) for v, why in wrongs if v is not None and fmt(v) != text]
        extra = [value * 1.5, value * 0.5, value * 2] + ([-value] if signed else []) if value else [1.0, 2.0, 5.0]
        seen = {text, *(t for t, _ in opts)}
        for v in extra:
            if len(opts) >= MAX_OPTIONS - 1:
                break
            if fmt(v) not in seen:
                opts.append((fmt(v), WRONG_NOTE))
                seen.add(fmt(v))
        self.choice(qid, prompt, text, opts, explain() if callable(explain) else explain, chart)


# ------------------------------------------------------------------ số liệu dùng chung

class _Data:
    def __init__(self, view: dict[str, Any], valuation: dict[str, Any] | None) -> None:
        self.v = view
        self.val = valuation or {}
        self.sym = view["symbol"]
        inc, bal, cash = view["income"], view["balance"], view["cashflow"]
        self.inc, self.bal, self.cash, self.ov = inc, bal, cash, view.get("overview") or {}
        self.ik, self.bk, self.ck = inc["kpis"], bal.get("kpis") or {}, cash.get("kpis") or {}
        self.label = inc["label"]
        self.series = inc["series"]
        self.bseries = bal.get("series") or []
        self.cseries = cash.get("series") or []
        self.ratios = view.get("ratios") or []

    def ago(self, series: list[dict[str, Any]], n: int = 4) -> dict[str, Any]:
        return series[-1 - n] if len(series) > n else {}

    def prev(self, series: list[dict[str, Any]]) -> dict[str, Any]:
        return series[-2] if len(series) > 1 else {}


def _growth(now: float | None, before: float | None) -> float | None:
    if now is None or before is None or before <= 0:
        return None
    return round((now - before) / before * 100, 2)


def _part(parts: list[dict[str, Any]], key: str) -> dict[str, Any] | None:
    return next((p for p in parts if p["key"] == key), None)


# ------------------------------------------------------------------ đề từng bài

def _l2_1(d: _Data, q: _Builder) -> None:
    k, L, S = d.ik, d.label, d.sym
    q.number("doanh-thu", f"Doanh thu thuần {L} của {S} là bao nhiêu?", k["revenue"], _ty,
             [(k["revenue_year_ago"], "Đây là doanh thu cùng kỳ năm trước."),
              (d.ov.get("revenue_ttm"), "Đây là tổng 4 quý gần nhất (12 tháng), không phải riêng một quý."),
              (d.series[-1]["gross_profit"], "Đây là lợi nhuận gộp, đã trừ giá vốn.")],
             f"Đọc dòng Doanh thu thuần, cột {L} ở bảng Báo cáo kết quả kinh doanh.", "fin-income-series", signed=False)
    q.number("tang-truong", f"Doanh thu {L} của {S} thay đổi bao nhiêu so với cùng kỳ năm trước?", k["revenue_yoy"], _chg,
             [(_growth(k["revenue"], d.prev(d.series).get("revenue")), "Đây là so với quý liền trước, không phải cùng kỳ."),
              (k["profit_yoy"], "Đây là tăng trưởng lợi nhuận sau thuế.")],
             lambda: f"({_ty(k['revenue'])} − {_ty(k['revenue_year_ago'])}) ÷ {_ty(k['revenue_year_ago'])}.",
             "fin-income-series")
    rows = [s for s in d.series if s.get("revenue") is not None]
    if len(rows) >= 2:
        top = max(rows, key=lambda s: s["revenue"])
        others = [s for s in rows if s is not top]
        _seed(q.seed, "quy-cao-nhat").shuffle(others)
        q.choice("quy-cao-nhat", f"Trong {len(rows)} kỳ trên trang, kỳ nào {S} có doanh thu thuần cao nhất?", top["label"],
                 [(s["label"], f"Doanh thu kỳ này {_ty(s['revenue'])}, thấp hơn {_ty(top['revenue'])}.") for s in others],
                 f"Cột cao nhất là {top['label']}: {_ty(top['revenue'])}.", "fin-income-series")


def _l2_2(d: _Data, q: _Builder) -> None:
    k, L, S = d.ik, d.label, d.sym
    gm, gm_ago = k["gross_margin"], k["gross_margin_year_ago"]
    last = d.series[-1]
    q.number("bien-gop", f"Biên lợi nhuận gộp {L} của {S} là bao nhiêu?", gm, _pct,
             [(k["net_margin"], "Đây là biên lợi nhuận ròng (lợi nhuận sau thuế ÷ doanh thu)."),
              (gm_ago, "Đây là biên gộp cùng kỳ năm trước."),
              (_r(100 - gm) if gm is not None else None, "Đây là giá vốn ÷ doanh thu, phần còn lại mới là biên gộp.")],
             lambda: f"Lợi nhuận gộp {_ty(last['gross_profit'])} ÷ doanh thu {_ty(last['revenue'])}.",
             "fin-income-margins", signed=False)
    if gm is not None and gm_ago is not None:
        diff = round(gm - gm_ago, 2)
        q.number("diem-phan-tram", f"Biên gộp {L} thay đổi bao nhiêu so với cùng kỳ năm trước?", diff, _pp,
                 [(_growth(gm, gm_ago) if gm_ago > 0 else None,
                   "Đây là % thay đổi của chính biên gộp; chênh lệch hai tỷ lệ đọc bằng điểm %."),
                  (_r(k["net_margin"] - k["net_margin_year_ago"]) if k.get("net_margin_year_ago") is not None
                   and k.get("net_margin") is not None else None, "Đây là thay đổi của biên ròng.")],
                 f"{_pct(gm)} − {_pct(gm_ago)}.", "fin-income-margins")
        flat, up, down = ("Gần như giữ nguyên (đổi dưới " + vn_g(MARGIN_FLAT_PP) + " điểm %)", "Mở rộng", "Thu hẹp")
        correct = flat if abs(diff) < MARGIN_FLAT_PP else up if diff > 0 else down
        q.choice("chieu-bien", f"So với cùng kỳ năm trước, biên gộp {L} của {S} đang thế nào?", correct,
                 [(t, f"Biên gộp đổi {_pp(diff)}.") for t in (up, down, flat)],
                 f"Từ {_pct(gm_ago)} sang {_pct(gm)}: {_pp(diff)}.", "fin-income-margins")


def _l2_3(d: _Data, q: _Builder) -> None:
    k, L, S = d.ik, d.label, d.sym
    costs = d.inc.get("costs")
    q.number("bien-rong", f"Biên lợi nhuận ròng {L} của {S} là bao nhiêu?", k["net_margin"], _pct,
             [(k["gross_margin"], "Đây là biên gộp, chưa trừ chi phí bán hàng, quản lý, tài chính, thuế."),
              (k.get("net_margin_year_ago"), "Đây là biên ròng cùng kỳ năm trước."),
              (costs["total_pct_revenue"] if costs else None, "Đây là tổng chi phí sau lợi nhuận gộp trên doanh thu.")],
             lambda: f"Lợi nhuận sau thuế {_ty(k['net_profit'])} ÷ doanh thu {_ty(k['revenue'])}.",
             "fin-income-waterfall")
    if costs and len(costs["parts"]) >= 2:
        parts = sorted(costs["parts"], key=lambda p: -p["value"])
        top = parts[0]
        q.choice("chi-phi-lon-nhat", f"Sau lợi nhuận gộp, khoản chi phí nào của {S} lớn nhất trong {L}?", top["label"],
                 [(p["label"], f"Khoản này {_ty(p['value'])} ({_pct(p['pct_revenue'])} doanh thu).") for p in parts[1:]],
                 f"{top['label']}: {_ty(top['value'])}, bằng {_pct(top['pct_revenue'])} doanh thu.", "fin-income-costs")
        q.number("tong-chi-phi", f"Tổng các khoản chi phí sau lợi nhuận gộp {L} bằng bao nhiêu % doanh thu?",
                 costs["total_pct_revenue"], _pct,
                 [(top["pct_revenue"], "Đây chỉ là khoản lớn nhất, chưa cộng các khoản khác."),
                  (k["gross_margin"], "Đây là biên gộp."), (k["net_margin"], "Đây là biên ròng.")],
                 " + ".join(_pct(p["pct_revenue"]) for p in costs["parts"]) + ".", "fin-income-costs", signed=False)


def _l2_4(d: _Data, q: _Builder) -> None:
    k, L, S = d.ik, d.label, d.sym
    prev = d.prev(d.series)
    q.number("loi-nhuan-cung-ky", f"Lợi nhuận sau thuế {L} của {S} thay đổi bao nhiêu so với cùng kỳ năm trước?",
             k["profit_yoy"], _chg,
             [(_growth(k["net_profit"], prev.get("net_profit")), "Đây là so với quý liền trước."),
              (k["revenue_yoy"], "Đây là tăng trưởng doanh thu.")],
             lambda: f"({_ty(k['net_profit'])} − {_ty(k['net_profit_year_ago'])}) ÷ {_ty(k['net_profit_year_ago'])}.",
             "fin-income-series")
    qoq = _growth(k["revenue"], prev.get("revenue"))
    q.number("doanh-thu-ky-truoc", f"Doanh thu {L} của {S} thay đổi bao nhiêu so với quý liền trước ({prev.get('label')})?",
             qoq, _chg,
             [(k["revenue_yoy"], "Đây là so với cùng kỳ năm trước."),
              (_growth(k["net_profit"], prev.get("net_profit")), "Đây là thay đổi của lợi nhuận.")],
             lambda: f"({_ty(k['revenue'])} − {_ty(prev['revenue'])}) ÷ {_ty(prev['revenue'])}. Doanh nghiệp có mùa vụ "
                     "thì so quý liền trước dễ đọc sai, nên ưu tiên so cùng kỳ.", "fin-income-series")
    q.number("ttm", f"Lợi nhuận sau thuế 12 tháng gần nhất của {S} (tới {L}) thay đổi bao nhiêu so với 12 tháng trước đó?",
             d.ov.get("profit_ttm_yoy"), _chg,
             [(k["profit_yoy"], "Đây chỉ là riêng một quý so với cùng kỳ."),
              (d.ov.get("revenue_ttm_yoy"), "Đây là doanh thu 12 tháng.")],
             "Cộng 4 quý gần nhất rồi so với tổng 4 quý trước đó: bớt nhiễu của một quý riêng lẻ.", "ov-growth")


def _l2_5(d: _Data, q: _Builder) -> None:
    c, S, L = d.ck, d.sym, d.label
    cfo, np_ = c.get("cfo_ttm"), c.get("net_profit_ttm")
    q.number("tien-kinh-doanh", f"Tiền thu từ hoạt động kinh doanh 12 tháng gần nhất của {S} (tới {L}) là bao nhiêu?",
             cfo, _ty,
             [(np_, "Đây là lợi nhuận sau thuế 12 tháng, chưa phải tiền."),
              (d.cseries[-1].get("operating") if d.cseries else None, "Đây chỉ là riêng quý gần nhất."),
              (c.get("after_investing_ttm"), "Đây là phần còn lại sau khi trừ tiền chi đầu tư.")],
             "Cộng dòng tiền kinh doanh của 4 quý gần nhất trên hình.", "fin-cash-series")
    if cfo is not None and np_ is not None and np_ > 0:
        more, less = "Tiền thu từ kinh doanh lớn hơn lợi nhuận", "Tiền thu từ kinh doanh nhỏ hơn lợi nhuận"
        q.choice("so-sanh", f"12 tháng gần nhất, tiền thu từ kinh doanh của {S} so với lợi nhuận sau thuế thế nào?",
                 more if cfo >= np_ else less, [(t, "") for t in (more, less)],
                 f"Tiền thu từ kinh doanh {_ty(cfo)}, lợi nhuận sau thuế {_ty(np_)}.", "fin-cash-series")
    q.number("loi-nhuan-12t", f"Lợi nhuận sau thuế 12 tháng gần nhất của {S} (tới {L}) là bao nhiêu?", np_, _ty,
             [(cfo, "Đây là tiền thu từ kinh doanh, không phải lợi nhuận."),
              (d.ik.get("net_profit"), "Đây chỉ là lợi nhuận riêng quý gần nhất."),
              (d.ov.get("revenue_ttm"), "Đây là doanh thu 12 tháng.")],
             "Cộng lợi nhuận sau thuế của 4 quý gần nhất.", "fin-cash-series")


def _l3_1(d: _Data, q: _Builder) -> None:
    b, S, L = d.bal, d.sym, d.label
    total = b.get("total")
    eq = _part(b.get("sources") or [], "equity")
    if total and eq:
        liab = total - eq["value"]
        q.number("ty-trong-von-chu", f"Vốn chủ sở hữu chiếm bao nhiêu % tổng nguồn vốn của {S} cuối {L}?", eq["pct"], _pct,
                 [(_r(liab / total * 100), "Đây là tỷ trọng nợ phải trả."),
                  (_r(eq["value"] / liab * 100) if liab > 0 else None, "Đây là vốn chủ chia nợ phải trả, không chia tổng nguồn vốn."),
                  (d.bk.get("equity_yoy"), "Đây là tăng trưởng vốn chủ so với cùng kỳ.")],
                 f"Vốn chủ {_ty(eq['value'])} ÷ tổng nguồn vốn {_ty(total)}.", "fin-balance", signed=False)
    assets = [a for a in b.get("assets") or [] if a.get("value")]
    if len(assets) >= 2:
        top = max(assets, key=lambda a: a["value"])
        q.choice("tai-san-lon-nhat", f"Cuối {L}, khoản tài sản nào chiếm tỷ trọng lớn nhất trong tổng tài sản của {S}?",
                 top["label"], [(a["label"], f"Khoản này {_pct(a['pct'])} tổng tài sản.") for a in
                                sorted(assets, key=lambda a: -a["value"])[1:]],
                 f"{top['label']}: {_ty(top['value'])}, {_pct(top['pct'])} tổng tài sản.", "fin-balance")
    q.number("tong-tai-san", f"Tổng tài sản của {S} cuối {L} thay đổi bao nhiêu so với cùng kỳ năm trước?",
             d.bk.get("total_assets_yoy"), _chg,
             [(d.bk.get("equity_yoy"), "Đây là thay đổi của vốn chủ sở hữu."),
              (d.ik.get("revenue_yoy"), "Đây là tăng trưởng doanh thu."),
              (_growth(total, d.prev(d.bseries).get("total_assets")), "Đây là so với cuối quý liền trước.")],
             lambda: f"({_ty(d.bk['total_assets'])} − {_ty(d.bk['total_assets_year_ago'])}) ÷ {_ty(d.bk['total_assets_year_ago'])}.",
             "fin-balance")


def _l3_2(d: _Data, q: _Builder) -> None:
    ch, S, L = d.bal.get("changes"), d.sym, d.label
    if not ch:
        return
    base = ch["base_label"]

    def growth(key: str) -> float | None:
        p = _part(ch["assets"], key)
        return _growth(p["value"], p["base"]) if p else None

    rec, inv = growth("receivables"), growth("inventory")
    rev_ttm = d.ov.get("revenue_ttm_yoy")
    q.number("phai-thu", f"Phải thu ngắn hạn của {S} cuối {L} thay đổi bao nhiêu so với cuối {base}?", rec, _chg,
             [(inv, "Đây là thay đổi của hàng tồn kho."), (rev_ttm, "Đây là tăng trưởng doanh thu 12 tháng.")],
             "(Cuối kỳ − cùng kỳ) ÷ cùng kỳ của dòng Phải thu ngắn hạn ở Bảng cân đối kế toán.", "fin-balance-changes")
    q.number("ton-kho", f"Hàng tồn kho của {S} cuối {L} thay đổi bao nhiêu so với cuối {base}?", inv, _chg,
             [(rec, "Đây là thay đổi của phải thu."), (rev_ttm, "Đây là tăng trưởng doanh thu 12 tháng.")],
             "(Cuối kỳ − cùng kỳ) ÷ cùng kỳ của dòng Hàng tồn kho ở Bảng cân đối kế toán.", "fin-balance-changes")
    moved = [a for a in ch["assets"] if a.get("change") is not None]
    if len(moved) >= 2:
        top = max(moved, key=lambda a: a["change"])
        if top["change"] > 0:
            q.choice("tang-nhieu-nhat", f"So với cuối {base}, khoản tài sản nào của {S} tăng nhiều nhất (tính bằng tiền)?",
                     top["label"], [(a["label"], f"Khoản này đổi {'+' if a['change'] > 0 else ''}{_ty(a['change'])}.")
                                    for a in sorted(moved, key=lambda a: -a["change"])[1:]],
                     f"{top['label']}: +{_ty(top['change'])}.", "fin-balance-changes")


def _l3_3(d: _Data, q: _Builder) -> None:
    S, L, k = d.sym, d.label, d.bk
    last = d.bseries[-1] if d.bseries else {}
    lev, liab, eq, ta = k.get("liabilities_to_equity"), last.get("liabilities"), last.get("equity"), last.get("total_assets")
    q.number("no-tren-von", f"Nợ phải trả trên vốn chủ sở hữu của {S} cuối {L} là bao nhiêu lần?", lev, _times,
             [(_r(eq / liab) if eq and liab else None, "Đây là vốn chủ chia nợ, ngược chiều."),
              (_r(liab / ta) if liab and ta else None, "Đây là nợ chia tổng tài sản."),
              (d.ago(d.bseries).get("liabilities_to_equity"), "Đây là số cùng kỳ năm trước.")],
             lambda: f"Nợ phải trả {_ty(liab)} ÷ vốn chủ {_ty(eq)}.", "fin-balance-series", signed=False)
    if lev is not None and eq and eq > 0:
        low, mid, high = (f"Thấp (dưới {vn_g(LEVERAGE_LOW_BELOW)} lần)",
                          f"Trung bình ({vn_g(LEVERAGE_LOW_BELOW)}–{vn_g(LEVERAGE_HIGH_ABOVE)} lần)",
                          f"Cao (trên {vn_g(LEVERAGE_HIGH_ABOVE)} lần)")
        correct = low if lev < LEVERAGE_LOW_BELOW else mid if lev <= LEVERAGE_HIGH_ABOVE else high
        q.choice("muc-no", f"Theo mốc tham khảo của trang, mức nợ trên vốn chủ {_times(lev)} của {S} thuộc nhóm nào?",
                 correct, [(t, "") for t in (low, mid, high)],
                 "Mốc chỉ để mô tả; mức hợp lý khác nhau theo ngành (ngân hàng, bất động sản dùng nợ nhiều hơn).",
                 "fin-balance-series")
    ch = d.bal.get("changes")
    eq_part = _part(ch["sources"], "equity") if ch else None
    if ch and eq_part and ch.get("total_change") is not None and eq_part.get("change") is not None:
        d_eq = eq_part["change"]
        d_liab = ch["total_change"] - d_eq
        a, b_, c = ("Nợ phải trả tăng nhiều hơn vốn chủ", "Vốn chủ tăng nhiều hơn nợ phải trả", "Tổng nguồn vốn giảm")
        correct = c if ch["total_change"] < 0 else a if d_liab > d_eq else b_
        q.choice("nguon-tang", f"So với cuối {ch['base_label']}, phần đổi của tổng nguồn vốn {S} đến từ đâu nhiều hơn?",
                 correct, [(t, "") for t in (a, b_, c)],
                 f"Nợ phải trả đổi {'+' if d_liab > 0 else ''}{_ty(d_liab)}, vốn chủ đổi {'+' if d_eq > 0 else ''}{_ty(d_eq)}.",
                 "fin-balance-changes")


def _l3_4(d: _Data, q: _Builder) -> None:
    S, L = d.sym, d.label
    last = d.bseries[-1] if d.bseries else {}
    cr = last.get("current_ratio")
    quick = d.ratios[-1].get("quick_ratio") if d.ratios else None
    q.number("hien-hanh", f"Tỷ số thanh toán hiện hành của {S} cuối {L} là bao nhiêu?", cr, _times,
             [(quick, "Đây là tỷ số thanh toán nhanh (đã bỏ hàng tồn kho)."),
              (_r(1 / cr) if cr else None, "Đây là nợ ngắn hạn chia tài sản ngắn hạn, ngược chiều."),
              (d.ago(d.bseries).get("current_ratio"), "Đây là số cùng kỳ năm trước.")],
             lambda: f"Tài sản ngắn hạn {_ty(last['short_assets'])} ÷ nợ ngắn hạn {_ty(last['short_liabilities'])}.",
             "fin-balance-short", signed=False)
    q.number("nhanh", f"Tỷ số thanh toán nhanh của {S} cuối {L} là bao nhiêu?", quick, _times,
             [(cr, "Đây là tỷ số hiện hành, chưa bỏ hàng tồn kho."),
              (_r(1 / quick) if quick else None, "Đây là số nghịch đảo."),
              (d.ago(d.ratios).get("quick_ratio"), "Đây là số cùng kỳ năm trước.")],
             "(Tài sản ngắn hạn − hàng tồn kho) ÷ nợ ngắn hạn.", "fin-liquidity", signed=False)
    if cr is not None:
        yes, no = "Tài sản ngắn hạn đủ phủ nợ ngắn hạn", "Tài sản ngắn hạn ít hơn nợ ngắn hạn"
        q.choice("du-phu", f"Với tỷ số hiện hành {_times(cr)}, câu nào mô tả đúng {S} cuối {L}?",
                 yes if cr >= CURRENT_COVERED_MIN else no, [(yes, ""), (no, "")],
                 f"Mốc là {vn_g(CURRENT_COVERED_MIN)} lần: từ mốc này tài sản ngắn hạn đủ phủ nợ ngắn hạn.", "fin-balance-short")


def _l4_1(d: _Data, q: _Builder) -> None:
    c, S, L = d.ck, d.sym, d.label
    pat = d.cash.get("pattern")
    if pat:
        others = [t for code, (t, _) in sorted(CASH_PATTERNS.items()) if code != pat["code"]]
        _seed(q.seed, "mau-hinh").shuffle(others)
        q.choice("mau-hinh", f"12 tháng gần nhất (tới {L}), mẫu hình ba dòng tiền của {S} là gì?", pat["title"],
                 [(t, "Dấu của ba dòng tiền trên hình không khớp mẫu này.") for t in others],
                 pat["text"], "fin-cash-pattern")
    inv = c.get("investing_ttm")
    q.number("dau-tu", f"Dòng tiền đầu tư 12 tháng gần nhất của {S} (tới {L}) là bao nhiêu?", inv, _ty,
             [(c.get("financing_ttm"), "Đây là dòng tiền tài chính."),
              (d.cseries[-1].get("investing") if d.cseries else None, "Đây chỉ là riêng quý gần nhất.")],
             "Cộng dòng tiền đầu tư 4 quý; số âm là tiền chi ra.", "fin-cash-bridge")
    flows = {"Kinh doanh": c.get("cfo_ttm"), "Đầu tư": inv, "Tài chính": c.get("financing_ttm")}
    if all(v is not None for v in flows.values()) and max(flows.values()) > 0:
        top = max(flows, key=lambda n: flows[n])
        q.choice("dong-lon-nhat", f"12 tháng gần nhất, dòng tiền nào mang về cho {S} nhiều tiền nhất?", top,
                 [(n, f"Dòng {n.lower()}: {_ty(v)}.") for n, v in flows.items()],
                 "; ".join(f"{n}: {_ty(v)}" for n, v in flows.items()) + ".", "fin-cash-bridge")


def _l4_2(d: _Data, q: _Builder) -> None:
    c, S, L = d.ck, d.sym, d.label
    ratio, cfo, np_ = c.get("cfo_to_profit"), c.get("cfo_ttm"), c.get("net_profit_ttm")
    last = d.cseries[-1] if d.cseries else {}
    q_ratio = _r(last["operating"] / last["net_profit"]) if last.get("operating") is not None and last.get("net_profit") else None
    q.number("ty-le", f"12 tháng gần nhất (tới {L}), tiền thu từ kinh doanh của {S} bằng bao nhiêu lần lợi nhuận sau thuế?",
             ratio, _times,
             [(_r(np_ / cfo) if cfo and np_ else None, "Đây là lợi nhuận chia tiền, ngược chiều."),
              (q_ratio, "Đây chỉ là riêng quý gần nhất; một quý dễ lệch vì mùa vụ.")],
             lambda: f"{_ty(cfo)} ÷ {_ty(np_)}.", "fin-cash-series", signed=False)
    if ratio is not None and np_ is not None and np_ > 0:
        a, b_, c3 = ("Lợi nhuận đã về thành tiền (từ 1 lần)",
                     f"Một phần lợi nhuận chưa thu thành tiền ({vn_g(CFO_TO_PROFIT_MIN)}–1 lần)",
                     f"Tiền thu về thấp hơn nhiều so với lợi nhuận (dưới {vn_g(CFO_TO_PROFIT_MIN)} lần)")
        correct = a if ratio >= 1 else b_ if ratio >= CFO_TO_PROFIT_MIN else c3
        q.choice("muc-chuyen-hoa", f"Với tỷ lệ {_times(ratio)}, câu nào mô tả đúng {S}?", correct,
                 [(t, "") for t in (a, b_, c3)], "So tiền thu từ kinh doanh với lợi nhuận: bằng nhau là 1 lần.", "fin-cash-series")
    q.number("tien-cung-ky", f"Tiền thu từ kinh doanh 12 tháng của {S} (tới {L}) thay đổi bao nhiêu so với 12 tháng trước đó?",
             c.get("cfo_ttm_yoy"), _chg,
             [(d.ov.get("profit_ttm_yoy"), "Đây là thay đổi của lợi nhuận 12 tháng."),
              (d.ov.get("revenue_ttm_yoy"), "Đây là thay đổi của doanh thu 12 tháng.")],
             lambda: f"({_ty(cfo)} − {_ty(c['cfo_ttm_year_ago'])}) ÷ {_ty(c['cfo_ttm_year_ago'])}.", "fin-cash-series")


def _l4_3(d: _Data, q: _Builder) -> None:
    c, S, L = d.ck, d.sym, d.label
    cfo, inv, after = c.get("cfo_ttm"), c.get("investing_ttm"), c.get("after_investing_ttm")
    q.number("con-lai", f"12 tháng gần nhất (tới {L}), tiền kinh doanh của {S} sau khi trừ tiền chi đầu tư còn bao nhiêu?",
             after, _ty,
             [(cfo, "Đây là tiền kinh doanh, chưa trừ đầu tư."),
              (cfo - inv if cfo is not None and inv is not None else None, "Cộng nhầm dấu: dòng đầu tư âm đã là tiền chi ra."),
              (c.get("net_profit_ttm"), "Đây là lợi nhuận sau thuế 12 tháng.")],
             lambda: f"{_ty(cfo)} + ({_ty(inv)}).", "fin-cash-flows")
    if after is not None:
        plus, minus = "Còn dư tiền sau khi chi đầu tư", "Thiếu tiền, phải dùng tiền sẵn có hoặc vốn bên ngoài"
        q.choice("du-thieu", f"Câu nào mô tả đúng dòng tiền của {S} trong 12 tháng gần nhất?",
                 plus if after >= 0 else minus, [(plus, ""), (minus, "")],
                 f"Tiền kinh doanh trừ tiền đầu tư: {_ty(after)}.", "fin-cash-flows")
    last = d.cseries[-1] if d.cseries else {}
    q.number("quy-gan-nhat", f"Riêng {L}, tiền kinh doanh của {S} sau khi trừ tiền chi đầu tư là bao nhiêu?",
             last.get("after_investing"), _ty,
             [(last.get("operating"), "Đây là tiền kinh doanh, chưa trừ đầu tư."), (after, "Đây là tổng 12 tháng.")],
             lambda: f"{_ty(last['operating'])} + ({_ty(last['investing'])}).", "fin-cash-flows")


def _l5_1(d: _Data, q: _Builder) -> None:
    S, L = d.sym, d.label
    r = d.ratios[-1] if d.ratios else {}
    ago = d.ago(d.ratios)
    q.number("roe", f"ROE 12 tháng của {S} tới {L} là bao nhiêu?", r.get("roe"), _pct,
             [(r.get("roa"), "Đây là ROA (chia tổng tài sản, không chia vốn chủ)."),
              (d.ov.get("net_margin_ttm"), "Đây là biên lợi nhuận ròng 12 tháng."),
              (ago.get("roe"), "Đây là ROE cùng kỳ năm trước.")],
             "Lợi nhuận 12 tháng của cổ đông công ty mẹ ÷ vốn chủ bình quân đầu và cuối 12 tháng.", "fin-roe")
    q.number("roa", f"ROA 12 tháng của {S} tới {L} là bao nhiêu?", r.get("roa"), _pct,
             [(r.get("roe"), "Đây là ROE (chia vốn chủ)."), (ago.get("roa"), "Đây là ROA cùng kỳ năm trước."),
              (d.ov.get("net_margin_ttm"), "Đây là biên lợi nhuận ròng 12 tháng.")],
             "Lợi nhuận sau thuế 12 tháng ÷ tổng tài sản bình quân đầu và cuối 12 tháng.", "fin-roe")
    if r.get("roe") is not None and ago.get("roe") is not None:
        diff = r["roe"] - ago["roe"]
        up, down, flat = "Tăng", "Giảm", f"Gần như giữ nguyên (đổi dưới {vn_g(MARGIN_FLAT_PP)} điểm %)"
        q.choice("chieu-roe", f"So với cùng kỳ năm trước ({ago['label']}), ROE của {S} đang thế nào?",
                 flat if abs(diff) < MARGIN_FLAT_PP else up if diff > 0 else down, [(t, "") for t in (up, down, flat)],
                 f"Từ {_pct(ago['roe'])} sang {_pct(r['roe'])}: {_pp(round(diff, 2))}.", "fin-roe")


def _l5_2(d: _Data, q: _Builder) -> None:
    v, S = d.val, d.sym
    pb, bvps, price = v.get("pb"), v.get("bvps"), v.get("price")
    day = v.get("day_label", "")
    q.number("pb", f"Giá đóng cửa {day} của {S} là {vn_num(price)} nghìn đồng. P/B là bao nhiêu?" if price else "",
             pb, _times,
             [(v.get("pe"), "Đây là P/E (chia lợi nhuận mỗi cổ phiếu)."),
              (_r(1 / pb) if pb else None, "Đây là giá trị sổ sách chia giá, ngược chiều.")],
             lambda: f"{_dong(price * 1000)} ÷ giá trị sổ sách mỗi cổ phiếu {_dong(bvps)}.", "ov-pb", signed=False)
    q.number("bvps", f"Giá trị sổ sách mỗi cổ phiếu của {S} (vốn chủ công ty mẹ kỳ gần nhất ÷ số cổ phiếu) là bao nhiêu?",
             bvps, _dong,
             [(v.get("eps"), "Đây là EPS, lợi nhuận mỗi cổ phiếu."),
              (price * 1000 if price else None, "Đây là giá thị trường.")],
             "Vốn chủ sở hữu của cổ đông công ty mẹ ÷ số cổ phiếu lưu hành.", "ov-pb", signed=False)
    if pb is not None:
        above, below = "Giá cao hơn giá trị sổ sách mỗi cổ phiếu", "Giá thấp hơn giá trị sổ sách mỗi cổ phiếu"
        q.choice("tren-duoi", f"P/B của {S} là {_times(pb)}. Câu nào đúng?", above if pb >= 1 else below,
                 [(above, ""), (below, "")],
                 "P/B lớn hơn 1 nghĩa là thị trường trả nhiều hơn giá trị sổ sách; P/B thấp không tự nó là rẻ.", "ov-pb")


def _l5_3(d: _Data, q: _Builder) -> None:
    v, S = d.val, d.sym
    pe, eps, price = v.get("pe"), v.get("eps"), v.get("price")
    day = v.get("day_label", "")
    q.number("pe", f"Giá đóng cửa {day} của {S} là {vn_num(price)} nghìn đồng. P/E là bao nhiêu?" if price else "",
             pe, _times,
             [(v.get("pb"), "Đây là P/B (chia giá trị sổ sách)."),
              (_r(eps / (price * 1000) * 100) if eps and price else None, "Đây là EPS ÷ giá (tỷ suất lợi nhuận, %), ngược chiều.")],
             lambda: f"{_dong(price * 1000)} ÷ EPS 12 tháng {_dong(eps)}.", "ov-pe", signed=False)
    q.number("eps", f"EPS 12 tháng của {S} dùng để tính P/E là bao nhiêu?", eps, _dong,
             [(v.get("bvps"), "Đây là giá trị sổ sách mỗi cổ phiếu."),
              (price * 1000 if price else None, "Đây là giá thị trường.")],
             "Lợi nhuận 12 tháng của cổ đông công ty mẹ ÷ số cổ phiếu lưu hành.", "ov-pe", signed=False)
    if pe is not None:
        q.number("pe-gia-tang", f"Nếu EPS giữ nguyên còn giá {S} tăng 10%, P/E sẽ là bao nhiêu?", _r(pe * 1.1), _times,
                 [(pe, "P/E đổi cùng tỷ lệ với giá khi EPS giữ nguyên."), (_r(pe * 0.9), "Giá tăng thì P/E tăng, không giảm."),
                  (_r(pe + 10), "Tăng 10% là nhân 1,1, không phải cộng 10.")],
                 f"{_times(pe)} × 1,1. P/E cao hơn không có nghĩa doanh nghiệp tốt hơn hay xấu hơn.", "ov-pe", signed=False)


def _l6_2(d: _Data, q: _Builder) -> None:
    S, L = d.sym, d.label
    sig = [s for s in d.v.get("signals") or [] if s["status"] != "na"]
    flagged = [s for s in sig if s["status"] == "flag"]
    if sig:
        n = len(flagged)
        q.number("so-dau-hieu", f"Trong {len(sig)} dấu hiệu tính được ở tab Sức khỏe, {S} (tới {L}) đang có bao nhiêu dấu hiệu?",
                 float(n), lambda x: f"{vn_int(x)} dấu hiệu", [(float(n + 1), ""), (float(max(n - 1, 0)), ""),
                                                             (float(len(sig) - n), "Đây là số dấu hiệu không xuất hiện.")],
                 "Đang có: " + (", ".join(s["label"].lower() for s in flagged) if flagged else "không có dấu hiệu nào") + ".",
                 "fin-signals", signed=False)
    ok = [s for s in sig if s["status"] == "ok"]
    if flagged and ok:
        pick = flagged[0]
        q.choice("dau-hieu-nao", f"Dấu hiệu nào dưới đây đang xuất hiện ở {S}?", pick["label"],
                 [(s["label"], "Dấu hiệu này không xuất hiện ở kỳ gần nhất.") for s in ok],
                 f"{pick['label']}: {pick['rule'].lower()}.", "fin-signals")
    elif ok and len(sig) >= 2 and not flagged:
        q.choice("dau-hieu-nao", f"Câu nào đúng về các dấu hiệu cần đọc kỹ của {S} (tới {L})?",
                 "Không dấu hiệu nào đang xuất hiện",
                 [(s["label"] + " đang xuất hiện", "Dấu hiệu này không xuất hiện.") for s in ok],
                 "Mọi dấu hiệu tính được đều ở trạng thái không thấy. Dấu hiệu chỉ là chỗ cần đọc thêm, không phải kết luận.",
                 "fin-signals")
    cfo_sig = next((s for s in sig if s["key"] == "cfo_vs_profit"), None)
    if cfo_sig:
        yes, no = "Có xuất hiện", "Không xuất hiện"
        ratio = cfo_sig["metrics"][0]["value"]
        q.choice("tien-loi-nhuan", f"Dấu hiệu \"{cfo_sig['label']}\" (dưới {vn_g(CFO_TO_PROFIT_MIN)} lần) có xuất hiện ở {S} không?",
                 yes if cfo_sig["status"] == "flag" else no, [(yes, ""), (no, "")],
                 f"Tỷ lệ tiền kinh doanh / lợi nhuận 12 tháng: {_times(ratio) if ratio is not None else '—'}.", "fin-signals")


def _l6_3(d: _Data, q: _Builder) -> None:
    o, S, L = d.ov, d.sym, d.label
    q.number("doanh-thu-12t", f"Bức tranh nhanh: doanh thu 12 tháng của {S} (tới {L}) thay đổi bao nhiêu so với 12 tháng trước đó?",
             o.get("revenue_ttm_yoy"), _chg,
             [(o.get("profit_ttm_yoy"), "Đây là lợi nhuận 12 tháng."),
              (d.ik.get("revenue_yoy"), "Đây chỉ là riêng một quý so với cùng kỳ.")],
             "Tổng doanh thu 4 quý gần nhất so với tổng 4 quý trước đó.", "ov-pictures")
    gm = o.get("gross_margin_ttm")
    q.number("bien-12t", f"Bức tranh nhanh: biên lợi nhuận gộp 12 tháng của {S} là bao nhiêu?", gm, _pct,
             [(o.get("net_margin_ttm"), "Đây là biên ròng 12 tháng."),
              (o.get("gross_margin_ttm_year_ago"), "Đây là biên gộp 12 tháng trước đó."),
              (d.ik.get("gross_margin"), "Đây chỉ là biên gộp riêng quý gần nhất.")],
             "Lợi nhuận gộp 4 quý ÷ doanh thu 4 quý.", "ov-pictures", signed=False)
    q.number("loi-nhuan-12t", f"Bức tranh nhanh: lợi nhuận sau thuế 12 tháng của {S} là bao nhiêu?", o.get("profit_ttm"), _ty,
             [(o.get("revenue_ttm"), "Đây là doanh thu 12 tháng."), (d.ik.get("net_profit"), "Đây chỉ là riêng quý gần nhất."),
              (d.ck.get("cfo_ttm"), "Đây là tiền thu từ kinh doanh 12 tháng.")],
             "Cộng lợi nhuận sau thuế của 4 quý gần nhất.", "ov-pictures")


LESSONS: dict[str, Callable[[_Data, _Builder], None]] = {
    "2-1": _l2_1, "2-2": _l2_2, "2-3": _l2_3, "2-4": _l2_4, "2-5": _l2_5,
    "3-1": _l3_1, "3-2": _l3_2, "3-3": _l3_3, "3-4": _l3_4,
    "4-1": _l4_1, "4-2": _l4_2, "4-3": _l4_3,
    "5-1": _l5_1, "5-2": _l5_2, "5-3": _l5_3,
    "6-2": _l6_2, "6-3": _l6_3,
}
VALUATION_LESSONS = ("5-2", "5-3")   # cần giá đóng cửa: đề đổi theo phiên


def has_practice(lesson_id: str) -> bool:
    return lesson_id in LESSONS


def valuation(price: float | None, day: str | None, eps: float | None, bvps: float | None) -> dict[str, Any] | None:
    """Số định giá cho bài 5.2, 5.3: giá nghìn đồng, EPS và giá trị sổ sách mỗi cổ phiếu bằng đồng. P/E chỉ khi EPS > 0,
    P/B chỉ khi giá trị sổ sách > 0 (cùng quy ước tab Tổng quan)."""
    if price is None or day is None:
        return None
    y, m, dd = day.split("-")
    return {"price": price, "day": day, "day_label": f"{dd}/{m}/{y}", "eps": eps, "bvps": bvps,
            "pe": round(price * 1000 / eps, 2) if eps is not None and eps > 0 else None,
            "pb": round(price * 1000 / bvps, 2) if bvps is not None and bvps > 0 else None}


def build_exam(lesson_id: str, view: dict[str, Any], val: dict[str, Any] | None = None) -> dict[str, Any]:
    """Đề thực hành đầy đủ (có đáp án) của một bài trên `financial_view` chế độ quý của một mã."""
    if lesson_id not in LESSONS:
        raise KeyError(lesson_id)
    if not view.get("available") or not view.get("supported") or not view.get("income", {}).get("series"):
        raise PracticeUnavailable("Mã này chưa có báo cáo tài chính dùng được, hãy chọn mã khác.")
    d = _Data(view, val if lesson_id in VALUATION_LESSONS else None)
    day = d.val.get("day") or ""
    q = _Builder("|".join((lesson_id, d.sym, view["income"]["period"], day)))
    LESSONS[lesson_id](d, q)
    questions = [x for x in q.questions if x["prompt"]]
    if len(questions) < MIN_QUESTIONS:
        raise PracticeUnavailable("Mã này chưa đủ số liệu cho bài thực hành này, hãy chọn mã khác.")
    key = hashlib.sha256(json.dumps([[x["prompt"], x["options"]] for x in questions], ensure_ascii=False)
                         .encode()).hexdigest()[:16]
    return {"lesson": lesson_id, "symbol": d.sym, "period": view["income"]["period"], "label": d.label,
            "price_day": day or None, "key": key, "questions": questions}


def public_exam(exam: dict[str, Any]) -> dict[str, Any]:
    """Đề gửi trình duyệt trước khi nộp: không có đáp án, ghi chú, lời giải."""
    return {**{k: exam[k] for k in ("lesson", "symbol", "period", "label", "price_day", "key")},
            "questions": [{k: x[k] for k in ("id", "prompt", "options", "chart", "tab")} for x in exam["questions"]]}


def grade_exam(exam: dict[str, Any], answers: list[int]) -> dict[str, Any]:
    """Chấm: `answers[i]` là chỉ số lựa chọn của câu i (đã kiểm tra số câu và chỉ số). Câu sai kèm ghi chú vì sao
    phương án đã chọn sai."""
    results = []
    for x, a in zip(exam["questions"], answers):
        results.append({"id": x["id"], "chosen": a, "answer": x["answer"], "correct": a == x["answer"],
                        "note": x["notes"][a] if a != x["answer"] else "", "explain": x["explain"],
                        "chart": x["chart"], "tab": x["tab"]})
    score = sum(r["correct"] for r in results)
    return {"score": score, "total": len(results), "passed": passes(score, len(results)), "results": results}


def passes(score: int, total: int) -> bool:
    return total > 0 and score >= total * PASS_RATIO


def valid_answers(exam: dict[str, Any], answers: Sequence[int]) -> bool:
    qs = exam["questions"]
    return len(answers) == len(qs) and all(0 <= a < len(x["options"]) for x, a in zip(qs, answers))
