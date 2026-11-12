"""Mã mời đăng ký tài khoản (#34, docs/accounts.md). Cần máy chủ đã bật đăng nhập (WYCKOFF_AUTH_USER trong .env).

    python scripts/invite.py                            # tạo 1 mã, dùng 1 lần, hạn 14 ngày
    python scripts/invite.py --uses 5 --days 30 --note "nhóm thử tháng 11"
    python scripts/invite.py --list                     # danh sách mã mời và tài khoản
    python scripts/invite.py --revoke WYK-ABCD-EFGH     # thu hồi một mã

Dùng chung database Postgres với máy chủ (WYCKOFF_DATABASE_URL).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.db import DatabaseConfigError  # noqa: E402
from wyckoff.web.auth import Auth, AuthConfigError  # noqa: E402
from wyckoff.web.store import Settings, database  # noqa: E402


def main() -> int:
    p = argparse.ArgumentParser(description="Mã mời đăng ký tài khoản")
    p.add_argument("--uses", type=int, default=1, help="số tài khoản đăng ký được bằng mã này")
    p.add_argument("--days", type=float, default=14, help="số ngày còn hiệu lực (0: không hết hạn)")
    p.add_argument("--note", default="", help="ghi chú, ví dụ mời ai")
    p.add_argument("--list", action="store_true", help="liệt kê mã mời và tài khoản")
    p.add_argument("--revoke", metavar="MÃ", help="thu hồi một mã")
    args = p.parse_args()

    s = Settings()
    try:
        auth = Auth(s.auth_user, s.auth_password_hash, database(s))
    except (AuthConfigError, DatabaseConfigError) as exc:
        print(f"Lỗi cấu hình: {exc}", file=sys.stderr)
        return 2
    if not auth.enabled:
        print("Chưa bật đăng nhập: đặt WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH (scripts/set_password.py).", file=sys.stderr)
        return 2
    if args.revoke:
        if not auth.revoke_invite(args.revoke):
            print(f"Không có mã {args.revoke}.", file=sys.stderr)
            return 1
        print(f"Đã thu hồi {args.revoke}.")
        return 0
    if args.list:
        print("Mã mời:")
        for i in auth.invites():
            state = "đã thu hồi" if i.revoked else f"đã dùng {i.used}/{i.max_uses}"
            code = f"WYK-{i.code[3:7]}-{i.code[7:]}" if len(i.code) == 11 else i.code
            print(f"  {code}  {state}, hết hạn {i.expires or 'không'}  {i.note}")
        print("Tài khoản:")
        for a in auth.accounts():
            print(f"  {a.login}  {a.role}, {a.status}, tạo {a.created}")
        return 0
    if args.uses < 1:
        print("--uses phải từ 1.", file=sys.stderr)
        return 2
    code = auth.create_invite(max_uses=args.uses, days=args.days or None, note=args.note)
    print(code)
    print(f"Dùng được {args.uses} lần" + (f", hết hạn sau {args.days:g} ngày." if args.days else ", không hết hạn."))
    print(f"Gửi kèm link đăng ký: {s.public_url}/dang-ky")
    return 0


if __name__ == "__main__":
    sys.exit(main())
