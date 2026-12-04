"""Hành trình đầu tư (#95, docs/journey.md): bản đồ 5 chặng, mỗi chặng vài nhiệm vụ gắn với tính năng sẵn có.

Tiến độ tính tất định từ dữ liệu đã có của chính người dùng (`for_user`), không ghi thêm gì khi người dùng học hay đặt
lệnh: bài đã học (`course_progress`), quiz (`quiz_attempts`), thực hành trên số liệu thật (`practice_attempts`), Theo
dõi (`user_watchlist`), tài khoản ảo, lệnh, lệnh khớp, quy tắc bán của Đầu tư giả lập (`paper_accounts`, `paper_orders`, `paper_fills`, `paper_rules`, mọi tài khoản ảo của người đó, kể cả tài khoản giải).

Bảng mới duy nhất là `journey_claims`: lượt bấm Nhận thưởng của từng chặng và lượt mở rương kho báu (`CHESTS`, cột
`stage` là mã rương). Sao kinh nghiệm (XP) và Ngọc là tổng phần thưởng các chặng và rương đã nhận, chỉ để hiển thị: không đổi ra gói, tiền hay quyền gì (đổi Ngọc lấy hạn dùng sẽ là việc riêng,
phải đi qua `BillingStore.grant` và có thể lệ).

Nguyên tắc: thưởng theo quá trình học, thực hành và kỷ luật, không theo lãi lỗ hay ROI; số lệnh có ngưỡng nhỏ để không
khuyến khích giao dịch nhiều. Chặng sau mở khi chặng trước xong; chặng đã nhận thưởng giữ trạng thái xong kể cả khi dữ
liệu về sau giảm (bỏ một mã khỏi Theo dõi, đặt lại vốn).
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Callable, Iterator

from wyckoff import notifications as nt
from wyckoff.course_progress import MIGRATIONS as COURSE_MIGRATIONS
from wyckoff.db import Conn, Database, sql_step
from wyckoff.paper.store import MIGRATIONS as PAPER_MIGRATIONS
from wyckoff.watchlist import MIGRATIONS as WATCHLIST_MIGRATIONS

MIGRATIONS = [
    sql_step(1, "nhận thưởng hành trình",
             """CREATE TABLE IF NOT EXISTS journey_claims (
                 user_key TEXT NOT NULL,
                 stage TEXT NOT NULL,
                 xp INTEGER NOT NULL,
                 gems INTEGER NOT NULL,
                 claimed_at TEXT NOT NULL,
                 PRIMARY KEY (user_key, stage))"""),
]

QUIZ_PASS = 0.7   # quiz tính là đạt khi đúng từ 70% số câu


@dataclass(frozen=True)
class Mission:
    id: str
    title: str
    target: int
    href: str          # trang của tính năng để làm nhiệm vụ
    action: str        # chữ trên nút đi tới trang đó


@dataclass(frozen=True)
class Stage:
    id: str
    title: str
    goal: str
    xp: int
    gems: int
    missions: tuple[Mission, ...]


STAGES: tuple[Stage, ...] = (
    Stage("hoc-nen-tang", "Học nền tảng",
          "Nắm những điều cơ bản: cổ phiếu, sàn giao dịch, cách đặt lệnh và đọc bảng giá.", 100, 50, (
              Mission("intro-lessons", "Học xong 3 bài khóa Nhập môn chứng khoán", 3, "/khoa-hoc/nhap-mon", "Vào khóa Nhập môn"),
              Mission("quiz-pass", "Làm quiz đầu tiên và đúng từ 70% số câu", 1, "/khoa-hoc/nhap-mon", "Làm quiz"),
              Mission("paper-account", "Mở tài khoản Đầu tư giả lập (100 triệu tiền ảo)", 1, "/dau-tu-gia-lap", "Mở tài khoản"),
          )),
    Stage("thuc-hanh-gia-lap", "Thực hành giả lập",
          "Tập đặt lệnh với tiền ảo theo giá thật, quen với lô 100, bước giá, trần sàn và T+2.", 100, 50, (
              Mission("first-order", "Đặt lệnh đầu tiên ở Đầu tư giả lập", 1, "/dau-tu-gia-lap", "Đặt lệnh"),
              Mission("fills", "Có 3 lệnh được khớp", 3, "/dau-tu-gia-lap/so-lenh", "Xem Sổ lệnh"),
              Mission("reason", "Ghi lý do vào lệnh cho một lệnh", 1, "/dau-tu-gia-lap", "Đặt lệnh có lý do"),
          )),
    Stage("doc-thi-truong", "Đọc thị trường",
          "Tập đọc doanh nghiệp và trạng thái Wyckoff của cổ phiếu trước khi ra quyết định.", 150, 100, (
              Mission("basics-lessons", "Học xong 3 bài Phân tích cơ bản doanh nghiệp", 3, "/khoa-hoc/co-ban", "Vào khóa Cơ bản"),
              Mission("wyckoff-lessons", "Học xong 3 bài khóa Phương pháp Wyckoff", 3, "/khoa-hoc/wyckoff", "Vào khóa Wyckoff"),
              Mission("watch", "Thêm 3 mã vào danh sách Theo dõi", 3, "/danh-muc/theo-doi", "Mở Theo dõi"),
          )),
    Stage("quan-tri-rui-ro", "Quản trị danh mục và rủi ro",
          "Đặt trước điểm thoát, chia vốn cho nhiều mã và tự chốt vị thế theo quy tắc của mình.", 150, 100, (
              Mission("loss-rule", "Đặt một quy tắc Chốt lỗ ở Đầu tư giả lập", 1, "/dau-tu-gia-lap", "Đặt quy tắc"),
              Mission("diversify", "Mua ít nhất 3 mã khác nhau", 3, "/dau-tu-gia-lap/bang-gia", "Mở Bảng giá"),
              Mission("sell", "Bán chốt một vị thế", 1, "/dau-tu-gia-lap", "Đặt lệnh bán"),
          )),
    Stage("nha-dau-tu-ky-luat", "Nhà đầu tư kỷ luật",
          "Duy trì thói quen: thực hành đều đặn, luôn có quy tắc bán và học tới khi hiểu.", 200, 150, (
              Mission("sessions", "Có lệnh khớp ở 10 phiên khác nhau", 10, "/dau-tu-gia-lap/lich-su", "Xem Lịch sử"),
              Mission("rules-symbols", "Đặt quy tắc bán cho 3 mã", 3, "/dau-tu-gia-lap", "Đặt quy tắc"),
              Mission("quiz-many", "Đạt quiz ở 5 bài học khác nhau", 5, "/khoa-hoc", "Vào Khóa học"),
              Mission("practice", "Làm đạt thực hành trên số liệu thật ở 3 bài Phân tích cơ bản", 3, "/khoa-hoc/co-ban",
                      "Vào khóa Cơ bản"),
          )),
)

STAGE_IDS = tuple(s.id for s in STAGES)


@dataclass(frozen=True)
class Chest:
    """Rương kho báu trên đường mòn: mở được khi chặng `after` xong, thưởng riêng ngoài thưởng chặng."""
    id: str
    title: str
    after: str
    xp: int
    gems: int


# Rương đích cuối chặng 5 trên giao diện là phần thưởng của chính chặng 5, không phải rương riêng
CHESTS: tuple[Chest, ...] = (
    Chest("ruong-giua", "Rương kho báu", "thuc-hanh-gia-lap", 0, 50),
)


def _key(stage_id: str) -> str:
    return f"journey:{stage_id}:claimable"


class StageLocked(ValueError):
    """Chặng chưa mở hoặc chưa làm xong nhiệm vụ nên chưa nhận thưởng được."""


def _count(c: Conn, query: str, params: tuple[Any, ...]) -> int:
    row = c.execute(query, params).fetchone()
    return int(row[0] or 0) if row else 0


class JourneyStore:
    """Hành trình của một người dùng. `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, now: Callable[[], datetime], user: str = "") -> None:
        self.db = db
        self.now = now
        self.user = user
        # Bảng của các tính năng khác có thể chưa tạo (tiến trình chưa mở store đó): chạy migration của chúng trước
        for area, steps in (("course", COURSE_MIGRATIONS), ("watchlist", WATCHLIST_MIGRATIONS),
                            ("paper", PAPER_MIGRATIONS), ("journey", MIGRATIONS)):
            db.migrate(area, steps)
        nt.ensure(db)

    def for_user(self, user: str) -> JourneyStore:
        return JourneyStore(self.db, self.now, user)

    @contextmanager
    def _conn(self, write: bool = False) -> Iterator[Conn]:
        if not self.user:
            raise ValueError("JourneyStore cần for_user trước khi đọc, ghi")
        with self.db.connect(write=write) as c:
            yield c

    def _progress(self, c: Conn) -> dict[str, int]:
        """Số đếm của từng nhiệm vụ (chưa chặn ở `target`)."""
        u = (self.user,)

        def lessons(course: str) -> int:
            return _count(c, "SELECT COUNT(*) FROM course_progress WHERE user_key = ? AND course = ?", (self.user, course))

        passed = ("SELECT COUNT(DISTINCT course || '/' || lesson) FROM quiz_attempts "
                  "WHERE user_key = ? AND total > 0 AND score >= total * ?")
        quizzes = _count(c, passed, (self.user, QUIZ_PASS))
        return {
            "intro-lessons": lessons("nhap-mon"),
            "quiz-pass": quizzes,
            "paper-account": _count(c, "SELECT COUNT(*) FROM paper_accounts WHERE user_key = ?", u),
            "first-order": _count(c, "SELECT COUNT(*) FROM paper_orders WHERE user_key = ?", u),
            "fills": _count(c, "SELECT COUNT(DISTINCT order_id) FROM paper_fills WHERE user_key = ?", u),
            "reason": _count(c, "SELECT COUNT(*) FROM paper_orders WHERE user_key = ? AND reason_tag IS NOT NULL "
                                "AND reason_tag <> ''", u),
            "basics-lessons": lessons("co-ban"),
            "wyckoff-lessons": lessons("wyckoff"),
            "watch": _count(c, "SELECT COUNT(*) FROM user_watchlist WHERE user_key = ?", u),
            "loss-rule": _count(c, "SELECT COUNT(*) FROM paper_rules WHERE user_key = ? AND side = 'loss'", u),
            "diversify": _count(c, "SELECT COUNT(DISTINCT symbol) FROM paper_fills WHERE user_key = ? AND side = 'buy'", u),
            "sell": _count(c, "SELECT COUNT(*) FROM paper_fills WHERE user_key = ? AND side = 'sell'", u),
            "sessions": _count(c, "SELECT COUNT(DISTINCT session_date) FROM paper_fills WHERE user_key = ?", u),
            "rules-symbols": _count(c, "SELECT COUNT(DISTINCT symbol) FROM paper_rules WHERE user_key = ?", u),
            "quiz-many": quizzes,
            "practice": _count(c, "SELECT COUNT(DISTINCT course || '/' || lesson) FROM practice_attempts "
                                  "WHERE user_key = ? AND passed", u),
        }

    def _streak(self, c: Conn) -> int:
        """Chuỗi ngày học liên tục: số ngày liền nhau có học xong bài, làm quiz hoặc thực hành, tính tới hôm nay (hôm nay chưa học
        thì tính tới hôm qua, chuỗi chưa đứt). Ngày lấy từ 10 ký tự đầu của thời điểm ISO giờ Việt Nam đã lưu."""
        rows = c.execute("SELECT substr(finished_at, 1, 10) FROM course_progress WHERE user_key = ? "
                         "UNION SELECT substr(created_at, 1, 10) FROM quiz_attempts WHERE user_key = ? "
                         "UNION SELECT substr(created_at, 1, 10) FROM practice_attempts WHERE user_key = ?",
                         (self.user, self.user, self.user)).fetchall()
        days = {r[0] for r in rows}
        today = self.now().date()
        day = today if today.isoformat() in days else today - timedelta(days=1)
        n = 0
        while day.isoformat() in days:
            n += 1
            day = day - timedelta(days=1)
        return n

    def _claims(self, c: Conn) -> dict[str, dict[str, Any]]:
        rows = c.execute("SELECT stage, xp, gems, claimed_at FROM journey_claims WHERE user_key = ?", (self.user,)).fetchall()
        return {r[0]: {"xp": int(r[1]), "gems": int(r[2]), "claimed_at": r[3]} for r in rows}

    def _view(self, c: Conn) -> dict[str, Any]:
        progress = self._progress(c)
        claims = self._claims(c)
        stages: list[dict[str, Any]] = []
        prev_done = True
        for i, s in enumerate(STAGES, start=1):
            missions = [{"id": m.id, "title": m.title, "target": m.target, "count": min(progress[m.id], m.target),
                         "done": progress[m.id] >= m.target, "href": m.href, "action": m.action} for m in s.missions]
            claimed = s.id in claims
            complete = claimed or all(m["done"] for m in missions)
            # Chặng sau chỉ mở khi chặng trước xong: tối đa một chặng "current"
            status = "locked" if not prev_done else "done" if complete else "current"
            stages.append({"id": s.id, "number": i, "title": s.title, "goal": s.goal, "xp": s.xp, "gems": s.gems,
                           "status": status, "claimed": claimed, "claimable": status == "done" and not claimed,
                           "claimed_at": claims[s.id]["claimed_at"] if claimed else None,
                           "done_count": sum(1 for m in missions if m["done"]) if not claimed else len(missions),
                           "missions": missions})
            prev_done = status == "done"
        done = {s["id"] for s in stages if s["status"] == "done"}
        chests = [{"id": ch.id, "title": ch.title, "after": ch.after, "xp": ch.xp, "gems": ch.gems,
                   "status": "done" if ch.after in done else "locked", "claimed": ch.id in claims,
                   "claimable": ch.after in done and ch.id not in claims,
                   "claimed_at": claims[ch.id]["claimed_at"] if ch.id in claims else None} for ch in CHESTS]
        return {"xp": sum(v["xp"] for v in claims.values()), "gems": sum(v["gems"] for v in claims.values()),
                "xp_total": sum(s.xp for s in STAGES) + sum(ch.xp for ch in CHESTS),
                "gems_total": sum(s.gems for s in STAGES) + sum(ch.gems for ch in CHESTS),
                "streak": self._streak(c), "stages": stages, "chests": chests}

    def view(self) -> dict[str, Any]:
        with self._conn() as c:
            return self._view(c)

    def notify(self) -> int:
        """Chuông thông báo (docs/notifications.md#hành-trình): ghi tin cho chặng đã xong, rương đã tới mà chưa nhận
        thưởng; mỗi chặng một tin (khóa trùng thì bỏ qua). Trả số chặng, rương đang chờ nhận."""
        with self._conn(write=True) as c:
            view = self._view(c)
            waiting = [x for x in (*view["stages"], *view["chests"]) if x["claimable"]]
            for x in waiting:
                reward = ", ".join(t for t in (f"+{x['xp']} XP" if x["xp"] else "", f"+{x['gems']} Ngọc" if x["gems"] else "") if t)
                if "number" in x:
                    title, body = f"Xong chặng {x['number']}: {x['title']}", "Đủ nhiệm vụ của chặng."
                else:
                    title, body = f"{x['title']} đã mở được", "Đã qua chặng trước rương."
                nt.push(c, self.user, "journey", "stage_done" if "number" in x else "chest",
                        title, f"{body} Nhận thưởng {reward} ở trang Hành trình.", key=_key(x["id"]), at=self.now(),
                        data={"stage": x["id"], "title": x["title"], "number": x.get("number"), "xp": x["xp"],
                              "gems": x["gems"]},
                        link="/hanh-trinh")
            return len(waiting)

    def claim(self, stage_id: str) -> dict[str, Any]:
        """Nhận thưởng một chặng đã xong hoặc mở một rương đã tới. Nhận lại lần nữa không cộng thêm. Chưa xong thì ném
        StageLocked, mã không có thì KeyError."""
        reward: Stage | Chest | None = next((x for x in (*STAGES, *CHESTS) if x.id == stage_id), None)
        if reward is None:
            raise KeyError(stage_id)
        with self._conn(write=True) as c:
            c.lock(f"journey:{self.user}")
            view = self._view(c)
            row = next(x for x in (*view["stages"], *view["chests"]) if x["id"] == stage_id)
            if row["status"] != "done":
                raise StageLocked(stage_id)
            if not row["claimed"]:
                # Tin "chờ nhận thưởng" của chặng này coi như đã đọc
                c.execute("UPDATE user_notifications SET read_at = ? WHERE user_key = ? AND dedupe_key = ? "
                          "AND read_at IS NULL", (self.now().isoformat(timespec="seconds"), self.user, _key(stage_id)))
                c.execute("INSERT INTO journey_claims (user_key, stage, xp, gems, claimed_at) VALUES (?, ?, ?, ?, ?) "
                          "ON CONFLICT (user_key, stage) DO NOTHING",
                          (self.user, reward.id, reward.xp, reward.gems, self.now().isoformat(timespec="seconds")))
            return self._view(c)
