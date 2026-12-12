"""Hook PreToolUse cho Bash và PowerShell: chặn hoặc hỏi lại trước lệnh khó đảo ngược.

Chặn hẳn: push vào main, force push, merge PR. Hỏi người dùng: deploy, ssh/scp, đồng bộ lên server, lệnh az đổi tài
nguyên. Chỉ so mẫu lệnh nên chống lỡ tay, không phải lớp bảo mật: lệnh giấu trong script hay alias vẫn lọt.
"""

from __future__ import annotations

import json
import re
import shlex
import subprocess
import sys

DENY = "deny"
ASK = "ask"

_HEREDOC = re.compile(r"<<-?\s*(['\"]?)(\w+)\1[^\n]*\n.*?\n\s*\2\b", re.S)
_HERESTRING = re.compile(r"@(['\"])\r?\n.*?\r?\n\1@", re.S)
_SEPARATORS = set(";&|()<>\n")
_SHELLS = {"bash", "sh", "powershell", "pwsh", "cmd"}
_AZ_READ = {"show", "list", "list-ip-addresses", "get-instance-view"}


def _segments(command: str) -> list[list[str]]:
    """Tách lệnh ghép thành từng lệnh đơn; chữ trong ngoặc kép (thông điệp commit) giữ nguyên một từ."""
    command = _HEREDOC.sub("", _HERESTRING.sub("''", command))
    command = re.sub(r"[\\`]\r?\n", " ", command)
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()<>\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    lexer.commenters = ""
    lexer.escape = ""  # giữ đường dẫn Windows
    try:
        tokens = list(lexer)
    except ValueError:  # ngoặc không đóng
        tokens = re.sub(r"([;&|\n])", r" \1 ", command).split()
    segments: list[list[str]] = [[]]
    for token in tokens:
        if token and set(token) <= _SEPARATORS:
            segments.append([])
        else:
            segments[-1].append(token)
    return [s for s in segments if s]


def _name(token: str) -> str:
    return re.sub(r"\.(exe|cmd)$", "", re.split(r"[\\/]", token)[-1].lower())


def _current_branch(cwd: str | None) -> str | None:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=cwd or None, capture_output=True, text=True, timeout=5
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    return out.stdout.strip() or None


def _check_push(args: list[str], branch: str | None) -> tuple[str, str] | None:
    for arg in args:
        if arg.startswith("--force") or arg == "--mirror" or re.fullmatch(r"-[a-zA-Z]*f[a-zA-Z]*", arg):
            return DENY, "Không force push."
        if arg.startswith("+"):
            return DENY, "Không force push (refspec bắt đầu bằng +)."
        if arg == "--all":
            return DENY, "Không dùng push --all: có thể đẩy cả main."
    positional = [a for a in args if not a.startswith("-")]
    refspecs = positional[1:]  # positional[0] là remote
    targets = [spec.split(":")[-1].removeprefix("refs/heads/") for spec in refspecs]
    if not refspecs or "HEAD" in targets:
        targets.append(branch or "")
    if "main" in targets:
        return DENY, "Không push vào main: tạo nhánh và mở PR."
    return None


def _check(argv: list[str], state: dict) -> tuple[str, str] | None:
    while argv and (re.match(r"^\w+=", argv[0]) or argv[0] in {"sudo", "time", "nohup", "&"}):
        argv = argv[1:]
    if not argv:
        return None
    name, args = _name(argv[0]), argv[1:]

    if name in {"cd", "set-location", "pushd"} and args:
        state["cwd"], state["branch"] = args[-1], None
    elif name in _SHELLS:
        for i, arg in enumerate(args):
            if arg.lower() in {"-c", "-lc", "-command", "/c"} and i + 1 < len(args):
                return check_command(" ".join(args[i + 1 :]), state["cwd"])
            if _name(arg) == "deploy.sh" and "--status" not in args:
                return ASK, "Chạy deploy trên server."
    elif name == "git":
        cwd = state["cwd"]
        while args and args[0].startswith("-"):
            if args[0] == "-C" and len(args) > 1:
                cwd = args[1]
            args = args[2:] if args[0] in {"-C", "-c"} else args[1:]
        if args and args[0] in {"checkout", "switch"}:
            names = [a for a in args[1:] if not a.startswith("-")]
            if names:
                state["branch"] = names[0]
        elif args and args[0] == "push":
            return _check_push(args[1:], state["branch"] or _current_branch(cwd))
    elif name == "gh":
        words = [a for a in args if not a.startswith("-")]
        if "pr" in words and "merge" in words[words.index("pr") + 1 :]:
            return DENY, "Không merge PR: người dùng tự merge."
        if words[:1] == ["api"] and any(re.search(r"pulls/\d+/merge$", w) for w in words):
            return DENY, "Không merge PR: người dùng tự merge."
        if "workflow" in words and "run" in words and any("deploy" in w for w in words):
            return ASK, "Chạy workflow deploy lên server."
    elif name == "deploy.sh" and "--status" not in args:
        return ASK, "Chạy deploy trên server."
    elif name in {"ssh", "scp", "rsync"}:
        return ASK, "Kết nối tới server."
    elif name in {"python", "python3", "py"} or name.endswith(".py"):
        script = next((_name(a) for a in [argv[0], *args] if a.endswith(".py")), "")
        to_host = any(a == "--host" or a.startswith("--host=") for a in args)
        if script.startswith(("sync_", "push_")) and to_host and "--dry-run" not in args:
            return ASK, f"{script} đẩy dữ liệu lên server."
    elif name == "az":
        words = [a for a in args if not a.startswith("-")]
        if words[:1] and words[0] in {"vm", "postgres"} and not _AZ_READ.intersection(words[1:]):
            return ASK, "Lệnh az đổi tài nguyên trên Azure."
    return None


def check_command(command: str, cwd: str | None = None) -> tuple[str, str] | None:
    """Trả (quyết định, lý do) hoặc None nếu cho chạy. Chặn thắng hỏi."""
    state = {"cwd": cwd, "branch": None}
    found = None
    for argv in _segments(command):
        result = _check(argv, state)
        if result and result[0] == DENY:
            return result
        found = found or result
    return found


def main() -> None:
    data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    command = (data.get("tool_input") or {}).get("command")
    if not command:
        return
    result = check_command(command, data.get("cwd"))
    if result:
        decision = {"hookEventName": "PreToolUse", "permissionDecision": result[0],
                    "permissionDecisionReason": result[1]}
        print(json.dumps({"hookSpecificOutput": decision}))


if __name__ == "__main__":
    main()
