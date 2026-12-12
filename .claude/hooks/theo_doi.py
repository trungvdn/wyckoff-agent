"""Hook ghi sự kiện của agent vào .claude/theo-doi/events.jsonl cho trang scripts/theo_doi_agent.py.

Chỉ ghi bản tóm tắt ngắn (tên công cụ, mô tả, tên file); không ghi nội dung file, output hay nguyên câu lệnh shell.
Không in gì ra stdout (stdout của UserPromptSubmit đi vào ngữ cảnh) và lỗi nào cũng thoát 0 để không cản phiên.
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
from pathlib import Path

MAX_BYTES = 2_000_000
_VERDICT = re.compile(r"KẾT LUẬN:\s*(PASS|FAIL)")
_PATH_KEYS = ("file_path", "notebook_path", "path")


def log_path() -> Path:
    """Mọi worktree ghi chung vào thư mục chính của repo để một trang thấy được tất cả."""
    root = os.environ.get("CLAUDE_PROJECT_DIR") or str(Path(__file__).resolve().parents[2])
    root = re.split(r"[\\/]\.claude[\\/]worktrees[\\/]", root)[0]
    return Path(root) / ".claude" / "theo-doi" / "events.jsonl"


def _short(text: object, limit: int = 100) -> str:
    lines = str(text or "").strip().splitlines()
    return lines[0][:limit] if lines else ""


def _verdict(value: object) -> str | None:
    """Kết luận PASS / FAIL cuối cùng trong báo cáo của reviewer."""
    texts = value.values() if isinstance(value, dict) else [value]
    found = [m for text in texts if isinstance(text, str) for m in _VERDICT.findall(text)]
    return found[-1] if found else None


def _question(message: object) -> str:
    """Câu hỏi ở dòng cuối của câu trả lời: agent đang chờ người dùng."""
    lines = str(message or "").strip().splitlines()
    return lines[-1].strip()[-200:] if lines and lines[-1].strip().endswith("?") else ""


def _summary(tool: str, data: dict) -> str:
    if data.get("description"):
        return _short(data["description"])
    for key in _PATH_KEYS:
        if data.get(key):
            return _short(re.split(r"[\\/]", str(data[key]))[-1])
    if tool == "Grep" or tool == "Glob":
        return _short(data.get("pattern"), 60)
    if tool == "Skill":
        return _short(data.get("skill"))
    return ""


def to_event(data: dict, now: float) -> dict | None:
    name = data.get("hook_event_name")
    if not name or not data.get("session_id"):
        return None
    event = {"t": round(now, 2), "s": data["session_id"], "e": name,
             "a": data.get("agent_id"), "at": data.get("agent_type")}
    if name == "UserPromptSubmit":
        event["d"] = _short(data.get("prompt"), 80)
    elif name in {"PreToolUse", "PostToolUse", "PermissionRequest"}:
        tool, tool_input = data.get("tool_name") or "", data.get("tool_input") or {}
        event["tool"] = tool
        event["d"] = _summary(tool, tool_input)
        if tool == "Agent":
            event["type"] = tool_input.get("subagent_type") or "general-purpose"
        if re.search(r"\bgh pr create\b", str(tool_input.get("command") or "")):
            event["pr"] = True
        if tool == "SubagentHandback":
            event["verdict"] = _verdict(tool_input)
    elif name == "SubagentStop":
        event["verdict"] = _verdict(data.get("last_assistant_message"))
    elif name == "Stop":
        event["q"] = _question(data.get("last_assistant_message"))
    return event


def write(event: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size > MAX_BYTES:
        tail = path.read_bytes()[-MAX_BYTES // 2 :]
        path.write_bytes(tail[tail.find(b"\n") + 1 :])
    with path.open("ab") as file:
        file.write((json.dumps(event, ensure_ascii=False) + "\n").encode("utf-8"))


def main() -> None:
    try:
        event = to_event(json.loads(sys.stdin.buffer.read().decode("utf-8")), time.time())
        if event:
            write(event, log_path())
    except Exception:  # hook theo dõi không được làm hỏng phiên
        pass


if __name__ == "__main__":
    main()
