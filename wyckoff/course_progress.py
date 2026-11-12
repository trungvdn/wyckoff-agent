"""Tiến độ học khóa học, lưu ở server theo từng người dùng (roadmap #45, docs/course.md).

Hai bảng:
- `course_progress`: mỗi dòng một bài đã học xong (xem tới slide cuối).
- `course_position`: bài và slide mở gần nhất của mỗi khóa, để nút "Học tiếp" mở đúng chỗ.

Trước #45 tiến độ nằm ở `localStorage` của trình duyệt; `merge` nhận bản đó một lần: gộp các bài đã học, còn vị trí
gần nhất chỉ lấy khi server chưa có.
"""
from __future__ import annotations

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
        """`{done: [mã bài theo thứ tự học xong], last: {id, slide} | None}`."""
        with self._connect() as c:
            done = c.execute("SELECT lesson FROM course_progress WHERE user_key = ? AND course = ? ORDER BY finished_at, id",
                             (self.user, course)).fetchall()
            pos = c.execute("SELECT lesson, slide FROM course_position WHERE user_key = ? AND course = ?",
                            (self.user, course)).fetchone()
        return {"done": [r[0] for r in done], "last": {"id": pos[0], "slide": int(pos[1])} if pos else None}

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
