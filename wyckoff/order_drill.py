"""Thử Thách Bản Lĩnh Vào Lệnh (#103, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh), luật bản 2 (`RULES`): cầu thang giá.

Mỗi ván ba phiên theo thứ tự `SESSIONS`: Chợ đông (mua), Chợ vắng (bán), Chuông đòi nợ (bán để trả nợ). Mỗi phiên phải mua
hoặc bán đủ `CRATES` thùng trong 3 hoặc 4 nhịp. Mỗi nhịp người chơi chọn một bậc giá (LO) hoặc khớp hết ngay (MP): bậc có
sẵn hàng đối ứng thì khớp ngay tới bậc đó, phần còn lại đứng chờ ở bậc đã chọn. Hết nhịp mà còn hàng thì khớp ở giá chung
đóng cửa (ATC); riêng Chuông đòi nợ bị bán giải chấp ở giá xấu hơn nhiều.

Tọa độ `u` là số bậc giá tính theo phía người chơi: `u` nhỏ thì có lợi (mua rẻ hoặc bán đắt), `a` là bậc đầu tiên có hàng đối
ứng. Giá = giá gốc + chiều × u × bước giá, số nguyên đồng.

Server bốc cả ván lúc bắt đầu và giữ kín: diễn biến sau mỗi nhịp (`mv`, `low`, `flow`) chỉ lộ ra khi nhịp đó đã đặt lệnh.
Hệ thống chơi cùng phiên bằng quy tắc cố định `system_pick`, chỉ dùng những gì người chơi cũng thấy ở nhịp đó. Phiên đạt khi
giá bình quân vào vùng khéo (`GOOD_SCORE` điểm) hoặc không thua hệ thống. Hết ván thì ghi lượt chơi, Hạt Mầm, Giọt Sương vào
sổ chung của Sảnh Gieo Hạt. Giá và hàng mô phỏng, không khuyến nghị mua bán (bất biến 6).
"""
from __future__ import annotations

import json
import random
import secrets
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Callable

from wyckoff import arcade, pulse
from wyckoff.db import Database, sql_step

RULES = arcade.ORDER_RULES      # bản luật ghi vào ván và lượt chơi; luật 1 (điền lệnh, chấm 4 trụ cột) không vào kỷ lục
CRATES = 8
LEVELS = 12                     # số bậc có hàng server bốc mỗi nhịp, đủ để MP khớp hết ở mọi phiên
SHOWN_LEVELS = 6                # số bậc có hàng gửi cho trình duyệt
STEP_MIN, STEP_MAX = -4, 3      # bậc được đặt so với bậc đầu tiên có hàng
SEEDS_PASS, SEEDS_FAIL = 30, 10
DAILY_REWARDS = 10              # số ván có Hạt Mầm mỗi ngày (giờ Việt Nam)
GOOD_SCORE = 60
SCORE_PER_STEP = 20
WIN_SESSIONS = 2


@dataclass(frozen=True)
class Mission:
    id: str
    name: str
    side: str                   # buy | sell
    base_vnd: int
    tick_vnd: int
    beats: int
    depth: tuple[int, int]      # số thùng mỗi bậc
    flow: tuple[int, int]       # số thùng tới chỗ người đứng chờ mỗi nhịp
    impact: float               # số bậc giá xấu đi cho mỗi thùng còn lại lúc chuông reo
    par: float                  # nới vùng khéo
    bias: float = 0.0           # thêm xác suất giá chạy xa người chơi
    late: int = 0               # số bậc phạt khi bị bán giải chấp

    @property
    def sign(self) -> int:
        return 1 if self.side == "buy" else -1


MISSIONS = (
    Mission("dong", "Chợ đông", "buy", 24_000, 50, 4, (2, 3), (2, 3), 0.15, 0.2),
    Mission("vang", "Chợ vắng", "sell", 18_500, 50, 4, (1, 2), (1, 3), 0.45, 0.45),
    Mission("gap", "Chuông đòi nợ", "sell", 32_000, 50, 3, (2, 3), (2, 3), 0.3, 0.3, bias=0.25, late=4),
)
BY_ID = {m.id: m for m in MISSIONS}
SESSIONS = tuple(m.id for m in MISSIONS)

MIGRATIONS = [
    sql_step(1, "ván Bản Lĩnh Vào Lệnh",
             """CREATE TABLE IF NOT EXISTS order_runs (
                 id TEXT PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 plan TEXT NOT NULL,
                 picks TEXT NOT NULL DEFAULT '[]',
                 rules INTEGER NOT NULL,
                 score DOUBLE PRECISION,
                 seeds INTEGER,
                 created TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 finished TEXT)""",
             "CREATE INDEX IF NOT EXISTS order_runs_user ON order_runs (user_key, created)"),
]


def ensure(db: Database) -> None:
    pulse.ensure(db)            # bảng game_seeds dùng chung
    arcade.ensure(db)           # game_plays, game_dew của Sảnh Gieo Hạt
    db.migrate("order", MIGRATIONS)


class OrderDrillError(ValueError):
    """Bậc giá sai, ván không có: 422."""


class OrderDrillConflict(RuntimeError):
    """Gửi lại nhịp đã đặt lệnh (bấm hai lần, hai tab), ván đã xong: 409."""


# ------------------------------------------------------------------ bốc phiên

def draw_day(m: Mission, rng: random.Random) -> dict[str, Any]:
    """Một phiên: mỗi nhịp có bậc đầu `a`, hàng từng bậc `q`, số người hai phía, và phần giữ kín `mv` (giá đi mấy bậc),
    `low` (bậc sâu nhất giá chạm tới), `flow` (số thùng tới chỗ đứng chờ)."""
    beats: list[dict[str, Any]] = []
    a = press = 0
    for i in range(m.beats):
        if i == 0 or rng.random() < 0.55:
            x = rng.random()
            press = 1 if x < 0.33 + m.bias / 2 else -1 if x < 0.66 else 0
        x = rng.random()
        if press == 0:
            mv = -1 if x < 0.25 else 0 if x < 0.75 else 1
        else:
            mv = press * (-1 if x < 0.12 else 0 if x < 0.3 else 1 if x < 0.72 else 2)
        wick = 1 if rng.random() < 0.45 else 0
        mine = rng.randint(1, 2) + (3 if press == 1 else 1 if press == 0 else 0)
        them = rng.randint(1, 2) + (3 if press == -1 else 1 if press == 0 else 0)
        beats.append({"a": a, "q": [rng.randint(*m.depth) for _ in range(LEVELS)], "mine": mine, "them": them,
                      "mv": mv, "low": min(a, a + mv) - wick, "flow": rng.randint(*m.flow)})
        a += mv
    return {"id": m.id, "beats": beats, "close": a - 0.5 + (-0.5 if rng.random() < 0.5 else 0.5)}


def draw_plan(rng: random.Random) -> list[dict[str, Any]]:
    return [draw_day(m, rng) for m in MISSIONS]


# ------------------------------------------------------------------ khớp, chấm

def fill_beat(beat: dict[str, Any], rem: int, u: int) -> dict[str, Any]:
    """Khớp một nhịp với bậc xa nhất chịu trả `u`: `now` khớp ngay từ `a` tới `u`, `wait` khớp khi đứng chờ ở `u`."""
    fills: list[list[int]] = []
    now = 0
    for k in range(beat["a"], u + 1):
        if rem <= 0:
            break
        n = min(rem, beat["q"][k - beat["a"]])
        fills.append([k, n])
        rem -= n
        now += n
    wait = 0
    if rem > 0:
        if u > beat["low"]:
            wait = min(rem, beat["flow"])
        elif u == beat["low"]:
            wait = min(rem, (beat["flow"] + 1) // 2)        # vừa chạm: chỉ một nửa số thùng
        if wait:
            fills.append([u, wait])
            rem -= wait
    return {"fills": fills, "now": now, "wait": wait, "rem": rem}


def bell(m: Mission, day: dict[str, Any], rem: int) -> list[int | float] | None:
    """Phần còn lại lúc chuông reo: [bậc, số thùng], càng nhiều thùng giá càng xấu."""
    if not rem:
        return None
    x = day["close"] + rem * m.impact + m.late
    return [int(x + 0.5) if x >= 0 else -int(-x + 0.5), rem]


def average(fills: list[list[Any]]) -> float:
    return sum(u * n for u, n in fills) / sum(n for _, n in fills)


def par_of(m: Mission, day: dict[str, Any]) -> float:
    """Mép vùng khéo: giá giữa hai phía bình quân các nhịp, có tính giá cuối phiên."""
    beats = day["beats"]
    end = beats[-1]["a"] + beats[-1]["mv"]
    return sum(b["a"] - 0.5 for b in beats) / len(beats) * 0.8 + (end - 0.5) * 0.2 + m.par


def points(m: Mission, day: dict[str, Any], avg: float) -> int:
    return max(0, min(100, int(GOOD_SCORE + SCORE_PER_STEP * (par_of(m, day) - avg) + 0.5)))


def system_pick(m: Mission, beat: dict[str, Any], left: int, rem: int) -> tuple[int, str]:
    """(bậc, lý do) của hệ thống. Chỉ đọc hàng người hai phía, hàng trên bậc và số nhịp còn lại, không nhìn `mv`, `low`, `flow`."""
    a, q, gap, last = beat["a"], beat["q"], beat["mine"] - beat["them"], left == 1
    rush = rem / left > 2 or (q[0] <= 2 and rem / left >= 2)
    if m.late and last:
        k = got = 0
        while got < rem:
            got += q[k]
            k += 1
        return a + k - 1, "late"
    if gap >= 2:
        return (a + 1, "run2") if rem > q[0] and rem / left > 2 else (a, "run")
    if gap <= -2:
        return a - 1 - (0 if last or rush else 1), "come"
    return (a, "rush") if rush else (a - 1, "calm")


def play_day(m: Mission, day: dict[str, Any], picks: list[int | None]) -> dict[str, Any]:
    """Diễn lại một phiên từ các bậc đã chọn (`None` là MP). Phiên chưa xong thì `done` là False."""
    rem, fills, log = CRATES, [], []
    for beat, pick in zip(day["beats"], picks):
        u = beat["a"] + LEVELS - 1 if pick is None else pick
        r = fill_beat(beat, rem, u)
        sys_u, why = system_pick(m, beat, len(day["beats"]) - len(log), rem)
        log.append({"u": pick, "rem0": rem, "sys": sys_u, "why": why, **r})
        fills += r["fills"]
        rem = r["rem"]
        if not rem:
            break
    done = not rem or len(log) == len(day["beats"])
    end = bell(m, day, rem) if done else None
    if end:
        fills = [*fills, end]
    return {"fills": fills, "log": log, "rem": rem, "done": done, "bell": end}


def play_system(m: Mission, day: dict[str, Any]) -> dict[str, Any]:
    rem, picks = CRATES, []
    for i, beat in enumerate(day["beats"]):
        u, _ = system_pick(m, beat, len(day["beats"]) - i, rem)
        picks.append(u)
        rem = fill_beat(beat, rem, u)["rem"]
        if not rem:
            break
    return play_day(m, day, picks)


# ------------------------------------------------------------------ lời giải thích

def _action(u: int | None, a: int) -> str:
    if u is None:
        return "MP hết"
    if u >= a:
        return f"Leo {u - a + 1} bậc" if u > a else "Bậc đầu"
    return "Chờ sát" if a - u == 1 else f"Chờ {a - u} bậc"


def _same(e: dict[str, Any]) -> bool:
    return e["u"] == e["sys"] or (e["u"] is None and e["why"] == "late")


def _system_note(m: Mission, beat: dict[str, Any], e: dict[str, Any]) -> str:
    buy = m.side == "buy"
    mine, them = ("Người mua", "Người bán") if buy else ("Người bán", "Người mua")
    take = "lấy" if buy else "bán cho"
    return {
        "run": f"{mine} đông hơn, giá dễ {'chạy lên' if buy else 'lùi xuống'}: {take} bậc đầu ngay.",
        "run2": f"{mine} đông hơn mà còn nhiều hàng: {'lấy' if buy else 'bán'} luôn hai bậc.",
        "come": f"{them} đông hơn, giá dễ {'xuống' if buy else 'lên'}: đứng chờ {beat['a'] - e['sys']} bậc {'dưới' if buy else 'trên'}.",
        "calm": "Hai bên cân nhau, còn thời gian: đứng đầu hàng chờ, không trả thêm.",
        "rush": f"Hàng còn nhiều so với số nhịp: {take} bậc đầu, không leo thêm.",
        "late": "Nhịp cuối trước chuông: bán hết, vì sau chuông giá xấu hơn nhiều.",
    }[e["why"]]


def _player_note(m: Mission, beat: dict[str, Any], e: dict[str, Any]) -> str:
    a, gap, buy = beat["a"], beat["mine"] - beat["them"], m.side == "buy"
    if _same(e):
        return "Bạn chọn giống hệ thống."
    u = e["fills"][-1][0] if e["u"] is None else e["u"]
    if e["u"] is None and len(e["fills"]) > 1:
        return f"Bạn quét {len(e['fills'])} bậc một lúc, bậc sau {'đắt' if buy else 'rẻ'} hơn bậc trước."
    if u >= a > e["sys"]:
        return "Bạn trả giá ngay trong lúc giá đang đi về phía mình." if gap <= -2 else "Bạn trả thêm một bậc dù chưa cần vội."
    if u < a <= e["sys"]:
        return ("Bạn đứng chờ trong lúc giá chạy xa dần." if gap >= 2
                else "Bạn đứng chờ trong khi còn nhiều hàng, ít nhịp.")
    x = u - e["sys"]
    if x == 0:
        return "Bạn chọn giống hệ thống."
    return f"Bạn trả nhiều hơn {x} bậc." if x > 0 else f"Bạn chờ xa hơn {-x} bậc, khó gặp {'hàng' if buy else 'khách'} hơn."


def habit(days: list[tuple[dict[str, Any], dict[str, Any]]]) -> str:
    """Một câu về thói quen lặp lại trong ván, từ (phiên, diễn biến) của cả ba phiên."""
    late = early = climb = 0
    for day, played in days:
        for beat, e in zip(day["beats"], played["log"]):
            gap = beat["mine"] - beat["them"]
            waited = e["u"] is not None and e["u"] < beat["a"]
            late += gap >= 2 and waited
            early += gap <= -2 and not waited
            climb += e["why"] != "late" and sum(1 for u, _ in e["fills"] if u >= beat["a"]) >= 3
    if climb >= 2:
        return f"{climb} lần bạn leo từ 3 bậc trở lên. Chia nhỏ ra, để hàng đầy lại rồi khớp tiếp."
    if late >= 2 and late >= early:
        return f"{late} lần bạn đứng chờ khi phía mình đang chen đông. Lúc đó khớp bậc đầu ngay thì hơn."
    if early >= 2:
        return f"{early} lần bạn trả giá ngay khi phía bên kia đang đông. Đứng chờ thêm sẽ được giá hơn."
    return "Bạn đọc hàng người hai bên khá tốt. Giữ nhịp này nhé."


# ------------------------------------------------------------------ dữ liệu cho trình duyệt

def price_vnd(m: Mission, u: float) -> int:
    return int(m.base_vnd + m.sign * u * m.tick_vnd + 0.5)


def _mission_view(m: Mission) -> dict[str, Any]:
    return {"id": m.id, "name": m.name, "side": m.side, "base_vnd": m.base_vnd, "tick_vnd": m.tick_vnd, "beats": m.beats,
            "forced": bool(m.late)}


def review(m: Mission, day: dict[str, Any], played: dict[str, Any]) -> dict[str, Any]:
    """Kết quả một phiên đã xong: giá của người chơi và hệ thống, vùng khéo, lời giải thích từng nhịp."""
    mine, sys = average(played["fills"]), play_system(m, day)
    theirs = average(sys["fills"])
    pts = points(m, day, mine)
    beats = []
    for beat, e in zip(day["beats"], played["log"]):
        beats.append({"you": _action(e["u"], beat["a"]), "system": _action(None if e["why"] == "late" else e["sys"], beat["a"]),
                      "same": _same(e), "system_note": _system_note(m, beat, e), "you_note": _player_note(m, beat, e)})
    end = played["bell"]
    return {"mission": _mission_view(m), "ok": pts >= GOOD_SCORE or mine <= theirs + 1e-9, "good": pts >= GOOD_SCORE,
            "points": pts, "avg_vnd": price_vnd(m, mine), "system_avg_vnd": price_vnd(m, theirs), "par": round(par_of(m, day), 3),
            "fills": played["fills"], "system_fills": sys["fills"], "beats": beats,
            "bell": None if end is None else {"qty": end[1], "price_vnd": price_vnd(m, end[0])}}


# ------------------------------------------------------------------ kho ván

class OrderStore:
    def __init__(self, db: Database, now: Callable[[], datetime], *, rng: Callable[[], random.Random] | None = None) -> None:
        self.db = db
        self.now = now
        self.rng = rng or (lambda: random.Random(secrets.randbits(64)))

    def _conn(self) -> Any:
        ensure(self.db)
        return self.db.connect()

    def _row(self, c: Any, user: str, run_id: str) -> dict[str, Any]:
        r = c.execute("SELECT id, plan, picks, finished, seeds FROM order_runs WHERE id = ? AND user_key = ? AND rules = ?",
                      (run_id, user, RULES)).fetchone()
        if r is None:
            raise OrderDrillError("Không tìm thấy ván chơi.")
        return {"id": r[0], "plan": json.loads(r[1]), "picks": json.loads(r[2]), "finished": r[3], "seeds": r[4]}

    def _rewarded_today(self, c: Any, user: str) -> int:
        return int(c.execute("SELECT COUNT(*) FROM order_runs WHERE user_key = ? AND seeds > 0 AND finished >= ?",
                             (user, self.now().date().isoformat())).fetchone()[0])

    def home(self, user: str) -> dict[str, Any]:
        """Sảnh: ván đang dở (nếu có), luật thưởng."""
        with self._conn() as c:
            r = c.execute("SELECT id FROM order_runs WHERE user_key = ? AND finished IS NULL AND rules = ? "
                          "ORDER BY created DESC LIMIT 1", (user, RULES)).fetchone()
            run = self._row(c, user, r[0]) if r else None
        return {"active": self.view(run) if run else None, "missions": [_mission_view(m) for m in MISSIONS],
                "crates": CRATES, "seeds_pass": SEEDS_PASS, "seeds_fail": SEEDS_FAIL}

    @staticmethod
    def _state(run: dict[str, Any]) -> tuple[int, list[tuple[Mission, dict[str, Any], dict[str, Any]]]]:
        """(phiên đang chơi, các phiên đã có diễn biến); `picks` là danh sách các bậc đã chọn theo từng phiên."""
        played = [(BY_ID[d["id"]], d, play_day(BY_ID[d["id"]], d, p)) for d, p in zip(run["plan"], run["picks"])]
        return sum(1 for p in played if p[2]["done"]), played

    def view(self, run: dict[str, Any]) -> dict[str, Any]:
        """Trạng thái ván. Nhịp đang chơi chỉ có hàng trên các bậc và số người hai phía, không có diễn biến sắp tới."""
        n, played = self._state(run)
        beat = None
        if n < len(MISSIONS):
            m, day = MISSIONS[n], run["plan"][n]
            log = played[n][2]["log"] if len(played) > n else []
            b = day["beats"][len(log)]
            beat = {"mission": _mission_view(m), "beat": len(log) + 1, "rem": log[-1]["rem"] if log else CRATES, "a": b["a"],
                    "levels": b["q"][:SHOWN_LEVELS], "mine": b["mine"], "them": b["them"]}
        reviews = [review(*p) for p in played if p[2]["done"]]
        out: dict[str, Any] = {"id": run["id"], "session": n + 1, "sessions": len(MISSIONS), "crates": CRATES, "beat": beat,
                               "reviews": reviews, "finished": None}
        if n == len(MISSIONS):
            passed = sum(1 for r in reviews if r["ok"])
            out["finished"] = {"passed": passed, "score": round(sum(r["points"] for r in reviews) / len(reviews)),
                               "seeds": run["seeds"] or 0, "habit": habit([(p[1], p[2]) for p in played])}
        return out

    def start(self, user: str) -> dict[str, Any]:
        """Ván mới; ván đang dở (nếu có) bị bỏ, không thưởng."""
        now = self.now().isoformat(timespec="seconds")
        run = {"id": secrets.token_urlsafe(12), "plan": draw_plan(self.rng()), "picks": [], "finished": None, "seeds": None}
        with self._conn() as c:
            c.lock(f"order:{user}")
            c.execute("UPDATE order_runs SET finished = ?, updated = ?, seeds = 0 WHERE user_key = ? AND finished IS NULL",
                      (now, now, user))
            c.execute("INSERT INTO order_runs (id, user_key, plan, rules, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
                      (run["id"], user, json.dumps(run["plan"]), RULES, now, now))
        return self.view(run)

    def place(self, user: str, run_id: str, session: int, beat: int, step: int | None) -> dict[str, Any]:
        """Đặt lệnh ở nhịp `beat` của phiên `session` (từ 1). `step` là số bậc so với bậc đầu tiên có hàng (LO), None là MP."""
        if step is not None and not STEP_MIN <= step <= STEP_MAX:
            raise OrderDrillError("Bậc giá ngoài phạm vi đặt lệnh.")
        with self._conn() as c:
            c.lock(f"order:{user}")
            run = self._row(c, user, run_id)
            if run["finished"]:
                raise OrderDrillConflict("Ván này đã kết thúc.")
            n, played = self._state(run)
            done = len(played[n][2]["log"]) if len(played) > n else 0
            if session != n + 1 or beat != done + 1:
                raise OrderDrillConflict("Nhịp này đã đặt lệnh, tải lại ván để tiếp tục.")
            m, day = MISSIONS[n], run["plan"][n]
            b = day["beats"][done]
            if len(run["picks"]) == n:
                run["picks"].append([])
            run["picks"][n].append(None if step is None else b["a"] + step)
            now = self.now().isoformat(timespec="seconds")
            c.execute("UPDATE order_runs SET picks = ?, updated = ? WHERE id = ?", (json.dumps(run["picks"]), now, run_id))
            after = play_day(m, day, run["picks"][n])
            e, end = after["log"][-1], after["bell"]
            result = {"now": e["now"], "climbed": sum(1 for u, _ in e["fills"] if u >= b["a"]) if e["now"] else 0,
                      "wait": e["wait"], "rem": e["rem"], "move": b["mv"] * m.sign, "a": b["a"] + b["mv"],
                      "bell": None if end is None else {"qty": end[1], "price_vnd": price_vnd(m, end[0])}}
            extra: dict[str, Any] = {"dew": 0, "dew_note": None}
            if after["done"] and n + 1 == len(MISSIONS):
                extra = self._finish(c, user, run, now)
        return {**self.view(run), "result": result, **extra}

    def _finish(self, c: Any, user: str, run: dict[str, Any], now: str) -> dict[str, Any]:
        """Hết ván, trong giao dịch đang mở: lượt chơi, Hạt Mầm (nếu còn lượt thưởng hôm nay), Giọt Sương mỗi phiên đạt một."""
        f = self.view(run)["finished"]
        c.lock(f"arcade:{user}")
        capped = self._rewarded_today(c, user) >= DAILY_REWARDS
        seeds = 0 if capped else f["passed"] * SEEDS_PASS + (len(MISSIONS) - f["passed"]) * SEEDS_FAIL
        ref, bonus = f"order:{run['id']}", 0
        if seeds:
            c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, 'order', ?, ?, ?) "
                      "ON CONFLICT (user_key, ref) DO NOTHING", (user, ref, seeds, now))
            bonus = arcade.seed_bonus(c, user, ref, seeds, self.now())
        arcade.record_play(c, user, "order", ref, score=f["score"], won=f["passed"] >= WIN_SESSIONS, seeds=seeds,
                           detail={"rules": RULES, "passed": f["passed"]}, now=now)
        c.execute("UPDATE order_runs SET finished = ?, score = ?, seeds = ? WHERE id = ?", (now, f["score"], seeds, run["id"]))
        run.update(finished=now, seeds=seeds)
        dew, note = arcade.grant_dew(c, user, "order", ref, f["passed"], now=self.now())
        return {"dew": dew, "dew_note": note or ("not_met" if not f["passed"] else None), "bonus": bonus, "capped": capped,
                "daily_plays": DAILY_REWARDS}
