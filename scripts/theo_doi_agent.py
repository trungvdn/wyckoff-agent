"""Trang theo dõi và điều phối đội agent: đọc .claude/theo-doi/events.jsonl do hook theo_doi.py ghi.

    python scripts/theo_doi_agent.py            # http://127.0.0.1:8765
    python scripts/theo_doi_agent.py --port 9000
    python scripts/theo_doi_agent.py --mo       # bật ngầm (nếu chưa chạy), mở trình duyệt rồi thoát

Route:
    GET  /                 trang theo_doi_agent.html
    GET  /events           SSE (Accept: text/event-stream) đẩy sự kiện mới; không có header đó thì trả JSON
                           {events, offset} từ ?offset= như bản cũ
    GET  /api/departments  phòng ban, agent, đường nối trên sơ đồ
    POST /api/command      ghi lệnh điều phối vào .claude/theo-doi/commands.jsonl và một sự kiện Command vào log
    GET  /dang-xem         trang có đang mở không (cho --mo)

Chỉ nghe trên 127.0.0.1, chỉ dùng thư viện chuẩn. Lệnh điều phối chỉ nằm trong hàng đợi: chưa có gì đọc
commands.jsonl, nên lệnh không dừng hay duyệt được phiên Claude.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import threading
import time
import urllib.request
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

PAGE = Path(__file__).with_name("theo_doi_agent.html")
ROOT = Path(re.split(r"[\\/]\.claude[\\/]worktrees[\\/]", str(Path(__file__).resolve().parents[1]))[0])
LOG = ROOT / ".claude" / "theo-doi" / "events.jsonl"

LOCAL_HOSTS = {"127.0.0.1", "localhost"}
SSE_TICK = 0.3  # giây giữa hai lần xem file log
SSE_PING = 15.0  # giây giữ kết nối khi không có sự kiện
MAX_BODY = 8192
MAX_PROMPT = 500
COMMAND_MAX_BYTES = 1_000_000

# Phòng ban trên sơ đồ. `live`: agent có thật, trạng thái lấy từ log; phòng chưa live chỉ hiện "Chờ lệnh".
# `row`: hàng trong khung phòng ban; `kind: system` là nút không nhận lệnh (GitHub PR).
DEPARTMENTS = [
    {"id": "dev", "name": "Development", "icon": "code", "color": "#58a6ff", "live": True, "agents": [
        {"id": "main", "name": "Viết code", "icon": "code", "color": "#58a6ff", "role": "Viết và sửa code", "row": 0},
        {"id": "gh", "name": "GitHub PR", "icon": "git-pull-request", "color": "#8b949e", "role": "Pull request",
         "row": 0, "kind": "system"},
        {"id": "engine-reviewer", "name": "Engine reviewer", "icon": "cpu", "color": "#a371f7",
         "role": "Soát engine Wyckoff", "row": 1},
        {"id": "security-reviewer", "name": "Security reviewer", "icon": "shield-check", "color": "#f0883e",
         "role": "Soát quyền, dữ liệu riêng, tiền", "row": 1},
        {"id": "ui-ux-reviewer", "name": "UI-UX reviewer", "icon": "palette", "color": "#db61a2",
         "role": "Soát giao diện", "row": 1},
    ]},
    {"id": "marketing", "name": "Marketing", "icon": "megaphone", "color": "#e3b341", "live": False, "agents": [
        {"id": "mkt-y-tuong", "name": "Lên ý tưởng", "icon": "lightbulb", "color": "#e3b341",
         "role": "Chủ đề nội dung tuần", "row": 0},
        {"id": "mkt-fanpage", "name": "Viết bài Fanpage", "icon": "pen-line", "color": "#ffa198",
         "role": "Bài đăng, caption", "row": 1},
        {"id": "mkt-kpi", "name": "Phân tích KPI", "icon": "trending-up", "color": "#7ee787",
         "role": "Lượt xem, tương tác", "row": 2},
    ]},
    {"id": "data", "name": "Dữ liệu", "icon": "database", "color": "#39c5bb", "live": False, "agents": [
        {"id": "data-gia", "name": "Đồng bộ giá", "icon": "refresh-cw", "color": "#39c5bb",
         "role": "Nến ngày vào cache/", "row": 0},
        {"id": "data-quet", "name": "Quét thị trường", "icon": "radar", "color": "#79c0ff",
         "role": "Lọc cổ phiếu", "row": 1},
    ]},
]

# Đường nối; `dept:<id>` là khung phòng ban. `planned`: luồng dự kiến, chưa có dữ liệu đi qua.
EDGES = [
    {"from": "you", "to": "dept:dev"},
    {"from": "you", "to": "dept:marketing", "planned": True},
    {"from": "you", "to": "dept:data", "planned": True},
    {"from": "main", "to": "gh", "label": "PR"},
    {"from": "main", "to": "engine-reviewer"},
    {"from": "main", "to": "security-reviewer"},
    {"from": "main", "to": "ui-ux-reviewer"},
    {"from": "ui-ux-reviewer", "to": "mkt-y-tuong", "planned": True, "label": "ảnh giao diện"},
    {"from": "mkt-y-tuong", "to": "mkt-fanpage", "planned": True},
    {"from": "mkt-fanpage", "to": "mkt-kpi", "planned": True},
    {"from": "data-gia", "to": "data-quet", "planned": True},
    {"from": "data-quet", "to": "mkt-kpi", "planned": True, "label": "số liệu"},
]

ACTIONS = {"pause": "Tạm dừng", "approve": "Phê duyệt", "request": "Đưa yêu cầu", "dispatch": "Giao việc"}
NEEDS_PROMPT = {"request", "dispatch"}
_SESSION = re.compile(r"^[\w.:-]{1,80}$")
_write_lock = threading.Lock()


def meta() -> dict:
    return {"departments": DEPARTMENTS, "edges": EDGES, "actions": ACTIONS}


def read_events(path: Path, offset: int) -> tuple[list[dict], int]:
    """Sự kiện mới kể từ vị trí byte `offset`; file bị cắt ngắn thì đọc lại từ đầu."""
    if not path.exists():
        return [], 0
    if offset < 0 or offset > path.stat().st_size:
        offset = 0
    with path.open("rb") as file:
        file.seek(offset)
        chunk = file.read()
    end = chunk.rfind(b"\n") + 1  # dòng đang ghi dở để lần sau
    events = []
    for line in chunk[:end].splitlines():
        try:
            events.append(json.loads(line))
        except ValueError:
            continue
    return events, offset + end


def _size(path: Path) -> int:
    try:
        return path.stat().st_size
    except OSError:
        return 0


def validate_command(body: object) -> tuple[dict | None, str]:
    """Lệnh đã chuẩn hóa hoặc câu báo lỗi tiếng Việt."""
    if not isinstance(body, dict):
        return None, "Thân yêu cầu phải là một đối tượng JSON."
    action = body.get("action")
    if action not in ACTIONS:
        return None, "Hành động phải là pause, approve, request hoặc dispatch."
    dept = next((d for d in DEPARTMENTS if d["id"] == body.get("target_dept")), None)
    if dept is None:
        return None, "Không có phòng ban này."
    agent = body.get("target_agent") or ""
    targets = {a["id"] for a in dept["agents"] if a.get("kind") != "system"}
    if not isinstance(agent, str) or (agent and agent not in targets):
        return None, "Agent không thuộc phòng ban đã chọn."
    prompt = body.get("prompt") or ""
    if not isinstance(prompt, str):
        return None, "Nội dung lệnh phải là chữ."
    prompt = prompt.strip()
    if len(prompt) > MAX_PROMPT:
        return None, f"Nội dung lệnh tối đa {MAX_PROMPT} ký tự."
    if action in NEEDS_PROMPT and not prompt:
        return None, "Lệnh này cần nội dung yêu cầu."
    session = body.get("session")
    session = session if isinstance(session, str) and _SESSION.match(session) else "dieu-phoi"
    return {"dept": dept["id"], "agent": agent, "action": action, "prompt": prompt, "session": session}, ""


def _append(path: Path, row: dict, max_bytes: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if max_bytes and path.exists() and path.stat().st_size > max_bytes:
        tail = path.read_bytes()[-max_bytes // 2:]
        path.write_bytes(tail[tail.find(b"\n") + 1:])
    with path.open("ab") as file:
        file.write((json.dumps(row, ensure_ascii=False) + "\n").encode("utf-8"))


def record_command(command: dict, log_file: Path, command_file: Path, now: float) -> dict:
    """Ghi lệnh vào hàng đợi và một sự kiện Command vào log để trang thấy lệnh đã được nhận."""
    row = {"id": uuid.uuid4().hex[:12], "t": round(now, 2), "s": command["session"], "dept": command["dept"],
           "agent": command["agent"], "action": command["action"], "prompt": command["prompt"], "status": "queued"}
    event = {"t": row["t"], "s": row["s"], "e": "Command", "a": None, "at": None, "id": row["id"],
             "dept": row["dept"], "target": row["agent"], "action": row["action"], "d": row["prompt"][:120]}
    with _write_lock:
        _append(command_file, row, COMMAND_MAX_BYTES)
        _append(log_file, event)
    return row


def _host_ok(value: str | None) -> bool:
    return (value or "").rsplit(":", 1)[0] in LOCAL_HOSTS


class Handler(BaseHTTPRequestHandler):
    log_file = LOG
    command_file = LOG.with_name("commands.jsonl")
    last_poll = 0.0  # lúc trang đang mở gọi /events gần nhất
    protocol_version = "HTTP/1.1"

    def do_GET(self) -> None:
        # Chặn trang web lạ đọc qua DNS rebinding.
        if not _host_ok(self.headers.get("Host")):
            return self.send_error(403)
        url = urlsplit(self.path)
        if url.path == "/":
            return self._send(PAGE.read_bytes(), "text/html; charset=utf-8")
        if url.path == "/dang-xem":
            viewing = time.monotonic() - Handler.last_poll < 5
            return self._json({"viewing": viewing})
        if url.path == "/api/departments":
            return self._json(meta())
        if url.path == "/events":
            Handler.last_poll = time.monotonic()
            try:
                offset = int(parse_qs(url.query).get("offset", ["0"])[0])
            except ValueError:
                offset = 0
            if "text/event-stream" in (self.headers.get("Accept") or ""):
                return self._stream(offset)
            events, offset = read_events(self.log_file, offset)
            return self._json({"events": events, "offset": offset})
        self.send_error(404)

    def do_POST(self) -> None:
        if not _host_ok(self.headers.get("Host")):
            return self.send_error(403)
        # Trình duyệt luôn gửi Origin với POST khác nguồn: trang web lạ không gửi lệnh được.
        origin = self.headers.get("Origin")
        if origin is not None and urlsplit(origin).hostname not in LOCAL_HOSTS:
            return self._json({"error": "Nguồn gửi không được phép."}, 403)
        if urlsplit(self.path).path != "/api/command":
            return self.send_error(404)
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self._json({"error": "Cần Content-Type: application/json."}, 415)
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BODY:
            return self._json({"error": "Thân yêu cầu trống hoặc quá dài."}, 400)
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._json({"error": "Thân yêu cầu không phải JSON."}, 400)
        command, error = validate_command(body)
        if command is None:
            return self._json({"error": error}, 400)
        row = record_command(command, self.log_file, self.command_file, time.time())
        self._json({"ok": True, "id": row["id"], "queued": True})

    def _stream(self, offset: int) -> None:
        """SSE: gói đầu là phòng ban, sau đó mỗi lần log có dòng mới gửi {events, offset, reset}."""
        last_id = self.headers.get("Last-Event-ID")
        if last_id and last_id.isdigit():
            offset = int(last_id)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        self.close_connection = True
        try:
            self._sse(json.dumps(meta(), ensure_ascii=False), event="meta")
            idle = time.monotonic()
            first = True
            while True:
                Handler.last_poll = time.monotonic()
                reset = offset > _size(self.log_file)
                events, new_offset = read_events(self.log_file, offset)
                if events or reset or first:
                    payload = {"events": events, "offset": new_offset, "reset": reset}
                    self._sse(json.dumps(payload, ensure_ascii=False), event_id=str(new_offset))
                    offset, idle, first = new_offset, time.monotonic(), False
                elif time.monotonic() - idle > SSE_PING:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
                    idle = time.monotonic()
                time.sleep(SSE_TICK)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            return

    def _sse(self, data: str, event: str | None = None, event_id: str | None = None) -> None:
        lines = ([f"event: {event}"] if event else []) + ([f"id: {event_id}"] if event_id else [])
        lines += [f"data: {part}" for part in data.split("\n")]
        self.wfile.write(("\n".join(lines) + "\n\n").encode("utf-8"))
        self.wfile.flush()

    def _json(self, data: object, status: int = 200) -> None:
        self._send(json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8", status)

    def _send(self, body: bytes, content_type: str, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        pass


def _viewing(url: str) -> bool | None:
    """True nếu đang có trang mở, False nếu máy chủ chạy mà chưa ai xem, None nếu chưa chạy."""
    try:
        with urllib.request.urlopen(f"{url}/dang-xem", timeout=1) as response:
            return bool(json.load(response)["viewing"])
    except (OSError, ValueError, KeyError):
        return None


def open_page(port: int) -> subprocess.Popen | None:
    """Bật máy chủ chạy ngầm nếu chưa có và mở trang nếu chưa ai xem. Trả tiến trình vừa bật."""
    url = f"http://127.0.0.1:{port}"
    viewing, server = _viewing(url), None
    if viewing is None:
        detach = ({"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
                  if sys.platform == "win32" else {"start_new_session": True})
        server = subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "--port", str(port)], cwd=ROOT,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **detach,
        )
        for _ in range(50):
            if _viewing(url) is not None:
                break
            time.sleep(0.1)
    if not viewing:
        webbrowser.open(url)
    print(f"Trang theo dõi: {url}")
    return server


def main() -> None:
    parser = argparse.ArgumentParser(description="Trang theo dõi và điều phối đội agent")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--log", type=Path, default=LOG, help="file sự kiện khác, để thử giao diện")
    parser.add_argument("--mo", action="store_true", help="bật ngầm, mở trình duyệt rồi thoát")
    args = parser.parse_args()
    for stream in (sys.stdout, sys.stderr):  # Windows cp1252 khong in duoc tieng Viet
        if stream:
            stream.reconfigure(encoding="utf-8", errors="replace")
    if args.mo:
        open_page(args.port)
        return
    Handler.log_file = args.log
    Handler.command_file = args.log.with_name("commands.jsonl")
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Trang theo dõi: http://127.0.0.1:{args.port}  (Ctrl+C để dừng)\nĐọc từ: {args.log}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
