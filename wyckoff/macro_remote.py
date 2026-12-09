"""Tóm tắt vĩ mô viết ở máy phát triển rồi đẩy lên VM (docs/macro.md#tóm-tắt-viết-trên-máy-phát-triển).

VM Azure ở vùng Gemini từ chối ("User location is not supported"), máy ở Việt Nam gọi được. Luồng:

1. `export_payloads` (chạy trên VM): payload số liệu của từng vùng và cờ `up_to_date` (đã có bản LLM đúng model cho
   số liệu này).
2. `push_summaries` (chạy trên máy phát triển): gọi LLM cho vùng chưa mới, kiểm tra bằng `validate_summary`, gửi lên.
3. `import_summaries` (chạy trên VM): dựng lại payload từ database của VM, kiểm tra lần nữa rồi mới lưu. Không tin máy
   ngoài: bản có con số không có trong số liệu của VM bị từ chối, nên tóm tắt luôn khớp số hiển thị trên trang.

Không gọi mạng ở đây: `remote` (chạy lệnh trên VM) và `client` (LLM) do nơi gọi truyền vào, test thay bằng bản giả.
"""
from __future__ import annotations

import json
import shlex
from datetime import date, datetime
from typing import Any, Callable

from wyckoff.agent import macro_summary as sm
from wyckoff.agent.llm import LLMClient, Usage
from wyckoff.macro import MacroStore
from wyckoff.macro_view import REGIONS

Remote = Callable[[str, str | None], str]      # (đối số của macro_summary_remote.py, stdin) -> stdout
MODEL_MAX_CHARS = 80
USAGE_FIELDS = ("calls", "input_tokens", "output_tokens", "cache_write_tokens", "cache_read_tokens")


class ImportRejected(ValueError):
    """Bản đẩy lên bị từ chối (sai dạng, hoặc không qua kiểm tra con số)."""


def body_without_date(payload: dict[str, Any]) -> str:
    """Số liệu của payload bỏ ngày xem: hai payload cùng số liệu thì giống nhau dù viết ở ngày nào."""
    return sm.payload_json({k: v for k, v in payload.items() if k != "as_of"})


def same_numbers(stored_payload: str | None, payload: dict[str, Any]) -> bool:
    """Bản đã lưu được viết từ đúng số liệu này (bản theo mẫu hay bản LLM đều tính)."""
    if not stored_payload:
        return False
    try:
        stored = json.loads(stored_payload)
    except json.JSONDecodeError:
        return False
    return isinstance(stored, dict) and body_without_date(stored) == body_without_date(payload)


# ---------------------------------------------------------------------------------------- phía VM

def export_payloads(store: MacroStore, day: str, model: str) -> list[dict[str, Any]]:
    """Mỗi vùng có số liệu: {region, day, payload, up_to_date}. `model` là model sẽ viết (hash gồm model và prompt)."""
    out = []
    for region in REGIONS:
        payload = sm.build_payload(store, region, day)
        if not payload["indicators"]:
            continue
        last = store.summary(region, day)
        out.append({"region": region, "day": day, "payload": payload,
                    "up_to_date": bool(last and last["hash"] == sm.payload_hash(payload, model))})
    return out


def import_summary(store: MacroStore, item: Any, *, today: str, created: str) -> tuple[str, Usage]:
    """Kiểm tra và lưu một bản tóm tắt; trả (vùng, token đã dùng). Ném `ImportRejected` nếu không đạt."""
    if not isinstance(item, dict):
        raise ImportRejected("mỗi phần tử phải là object")
    region, day, model = item.get("region"), item.get("day"), item.get("model")
    if region not in REGIONS:
        raise ImportRejected(f"vùng không hợp lệ: {region!r}")
    try:
        parsed = date.fromisoformat(str(day))
    except ValueError as exc:
        raise ImportRejected(f"ngày không hợp lệ: {day!r}") from exc
    if parsed.isoformat() > today:
        raise ImportRejected(f"ngày {day} ở tương lai")
    if not isinstance(model, str) or not model.strip() or len(model) > MODEL_MAX_CHARS:
        raise ImportRejected("thiếu tên model")
    summary = item.get("summary")
    payload = sm.build_payload(store, region, parsed.isoformat())
    if not payload["indicators"]:
        raise ImportRejected(f"{region}: chưa có số liệu để đối chiếu")
    errors = sm.validate_summary(summary, payload)
    if errors:
        raise ImportRejected(f"{region}: " + "; ".join(errors))
    raw = item.get("usage") if isinstance(item.get("usage"), dict) else {}
    try:
        usage = Usage(**{k: max(0, min(int(raw.get(k) or 0), 10_000_000)) for k in USAGE_FIELDS})
    except (TypeError, ValueError) as exc:
        raise ImportRejected("usage phải là số") from exc
    store.save_summary(region, parsed.isoformat(), sm.payload_hash(payload, model), sm.payload_json(payload),
                       sm.normalize_summary(summary), "llm", model, created)
    return region, usage


def import_summaries(store: MacroStore, items: Any, *, now: datetime,
                     record: Callable[[str, str, Usage], None] | None = None) -> list[dict[str, Any]]:
    """Lưu từng phần tử, lỗi một vùng không chặn vùng khác. `record(vùng, model, token)` ghi chi phí vào `llm_usage`."""
    if not isinstance(items, list):
        raise ImportRejected("đầu vào phải là mảng")
    results = []
    for item in items:
        region = item.get("region") if isinstance(item, dict) else None
        try:
            region, usage = import_summary(store, item, today=now.date().isoformat(),
                                           created=now.isoformat(timespec="seconds"))
        except ImportRejected as exc:
            results.append({"region": region, "saved": False, "error": str(exc)})
            continue
        if record is not None:
            record(region, item["model"], usage)
        results.append({"region": region, "saved": True})
    return results


# ------------------------------------------------------------------------------ phía máy phát triển

def push_summaries(remote: Remote, client: LLMClient, day: str, *, dry_run: bool = False,
                   log: Callable[[str], None] = print) -> int:
    """Lấy payload từ VM, viết bằng `client`, đẩy lên. Trả số vùng lỗi (không viết được bằng LLM, bị VM từ chối).

    Bản theo mẫu (LLM lỗi hay không đạt kiểm tra) không đẩy: VM đã tự viết bản theo mẫu."""
    exported = json.loads(remote(f"export --model {shlex.quote(client.model)} --day {shlex.quote(day)}", None))
    failed, push = 0, []
    for item in exported:
        region = item["region"]
        if item["up_to_date"]:
            log(f"{region}: số liệu không đổi, giữ bản trên VM")
            continue
        res = sm.summarize(item["payload"], client)
        if res.source != "llm":
            failed += 1
            log(f"{region}: LỖI không viết được bằng {client.model}, giữ bản theo mẫu trên VM ({'; '.join(res.errors)})")
            continue
        log(f"{region}: viết xong bằng {res.model}, {res.attempts} lần, {res.usage.input_tokens} token vào, "
            f"{res.usage.output_tokens} token ra")
        if dry_run:
            for line in res.summary["sentences"]:
                log(f"  {line}")
            continue
        push.append({"region": region, "day": day, "model": res.model, "summary": res.summary,
                     "usage": {k: getattr(res.usage, k) for k in USAGE_FIELDS}})
    if push and not dry_run:
        for r in json.loads(remote("import", json.dumps(push, ensure_ascii=False))):
            if r["saved"]:
                log(f"{r['region']}: đã lưu trên VM")
            else:
                failed += 1
                log(f"{r['region']}: LỖI VM từ chối: {r['error']}")
    return failed
