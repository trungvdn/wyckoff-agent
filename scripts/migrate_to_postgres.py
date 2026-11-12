"""Chép danh mục, kết quả quét, phiên đăng nhập và gói đăng ký từ các file SQLite sang Postgres (docs/database.md).

    python scripts/migrate_to_postgres.py --dry-run     # chỉ đếm số dòng sẽ chép, không ghi gì
    python scripts/migrate_to_postgres.py               # chép vào WYCKOFF_DATABASE_URL (đọc từ biến môi trường hoặc .env)

File SQLite lấy theo WYCKOFF_PORTFOLIO_DB, WYCKOFF_SCANNER_DB, WYCKOFF_AUTH_DB, WYCKOFF_BILLING_DB, WYCKOFF_LEGAL_DB (mặc định trong data/).
Database đích phải chưa có dữ liệu ở các bảng này. File SQLite giữ nguyên để quay lại được; chỉ được thêm bảng
schema_version và các cột còn thiếu (như máy chủ tự làm khi mở file).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.db import Database, DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.fmt import vn_int  # noqa: E402
from wyckoff.migrate import MigrateError, copy_sqlite_to_postgres  # noqa: E402
from wyckoff.web.store import Settings  # noqa: E402


def main() -> int:
    p = argparse.ArgumentParser(description="Chép dữ liệu SQLite sang Postgres")
    p.add_argument("--database-url", default=None, help="mặc định WYCKOFF_DATABASE_URL")
    p.add_argument("--dry-run", action="store_true", help="chỉ đếm, không ghi")
    args = p.parse_args()

    s = Settings()
    url = args.database_url or s.database_url
    if not url:
        print("Thiếu WYCKOFF_DATABASE_URL (đặt trong .env hoặc truyền --database-url).", file=sys.stderr)
        return 2
    sources = {"portfolio": s.portfolio_db, "scanner": s.scanner_db, "auth": s.auth_db, "billing": s.billing_db,
               "legal": s.legal_db}
    try:
        target = Database.from_url(url)
        # Dữ liệu một người dùng (trước #34) thuộc về admin trong .env, hoặc `local` khi chưa bật đăng nhập
        report = copy_sqlite_to_postgres(target, sources, dry_run=args.dry_run, owner=s.auth_user.strip() or "local")
    except (DatabaseConfigError, MigrateError) as exc:
        print(f"Không chép: {exc}", file=sys.stderr)
        return 1
    except DatabaseError as exc:
        print(f"Lỗi database ({type(exc).__name__}): {str(exc).splitlines()[0][:200]}", file=sys.stderr)
        return 1
    prefix = "[dry-run] sẽ chép" if args.dry_run else "Đã chép"
    for table, n in report.counts.items():
        print(f"{prefix} {table}: {vn_int(n)} dòng")
    for area in report.skipped:
        print(f"Bỏ qua {area}: không có file {sources[area]}")
    if not args.dry_run:
        print(f"Xong, vào {target.describe()}. Đặt WYCKOFF_DATABASE_URL cho máy chủ rồi khởi động lại.")
        target.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
