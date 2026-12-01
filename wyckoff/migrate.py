"""Chép dữ liệu từ các file SQLite cũ sang Postgres (roadmap #39, #49). Dùng qua scripts/migrate_to_postgres.py.

Từ #49 máy chủ chỉ dùng Postgres; đây là chỗ duy nhất còn đọc SQLite (thư viện chuẩn `sqlite3`, chỉ đọc).
File cũ có thể thuộc bất kỳ phiên bản schema nào: trước khi có cột mới (`alerts_enabled`, `sufficient`, `side`) hay
trước khi tách dữ liệu theo người dùng (#34). Cột thiếu được điền giá trị mặc định như migration vẫn làm, và dữ liệu
một người dùng được gán cho `owner` (admin trong .env, hoặc `local`).

Chép trong một giao dịch, giữ nguyên id, đặt lại bộ đếm id, so số dòng từng bảng. Database đích đã có dữ liệu ở các
bảng này thì từ chối, để không ghi đè hay trộn dữ liệu. File SQLite không bị sửa.
"""
from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from wyckoff import billing, legal, portfolio, scanner
from wyckoff.db import Conn, Database, Migration, reset_identity
from wyckoff.web import auth

# Bảng chép theo thứ tự khóa ngoại: bảng được tham chiếu chép trước
TABLES: dict[str, list[str]] = {
    "portfolio": ["holdings", "rules", "alert_state", "alert_log", "user_holdings", "user_rules", "user_alert_state", "user_alert_log"],
    "scanner": ["scans", "scan_rows", "filters", "user_filters"],
    "auth": auth.TABLES,
    "billing": ["users", "orders", "periods", "invoices", "payment_events"],
    "legal": ["consents"],
}
ID_TABLES = {"consents", "rules", "alert_log", "filters", "users", "orders", "periods", "invoices", "payment_events",
             "user_rules", "user_alert_log", "user_filters", "accounts"}
# Cột có từ các bản sau: file cũ thiếu thì điền như migration `add_column_step` (theo từng dòng)
_FILL: dict[str, dict[str, Any]] = {
    "holdings": {"alerts_enabled": lambda row: 1},
    "rules": {"sufficient": lambda row: 0, "side": lambda row: "profit" if row.get("kind") == "profit_pct" else "loss"},
    "user_rules": {"vol_min": lambda row: 0.0, "min_sessions": lambda row: 1},   # #38: quy tắc cũ không có điều kiện thêm
    "sessions": {"account_id": lambda row: 0},
    "invites": {"guest_days": lambda row: 0},   # #59: mã mời cũ không kèm gói khách mời
    # #98: tài khoản người dùng đã hoạt động trước khi có kích hoạt bằng mã mời tính là đã kích hoạt
    "accounts": {"activated_at": lambda row: (row.get("verified_at") or row.get("created"))
                 if row.get("role") != "admin" and row.get("status") in ("active", "locked") else None},
}


def migrations(owner: str) -> dict[str, list[Migration]]:
    return {
        "portfolio": portfolio.migrations(owner),
        "scanner": scanner.migrations(owner),
        "auth": auth.MIGRATIONS,
        "billing": billing.MIGRATIONS,
        "legal": legal.MIGRATIONS,
    }


class MigrateError(RuntimeError):
    """Không chép được; database đích không bị thay đổi."""


@dataclass
class Report:
    counts: dict[str, int] = field(default_factory=dict)       # bảng -> số dòng đã chép (hoặc sẽ chép khi dry-run)
    skipped: list[str] = field(default_factory=list)           # phần dữ liệu không có file SQLite


def _read(path: Path, tables: list[str]) -> dict[str, list[dict[str, Any]]]:
    """Đọc các bảng có trong file SQLite (mở chỉ đọc)."""
    out: dict[str, list[dict[str, Any]]] = {}
    with closing(sqlite3.connect(f"file:{path}?mode=ro", uri=True)) as conn:
        conn.row_factory = sqlite3.Row
        existing = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        for table in tables:
            if table in existing:
                out[table] = [dict(r) for r in conn.execute(f'SELECT * FROM "{table}"')]
    return out


def copy_sqlite_to_postgres(target: Database, sources: dict[str, str | Path], *, dry_run: bool = False,
                            owner: str = portfolio.LOCAL_USER) -> Report:
    """`sources`: phần dữ liệu -> file SQLite. Phần không có file thì bỏ qua."""
    report = Report()
    data: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for area, path in sources.items():
        if area not in TABLES:
            raise MigrateError(f"Không biết phần dữ liệu {area!r}.")
        if not Path(path).is_file():
            report.skipped.append(area)
            continue
        try:
            data[area] = _read(Path(path), TABLES[area])
        except sqlite3.Error as exc:
            raise MigrateError(f"Không đọc được {path}: {exc}") from None
        for table, rows in data[area].items():
            report.counts[table] = len(rows)
    if dry_run:
        return report

    steps = migrations(owner)
    for area in data:
        target.migrate(area, steps[area])
    with target.connect(write=True) as c:
        c.lock("migrate_to_postgres")
        for area in data:
            for table in TABLES[area]:
                if c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]:
                    raise MigrateError(f"Bảng {table} trên Postgres đã có dữ liệu: dừng để không trộn hay ghi đè.")
        for area, tables in data.items():
            for table, rows in tables.items():
                _insert(c, table, rows)
        # File cũ chưa tách theo người dùng (#34): migration đích đã chạy khi bảng cũ còn trống, nên chép lại ở đây
        if "portfolio" in data:
            portfolio.copy_legacy(c, owner)
        if "scanner" in data:
            scanner.copy_legacy(c, owner)
        for area, tables in data.items():
            for table, rows in tables.items():
                got = c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                if got != len(rows):
                    raise MigrateError(f"Bảng {table}: chép {len(rows)} dòng nhưng Postgres có {got}. Đã hủy, không ghi gì.")
    return report


def _insert(c: Conn, table: str, rows: list[dict[str, Any]]) -> None:
    if not rows:
        return
    target_cols = c.columns(table)
    fill = {k: f for k, f in _FILL.get(table, {}).items() if k not in rows[0]}
    cols = [k for k in rows[0] if k in target_cols] + [k for k in fill if k in target_cols]
    names = ", ".join(f'"{k}"' for k in cols)
    marks = ", ".join("?" for _ in cols)
    values = [tuple(row[k] if k in row else fill[k](row) for k in cols) for row in rows]
    c.executemany(f"INSERT INTO {table} ({names}) VALUES ({marks})", values)
    if table in ID_TABLES and "id" in cols:
        reset_identity(c, table)
