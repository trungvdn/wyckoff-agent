"""Trang theo dõi lượt chạy của đội agent: đọc .claude/theo-doi/events.jsonl do hook theo_doi.py ghi.

    python scripts/theo_doi_agent.py            # http://127.0.0.1:8765
    python scripts/theo_doi_agent.py --port 9000
    python scripts/theo_doi_agent.py --mo       # bật ngầm (nếu chưa chạy), mở trình duyệt rồi thoát

Chỉ nghe trên 127.0.0.1, chỉ đọc file.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

PAGE = Path(__file__).with_name("theo_doi_agent.html")
ROOT = Path(re.split(r"[\\/]\.claude[\\/]worktrees[\\/]", str(Path(__file__).resolve().parents[1]))[0])
LOG = ROOT / ".claude" / "theo-doi" / "events.jsonl"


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


class Handler(BaseHTTPRequestHandler):
    log_file = LOG
    last_poll = 0.0  # lúc trang đang mở gọi /events gần nhất

    def do_GET(self) -> None:
        # Chặn trang web lạ đọc qua DNS rebinding.
        if (self.headers.get("Host") or "").rsplit(":", 1)[0] not in {"127.0.0.1", "localhost"}:
            return self.send_error(403)
        url = urlsplit(self.path)
        if url.path == "/":
            return self._send(PAGE.read_bytes(), "text/html; charset=utf-8")
        if url.path == "/dang-xem":
            viewing = time.monotonic() - Handler.last_poll < 5
            return self._send(json.dumps({"viewing": viewing}).encode(), "application/json")
        if url.path == "/events":
            Handler.last_poll = time.monotonic()
            try:
                offset = int(parse_qs(url.query).get("offset", ["0"])[0])
            except ValueError:
                offset = 0
            events, offset = read_events(self.log_file, offset)
            body = json.dumps({"events": events, "offset": offset}, ensure_ascii=False).encode("utf-8")
            return self._send(body, "application/json; charset=utf-8")
        self.send_error(404)

    def _send(self, body: bytes, content_type: str) -> None:
        self.send_response(200)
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
    parser = argparse.ArgumentParser(description="Trang theo dõi đội agent")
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
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Trang theo dõi: http://127.0.0.1:{args.port}  (Ctrl+C để dừng)\nĐọc từ: {args.log}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
