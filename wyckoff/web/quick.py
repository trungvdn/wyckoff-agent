"""Phân tích nhanh trên biểu đồ Đặt lệnh của Đầu tư giả lập (docs/paper-trading.md#phân-tích-nhanh, mockup duyệt ngày
22/12/2026): hai popup Cơ bản và Wyckoff, mỗi popup một câu kết luận, một hình, vài dòng bằng chứng và điều cần để ý.

Lớp chỉ ghi nhận: rút gọn từ `financial_view` và `build_reading`, không tính thêm chỉ báo, không gọi LLM, không đổi pha hay
tin cậy. Chỉ mô tả trạng thái, không có vùng mua, mức cắt lỗ hay lời khuyên. Giá viết kiểu bảng điện (`54.41`).
"""
from __future__ import annotations

from typing import Any

from wyckoff.fmt import vn_board_price, vn_num

LINE_LEAD = 14          # số phiên vẽ trước nền
LINE_MIN = 60           # số phiên vẽ tối thiểu
LINE_NO_BASE = 110      # chưa có nền mới: vẽ tối đa chừng này phiên, nền cũ kết thúc trước đó thì không vẽ
FLAT_PCT = 2.0          # doanh thu, lãi đổi dưới mức này so với cùng kỳ thì coi là đi ngang (chỉ để chọn câu kết luận)
QUARTERS = 8

PHASE_NAMES = {"A": "Dừng đà", "B": "Xây nền", "C": "Phép thử", "D": "Rời nền", "E": "Xu hướng"}
MARK_KINDS = ("Spring", "Test", "SOS", "LPS", "UT", "UTAD", "SOW", "LPSY")
SIDE_VN = {"demand": "cầu", "supply": "cung"}
BASE_VN = {"demand": "tích lũy", "supply": "phân phối"}
TREND_VN = {"downtrend": "đang giảm", "uptrend": "đang tăng", "sideways": "đi ngang"}


def _p(x: float) -> str:
    return vn_board_price(x)


def _next_in_range(close: float, rng: dict[str, Any], kinds: set[str], lead: str | None) -> dict[str, str]:
    """Điều cần chờ khi đang có nền: vị trí giá so với nền trước, rồi tới sự kiện còn thiếu của phía đang nghiêng về."""
    lo, hi = rng["support"], rng["resistance"]
    if close < lo:
        return {"title": f"Đang dưới hỗ trợ {_p(lo)}.", "text": "Cần đóng cửa lại trên mức này thì nền mới còn giữ được."}
    if close > hi:
        return {"title": f"Đang trên kháng cự {_p(hi)}.", "text": "Cần giữ được trên mức này, nhiều cú bứt phá rơi lại vào nền."}
    if lead == "supply" and "SOW" not in kinds:
        return {"title": "Còn thiếu SOW:", "text": f"một phiên đóng cửa dưới {_p(lo)} với khối lượng lớn, rồi giá không lấy lại được mức này."}
    if lead != "supply" and "SOS" not in kinds:
        return {"title": "Còn thiếu SOS:", "text": f"một phiên đóng cửa trên {_p(hi)} với khối lượng lớn."}
    return {"title": f"Giá còn trong nền {_p(lo)}–{_p(hi)}.", "text": "Chờ phiên đóng cửa ra ngoài vùng này."}


def _meter(hypotheses: list[dict[str, Any]]) -> tuple[str | None, list[dict[str, Any]]]:
    """Phía đang nghiêng về và số điều kiện đạt của từng giả thuyết chưa bị bác bỏ."""
    live = [{"side": h["side"], "label": SIDE_VN[h["side"]].capitalize(), "met": h["met"], "total": len(h["conditions"])}
            for h in hypotheses if not h["rejected"] and h["conditions"]]
    if len(live) == 2:
        a, b = live
        return (None if a["met"] == b["met"] else a["side"] if a["met"] > b["met"] else b["side"]), live
    return (live[0]["side"] if live else None), live


def _range_headline(sym: str, n: int, lead: str | None, meter: list[dict[str, Any]], hypotheses: list[dict[str, Any]]) -> str:
    head = f"{sym} đi ngang {n} phiên"
    if len(meter) == 2:
        return f"{head}, bằng chứng " + (f"nghiêng về phía {SIDE_VN[lead]}" if lead else "hai phía ngang nhau")
    if lead:
        return f"{head}, đang theo dõi khả năng {BASE_VN[lead]}"
    rejected = [BASE_VN[h["side"]] for h in hypotheses if h["rejected"]]
    return f"{head}, giả thuyết {' và '.join(rejected)} đã bị bác bỏ" if rejected else f"{head}, chưa rõ nghiêng về phía nào"


def wyckoff_quick(view: dict[str, Any], reading: dict[str, Any]) -> dict[str, Any]:
    """`reading`: kết quả `build_reading`, hoặc `lock_reading` với hạng không có `wyckoff_reading` (khi đó không có thanh cầu
    cung, không nghiêng về phía nào, chỉ còn dòng Bối cảnh)."""
    sym, locked, bars = view["symbol"], reading["locked"], view["bars"]
    n, close = len(bars), bars[-1]["c"]
    off = reading["offset"]
    steps = {s["id"]: s for s in reading["steps"]}
    stage = view["stage"]
    meter: list[dict[str, Any]] = []
    marks: list[dict[str, Any]] = []
    nxt: dict[str, str] | None = None
    rng = reading["range"]
    if rng:
        i0, i1 = rng["i0"] + off, rng["i1"] + off
        length = i1 - i0 + 1
        start = max(0, min(i0 - LINE_LEAD, n - LINE_MIN))
        band = {"support": rng["support"], "resistance": rng["resistance"], "i0": i0 - start, "i1": i1 - start}
        in_base = [e for e in reading["structure"]["events"] if e["i"] is not None and e["i"] + off >= i0]
        marks = [{"kind": e["kind"], "i": e["i"] + off - start, "above": e["above"], "date": e["date"],
                  "price": bars[e["i"] + off]["h" if e["above"] else "l"]} for e in in_base if e["kind"] in MARK_KINDS]
        if locked:
            headline = f"{sym} đi ngang {length} phiên, {view['phase']['title'][0].lower()}{view['phase']['title'][1:]}"
        else:
            lead, meter = _meter(reading["hypotheses"])
            headline = _range_headline(sym, length, lead, meter, reading["hypotheses"])
            nxt = _next_in_range(close, rng, {e["kind"] for e in in_base if e["status"] == "confirmed"}, lead)
    else:
        start = max(0, n - LINE_NO_BASE)
        prev = next((r for r in reversed(view["ranges"]) if r["support"] and r["resistance"]), None)
        band = None
        if prev and prev["i1"] >= max(start, n - LINE_MIN):
            start = max(start, min(prev["i0"] - LINE_LEAD, n - LINE_MIN))
            band = {"support": prev["support"], "resistance": prev["resistance"], "i0": max(0, prev["i0"] - start), "i1": prev["i1"] - start}
        trend = {"Markdown": "trong đà giảm", "Markup": "trong đà tăng"}.get(stage.get("stage") or "")
        headline = f"{sym} đang {trend}, chưa có nền mới để đọc" if trend else f"{sym} chưa có nền để đọc"
        if not locked:
            conds = stage.get("trend_conditions") or []
            if trend and conds:
                meter = [{"side": "supply" if stage["stage"] == "Markdown" else "demand", "label": stage["stage"],
                          "met": sum(1 for c in conds if c["met"]), "total": len(conds)}]
            nxt = {"title": "Chờ một vùng đi ngang mới.", "text": "Có nền thì mới đọc được bên nào đang gom hay xả."}
    market = TREND_VN.get((reading["context"] or {}).get("trend") or "")
    keys = [("context", "Bối cảnh")]
    if not locked:
        keys += [("supply", "Cung cầu"), ("composite", "Composite Man") if rng else ("effort", "Khối lượng")]
    rows = [{"key": k, "label": label, "lean": steps[k]["lean"],
             "text": steps[k]["answer"] + (f", VN-Index {market}" if k == "context" and market else "")} for k, label in keys]
    return {"symbol": sym, "as_of": view["as_of"], "locked": locked, "headline": headline, "meter": meter,
            "line": [[b["t"][:10], b["c"]] for b in bars[start:]], "band": band, "marks": marks,
            "phase": {"title": view["phase"]["title"],
                      "steps": [{**s, "name": PHASE_NAMES[s["id"]]} for s in view["phase"]["steps"]]},
            "rows": rows, "next": nxt}


def _direction(pct: float | None) -> int | None:
    return None if pct is None else 0 if abs(pct) < FLAT_PCT else 1 if pct > 0 else -1


FIN_HEADLINES = {
    (1, 1): "Doanh thu và lãi cùng tăng", (1, 0): "Bán được nhiều hơn nhưng lãi không tăng theo",
    (1, -1): "Bán được nhiều hơn nhưng lãi giảm", (0, 1): "Doanh thu đi ngang, lãi tăng",
    (0, 0): "Doanh thu và lãi gần như đi ngang", (0, -1): "Doanh thu đi ngang, lãi giảm",
    (-1, 1): "Bán được ít hơn nhưng lãi tăng", (-1, 0): "Doanh thu giảm, lãi giữ được",
    (-1, -1): "Doanh thu và lãi cùng giảm",
}


def fundamental_headline(k: dict[str, Any]) -> str:
    """Câu kết luận từ quý gần nhất so với cùng kỳ (`income.kpis`)."""
    now, ago = k.get("net_profit"), k.get("net_profit_year_ago")
    if now is not None and now < 0:
        if ago is None:
            return "Quý gần nhất đang lỗ"
        if ago >= 0:
            return "Quý này lỗ, cùng kỳ năm trước còn lãi"
        return "Vẫn lỗ, nhưng lỗ ít hơn cùng kỳ" if now > ago else "Vẫn lỗ, không nhẹ hơn cùng kỳ"
    if now is not None and now > 0 and ago is not None and ago < 0:
        return "Có lãi trở lại sau khi lỗ ở cùng kỳ"
    pair = (_direction(k.get("revenue_yoy")), _direction(k.get("profit_yoy")))
    return FIN_HEADLINES.get(pair, "Chưa đủ số cùng kỳ để so sánh")   # type: ignore[arg-type]


def _roe_text(roe: float) -> str:
    amount = vn_num(abs(roe), 0 if abs(roe) >= 1 else 1)
    return f"100 đồng vốn {'lỗ' if roe < 0 else 'lãi'} {amount} đồng"


CONVERSION = {"cash": "Lãi đã thu đủ thành tiền", "partial": "Một phần lãi chưa thu về", "low": "Tiền thu về ít hơn nhiều so với lãi"}


def fundamental_quick(fin: dict[str, Any], summary: dict[str, Any]) -> dict[str, Any]:
    """`fin`: `financial_view` theo quý; `summary`: `/api/stocks/{mã}/summary` (P/E). `status`: `ok`, `missing` (chưa có báo
    cáo) hoặc `unsupported` (mẫu biểu ngân hàng, chứng khoán, bảo hiểm; `template` để giao diện ghi đúng loại)."""
    if not fin.get("available"):
        return {"status": "missing"}
    if not fin["supported"]:
        return {"status": "unsupported", "template": fin["template"]}
    o = fin.get("overview")
    if not o:
        return {"status": "missing"}
    k, cash = fin["income"]["kpis"], fin["cashflow"]["kpis"]
    lev = (fin["balance"]["kpis"] or {}).get("leverage")
    conv = (cash or {}).get("conversion")
    pe, eps = summary.get("pe"), summary.get("eps_ttm")
    rows = [
        {"key": "roe", "label": "Sinh lời", "text": "Chưa đủ số để tính" if o["roe"] is None else _roe_text(o["roe"]),
         "name": "ROE", "value": o["roe"], "unit": "pct"},
        {"key": "debt", "label": "Nợ", "text": lev["text"].split(" • ")[-1] if lev else "Chưa đủ số để tính", "name": None,
         "value": o["liabilities_to_equity"] if lev else None, "unit": "times"},
        {"key": "cash", "label": "Tiền thật", "text": CONVERSION[conv["level"]] if conv else "Chưa có lãi để so với tiền thu về",
         "name": None, "value": cash["cfo_to_profit"] if conv else None, "unit": "times"},
        {"key": "pe", "label": "Định giá",
         "text": f"Giá bằng {vn_num(pe, 0 if pe >= 1 else 1)} năm lãi" if pe is not None else
         "Đang lỗ nên không tính P/E" if eps is not None and eps <= 0 else "Chưa có EPS để tính",
         "name": "P/E", "value": pe, "unit": "ratio"},
    ]
    flags = [s["label"] for s in fin["signals"] if s["status"] == "flag"]
    checked = sum(1 for s in fin["signals"] if s["status"] != "na")
    if flags:
        text = ", ".join(f[0].lower() + f[1:] for f in flags[:2]) + (f" và {len(flags) - 2} điểm khác" if len(flags) > 2 else "")
        note = {"title": f"{len(flags)} điểm cần đọc kỹ:", "text": text + "."}
    else:
        note = {"title": f"Không có dấu hiệu bất thường ở {checked} mục đã kiểm tra.", "text": "Vẫn nên đọc báo cáo chi tiết."} if checked else None
    return {"status": "ok", "period": o["label"], "headline": fundamental_headline(k),
            "quarters": [{"label": s["label"], "revenue": s["revenue"], "net_profit": s["net_profit"]} for s in fin["income"]["series"][-QUARTERS:]],
            "revenue_yoy": k["revenue_yoy"], "profit_yoy": k["profit_yoy"], "rows": rows, "flagged": bool(flags), "note": note}
