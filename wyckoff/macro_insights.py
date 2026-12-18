"""Bức tranh vĩ mô, Điểm nhấn và Kênh tác động của tab Tổng quan, Vĩ mô Việt Nam (#83, docs/macro.md#tổng-quan).

Tính tất định từ thẻ chỉ số (`macro_view.card`) tại một ngày, nên chỉ dùng số đã công bố tới ngày đó. Mỗi câu nêu số
và mốc so sánh lấy thẳng từ thẻ; quy tắc chọn trạng thái, điểm nhấn ghi trong docstring từng hàm và trong `basis`
gửi kèm để giao diện hiện "Cách tính". Chỉ mô tả diễn biến và cơ chế tác động thường gặp, không dự báo, không khuyến
nghị mua bán (CLAUDE.md, bất biến 6).
"""
from __future__ import annotations

from datetime import date
from statistics import pstdev
from typing import Any

from wyckoff.agent.macro_summary import _change, _date, _period, _value, runs
from wyckoff.fmt import vn_num

PMI_LINE = 50.0             # S&P Global: trên 50 là điều kiện kinh doanh cải thiện so với tháng trước
UNUSUAL_SIGMA = 2.0         # điểm nhấn "biến động lớn": thay đổi kỳ này vượt 2 lần độ lệch chuẩn các thay đổi 24 kỳ
STEP_RECENT_DAYS = 90       # lãi suất điều hành đổi trong 90 ngày thì là điểm nhấn
MAX_HIGHLIGHTS = 4
# chủ ngữ của chuỗi tốc độ tăng so cùng kỳ trong câu điểm nhấn (V5.1)
YOY_SUBJECT = {"vn_cpi_yoy": "Tốc độ tăng CPI", "vn_gdp_yoy": "Tốc độ tăng GDP"}   # V5: 3–4 điểm nhấn quan trọng nhất sau khi gộp theo chủ đề
MIN_HIGHLIGHTS = 3   # ít điểm nhấn hơn số này thì thêm thay đổi gần nhất của chỉ số còn mới (không để khối trống)

# Ý của Tóm tắt kỳ này (do LLM viết, đã kiểm số) ứng với từng trụ cột: phần diễn giải mở rộng của trụ cột
SUMMARY_TOPIC = {"growth": "growth", "inflation": "inflation", "monetary": "rates", "fx": "money"}


def _months(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def _word(c: dict) -> str:
    return "quý" if c["freq"] == "Q" else "tháng"


def _dir(x: float | None) -> str:
    return "flat" if not x else "up" if x > 0 else "down"


def _run_above(values: list[float], line: float) -> int:
    """Số kỳ liên tiếp tính từ kỳ cuối cùng phía của `line` với kỳ cuối (trên hoặc dưới)."""
    if not values:
        return 0
    above = values[-1] > line
    n = 0
    for v in reversed(values):
        if (v > line) != above:
            break
        n += 1
    return n


def _pmi(v: float) -> str:
    """PMI một chữ số thập phân như S&P Global công bố: 52,1 điểm."""
    return f"{vn_num(v, 1)} điểm"


def _stale_note(c: dict | None) -> str | None:
    """Ghi chú khi số của chỉ số đã cũ (chậm cập nhật): câu nhận định không được dựa vào nó như số hiện tại."""
    if not c or not c.get("latest"):
        return None
    f = (c.get("freshness") or {}).get("state")
    if f in ("late", "stale"):
        return f"{c['name']} mới có số {_period(c['latest']['period'], c['freq'])}, chưa cập nhật"
    return None


def _growth(cards: dict[str, dict]) -> dict[str, Any] | None:
    gdp, pmi = cards.get("vn_gdp_yoy"), cards.get("vn_pmi")
    lead = gdp if gdp and gdp["latest"] else pmi if pmi and pmi["latest"] else None
    if not lead:
        return None
    # câu ngắn không nhắc lại số chính của thẻ (thẻ đã hiện), chỉ thêm điều số đó chưa nói: nhịp so với kỳ trước, chỉ
    # số đi kèm
    short, detail = [], []
    state = None
    if gdp and gdp["latest"]:
        v = gdp["latest"]["value"]
        d = _dir(gdp["change"])
        if gdp["change"] is not None and d != "flat":
            short.append(f"{'Nhanh' if d == 'up' else 'Chậm'} hơn quý trước {_value(abs(gdp['change']), 'điểm %')}")
        else:
            short.append("Ngang quý trước" if gdp["change"] is not None else "Chưa có quý trước để so")
        detail.append(f"GDP {_period(gdp['latest']['period'], 'Q')} {'tăng' if v >= 0 else 'giảm'} {_value(abs(v), '%')} so cùng kỳ")
        state = {"label": {"up": "Tăng tốc", "down": "Chậm lại", "flat": "Đi ngang"}[d], "dir": d,
                 "basis": "Theo GDP so cùng kỳ: cao hơn quý trước là tăng tốc, thấp hơn là chậm lại"}
    if pmi and pmi["latest"]:
        v = pmi["latest"]["value"]
        n = _run_above(pmi["spark"], PMI_LINE)
        side = "trên" if v > PMI_LINE else "dưới" if v < PMI_LINE else "bằng"
        run = "" if side == "bằng" else f" {n} tháng liên tiếp" if n > 1 else " tháng đầu tiên"
        if n >= len(pmi["spark"]) > 1:
            run = f" ít nhất {n} tháng liên tiếp"
        short.append(f"PMI {_pmi(v)}, {side} ngưỡng 50{run}" if lead is not pmi else f"{side.capitalize()} ngưỡng 50{run}")
        detail.append(f"PMI sản xuất {_period(pmi['latest']['period'], 'M')}; trên 50 điểm là sản xuất mở rộng so với tháng trước")
        if state is None:
            d = "up" if v > PMI_LINE else "down" if v < PMI_LINE else "flat"
            state = {"label": {"up": "Mở rộng", "down": "Thu hẹp", "flat": "Đứng yên"}[d], "dir": d,
                     "basis": "Theo PMI: trên 50 điểm là mở rộng, dưới 50 là thu hẹp (S&P Global)"}
    return {"key": "growth", "label": "Tăng trưởng kinh tế", "lead": lead["key"],
            "indicators": [k for k in ("vn_gdp_yoy", "vn_pmi") if cards.get(k, {}).get("latest")],
            "state": state, "sentence": "; ".join(short) + ".", "detail": "; ".join(detail) + "." if detail else None}


def _inflation(cards: dict[str, dict]) -> dict[str, Any] | None:
    cpi = cards.get("vn_cpi_yoy")
    if not cpi or not cpi["latest"]:
        return None
    v = cpi["latest"]["value"]
    # không nhắc lại số chính của thẻ: chỉ nhịp so với tháng trước và vị trí trong 12 tháng
    text = (f"{'Cao' if cpi['change'] > 0 else 'Thấp'} hơn tháng trước {_value(abs(cpi['change']), 'điểm %')}"
            if cpi["change"] else "Ngang tháng trước")
    detail = f"CPI {_period(cpi['latest']['period'], 'M')} {'tăng' if v >= 0 else 'giảm'} {_value(abs(v), '%')} so cùng kỳ."
    r = cpi.get("range12")
    if r:
        if v >= r["max"]:
            text += "; cao nhất 12 tháng"
        elif v <= r["min"]:
            text += "; thấp nhất 12 tháng"
        else:
            text += f"; trong biên 12 tháng {_value(r['min'], '%')} – {_value(r['max'], '%')}"
        detail += f" 12 tháng qua CPI so cùng kỳ dao động {_value(r['min'], '%')} đến {_value(r['max'], '%')}"
        if v >= r["max"]:
            detail += ", kỳ này cao nhất"
        elif v <= r["min"]:
            detail += ", kỳ này thấp nhất"
        detail += ". Thay đổi tính trên số gốc 4 chữ số thập phân nên có thể lệch 0,01 so với hiệu hai số đã làm tròn."
    s = cpi.get("streak")
    d = s["dir"] if s else "flat"
    n = s["n"] if s else 0
    label = {"up": f"Tăng {n} tháng", "down": f"Giảm {n} tháng", "flat": "Đi ngang"}[d] if n > 1 else \
        {"up": "Nhích tăng", "down": "Hạ nhiệt", "flat": "Đi ngang"}[d]
    return {"key": "inflation", "label": "Lạm phát", "lead": "vn_cpi_yoy", "indicators": ["vn_cpi_yoy"],
            "state": {"label": label, "dir": d, "basis": "Theo chiều CPI so cùng kỳ các tháng liên tiếp gần nhất"},
            "sentence": text + ".", "detail": detail}


def _monetary(cards: dict[str, dict], day: str) -> dict[str, Any] | None:
    """Trạng thái chỉ nói về lãi suất điều hành (phạm vi số có), không kết luận cả chính sách tiền tệ ổn định: chi phí
    vốn thực tế còn phụ thuộc liên ngân hàng, huy động, tín dụng; số liên ngân hàng cũ thì ghi rõ."""
    refi, ib = cards.get("vn_refi_rate"), cards.get("vn_interbank_on")
    if not refi or not refi["latest"]:
        return None
    since = refi["latest"]["period"]
    held = _months(since, day)
    recent = (date.fromisoformat(day) - date.fromisoformat(since)).days <= STEP_RECENT_DAYS
    d = _dir(refi["change"]) if recent else "flat"
    label = {"up": "Lãi suất điều hành vừa tăng", "down": "Lãi suất điều hành vừa giảm",
             "flat": f"Lãi suất điều hành giữ nguyên {held} tháng"}[d]
    text = (f"Vừa {'tăng' if d == 'up' else 'giảm'} từ {_date(since)}" if d != "flat" else f"Giữ nguyên từ {_date(since)}")
    detail = [f"Lãi suất tái cấp vốn {_value(refi['latest']['value'], '%')}, hiệu lực từ {_date(since)}"]
    note = _stale_note(ib)
    if ib and ib["latest"] and not note:
        gap = round(ib["latest"]["value"] - refi["latest"]["value"], 2)
        rel = "cao hơn" if gap > 0 else "thấp hơn" if gap < 0 else "bằng"
        text += f"; qua đêm liên ngân hàng {_value(ib['latest']['value'], '%')}, {rel} tái cấp vốn"
        detail.append(f"liên ngân hàng qua đêm {_period(ib['latest']['period'], 'D')}"
                      + (f" lệch tái cấp vốn {_value(abs(gap), 'điểm %')}" if gap else ""))
    elif note:
        text += f"; {note[0].lower() + note[1:]}"
        detail.append("chưa đủ số để đánh giá chi phí vốn thực tế trên thị trường liên ngân hàng")
    return {"key": "monetary", "label": "Tiền tệ và thanh khoản", "lead": "vn_refi_rate",
            "indicators": [k for k in ("vn_refi_rate", "vn_interbank_on") if cards.get(k, {}).get("latest")],
            "state": {"label": label, "dir": d,
                      "basis": f"Chỉ theo lãi suất tái cấp vốn (lãi suất điều hành); đổi trong {STEP_RECENT_DAYS} ngày là "
                               "vừa tăng, vừa giảm. Không phản ánh lãi suất thị trường"},
            "sentence": text + ".", "detail": "; ".join(detail) + "."}


def _fx(cards: dict[str, dict]) -> dict[str, Any] | None:
    fx, tb = cards.get("vn_central_rate"), cards.get("vn_trade_balance")
    lead = fx if fx and fx["latest"] else tb if tb and tb["latest"] else None
    if not lead:
        return None
    parts, detail, state = [], [], None
    if fx and fx["latest"]:
        stale = _stale_note(fx)
        yoy = fx.get("yoy")
        if stale:
            # số đã cũ: không kết luận tỷ giá đang tăng hay giảm; câu chỉ nói số dừng ở ngày nào
            t = f"Số tỷ giá dừng ở {_date(fx['latest']['period'])}, chưa đủ để đánh giá hiện tại"
            state = {"label": "Chờ cập nhật", "dir": "flat",
                     "basis": "Tỷ giá trung tâm chưa cập nhật nên không nêu chiều tỷ giá hiện tại"}
        else:
            t = (f"{_change(yoy['change'], 'pct', '')} so cùng kỳ năm trước"
                 if yoy and yoy["change"] is not None else "Chưa có số cùng kỳ để so")
            if yoy and yoy["change"] is not None:
                d = _dir(yoy["change"])
                state = {"label": {"up": "Tỷ giá tăng", "down": "Tỷ giá giảm", "flat": "Tỷ giá đi ngang"}[d], "dir": d,
                         "basis": "Theo tỷ giá trung tâm so cùng kỳ năm trước; tỷ giá tăng là VND yếu đi so với USD"}
        parts.append(t)
        if yoy and yoy["change"] is not None:
            detail.append(f"Tỷ giá trung tâm {_value(fx['latest']['value'], 'VND')}, {_change(yoy['change'], 'pct', '')} so cùng kỳ")
        detail.append(f"Tỷ giá trung tâm {_period(fx['latest']['period'], 'D')}"
                      + (f", {'cao' if fx['extreme']['kind'] == 'max' else 'thấp'} nhất {fx['extreme']['n']} tháng"
                         if fx.get("extreme") else ""))
        if stale:
            detail.append("số tỷ giá chưa cập nhật: mức so cùng kỳ chỉ tính tới ngày có số gần nhất, không phải hiện tại")
    if tb and tb["latest"]:
        v = tb["latest"]["value"]
        parts.append(f"cán cân {_period(tb['latest']['period'], 'M')} "
                     f"{'thặng dư' if v >= 0 else 'thâm hụt'} {_value(abs(v), 'triệu USD')}")
    sentence = "; ".join(parts)
    return {"key": "fx", "label": "Tỷ giá và thương mại", "lead": lead["key"],
            "indicators": [k for k in ("vn_central_rate", "vn_trade_balance") if cards.get(k, {}).get("latest")],
            "state": state, "sentence": sentence[:1].upper() + sentence[1:] + ".",
            "detail": "; ".join(detail) + "." if detail else None}


def pillars(cards: dict[str, dict], day: str, summary: dict | None = None) -> list[dict[str, Any]]:
    """Bốn trụ cột: tăng trưởng, lạm phát, tiền tệ, tỷ giá và thương mại. Mỗi trụ có chỉ số đại diện (`lead`), trạng
    thái (`state`: nhãn, chiều, cách tính), một câu ngắn từ số của thẻ (`sentence`, tối đa hai dòng), phần chi tiết
    (`detail`, hiện khi rê chuột) và phần diễn giải của Tóm tắt kỳ này cùng chủ đề (`summary`, đã kiểm số ở
    wyckoff/agent/macro_summary.py) khi có."""
    out = [p for p in (_growth(cards), _inflation(cards), _monetary(cards, day), _fx(cards)) if p]
    points = {p["topic"]: p for p in (summary or {}).get("points") or []}
    for p in out:
        sp = points.get(SUMMARY_TOPIC[p["key"]])
        p["summary"] = {"headline": sp.get("headline") or "", "text": sp["text"], "day": summary["day"]} if sp else None
    return out


# Xếp hạng điểm nhấn (V4 18/12/2026): điểm = tín hiệu (2–5) + tầm quan trọng của chỉ số + độ mới của lần công bố
# − phạt lịch sử ngắn. Kỳ dữ liệu quá cũ so với ngày xem thì không lên điểm nhấn dù thẻ chưa bị coi là chậm (USD/VND
# bình quân tháng của IMF trễ hơn 2 tháng).
IMPORTANCE = {"vn_cpi_yoy": 1.0, "vn_gdp_yoy": 1.0, "vn_refi_rate": 1.0, "vn_central_rate": 0.8, "vn_pmi": 0.8,
              "vn_trade_balance": 0.6, "vn_exports": 0.6, "vn_imports": 0.5}
IMPORTANCE_OTHER = 0.3
MAX_PERIOD_AGE_DAYS = {"M": 62, "Q": 110}   # từ cuối kỳ dữ liệu tới ngày xem: quá thì là số cũ, không phải tin mới
SHORT_HISTORY = 13                           # dưới 13 kỳ thì "cao nhất, biến động lớn" ít ý nghĩa: trừ điểm


def _recent_period(c: dict, day: str) -> bool:
    """Kỳ dữ liệu còn là kỳ hiện hành: chuỗi tháng trong 62 ngày, quý trong 110 ngày từ cuối kỳ; chuỗi ngày và mức
    điều hành luôn hiện hành (độ cũ của chúng do `freshness` xét)."""
    limit = MAX_PERIOD_AGE_DAYS.get(c["freq"])
    if c["step"] or limit is None:
        return True
    return (date.fromisoformat(day) - date.fromisoformat(c["latest"]["period"])).days <= limit


def _rank(c: dict, signal: float, day: str) -> float:
    age = (date.fromisoformat(day) - date.fromisoformat(c["latest"]["published"])).days
    recency = 1.0 if age < NEW_DAYS_HL else 0.5 if age <= 35 else 0.0
    short = 0.5 if len(c.get("spark") or []) < SHORT_HISTORY and not c["step"] else 0.0
    return round(signal + IMPORTANCE.get(c["key"], IMPORTANCE_OTHER) + recency - short, 2)


NEW_DAYS_HL = 10


def _num(c: dict) -> str:
    v = c["latest"]["value"]
    return _pmi(v) if c["unit"] == "điểm" else _value(v, c["unit"])


def _highlight(c: dict, day: str) -> dict[str, Any] | None:
    """Điểm nhấn mạnh nhất của một chỉ số, hoặc None. Tín hiệu:

    5: vượt ngưỡng (PMI qua 50, cán cân đổi dấu), lãi suất điều hành vừa đổi; 4: cao nhất / thấp nhất 24 kỳ;
    3: biến động lớn (thay đổi kỳ này > 2 lần độ lệch chuẩn các thay đổi 24 kỳ, không xét chuỗi theo ngày), đảo chiều
    sau ít nhất 3 kỳ cùng chiều; 2: số mới công bố trong 10 ngày. `title` viết bằng lời thường, `basis` một dòng ngắn,
    `detail` (độ lệch chuẩn, cách tính) cho phần rê chuột. `score` là điểm xếp hạng (`_rank`).
    """
    latest, prev = c["latest"], c["prev"]
    if not latest:
        return None
    word, name, v = _word(c), c["name"], latest["value"]
    per = _period(latest["period"], c["freq"])
    found: list[tuple[int, str, str, str, str | None]] = []      # (tín hiệu, loại, tiêu đề, dòng phụ, chi tiết)
    if c["key"] == "vn_pmi" and prev and (prev["value"] < PMI_LINE) != (v < PMI_LINE):
        up = v >= PMI_LINE
        found.append((5, "threshold", f"PMI {'vượt lên' if up else 'xuống dưới'} ngưỡng 50",
                      f"{_pmi(v)} {per}: sản xuất {'mở rộng' if up else 'thu hẹp'} trở lại",
                      "PMI trên 50 điểm là sản xuất mở rộng, dưới 50 là thu hẹp (S&P Global)"))
    if c["key"] == "vn_trade_balance" and prev and (prev["value"] < 0) != (v < 0):
        found.append((5, "threshold", f"Cán cân thương mại chuyển sang {'thặng dư' if v >= 0 else 'thâm hụt'}",
                      f"{_value(abs(v), c['unit'])} {per}", "Đổi dấu so với tháng trước"))
    if c["step"] and (date.fromisoformat(day) - date.fromisoformat(latest["period"])).days <= STEP_RECENT_DAYS \
            and c["change"]:
        found.append((5, "policy", f"{name} {'tăng' if c['change'] > 0 else 'giảm'} {_change(abs(c['change']), 'pt', '%')}",
                      f"Còn {_value(v, '%')}, hiệu lực từ {_date(latest['period'])}", None))
    if c.get("extreme") and not c["step"]:
        e = c["extreme"]
        found.append((4, "extreme", f"{name} {'lên cao' if e['kind'] == 'max' else 'xuống thấp'} nhất {e['n']} {word}",
                      f"{_num(c)} {per}", f"So với {e['n']} {word} gần nhất có số"))
    spark = c["spark"]
    if c["freq"] != "D" and not c["step"] and len(spark) >= 13 and c["change"]:
        if c["change_kind"] == "pct":
            diffs = [(b / a - 1) * 100 for a, b in zip(spark, spark[1:]) if a]
        else:
            diffs = [b - a for a, b in zip(spark, spark[1:])]
        sd = pstdev(diffs[:-1]) if len(diffs) > 2 else 0
        if sd and abs(c["change"]) > UNUSUAL_SIGMA * sd:
            moved = "tăng" if c["change"] > 0 else "giảm"
            amount = (_change(abs(c["change"]), c["change_kind"], c["unit"]) or "").lstrip("+")
            # chuỗi tốc độ tăng (so cùng kỳ): "tốc độ tăng CPI giảm" khác "giá giảm" (V5.1); chỉ nói vậy khi số còn dương
            subject = YOY_SUBJECT.get(c["key"]) if c["latest"]["value"] > 0 else None
            title = (f"{subject} {moved} mạnh so với {word} trước" if subject
                     else f"{name} {moved} mạnh so với {word} trước, vượt mức thay đổi thường lệ")
            found.append((3, "unusual", title,
                          f"{_num(c)} {per}, {moved} {amount} so với kỳ trước",
                          f"Mức thay đổi gấp {vn_num(abs(c['change']) / sd, 1)} lần độ lệch chuẩn các thay đổi "
                          f"{len(diffs) - 1} {word} trước"))
    if not c["step"]:
        cur, before = runs(spark)
        if cur and before and cur["n"] == 1 and before["n"] >= 3 and {cur["dir"], before["dir"]} == {"up", "down"}:
            found.append((3, "reversal", f"{name} đảo chiều {'tăng' if cur['dir'] == 'up' else 'giảm'}",
                          f"Sau {before['n']} {word} {'tăng' if before['dir'] == 'up' else 'giảm'} liên tiếp", None))
    if c.get("fresh"):
        found.append((2, "fresh", f"{name} {per}: {_num(c)}",
                      f"Vừa công bố {'khoảng ' if latest['published_est'] else ''}{_date(latest['published'])}", None))
    if not found:
        return None
    signal, kind, title, basis, detail = max(found, key=lambda x: x[0])
    return {"key": c["key"], "kind": kind, "score": _rank(c, signal, day), "title": title, "basis": basis,
            "detail": detail, "period": latest["period"], "published": latest["published"]}


def _outdated(c: dict) -> bool:
    return bool(c.get("stale") or c.get("late") or (c.get("freshness") or {}).get("state") in ("stale", "late"))


def _latest_change(c: dict, day: str) -> dict[str, Any] | None:
    """Thay đổi so với kỳ trước của chỉ số còn mới, dùng khi không đủ tín hiệu đặc biệt (tổng hợp xu hướng, ghi rõ
    kỳ). Chuỗi ngày, mức lãi suất giữ nguyên thì bỏ (thay đổi theo ngày, mức không đổi không nói thêm gì)."""
    latest = c["latest"]
    if not latest or c["step"] or c["freq"] == "D" or c["change"] is None or not c.get("prev"):
        return None
    word = "tăng" if c["change"] > 0 else "giảm" if c["change"] < 0 else "đi ngang"
    tail = "" if not c["change"] else f" {(_change(abs(c['change']), c['change_kind'], c['unit']) or '').lstrip('+')}"
    streak = c.get("streak") or {}
    basis = (f"{streak['n']} {_word(c)} {'tăng' if streak['dir'] == 'up' else 'giảm'} liên tiếp"
             if streak.get("n", 0) >= 2 and streak.get("dir") in ("up", "down")
             else f"So với {_period(c['prev']['period'], c['freq'])}")
    return {"key": c["key"], "kind": "latest", "score": _rank(c, 1, day),
            "title": f"{c['name']} {_period(latest['period'], c['freq'])} {word}{tail}", "basis": basis, "detail": None,
            "period": latest["period"], "published": latest["published"]}


TRADE_KEYS = ("vn_exports", "vn_imports", "vn_trade_balance")
THEME = {"vn_gdp_yoy": "growth", "vn_pmi": "growth", "vn_cpi_yoy": "inflation", "vn_refi_rate": "monetary",
         "vn_rediscount_rate": "monetary", "vn_interbank_on": "monetary", "vn_central_rate": "fx", "vn_usd_avg": "fx",
         "vn_exports": "trade", "vn_imports": "trade", "vn_trade_balance": "trade"}
MAX_PER_THEME = 2


def _delta(c: dict | None) -> float | None:
    """Chênh lệch tuyệt đối so với kỳ trước theo đơn vị của chỉ số (kim ngạch: triệu USD)."""
    if not c or not c.get("latest") or not c.get("prev"):
        return None
    return c["latest"]["value"] - c["prev"]["value"]


def _merge_trade(items: list[dict], by: dict[str, dict]) -> dict[str, Any]:
    """Gộp điểm nhấn xuất khẩu, nhập khẩu, cán cân cùng kỳ thành một câu (cùng nguyên nhân: cùng một bảng số thương
    mại). Câu chỉ nói điều số chứng minh được: cùng lập đỉnh, cán cân đổi chiều, bên nào tăng nhiều hơn (theo USD)."""
    keys = {h["key"] for h in items}
    ex, im, tb = (by.get(k) for k in TRADE_KEYS)
    top = [h for h in items if h["kind"] == "extreme" and h["key"] in ("vn_exports", "vn_imports")]
    if len(top) == 2 and all(by[h["key"]]["extreme"]["kind"] == "max" for h in top):
        n = min(by[h["key"]]["extreme"]["n"] for h in top)
        head = f"Xuất khẩu và nhập khẩu cùng lên cao nhất {n} tháng"
    else:
        head = max(items, key=lambda h: h["score"])["title"]
    tail = ""
    d_ex, d_im, d_tb = _delta(ex), _delta(im), _delta(tb)
    if tb and tb.get("latest") and d_tb is not None and d_tb < 0 and tb["latest"]["value"] > 0 and d_ex is not None \
            and d_im is not None and d_im > d_ex and d_im > 0:
        tail = ", nhưng xuất siêu thu hẹp do nhập khẩu tăng nhiều hơn xuất khẩu"
    elif tb and tb.get("latest") and d_tb is not None and d_tb > 0 and tb["latest"]["value"] > 0 and d_ex is not None \
            and d_im is not None and d_ex > d_im and d_ex > 0:
        tail = ", xuất siêu nới rộng do xuất khẩu tăng nhiều hơn nhập khẩu"
    per = _period(items[0]["period"], "M")
    nums = [f"{n} {_value(by[k]['latest']['value'], 'triệu USD')}" for k, n in
            (("vn_exports", "xuất khẩu"), ("vn_imports", "nhập khẩu")) if by.get(k) and by[k].get("latest")]
    if tb and tb.get("latest"):
        v = tb["latest"]["value"]
        nums.append(f"{'thặng dư' if v >= 0 else 'thâm hụt'} {_value(abs(v), 'triệu USD')}")
    detail = "; ".join(f"{h['title']}{': ' + h['detail'] if h.get('detail') else ''}" for h in items)
    lead = max(items, key=lambda h: h["score"])
    return {"key": "vn_trade_balance" if "vn_trade_balance" in keys else lead["key"], "keys": sorted(keys),
            "kind": "group", "score": round(lead["score"] + 0.2, 2), "title": head + tail,
            "basis": f"{per}: " + ", ".join(nums), "detail": detail, "period": lead["period"],
            "published": max(h["published"] for h in items), "theme": "trade"}


def highlights(cards: list[dict], day: str) -> list[dict[str, Any]]:
    """Tối đa `MAX_HIGHLIGHTS` điểm nhấn, xếp theo `score` (tín hiệu, tầm quan trọng, độ mới) rồi ngày công bố. Không
    lên điểm nhấn: chuỗi chậm cập nhật (`stale`, `late`) và kỳ dữ liệu quá cũ (`_recent_period`): số cũ không phải diễn
    biến mới. Điểm nhấn xuất khẩu, nhập khẩu, cán cân cùng kỳ gộp thành một (`_merge_trade`); mỗi chủ đề tối đa
    `MAX_PER_THEME` điểm nhấn để khối không nghiêng về một nhóm. Dưới `MIN_HIGHLIGHTS` thì thêm thay đổi gần nhất
    (`kind = latest`) của chỉ số còn mới, không thêm chỉ số đã nằm trong điểm nhấn gộp."""
    fresh = [c for c in cards if c.get("latest") and not _outdated(c) and _recent_period(c, day)]
    by = {c["key"]: c for c in fresh}
    out = [h for c in fresh if (h := _highlight(c, day))]
    trade = [h for h in out if h["key"] in TRADE_KEYS]
    if len(trade) >= 2 and len({h["period"] for h in trade}) == 1:
        out = [h for h in out if h["key"] not in TRADE_KEYS] + [_merge_trade(trade, by)]
    for h in out:
        h.setdefault("theme", THEME.get(h["key"], "other"))
        h.setdefault("keys", [h["key"]])
    out.sort(key=lambda h: (h["score"], h["published"]), reverse=True)
    seen: dict[str, int] = {}
    kept = []
    for h in out:
        if seen.get(h["theme"], 0) < MAX_PER_THEME:
            kept.append(h)
            seen[h["theme"]] = seen.get(h["theme"], 0) + 1
    out = kept
    if len(out) < MIN_HIGHLIGHTS:
        taken = {k for h in out for k in h["keys"]}
        more = [h for c in fresh if c["key"] not in taken and (h := _latest_change(c, day))]
        for h in more:
            h["theme"], h["keys"] = THEME.get(h["key"], "other"), [h["key"]]
        more.sort(key=lambda h: (h["score"], h["published"]), reverse=True)
        out += more[:MIN_HIGHLIGHTS - len(out)]
    return out[:MAX_HIGHLIGHTS]


def waiting(cards: list[dict]) -> list[dict[str, Any]]:
    """Chỉ số chậm cập nhật: kỳ sau lẽ ra đã có mà chưa có (`late`), hoặc chuỗi ngày quá hạn (`stale`)."""
    out = []
    for c in cards:
        f = c.get("freshness") or {}
        if c["latest"] and f.get("state") in ("late", "stale"):
            out.append({"key": c["key"], "name": c["name"], "state": f["state"], "period": c["latest"]["period"],
                        "freq": c["freq"], "expected": f.get("expected"), "next_period": f.get("next_period"),
                        "reason": f.get("reason")})
    return out


# Kênh tác động thường gặp theo chiều của số liệu (tài liệu khóa Phân tích cơ bản, docs/fundamental). Chỉ mô tả cơ chế
# truyền dẫn giả định, không phải kết quả thống kê, không gắn mã cổ phiếu và không phải khuyến nghị. Mỗi kênh: cơ chế,
# nhóm ngành liên quan, điều kiện cần theo dõi, kịch bản ngược chiều.
CHANNELS = {
    ("fx", "up"): ("VND yếu đi làm doanh thu quy đổi của doanh nghiệp xuất khẩu thường tăng; doanh nghiệp nhập nguyên "
                   "liệu hoặc vay nợ USD chịu chi phí cao hơn; dòng vốn ngoại thường thận trọng hơn.",
                   ["Dệt may", "Thủy sản", "Gỗ", "Doanh nghiệp vay USD"],
                   ["Cán cân thương mại các tháng tới", "Lãi suất liên ngân hàng", "Chỉ số USD thế giới"],
                   "Nếu tỷ giá tăng vì nhu cầu nhập khẩu tăng mạnh, biên lợi nhuận của nhóm xuất khẩu dùng nguyên liệu "
                   "nhập có thể không cải thiện."),
    ("fx", "down"): ("VND mạnh lên làm chi phí nhập khẩu và nợ USD quy đổi giảm; lợi thế giá của hàng xuất khẩu thu hẹp.",
                     ["Doanh nghiệp nhập khẩu", "Hàng không", "Điện"],
                     ["Cán cân thương mại", "Dự trữ ngoại hối", "Chính sách của Fed"],
                     "Tỷ giá giảm do dòng vốn vào ngắn hạn có thể đảo chiều nhanh."),
    ("monetary", "flat"): ("Lãi suất điều hành không đổi; chi phí vốn thực tế của doanh nghiệp còn phụ thuộc lãi suất liên "
                           "ngân hàng, huy động và tăng trưởng tín dụng.",
                           ["Ngân hàng", "Bất động sản", "Chứng khoán"],
                           ["Lãi suất liên ngân hàng qua đêm", "Lãi suất huy động 12 tháng", "CPI các tháng tới"],
                           "Lãi suất thị trường vẫn có thể tăng khi thanh khoản hệ thống căng dù lãi suất điều hành giữ "
                           "nguyên."),
    ("monetary", "down"): ("Lãi suất điều hành giảm hạ chi phí vốn, thường hỗ trợ tín dụng và định giá cổ phiếu.",
                           ["Ngân hàng", "Bất động sản", "Chứng khoán"],
                           ["Tăng trưởng tín dụng", "Tỷ giá", "Lãi suất huy động"],
                           "Giảm lãi suất để đỡ tăng trưởng yếu: lợi nhuận doanh nghiệp có thể chưa cải thiện ngay."),
    ("monetary", "up"): ("Lãi suất điều hành tăng nâng chi phí vốn, nhóm dùng nhiều nợ vay chịu áp lực lớn nhất.",
                         ["Bất động sản", "Doanh nghiệp đòn bẩy cao"],
                         ["CPI", "Tỷ giá", "Lãi suất liên ngân hàng"],
                         "Tăng lãi suất để giữ tỷ giá, kiềm lạm phát có thể giúp ổn định vĩ mô về sau."),
    ("inflation", "up"): ("Lạm phát tăng có thể khiến điều hành tiền tệ thận trọng hơn và bào mòn sức mua.",
                          ["Bán lẻ", "Hàng tiêu dùng"],
                          ["Giá xăng dầu, lương thực", "Tỷ giá", "Lãi suất điều hành"],
                          "Giá tăng do cầu tiêu dùng phục hồi thì doanh thu bán lẻ có thể tăng theo."),
    ("inflation", "down"): ("Áp lực giá giảm tạo dư địa cho chính sách tiền tệ và hỗ trợ sức mua.",
                            ["Bán lẻ", "Hàng tiêu dùng", "Bất động sản"],
                            ["Tỷ giá", "Lãi suất", "Sức cầu tiêu dùng"],
                            "Lạm phát giảm có thể xuất phát từ nhu cầu suy yếu, khi đó doanh thu tiêu dùng không tăng."),
    ("growth", "up"): ("Sản xuất và đơn hàng tăng thường kéo theo nhu cầu mặt bằng, vận tải và vật liệu.",
                       ["Khu công nghiệp", "Logistics", "Vật liệu"],
                       ["PMI tháng tới", "Xuất khẩu", "Giải ngân FDI"],
                       "Tăng trưởng dựa nhiều vào khu vực FDI thì lợi ích cho doanh nghiệp niêm yết trong nước có thể hạn chế."),
    ("growth", "down"): ("Sản xuất chậm lại thường ảnh hưởng trước tới nhóm gắn với chu kỳ đơn hàng.",
                         ["Khu công nghiệp", "Logistics", "Vật liệu"],
                         ["PMI tháng tới", "Đơn hàng xuất khẩu", "Chính sách hỗ trợ"],
                         "Tăng trưởng chậm có thể kéo theo nới lỏng tiền tệ, hỗ trợ nhóm nhạy với lãi suất."),
}


# Ý nghĩa ngắn với thị trường (dòng thu gọn) và điều kiện cần xác nhận trước khi coi cơ chế là đang diễn ra. Vẫn là
# giả định kinh tế, không phải kết quả thống kê hay tín hiệu mua bán.
MEANING = {
    ("fx", "up"): ("Lợi cho nhóm xuất khẩu, áp lực với nhóm nhập khẩu, vay nợ USD",
                   ["Tỷ giá tăng kéo dài nhiều tháng, không chỉ dao động ngắn", "Đơn hàng xuất khẩu vẫn tăng"]),
    ("fx", "down"): ("Giảm áp lực chi phí cho nhóm nhập khẩu, vay nợ USD",
                     ["Tỷ giá giảm đi cùng cán cân thặng dư, không chỉ do dòng vốn ngắn hạn"]),
    ("monetary", "flat"): ("Chi phí vốn điều hành chưa đổi; cần xem lãi suất thị trường",
                           ["Lãi suất liên ngân hàng, huy động không tăng mạnh"]),
    ("monetary", "down"): ("Chi phí vốn giảm, hỗ trợ nhóm nhạy lãi suất",
                           ["Ngân hàng thương mại giảm lãi suất cho vay theo", "Tín dụng tăng trở lại"]),
    ("monetary", "up"): ("Chi phí vốn tăng, áp lực với nhóm dùng nhiều nợ vay",
                         ["Lãi suất cho vay thực tế tăng theo"]),
    ("inflation", "up"): ("Áp lực giá tăng, dư địa nới lỏng tiền tệ hẹp lại",
                          ["CPI tăng nhiều tháng liên tiếp", "Lạm phát cơ bản cũng tăng"]),
    ("inflation", "down"): ("Áp lực giá dịu, mở dư địa cho chính sách tiền tệ",
                            ["CPI giảm nhiều tháng liên tiếp", "Sức cầu tiêu dùng không suy yếu"]),
    ("growth", "up"): ("Nền kinh tế tăng tốc, thuận cho nhóm gắn với chu kỳ sản xuất",
                       ["PMI giữ trên 50", "Xuất khẩu, đơn hàng mới cùng tăng"]),
    ("growth", "down"): ("Kinh tế chậm lại, nhóm chu kỳ chịu áp lực trước",
                         ["PMI xuống dưới 50", "Xuất khẩu chậm lại"]),
}
LINKS = {"growth": [("VN-Index tổng quan thị trường", "/thi-truong")],
         "monetary": [("VN-Index tổng quan thị trường", "/thi-truong")],
         "inflation": [("VN-Index tổng quan thị trường", "/thi-truong")],
         "fx": [("VN-Index tổng quan thị trường", "/thi-truong")]}


def impact(ps: list[dict], cards: dict[str, dict] | None = None) -> list[dict[str, Any]]:
    """Kênh tác động của từng trụ cột theo trạng thái hiện tại (`CHANNELS`). Mỗi dòng: điều gì vừa thay đổi (`signal`),
    dữ liệu chứng minh (`evidence`: chỉ số, số, kỳ lấy từ thẻ), cơ chế (`text`, giả định kinh tế, `kind = mechanism`),
    nhóm ngành, điều cần theo dõi (`watch`), kịch bản ngược chiều (`risk`)."""
    cards = cards or {}
    out = []
    for p in ps:
        d = (p.get("state") or {}).get("dir")
        ch = CHANNELS.get((p["key"], d))
        if not ch:
            continue
        evidence = []
        for k in p.get("indicators", []):
            c = cards.get(k)
            if c and c.get("latest"):
                evidence.append({"key": k, "name": c["name"], "value": _num(c),
                                 "period": _period(c["latest"]["period"], c["freq"]),
                                 "outdated": _outdated(c)})
        meaning, confirm = MEANING.get((p["key"], d), ("", []))
        out.append({"pillar": p["key"], "label": p["label"], "signal": p["state"]["label"], "dir": d,
                    "meaning": meaning, "confirm": confirm, "links": [{"label": t, "href": h} for t, h in LINKS.get(p["key"], [])],
                    "text": ch[0], "sectors": ch[1], "watch": ch[2], "risk": ch[3], "evidence": evidence,
                    "kind": "mechanism"})
    return out


def build(cards: list[dict], day: str, summary: dict | None = None) -> dict[str, Any]:
    by = {c["key"]: c for c in cards}
    ps = pillars(by, day, summary)
    return {"pillars": ps, "highlights": highlights(cards, day), "impact": impact(ps, by), "waiting": waiting(cards)}
