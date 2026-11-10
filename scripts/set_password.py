"""Đặt tài khoản đăng nhập cho dashboard (docs/deploy.md, mục Đăng nhập).

    python scripts/set_password.py                 # hỏi tên và mật khẩu, in hai dòng để dán vào .env
    python scripts/set_password.py --write         # ghi thẳng vào .env ở gốc repo
    python scripts/set_password.py --user trung    # không hỏi tên

Mật khẩu không hiện khi gõ và không được lưu: file .env chỉ chứa chuỗi băm scrypt.
Đổi xong phải khởi động lại `serve.py`; mọi phiên đăng nhập cũ hết hiệu lực.
"""
from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.web.auth import MAX_PASSWORD_CHARS, MIN_PASSWORD_CHARS, hash_password  # noqa: E402

KEYS = ("WYCKOFF_AUTH_USER", "WYCKOFF_AUTH_PASSWORD_HASH")


def update_env_file(path: Path, values: dict[str, str]) -> None:
    """Thay dòng KEY=... đã có, thêm dòng mới ở cuối; giữ nguyên các dòng khác và kiểu xuống dòng."""
    raw = path.read_bytes().decode("utf-8") if path.exists() else ""
    newline = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.splitlines()
    left = dict(values)
    for i, line in enumerate(lines):
        key = line.split("=", 1)[0].strip()
        if "=" in line and key in left:
            lines[i] = f"{key}={left.pop(key)}"
    lines += [f"{key}={value}" for key, value in left.items()]
    path.write_bytes((newline.join(lines) + newline).encode("utf-8"))


def main() -> int:
    p = argparse.ArgumentParser(description="Đặt tài khoản đăng nhập cho dashboard")
    p.add_argument("--user", default=None, help="tên đăng nhập (không có thì hỏi)")
    p.add_argument("--write", action="store_true", help="ghi vào file .env thay vì in ra")
    p.add_argument("--env-file", default=str(ROOT / ".env"))
    args = p.parse_args()

    user = (args.user or input("Tên đăng nhập: ")).strip()
    if not user or len(user) > 64 or any(c.isspace() for c in user):
        print("Tên đăng nhập gồm 1–64 ký tự, không có khoảng trắng.", file=sys.stderr)
        return 2
    password = getpass.getpass("Mật khẩu: ")
    if not MIN_PASSWORD_CHARS <= len(password) <= MAX_PASSWORD_CHARS:
        print(f"Mật khẩu cần {MIN_PASSWORD_CHARS}–{MAX_PASSWORD_CHARS} ký tự.", file=sys.stderr)
        return 2
    if getpass.getpass("Nhập lại mật khẩu: ") != password:
        print("Hai lần nhập không khớp.", file=sys.stderr)
        return 2

    values = dict(zip(KEYS, (user, hash_password(password))))
    if args.write:
        update_env_file(Path(args.env_file), values)
        print(f"Đã ghi {', '.join(KEYS)} vào {args.env_file}. Khởi động lại serve.py để áp dụng.")
    else:
        print("Dán hai dòng sau vào file .env rồi khởi động lại serve.py:\n")
        for key, value in values.items():
            print(f"{key}={value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
