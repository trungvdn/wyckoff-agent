"""Tóm tắt kỳ này của trang Vĩ mô (#83 bước 4, docs/macro.md#tóm-tắt-kỳ-này).

Luồng giống diễn giải mã (`explain.py`): payload tất định do code tính -> LLM viết 2–5 câu -> `validate_summary` kiểm
tra mọi con số, ngày, mã chỉ số và từ ngữ -> sai thì gửi lỗi cho LLM thử lại 1 lần -> vẫn sai, không có client hay
chạm trần chi phí thì dùng bản theo mẫu (`template_summary`).

Payload chỉ có số liệu vĩ mô chung (không có dữ liệu người dùng), gồm các thẻ mặc định của vùng (`DEFAULTS`), đọc tại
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
from wyckoff.macro_view import DEFAULTS, INDICATORS, Indicator, _rows, change, extreme, periodic

logger = logging.getLogger(__name__)

# v1 (21/11/2026): bản đầu, thẻ mặc định của vùng, chuỗi theo tháng / quý, đổi chiều, kỳ khuyết, ngày công bố tiếp theo
SUMMARY_VERSION = "1"
REGION_NAME = {"vn": "Việt Nam", "world": "Thế giới"}
MIN_SENTENCES, MAX_SENTENCES = 2, 5
MAX_CHARS = 1100
# Từ ngữ khuyến nghị, dự báo: tóm tắt chỉ mô tả số đã công bố (CLAUDE.md, bất biến 6)
_FORBIDDEN = re.compile(r"\b(khuyến nghị|nên mua|nên bán|mua vào|bán ra|dự báo|sẽ tăng|sẽ giảm|kỳ vọng|cơ hội|"
                        r"tích cực|tiêu cực|đáng lo)\b", re.IGNORECASE)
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


def _sixth_after(month_end: str) -> str:
    """Ngày 06 của tháng sau `month_end`: Cục Thống kê họp báo số liệu tháng, quý quanh ngày này (từ 2023)."""
    d = date.fromisoformat(month_end) + timedelta(days=1)
    return d.replace(day=6).isoformat()


# Ngày công bố kỳ tiếp theo ước tính theo lịch quen thuộc của nguồn; chỉ các chuỗi Cục Thống kê có lịch đều
_NEXT_RULES = {"vn_cpi_yoy": "M", "vn_exports": "M", "vn_imports": "M", "vn_trade_balance": "M", "vn_gdp_yoy": "Q"}


def _next_release(key: str, last_period: str, day: str) -> dict[str, Any] | None:
    step = _NEXT_RULES.get(key)
    if not step:
        return None
    months = 3 if step == "Q" else 1
    y, m = int(last_period[:4]), int(last_period[5:7]) + months
    y, m = y + (m - 1) // 12, (m - 1) % 12 + 1
    nxt = period_end(y, m)
    when = _sixth_after(nxt)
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
        "id": key, "name": ind.name, "unit": "đồng" if ind.unit == "VND" else ("tỷ USD" if ind.unit == "triệu USD" else ind.unit),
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

    c = change(prev["value"], last["value"], ind.change)
    block["change"] = {"vs": _period(prev["period"], ind.freq), "value": _change(c, ind.change, ind.unit)}
    if ind.unit == "triệu USD" and c is not None and ind.change == "abs":
        block["change"]["value_usd"] = round(c * 1e6)
    if _gap(ind, prev["period"], last["period"]):
        block["change"]["gap"] = "kỳ liền trước chưa có số; so với kỳ có số gần nhất"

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
    blocks = [b for b in (indicator_block(store, k, day) for k in DEFAULTS[region]) if b]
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

SYSTEM_PROMPT = f"""Bạn viết khối "Tóm tắt kỳ này" cho trang số liệu vĩ mô của một ứng dụng phân tích chứng khoán Việt Nam.

Đầu vào là JSON đã tính sẵn mọi con số. Viết {MIN_SENTENCES}–{MAX_SENTENCES} câu tiếng Việt, mỗi câu là một phần tử của mảng `sentences`:
- Ưu tiên: chỉ số đổi chiều (`trend.reversal`: "đổi chiều giảm sau N tháng tăng"), chỉ số ở mức cao nhất / thấp nhất (`trend.extreme`), chuỗi tăng giảm dài (`trend.run`), rồi số mới nhất của các chỉ số chính; câu cuối có thể nêu ngày công bố tiếp theo (`next_release`, luôn viết "dự kiến khoảng").
- Chỉ dùng con số, ngày và kỳ có trong JSON, chép đúng cách viết (25.659 đồng, 5,09%, +1,14 điểm %, quý III/2026, 20/11/2026). Không tự tính thêm số nào.
- `trend` tính theo tháng (hoặc quý) theo `trend.basis`; `change` so với kỳ liền trước của số gốc (`change.vs`). Không lẫn hai loại này. Có `trend.partial` thì nói rõ tháng chưa trọn; có `change.gap` thì nói rõ kỳ so sánh.
- Chỉ số có `held_since` là mức điều hành: viết "giữ ở ... từ ...". Chỉ số có `note` thì chỉ nêu số mới nhất hoặc bỏ qua.
- Chỉ mô tả. Không dự báo, không nói tốt / xấu, không gợi ý mua bán hay đầu tư.
- Câu ngắn, cả đoạn khoảng 700 ký tự; mỗi chỉ số nêu vài ý nổi bật, không cần chép mọi trường.
- Đã viết "tăng" / "giảm" thì bỏ dấu + / - của số thay đổi ("tăng 0,19%", không viết "tăng +0,19%").
- Ngày viết dd/mm/yyyy. Không viết tên trường JSON.
`indicators` là danh sách `id` các chỉ số đã nhắc tới trong các câu."""

OUTPUT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {"sentences": {"type": "array", "items": {"type": "string"}},
                   "indicators": {"type": "array", "items": {"type": "string"}}},
    "required": ["sentences", "indicators"],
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


def validate_summary(out: Any, payload: dict[str, Any]) -> list[str]:
    """Lỗi của bản tóm tắt; rỗng là đạt."""
    if not isinstance(out, dict) or not isinstance(out.get("sentences"), list) or not isinstance(out.get("indicators"), list):
        return ["Đầu ra phải là object có mảng sentences và indicators"]
    sentences = [s for s in out["sentences"] if isinstance(s, str) and s.strip()]
    errs: list[str] = []
    if len(sentences) != len(out["sentences"]):
        errs.append("có câu rỗng hoặc không phải chuỗi")
    if not MIN_SENTENCES <= len(sentences) <= MAX_SENTENCES:
        errs.append(f"cần {MIN_SENTENCES}–{MAX_SENTENCES} câu, đang có {len(sentences)}")
    text = " ".join(sentences)
    if len(text) > MAX_CHARS:
        errs.append(f"dài {len(text)} ký tự, tối đa {MAX_CHARS}")
    ids = {b["id"] for b in payload["indicators"]}
    unknown = [i for i in out["indicators"] if i not in ids]
    if unknown:
        errs.append(f"mã chỉ số không có trong số liệu: {', '.join(map(str, unknown))}")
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

def template_summary(payload: dict[str, Any]) -> dict[str, Any]:
    """Bản do code viết khi không dùng LLM: các chỉ số cao / thấp nhất, đổi chiều, số mới nhất, ngày công bố tiếp."""
    blocks = payload["indicators"]

    def head(b: dict[str, Any]) -> str:
        period = b["latest"]["period"]
        if b["name"].endswith(" tháng") and period.startswith("tháng "):
            period = period[len("tháng "):]          # "USD/VND bình quân tháng 08/2026"
        return f"{b['name']} {period} ở mức {b['latest']['value']}"

    sentences: list[str] = []
    used: list[str] = []
    ext = [b for b in blocks if b.get("trend", {}).get("extreme")][:3]
    if ext:
        sentences.append("; ".join(f"{head(b)}, {b['trend']['extreme']}" for b in ext) + ".")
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
        sentences.append("; ".join(head(b) for b in rest) + ".")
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
    if len(sentences) < MIN_SENTENCES:
        sentences.append(f"Số liệu {payload['region']} tính tới {payload['as_of']}.")
    return {"sentences": sentences[:MAX_SENTENCES], "indicators": list(dict.fromkeys(used))}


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
            out = {"sentences": [s.strip() for s in out["sentences"]], "indicators": list(dict.fromkeys(out["indicators"]))}
            return SummaryResult(payload, out, "llm", client.model, attempt, errors, usage)
        errors.append(f"lần {attempt}: " + "; ".join(problems))
        feedback = problems
    logger.warning("Tóm tắt vĩ mô dùng bản theo mẫu: %s", " | ".join(errors))
    return SummaryResult(payload, template_summary(payload), "template", client.model, max_attempts, errors, usage)
