"""Hồ sơ Wyckoff: đọc một mã theo sáu bước (docs/wyckoff-reading.md, mockup duyệt ngày 22/12/2026).

Sáu bước theo trình tự của tài liệu khóa học: Bối cảnh -> Cấu trúc -> Cung cầu -> Nỗ lực và kết quả -> Composite Man
-> Quyết định. Mỗi bước có `lean` (-1 nghiêng về cung, 0 chưa rõ, 1 nghiêng về cầu) tính bằng quy tắc ở dưới.

Lớp chỉ ghi nhận: dựng từ view model (`build_view`) và bối cảnh thị trường trong payload, không đổi pha, tin cậy hay
backtest, không gọi LLM. Mọi số chỉ dùng nến tới phiên cuối của view. Riêng `sessions[].after` là phản ứng của các phiên
sau phiên đang xem (nhìn lại), giao diện ghi rõ điều đó.

Vùng mua, cắt lỗ của hệ thống (`plans`) tính bằng quy tắc cố định từ cấu trúc nền, giống nhau cho mọi người dùng, không
biết vốn hay vị thế của ai. Các ngưỡng ở đây là đề xuất, chưa qua kiểm định placebo.
"""
from __future__ import annotations

import re
from typing import Any

from wyckoff.fmt import vn_num
from wyckoff.indicators.ticks import round_to_tick
from wyckoff.web.diagnosis import composite_man, phase_of, side_of

EFFORT_HIGH, EFFORT_LOW = 1.5, 0.7      # khối lượng so với trung bình 20 phiên
RESULT_HIGH, RESULT_LOW = 1.0, 0.5      # quãng đường đóng cửa so với biên độ (True Range) trung bình 20 phiên trước
SPREAD_BARS = 20
CLOSE_HIGH, CLOSE_LOW = 0.67, 0.33      # vị trí đóng cửa trong biên độ phiên
RECOVER_ATR = 0.5                       # thủng hỗ trợ, đóng cửa cách hỗ trợ dưới mức này thì coi là được kéo lại
TOP_SHARE = 0.25                        # một phần tư trên của nền: gần trần
WAVE_ATR = 3.0                          # sóng đảo chiều khi giá đóng cửa đi ngược chừng này ATR
VISIT_GAP = 3                           # hai lần thủng hỗ trợ cách nhau quá số phiên này là hai đợt
EFFICIENCY = 1.5                        # sóng lên đi xa hơn sóng xuống (trên cùng khối lượng) từ mức này: cầu thắng
VSA_WINDOW = 10                         # số phiên gần nhất để kết luận bước Nỗ lực và kết quả
NOTABLE_WINDOW, NOTABLE_MAX = 60, 14
LEAD_BARS, MIN_VIEW_BARS = 45, 120      # số phiên vẽ trước nền, số phiên tối thiểu
RS_STRONG = 3.0                         # % so với chỉ số trong 60 phiên
LOW_TOLERANCE_ATR = 0.25
INDEX_SMA = (50, 200)
HISTORY_BASES, HISTORY_MAX = 4, 7       # Chu kỳ trước đó: ít nhất bốn nền gần nhất, hoặc cả đợt xu hướng tới bảy nền
LONG_TREND_BARS = {"1D": 60, "1W": 12}  # xu hướng qua các nền dài từ chừng này nến
LONG_TREND_PCT = 20.0                   # và có nền nghỉ giữa đường, hoặc đi được chừng này %, thì gọi là kéo dài
BASE_STEP = 0.03                        # giữa nền lệch dưới tỷ lệ này so với nền trước thì coi là đi ngang
LEG_MIN_BARS, LEG_MIN_PCT = 10, 8.0     # nhịp giữa hai nền ngắn và nhỏ hơn mức này thì không tách thành một chặng
LEG_SPLIT_PCT, LEG_FLAT_PCT = 10.0, 3.0  # nhịp đi rồi về mỗi chiều từ 10% thì tách đôi; dưới 3% là giằng co

ACC_KINDS = ("Spring", "SOS", "LPS", "Test")
DIST_KINDS = ("UT", "UTAD", "SOW", "LPSY")

# Sự kiện -> (câu hỏi thị trường phải trả lời, bài học trong khóa Wyckoff)
INVALID_TEXT = {"Range thoát xuống": "Thoát nền xuống dưới", "Quay lại range": "Rơi lại vào nền"}
QUESTIONS: dict[str, tuple[str, str | None]] = {
    "PS": ("Đã có ai đỡ giá chưa?", None),
    "SC": ("Lượng cung lớn đã được tung ra chưa?", "5-21"),
    "AR": ("Ngừng bán thì giá bật được tới đâu?", "5-22"),
    "ST": ("Quay lại đáy, cung còn bao nhiêu?", "5-23"),
    "Spring": ("Thủng đáy nền, còn ai muốn bán không?", "5-24"),
    "Test": ("Giả thuyết còn đúng không?", "5-25"),
    "SOS": ("Cầu đã tấn công được chưa?", "5-26"),
    "SOS nội bộ": ("Cầu đã tấn công được chưa?", "5-26"),
    "LPS": ("Cầu có phòng thủ được không?", "5-27"),
    "PSY": ("Đã có ai bán ra khi giá đang tăng chưa?", None),
    "BC": ("Người mua cuối cùng đã vào chưa?", "6-21"),
    "AR(d)": ("Ngừng mua thì giá lùi tới đâu?", "6-22"),
    "ST(d)": ("Quay lại đỉnh, cầu còn bao nhiêu?", "6-23"),
    "UT": ("Vượt đỉnh nền, còn ai muốn mua không?", "6-24"),
    "UTAD": ("Cầu cuối cùng đã cạn chưa?", "6-25"),
    "SOW": ("Cung đã phá được hỗ trợ chưa?", "6-26"),
    "SOW nội bộ": ("Cung đã phá được hỗ trợ chưa?", "6-26"),
    "LPSY": ("Nhịp hồi có vượt nổi cung không?", "6-27"),
}
PENDING_ANSWERS = {
    "Spring": "Chưa có. Spring không bắt buộc phải xuất hiện.",
    "SOS": "Chưa có. Cần một phiên đóng cửa vượt kháng cự với khối lượng lớn.",
    "LPS": "Chưa có. LPS chỉ xét sau khi có SOS.",
}

SESSION_TITLES = {
    "effort": "Nỗ lực lớn, kết quả nhỏ", "recover": "Thủng hỗ trợ rồi được kéo lại",
    "wide_up": "Nỗ lực lớn, kết quả lớn, phía tăng", "wide_down": "Nỗ lực lớn, kết quả lớn, phía giảm",
    "thin_up": "Nỗ lực nhỏ, giá tăng nhiều", "thin_down": "Nỗ lực nhỏ, giá giảm nhiều",
    "dry": "Nỗ lực nhỏ, kết quả nhỏ", "normal": "Phiên bình thường",
}
# Mã phiên -> (nếu cầu đang thắng, nếu cung đang thắng, cách phân biệt)
SESSION_READS = {
    "effort": ("Có người mua hấp thụ hết lượng bán mà chưa vội đẩy giá.",
               "Cầu mua nhiều nhưng cung phía trên còn dày nên giá không đi được.",
               "Phiên tới giá đi lên mà không cần khối lượng lớn thì cách hiểu đầu đúng hơn."),
    "recover": ("Cung dưới hỗ trợ đã bị hấp thụ, người muốn bán ở giá thấp không còn nhiều.",
                "Chỉ là nhịp hồi kỹ thuật. Bên bán còn hàng và sẽ thử lại vùng này.",
                "Các phiên sau có rời được hỗ trợ với khối lượng giảm dần không."),
    "wide_up": ("Cầu áp đảo, giá đi xa tương xứng với khối lượng.", "Cao trào mua: người mua cuối cùng vừa vào xong.",
                "Giá có đi tiếp, hoặc giữ được phần lớn biên độ của phiên này không."),
    "wide_down": ("Bán tháo cao trào, cung lớn được xả hết một lần.", "Cung áp đảo và đà giảm còn tiếp.",
                  "Lần quay lại đáy phiên này, khối lượng có nhỏ hơn hẳn không."),
    "thin_up": ("Cung đã cạn, chỉ cần ít lực mua là giá đi.", "Tăng vì vắng người bán trong phiên, chưa có cầu thật.",
                "Khối lượng có tăng khi giá đi tiếp không."),
    "thin_down": ("Bên mua tạm đứng ngoài, chưa phải cung mạnh.", "Không còn ai đỡ giá.",
                  "Khối lượng có tăng khi giá đi tiếp không."),
    "dry": ("Cung cạn dần, bên bán không còn vội.", "Cả hai bên mất quan tâm, chưa có cầu.",
            "Phiên khối lượng lớn kế tiếp nghiêng về phía nào."),
}

LEVELS = ("thấp", "trung bình", "cao")
FREE_STEPS = ("context", "structure")
LOCKED_KEYS = ("supply", "sessions", "notable", "composite", "decision", "plans", "confidence", "note")
LOCKED_LESSONS = {"supply": "3-6", "effort": "3-16", "composite": "5-14", "decision": "5-39"}

# Kết quả kiểm chứng, hiện kèm từng kiểu mua. Spring: kiểm định H10 của đúng quy tắc đang dùng (docs/h10-preregistration.md);
# cú thoát nền: docs/h8-investigation.md, docs/exit-backtest.md
SPRING_PROOF = ("Kiểm chứng chưa ủng hộ kiểu mua này. Trên 311 mã từ năm 2018, mua sau khi Spring được xác nhận chỉ hơn mua ở "
                "một phiên khác cùng vị trí trong nền 0,21 điểm % sau 20 phiên, và kém 0,52 điểm % sau 60 phiên. Dữ liệu đã "
                "xáo trộn ngẫu nhiên cũng cho mức chênh tương tự.")
LPS_PROOF = ("Cú thoát nền rất nhiễu. 55,4% vùng đi ngang quay lại biên cũ trong 30 phiên sau khi thoát; dữ liệu ngẫu nhiên "
             "cho 58,9%. Vì vậy vùng này chờ nhịp lùi giữ được, không mua ngay phiên bứt phá.")


def _dm(t: str) -> str:
    return f"{t[8:10]}/{t[5:7]}"


def _pct(x: float, d: int = 1) -> str:
    return ("+" if x > 0 else "-" if x < 0 else "") + vn_num(abs(x), d) + "%"


def _sign(x: float) -> int:
    return (x > 0) - (x < 0)


def _unique(changes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Bỏ dòng giống hệt: hai sự kiện cùng loại, cùng ngày ở hai nền chồng nhau cho ra cùng một câu."""
    return list({(c["date"], c["subject"], c["status"], c["reason"]): c for c in changes}.values())


def _plain(text: str) -> str:
    """Chi tiết điều kiện của engine -> chữ cho người mới."""
    text = re.sub(r"(?<=\d)x\b", " lần", text)
    for a, b in (("volume", "khối lượng"), ("support", "hỗ trợ"), ("resistance", "kháng cự"), ("spread", "biên độ"),
                 ("close", "đóng cửa"), ("phiên demand", "phiên có cầu"), ("trước range", "trước nền"), ("TR duy trì", "nền duy trì"), (" → ", ", sang "), ("HH–HL", "đỉnh và đáy cao dần"),
                 ("LH–LL", "đỉnh và đáy thấp dần"), ("HL trước", "đáy cao hơn trước"), ("breakout", "bứt phá"), ("Breakdown", "Phá hỗ trợ"),
                 ("breakdown", "phá hỗ trợ"), ("Initial Accumulation", "Accumulation"), ("high phiên", "đỉnh phiên"), (" < ", " dưới ")):
        text = text.replace(a, b)
    text = re.sub(r"^(Trading Range|TR)\b", "Nền", text)
    text = re.sub(r"\b(Trading Range|[Rr]ange)\b", "nền", text)
    text = re.sub(r"biên độ ([\d,]+) ATR", r"biên độ \1 lần thường ngày", text)
    text = re.sub(r"( lần), ([\d,]+) ATR", r"\1, biên độ \2 lần thường ngày", text)
    text = re.sub(r" - ([\d,]+) ATR", r" trừ \1 ATR", text)
    text = text.replace("0,5 ATR", "nửa biên độ thường ngày")
    text = re.sub(r"([\d,]+) ATR", r"\1 lần biên độ thường ngày", text)
    return re.sub(r"^0 phiên khối lượng lớn giá không giảm tương ứng, (.+)", r"Ghi nhận qua sự kiện \1", text)


def _vr(b: dict[str, Any]) -> float:
    return float(b["vr"]) if b.get("vr") is not None else 1.0


def true_range(bars: list[dict[str, Any]], i: int) -> float:
    b = bars[i]
    if i == 0:
        return float(b["h"] - b["l"])
    p = bars[i - 1]["c"]
    return float(max(b["h"], p) - min(b["l"], p))


def zigzag(bars: list[dict[str, Any]], start: int, threshold: float) -> list[dict[str, Any]]:
    """Sóng theo giá đóng cửa từ phiên `start`: đảo chiều khi giá đi ngược từ `threshold`. Đoạn cuối chưa đủ để thành
    sóng mới có `live = True`. Khối lượng của sóng không gồm phiên gốc."""
    n = len(bars)
    if n - start < 2 or threshold <= 0:
        return []
    c = [b["c"] for b in bars]
    pivots, ext, direction = [start], start, 0
    for i in range(start + 1, n):
        if direction == 0:
            if abs(c[i] - c[start]) >= threshold:
                direction, ext = _sign(c[i] - c[start]), i
        elif (c[i] - c[ext]) * direction > 0:
            ext = i
        elif (c[ext] - c[i]) * direction >= threshold:
            pivots.append(ext)
            direction, ext = -direction, i
    legs = [(a, b, False) for a, b in zip(pivots, pivots[1:] + [ext]) if b > a]
    last = legs[-1][1] if legs else start
    if last < n - 1:
        legs.append((last, n - 1, True))
    out = []
    for a, b, live in legs:
        vol = sum(bars[i]["v"] for i in range(a + 1, b + 1))
        out.append({"a": a, "b": b, "live": live, "n": b - a, "pct": round((c[b] / c[a] - 1) * 100, 1), "vol": int(vol)})
    return out


def support_visits(bars: list[dict[str, Any]], start: int, support: float) -> list[dict[str, Any]]:
    """Các đợt giá thấp nhất phiên xuống dưới hỗ trợ."""
    groups: list[list[int]] = []
    for i in range(start, len(bars)):
        if bars[i]["l"] < support:
            if groups and i - groups[-1][-1] <= VISIT_GAP:
                groups[-1].append(i)
            else:
                groups.append([i])
    return [{"a": g[0], "b": g[-1], "n": len(g), "low": min(bars[i]["l"] for i in g)} for g in groups]


def session(bars: list[dict[str, Any]], i: int, rng: dict[str, Any] | None) -> dict[str, Any]:
    """Đọc một phiên: nỗ lực (khối lượng), biên độ, vị trí đóng cửa, kết quả (quãng đường đóng cửa)."""
    b, prev = bars[i], bars[max(0, i - 1)]
    window = [true_range(bars, j) for j in range(max(0, i - SPREAD_BARS), i)]
    avg = sum(window) / len(window) if window else 0.0
    spread = b["h"] - b["l"]
    effort = _vr(b)
    move = (b["c"] - prev["c"]) / avg if avg > 0 else 0.0
    inside = rng is not None and i >= rng["i0"]
    low = bool(inside and rng and b["l"] < rng["support"])
    top = bool(inside and rng and not low and b["h"] > rng["resistance"] - TOP_SHARE * (rng["resistance"] - rng["support"]))
    size = abs(move)
    if effort >= EFFORT_HIGH and size <= RESULT_LOW:
        code = "effort"
    elif low and rng and b["c"] >= rng["support"] - RECOVER_ATR * avg:
        code = "recover"
    elif effort >= EFFORT_HIGH and size >= RESULT_HIGH:
        code = "wide_up" if move > 0 else "wide_down"
    elif effort <= EFFORT_LOW and size >= RESULT_HIGH:
        code = "thin_up" if move > 0 else "thin_down"
    elif effort <= EFFORT_LOW and size <= RESULT_LOW:
        code = "dry"
    else:
        code = "normal"
    j = min(len(bars) - 1, i + 5)
    after = None
    if j > i:
        after = {"n": j - i, "pct": round((bars[j]["c"] / b["c"] - 1) * 100, 1), "low": min(x["l"] for x in bars[i + 1:j + 1])}
    return {"code": code, "effort": round(effort, 2), "spread": round(true_range(bars, i) / avg, 2) if avg > 0 else None,
            "close_pos": round((b["c"] - b["l"]) / spread, 2) if spread > 0 else 0.5, "move": round(move, 2),
            "pct": round((b["c"] / prev["c"] - 1) * 100, 2) if prev["c"] else 0.0, "low": low, "top": top, "after": after}


def key_levels(view: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Hai mức đóng cửa làm nhận định đổi: phía trên là phiên SOS, phía dưới là mức vô hiệu của engine. Mức chờ Spring hay
    ST của engine là điều kiện nhiều phần (thủng rồi lấy lại), không phải một mức đóng cửa nên không đưa vào đây."""
    out: dict[str, dict[str, Any]] = {}
    for x in view["levels"]:
        if x.get("price") is None or x["type"] in out:
            continue
        if x["type"] == "confirm" and x["label"].startswith("SOS"):
            out["confirm"] = {"price": x["price"], "text": "Phiên bứt phá SOS"}
        elif x["type"] == "invalidate":
            out["invalidate"] = {"price": x["price"], "text": INVALID_TEXT.get(x["label"], x["label"].split(":")[0])}
    return out


def _step(sid: str, title: str, lean: int, answer: str, note: str, conclusion: str, lesson: str) -> dict[str, Any]:
    return {"id": sid, "title": title, "lean": lean, "answer": answer, "note": note, "conclusion": conclusion, "lesson": lesson}


def _met(h: dict[str, Any] | None) -> tuple[int, int]:
    conds = (h or {}).get("conditions") or []
    return sum(1 for c in conds if c["met"]), len(conds)


def _cond(h: dict[str, Any] | None, key: str) -> dict[str, Any]:
    return next((c for c in (h or {}).get("conditions") or [] if c["key"] == key), {"met": False, "detail": "chưa thấy"})


def _event_answer(kind: str, b: dict[str, Any]) -> str:
    vr, pos = _vr(b), (b["c"] - b["l"]) / (b["h"] - b["l"]) if b["h"] > b["l"] else 0.5
    vol = f"Khối lượng {vn_num(vr)} lần trung bình"
    if kind == "PS":
        return f"{vol}. Có lực đỡ đầu tiên, chưa đủ để dừng đà giảm."
    if kind == "SC":
        return f"{vol}, đóng cửa {'cách xa đáy phiên' if pos >= 0.5 else 'còn gần đáy phiên'}. Cung lớn đã gặp cầu. Đây chưa phải xác nhận đáy."
    if kind == "AR":
        return f"Bật lên tới {vn_num(b['h'])}. Trần của nền bắt đầu hình thành, cung không còn áp đảo."
    if kind == "ST":
        return f"{vol}. {'Cung ít hơn mức thường ngày.' if vr < 1 else 'Vẫn còn nhiều người bán ở vùng đáy.'}"
    if kind in ("Spring", "Test"):
        text = f"Xuống {vn_num(b['l'])} rồi đóng cửa {vn_num(b['c'])}. {vol}"
        return text + (", cung đã vơi." if vr < 1 else ", tức vẫn có người bán. Bài kiểm tra đẹp cần khối lượng cạn.")
    if kind.startswith("SOS"):
        return f"Đóng cửa {vn_num(b['c'])}. {vol}, {'cầu đẩy được giá đi xa.' if vr >= 1 else 'khối lượng chưa thuyết phục.'}"
    if kind == "LPS":
        return f"Lùi về {vn_num(b['l'])}. {vol}, {'nhịp lùi nhẹ.' if vr < 1 else 'nhịp lùi còn gặp nhiều người bán.'}"
    if kind in ("BC", "PSY"):
        return f"{vol}, đóng cửa {'gần đỉnh phiên' if pos >= 0.67 else 'cách xa đỉnh phiên'}. Cầu lớn đã gặp cung. Đây chưa phải xác nhận đỉnh."
    if kind == "AR(d)":
        return f"Lùi về {vn_num(b['l'])}. Đáy của nền bắt đầu hình thành, cầu không còn áp đảo."
    if kind == "ST(d)":
        return f"{vol}. {'Cầu yếu hơn mức thường ngày.' if vr < 1 else 'Vẫn còn nhiều người mua ở vùng đỉnh.'}"
    if kind in ("UT", "UTAD"):
        return f"Lên {vn_num(b['h'])} rồi đóng cửa {vn_num(b['c'])}. {vol}, giá không giữ được phía trên nền."
    if kind.startswith("SOW"):
        return f"Đóng cửa {vn_num(b['c'])}. {vol}, cung đẩy được giá xuống."
    if kind == "LPSY":
        return f"Hồi tới {vn_num(b['h'])}. {vol}, chưa vượt được cung."
    return f"{vol}."


BASE_NAMES = {"Accumulation": "Tích lũy", "Re-accumulation": "Tái tích lũy", "Distribution": "Phân phối", "Re-distribution": "Tái phân phối"}
EXIT_TEXT = {"up": "thoát lên", "down": "thoát xuống"}


def base_name(r: dict[str, Any]) -> tuple[str, str, int]:
    """(tên, giải thích, phía) của một nền đã kết thúc. Tích lũy thất bại: phía cầu từng có đủ dấu hiệu để đang hình thành
    rồi bị bác bỏ, và không có cấu trúc phía cung nào thay thế; phân phối thất bại thì ngược lại."""
    out, s, reached = r.get("exit"), r.get("structure"), ("developing", "confirmed")
    dem, sup = r.get("lost_demand"), r.get("lost_supply")
    dem = dem if dem and dem["reached"] in reached else None
    sup = sup if sup and sup["reached"] in reached else None
    way = EXIT_TEXT.get(out or "", "chưa rõ hướng thoát")
    if s:
        side = -1 if s["type"] in ("Distribution", "Re-distribution") else 1
        why = f"{s['type']}, {way}" + ("" if s["status"] == "confirmed" else ", chưa được xác nhận đủ")
        if side < 0 and out == "down" and dem:
            why += f". Từng có dấu hiệu {BASE_NAMES[dem['type']].lower()} nhưng không giữ được"
        elif side > 0 and out == "up" and sup:
            why += f". Từng có dấu hiệu {BASE_NAMES[sup['type']].lower()} nhưng cầu lấy lại được"
        return BASE_NAMES[s["type"]], why, side
    if out == "down" and dem:
        return f"{BASE_NAMES[dem['type']]} thất bại", "Có dấu hiệu gom hàng nhưng giá thoát xuống", -1
    if out == "up" and dem and dem["reached"] == "confirmed":
        return f"{BASE_NAMES[dem['type']]} thất bại", "Đã thoát lên nhưng không giữ được", -1
    if out == "up" and sup:
        return f"{BASE_NAMES[sup['type']]} thất bại", "Có dấu hiệu xả hàng nhưng giá thoát lên", 1
    return "Nền chưa rõ loại", f"Chưa đủ bằng chứng gọi tên, {way}", 0


def _split_leg(bars: list[dict[str, Any]], i0: int, i1: int) -> list[tuple[int, int]]:
    """Nhịp giữa hai nền có đỉnh hoặc đáy lớn ở giữa thì tách làm hai: chỉ nhìn hai đầu sẽ mất cả nhịp tăng lẫn nhịp giảm."""
    c = lambda i: bars[i]["c"]   # noqa: E731
    for pick, way in ((max, 1), (min, -1)):
        j = pick(range(i0, i1 + 1), key=c)
        if i0 < j < i1 and min(way * (c(j) / c(i0) - 1), way * (1 - c(i1) / c(j))) * 100 >= LEG_SPLIT_PCT:
            return [(i0, j), (j, i1)]
    return [(i0, i1)]


def _history(view: dict[str, Any], rng: dict[str, Any] | None) -> dict[str, Any] | None:
    """Chu kỳ trước đó: các nền đã qua, nhịp giá giữa chúng và xu hướng lớn nối các nền. Nền hiện tại chỉ ghi là nền hiện
    tại, tên của nó thuộc bước Cấu trúc. Nhãn là nhãn đánh giá lại bằng dữ liệu tới phiên cuối của view."""
    bars, n = view["bars"], len(view["bars"])
    past = [r for r in sorted(view["ranges"], key=lambda r: r["i0"]) if r["support"] and r["resistance"] and (rng is None or r["i1"] < rng["i0"])]
    if not past:
        return None
    end = rng["i0"] if rng else n - 1
    mids = [(r["support"] + r["resistance"]) / 2 for r in [*past, *([rng] if rng else [])]] + ([] if rng else [bars[-1]["c"]])
    steps = [_sign(b / a - 1) if abs(b / a - 1) >= BASE_STEP else 0 for a, b in zip(mids, mids[1:])]
    way, first = steps[-1], len(steps) - 1
    while way and first > 0 and steps[first - 1] == way:
        first -= 1
    high, low = (lambda i: bars[i]["h"]), (lambda i: bars[i]["l"])
    top = None
    if way:
        # Đầu đợt: đỉnh (đáy) từ cuối nền liền trước đợt tới nền thứ hai của đợt, vì đỉnh thật thường nằm trước nền đầu tiên
        span = range(past[first - 1]["i1"] if first else past[first]["i0"], (past[first + 1]["i0"] if first + 1 < len(past) else end) + 1)
        top = max(span, key=high) if way < 0 else min(span, key=low)
        # Giá đã trả lại quá nửa đợt đó: đợt cũ đã xong, tính từ cực trị ngược lại
        turn = min(range(top, end + 1), key=low) if way < 0 else max(range(top, end + 1), key=high)
        a, b = (high(top), low(turn)) if way < 0 else (low(top), high(turn))
        if turn < end and a != b and (bars[end]["c"] - b) / (a - b) >= 0.5:
            way, top = -way, turn
    trend: dict[str, Any] = {"way": 0, "i": None, "from": None, "name": "Đi ngang nhiều nền",
                             "text": "Các nền gần đây nằm quanh cùng một vùng giá, chưa có xu hướng lớn rõ ràng."}
    if top is not None:
        start = high(top) if way < 0 else low(top)
        pct, length = round((bars[end]["c"] / start - 1) * 100, 1), end - top
        inner = [r for r in past if r["i1"] - top > top - r["i0"]]      # nền nằm phần lớn sau đầu đợt, kể cả nền chứa chính đỉnh đó
        same = sum(r.get("exit") == ("down" if way < 0 else "up") for r in inner)
        long = length >= LONG_TREND_BARS.get(view["timeframe"], 60) and (bool(inner) or abs(pct) >= LONG_TREND_PCT)
        what, out = ("giảm", "xuống") if way < 0 else ("tăng", "lên")
        text = (f"Từ {'đỉnh' if way < 0 else 'đáy'} {vn_num(start)} ngày {_dm(bars[top]['t'])}/{bars[top]['t'][:4]}, giá {what} {vn_num(abs(pct), 1)}% "
                f"trong {length} phiên{' cho tới khi vào nền hiện tại' if rng else ''}.")
        if len(inner) == 1:
            text += f" Giữa đường có một nền đi ngang, rồi giá {'thoát ' + out if same else 'thoát ngược hướng'}."
        elif inner:
            text += f" Giữa đường có {len(inner)} nền đi ngang, " + (f"cả {same} đều thoát {out}." if same == len(inner) else f"{same} nền thoát {out}.")
        trend = {"way": way, "i": top, "from": start, "text": text,
                 "name": f"{'Markdown' if way < 0 else 'Markup'} kéo dài" if long else f"Nhịp {what}"}
        first = max((k for k, r in enumerate(past) if r["i0"] <= top), default=0)
    past = past[max(min(first, len(past) - HISTORY_BASES), len(past) - HISTORY_MAX, 0):]
    rows: list[dict[str, Any]] = []

    def legs(i0: int, i1: int, live: bool) -> None:
        if i1 <= i0:
            return
        for a, b in _split_leg(bars, i0, i1):
            pct = round((bars[b]["c"] / bars[a]["c"] - 1) * 100, 1)
            if b - a < LEG_MIN_BARS and abs(pct) < LEG_MIN_PCT:
                continue
            side = _sign(pct) if abs(pct) >= LEG_FLAT_PCT else 0
            named = any(g["i1"] > a and g["i0"] <= b and g["kind"].startswith("up" if side > 0 else "down") for g in view.get("stage_segments") or [])
            name = "Giằng co" if not side else ("Markup" if side > 0 else "Markdown") if named else "Nhịp tăng" if side > 0 else "Nhịp giảm"
            rows.append({"kind": "leg", "name": name, "why": None, "side": side, "i0": a, "i1": b, "n": b - a, "pct": pct,
                         "live": live and b == i1, "support": None, "resistance": None})

    for k, r in enumerate(past):
        name, why, side = base_name(r)
        rows.append({"kind": "base", "name": name, "why": why, "side": side, "i0": r["i0"], "i1": r["i1"], "n": r["i1"] - r["i0"] + 1,
                     "pct": None, "live": False, "support": r["support"], "resistance": r["resistance"]})
        legs(r["i1"], past[k + 1]["i0"] if k + 1 < len(past) else end, rng is None and k + 1 == len(past))
    if rng:
        rows.append({"kind": "base", "name": "Nền hiện tại", "why": "Đọc ở bước Cấu trúc", "side": 0, "i0": rng["i0"], "i1": rng["i1"],
                     "n": rng["i1"] - rng["i0"] + 1, "pct": None, "live": True, "support": rng["support"], "resistance": rng["resistance"]})
    off = max(0, past[0]["i0"] - 10)
    for x in rows:
        x["from"], x["to"] = bars[x["i0"]]["t"], bars[x["i1"]]["t"]
        x["i0"], x["i1"] = x["i0"] - off, x["i1"] - off
    if trend["i"] is not None:
        trend["i"] = trend["i"] - off if trend["i"] >= off else None
    return {"bars": [[b["t"], b["c"]] for b in bars[off:]], "rows": rows, "trend": trend}


def _context(view: dict[str, Any], market: dict[str, Any] | None, rng: dict[str, Any] | None, off: int) -> tuple[dict[str, Any], dict[str, Any]]:
    bars = view["bars"]
    anchor = rng["i0"] if rng else len(bars) - 1
    prior = round((bars[anchor]["c"] / bars[off]["c"] - 1) * 100, 1) if anchor > off else None
    text = (rng or {}).get("context") or ""
    before = 1 if "tăng" in text else -1 if "giảm" in text else 0
    if rng is None:
        before = {"Markup": 1, "Markdown": -1}.get(view["stage"].get("stage") or "", 0)
    history = _history(view, rng)
    big = history["trend"] if history else None
    before = before or (big["way"] if big else 0)
    done = [x for x in history["rows"] if x["kind"] == "base" and not x["live"]] if history else []
    m = market or {}
    trend = {"uptrend": 1, "downtrend": -1}.get(m.get("trend") or "", 0)
    rs = (m.get("rs") or {}).get("rs_change_60d_pct")
    strong = 0 if rs is None else 1 if rs >= RS_STRONG else -1 if rs <= -RS_STRONG else 0
    lean = _sign(before + trend + strong)
    div = m.get("divergence") or {}
    close, slow = m.get("index_close"), m.get("sma_slow")
    ctx = {"history": history, "range_context": text or None, "prior_pct": prior, "prior_bars": anchor - off, "benchmark": m.get("benchmark"),
           "trend": m.get("trend"), "index_close": close,
           "index_vs_sma_pct": round((close / slow - 1) * 100, 1) if close and slow else None,
           "index_60d_pct": m.get("return_60d_pct"), "rs_60d_pct": rs,
           "divergence": {k: div.get(k) for k in ("index_recent_low", "index_prior_low", "stock_recent_low", "stock_prior_low")}
           if div.get("bullish_divergence") else None,
           "text": ("Nền xuất hiện sau một nhịp giảm nên có hai cách hiểu chính: Accumulation, tức đang gom để tăng, hoặc "
                    "Re-distribution, tức nghỉ giữa đường giảm." if rng and before < 0 else
                    "Nền xuất hiện sau một nhịp tăng nên có hai cách hiểu chính: Re-accumulation, tức nghỉ để tăng tiếp, hoặc "
                    "Distribution, tức đang chuyển hàng cho người mua sau." if rng and before > 0 else
                    "Trước nền không có xu hướng rõ, nên hướng thoát khỏi nền càng khó đoán." if rng else
                    "Mã chưa có nền đi ngang hiện tại. Đọc xu hướng trước, chờ nền mới hình thành rồi mới tìm sự kiện.")}
    market_text = {1: "chỉ số chung đang tăng", -1: "chỉ số chung đang giảm"}.get(trend, "chỉ số chung chưa rõ hướng" if market else "chưa có dữ liệu chỉ số")
    rs_text = {1: "Mã khỏe hơn chỉ số trong 60 phiên.", -1: "Mã yếu hơn chỉ số trong 60 phiên."}.get(strong, "Mã đi gần như chỉ số.") if rs is not None else ""
    before_text = {1: "sau nhịp tăng", -1: "sau nhịp giảm"}.get(before, "chưa rõ xu hướng trước đó")
    if big:
        answer, before_text = big["name"], f"nền trước là {done[-1]['name'].lower()}" if done[-1]["side"] else "nền trước chưa rõ loại"
    else:
        answer = {1: "Sau nhịp tăng", -1: "Sau nhịp giảm"}.get(before, "Chưa rõ xu hướng")
    line = f"{before_text[0].upper()}{before_text[1:]}, {market_text}"
    return ctx, _step("context", "Bối cảnh", lean, answer, line, f"{line}. {rs_text}".strip(), "4-17")


def _structure(view: dict[str, Any], rng: dict[str, Any] | None, off: int, side: str | None) -> tuple[dict[str, Any], dict[str, Any]]:
    bars, stage = view["bars"], view["stage"]
    start = max(off, rng["i0"] - 20) if rng else off
    rows, seen = [], set()
    for e in sorted(view["chart_events"], key=lambda x: x["i"]):
        if e["i"] < start or e["status"] == "rejected" or e["kind"] not in QUESTIONS or (e["kind"], e["i"]) in seen:
            continue
        seen.add((e["kind"], e["i"]))
        q, lesson = QUESTIONS[e["kind"]]
        rows.append({"kind": e["kind"], "date": e["t"], "i": e["i"] - off, "above": e["above"], "status": e["status"], "question": q,
                     "answer": _event_answer(e["kind"], bars[e["i"]]), "lesson": lesson})
    recent = rows[-9:]
    kinds = {r["kind"].split(" ")[0] for r in rows}
    if rng and side != "distribution":
        last_failed = next((c for c in view["revision_changes"] if c["subject"].startswith("SOS") and c["status"] == "rejected"
                            and c["date"] >= bars[rng["i0"]]["t"]), None)
        for kind in ("Spring", "SOS", "LPS"):
            if kind in kinds:
                continue
            text = PENDING_ANSWERS[kind]
            if kind == "SOS" and last_failed:
                text = f"Chưa. {last_failed['subject']} từng được ghi nhận nhưng bị bác bỏ ngày {_dm(last_failed['date'])}."
            recent.append({"kind": kind, "date": None, "i": None, "above": kind == "SOS", "status": "pending",
                           "question": QUESTIONS[kind][0], "answer": text, "lesson": QUESTIONS[kind][1]})
    signal = next((r for r in reversed(rows) if r["status"] == "confirmed" and r["kind"].split(" ")[0] in ACC_KINDS + DIST_KINDS), None)
    trend = {"Markup": 1, "Markdown": -1}.get(stage.get("stage") or "", 0) if not rng else 0
    lean = trend or (0 if signal is None else 1 if signal["kind"].split(" ")[0] in ACC_KINDS else -1)
    phase = view["phase"]["title"] if rng else stage["title"]
    note = f"{rng['i1'] - rng['i0'] + 1} phiên trong {vn_num(rng['support'])}–{vn_num(rng['resistance'])}" if rng else "Chưa có nền hiện tại"
    if signal:
        concl = (f"Sự kiện đã xác nhận gần nhất là {signal['kind']} ngày {_dm(signal['date'])}, "
                 f"thuộc phía {'cầu' if signal['kind'].split(' ')[0] in ACC_KINDS else 'cung'}.")
    else:
        concl = "Chưa có sự kiện quyết định nào được xác nhận ở vùng này."
    if rng and side != "distribution" and "SOS" not in kinds:
        concl += " Còn thiếu SOS."
    target = view.get("target_down") if side == "distribution" else view.get("target")
    cause = None if not rng else {
        "bars": rng["i1"] - rng["i0"] + 1, "direction": "down" if side == "distribution" else "up",
        "columns": (target or {}).get("columns"), "conservative": (target or {}).get("conservative"),
        "aggressive": (target or {}).get("aggressive"), "provisional": (target or {}).get("provisional"), "reached": (target or {}).get("reached")}
    lesson = signal["lesson"] if signal and signal["lesson"] else "5-6"
    return {"events": recent, "cause": cause}, _step("structure", "Cấu trúc", lean, phase, note, concl, lesson)


def _supply(view: dict[str, Any], rng: dict[str, Any] | None, off: int, atr: float) -> tuple[dict[str, Any], dict[str, Any]]:
    bars = view["bars"]
    waves = zigzag(bars, rng["i0"] if rng else off, WAVE_ATR * atr)
    first = next((e["i"] for e in sorted(view["chart_events"], key=lambda x: x["i"])
                  if rng and e["i"] >= rng["i0"] and e["kind"] in ("SC", "AR") and e["status"] != "rejected"), rng["i0"] if rng else off)
    visits = support_visits(bars, first, rng["support"]) if rng else []
    ups, downs = [w for w in waves if w["pct"] > 0], [w for w in waves if w["pct"] < 0]
    eff = lambda w: abs(w["pct"]) / w["vol"] if w["vol"] else 0.0   # noqa: E731
    score = 0
    reads: list[str] = []
    if ups and downs:
        u, d = ups[-1], downs[-1]
        ratio = eff(u) / eff(d) if eff(d) else 0.0
        score += 1 if ratio >= EFFICIENCY else -1 if ratio <= 1 / EFFICIENCY else 0
        reads.append(f"Đoạn lên gần nhất ({_dm(bars[u['a']]['t'])}–{_dm(bars[u['b']]['t'])}) dùng {vn_num(u['vol'] / 1e6, 1)} triệu cổ phiếu cho {_pct(u['pct'])}. "
                     f"Đoạn xuống gần nhất dùng {vn_num(d['vol'] / 1e6, 1)} triệu cho {_pct(d['pct'])}.")
        if len(ups) > 1 and ups[-2]["vol"]:
            p = ups[-2]
            reads.append(f"So với đoạn lên trước đó: khối lượng bằng {vn_num(u['vol'] / p['vol'], 1)} lần, giá đi được {_pct(u['pct'])} so với {_pct(p['pct'])}.")
    if visits:
        held = visits[-1]["low"] >= min(v["low"] for v in visits) - LOW_TOLERANCE_ATR * atr and bars[-1]["c"] >= rng["support"]  # type: ignore[index]
        if len(visits) > 1:
            score += 1 if held else -1
        reads.append(f"Có {len(visits)} đợt giá thủng hỗ trợ {vn_num(rng['support'])}, số phiên thủng lần lượt là "    # type: ignore[index]
                     f"{', '.join(str(v['n']) for v in visits)}. Đáy từng đợt: {'; '.join(vn_num(v['low']) for v in visits)}.")
    elif rng:
        reads.append(f"Từ khi vào nền, giá chưa thủng hỗ trợ {vn_num(rng['support'])}.")
    lean = _sign(score)
    longer = len(visits) > 1 and visits[-1]["n"] > visits[0]["n"]
    demand = ("Khối lượng lớn mà đáy không thấp hơn: hàng bán ra đang được mua hết." if visits else
              "Đoạn lên đi xa với ít khối lượng: bên bán đã thưa.")
    supply = ("Những đợt sau thủng hỗ trợ lâu hơn: bên bán vẫn còn hàng." if longer else
              "Đoạn lên tốn nhiều khối lượng mà giá đi ngắn: cung phía trên còn dày.")
    last = ups[-1] if ups else None
    note = f"Đoạn lên gần nhất {_pct(last['pct'])} với {vn_num(last['vol'] / 1e6, 1)} triệu" if last else "Chưa có đoạn lên nào"
    concl = {1: "Bên mua đi được xa hơn trên cùng lượng khối lượng, hoặc giữ được đáy.",
             0: ("Cung được hấp thụ nhưng chưa cạn. " if visits else "Hai phía đang ngang sức. ")
                + "Cần một sóng lên đi xa hơn với ít khối lượng hơn.",
             -1: "Bên bán tốn ít sức hơn. Cần thấy sóng xuống ngắn lại và khối lượng bán giảm."}[lean]
    shift = lambda xs: [{**x, "a": x["a"] - off, "b": x["b"] - off} for x in xs]   # noqa: E731
    return ({"waves": shift(waves), "visits": shift(visits), "reads": reads, "if_demand": demand, "if_supply": supply},
            _step("supply", "Cung cầu", lean, {1: "Cầu tốn ít sức hơn", 0: "Chưa bên nào thắng", -1: "Cung tốn ít sức hơn"}[lean], note, concl,
                  {1: "3-6", 0: "3-6", -1: "3-7"}[lean]))


def _effort(view: dict[str, Any], rng: dict[str, Any] | None, off: int) -> tuple[list[dict[str, Any]], list[int], dict[str, Any]]:
    bars = view["bars"]
    rows = [session(bars, i, rng) for i in range(off, len(bars))]
    window = rows[-VSA_WINDOW:]
    big = [s for s in window if s["effort"] >= EFFORT_HIGH]
    lean = _sign(sum({"wide_up": 1, "recover": 1, "wide_down": -1}.get(s["code"], 0) for s in big))
    event_i = {e["i"] - off for e in view["chart_events"] if e["status"] == "confirmed" and e["kind"] in QUESTIONS}
    lo = max(1, len(rows) - NOTABLE_WINDOW)
    notable = [i for i in range(lo, len(rows)) if rows[i]["effort"] >= EFFORT_HIGH or i in event_i][-NOTABLE_MAX:]
    if len(rows) - 1 not in notable:
        notable.append(len(rows) - 1)
    k = next((i for i in range(len(rows) - 1, len(rows) - 1 - len(window), -1) if rows[i]["effort"] >= EFFORT_HIGH), None)
    if k is None:
        answer, note = "Chưa có nỗ lực lớn", f"{len(window)} phiên gần nhất khối lượng bình thường"
        concl = "Không phiên nào gần đây có khối lượng lớn. Chờ phiên khối lượng lớn kế tiếp xem nghiêng về phía nào."
    else:
        s, day = rows[k], _dm(bars[off + k]["t"])
        answer = {1: "Nỗ lực mua ra kết quả", 0: "Nỗ lực chưa ra kết quả", -1: "Nỗ lực bán ra kết quả"}[lean]
        note = f"{day}: khối lượng {vn_num(s['effort'])} lần, giá {_pct(s['pct'], 2)}"
        n = sum(1 for x in big if x["code"] == "effort")
        concl = {1: f"Trong {len(window)} phiên gần nhất, các phiên khối lượng lớn nghiêng về phía mua.",
                 -1: f"Trong {len(window)} phiên gần nhất, các phiên khối lượng lớn nghiêng về phía bán.",
                 0: (f"{n} trong {len(window)} phiên gần nhất có khối lượng lớn mà giá gần như đứng yên. Chưa biết là hấp thụ hay bị chặn."
                     if n else "Các phiên khối lượng lớn gần đây chưa nghiêng hẳn về bên nào.")}[lean]
    return rows, notable, _step("effort", "Nỗ lực và kết quả", lean, answer, note, concl, "3-16")


def _composite(view: dict[str, Any], rng: dict[str, Any] | None, off: int, supply: dict[str, Any], rows: list[dict[str, Any]],
               side: str | None) -> tuple[dict[str, Any], dict[str, Any]]:
    bars, stage = view["bars"], view["stage"]
    acc, dist = stage.get("accumulation"), stage.get("distribution")
    phase = phase_of(view, side)
    waves = supply["waves"]
    ups, downs = [w for w in waves if w["pct"] > 0], [w for w in waves if w["pct"] < 0]
    if rng is None:
        text = composite_man(view, side, phase)
        return ({"text": text, "phase": phase, "buying": [], "selling": []},
                _step("composite", "Composite Man", 0, "Chưa có nền để đọc", "Cần một vùng đi ngang",
                      "Không có nền thì chưa có dấu vết gom hay xả để đối chiếu.", "2-1"))
    trace = lambda met, label, detail: {"met": bool(met), "label": label, "detail": detail}   # noqa: E731
    visits = supply["visits"]
    absorb = _cond(acc, "absorption")
    test = next((e for e in sorted(view["chart_events"], key=lambda x: -x["i"])
                 if e["i"] >= rng["i0"] and e["kind"] in ("Test", "ST") and e["status"] == "confirmed"), None)
    easy = ups and downs and ups[-1]["vol"] and downs[-1]["vol"] and abs(ups[-1]["pct"]) / ups[-1]["vol"] >= abs(downs[-1]["pct"]) / downs[-1]["vol"]
    buying = [
        trace(visits and bars[-1]["c"] >= rng["support"], "Hàng bán ra ở đáy được mua lại",
              f"{len(visits)} đợt thủng hỗ trợ, giá hiện ở {'trên' if bars[-1]['c'] >= rng['support'] else 'dưới'} hỗ trợ" if visits else "Chưa có đợt nào thủng hỗ trợ"),
        trace(absorb["met"], "Khối lượng lớn mà giá không giảm tương ứng", _plain(absorb["detail"])),
        trace(test and _vr(bars[test["i"]]) < 1, "Thử lại đáy thì khối lượng cạn",
              f"{test['kind']} {_dm(test['t'])}: khối lượng {vn_num(_vr(bars[test['i']]))} lần trung bình" if test else "Chưa có phiên thử lại đáy được xác nhận"),
        trace(easy, "Giá rời đáy dễ dàng", f"{vn_num(ups[-1]['vol'] / 1e6, 1)} triệu cổ phiếu đổi được {_pct(ups[-1]['pct'])}" if ups else "Chưa có đoạn lên nào"),
    ]
    capped = next((i for i in range(len(rows) - 1, -1, -1) if rows[i]["top"] and rows[i]["effort"] >= EFFORT_HIGH and rows[i]["close_pos"] <= CLOSE_LOW), None)
    failed = next((c for c in view["revision_changes"] if c["subject"].startswith("SOS") and c["status"] == "rejected" and c["date"] >= bars[rng["i0"]]["t"]), None)
    sow = next((e for e in sorted(view["chart_events"], key=lambda x: -x["i"])
                if e["i"] >= rng["i0"] and e["kind"].startswith("SOW") and e["status"] == "confirmed"), None)
    weaker = len(ups) > 1 and ups[-1]["pct"] < ups[-2]["pct"]
    selling = [
        trace(weaker, "Nhịp tăng yếu dần", f"Đoạn lên trước {_pct(ups[-2]['pct'])}, đoạn gần nhất {_pct(ups[-1]['pct'])}" if len(ups) > 1 else "Chưa đủ hai đoạn lên để so"),
        trace(capped is not None, "Lên gần trần thì bị bán lại",
              f"{_dm(bars[off + capped]['t'])}: khối lượng {vn_num(rows[capped]['effort'])} lần, đóng cửa gần đáy phiên" if capped is not None else "Chưa có phiên nào như vậy trong nền"),
        trace(failed, "Bứt phá không giữ được", f"{failed['subject']} bị bác bỏ ngày {_dm(failed['date'])}" if failed else "Chưa có SOS nào bị bác bỏ"),
        trace(sow, "Phá hỗ trợ và hồi yếu", f"SOW ngày {_dm(sow['t'])}" if sow else "Chưa có phiên SOW được xác nhận"),
    ]
    nb, ns = sum(t["met"] for t in buying), sum(t["met"] for t in selling)
    lean = 1 if nb - ns >= 2 else -1 if ns - nb >= 2 else 0
    marks = [i for i in (capped, next((i for i, b in enumerate(bars[off:]) if failed and _dm(b["t"]) in failed["subject"] and b["t"][:4] in failed["subject"]), None)) if i is not None]
    levels = key_levels(view)
    where = " và ở ".join(vn_num(levels[t]["price"]) for t in ("confirm", "invalidate") if t in levels)
    tail = f" Bằng chứng phân định là phản ứng của giá ở {where}." if where else ""
    return ({"text": composite_man(view, side, phase), "phase": phase, "buying": buying, "selling": selling, "sell_marks": sorted(set(marks))},
            _step("composite", "Composite Man", lean, {1: "Giống đang gom hơn", 0: "Hai vai đều hợp lý", -1: "Giống đang xả hơn"}[lean],
                  f"Dấu vết gom {nb} trên {len(buying)}, xả {ns} trên {len(selling)}",
                  {1: "Dấu vết khớp với bên gom nhiều hơn.", 0: "Dấu vết chưa phân định được hai vai.", -1: "Dấu vết khớp với bên xả nhiều hơn."}[lean] + tail,
                  "6-14" if side == "distribution" else "5-14"))


def build_plans(view: dict[str, Any], rng: dict[str, Any] | None, atr: float, trend: str | None, exchange: str,
                *, index: bool = False) -> dict[str, Any]:
    """Vùng mua, cắt lỗ của hệ thống theo hai kiểu vào lệnh trong nền. Không có nền, khung tuần, hay bằng chứng nghiêng về
    phía cung thì không đưa mức nào, kèm lý do."""
    none = lambda why: {"items": [], "reason": why}   # noqa: E731
    if index:
        return none("Đây là chỉ số, không phải cổ phiếu mua được. Hệ thống chỉ tính vùng mua cho cổ phiếu.")
    if view["timeframe"] != "1D":
        return none("Quy tắc vùng mua chỉ viết cho khung ngày.")
    if rng is None or atr <= 0:
        return none("Mã chưa có nền đi ngang hiện tại. Quy tắc của hệ thống chỉ tính vùng mua từ hỗ trợ, kháng cự của nền.")
    if (view["stage"].get("accumulation") or {}).get("level") == "rejected":
        why = view["stage"]["accumulation"].get("reason")
        return none("Giả thuyết tích lũy ở nền này đã bị bác bỏ" + (f" ({_plain(why)})" if why else "") + ". Hệ thống không đưa vùng mua, kể cả khi nhiều điều kiện từng đạt.")
    acc, dist = _met(view["stage"].get("accumulation")), _met(view["stage"].get("distribution"))
    if not acc[1]:
        return none("Hệ thống chưa đủ bằng chứng để xét giả thuyết tích lũy ở nền này nên không đưa vùng mua.") if not dist[1] else \
            none(f"Nền này đang được đọc theo phía cung ({dist[0]} trên {dist[1]} điều kiện). Hệ thống không đưa vùng mua.")
    if dist[0] > acc[0]:
        return none(f"Phía cung đạt {dist[0]} trên {dist[1]} điều kiện, phía cầu {acc[0]} trên {acc[1]}. Hệ thống không đưa vùng mua khi bằng chứng nghiêng về phía cung.")
    bars, close = view["bars"], view["bars"][-1]["c"]
    s, r = rng["support"], rng["resistance"]
    up, down = (lambda x: round_to_tick(x, exchange, "up")), (lambda x: round_to_tick(x, exchange, "down"))
    evs = [e for e in sorted(view["chart_events"], key=lambda x: x["i"]) if e["i"] >= rng["i0"] and e["status"] != "rejected"]
    last = lambda *k: next((e for e in reversed(evs) if e["kind"] in k), None)   # noqa: E731
    market = {"met": trend not in (None, "downtrend"), "text": "Chỉ số chung không trong xu hướng giảm"}
    spring, test, sos, lps = last("Spring"), last("Test"), last("SOS"), last("LPS")
    test = test if spring and test and test["i"] > spring["i"] else None        # Test phải sau Spring, LPS phải sau SOS
    lps = lps if sos and lps and lps["i"] > sos["i"] else None
    items = []
    if spring:
        low = bars[spring["i"]]["l"]
        cut = low - 0.5 * atr
        a, b, stop = up(s), down(s + atr), down(cut)
        ok_test = test is not None and _vr(bars[test["i"]]) < 1
        conds = [{"met": spring["status"] == "confirmed", "text": f"Spring {_dm(spring['t'])} được xác nhận"},
                 {"met": close >= s, "text": f"Giá đóng cửa từ hỗ trợ {vn_num(s)} trở lên. Phiên cuối là {vn_num(close)}"},
                 {"met": ok_test, "text": "Test có khối lượng dưới trung bình. " + (f"Test {_dm(test['t'])} là {vn_num(_vr(bars[test['i']]))} lần" if test else f"Chưa có Test sau Spring {_dm(spring['t'])}")}, market]
        status = "in" if a <= close <= b else "above" if close > b else "below"
        items.append({"id": "spring", "name": "Mua ở Spring", "when": "sớm, pha C", "from": a, "to": b, "stop": stop, "status": status,
                      "zone_text": f"Bắt đầu từ hỗ trợ {vn_num(s)} và rộng một ATR ({vn_num(atr)}), tức biên độ dao động thường ngày. Giá thủng hỗ trợ rồi được kéo lại nghĩa là lực bán ở đáy đã bị hấp thụ. Trên {vn_num(b)} thì điểm cắt lỗ xa dần.",
                      "stop_text": f"Đáy Spring là {vn_num(low)}. Lùi thêm nửa ATR để tránh nhiễu ra mốc {vn_num(cut)}, bước giá ngay dưới là {vn_num(stop)}. Đóng cửa dưới mốc đó thì cú rũ bỏ đã thất bại và lý do mua không còn.",
                      "conditions": conds, "proof": SPRING_PROOF})
    a, b, stop = up(r - 0.5 * atr), down(r + 0.5 * atr), down(r - atr)
    confirm = key_levels(view).get("confirm", {}).get("price")
    ok_lps = lps is not None and sos is not None and _vr(bars[lps["i"]]) < _vr(bars[sos["i"]])
    status = "wait" if sos is None else "in" if a <= close <= b else "above" if close > b else "below"
    items.append({"id": "lps", "name": "Mua ở LPS", "when": "muộn hơn, pha D", "from": a, "to": b, "stop": stop, "status": status,
                  "zone_text": f"Quanh kháng cự {vn_num(r)}, mỗi phía nửa ATR. Sau phiên bứt phá SOS, giá lùi về kiểm tra trần cũ với khối lượng cạn thì trần đã thành sàn. Vào muộn và giá cao hơn, đổi lại có thêm bằng chứng.",
                  "stop_text": f"Một ATR dưới kháng cự là {vn_num(r - atr)}, bước giá ngay dưới là {vn_num(stop)}. Đóng cửa dưới mức này nghĩa là giá đã rơi lại vào nền và cú bứt phá thất bại.",
                  "conditions": [{"met": sos is not None and sos["status"] == "confirmed", "text": f"SOS {_dm(sos['t'])} được xác nhận" if sos else "Phiên SOS" + (f": đóng cửa trên {vn_num(confirm)} với khối lượng lớn" if confirm else "")},
                                 {"met": ok_lps, "text": "Nhịp lùi về vùng có khối lượng thấp hơn phiên SOS"}, market], "proof": LPS_PROOF})
    out = [{**i, "stop_pct": round((i["stop"] / i["to"] - 1) * 100, 1)} for i in items if 0 < i["stop"] < i["from"] <= i["to"]]
    return {"items": out, "reason": None} if out else none("Biên độ dao động quá nhỏ so với bước giá nên không tính được vùng mua hợp lệ.")


def build_reading(view: dict[str, Any], payload: dict[str, Any] | None = None, exchange: str = "HOSE",
                  *, index: bool = False) -> dict[str, Any]:
    """`view`: kết quả `build_view`; `payload`: payload của cùng lượt phân tích, lấy khối `market`."""
    bars = view["bars"]
    n = len(bars)
    rng = next((r for r in view["ranges"] if r["current"] and r["support"] and r["resistance"]), None)
    if view["stage"].get("view") != "range":
        rng = None
    off = max(0, min(rng["i0"] - LEAD_BARS if rng else n, n - MIN_VIEW_BARS))
    if rng and rng["i0"] < off:
        off = rng["i0"]
    atr = float(view["phase"].get("atr") or 0) or sum(true_range(bars, i) for i in range(max(1, n - 20), n)) / max(1, min(20, n - 1))
    market = (payload or {}).get("market")
    side = side_of(view)
    context, s1 = _context(view, market, rng, off)
    structure, s2 = _structure(view, rng, off, side)
    supply, s3 = _supply(view, rng, off, atr)
    rows, notable, s4 = _effort(view, rng, off)
    composite, s5 = _composite(view, rng, off, supply, rows, side)
    acc, dist = view["stage"].get("accumulation"), view["stage"].get("distribution")
    (am, at), (dm, dt) = _met(acc), _met(dist)
    rejected = {k: (h or {}).get("level") == "rejected" for k, h in (("demand", acc), ("supply", dist))}
    level, title = view["confidence"]["level"], _plain(view["stage"]["title"])
    levels = key_levels(view) if rng else {}
    s6 = _step("decision", "Quyết định", 0, f"Tin cậy {level}" if level in LEVELS else "Chưa chấm tin cậy", f"Cầu {am} trên {at}, cung {dm} trên {dt} điều kiện" if at and dt and not any(rejected.values()) else title,
               "Giả thuyết có thể sai. Kế hoạch ghi sẵn mức để thừa nhận điều đó.", "5-39")
    closes = [b["c"] / b["rs"] if b.get("rs") else None for b in bars]   # chỉ số suy từ đường RS, chỉ để vẽ

    def sma(i: int, k: int) -> float | None:
        w = closes[max(0, i - k + 1):i + 1]
        return round(sum(w) / k, 2) if len(w) == k and None not in w else None   # type: ignore[arg-type]

    index_line = None if closes[-1] is None else [[None if closes[i] is None else round(closes[i], 2), sma(i, INDEX_SMA[0]), sma(i, INDEX_SMA[1])]
                                             for i in range(off, n)]
    if rng and rejected["demand"] and not dt:
        headline = f"{view['symbol']} đi ngang {rng['i1'] - rng['i0'] + 1} phiên, giả thuyết tích lũy đã bị bác bỏ."
    elif rng and at and dt and not any(rejected.values()):
        verdict = ("Bằng chứng hai phía đang ngang nhau." if am == dm else f"Bằng chứng nghiêng về phía {'cầu' if am > dm else 'cung'}.")
        headline = f"{view['symbol']} ở {view['phase']['title'][0].lower()}{view['phase']['title'][1:]} của một nền {rng['i1'] - rng['i0'] + 1} {'tuần' if view['timeframe'] == '1W' else 'phiên'}. {verdict}"
    else:
        headline = (f"{view['symbol']} đang ở {title.replace('Nền ', 'nền ')}" + (", chưa có nền để đọc." if rng is None else "."))
    out = {
        "symbol": view["symbol"], "timeframe": view["timeframe"], "as_of": view["as_of"], "locked": False,
        "headline": headline, "change_pct": round((bars[-1]["c"] / bars[-2]["c"] - 1) * 100, 2) if n > 1 else 0.0, "confidence": level, "notices": view["notices"],
        "bars": [{k: b.get(k) for k in ("t", "o", "h", "l", "c", "v", "vma", "rs", "rs_sma")} for b in bars[off:]],
        "index": index_line,
        "range": None if rng is None else {"support": rng["support"], "resistance": rng["resistance"], "i0": rng["i0"] - off, "i1": rng["i1"] - off},
        "phases": [{"phase": g["phase"], "i0": max(0, g["i0"] - off), "i1": g["i1"] - off} for g in view["phase_segments"] if g["i1"] >= off and g["phase"] in "ABCDE"],
        "steps": [s1, s2, s3, s4, s5, s6],
        "context": context, "structure": structure, "supply": supply, "sessions": rows,
        "session_reads": {k: {"title": v, "reads": SESSION_READS.get(k)} for k, v in SESSION_TITLES.items()}, "notable": notable, "composite": composite,
        "decision": {"confirm": levels["confirm"]["price"] if "confirm" in levels else None,
                     "invalidate": levels["invalidate"]["price"] if "invalidate" in levels else None,
                     **{f"{k}_pct": round((levels[k]["price"] / bars[-1]["c"] - 1) * 100, 1) if k in levels else None for k in ("confirm", "invalidate")},
                     "confirm_label": levels["confirm"]["text"] if "confirm" in levels else None,
                     "invalidate_label": levels["invalidate"]["text"] if "invalidate" in levels else None},
        "hypotheses": [{"side": k, "label": _plain(h["label"] or "") or ("Accumulation" if k == "demand" else "Distribution"), "met": m, "rejected": rejected[k], "reason": _plain(h.get("reason") or "") or None,
                        "conditions": [{**c, "label": _plain(c["label"]), "detail": _plain(c["detail"])} for c in h["conditions"]]}
                       for k, h, m in (("demand", acc, am), ("supply", dist, dm)) if h],
        "note": _plain(view["stage"].get("note") or "") or None,
        "log": [{**c, "subject": _plain(re.sub(r"^TR#\d+ là", "Giả thuyết", c["subject"])), "reason": _plain(c["reason"])} for c in _unique(view["revision_changes"])[:8]],
        "plans": build_plans(view, rng, atr, (market or {}).get("trend"), exchange, index=index),
    }
    return out if view["timeframe"] == "1D" else _weekly(out)


def _weekly(x: Any) -> Any:
    """Khung tuần: mỗi nến là một tuần, đổi chữ "phiên" của câu mô tả thành "tuần"."""
    if isinstance(x, dict):
        return {k: v if k == "notices" else _weekly(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_weekly(v) for v in x]
    return x.replace("phiên", "tuần").replace("Phiên", "Tuần") if isinstance(x, str) else x


def lock_reading(reading: dict[str, Any]) -> dict[str, Any]:
    """Bản cho hạng không có tính năng `wyckoff_reading`: chỉ hai bước đầu, phần còn lại không gửi về trình duyệt."""
    steps = [s if s["id"] in FREE_STEPS else {**s, "lean": 0, "answer": None, "note": None, "conclusion": None, "lesson": LOCKED_LESSONS[s["id"]]}
             for s in reading["steps"]]
    structure = next(s for s in steps if s["id"] == "structure")
    return {**reading, "locked": True, "steps": steps, "headline": f"{reading['symbol']}: {structure['answer']}. {structure['note']}.",
            "hypotheses": [], "log": [], **{k: None for k in LOCKED_KEYS}}
