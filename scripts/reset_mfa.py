"""Tắt xác thực hai lớp của một tài khoản khi mất cả điện thoại lẫn mã khôi phục (#78, docs/accounts.md#xác-thực-hai-lớp).

    python scripts/reset_mfa.py                          # liệt kê tài khoản đã bật hai lớp
    python scripts/reset_mfa.py lan@vidu.vn --dry-run    # chỉ in việc sẽ làm
    python scripts/reset_mfa.py lan@vidu.vn              # tắt hai lớp, xóa khóa TOTP, mã khôi phục, mọi phiên

Trên VM: `docker compose -f docker-compose.azure.yml exec api python scripts/reset_mfa.py <login>`. Script cần quyền vào
database nên chỉ người quản trị máy chủ chạy được; không có route API nào làm việc này. Trước khi chạy, xác minh người
yêu cầu đúng là chủ tài khoản qua kênh khác (email đã xác minh, gặp trực tiếp). Không in khóa hay mã.
Sau khi chạy, người dùng đăng nhập bằng mật khẩu rồi bật lại hai lớp; admin và tài khoản đã kết nối DNSE bị chặn tới
khi bật lại (khi WYCKOFF_MFA_ENFORCE=1).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import mfa  # noqa: E402
from wyckoff.db import DatabaseConfigError  # noqa: E402
from wyckoff.sealed import SecretStore  # noqa: E402
from wyckoff.web.auth import MIGRATIONS  # noqa: E402
from wyckoff.web.store import Settings, database  # noqa: E402


def main() -> int:
    p = argparse.ArgumentParser(description="Tắt xác thực hai lớp của một tài khoản")
    p.add_argument("login", nargs="?", help="tên đăng nhập (email, hoặc tên admin trong .env)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi")
    args = p.parse_args()

    try:
        db = database(Settings())
    except DatabaseConfigError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    db.migrate("auth", MIGRATIONS)
    if not args.login:
        with db.connect() as c:
            rows = c.execute("SELECT login, mfa_enabled_at FROM accounts WHERE mfa_enabled_at IS NOT NULL "
                             "ORDER BY login").fetchall()
        if not rows:
            print(f"Chưa tài khoản nào bật hai lớp trong {db.describe()}.")
        for login, at in rows:
            print(f"{login}: bật từ {at}")
        return 0

    login = args.login.strip()
    with db.connect() as c:
        row = c.execute("SELECT id, login, mfa_enabled_at FROM accounts WHERE login = ? OR login = ?",
                        (login, login.lower())).fetchone()
        if row is None:
            print(f"Không có tài khoản {login!r}.", file=sys.stderr)
            return 2
        account_id, login, enabled_at = int(row[0]), row[1], row[2]
        sessions = c.execute("SELECT COUNT(*) FROM sessions WHERE account_id = ?", (account_id,)).fetchone()[0]
        codes = c.execute("SELECT COUNT(*) FROM auth_recovery_codes WHERE account_id = ? AND used_at IS NULL",
                          (account_id,)).fetchone()[0]
    state = f"bật từ {enabled_at}" if enabled_at else "chưa bật"
    print(f"{login}: hai lớp {state}, {codes} mã khôi phục còn dùng được, {sessions} phiên")
    if args.dry_run:
        print("[dry-run] Sẽ tắt hai lớp, xóa khóa TOTP và mã khôi phục, đăng xuất mọi phiên. Không ghi gì.")
        return 0
    with db.connect(write=True) as c:
        c.execute("UPDATE accounts SET mfa_enabled_at = NULL, mfa_last_step = NULL WHERE id = ?", (account_id,))
        c.execute("DELETE FROM auth_recovery_codes WHERE account_id = ?", (account_id,))
        c.execute("DELETE FROM sessions WHERE account_id = ?", (account_id,))
    store = SecretStore(db, login)
    for kind in (mfa.SECRET_KIND, mfa.PENDING_KIND):
        store.delete(kind)
    print(f"Đã tắt hai lớp của {login} và đăng xuất {sessions} phiên. Người dùng đăng nhập bằng mật khẩu rồi bật lại.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
