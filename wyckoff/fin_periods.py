"""Bốn tab báo cáo của trang Phân tích cơ bản, tính riêng cho từng kỳ người dùng chọn (docs/financials.md#bốn-tab-báo-cáo).

`build_detail` trả khối `detail` của `/api/stocks/{mã}/financials`:

- `periods`: mỗi kỳ hiển thị một bộ `income` (tiêu đề, bốn số, 100 đồng doanh thu, cầu lợi nhuận so cùng kỳ), `balance`
  (tài sản, nguồn vốn, trả nợ ngắn hạn cộng dồn, nguồn và sử dụng vốn), `cash` (dòng tiền 12 tháng và riêng kỳ), mỗi bộ kèm
  `captions` là lời của từng bước trong hình 3D;
- `margins`, `cash_series`: chuỗi qua các kỳ cho biểu đồ;
- `signals`: từng dấu hiệu ở mỗi kỳ, kèm số kỳ liền nhau đang có dấu hiệu;
- `ratios`: chín chỉ số qua các kỳ, thay đổi so cùng kỳ và vị trí giữa mức thấp nhất, cao nhất.

Mọi số và câu do code soạn theo mẫu, chỉ mô tả, không đánh giá tốt xấu hay khuyến nghị. Thiếu số thì khối đó là None.
"""
from __future__ import annotations

from typing import Any

from wyckoff.fin_brief import _days
from wyckoff.financials import (BS, CF, CFF, CFI, CFO, CURRENT_COVERED_MIN, EQUITY, IS, NET_PROFIT, REVENUE, Report, _Book, _cashflow, _Ctx,
                                _growth, _health, _income, _pct, _ratio, _shift, _signals, period_label)
from wyckoff.fmt import vn_num

BEGIN = "CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD"
END = "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD"
SIGNAL_WINDOW = 4        # số kỳ gần nhất mà các dấu hiệu cần (biên gộp giảm 3 kỳ liền)
MARGINAL_MIN_PCT = 2.0   # doanh thu tăng ít hơn mức này thì không nói "mỗi 100 đồng doanh thu tăng thêm"

SHORT = {"cash": "Tiền", "investments": "Đầu tư NH", "receivables": "Phải thu", "inventory": "Tồn kho", "other_short": "NH khác",
         "fixed": "Cố định", "other_long": "DH khác", "other": "Tài sản", "short_liab": "Nợ NH", "long_liab": "Nợ DH", "liab": "Nợ",
         "equity": "Vốn chủ"}
LABEL = {"cash": "Tiền", "investments": "Đầu tư ngắn hạn", "receivables": "Phải thu ngắn hạn", "inventory": "Hàng tồn kho",
         "other_short": "Tài sản ngắn hạn khác", "fixed": "Tài sản cố định", "other_long": "Tài sản dài hạn khác", "other": "Tài sản",
         "short_liab": "Nợ ngắn hạn", "long_liab": "Nợ dài hạn", "liab": "Nợ phải trả", "equity": "Vốn chủ sở hữu"}
SHORT_ITEMS = (("cash", "BS_CASH_AND_PRECIOUS_METALS"), ("investments", "BS_SHORT_TERM_INVESTMENTS"),
               ("receivables", "BS_SHORT_TERM_RECEIVABLES"), ("inventory", "BS_INVENTORIES"))
SHORT_KEYS = tuple(k for k, _ in SHORT_ITEMS) + ("other_short",)


# ------------------------------------------------------------------ câu chữ

def _n(x: float, d: int = 1) -> str:
    """Số kiểu Việt Nam, không có "-0,0"."""
    s = vn_num(x, d)
    return s[1:] if s.startswith("-") and not any(c in "123456789" for c in s) else s


def _ty(v: float, d: int = 1) -> str:
    """Trị tuyệt đối theo tỷ đồng: 516_900_000_000 -> "516,9 tỷ"."""
    return f"{_n(abs(v) / 1e9, d)} tỷ"


def _up(v: float) -> str:
    return "tăng" if v >= 0 else "giảm"


def _still(v: float) -> bool:
    """Thay đổi làm tròn thành 0,0 tỷ."""
    return round(abs(v) / 1e9, 1) == 0


def _fact(value: str, text: str, pct: float | None = None, after: str = "") -> dict[str, Any]:
    """Một dòng số đứng cạnh tiêu đề: `text`, rồi `change` (% có dấu, giao diện tô màu), rồi `after`."""
    return {"value": value, "text": text, "change": pct, "after": after}


def _vs(value: str, name: str, now: int, ago: int | None) -> dict[str, Any]:
    g = _growth(now, ago)
    if g is not None:
        return _fact(value, f"{name},", g, "so với cùng kỳ.")
    return _fact(value, f"{name}." if ago is None else f"{name}, cùng kỳ {'lỗ' if ago < 0 else 'là'} {_ty(ago)}.")


def _cap(title: str, text: str) -> dict[str, str]:
    return {"title": title, "text": text}


# ------------------------------------------------------------------ kết quả kinh doanh

def _lines(b: _Book, p: str) -> dict[str, int] | None:
    """Các khoản cộng đúng thành lợi nhuận sau thuế (chi phí mang dấu âm); thiếu doanh thu, giá vốn hay lợi nhuận -> None."""
    rev, np_ = b.get(IS, p, *REVENUE), b.get(IS, p, *NET_PROFIT)
    gp, cogs = b.get(IS, p, "IS_GROSS_PROFIT"), b.get(IS, p, "IS_COST_OF_GOODS_SOLD")
    if gp is None and rev is not None and cogs is not None:
        gp = rev + cogs
    if rev is None or rev <= 0 or np_ is None or gp is None:
        return None
    sell = b.get(IS, p, "IS_SELLING_EXPENSES") or 0
    admin = b.get(IS, p, "IS_GENERAL_AND_ADMINISTRATIVE_EXPENSES") or 0
    fin = sum(b.get(IS, p, k) or 0 for k in ("IS_FINANCIAL_INCOME", "IS_FINANCIAL_EXPENSES", "IS_SHARE_OF_ASSOCIATES_AND_JOINT_VENTURES_RESULT"))
    tax = b.get(IS, p, "IS_CORPORATE_INCOME_TAX_EXPENSES") or 0
    return {"revenue": rev, "cogs": gp - rev, "selling": sell, "admin": admin, "financial": fin,
            "other": np_ - gp - sell - admin - fin - tax, "tax": tax, "net": np_}


STEPS = (("revenue", "Doanh thu"), ("cogs", "Giá vốn"), ("selling", "Bán hàng"), ("admin", "Quản lý"), ("financial", "Tài chính"),
         ("other", "Khác"), ("tax", "Thuế"))


def _costs(x: dict[str, int]) -> dict[str, int]:
    """Nơi 100 đồng doanh thu đi tới, số dương là chi; tài chính và thu nhập khác gộp ròng."""
    return {"cogs": -x["cogs"], "selling": -x["selling"], "admin": -x["admin"], "financial": -(x["financial"] + x["other"]), "tax": -x["tax"]}


def income_title(now: dict[str, int], ago: dict[str, int] | None, label: str) -> str:
    np_ = now["net"]
    if ago is None:
        return f"{label} {'lãi' if np_ >= 0 else 'lỗ'} {_ty(np_)} trên doanh thu {_ty(now['revenue'])}"
    dn, dr = np_ - ago["net"], now["revenue"] - ago["revenue"]
    sales = "doanh thu gần như không đổi" if _still(dr) else f"doanh thu {_up(dr)} {_ty(dr)}"
    # "dù" khi lợi nhuận và doanh thu đi ngược chiều nhau
    link = " khi " if (dn > 0) == (dr > 0) or _still(dr) else " dù "
    if ago["net"] < 0 <= np_:
        return f"Chuyển từ lỗ sang lãi {_ty(np_)}{link}{sales}"
    if np_ < 0 <= ago["net"]:
        return f"Chuyển từ lãi sang lỗ {_ty(np_)}{link}{sales}"
    if np_ < 0:
        return f"Vẫn lỗ {_ty(np_)}, {'bằng cùng kỳ' if _still(dn) else f'{'ít' if dn > 0 else 'nhiều'} hơn cùng kỳ {_ty(dn)}'}"
    if _still(dn):
        return f"Lợi nhuận gần như không đổi khi {sales}"
    return f"Lợi nhuận {_up(dn)} {_ty(dn)}{link}{sales}"


def _income_lead(now: dict[str, int], ago: dict[str, int] | None) -> str:
    part = -now["cogs"] / now["revenue"] * 100
    if ago is None:
        return f"Trong 100 đồng doanh thu, giá vốn lấy {_n(part, 0)} đồng. Chưa có số cùng kỳ năm trước để so."
    before = -ago["cogs"] / ago["revenue"] * 100
    dr = now["revenue"] - ago["revenue"]
    if abs(part - before) < 0.5:
        return f"Giá vốn đi cùng nhịp với doanh thu, vẫn chiếm khoảng {_n(part, 0)} đồng trong 100 đồng bán ra."
    marginal = -(now["cogs"] - ago["cogs"]) / dr * 100 if dr else 0.0
    if dr / ago["revenue"] * 100 >= MARGINAL_MIN_PCT and 0 < marginal <= 200:
        return (f"Mỗi 100 đồng doanh thu tăng thêm thì giá vốn lấy {_n(marginal, 0)} đồng. Cùng kỳ, giá vốn chỉ chiếm "
                f"{_n(before, 0)} đồng trong 100 đồng.") if marginal > before else (
                f"Mỗi 100 đồng doanh thu tăng thêm thì giá vốn chỉ lấy {_n(marginal, 0)} đồng. Cùng kỳ, giá vốn chiếm "
                f"{_n(before, 0)} đồng trong 100 đồng.")
    return f"Trong 100 đồng doanh thu, giá vốn lấy {_n(part, 1)} đồng, cùng kỳ là {_n(before, 1)} đồng."


def _income_captions(now: dict[str, int], ago: dict[str, int] | None, costs: dict[str, int], extra: int, label: str, base: str,
                     moves: tuple[int, int] | None) -> list[dict[str, str]]:
    rev, np_ = now["revenue"], now["net"]
    gross = rev + now["cogs"]
    names = [n for k, n in (("selling", "bán hàng"), ("admin", "quản lý"), ("financial", "tài chính"), ("tax", "thuế")) if costs[k] > 0]
    rest = sum(v for k, v in costs.items() if k != "cogs" and v > 0)
    joined = " và ".join([", ".join(names[:-1]), names[-1]] if len(names) > 1 else names)
    out = [
        _cap(f"{label} bán được {_ty(rev, 0)}", "Cả khối này là doanh thu thuần. Nhưng phần lớn chỉ đi qua công ty rồi trả cho người khác."
             + (f" Khối nhỏ đặt thêm lên trên là {_ty(extra)} thu ngoài bán hàng." if extra else "")),
        _cap(f"Trả giá vốn trước, hết {_ty(now['cogs'], 0)}", "Giá vốn là tiền nguyên liệu, nhân công, khấu hao để làm ra hàng đã bán. "
             + (f"Còn lại {_ty(gross, 0)}, gọi là lợi nhuận gộp." if gross >= 0 else f"Giá vốn cao hơn doanh thu {_ty(gross)}: bán ra đã lỗ gộp.")),
        _cap("Rồi tới các chi phí còn lại", f"{joined[0].upper()}{joined[1:]} lấy thêm {_ty(rest, 0)}." if joined else "Kỳ này không có khoản chi nào khác đáng kể."),
        _cap(f"Cuối cùng giữ lại {_ty(np_)}", f"Bán 100 đồng thì giữ được {_n(np_ / rev * 100)} đồng. Con số này là biên lợi nhuận ròng"
             + (f", cùng kỳ là {_n(ago['net'] / ago['revenue'] * 100)} đồng." if ago else ".")) if np_ >= 0
        else _cap(f"Chi phí vượt doanh thu {_ty(np_)}", "Phần viền đỏ là số chi vượt quá số thu: công ty lỗ sau thuế trong kỳ này."),
    ]
    if ago and moves:
        dn = np_ - ago["net"]
        out.append(_cap(f"So với {base}, lợi nhuận " + ("gần như không đổi" if _still(dn) else f"{_up(dn)} {_ty(dn)}"),
                        f"Hình đã phóng to, chỉ còn phần thay đổi. Bên xanh đẩy lợi nhuận lên {_ty(moves[0])}, bên đỏ kéo xuống {_ty(moves[1])}."))
    return out


def _income_period(ctx: _Ctx, p: str) -> dict[str, Any] | None:
    b, base = ctx.b, ctx.year_ago(p)
    now, ago = _lines(b, p), _lines(b, base)
    if now is None:
        return None
    label, base_label = period_label(p), period_label(base)
    rev, np_ = now["revenue"], now["net"]
    costs = _costs(now)
    costs_ago = _costs(ago) if ago else None
    names = {"cogs": "Giá vốn", "selling": "Bán hàng", "admin": "Quản lý", "tax": "Thuế",
             "financial": "Tài chính và khác, ròng" if costs["financial"] >= 0 else "Tài chính và khác, thu ròng"}
    rows = []
    for key, value in [*costs.items(), ("net", np_)]:
        pct = value / rev * 100
        before = None
        if ago and costs_ago:
            before = (ago["net"] if key == "net" else costs_ago[key]) / ago["revenue"] * 100
        rows.append({"key": key, "label": names.get(key, "Lợi nhuận sau thuế"), "short": "Tài chính" if key == "financial" else names.get(key, "Lợi nhuận"),
                     "value": value, "per100": round(pct, 1), "per100_ago": None if before is None else round(before, 1),
                     "change": None if before is None else _flat_zero(round(pct - before, 1))})
    extra = sum(-v for v in costs.values() if v < 0)
    bridge = None
    moves = None
    if ago:
        steps = [{"key": k, "label": lb, "value": now[k] - ago[k]} for k, lb in STEPS]
        moves = (sum(s["value"] for s in steps if s["value"] > 0), sum(s["value"] for s in steps if s["value"] < 0))
        bridge = {"base": ago["net"], "base_label": base_label, "now": np_, "delta": np_ - ago["net"], "steps": steps, "up": moves[0], "down": -moves[1]}
    gm = (rev + now["cogs"]) / rev * 100
    nm = np_ / rev * 100
    facts = [_vs(f"{'-' if np_ < 0 else ''}{_ty(np_)}", "Lợi nhuận sau thuế" if np_ >= 0 else "Lỗ sau thuế", np_, ago["net"] if ago else None),
             _vs(_ty(rev), "Doanh thu thuần", rev, ago["revenue"] if ago else None),
             _fact(f"{_n(gm, 2)}%", "Biên lợi nhuận gộp" + (f", cùng kỳ là {_n((ago['revenue'] + ago['cogs']) / ago['revenue'] * 100, 2)}%." if ago else ".")),
             _fact(f"{_n(nm, 2)}%", "Biên lợi nhuận ròng" + (f", cùng kỳ là {_n(ago['net'] / ago['revenue'] * 100, 2)}%." if ago else "."))]
    return {"title": income_title(now, ago, label), "lead": _income_lead(now, ago), "facts": facts, "revenue": rev, "net_profit": np_,
            "mix_title": f"Bán 100 đồng, {'giữ lại' if np_ >= 0 else 'lỗ'} {_n(abs(nm))} đồng", "costs": rows, "extra_income": extra,
            "bridge": bridge, "captions": _income_captions(now, ago, costs, extra, label, base_label, moves)}


def _margins(ctx: _Ctx, shown: list[str]) -> list[dict[str, Any]]:
    b, out = ctx.b, []
    first: float | None = None
    for p in shown:
        x = _lines(b, p)
        net = _pct(x["net"], x["revenue"]) if x else None
        title = "Ba lớp biên lợi nhuận"
        if net is not None and first is None:
            first = net
        elif net is not None and first is not None:
            d = net - first
            title = ("Biên ròng gần như không đổi qua các kỳ" if abs(d) < 0.05 else
                     f"Biên ròng {'cao' if d > 0 else 'thấp'} hơn đầu giai đoạn {_n(abs(d))} điểm %")
        out.append({"period": p, "label": period_label(p), "title": title, "net": net, "gross": _pct(x["revenue"] + x["cogs"], x["revenue"]) if x else None,
                    "operating": _pct(b.get(IS, p, "IS_OPERATING_PROFIT"), x["revenue"]) if x else None})
    return out


# ------------------------------------------------------------------ cân đối kế toán

def _sheet(b: _Book, p: str) -> dict[str, Any] | None:
    """Các khoản tài sản, nguồn vốn cộng đúng thành tổng tài sản. Thiếu phần ngắn hạn, dài hạn thì gộp một khối."""
    total = b.get(BS, p, "BS_TOTAL_ASSETS", "BS_TOTAL_LIABILITIES_AND_EQUITY")
    if not total or total <= 0:
        return None
    sa, la = b.get(BS, p, "BS_SHORT_TERM_ASSETS"), b.get(BS, p, "BS_LONG_TERM_ASSETS")
    sa = total - la if sa is None and la is not None else sa
    assets: dict[str, int] = {}
    if sa is None:
        assets["other"] = total
    else:
        for key, item in SHORT_ITEMS:
            assets[key] = b.get(BS, p, item) or 0
        assets["other_short"] = sa - sum(assets.values())
        assets["fixed"] = b.get(BS, p, "BS_FIXED_ASSETS") or 0
        assets["other_long"] = total - sa - assets["fixed"]
    eq, liab = b.get(BS, p, *EQUITY), b.get(BS, p, "BS_TOTAL_LIABILITIES")
    eq = total - liab if eq is None and liab is not None else eq
    if eq is None:
        return None
    liab = total - eq
    sl, ll = b.get(BS, p, "BS_SHORT_TERM_LIABILITIES"), b.get(BS, p, "BS_LONG_TERM_LIABILITIES")
    sl = liab - ll if sl is None and ll is not None else sl
    sources = {"liab": liab, "equity": eq} if sl is None else {"short_liab": sl, "long_liab": liab - sl, "equity": eq}
    return {"total": total, "short": sa, "short_liab": sl, "liab": liab, "equity": eq, "assets": assets, "sources": sources}


def balance_title(now: dict[str, Any], ago: dict[str, Any] | None) -> str:
    if now["equity"] <= 0:
        return f"Nợ phải trả lớn hơn tài sản {_ty(now['equity'])}"
    if ago is None:
        return f"Tài sản {_ty(now['total'])}, nợ phải trả chiếm {_n(now['liab'] / now['total'] * 100, 0)}%"
    dt, dl = now["total"] - ago["total"], now["liab"] - ago["liab"]
    if _still(dt):
        return "Tổng tài sản gần như không đổi so với cùng kỳ"
    if dt > 0:
        if dl <= 0:
            return f"Tài sản tăng {_ty(dt)}, toàn bộ nhờ vốn chủ"
        if dl >= dt:
            return f"Tài sản tăng {_ty(dt)}, toàn bộ đến từ nợ phải trả"
        return f"Tài sản tăng {_ty(dt)}, {_n(dl / dt * 100, 0)}% số đó đến từ nợ phải trả"
    return f"Tài sản giảm {_ty(dt)}, nợ phải trả " + ("gần như không đổi" if _still(dl) else f"{_up(dl)} {_ty(dl)}")


def _balance_lead(now: dict[str, Any], ago: dict[str, Any] | None) -> str:
    share = now["equity"] / now["total"] * 100
    if now["equity"] <= 0:
        text = "Vốn chủ sở hữu đang âm: lỗ các năm trước đã vượt quá số vốn góp."
    elif share >= 50:
        text = f"Vốn chủ là nguồn chính, {_n(share, 0)}% tổng nguồn vốn."
    else:
        text = f"Nợ phải trả là nguồn chính, {_n(100 - share, 0)}% tổng nguồn vốn."
    if ago and now["short"] is not None and now["short_liab"] is not None:
        gl, ga = _growth(now["short_liab"], ago["short_liab"]), _growth(now["short"], ago["short"])
        if gl is not None and ga is not None:
            text += f" Trong một năm, nợ ngắn hạn {_up(gl)} {_n(abs(gl), 0)}%, tài sản ngắn hạn {_up(ga)} {_n(abs(ga), 0)}%."
    return text


COVERED = {"cash": "Chỉ riêng tiền mặt đã đủ trả nợ ngắn hạn", "investments": "Tiền mặt và đầu tư ngắn hạn đủ trả nợ ngắn hạn",
           "receivables": "Thu hết phải thu là đủ trả nợ ngắn hạn", "inventory": "Phải bán được hàng tồn kho mới đủ trả nợ ngắn hạn",
           "other_short": "Phải dùng hết tài sản ngắn hạn mới đủ trả nợ"}
ADDS = {"cash": "Tiền", "investments": "thêm đầu tư ngắn hạn", "receivables": "thêm phải thu", "inventory": "thêm hàng tồn kho",
        "other_short": "thêm tài sản khác"}


def _coverage(now: dict[str, Any], ago: dict[str, Any] | None) -> dict[str, Any] | None:
    """Cộng dồn tài sản ngắn hạn từ thứ dễ thành tiền nhất, chia nợ ngắn hạn."""
    sl = now["short_liab"]
    # Bốn khoản cộng lại lớn hơn tổng tài sản ngắn hạn: số nguồn lệch, cộng dồn sẽ nói quá khả năng trả nợ
    if now["short"] is None or not sl or sl <= 0 or now["assets"]["other_short"] < 0:
        return None
    steps, cum, enough = [], 0, None
    for key in SHORT_KEYS:
        v = now["assets"][key]
        if v <= 0:
            continue
        cum += v
        steps.append({"key": key, "label": LABEL[key] if not steps else ADDS[key], "value": cum, "ratio": _ratio(cum, sl), "covered": cum >= sl, "left": cum - sl})
        if enough is None and cum >= sl:
            enough = key
    if not steps:
        return None
    before = _ratio(ago["short"], ago["short_liab"]) if ago and ago["short"] is not None and ago["short_liab"] else None
    return {"title": COVERED[enough] if enough else "Tài sản ngắn hạn không đủ trả nợ ngắn hạn", "enough": enough, "steps": steps, "debt": sl,
            "current_ratio_ago": before}


def _uses(now: dict[str, Any], ago: dict[str, Any] | None) -> dict[str, Any] | None:
    """Nguồn và sử dụng vốn trong 12 tháng: tài sản giảm, nợ và vốn tăng là nguồn; ngược lại là chỗ dùng. Hai bên bằng nhau."""
    if ago is None:
        return None
    src, use = [], []
    for side, sign in (("assets", -1), ("sources", 1)):
        for key in dict.fromkeys([*now[side], *ago[side]]):
            v = sign * (now[side].get(key, 0) - ago[side].get(key, 0))
            if not v:
                continue
            name = LABEL[key]
            low = name[0].lower() + name[1:]
            if v > 0:
                src.append({"key": key, "label": f"Giảm {low}" if side == "assets" else name, "value": v})
            else:
                use.append({"key": key, "label": name if side == "assets" else ("Vốn chủ giảm" if key == "equity" else f"Trả bớt {low}"), "value": -v})
    if not src or not use:
        return None
    src.sort(key=lambda x: -x["value"])
    use.sort(key=lambda x: -x["value"])
    total = sum(x["value"] for x in src)
    top = use[0]["label"]
    return {"title": f"{_ty(total)} lấy thêm, nhiều nhất vào {top[0].lower()}{top[1:]}", "total": total, "sources": src, "uses": use}


def _balance_captions(now: dict[str, Any], cov: dict[str, Any] | None) -> list[dict[str, str]]:
    total, sa, sl, eq = now["total"], now["short"], now["short_liab"], now["equity"]
    pc = lambda x: f"{_n(x * 100, 0)}%"   # noqa: E731
    out = [_cap(f"Công ty đang có {_ty(total, 0)} tài sản",
                "Dưới cùng là nhà xưởng, máy móc. Càng lên trên càng dễ đổi thành tiền, trên cùng là tiền mặt."),
           _cap("Tiền mua số tài sản đó lấy từ hai nguồn", f"{pc(eq / total)} là vốn của chủ, {pc(now['liab'] / total)} là nợ. Đồng tài sản nào cũng "
                "có nguồn, nên hai chồng luôn cao bằng nhau.") if eq > 0 else
           _cap("Nợ cao hơn cả tài sản", f"Chồng nợ {_ty(now['liab'], 0)} vượt chồng tài sản {_ty(eq, 0)}. Phần vượt đó là vốn chủ đang âm.")]
    if sa is None or cov is None:
        return out
    ratio = {s["key"]: s["value"] / sl for s in cov["steps"]}
    first, last = cov["steps"][0], cov["steps"][-1]
    wait = {"cash": "", "investments": "Thêm đầu tư ngắn hạn là đủ.", "receivables": "Phải chờ khách trả nợ mới đủ.",
            "inventory": "Phải bán được hàng tồn kho mới đủ.", "other_short": "Phải dùng hết tài sản ngắn hạn mới đủ."}
    if cov["enough"] == first["key"]:
        pay = f"Chỉ {'tiền mặt' if first['key'] == 'cash' else LABEL[first['key']].lower()} đã đủ trả."
    else:
        pay = f"{'Tiền mặt' if first['key'] == 'cash' else LABEL[first['key']]} trả được {pc(ratio[first['key']])}. "
        if cov["enough"] in ("inventory", "other_short") and "receivables" in ratio and first["key"] != "receivables":
            pay += f"Khách trả nợ hết thì được {pc(ratio['receivables'])}. "
        pay += wait[cov["enough"]] if cov["enough"] else f"Dùng hết tài sản ngắn hạn cũng chỉ trả được {pc(ratio[last['key']])}."
    wc = sa - sl
    return out + [
        _cap("Phần trên cùng là chuyện của 12 tháng tới",
             f"Bên trái là {_ty(sa, 0)} có thể thành tiền trong năm. Bên phải là {_ty(sl, 0)} nợ phải trả trong năm."),
        _cap("Thử lấy tài sản ngắn hạn đi trả nợ ngắn hạn", f"{pay} Tính theo giá trị sổ sách."),
        _cap(f"Trả xong vẫn dư {_ty(wc, 0)}, gọi là vốn lưu động",
             "Phần dư này đang dùng nợ dài hạn và vốn chủ, là nguồn chưa phải trả trong 12 tháng tới.") if wc >= 0 else
        _cap(f"Còn thiếu {_ty(wc, 0)}, vốn lưu động đang âm",
             "Một phần tài sản dài hạn đang dùng nợ ngắn hạn. Công ty cần vay mới hoặc thu tiền nhanh để trả.")]


def _balance_period(ctx: _Ctx, p: str) -> dict[str, Any] | None:
    base = ctx.year_ago(p)
    now, ago = _sheet(ctx.b, p), _sheet(ctx.b, base)
    if now is None:
        return None
    total, eq = now["total"], now["equity"]
    if ago and (set(now["assets"]) != set(ago["assets"]) or set(now["sources"]) != set(ago["sources"])):
        ago = None      # một kỳ thiếu phần ngắn hạn, dài hạn: các khoản không so được với nhau

    def parts(side: str) -> list[dict[str, Any]]:
        return [{"key": k, "label": LABEL[k], "short": SHORT[k], "value": v, "pct": _pct(v, total), "change": v - ago[side][k] if ago else None,
                 "near": k in SHORT_KEYS or k == "short_liab"} for k, v in now[side].items() if v]

    wc = now["short"] - now["short_liab"] if now["short"] is not None and now["short_liab"] is not None else None
    wc_ago = ago["short"] - ago["short_liab"] if ago and wc is not None else None
    lev, lev_ago = (_ratio(x["liab"], x["equity"]) if x and x["equity"] > 0 else None for x in (now, ago))
    sign = lambda v: "+" if v > 0 else "-" if v < 0 else ""   # noqa: E731
    facts = [_vs(_ty(total, 0), "Tổng tài sản", total, ago["total"] if ago else None),
             _vs(f"{'-' if eq < 0 else ''}{_ty(eq, 0)}", "Vốn chủ sở hữu", eq, ago["equity"] if ago and ago["equity"] > 0 else None)]
    if lev is not None:
        facts.append(_fact(f"{_n(lev, 2)} lần", "Nợ phải trả trên vốn chủ" + (f", cùng kỳ là {_n(lev_ago, 2)} lần." if lev_ago is not None else ".")))
    if wc is not None:
        facts.append(_fact(f"{sign(wc)}{_ty(wc, 0)}", "Vốn lưu động: tài sản ngắn hạn trừ nợ ngắn hạn"
                           + (f", cùng kỳ là {sign(wc_ago)}{_ty(wc_ago, 0)}." if wc_ago is not None else ".")))
    cov = _coverage(now, ago)
    return {"title": balance_title(now, ago), "lead": _balance_lead(now, ago), "facts": facts, "total": total, "liabilities": now["liab"], "equity": eq,
            "short_assets": now["short"], "short_liabilities": now["short_liab"], "working_capital": wc,
            "assets": parts("assets"), "sources": parts("sources"), "coverage": cov, "funds": _uses(now, ago), "captions": _balance_captions(now, cov)}


# ------------------------------------------------------------------ lưu chuyển tiền tệ

FLOWS = (("operating", "Kinh doanh", CFO), ("investing", "Đầu tư", CFI), ("financing", "Tài chính", CFF))


def _cash_window(ctx: _Ctx, p: str, ttm: bool) -> dict[str, Any] | None:
    """Tiền đầu kỳ, ba dòng tiền, khoản khác (tỷ giá...) và tiền cuối kỳ của 12 tháng tới hết `p` hoặc riêng kỳ `p`."""
    b = ctx.b
    start = _shift(p, -3) if ttm else p
    begin, end = b.get(CF, start, BEGIN), b.get(CF, p, END)
    raw = [(k, lb, ctx.flow(CF, p, item) if ttm else b.get(CF, p, item)) for k, lb, item in FLOWS]
    if begin is None or end is None or any(v is None for _, _, v in raw):
        return None
    flows = [(k, lb, v) for k, lb, v in raw if v is not None]
    net = sum(v for _, _, v in flows)
    other = end - begin - net
    # Đi lần lượt mà tiền tụt dưới 0 (thực tế các dòng chạy đồng thời) thì kể dòng tiền vào trước
    level, dips = begin, False
    for _, _, v in flows:
        level += v
        dips = dips or level < 0
    if dips:
        flows.sort(key=lambda x: x[2] < 0)
    profit = ctx.flow(IS, p, *NET_PROFIT) if ttm else b.get(IS, p, *NET_PROFIT)
    when = "12 tháng" if ttm else period_label(p)
    named = [*[(k, "Hoạt động tài chính" if k == "financing" else lb, v) for k, lb, v in flows], ("other", "Tỷ giá, khác", other)]
    gain = end - begin
    named.append(("change", "Tiền tăng thêm" if gain >= 0 else "Rút từ tiền đang có", -gain))
    return {"begin": begin, "end": end, "net_profit": profit, "other": other,
            "flows": [{"key": k, "label": lb, "value": v} for k, lb, v in flows],
            "inflows": [{"key": k, "label": lb, "value": v} for k, lb, v in named if v > 0],
            "outflows": [{"key": k, "label": lb, "value": -v} for k, lb, v in named if v < 0],
            "captions": _cash_captions(begin, end, flows, other, profit, when)}


def _cash_captions(begin: int, end: int, flows: list[tuple[str, str, int]], other: int, profit: int | None, when: str) -> list[dict[str, str]]:
    v = {k: x for k, _, x in flows}
    left = v["operating"] + v["investing"]
    say = {}
    a = v["operating"]
    if a > 0 and profit is not None and profit > 0:
        why = f"Lợi nhuận cùng thời gian là {_ty(profit, 0)}. Cứ lãi 100 đồng thì {_n(a / profit * 100, 0)} đồng đã về thành tiền."
    elif a < 0 and profit is not None and profit > 0:
        why = f"Sổ sách ghi lãi {_ty(profit, 0)}, nhưng tiền thu từ khách ít hơn tiền trả cho người bán, nhân viên."
    else:
        why = "Đây là tiền thật thu và chi khi bán hàng, không phải lợi nhuận trên sổ sách."
    say["operating"] = _cap(f"Kinh doanh {'đem về' if a >= 0 else 'tiêu mất'} {_ty(a, 0)}", why)
    text = "Dòng này gồm mua máy móc, xây nhà xưởng, góp vốn, trừ tiền thu hồi."
    if a > 0 > v["investing"]:
        text += f" Tiền kinh doanh đủ trả, còn dư {_ty(left, 0)}." if left >= 0 else f" Tiền kinh doanh chưa đủ trả, thiếu {_ty(left, 0)}."
    say["investing"] = _cap(f"Hoạt động đầu tư thu về {_ty(v['investing'], 0)}" if v["investing"] >= 0 else f"Đầu tư lấy đi {_ty(v['investing'], 0)}", text)
    c = v["financing"]
    say["financing"] = _cap(f"Hoạt động tài chính {'đem về' if c >= 0 else 'lấy đi'} {_ty(c, 0)}",
                            "Tiền vay mới và góp vốn nhiều hơn tiền trả nợ và cổ tức." if c >= 0 else "Tiền trả nợ và cổ tức nhiều hơn tiền vay mới và góp vốn.")
    gain = end - begin
    if a > 0 and left >= 0 and c < 0:
        last = "Kinh doanh tự nuôi được đầu tư" + (" và phần trả cho bên góp vốn, cho vay." if gain >= 0 else
                                                     ", nhưng phần dư không đủ cho hoạt động tài chính nên tiền giảm.")
    else:
        last = "Muốn biết vì sao, so độ cao ba khối hai bên bể."
    if not _still(other):
        last += f" Chênh lệch tỷ giá và khoản khác làm tiền {_up(other)} thêm {_ty(other)}."
    return [_cap(f"Đầu kỳ công ty có sẵn {_ty(begin, 0)} tiền", f"Bể này là tiền và tương đương tiền lúc bắt đầu {when}. Vạch ngang đánh dấu mức ban đầu."),
            *[say[k] for k, _, _ in flows],
            _cap(f"Cuối kỳ còn {_ty(end, 0)}, " + ("gần như không đổi" if _still(gain) else f"{'nhiều' if gain >= 0 else 'ít'} hơn đầu kỳ {_ty(gain)}"), last)]


def cash_title(cfo: int, cfi: int, when: str) -> str:
    left = cfo + cfi
    if cfo <= 0:
        return f"Kinh doanh đang tiêu tiền, {_ty(cfo)} trong {when}"
    if cfi >= 0:
        return f"Kinh doanh và đầu tư cùng mang tiền về, {_ty(left)}"
    return f"Tiền tự kiếm đủ trả cho đầu tư, còn dư {_ty(left)}" if left >= 0 else f"Tiền tự kiếm chưa đủ cho đầu tư, thiếu {_ty(left)}"


def _cash_period(ctx: _Ctx, p: str) -> dict[str, Any] | None:
    b = ctx.b
    year = None if ctx.annual else _cash_window(ctx, p, True)
    single = _cash_window(ctx, p, False)
    # Tiêu đề và bốn số tính trên 12 tháng; chưa đủ bốn quý thì tính riêng kỳ
    ttm = ctx.annual or ctx.flow(CF, p, CFO) is not None and ctx.flow(CF, p, CFI) is not None
    get = ctx.flow if ttm else b.get
    cfo, cfi = get(CF, p, CFO), get(CF, p, CFI)
    if cfo is None or cfi is None:
        return None
    np_ = get(IS, p, *NET_PROFIT)
    base = ctx.year_ago(p)
    cfo_ago, cfi_ago, np_ago = get(CF, base, CFO), get(CF, base, CFI), get(IS, base, *NET_PROFIT)
    label = period_label(p)
    when = f"năm {label}" if ctx.annual else "12 tháng" if ttm else label
    span = f"Năm {label}" if ctx.annual else f"12 tháng tới {label}" if ttm else label
    before = "năm trước" if ctx.annual else "12 tháng trước" if ttm else "cùng kỳ"
    lead = f"{span}: kinh doanh {'thu' if cfo >= 0 else 'chi ròng'} {_ty(cfo)}, đầu tư {'thu' if cfi >= 0 else 'chi'} {_ty(cfi)}."
    if np_ is not None and np_ > 0:
        lead += f" Lãi 100 đồng trên sổ sách thì {_n(cfo / np_ * 100, 0)} đồng đã về thành tiền." if cfo > 0 else f" Sổ sách ghi lãi {_ty(np_)} nhưng tiền chưa về."
    elif np_ is not None and np_ < 0:
        lead += f" Cùng thời gian công ty lỗ {_ty(np_)}."
    sign = lambda v: "-" if v < 0 else ""   # noqa: E731
    g = _growth(cfo, cfo_ago)
    unit = "" if ctx.annual else " 12 tháng" if ttm else f" {label}"
    facts = [_fact(f"{sign(cfo)}{_ty(cfo)}", f"Tiền từ kinh doanh{unit},", g, f"so với {before}.") if g is not None else
             _fact(f"{sign(cfo)}{_ty(cfo)}", f"Tiền từ kinh doanh{unit}" + (f", {before} là {sign(cfo_ago)}{_ty(cfo_ago)}." if cfo_ago is not None else "."))]
    if np_ is not None and np_ > 0:
        facts.append(_fact(f"{_n(cfo / np_, 2)} lần", "Tiền kinh doanh trên lợi nhuận"
                           + (f", {before} là {_n(cfo_ago / np_ago, 2)} lần." if cfo_ago is not None and np_ago is not None and np_ago > 0 else ".")))
    left = cfo + cfi
    left_ago = cfo_ago + cfi_ago if cfo_ago is not None and cfi_ago is not None else None
    facts.append(_fact(f"{sign(left)}{_ty(left)}", f"Còn lại sau đầu tư{unit}" + (f", {before} là {sign(left_ago)}{_ty(left_ago)}." if left_ago is not None else ".")))
    end, end_ago = b.get(CF, p, END), b.get(CF, base, END)
    if end is not None:
        facts.append(_fact(_ty(end, 0), f"Tiền cuối {'năm' if ctx.annual else 'quý'}" + (f", cùng kỳ là {_ty(end_ago, 0)}." if end_ago is not None else ".")))
    return {"title": cash_title(cfo, cfi, when), "lead": lead, "facts": facts, "year": year, "single": single}


def _cash_series(ctx: _Ctx, shown: list[str]) -> dict[str, Any]:
    b, unit = ctx.b, "năm" if ctx.annual else "quý"
    rows = [{"period": p, "label": period_label(p), "net_profit": b.get(IS, p, *NET_PROFIT),
             **{k: b.get(CF, p, item) for k, _, item in FLOWS}} for p in shown]
    both = [r for r in rows if r["operating"] is not None and r["net_profit"] is not None]
    paid = [r for r in rows if r["operating"] is not None and r["investing"] is not None]
    short = sum(r["operating"] < r["net_profit"] for r in both)
    self_paid = sum(r["operating"] + r["investing"] >= 0 for r in paid)
    return {"rows": rows,
            "profit_title": f"{short} trong {len(both)} {unit}, tiền về ít hơn lợi nhuận" if both else "Tiền kinh doanh so với lợi nhuận",
            "flows_title": f"{self_paid} trong {len(paid)} {unit}, kinh doanh tự trả đủ cho đầu tư" if paid else "Ba dòng tiền"}


# ------------------------------------------------------------------ sức khỏe tài chính

def _signal_matrix(ctx: _Ctx, all_periods: list[str], shown: list[str]) -> list[dict[str, Any]]:
    """Mỗi dấu hiệu tính lại ở từng kỳ, chỉ với số liệu tới kỳ đó. `streak` đếm số kỳ liền nhau có dấu hiệu, kể cả kỳ cũ hơn."""
    out: dict[str, dict[str, Any]] = {}
    streak: dict[str, int] = {}
    for i, p in enumerate(all_periods):
        window = all_periods[max(0, i + 1 - SIGNAL_WINDOW):i + 1]
        cash = _cashflow(ctx, [p])
        if i and all_periods[i - 1] != _shift(p, -1):      # thiếu kỳ ở giữa: không còn liền nhau
            streak.clear()
        for s in _signals(ctx, window, _income(ctx, window), cash):
            streak[s["key"]] = streak.get(s["key"], 0) + 1 if s["status"] == "flag" else 0
            row = out.setdefault(s["key"], {k: s[k] for k in ("key", "label", "rule", "lesson", "lesson_label", "meaning", "check")} | {"cells": []})
            if p in shown:
                row["cells"].append({"period": p, "status": s["status"], "metrics": s["metrics"], "streak": streak[s["key"]]})
    return list(out.values())


# (khóa, nhóm, nhãn, đơn vị, cách tính, bài, có mốc 1 lần)
RATIOS = (
    ("roe", "Sinh lời", "ROE 12 tháng", "pct", "Lợi nhuận 12 tháng của cổ đông công ty mẹ chia vốn chủ bình quân.", "5-1", False),
    ("roa", "Sinh lời", "ROA 12 tháng", "pct", "Lợi nhuận 12 tháng chia tổng tài sản bình quân.", "5-1", False),
    ("net_margin", "Sinh lời", "Biên lợi nhuận ròng", "pct", "Lợi nhuận sau thuế chia doanh thu thuần của kỳ.", "2-3", False),
    ("current_ratio", "Trả nợ", "Thanh toán hiện hành", "times", "Tài sản ngắn hạn chia nợ ngắn hạn. Dưới 1 là không đủ phủ.", "3-4", True),
    ("quick_ratio", "Trả nợ", "Thanh toán nhanh", "times", "Như thanh toán hiện hành nhưng không tính hàng tồn kho.", "3-4", True),
    ("leverage", "Trả nợ", "Nợ phải trả / vốn chủ", "times", "Mỗi đồng vốn chủ gánh bao nhiêu đồng nợ. Vốn chủ âm thì không tính.", "3-3", False),
    ("receivable_days", "Vận hành và tiền", "Số ngày thu tiền", "days", "Phải thu cuối kỳ chia doanh thu 12 tháng, nhân 365.", "3-2", False),
    ("inventory_days", "Vận hành và tiền", "Số ngày tồn kho", "days", "Hàng tồn kho chia giá vốn 12 tháng, nhân 365.", "3-2", False),
    ("cash_to_profit", "Vận hành và tiền", "Tiền kinh doanh / lợi nhuận", "times", "Tiền từ kinh doanh chia lợi nhuận, cùng tính 12 tháng. Lỗ thì không tính.", "4-2", True),
)


def _ratio_values(ctx: _Ctx, p: str) -> dict[str, float | None]:
    b = ctx.b
    h = _health(ctx, [p])[0]
    rev, gp = ctx.flow(IS, p, *REVENUE), ctx.flow(IS, p, "IS_GROSS_PROFIT")
    cfo, np_ = ctx.flow(CF, p, CFO), ctx.flow(IS, p, *NET_PROFIT)
    eq = b.get(BS, p, *EQUITY)
    q_rev = b.get(IS, p, *REVENUE)
    return {"roe": h["roe"], "roa": h["roa"], "net_margin": _pct(b.get(IS, p, *NET_PROFIT), q_rev if q_rev and q_rev > 0 else None),
            "current_ratio": h["current_ratio"], "quick_ratio": h["quick_ratio"],
            "leverage": _ratio(b.get(BS, p, "BS_TOTAL_LIABILITIES"), eq) if eq is not None and eq > 0 else None,
            "receivable_days": _days(b.get(BS, p, "BS_SHORT_TERM_RECEIVABLES"), rev),
            "inventory_days": _days(b.get(BS, p, "BS_INVENTORIES"), rev - gp if rev is not None and gp is not None else None),
            "cash_to_profit": _ratio(cfo, np_) if np_ is not None and np_ > 0 else None}


def _ratio_rows(ctx: _Ctx, shown: list[str]) -> list[dict[str, Any]]:
    have = {p: _ratio_values(ctx, p) for p in shown}
    ago = {p: have.get(ctx.year_ago(p)) or _ratio_values(ctx, ctx.year_ago(p)) for p in shown}
    out = []
    for key, group, label, unit, note, lesson, ref in RATIOS:
        values = [have[p][key] for p in shown]
        known = [v for v in values if v is not None]
        lo, hi = (min(known), max(known)) if known else (0.0, 0.0)
        changes = []
        for p, v in zip(shown, values):
            before = ago[p][key]
            # ROE, ROA của năm trước cần cả đầu và cuối 12 tháng, không thì hai số bình quân khác cách
            if key in ("roe", "roa") and ctx.b.get(BS, ctx.year_ago(ctx.year_ago(p)), "BS_TOTAL_ASSETS") is None:
                before = None
            changes.append(None if v is None or before is None else round(v - before, 2))
        out.append({"key": key, "group": group, "label": f"{label.removesuffix(' 12 tháng')}" if ctx.annual else label, "unit": unit, "note": note,
                    "lesson": lesson, "reference": CURRENT_COVERED_MIN if ref else None, "values": values, "changes": changes,
                    "positions": [None if v is None else 50.0 if hi == lo else round((v - lo) / (hi - lo) * 100, 1) for v in values]})
    return out


def _by_year(x: Any) -> Any:
    """Chế độ năm: "cùng kỳ" trong câu chữ thành "năm trước"."""
    if isinstance(x, str):
        return x.replace("cùng kỳ năm trước", "năm trước").replace("cùng kỳ", "năm trước").replace("Cùng kỳ", "Năm trước")
    if isinstance(x, dict):
        return {k: _by_year(v) for k, v in x.items()}
    return [_by_year(v) for v in x] if isinstance(x, list) else x


def _flat_zero(v: float) -> float:
    """-0,0 -> 0,0."""
    return v if v else 0.0


def build_detail(report: Report | None, view: dict[str, Any]) -> dict[str, Any] | None:
    """Khối `detail` cho bốn tab báo cáo; None khi chưa có báo cáo, mẫu chưa hỗ trợ hoặc không có kỳ nào."""
    if report is None or not view.get("supported") or not view.get("periods"):
        return None
    annual = view["mode"] == "year"
    ctx = _Ctx(_Book(report.items), annual)
    shown = [x["period"] for x in view["periods"]]
    out = {"periods": [{"period": p, "label": period_label(p), "base_label": period_label(ctx.year_ago(p)), "income": _income_period(ctx, p),
                         "balance": _balance_period(ctx, p), "cash": _cash_period(ctx, p)} for p in shown],
            "margins": _margins(ctx, shown), "cash_series": _cash_series(ctx, shown),
            "ratios": _ratio_rows(ctx, shown)}
    if annual:
        out = _by_year(out)
    # Dấu hiệu dùng nguyên câu của `financial_view`, không đổi chữ
    return {**out, "signals": _signal_matrix(ctx, ctx.b.periods(IS, annual), shown)}
