"""Kiểm thử chịu tải Đầu tư giả lập (lộ trình 1.2, docs/loadtest.md): N người chơi thử đồng thời, đo thời gian phản hồi.

Mỗi người ảo mở một phiên chơi thử (`/api/trial/start`, không cần tài khoản thật) rồi lặp: xem tổng quan, Bảng giá, báo
giá, kiểm tra và đặt lệnh giả lập, xem tài sản, sổ lệnh, lịch sử, nghỉ vài giây. Chỉ dùng thư viện chuẩn.

    python scripts/loadtest.py --base http://127.0.0.1:8001 --users 300 --duration 120
    python scripts/loadtest.py --users 20 --duration 20 --docker-stats wyckoff-load-api   # thử nhanh, lấy mẫu CPU/RAM
    python scripts/loadtest.py --dry-run                                                  # chỉ in kịch bản

Máy chủ phải bật `WYCKOFF_TRIAL=1` và là máy thử (database riêng): script tạo hàng trăm phiên chơi thử và lệnh giả lập.
Mỗi người ảo gửi `CF-Connecting-IP` riêng để không dính giới hạn theo IP; địa chỉ ngoài máy này bị từ chối trừ khi có
`--allow-remote`, đừng chạy vào máy chủ thật đang có người dùng.
"""
from __future__ import annotations

import argparse
import http.client
import json
import random
import statistics
import subprocess
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

# Báo giá và đặt lệnh dùng mã DEMO: máy thử không có khóa DNSE nên mã thật không xác định được sàn (wyckoff/paper/quotes.py);
# Bảng giá vẫn đọc 400+ mã thật trong cache/. Chi phí gọi DNSE (secdef) vì thế không nằm trong số đo, xem docs/loadtest.md.
SYMBOLS = ("DEMO",)
# (tên, trọng số): cơ cấu một phiên người dùng điển hình, Bảng giá và tổng quan được mở nhiều nhất
ACTIONS = (("overview", 5), ("board_vn30", 5), ("board_all", 1), ("quote", 3), ("check", 2), ("order", 2),
           ("assets", 1), ("orders", 1), ("history", 1))
LOOPBACK = {"127.0.0.1", "localhost", "::1"}


@dataclass
class Stats:
    """Thời gian (mili giây) và mã trạng thái theo tên thao tác; thêm từ nhiều luồng nên có khóa."""
    lock: threading.Lock = field(default_factory=threading.Lock)
    times: dict[str, list[float]] = field(default_factory=dict)
    status: dict[str, dict[str, int]] = field(default_factory=dict)

    def add(self, name: str, ms: float, code: str) -> None:
        with self.lock:
            self.times.setdefault(name, []).append(ms)
            by = self.status.setdefault(name, {})
            by[code] = by.get(code, 0) + 1


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    return s[min(len(s) - 1, max(0, int(round(p / 100 * (len(s) - 1)))))]


def classify(code: str) -> str:
    """ok: 2xx; refused: 4xx nghiệp vụ (hết sức mua, quá số lệnh chờ...) không phải lỗi máy chủ; limited: 429; fail: còn lại."""
    if code.startswith("2"):
        return "ok"
    if code == "429":
        return "limited"
    if code.startswith("4"):
        return "refused"
    return "fail"


def summarize(stats: Stats, elapsed: float) -> dict:
    rows, tot = [], {"ok": 0, "refused": 0, "limited": 0, "fail": 0}
    for name in sorted(stats.times):
        t = stats.times[name]
        kinds = {"ok": 0, "refused": 0, "limited": 0, "fail": 0}
        for code, n in stats.status[name].items():
            kinds[classify(code)] += n
        for k, n in kinds.items():
            tot[k] += n
        rows.append({"name": name, "n": len(t), **kinds, "p50": round(percentile(t, 50)), "p95": round(percentile(t, 95)),
                     "p99": round(percentile(t, 99)), "max": round(max(t))})
    all_t = [x for t in stats.times.values() for x in t]
    n = len(all_t)
    return {"requests": n, "rps": round(n / elapsed, 1) if elapsed else 0.0, **tot,
            "p50": round(percentile(all_t, 50)), "p95": round(percentile(all_t, 95)), "p99": round(percentile(all_t, 99)),
            "mean": round(statistics.fmean(all_t)) if all_t else 0, "rows": rows}


class Client:
    """Một người ảo: kết nối HTTP giữ sống, cookie phiên chơi thử, IP riêng."""

    def __init__(self, base: str, index: int, stats: Stats, timeout: float) -> None:
        u = urlparse(base)
        self.host, self.port, self.tls = u.hostname or "127.0.0.1", u.port or (443 if u.scheme == "https" else 80), u.scheme == "https"
        self.index, self.stats, self.timeout = index, stats, timeout
        self.cookie = ""
        self.ip = f"10.{(index >> 16) & 255}.{(index >> 8) & 255}.{index & 255}"
        self.conn: http.client.HTTPConnection | None = None
        self.quote: dict | None = None

    def _connect(self) -> http.client.HTTPConnection:
        cls = http.client.HTTPSConnection if self.tls else http.client.HTTPConnection
        return cls(self.host, self.port, timeout=self.timeout)

    def request(self, name: str, method: str, path: str, body: dict | None = None) -> tuple[str, bytes]:
        # CF-Connecting-IP cho bản có sửa lấy IP (PR #213), X-Forwarded-For cho bản cũ hơn
        headers = {"CF-Connecting-IP": self.ip, "X-Forwarded-For": self.ip, "Accept": "application/json"}
        if self.cookie:
            headers["Cookie"] = self.cookie
        data = None
        if body is not None:
            data, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
        t0 = time.perf_counter()
        code, payload = "error", b""
        for attempt in (0, 1):
            reused = self.conn is not None
            try:
                if self.conn is None:
                    self.conn = self._connect()
                self.conn.request(method, path, body=data, headers=headers)
                resp = self.conn.getresponse()
                payload = resp.read()
                code = str(resp.status)
                for h, v in resp.getheaders():
                    if h.lower() == "set-cookie" and v.startswith("wyckoff_trial="):
                        self.cookie = v.split(";", 1)[0]
                break
            except (OSError, http.client.HTTPException) as exc:
                if self.conn is not None:
                    self.conn.close()
                self.conn = None
                # Máy chủ đóng kết nối nhàn rỗi (keep-alive 5 giây): nối lại một lần, không tính là lỗi
                if attempt == 0 and reused and not isinstance(exc, TimeoutError):
                    continue
                code = "timeout" if isinstance(exc, TimeoutError) else "error"
                break
        self.stats.add(name, (time.perf_counter() - t0) * 1000, code)
        return code, payload

    def start(self) -> bool:
        code, _ = self.request("trial_start", "POST", "/api/trial/start", {"name": f"Lt{self.index}", "confirm": True})
        return code.startswith("2") and bool(self.cookie)

    def act(self, action: str) -> None:
        sym = random.choice(SYMBOLS)
        if action == "overview":
            self.request(action, "GET", "/api/paper")
        elif action == "board_vn30":
            self.request(action, "GET", "/api/paper/board?group=vn30")
        elif action == "board_all":
            self.request(action, "GET", "/api/paper/board?group=all")
        elif action == "quote":
            code, payload = self.request(action, "GET", f"/api/paper/quote/{sym}")
            if code == "200":
                self.quote = json.loads(payload)
        elif action in ("check", "order"):
            q = self.quote
            if q is None:       # chưa có báo giá: lấy một lần, không tính vào kịch bản
                code, payload = self.request("quote", "GET", f"/api/paper/quote/{sym}")
                if code != "200":
                    return
                q = self.quote = json.loads(payload)
            body = {"symbol": q["symbol"], "side": "buy", "kind": "LO", "price": q["ref"], "quantity": 100}
            if action == "check":
                self.request(action, "POST", "/api/paper/orders/check", body)
            else:
                self.request(action, "POST", "/api/paper/orders", body)
        elif action == "assets":
            self.request(action, "GET", "/api/paper/assets")
        elif action == "orders":
            self.request(action, "GET", "/api/paper/orders")
        elif action == "history":
            self.request(action, "GET", "/api/paper/history")


def user_loop(base: str, index: int, stats: Stats, stop: threading.Event, start_at: float, think: float, timeout: float,
              started: list[int], actions: tuple[tuple[str, int], ...] = ACTIONS) -> None:
    if stop.wait(max(0.0, start_at - time.monotonic())):
        return
    c = Client(base, index, stats, timeout)
    if not c.start():
        return
    with stats.lock:
        started.append(index)
    names, weights = zip(*actions)
    while not stop.is_set():
        c.act(random.choices(names, weights)[0])
        stop.wait(random.uniform(0.5 * think, 1.5 * think))


def docker_sampler(container: str, stop: threading.Event, out: list[tuple[float, float]]) -> None:
    """Lấy mẫu CPU (%) và RAM (MiB) của container mỗi 5 giây."""
    while not stop.wait(5):
        try:
            r = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{.CPUPerc}}|{{.MemUsage}}", container],
                               capture_output=True, text=True, timeout=20)
            cpu, mem = r.stdout.strip().split("|")
            used = mem.split("/")[0].strip()
            mib = float(used[:-3]) * (1024 if used.endswith("GiB") else 1) if used.endswith(("MiB", "GiB")) else 0.0
            out.append((float(cpu.rstrip("%")), mib))
        except (OSError, ValueError, subprocess.SubprocessError):
            continue


def print_report(res: dict, elapsed: float, users: int, started: int, docker: list[tuple[float, float]]) -> None:
    print(f"\nNgười ảo: {started}/{users} vào được; chạy {elapsed:.0f} giây; {res['requests']} yêu cầu, {res['rps']} yêu cầu/giây")
    print(f"Tổng: p50 {res['p50']} ms, p95 {res['p95']} ms, p99 {res['p99']} ms, trung bình {res['mean']} ms")
    print(f"Kết quả: {res['ok']} thành công, {res['refused']} bị từ chối nghiệp vụ (4xx), {res['limited']} bị giới hạn (429), "
          f"{res['fail']} lỗi máy chủ hoặc hết thời gian")
    print(f"\n{'thao tác':<12}{'số':>7}{'lỗi':>6}{'p50':>8}{'p95':>8}{'p99':>8}{'max':>9}")
    for r in res["rows"]:
        print(f"{r['name']:<12}{r['n']:>7}{r['fail']:>6}{r['p50']:>8}{r['p95']:>8}{r['p99']:>8}{r['max']:>9}")
    if docker:
        print(f"\nContainer: CPU đỉnh {max(c for c, _ in docker):.0f}%, RAM đỉnh {max(m for _, m in docker):.0f} MiB ({len(docker)} mẫu)")


def run_match_benchmark(database_url: str) -> dict:
    """Đo job khớp lệnh sau phiên (scripts/paper_match.py) trên database thử: nến phút giả khớp hết mọi lệnh chờ, nên số đo
    là chi phí ghi database (chốt lệnh, sổ cái), không gồm thời gian tải nến thật từ DNSE (FETCH_WORKERS lượt song song)."""
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from datetime import datetime, timedelta

    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.job import run_match
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore
    from wyckoff.web.store import Settings, database

    store = PaperStore(database(Settings(no_llm=True, database_url=database_url)), "paper-job", load_paper_config(), load_holidays())
    pending = store.pending_sessions(datetime.now(TZ).date() + timedelta(days=10))
    if not pending:
        return {"pending": 0}
    last = max(day for day, _, _ in pending)
    now = datetime(last.year, last.month, last.day, 16, 30, tzinfo=TZ)

    def fetch(symbol: str, day) -> list[MinuteBar]:
        t0 = datetime(day.year, day.month, day.day, 9, 0, tzinfo=TZ)
        return [MinuteBar(t0 + timedelta(minutes=i), 100.0, 10_000.0, 1.0, 100.0, 10_000_000) for i in range(330)]

    t = time.perf_counter()
    results = run_match(store, fetch, now, through=last)
    secs = time.perf_counter() - t
    statuses: dict[str, int] = {}
    for r in results:
        for k, n in r.statuses.items():
            statuses[k] = statuses.get(k, 0) + n
    return {"pending": len(pending), "sessions": len(results), "seconds": round(secs, 2), "statuses": statuses}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", default="http://127.0.0.1:8001", help="địa chỉ API hoặc web (mặc định 127.0.0.1:8001)")
    ap.add_argument("--users", type=int, default=300, help="số người ảo đồng thời")
    ap.add_argument("--duration", type=float, default=120, help="thời gian chạy sau khi đủ người, giây")
    ap.add_argument("--ramp", type=float, default=30, help="thời gian tăng dần số người, giây")
    ap.add_argument("--think", type=float, default=4, help="nghỉ trung bình giữa hai thao tác, giây")
    ap.add_argument("--timeout", type=float, default=30, help="quá thời gian này một yêu cầu tính là lỗi, giây")
    ap.add_argument("--skip", default="", help="bỏ các thao tác này khỏi kịch bản, cách nhau dấu phẩy (ví dụ board_all,board_vn30)")
    ap.add_argument("--match-db", metavar="URL", help="sau tải: chạy job khớp lệnh sau phiên trên database này với nến phút giả và đo thời gian")
    ap.add_argument("--docker-stats", metavar="TÊN", help="lấy mẫu CPU, RAM của container này")
    ap.add_argument("--max-p95", type=float, help="thoát mã 1 nếu p95 tổng vượt ngưỡng (ms)")
    ap.add_argument("--max-fail-pct", type=float, default=1.0, help="thoát mã 1 nếu tỷ lệ lỗi vượt ngưỡng (%%)")
    ap.add_argument("--json", metavar="FILE", help="ghi kết quả ra file JSON")
    ap.add_argument("--allow-remote", action="store_true", help="cho chạy vào địa chỉ ngoài máy này (cẩn thận)")
    ap.add_argument("--dry-run", action="store_true", help="chỉ in kịch bản, không gửi yêu cầu")
    a = ap.parse_args(argv)

    host = urlparse(a.base).hostname or ""
    if host not in LOOPBACK and not a.allow_remote:
        print(f"Từ chối: {host} không phải máy này. Script tạo hàng trăm phiên chơi thử và lệnh giả lập; "
              "chỉ chạy vào máy thử, hoặc thêm --allow-remote nếu chắc chắn.", file=sys.stderr)
        return 2
    skip = {x.strip() for x in a.skip.split(",") if x.strip()}
    actions = tuple((n, w) for n, w in ACTIONS if n not in skip)
    if not actions:
        print("Kịch bản rỗng sau --skip.", file=sys.stderr)
        return 2
    total = sum(w for _, w in actions)
    print(f"Kịch bản: {a.users} người, tăng dần {a.ramp:.0f}s, chạy {a.duration:.0f}s, nghỉ ~{a.think:g}s giữa thao tác")
    for n, w in actions:
        print(f"  {n:<12}{w / total:>6.0%}")
    if a.dry_run:
        return 0

    stats, stop, started = Stats(), threading.Event(), []
    docker: list[tuple[float, float]] = []
    if a.docker_stats:
        threading.Thread(target=docker_sampler, args=(a.docker_stats, stop, docker), daemon=True).start()
    t0 = time.monotonic()
    threads = []
    for i in range(a.users):
        start_at = t0 + a.ramp * i / max(1, a.users)
        t = threading.Thread(target=user_loop, args=(a.base, i + 1, stats, stop, start_at, a.think, a.timeout, started, actions), daemon=True)
        t.start()
        threads.append(t)
    time.sleep(a.ramp + a.duration)
    stop.set()
    for t in threads:
        t.join(timeout=a.timeout + 5)
    elapsed = time.monotonic() - t0
    res = summarize(stats, elapsed)
    print_report(res, elapsed, a.users, len(started), docker)
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump({**res, "users": a.users, "started": len(started), "elapsed": elapsed,
                       "docker": {"cpu_peak": max((c for c, _ in docker), default=None),
                                  "mem_peak_mib": max((m for _, m in docker), default=None)}}, f, ensure_ascii=False, indent=2)
    if a.match_db:
        m = run_match_benchmark(a.match_db)
        print(f"\nJob khớp lệnh: {m}")
        res["match"] = m
        if a.json:
            with open(a.json, "w", encoding="utf-8") as f:
                json.dump({**res, "users": a.users, "started": len(started), "elapsed": elapsed}, f, ensure_ascii=False, indent=2)
    if len(started) < a.users * 0.95:
        print(f"\nChỉ {len(started)}/{a.users} người vào được phiên chơi thử: kiểm tra WYCKOFF_TRIAL=1 và giới hạn WYCKOFF_TRIAL_PER_DAY.",
              file=sys.stderr)
        return 1
    fail_pct = 100 * res["fail"] / res["requests"] if res["requests"] else 100.0
    bad = fail_pct > a.max_fail_pct or (a.max_p95 is not None and res["p95"] > a.max_p95)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
