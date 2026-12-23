"""Phần mở đầu và các biểu đồ kể chuyện của tab Tổng quan, trang Vĩ mô 2.0 (#83, docs/macro.md#vĩ-mô-20).

Câu kết luận, đoạn dẫn và số của biểu đồ đều tính tất định tại một ngày, từ thẻ chỉ số và `MacroStore.history`, nên
chỉ dùng số đã công bố tới ngày đó. Quy tắc chọn câu nằm trong docstring từng hàm. Số chậm cập nhật thì không kết luận,
chỉ ghi số dừng ở đâu. Chỉ mô tả diễn biến: không dự báo, không chấm điểm, không khuyến nghị mua bán (CLAUDE.md,
bất biến 6).
"""
from __future__ import annotations

from datetime import date, timedelta
from statistics import fmean, median
from typing import Any

from wyckoff.fmt import vn_num
from wyckoff.macro import MacroStore, period_end
from wyckoff.macro_insights import _outdated
from wyckoff.macro_view import INDICATORS, _shift, periodic
from wyckoff.macro_world import FED_MOVE, OIL_MOVE, USD_MOVE, YIELD_MOVE, fed_moves

ROMAN = ("I", "II", "III", "IV")
WORDS = ("không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín", "mười", "mười một", "mười hai")
PATH_QUARTERS = 12      # số quý trên đường đi GDP, CPI
MEDIAN_QUARTERS = 20    # trung vị 5 năm
MIN_QUARTERS = 4        # ít hơn thì chưa vẽ đường đi, chưa nói "nhanh nhất từ"
TRADE_MONTHS = 24
CPI_FLAT = 0.1          # điểm %: CPI đổi dưới mức này là đi ngang
HIGH, LOW = 80.0, 20.0  # phân vị 5 năm: vùng cao, vùng thấp
GAP_MOVE = 0.25         # điểm %: chênh lệch với Fed đổi từ một bước lãi suất mới nói là thu hẹp, nới rộng
CURVE = (("us_3m", "3 tháng"), ("us_2y", "2 năm"), ("us_10y", "10 năm"))
CURVE_FLAT = 0.05       # điểm %: lợi suất đổi dưới 5 bps là ít đổi

# Cụm từ của chỉ số trong câu kết luận trang Thế giới, theo thứ tự ưu tiên
SUBJECT = (("us_10y", "lợi suất Mỹ", "Lợi suất Mỹ 10 năm"), ("usd_broad", "đồng USD", "Chỉ số USD"),
           ("us_fed_rate", "lãi suất Fed", "Lãi suất Fed hiệu dụng"), ("us_cpi_yoy", "lạm phát Mỹ", "CPI Mỹ"),
           ("brent", "giá dầu", "Dầu Brent"), ("vix", "VIX", "VIX"))


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:]


def _quarter(period: str) -> str:
    return f"quý {ROMAN[(int(period[5:7]) - 1) // 3]}/{period[:4]}"


def _month(period: str, ref: str) -> str:
    """Tháng trong câu, kèm năm khi khác năm của `ref`.

    >>> _month("2026-09-30", "2026-11-30"), _month("2025-12-31", "2026-11-30")
    ('tháng 9', 'tháng 12/2025')
    """
    m = int(period[5:7])
    return f"tháng {m}" if period[:4] == ref[:4] else f"tháng {m}/{period[:4]}"


def _date(p: str) -> str:
    return f"{p[8:10]}/{p[5:7]}/{p[:4]}"


def _word(n: int) -> str:
    return WORDS[n] if n < len(WORDS) else str(n)


def _bps(x: float) -> str:
    return f"{vn_num(abs(round(x * 100)), 0)} bps"


def _live(c: dict | None) -> bool:
    """Có số và số không chậm cập nhật: đủ để kết luận về hiện tại."""
    return bool(c and c.get("latest") and not _outdated(c))


def _tail(rows: list[dict], step: int) -> list[dict]:
    """Đoạn cuối liền kỳ (cách nhau đúng `step` tháng): không nối qua kỳ thiếu số."""
    out: list[dict] = []
    for r in reversed(rows):
        if out and _shift(out[-1]["period"][:7], -step) != r["period"][:7]:
            break
        out.append(r)
    return out[::-1]


# --- Việt Nam --------------------------------------------------------------------------------------------------------

def _growth_clause(rows: list[dict]) -> str | None:
    """Mệnh đề tăng trưởng từ GDP so cùng kỳ. So với quý trước; nhanh (chậm) nhất từ `MIN_QUARTERS` quý trở lên thì
    ghi quý gần nhất có số bằng hoặc cao (thấp) hơn, chỉ xét đoạn liền kỳ."""
    run = _tail(rows, 3)
    if not run:
        return None
    last = run[-1]
    if last["value"] < 0:
        return f"kinh tế suy giảm trong {_quarter(last['period'])}"
    if len(run) < 2:
        return f"kinh tế tăng {vn_num(last['value'], 2)}% trong {_quarter(last['period'])}"
    diff = round(last["value"] - run[-2]["value"], 4)
    if diff == 0:
        return "kinh tế giữ nhịp tăng của quý trước"
    up = diff > 0
    n, ref = 0, None
    for r in reversed(run[:-1]):
        if (r["value"] >= last["value"]) if up else (r["value"] <= last["value"]):
            ref = r
            break
        n += 1
    word = "nhanh" if up else "chậm"
    if n >= MIN_QUARTERS:
        return f"kinh tế tăng {word} nhất " + (f"từ {_quarter(ref['period'])}" if ref else f"trong {n + 1} quý")
    return f"kinh tế tăng {word} hơn quý trước"


def _cpi_clause(c: dict) -> str | None:
    if c.get("change") is None:
        return None
    m = f"lạm phát tháng {int(c['latest']['period'][5:7])}"
    if abs(c["change"]) < CPI_FLAT:
        return f"{m} đi ngang"
    return f"{m} {'tăng tốc' if c['change'] > 0 else 'hạ nhiệt'}"


def gdp_cpi_path(gdp: list[dict], cpi: list[dict]) -> dict[str, Any] | None:
    """Mỗi quý một điểm: GDP so cùng kỳ và CPI bình quân ba tháng của quý. Quý thiếu một tháng CPI thì bỏ; chỉ vẽ đoạn
    cuối liền kỳ, tối đa `PATH_QUARTERS` quý. Trung vị tính trên tối đa `MEDIAN_QUARTERS` quý gần nhất có đủ số."""
    by = {r["period"][:7]: r["value"] for r in cpi}
    pts = []
    for r in gdp:
        ym = r["period"][:7]
        months = [by.get(_shift(ym, -k)) for k in range(3)]
        if None not in months:
            pts.append({"period": r["period"], "gdp": round(r["value"], 2), "cpi": round(fmean(months), 2)})
    run = _tail(pts, 3)[-PATH_QUARTERS:]
    if len(run) < MIN_QUARTERS:
        return None
    base = pts[-MEDIAN_QUARTERS:]
    return {"points": run, "median": {"gdp": round(median(p["gdp"] for p in base), 2),
                                      "cpi": round(median(p["cpi"] for p in base), 2), "n": len(base)}}


def trade(exports: list[dict], imports: list[dict]) -> dict[str, Any] | None:
    """Xuất khẩu, nhập khẩu, cán cân (tỷ USD) tối đa `TRADE_MONTHS` tháng liền kỳ và câu tiêu đề theo chuỗi tháng cùng
    dấu của cán cân: vừa đổi chiều (tới 6 tháng) thì nói từ tháng nào, sau bao nhiêu tháng ngược chiều."""
    imp = {r["period"]: r["value"] for r in imports}
    full = _tail([{"period": r["period"], "exports": round(r["value"] / 1000, 3),
                   "imports": round(imp[r["period"]] / 1000, 3),
                   "balance": round((r["value"] - imp[r["period"]]) / 1000, 3)}
                  for r in exports if r["period"] in imp], 1)
    if len(full) < 6:
        return None
    signs = [r["balance"] >= 0 for r in full]
    side = signs[-1]
    n = next((i for i, s in enumerate(reversed(signs)) if s != side), len(signs))
    rest = signs[:-n]
    m = next((i for i, s in enumerate(reversed(rest)) if s == side), len(rest))
    name, other = ("xuất siêu", "nhập siêu") if side else ("nhập siêu", "xuất siêu")
    last = full[-1]
    if not rest:
        title = f"{_cap(name)} ít nhất {_word(n)} tháng liên tiếp"
    elif n <= 6:
        whole = m == len(rest)      # chưa từng thấy cùng chiều trước đó: không nói "trở lại"
        title = (f"{'Chuyển sang ' + name if whole else _cap(name) + ' trở lại'} từ "
                 f"{_month(full[-n]['period'], last['period'])}, sau {'ít nhất ' if whole else ''}{_word(m)} tháng {other}")
    else:
        title = f"{_cap(name)} {_word(n)} tháng liên tiếp"
    rows = full[-TRADE_MONTHS:]
    peak = [w for k, w in (("exports", "xuất khẩu"), ("imports", "nhập khẩu")) if last[k] >= max(r[k] for r in rows)]
    text = []
    if peak:
        text.append(f"{_cap(' và '.join(peak))} {'cùng ' if len(peak) > 1 else ''}lên cao nhất {len(rows)} tháng.")
    prev = full[-2]
    word = {True: "thặng dư", False: "thâm hụt"}
    now = f"{_cap(word[side])} {_month(last['period'], last['period'])} là {vn_num(abs(last['balance']), 2)} tỷ USD"
    before, pm = vn_num(abs(prev["balance"]), 2), _month(prev["period"], last["period"])
    if signs[-2] != side:
        text.append(f"{now}, {pm} {word[not side]} {before} tỷ USD.")
    elif vn_num(abs(last["balance"]), 2) == before:
        text.append(f"{now}, bằng {pm}.")
    else:
        rel = "cao" if abs(last["balance"]) > abs(prev["balance"]) else "thấp"
        text.append(f"{now}, {rel} hơn {before} tỷ USD của {pm}.")
    return {"title": title, "text": " ".join(text), "rows": rows}


def vietnam(store: MacroStore, cards: dict[str, dict], day: str) -> dict[str, Any]:
    """Câu kết luận trang Việt Nam: tăng trưởng (GDP, thiếu thì PMI) rồi lạm phát, chỉ từ số còn mới. Đoạn dẫn nêu đúng
    các số đó; `caveat` ghi chỉ số chính đang chậm nên không kết luận."""
    gdp, cpi, refi, pmi = (cards.get(k) for k in ("vn_gdp_yoy", "vn_cpi_yoy", "vn_refi_rate", "vn_pmi"))
    gdp_rows, cpi_rows = store.history("vn_gdp_yoy", day), store.history("vn_cpi_yoy", day)
    clauses, lead = [], []
    if _live(gdp):
        clauses.append(_growth_clause(gdp_rows))
        v = gdp["latest"]["value"]
        lead.append(f"GDP {_quarter(gdp['latest']['period'])} {'tăng' if v >= 0 else 'giảm'} {vn_num(abs(v), 2)}% so cùng kỳ.")
    elif _live(pmi):
        v = pmi["latest"]["value"]
        state = "mở rộng" if v > 50 else "thu hẹp" if v < 50 else "đứng yên"
        clauses.append(f"sản xuất {state} trong tháng {int(pmi['latest']['period'][5:7])}")
        lead.append(f"PMI sản xuất {vn_num(v, 1)} điểm, trên 50 là mở rộng.")
    if _live(cpi):
        clauses.append(_cpi_clause(cpi))
        v, p = cpi["latest"]["value"], cpi["latest"]["period"]
        s = f"CPI {_month(p, p)} {'tăng' if v >= 0 else 'giảm'} {vn_num(abs(v), 2)}% so cùng kỳ"
        if cpi.get("prev"):
            s += f", {_month(cpi['prev']['period'], p)} là {vn_num(cpi['prev']['value'], 2)}%"
        lead.append(s + ".")
    if refi and refi.get("latest"):
        p = refi["latest"]["period"]
        lead.append(f"Lãi suất tái cấp vốn {vn_num(refi['latest']['value'], 2)}%, áp dụng từ {_date(p)}.")
    names = {"vn_gdp_yoy": "tăng trưởng", "vn_cpi_yoy": "lạm phát", "vn_central_rate": "tỷ giá"}
    old = [f"{t} (số dừng ở {_stop(cards[k])})" for k, t in names.items()
           if cards.get(k) and cards[k].get("latest") and _outdated(cards[k])]
    parts = [c for c in clauses if c]
    balance = trade(store.history("vn_exports", day), store.history("vn_imports", day))
    return {"headline": _cap(", ".join(parts)) if parts else "Chưa đủ số mới để kết luận về kinh tế Việt Nam",
            "lead": " ".join(lead), "caveat": f"Chưa kết luận về {', '.join(old)}." if old else None,
            "path": gdp_cpi_path(gdp_rows, cpi_rows), "trade": balance, "position": position24(cards)}


def _stop(c: dict) -> str:
    p = c["latest"]["period"]
    return _date(p) if c["freq"] == "D" else _quarter(p) if c["freq"] == "Q" else f"tháng {int(p[5:7])}/{p[:4]}"


def position24(cards: dict[str, dict]) -> dict[str, dict | None]:
    """Vị trí của kỳ mới nhất giữa số thấp nhất (0) và cao nhất (100) của các kỳ trên đường diễn biến (tối đa 24 kỳ).
    None khi chuỗi đứng yên hoặc dưới 6 kỳ.

    >>> position24({"a": {"spark": [1, 3, 5, 2, 4, 4]}, "b": {"spark": [2, 2]}})
    {'a': {'pct': 75, 'n': 6}, 'b': None}
    """
    out: dict[str, dict | None] = {}
    for k, c in cards.items():
        v = c.get("spark") or []
        lo, hi = (min(v), max(v)) if v else (0, 0)
        out[k] = {"pct": round((v[-1] - lo) / (hi - lo) * 100), "n": len(v)} if len(v) >= 6 and hi > lo else None
    return out


# --- Thế giới --------------------------------------------------------------------------------------------------------

def _level(c: dict) -> str:
    v, unit = c["latest"]["value"], c["unit"]
    if unit == "%":
        return f"{vn_num(v, 2)}%"
    return f"{vn_num(v, 2)} {unit}" if unit.startswith("USD/") else f"{vn_num(v, 2)} điểm"


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} và {items[-1]}"


def _world_headline(cards: dict[str, dict]) -> tuple[str | None, list[str]]:
    """Tiêu đề theo phân vị 5 năm: tối đa hai chỉ số ở vùng cao (từ `HIGH`), không có thì vùng thấp (tới `LOW`), mỗi
    phía một chỉ số thì nói cả hai. Thứ tự chỉ số cố định (`SUBJECT`). Trả câu và các mã làm căn cứ."""
    hi, lo = [], []
    for key, phrase, _ in SUBJECT:
        c = cards.get(key)
        p = (c.get("world") or {}).get("pct5y") if _live(c) else None
        if p and p["pct"] >= HIGH:
            hi.append((key, phrase))
        elif p and p["pct"] <= LOW:
            lo.append((key, phrase))
    if len(hi) >= 2 or (hi and not lo):
        use, zone = hi[:2], "cao"
    elif len(lo) >= 2 or (lo and not hi):
        use, zone = lo[:2], "thấp"
    elif hi:
        return f"{_cap(hi[0][1])} ở vùng cao, {lo[0][1]} ở vùng thấp của 5 năm", [hi[0][0], lo[0][0]]
    else:
        return None, []
    both = "cùng " if len(use) > 1 else ""
    return f"{_cap(' và '.join(t for _, t in use))} {both}ở vùng {zone} của 5 năm", [k for k, _ in use]


def _moves(cards: dict[str, dict]) -> str | None:
    """Biến động một tháng vượt ngưỡng của Bức tranh vĩ mô (wyckoff/macro_world.py), từ lớn tới nhỏ so với ngưỡng."""
    out = []
    for key, name, limit in (("usd_broad", "chỉ số USD", USD_MOVE), ("us_10y", "lợi suất Mỹ 10 năm", YIELD_MOVE),
                             ("brent", "dầu Brent", OIL_MOVE)):
        c = cards.get(key)
        h = ((c.get("world") or {}).get("horizons") or {}).get("1m") if _live(c) else None
        x = h["change"] if h else None
        if x is not None and abs(x) >= limit:
            size = _bps(x) if key == "us_10y" else f"{vn_num(abs(x), 2)}%"
            out.append((abs(x) / limit, f"{name} {'tăng' if x > 0 else 'giảm'} {size}"))
    if not out:
        return None
    return f"Trong một tháng, {_join([t for _, t in sorted(out, reverse=True)])}."


def rate_gap(refi: list[dict], fed: list[dict], day: str) -> dict[str, Any] | None:
    """Lãi suất tái cấp vốn (mức đang áp dụng cuối tháng) cạnh lãi suất Fed hiệu dụng (số cuối tháng), từ tháng đầu cả
    hai cùng có số tới tháng mới nhất của Fed. Tiêu đề theo chênh lệch hiện tại và một năm trước."""
    if not refi or not fed:
        return None
    vn = {r["period"][:7]: r["value"] for r in periodic(refi, INDICATORS["vn_refi_rate"], day)}
    us = {r["period"][:7]: r["value"] for r in fed}      # dòng sau đè dòng trước: số cuối tháng
    rows = [{"period": period_end(int(m[:4]), int(m[5:])), "vn": vn[m], "us": round(us[m], 2),
             "gap": round(vn[m] - us[m], 2)} for m in sorted(vn.keys() & us.keys())]
    if len(rows) < 13:
        return None
    last = rows[-1]
    ago = next((r for r in rows if r["period"][:7] == _shift(last["period"][:7], -12)), None)
    g = last["gap"]
    size = f"{vn_num(abs(g), 2)} điểm %"
    if g == 0:
        title = "Lãi suất điều hành Việt Nam đang ngang Mỹ"
    else:
        only = "chỉ còn " if ago and ago["gap"] * g > 0 and abs(ago["gap"]) - abs(g) >= GAP_MOVE else ""
        title = f"Lãi suất Việt Nam {only}{'cao' if g > 0 else 'thấp'} hơn Mỹ {size}"
    text = []
    if ago:
        a = ago["gap"]
        text.append("Một năm trước hai mức bằng nhau." if a == 0 else
                    f"Một năm trước Việt Nam {'cao' if a > 0 else 'thấp'} hơn {vn_num(abs(a), 2)} điểm %.")
    text.append("Tái cấp vốn của NHNN so với lãi suất Fed hiệu dụng, cuối tháng. Hai công cụ khác nhau, chỉ so mặt bằng.")
    return {"title": title, "text": " ".join(text), "rows": rows, "as_of": fed[-1]["period"]}


def yield_curve(series: dict[str, list[dict]]) -> dict[str, Any] | None:
    """Lợi suất Mỹ ba kỳ hạn ở phiên mới nhất cả ba cùng có số và phiên gần nhất một năm trước (cách tối đa 7 ngày)."""
    by = {k: {r["period"]: r["value"] for r in series.get(k, [])} for k, _ in CURVE}
    days = sorted(set.intersection(*(set(v) for v in by.values())))
    if not days:
        return None
    now = days[-1]
    d = date.fromisoformat(now)
    target = d.replace(year=d.year - 1, day=min(d.day, 28) if d.month == 2 else d.day)
    ago = next((x for x in reversed(days) if x <= target.isoformat()), None)
    if not ago or target - date.fromisoformat(ago) > timedelta(days=7):
        return None
    pts = [{"key": k, "label": t, "now": by[k][now], "ago": by[k][ago], "change": round(by[k][now] - by[k][ago], 4)}
           for k, t in CURVE]
    moves = [p["change"] for p in pts]
    if all(x >= CURVE_FLAT for x in moves):
        title = "Lợi suất Mỹ tăng ở cả ba kỳ hạn sau một năm"
    elif all(x <= -CURVE_FLAT for x in moves):
        title = "Lợi suất Mỹ giảm ở cả ba kỳ hạn sau một năm"
    elif all(abs(x) < CURVE_FLAT for x in moves):
        title = "Lợi suất Mỹ ít đổi sau một năm"
    else:
        title = "Lợi suất Mỹ thay đổi không đều giữa các kỳ hạn sau một năm"
    top = max(pts, key=lambda p: abs(p["change"]))
    text = []
    if abs(top["change"]) >= CURVE_FLAT:
        text.append(f"Kỳ hạn {top['label']} {'tăng' if top['change'] > 0 else 'giảm'} nhiều nhất, {_bps(top['change'])}.")
    s0, s1 = (round((pts[2][k] - pts[1][k]) * 100) for k in ("ago", "now"))
    move = "không đổi ở" if s0 == s1 else "nới rộng lên" if s1 > s0 else "thu hẹp còn"
    text.append(f"Chênh lệch 10 năm trừ 2 năm {move} {vn_num(s1, 0)} bps" + ("." if s0 == s1 else f", từ {vn_num(s0, 0)} bps."))
    if s1 < 0:
        text.append("Lợi suất ngắn hạn đang cao hơn dài hạn (đường cong đảo ngược).")
    return {"title": title, "text": " ".join(text), "now": now, "ago": ago, "points": pts}


def world(store: MacroStore, cards: dict[str, dict], day: str) -> dict[str, Any]:
    """Câu kết luận trang Thế giới (`_world_headline`), đoạn dẫn nêu mức và phân vị của đúng các chỉ số trong tiêu đề,
    lần Fed đổi lãi suất gần nhất, biến động một tháng vượt ngưỡng; cùng hai biểu đồ so lãi suất và đường cong lợi suất."""
    head, keys = _world_headline(cards)
    label = {k: n for k, _, n in SUBJECT}
    fed_rows = store.history("us_fed_rate", day)
    lead = []
    for k in keys:
        c, p = cards[k], cards[k]["world"]["pct5y"]
        unit = "phiên" if c["freq"] == "D" else "kỳ"
        lead.append(f"{label[k]} ở {_level(c)}, cao hơn {vn_num(p['pct'], 0)}% số {unit} trong 5 năm.")
    fed = cards.get("us_fed_rate")
    if _live(fed):
        moves = fed_moves(fed_rows, day)
        if moves:
            m = moves[-1]
            lead.append(f"Lãi suất Fed hiệu dụng {'lên' if m['change'] > 0 else 'xuống'} {_level(fed)} sau lần "
                        f"{'tăng' if m['change'] > 0 else 'giảm'} {_bps(m['change'])} ngày {_date(m['date'])}.")
        elif "us_fed_rate" not in keys:
            h = (fed["world"]["horizons"] or {}).get("3m")
            same = h and abs(h["change"]) < FED_MOVE
            lead.append(f"Lãi suất Fed hiệu dụng {'giữ quanh' if same else 'ở'} {_level(fed)}.")
    old = [f"{t} (số dừng ở {_stop(cards[k])})" for k, t, _ in SUBJECT[:4]
           if cards.get(k) and cards[k].get("latest") and _outdated(cards[k])]
    live = any(_live(cards.get(k)) for k, *_ in SUBJECT)
    return {"headline": head or ("Các chỉ số lớn đang ở vùng giữa của 5 năm" if live and _has_pct(cards) else
                                 "Chưa đủ số để so với 5 năm qua"),
            "lead": " ".join(lead), "moves": _moves(cards), "caveat": f"Chưa kết luận về {', '.join(old)}." if old else None,
            "gap": rate_gap(store.history("vn_refi_rate", day), fed_rows, day),
            "curve": yield_curve({k: store.history(k, day) for k, _ in CURVE})}


def _has_pct(cards: dict[str, dict]) -> bool:
    return any((cards.get(k) or {}).get("world", {}).get("pct5y") for k, *_ in SUBJECT)
