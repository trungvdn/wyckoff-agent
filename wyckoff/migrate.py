"""Chép dữ liệu từ các file SQLite sang một database Postgres (roadmap #39). Dùng qua scripts/migrate_to_postgres.py.

Mỗi phần dữ liệu (danh mục, quét, đăng nhập, gói đăng ký) là một file SQLite; trên Postgres chúng nằm chung một
database, tên bảng không trùng nhau. Chép giữ nguyên id, xong thì đặt lại bộ đếm id và so số dòng từng bảng.
Database đích đã có dữ liệu thì từ chối, để không ghi đè hay trộn dữ liệu.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from wyckoff import billing, legal, portfolio, scanner
from wyckoff.db import Database, Migration
from wyckoff.web import auth

def areas(owner: str = portfolio.LOCAL_USER) -> dict[str, tuple[list[Migration], list[str]]]:
    """Các phần dữ liệu và bảng, theo thứ tự khóa ngoại (bảng được tham chiếu chép trước).
    `owner`: người nhận dữ liệu một người dùng cũ khi file SQLite chưa được tách theo người dùng (#34)."""
    return {
        "portfolio": (portfolio.migrations(owner), ["holdings", "rules", "alert_state", "alert_log",
                                                    "user_holdings", "user_rules", "user_alert_state", "user_alert_log"]),
        "scanner": (scanner.migrations(owner), ["scans", "scan_rows", "filters", "user_filters"]),
        "auth": (auth.MIGRATIONS, auth.TABLES),
        "billing": (billing.MIGRATIONS, ["users", "orders", "periods", "invoices", "payment_events"]),
        "legal": (legal.MIGRATIONS, ["consents"]),
    }


AREAS = areas()
ID_TABLES = {"consents", "rules", "alert_log", "filters", "users", "orders", "periods", "invoices", "payment_events",
             "user_rules", "user_alert_log", "user_filters", "accounts"}


class MigrateError(RuntimeError):
    """Không chép được; database đích không bị thay đổi."""


@dataclass
class Report:
    counts: dict[str, int] = field(default_factory=dict)       # bảng -> số dòng đã chép (hoặc sẽ chép khi dry-run)
    skipped: list[str] = field(default_factory=list)           # phần dữ liệu không có file SQLite


def _quote(column: str) -> str:
    return f'"{column}"'


def copy_sqlite_to_postgres(target: Database, sources: dict[str, str | Path], *, dry_run: bool = False,
                            owner: str = portfolio.LOCAL_USER) -> Report:
    """`sources`: phần dữ liệu -> file SQLite. Phần không có file thì bỏ qua."""
    AREAS = areas(owner)
    if target.kind != "postgres":
        raise MigrateError("Database đích phải là Postgres (WYCKOFF_DATABASE_URL=postgresql://...).")
    report = Report()
    found: dict[str, Database] = {}
    for area, path in sources.items():
        if area not in AREAS:
            raise MigrateError(f"Không biết phần dữ liệu {area!r}.")
        if Path(path).is_file():
            found[area] = Database.sqlite(path)
        else:
            report.skipped.append(area)

    # Đọc nguồn. Không dry-run thì cập nhật schema nguồn trước (như máy chủ tự làm khi mở), để cột mới có đủ
    data: dict[str, tuple[list[str], list[tuple]]] = {}
    for area, src in found.items():
        steps, tables = AREAS[area]
        if not dry_run:
            src.migrate(area, steps)
        with src.connect() as c:
            existing = c.tables()
            for table in tables:
                if table not in existing:
                    data[table] = ([], [])
                    continue
                cols = [r[1] for r in c.raw.execute(f"PRAGMA table_info({table})")]
                rows = c.raw.execute(f"SELECT {', '.join(_quote(x) for x in cols)} FROM {table}").fetchall()
                data[table] = (cols, rows)
                report.counts[table] = len(rows)
    if dry_run:
        return report

    for area in found:
        target.migrate(area, AREAS[area][0])
    with target.connect(write=True) as c:
        c.lock("migrate_to_postgres")
        for area in found:
            for table in AREAS[area][1]:
                if c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]:
                    raise MigrateError(f"Bảng {table} trên Postgres đã có dữ liệu: dừng để không trộn hay ghi đè.")
        for area in found:
            for table in AREAS[area][1]:
                cols, rows = data[table]
                if not rows:
                    continue
                target_cols = c.columns(table)
                keep = [i for i, col in enumerate(cols) if col in target_cols]
                names = ", ".join(_quote(cols[i]) for i in keep)
                marks = ", ".join("?" for _ in keep)
                c.executemany(f"INSERT INTO {table} ({names}) VALUES ({marks})", [tuple(r[i] for i in keep) for r in rows])
                if table in ID_TABLES:
                    c.execute(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), MAX(id)) FROM {table}")
        for table, n in report.counts.items():
            got = c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            if got != n:
                raise MigrateError(f"Bảng {table}: chép {n} dòng nhưng Postgres có {got}. Đã hủy, không ghi gì.")
    return report
