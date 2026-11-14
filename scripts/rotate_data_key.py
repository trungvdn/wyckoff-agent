"""Mã hóa lại token của người dùng bằng khóa dữ liệu mới (roadmap #21, bước 3; docs/database.md#đổi-khóa-dữ-liệu).

    python scripts/rotate_data_key.py --dry-run     # đếm số dòng sẽ mã hóa lại, không ghi
    python scripts/rotate_data_key.py               # mã hóa lại bằng WYCKOFF_DATA_KEY
    python scripts/rotate_data_key.py --new-key     # in một khóa mới (chỉ in khi được yêu cầu)

Trước khi chạy: khóa mới ở WYCKOFF_DATA_KEY, khóa cũ ở WYCKOFF_DATA_KEY_OLD. Không in giá trị token nào.
Dùng chung database Postgres với máy chủ (WYCKOFF_DATABASE_URL).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.db import DatabaseConfigError  # noqa: E402
from wyckoff.sealed import DataKeyInvalid, DataKeyMissing, Keyring, new_key, rotate  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Mã hóa lại token của người dùng bằng khóa dữ liệu hiện tại")
    p.add_argument("--dry-run", action="store_true", help="chỉ đếm, không ghi")
    p.add_argument("--new-key", action="store_true", help="in một khóa mới rồi thoát")
    args = p.parse_args(argv)

    if args.new_key:
        print(new_key())
        return 0
    try:
        keyring = Keyring.from_env()
        keyring.current_id
    except (DataKeyMissing, DataKeyInvalid) as exc:
        print(f"Lỗi khóa dữ liệu: {exc}", file=sys.stderr)
        return 2
    from wyckoff.web.store import Settings, database
    try:
        db = database(Settings())
    except DatabaseConfigError as exc:
        print(f"Lỗi cấu hình: {exc}", file=sys.stderr)
        return 2
    r = rotate(db, keyring, dry_run=args.dry_run)
    verb = "sẽ mã hóa lại" if args.dry_run else "đã mã hóa lại"
    print(f"{r.total} dòng: {r.current} đã dùng khóa hiện tại, {r.rewrapped} {verb}, {r.unreadable} không đọc được.")
    if r.unreadable:
        print("Có dòng không đọc được bằng khóa nào đang có: giữ WYCKOFF_DATA_KEY_OLD, tìm lại khóa đã dùng "
              "(Key Vault giữ các phiên bản cũ) trước khi bỏ khóa cũ.", file=sys.stderr)
        return 1
    if not args.dry_run and r.rewrapped:
        print("Kiểm tra lại bằng --dry-run, rồi mới xóa WYCKOFF_DATA_KEY_OLD.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
