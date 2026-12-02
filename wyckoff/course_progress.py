"""Tiến độ học khóa học, lưu ở server theo từng người dùng (roadmap #45, docs/course.md).

Năm bảng:
- `course_progress`: mỗi dòng một bài đã học xong (xem tới slide cuối).
- `course_position`: bài và slide mở gần nhất của mỗi khóa, để nút "Học tiếp" mở đúng chỗ.
- `exercise_attempts`: mỗi lần nộp bài tập đánh dấu sự kiện (`wyckoff/exercises.py`): các dấu và số khớp với engine.
- `quiz_attempts`: mỗi lần nộp quiz của một bài (`wyckoff/course.py`): các lựa chọn và số câu đúng.
- `practice_attempts`: mỗi lần nộp thực hành trên số liệu thật của khóa Cơ bản (`wyckoff/fin_practice.py`, #100): mã,
  kỳ báo cáo, các lựa chọn và số câu đúng. Đạt thì bài cũng tính là đã học.

Trước #45 tiến độ nằm ở `localStorage` của trình duyệt; `merge` nhận bản đó một lần: gộp các bài đã học, còn vị trí
gần nhất chỉ lấy khi server chưa có.
"""
from __future__ import annotations

import json
from contextlib import contextmanager
from datetime import datetime
from typing import Any, Callable, Iterable, Iterator

from wyckoff.db import ID, Conn, Database, sql_step

MIGRATIONS = [
    sql_step(1, "tiến độ khóa học",
             f"""CREATE TABLE IF NOT EXISTS course_progress (
                 id {ID},
                 user_key TEXT NOT NULL,
                 course TEXT NOT NULL,
                 lesson TEXT NOT NULL,
                 finished_at TEXT NOT NULL,
                 UNIQUE (user_key, course, lesson))""",
             f"""CREATE TABLE IF NOT EXISTS course_position (
                 id {ID},
                 user_key TEXT NOT NULL,
                 course TEXT NOT NULL,
                 lesson TEXT NOT NULL,
                 slide INTEGER NOT NULL,
                 updated_at TEXT NOT NULL,
                 UNIQUE (user_key, course))"""),
    sql_step(2, "lượt làm bài tập",
             f"""CREATE TABLE IF NOT EXISTS exercise_attempts (
                 id {ID},
                 user_key TEXT NOT NULL,
                 course TEXT NOT NULL,
                 exercise TEXT NOT NULL,
                 marks TEXT NOT NULL,
                 matched INTEGER NOT NULL,
                 missed INTEGER NOT NULL,
                 extra INTEGER NOT NULL,
                 created_at TEXT NOT NULL)""",
             "CREATE INDEX IF NOT EXISTS exercise_attempts_user ON exercise_attempts (user_key, course, exercise)"),
    sql_step(3, "lượt làm quiz",
             f"""CREATE TABLE IF NOT EXISTS quiz_attempts (
                 id {ID},
                 user_key TEXT NOT NULL,
                 course TEXT NOT NULL,
                 lesson TEXT NOT NULL,
                 answers TEXT NOT NULL,
                 score INTEGER NOT NULL,
                 total INTEGER NOT NULL,
                 created_at TEXT NOT NULL)""",
             "CREATE INDEX IF NOT EXISTS quiz_attempts_user ON quiz_attempts (user_key, course, lesson)"),
    sql_step(4, "lượt làm thực hành trên số liệu thật",
             f"""CREATE TABLE IF NOT EXISTS practice_attempts (
                 id {ID},
                 user_key TEXT NOT NULL,
                 course TEXT NOT NULL,
                 lesson TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 period TEXT NOT NULL,
                 answers TEXT NOT NULL,
                 score INTEGER NOT NULL,
                 total INTEGER NOT NULL,
                 passed BOOLEAN NOT NULL,
                 created_at TEXT NOT NULL)""",
             "CREATE INDEX IF NOT EXISTS practice_attempts_user ON practice_attempts (user_key, course, lesson)"),
]


class CourseProgressStore:
    """Tiến độ của một người dùng (`for_user`); mọi câu SQL lọc theo `user_key`."""

    def __init__(self, db: Database, now: Callable[[], datetime], user: str = "") -> None:
        self.db = db
        self.now = now
        self.user = user

    def for_user(self, user: str) -> CourseProgressStore:
        return CourseProgressStore(self.db, self.now, user)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        if not self.user:
            raise ValueError("CourseProgressStore cần for_user(...) trước khi đọc, ghi.")
        self.db.migrate("course", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def _stamp(self) -> str:
        return self.now().isoformat(timespec="seconds")

    def get(self, course: str) -> dict[str, Any]:
        """`{done: [mã bài theo thứ tự học xong], last: {id, slide} | None, quiz: {mã bài: kết quả quiz},
        practice: {mã bài: kết quả thực hành}}`."""
        with self._connect() as c:
            done = c.execute("SELECT lesson FROM course_progress WHERE user_key = ? AND course = ? ORDER BY finished_at, id",
                             (self.user, course)).fetchall()
            pos = c.execute("SELECT lesson, slide FROM course_position WHERE user_key = ? AND course = ?",
                            (self.user, course)).fetchone()
            quiz = self._quiz_results(c, course)
            practice = self._practice_results(c, course)
        return {"done": [r[0] for r in done], "last": {"id": pos[0], "slide": int(pos[1])} if pos else None, "quiz": quiz,
                "practice": practice}

    def record(self, course: str, lesson: str, slide: int, finished: bool) -> dict[str, Any]:
        """Ghi bài và slide đang xem; `finished` đánh dấu bài đã học xong (không bỏ đánh dấu khi xem lại)."""
        at = self._stamp()
        with self._connect(write=True) as c:
            c.execute("INSERT INTO course_position (user_key, course, lesson, slide, updated_at) VALUES (?, ?, ?, ?, ?) "
                      "ON CONFLICT (user_key, course) DO UPDATE SET lesson = EXCLUDED.lesson, slide = EXCLUDED.slide, "
                      "updated_at = EXCLUDED.updated_at", (self.user, course, lesson, slide, at))
            if finished:
                self._finish(c, course, [lesson], at)
        return self.get(course)

    def merge(self, course: str, done: Iterable[str], last: dict[str, Any] | None) -> dict[str, Any]:
        """Nhận tiến độ cũ từ trình duyệt: thêm các bài đã học; vị trí gần nhất chỉ ghi khi server chưa có."""
        at = self._stamp()
        with self._connect(write=True) as c:
            self._finish(c, course, done, at)
            if last is not None:
                c.execute("INSERT INTO course_position (user_key, course, lesson, slide, updated_at) VALUES (?, ?, ?, ?, ?) "
                          "ON CONFLICT (user_key, course) DO NOTHING", (self.user, course, last["id"], last["slide"], at))
        return self.get(course)

    def _finish(self, c: Conn, course: str, lessons: Iterable[str], at: str) -> None:
        c.executemany("INSERT INTO course_progress (user_key, course, lesson, finished_at) VALUES (?, ?, ?, ?) "
                      "ON CONFLICT (user_key, course, lesson) DO NOTHING",
                      [(self.user, course, x, at) for x in dict.fromkeys(lessons)])

    def add_attempt(self, course: str, exercise: str, marks: list[dict[str, Any]], counts: dict[str, int]) -> dict[str, Any]:
        """Ghi một lần nộp bài tập; trả tóm tắt như `attempts`."""
        at = self._stamp()
        with self._connect(write=True) as c:
            c.execute("INSERT INTO exercise_attempts (user_key, course, exercise, marks, matched, missed, extra, created_at) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                      (self.user, course, exercise, json.dumps(marks), counts["matched"], counts["missed"], counts["extra"], at))
        return self.attempts(course)[exercise]

    def attempts(self, course: str) -> dict[str, dict[str, Any]]:
        """Theo từng bài tập: số lần nộp và kết quả lần gần nhất `{count, matched, missed, extra, at}`."""
        with self._connect() as c:
            rows = c.execute("SELECT exercise, matched, missed, extra, created_at, "
                             "COUNT(*) OVER (PARTITION BY exercise), "
                             "ROW_NUMBER() OVER (PARTITION BY exercise ORDER BY id DESC) "
                             "FROM exercise_attempts WHERE user_key = ? AND course = ?", (self.user, course)).fetchall()
        return {r[0]: {"count": int(r[5]), "matched": int(r[1]), "missed": int(r[2]), "extra": int(r[3]), "at": r[4]}
                for r in rows if int(r[6]) == 1}

    def add_quiz_attempt(self, course: str, lesson: str, answers: list[int], score: int, total: int) -> dict[str, Any]:
        """Ghi một lần nộp quiz; trả kết quả của bài như trong `get()["quiz"]`."""
        at = self._stamp()
        with self._connect(write=True) as c:
            c.execute("INSERT INTO quiz_attempts (user_key, course, lesson, answers, score, total, created_at) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?)", (self.user, course, lesson, json.dumps(answers), score, total, at))
            return self._quiz_results(c, course)[lesson]

    def _quiz_results(self, c: Conn, course: str) -> dict[str, dict[str, Any]]:
        """Theo từng bài: số lần nộp, kết quả lần gần nhất và điểm cao nhất `{count, score, total, best, at}`."""
        rows = c.execute("SELECT lesson, score, total, created_at, "
                         "COUNT(*) OVER (PARTITION BY lesson), MAX(score) OVER (PARTITION BY lesson), "
                         "ROW_NUMBER() OVER (PARTITION BY lesson ORDER BY id DESC) "
                         "FROM quiz_attempts WHERE user_key = ? AND course = ?", (self.user, course)).fetchall()
        return {r[0]: {"count": int(r[4]), "score": int(r[1]), "total": int(r[2]), "best": int(r[5]), "at": r[3]}
                for r in rows if int(r[6]) == 1}

    def add_practice_attempt(self, course: str, lesson: str, symbol: str, period: str, answers: list[int], score: int,
                             total: int, passed: bool) -> dict[str, Any]:
        """Ghi một lần nộp thực hành; đạt thì đánh dấu bài đã học. Trả kết quả của bài như trong `get()["practice"]`."""
        at = self._stamp()
        with self._connect(write=True) as c:
            c.execute("INSERT INTO practice_attempts (user_key, course, lesson, symbol, period, answers, score, total, "
                      "passed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                      (self.user, course, lesson, symbol, period, json.dumps(answers), score, total, passed, at))
            if passed:
                self._finish(c, course, [lesson], at)
            return self._practice_results(c, course)[lesson]

    def _practice_results(self, c: Conn, course: str) -> dict[str, dict[str, Any]]:
        """Theo từng bài: số lần nộp, lần gần nhất (mã, kỳ, điểm), đã từng đạt chưa và số mã khác nhau đã đạt
        `{count, symbol, period, score, total, passed, passed_symbols, at}`."""
        rows = c.execute("SELECT a.lesson, a.symbol, a.period, a.score, a.total, a.created_at, g.n, g.ok "
                         "FROM practice_attempts a JOIN (SELECT lesson, COUNT(*) AS n, "
                         "COUNT(DISTINCT CASE WHEN passed THEN symbol END) AS ok, MAX(id) AS last "
                         "FROM practice_attempts WHERE user_key = ? AND course = ? GROUP BY lesson) g ON a.id = g.last",
                         (self.user, course)).fetchall()
        return {r[0]: {"count": int(r[6]), "symbol": r[1], "period": r[2], "score": int(r[3]), "total": int(r[4]),
                       "passed": int(r[7]) > 0, "passed_symbols": int(r[7]), "at": r[5]} for r in rows}
