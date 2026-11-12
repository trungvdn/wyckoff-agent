"""Điều khoản sử dụng, chính sách quyền riêng tư, miễn trừ trách nhiệm (roadmap #40, docs/legal.md).

Văn bản là Markdown trong `config/legal/<slug>.md`, có phần đầu YAML (title, version, updated). Giai đoạn 1 là
bản nháp, chưa qua thẩm định pháp lý (#48). `{{operator}}`, `{{contact}}` được thay bằng cấu hình; chưa đặt thì
giữ chỗ trống để trang hiện cảnh báo.

Sự đồng ý ghi theo từng văn bản và phiên bản. Tăng `version` của một văn bản thì người dùng phải đồng ý lại.
"""
from __future__ import annotations

import threading
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Iterator

import yaml

from wyckoff.db import Conn, Database, open_database, sql_step

LEGAL_DIR = Path(__file__).resolve().parents[1] / "config" / "legal"
DOC_ORDER = ("dieu-khoan", "quyen-rieng-tu", "mien-tru")
OPERATOR_PLACEHOLDER = "[TÊN ĐƠN VỊ VẬN HÀNH]"
CONTACT_PLACEHOLDER = "[EMAIL LIÊN HỆ]"


class LegalError(ValueError):
    """Văn bản thiếu hoặc sai định dạng; máy chủ không khởi động."""


@dataclass(frozen=True)
class LegalDoc:
    slug: str
    title: str
    version: int
    updated: str      # YYYY-MM-DD
    body: str         # Markdown đã thay thông tin liên hệ
    missing_contact: bool

    def summary(self) -> dict[str, Any]:
        return {"slug": self.slug, "title": self.title, "version": self.version, "updated": self.updated}


def load_docs(operator: str = "", contact: str = "", directory: str | Path | None = None) -> dict[str, LegalDoc]:
    folder = Path(directory or LEGAL_DIR)
    operator, contact = operator.strip(), contact.strip()
    docs: dict[str, LegalDoc] = {}
    for slug in DOC_ORDER:
        path = folder / f"{slug}.md"
        try:
            text = path.read_text(encoding="utf-8")
            _, head, body = text.split("---", 2)
            meta = yaml.safe_load(head) or {}
            title, version, updated = str(meta["title"]), int(meta["version"]), str(meta["updated"])
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise LegalError(f"Văn bản {path} thiếu hoặc sai phần đầu (title, version, updated).") from exc
        if version < 1:
            raise LegalError(f"{path}: version phải từ 1.")
        uses_contact = "{{operator}}" in body or "{{contact}}" in body
        body = body.replace("{{operator}}", operator or OPERATOR_PLACEHOLDER).replace("{{contact}}", contact or CONTACT_PLACEHOLDER)
        docs[slug] = LegalDoc(slug, title, version, updated, body.strip() + "\n",
                              uses_contact and not (operator and contact))
    return docs


MIGRATIONS = [
    sql_step(1, "đồng ý điều khoản",
             """CREATE TABLE IF NOT EXISTS consents (
                 id {id},
                 username TEXT NOT NULL,
                 doc TEXT NOT NULL,
                 version INTEGER NOT NULL,
                 accepted_at TEXT NOT NULL,
                 UNIQUE (username, doc, version))"""),
]


class ConsentStore:
    """Ghi và kiểm tra sự đồng ý. Ghi nhớ trong bộ nhớ người đã đồng ý bản hiện hành để không hỏi database mỗi yêu cầu."""

    def __init__(self, target: str | Path | Database, docs: dict[str, LegalDoc], now: Callable[[], Any]) -> None:
        self.db = open_database(target)
        self.docs = docs
        self.now = now
        self._ok: set[str] = set()
        self._lock = threading.Lock()

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("legal", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def pending(self, username: str) -> list[LegalDoc]:
        """Văn bản (bản hiện hành) người này chưa đồng ý."""
        if username in self._ok:
            return []
        with self._connect() as c:
            rows = c.execute("SELECT doc, version FROM consents WHERE username = ?", (username,)).fetchall()
        accepted = {(r[0], int(r[1])) for r in rows}
        missing = [d for d in self.docs.values() if (d.slug, d.version) not in accepted]
        if not missing:
            with self._lock:
                self._ok.add(username)
        return missing

    def accept(self, username: str, versions: dict[str, int]) -> None:
        """Ghi đồng ý cho đúng các bản hiện hành. Thiếu văn bản hay sai phiên bản thì ném LegalError."""
        current = {d.slug: d.version for d in self.docs.values()}
        if versions != current:
            raise LegalError("Văn bản đã có bản mới. Tải lại trang để đọc bản hiện hành.")
        at = self.now().isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            for slug, version in current.items():
                exists = c.execute("SELECT 1 FROM consents WHERE username = ? AND doc = ? AND version = ?",
                                   (username, slug, version)).fetchone()
                if not exists:
                    c.execute("INSERT INTO consents (username, doc, version, accepted_at) VALUES (?, ?, ?, ?)",
                              (username, slug, version, at))
        with self._lock:
            self._ok.add(username)

    def history(self, username: str) -> list[dict[str, Any]]:
        with self._connect() as c:
            rows = c.execute("SELECT doc, version, accepted_at FROM consents WHERE username = ? ORDER BY id",
                             (username,)).fetchall()
        return [{"doc": r[0], "version": int(r[1]), "accepted_at": r[2]} for r in rows]
