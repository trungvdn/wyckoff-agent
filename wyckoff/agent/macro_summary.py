"""Tóm tắt kỳ này của trang Vĩ mô (#83 bước 4, docs/macro.md#tóm-tắt-kỳ-này).

Luồng giống diễn giải mã (`explain.py`): payload tất định do code tính -> LLM viết 4 ý (Lãi suất & Thanh khoản, Tiền
tệ & Tỷ giá, Tăng trưởng & Thương mại, Lạm phát & Sự kiện sắp tới), mỗi ý nêu 1–2 con số rồi giải thích ý nghĩa bằng lời đời thường, kèm nhãn
sắc thái -> `validate_summary` kiểm tra mọi con số, ngày, mã chỉ số và từ ngữ -> sai thì gửi lỗi cho LLM thử lại 1 lần
-> vẫn sai, không có client hay chạm trần chi phí thì dùng bản theo mẫu (`template_summary`).

Payload chỉ có số liệu vĩ mô chung (không có dữ liệu người dùng), gồm các chỉ số tóm tắt của vùng (`SUMMARY_CARDS`), đọc tại
ngày `day` nên không look-ahead. Mọi con số LLM được nhắc đã định dạng sẵn kiểu Việt Nam: giá trị, thay đổi, chuỗi
tăng giảm theo tháng (hoặc quý), lần đổi chiều kèm độ dài chuỗi trước đó, cao nhất / thấp nhất 24 kỳ, tháng chưa trọn,
kỳ so sánh bị khuyết, ngày công bố tiếp theo ước tính. Không dự báo, không gợi ý mua bán.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

from wyckoff.agent.llm import LLMClient, LLMError, Usage
from wyckoff.agent.validate import allowed_values, style_issues, ungrounded
from wyckoff.fmt import vn_num
from wyckoff.macro import MacroStore, period_end
from wyckoff.macro_calendar import next_period, nso_release_day
from wyckoff.macro_view import INDICATORS, SUMMARY_CARDS, Indicator, _rows, change, extreme, periodic, prev_period

logger = logging.getLogger(__name__)

# v1 (21/11/2026): bản đầu, thẻ mặc định của vùng, chuỗi theo tháng / quý, đổi chiều, kỳ khuyết, ngày công bố tiếp theo
# v2 (28/11/2026): mỗi chỉ số có `topic`; đầu ra là 3 ý (`points`: topic, tone, text, indicators) thay cho 2–5 câu rời,
#                  mỗi ý giải thích ý nghĩa của con số cho người mới đầu tư
# v3 (28/11/2026): mỗi ý thêm `headline` (tên điều đang xảy ra bằng lời đời thường, con số chính trong ngoặc); `text` giải
#                  thích ai hưởng lợi, ai chịu áp lực, nhóm ngành liên quan
# v4 (29/11/2026): thêm nhóm `rates` (Lãi suất & Thanh khoản) đứng đầu, tách khỏi Tiền tệ & Tỷ giá; thêm sắc thái `stable`
SUMMARY_VERSION = "4"
REGION_NAME = {"vn": "Việt Nam", "world": "Thế giới"}
# Ba nhóm ý theo thứ tự hiển thị; nhãn do code giữ để giao diện và prompt cùng một tên
TOPICS = ("rates", "money", "growth", "inflation")
TOPIC_LABEL = {"rates": "Lãi suất & Thanh khoản", "money": "Tiền tệ & Tỷ giá", "growth": "Tăng trưởng & Thương mại",
               "inflation": "Lạm phát & Sự kiện sắp tới"}
# Sắc thái do LLM chọn (positive: thuận lợi, cautious: cần theo dõi, stable: ổn định, ít đổi, event: sự kiện sắp tới);
# bản theo mẫu không đánh giá nên dùng "neutral"
TONES = ("positive", "cautious", "stable", "event")
_TONES_OK = TONES + ("neutral",)
_TOPIC = {
    "vn_refi_rate": "rates", "vn_interbank_on": "rates", "vn_rediscount_rate": "rates", "vn_interbank_1w": "rates",
    "vn_interbank_1m": "rates", "vn_deposit_12m": "rates", "vn_central_rate": "money", "vn_usd_avg": "money",
    "vn_gdp_yoy": "growth", "vn_exports": "growth", "vn_trade_balance": "growth", "vn_imports": "growth", "vn_pmi": "growth",
    "vn_cpi_yoy": "inflation",
    "us_fed_rate": "rates", "us_2y": "rates", "us_10y": "rates", "usd_broad": "money", "eur_usd": "money",
    "brent": "growth", "wti": "growth",
    "us_cpi_yoy": "inflation",
}
MAX_POINT_CHARS = 420
MAX_HEADLINE_CHARS = 90
MAX_CHARS = 2000
MAX_POINT_NUMBERS = 4      # mỗi ý chỉ nêu vài con số đắt giá
_PERIOD = re.compile(r"\b\d{1,2}/\d{1,2}/\d{4}\b|\b(?:[IV]+|\d{1,2})/\d{4}\b")   # ngày, tháng, quý: không tính là số liệu
_NUMBER = re.compile(r"\d[\d.,]*\d|\d")


def _value_count(text: str) -> int:
    """Số con số liệu trong `text`: bỏ ngày, kỳ và số đếm nhỏ ("7 tháng", "24 tháng") vì đó là mốc, không phải số liệu."""
    return sum(1 for m in _NUMBER.findall(_PERIOD.sub(" ", text)) if not (m.isdigit() and int(m) <= 24))
# Từ ngữ khuyến nghị, dự báo: tóm tắt chỉ mô tả số đã công bố (CLAUDE.md, bất biến 6)
_FORBIDDEN = re.compile(r"\b(khuyến nghị|nên mua|nên bán|mua vào|bán ra|dự báo|sẽ tăng|sẽ giảm|kỳ vọng|cơ hội|"
                        r"đáng lo)\b", re.IGNORECASE)
_DIR = {"up": "tăng", "down": "giảm", "flat": "đi ngang"}
_ROMAN = ["I", "II", "III", "IV"]


def _date(iso: str) -> str:
    return f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}"


def _period(iso: str, freq: str) -> str:
    """Kỳ đọc được: ngày 20/11/2026, tháng 10/2026, quý III/2026."""
    if freq == "D":
        return f"ngày {_date(iso)}"
    if freq == "Q":
        return f"quý {_ROMAN[(int(iso[5:7]) - 1) // 3]}/{iso[:4]}"
    return f"tháng {iso[5:7]}/{iso[:4]}"


def _value(v: float, unit: str) -> str:
    if unit == "triệu USD":
        return f"{vn_num(v / 1000)} tỷ USD"
    if unit == "VND":
        return f"{vn_num(v, 0)} đồng"
    if unit == "%":
        return f"{vn_num(v)}%"
    if unit == "chỉ số":
        return vn_num(v)
    return f"{vn_num(v)} {unit}"


def _change(c: float | None, kind: str, unit: str) -> str | None:
    if c is None:
        return None
    sign = "+" if c > 0 else ""
    if kind == "pct":
        return f"{sign}{vn_num(c)}%"
    if kind == "pt":
        return f"{sign}{vn_num(c)} điểm %"
    return f"{sign}{_value(c, unit)}"


def _sign(a: float, b: float) -> int:
    return (b > a + 1e-9) - (b < a - 1e-9)


def runs(values: list[float]) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """(chuỗi hiện tại, chuỗi ngay trước nó) theo chiều thay đổi giữa các kỳ liên tiếp: {dir, n}."""
    signs = [_sign(a, b) for a, b in zip(values, values[1:])]
    if not signs:
        return None, None
    out: list[list[int]] = []
    for s in signs:
        if out and out[-1][0] == s:
            out[-1][1] += 1
        else:
            out.append([s, 1])
    name = {1: "up", -1: "down", 0: "flat"}
    cur = {"dir": name[out[-1][0]], "n": out[-1][1]}
    prev = {"dir": name[out[-2][0]], "n": out[-2][1]} if len(out) > 1 else None
    return cur, prev


def _months_between(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def _gap(ind: Indicator, prev: str, last: str) -> bool:
    """Kỳ trước đó không liền kề kỳ mới nhất (thiếu số ở giữa)."""
    if ind.freq == "D":
        return (date.fromisoformat(last) - date.fromisoformat(prev)).days > 7
    return _months_between(prev, last) > (3 if ind.freq == "Q" else 1)


# Ngày công bố kỳ tiếp theo ước tính theo lịch quen thuộc của nguồn (dùng chung với lịch công bố,
# wyckoff/macro_calendar.py); chỉ các chuỗi Cục Thống kê có lịch đều
_NEXT_RULES = {"vn_cpi_yoy": "M", "vn_exports": "M", "vn_imports": "M", "vn_trade_balance": "M", "vn_gdp_yoy": "Q"}


def _next_release(key: str, last_period: str, day: str) -> dict[str, Any] | None:
    step = _NEXT_RULES.get(key)
    if not step:
        return None
    nxt = next_period(last_period, step)
    when = nso_release_day(nxt)
    if when <= day:           # đã quá ngày ước tính mà chưa có số: không đoán thêm
        return None
    return {"period": _period(nxt, "Q" if step == "Q" else "M"), "date": _date(when), "estimated": True}


def indicator_block(store: MacroStore, key: str, day: str) -> dict[str, Any] | None:
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    if not rows:
        return None
    last = rows[-1]
    block: dict[str, Any] = {
        "id": key, "name": ind.name, "topic": _TOPIC.get(key, "growth"), "unit": "đồng" if ind.unit == "VND" else ("tỷ USD" if ind.unit == "triệu USD" else ind.unit),
        "frequency": {"D": "ngày", "M": "tháng", "Q": "quý"}[ind.freq],
        "latest": {"period": _period(last["period"], ind.freq), "value": _value(last["value"], ind.unit),
                   "published": _date(last["published"]), "published_estimated": bool(last["published_est"])},
    }
    if ind.unit == "triệu USD":
        block["latest"]["value_usd"] = round(last["value"] * 1e6)       # số đầy đủ để kiểm tra "64,67 tỷ USD"
    if len(rows) < 2:
        block["note"] = f"chỉ có số từ {_period(rows[0]['period'], ind.freq)}, chưa đủ để mô tả diễn biến"
        return block

    prev = rows[-2]
    if ind.step:
        # mức điều hành: kỳ là ngày quyết định có hiệu lực; mô tả giữ nguyên từ ngày đổi gần nhất
        block["held_since"] = _date(last["period"])
        block["last_change"] = {"from": _value(prev["value"], ind.unit),
                                "change": _change(round(last["value"] - prev["value"], 4), "pt", ind.unit)}
        return block

    if _gap(ind, prev["period"], last["period"]):
        # so kỳ trước là đúng kỳ liền trước (V5.1): kỳ đó thiếu số thì không so với kỳ có số gần nhất
        before = prev_period(last["period"], ind.freq) or prev["period"]
        block["change"] = {"vs": _period(before, ind.freq), "gap": "kỳ liền trước chưa có số, không so"}
    else:
        c = change(prev["value"], last["value"], ind.change)
        block["change"] = {"vs": _period(prev["period"], ind.freq), "value": _change(c, ind.change, ind.unit)}
        if ind.unit == "triệu USD" and c is not None and ind.change == "abs":
            block["change"]["value_usd"] = round(c * 1e6)

    per = periodic(rows, ind, day)
    values = [p["value"] for p in per]
    word = "quý" if ind.freq == "Q" else "tháng"
    basis = {"D": "bình quân tháng" if ind.year_agg != "end" else "cuối tháng", "M": "theo tháng", "Q": "theo quý"}[ind.freq]
    trend: dict[str, Any] = {"basis": basis, "period_word": word}
    cur, before = runs(values)
    if cur:
        trend["direction"] = _DIR[cur["dir"]]
        trend["run"] = cur["n"]
        if cur["n"] == 1 and before and before["dir"] != cur["dir"] and cur["dir"] != "flat":
            trend["reversal"] = {"from": _DIR[before["dir"]], "prior_run": before["n"]}
    ext = extreme(values)
    if ext:
        trend["extreme"] = f"{'cao nhất' if ext['kind'] == 'max' else 'thấp nhất'} {ext['n']} {word}"
    if ind.freq == "D":
        last_month_end = period_end(int(last["period"][:4]), int(last["period"][5:7]))
        if last["period"][:7] == day[:7] and last["period"] < last_month_end:
            trend["partial"] = f"{word} {last['period'][5:7]}/{last['period'][:4]} mới tính tới {_date(last['period'])}"
    block["trend"] = trend
    nxt = _next_release(key, last["period"], day)
    if nxt:
        block["next_release"] = nxt
    return block


def build_payload(store: MacroStore, region: str, day: str) -> dict[str, Any]:
    """Payload tất định cho tóm tắt của `region` tại `day` (YYYY-MM-DD)."""
    blocks = [b for b in (indicator_block(store, k, day) for k in SUMMARY_CARDS[region]) if b]
    return {"version": SUMMARY_VERSION, "region": REGION_NAME[region], "as_of": _date(day), "indicators": blocks}


def payload_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def payload_hash(payload: dict[str, Any], model: str | None) -> str:
    """Khóa so sánh: bỏ `as_of` để ngày mới mà số liệu không đổi thì không viết lại; gồm model và prompt (có LLM) để
    đổi model hay sửa prompt thì lần chạy sau viết lại."""
    body = {k: v for k, v in payload.items() if k != "as_of"}
    prompt = SYSTEM_PROMPT if model else ""
    return hashlib.sha256(f"{SUMMARY_VERSION}|{model or ''}|{prompt}|{payload_json(body)}".encode()).hexdigest()[:24]


# --------------------------------------------------------------------------- prompt

SYSTEM_PROMPT = """Bạn viết khối "Tóm tắt kỳ này" cho trang số liệu vĩ mô của một ứng dụng phân tích chứng khoán Việt Nam. Người đọc là nhà đầu tư mới: họ cần hiểu con số nói lên điều gì, không chỉ đọc lại số.

Đầu vào là JSON đã tính sẵn mọi con số; mỗi chỉ số có `topic`. Trả mảng `points`: mỗi nhóm có chỉ số trong JSON là đúng một ý, theo thứ tự rates (Lãi suất & Thanh khoản), money (Tiền tệ & Tỷ giá), growth (Tăng trưởng & Thương mại), inflation (Lạm phát & Sự kiện sắp tới). Nhóm không có chỉ số nào thì bỏ qua. Vùng Thế giới: nhóm rates gồm lãi suất Fed và lợi suất trái phiếu Mỹ, nhóm growth gồm giá dầu (đọc như thước đo nhu cầu và chi phí năng lượng toàn cầu).

Nhóm rates: trích số lãi suất mới nhất (lãi suất tái cấp vốn, liên ngân hàng; Fed, lợi suất trái phiếu với vùng Thế giới), nói lãi suất đang giữ hay đổi ra sao và điều đó nghĩa là chi phí vốn rẻ hay đắt hơn; nêu tác động tới các nhóm nhạy cảm với lãi suất: ngân hàng, chứng khoán, bất động sản.

Mỗi ý gồm hai phần:
- `headline` (dưới 80 ký tự): cụm ngắn gọi tên điều đang xảy ra bằng lời dễ hiểu, kèm con số đắt giá nhất của nhóm trong ngoặc. Ưu tiên số của chỉ số đổi chiều (`trend.reversal`), cao nhất / thấp nhất (`trend.extreme`), chuỗi tăng giảm dài (`trend.run`), mức điều hành giữ nguyên (`held_since`), rồi số mới nhất. Ví dụ giọng văn: "Áp lực tỷ giá tăng (25.659 đồng, cao nhất 24 tháng)". Không dùng thuật ngữ khô như "chuỗi tăng liên tiếp".
- `text` (1–2 câu, khoảng 200 ký tự): giải thích gần gũi cho người mới: điều đó nghĩa là gì với nền kinh tế, ai hưởng lợi, ai chịu áp lực, và thường ảnh hưởng thế nào tới tâm lý nhà đầu tư. Nêu tên nhóm ngành hoặc loại doanh nghiệp (ngân hàng, bất động sản, xuất khẩu như dệt may, thủy sản, gỗ, doanh nghiệp vay nợ USD, khối ngoại...), không nêu mã cổ phiếu. Viết "thường", "có thể"; đây là cách đọc số, không phải dự báo. Không lặp lại số đã có ở `headline`; cần thêm thì tối đa một số.
  Ví dụ giọng văn (chỉ để học cách viết, không chép số): "Đồng USD mạnh lên có thể khiến khối ngoại thận trọng và tạo áp lực chi phí cho doanh nghiệp vay nợ USD, nhưng lại hỗ trợ biên lợi nhuận cho nhóm xuất khẩu (dệt may, thủy sản, gỗ)."
- Nhóm inflation: nếu có `next_release` thì `text` nhắc ngày công bố tiếp theo, luôn viết "dự kiến khoảng".

`tone` của mỗi ý: positive khi số đang ở trạng thái thuận lợi cho hoạt động kinh tế hoặc mặt bằng chung của thị trường; cautious khi có điểm cần theo dõi (áp lực, biến động mạnh, đổi chiều bất lợi); stable khi số ít đổi, mức điều hành giữ nguyên, không nghiêng về hướng nào; event khi ý chủ yếu về số sắp công bố.

Quy tắc:
- Chỉ dùng con số, ngày và kỳ có trong JSON, chép đúng cách viết (25.659 đồng, 5,09%, +1,14 điểm %, quý III/2026, 20/11/2026). Không tự tính thêm số nào, không đưa số liệu từ trí nhớ.
- `trend` tính theo tháng (hoặc quý) theo `trend.basis`; `change` so với kỳ liền trước của số gốc (`change.vs`). Không lẫn hai loại này. Có `trend.partial` thì nói rõ tháng chưa trọn; có `change.gap` thì nói rõ kỳ so sánh. Chỉ số có `note` thì chỉ nêu số mới nhất hoặc bỏ qua.
- Khách quan: không dự báo, không gợi ý mua bán hay đầu tư, không nêu mã cổ phiếu cụ thể, không dùng các từ "đáng lo", "cơ hội", "kỳ vọng"; nhãn `tone` đã nói chiều thuận lợi hay cần theo dõi, nên diễn đạt cụ thể ai hưởng lợi, ai chịu áp lực thay vì khen chê chung chung.
- Đã viết "tăng" / "giảm" thì bỏ dấu + / - của số thay đổi ("tăng 0,19%", không viết "tăng +0,19%").
- Ngày viết dd/mm/yyyy. Không viết tên trường JSON.
`indicators` của mỗi ý là danh sách `id` các chỉ số đã nhắc tới trong ý đó."""

OUTPUT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {"points": {"type": "array", "items": {
        "type": "object",
        "properties": {"topic": {"type": "string", "enum": list(TOPICS)},
                       "tone": {"type": "string", "enum": list(TONES)},
                       "headline": {"type": "string"},
                       "text": {"type": "string"},
                       "indicators": {"type": "array", "items": {"type": "string"}}},
        "required": ["topic", "tone", "headline", "text", "indicators"],
        "additionalProperties": False}}},
    "required": ["points"],
    "additionalProperties": False,
}


def user_prompt(payload: dict[str, Any], feedback: list[str] | None = None) -> str:
    text = f"Số liệu vĩ mô {payload['region']} tới ngày {payload['as_of']}:\n{payload_json(payload)}"
    if feedback:
        text += "\n\nBản trước bị loại vì:\n- " + "\n- ".join(feedback) + "\nViết lại, sửa đúng các lỗi trên."
    return text


_DMY = re.compile(r"\b(\d{2})/(\d{2})/(\d{4})\b")


def payload_dates(payload: dict[str, Any]) -> set[date]:
    """Ngày dd/mm/yyyy trong các chuỗi của payload (`allowed_values` chỉ nhận ngày ISO)."""
    return {date(int(m[3]), int(m[2]), int(m[1])) for m in _DMY.finditer(payload_json(payload))}


def available_topics(payload: dict[str, Any]) -> list[str]:
    """Các nhóm có ít nhất một chỉ số trong payload, theo thứ tự hiển thị: mỗi nhóm đúng một ý."""
    have = {b.get("topic") for b in payload["indicators"]}
    return [t for t in TOPICS if t in have]


def normalize_summary(out: dict[str, Any]) -> dict[str, Any]:
    """Dạng lưu: `points` cho giao diện mới; `sentences` (văn bản từng ý) và `indicators` giữ cho nơi đọc kiểu cũ."""
    points = [{"topic": p["topic"], "label": TOPIC_LABEL[p["topic"]], "tone": p["tone"],
               "headline": (p.get("headline") or "").strip(), "text": p["text"].strip(),
               "indicators": list(dict.fromkeys(p.get("indicators", [])))} for p in out["points"]]
    return {"points": points, "sentences": [f"{p['headline']}: {p['text']}" if p["headline"] else p["text"] for p in points],
            "indicators": list(dict.fromkeys(i for p in points for i in p["indicators"]))}


def validate_summary(out: Any, payload: dict[str, Any]) -> list[str]:
    """Lỗi của bản tóm tắt; rỗng là đạt."""
    if not isinstance(out, dict) or not isinstance(out.get("points"), list):
        return ["Đầu ra phải là object có mảng points"]
    points = out["points"]
    errs: list[str] = []
    want = available_topics(payload)
    got = [p.get("topic") if isinstance(p, dict) else None for p in points]
    if got != want:
        errs.append(f"cần đúng {len(want)} ý theo thứ tự {', '.join(want)}, đang có: {', '.join(map(str, got)) or 'không có'}")
    ids = {b["id"] for b in payload["indicators"]}
    texts: list[str] = []
    for n, p in enumerate(points, 1):
        if not isinstance(p, dict) or not isinstance(p.get("text"), str) or not p["text"].strip():
            errs.append(f"ý {n} thiếu text")
            continue
        text = p["text"]
        headline = p.get("headline")
        if p.get("tone") != "neutral":
            if not isinstance(headline, str) or not headline.strip():
                errs.append(f"ý {n} thiếu headline")
            elif len(headline) > MAX_HEADLINE_CHARS:
                errs.append(f"headline của ý {n} dài {len(headline)} ký tự, tối đa {MAX_HEADLINE_CHARS}")
        if isinstance(headline, str):
            texts.append(headline)          # số, ngày trong headline cũng phải có trong payload
        texts.append(text)
        if p.get("tone") not in _TONES_OK:
            errs.append(f"ý {n}: tone phải là một trong {', '.join(TONES)}")
        if len(text) > MAX_POINT_CHARS:
            errs.append(f"ý {n} dài {len(text)} ký tự, tối đa {MAX_POINT_CHARS}")
        # Bản theo mẫu (neutral) do code liệt kê số nên không bị giới hạn này; schema không cho LLM chọn neutral
        if p.get("tone") != "neutral" and _value_count(f"{headline or ''} {text}") > MAX_POINT_NUMBERS:
            errs.append(f"ý {n} nêu quá {MAX_POINT_NUMBERS} con số; chỉ giữ 1–2 con số đắt giá nhất")
        inds = p.get("indicators")
        if not isinstance(inds, list):
            errs.append(f"ý {n} thiếu mảng indicators")
        else:
            unknown = [i for i in inds if i not in ids]
            if unknown:
                errs.append(f"mã chỉ số không có trong số liệu: {', '.join(map(str, unknown))}")
    text = " ".join(texts)
    if len(text) > MAX_CHARS:
        errs.append(f"dài {len(text)} ký tự, tối đa {MAX_CHARS}")
    allowed, dates = allowed_values(payload)
    dates |= payload_dates(payload)
    bad = ungrounded(text, allowed, dates)
    if bad:
        errs.append(f"con số hoặc ngày không có trong số liệu: {', '.join(bad[:8])}")
    errs += style_issues(text)
    words = sorted({m.group(0).lower() for m in _FORBIDDEN.finditer(text)})
    if words:
        errs.append(f"dùng từ dự báo hoặc khuyến nghị ({', '.join(words)}); chỉ mô tả số đã công bố")
    return errs


# --------------------------------------------------------------------------- bản theo mẫu

def _head(b: dict[str, Any]) -> str:
    period = b["latest"]["period"]
    if b["name"].endswith(" tháng") and period.startswith("tháng "):
        period = period[len("tháng "):]          # "USD/VND bình quân tháng 08/2026"
    return f"{b['name']} {period} ở mức {b['latest']['value']}"


def _group_sentences(blocks: list[dict[str, Any]]) -> tuple[list[str], list[str]]:
    """Câu mô tả (không giải thích ý nghĩa) và mã chỉ số đã dùng của một nhóm."""
    sentences: list[str] = []
    used: list[str] = []
    ext = [b for b in blocks if b.get("trend", {}).get("extreme")][:3]
    if ext:
        sentences.append("; ".join(f"{_head(b)}, {b['trend']['extreme']}" for b in ext) + ".")
        used += [b["id"] for b in ext]
    rev = [b for b in blocks if b.get("trend", {}).get("reversal") and b["id"] not in used][:3]
    if rev:
        parts = []
        for b in rev:
            t = b["trend"]
            parts.append(f"{b['name']} {t['basis']} đổi chiều {t['direction']} sau {t['reversal']['prior_run']} "
                         f"{t['period_word']} {t['reversal']['from']}")
        sentences.append("; ".join(parts) + ".")
        used += [b["id"] for b in rev]
    rest = [b for b in blocks if b["id"] not in used and "held_since" not in b and "note" not in b][:3]
    if rest:
        sentences.append("; ".join(_head(b) for b in rest) + ".")
        used += [b["id"] for b in rest]
    held = [b for b in blocks if "held_since" in b]
    if held:
        sentences.append("; ".join(f"{b['name']} giữ ở {b['latest']['value']} từ {b['held_since']}" for b in held) + ".")
        used += [b["id"] for b in held]
    nxt = [b for b in blocks if b.get("next_release")]
    if nxt:
        first = min(nxt, key=lambda b: b["next_release"]["date"][6:] + b["next_release"]["date"][3:5] + b["next_release"]["date"][:2])
        same = [b for b in nxt if b["next_release"]["date"] == first["next_release"]["date"]]
        names = ", ".join(b["name"] for b in same)
        sentences.append(f"Số liệu tiếp theo ({names} {first['next_release']['period']}) dự kiến khoảng "
                         f"{first['next_release']['date']}.")
    if not sentences:                                   # chỉ có chỉ số mới một kỳ: nêu số mới nhất
        sentences.append("; ".join(_head(b) for b in blocks[:3]) + ".")
        used += [b["id"] for b in blocks[:3]]
    return sentences, used


def template_summary(payload: dict[str, Any]) -> dict[str, Any]:
    """Bản do code viết khi không dùng LLM: mỗi nhóm một ý nêu số cao / thấp nhất, đổi chiều, số mới nhất, ngày công bố
    tiếp. Không giải thích ý nghĩa và không đánh giá nên sắc thái là "neutral"."""
    points = []
    for topic in available_topics(payload):
        sentences, used = _group_sentences([b for b in payload["indicators"] if b.get("topic") == topic])
        points.append({"topic": topic, "tone": "neutral", "text": " ".join(sentences),
                       "indicators": list(dict.fromkeys(used))})
    if not points:
        points = [{"topic": "money", "tone": "neutral",
                   "text": f"Số liệu {payload['region']} tính tới {payload['as_of']}.", "indicators": []}]
    return normalize_summary({"points": points})


# --------------------------------------------------------------------------- điều phối

@dataclass
class SummaryResult:
    payload: dict[str, Any]
    summary: dict[str, Any]
    source: str                 # "llm" | "template"
    model: str | None
    attempts: int
    errors: list[str] = field(default_factory=list)
    usage: Usage = field(default_factory=Usage)


def summarize(payload: dict[str, Any], client: LLMClient | None, *, max_attempts: int = 2,
              no_llm_reason: str = "không có LLM client") -> SummaryResult:
    """Tóm tắt bằng LLM, kiểm tra, thử lại 1 lần, rồi về bản theo mẫu. Mọi đường đi đều trả kết quả."""
    usage = Usage()
    if client is None:
        return SummaryResult(payload, template_summary(payload), "template", None, 0, [f"Không gọi LLM: {no_llm_reason}"])
    errors: list[str] = []
    feedback: list[str] | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            raw = client.complete_json(SYSTEM_PROMPT, user_prompt(payload, feedback), OUTPUT_SCHEMA, usage)
            out = json.loads(raw)
        except (LLMError, json.JSONDecodeError) as exc:
            errors.append(f"lần {attempt}: {exc}")
            logger.warning("Tóm tắt vĩ mô lần %d lỗi: %s", attempt, exc)
            continue
        problems = validate_summary(out, payload)
        if not problems:
            return SummaryResult(payload, normalize_summary(out), "llm", client.model, attempt, errors, usage)
        errors.append(f"lần {attempt}: " + "; ".join(problems))
        feedback = problems
    logger.warning("Tóm tắt vĩ mô dùng bản theo mẫu: %s", " | ".join(errors))
    return SummaryResult(payload, template_summary(payload), "template", client.model, max_attempts, errors, usage)
