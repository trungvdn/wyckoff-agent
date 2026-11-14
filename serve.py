"""Chạy API cho web dashboard (giao diện: cd web && npm run dev).

    python serve.py                         # http://127.0.0.1:8000/api/docs
    python serve.py --port 8080 --no-llm    # diễn giải theo mẫu, không gọi API
    python serve.py --host 0.0.0.0          # mở cho máy khác trong mạng: bắt buộc đã đặt mật khẩu (scripts/set_password.py)
"""
from __future__ import annotations

import argparse
import logging
import os
import sys


def main() -> int:
    p = argparse.ArgumentParser(description="Wyckoff Agent – API cho web dashboard")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--config", default=None)
    p.add_argument("--cache-dir", default=None)
    p.add_argument("--no-llm", action="store_true", help="dùng diễn giải theo mẫu, không gọi LLM")
    p.add_argument("--no-market", action="store_true", help="không dùng bối cảnh chỉ số thị trường")
    p.add_argument("--reload", action="store_true", help="tự nạp lại khi sửa code (phát triển)")
    args = p.parse_args()

    # Settings đọc biến môi trường khi tạo app (cả trong tiến trình con của --reload)
    for flag, env, value in ((args.config, "WYCKOFF_CONFIG", args.config), (args.cache_dir, "WYCKOFF_CACHE_DIR", args.cache_dir),
                             (args.no_llm, "WYCKOFF_NO_LLM", "1"), (args.no_market, "WYCKOFF_NO_MARKET", "1")):
        if flag:
            os.environ[env] = value
    # Lắng nghe ngoài máy này thì bắt buộc có đăng nhập: thiếu tài khoản, app báo lỗi và không khởi động
    if args.host not in {"127.0.0.1", "localhost", "::1"}:
        os.environ["WYCKOFF_AUTH_REQUIRED"] = "1"
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    # Khóa từ file mount vào /run/secrets (Azure Key Vault, #21): nạp trước khi bật bộ lọc log để bộ lọc biết giá trị cần che.
    # Đặt vào os.environ của tiến trình (uvicorn --reload kế thừa), không ghi ra đâu cả.
    from wyckoff.secret_files import load_secret_files
    loaded = load_secret_files()
    from wyckoff.logredact import install as redact_logs
    redact_logs()   # che khóa bí mật nếu lỡ lọt vào log (#21)
    if loaded:
        logging.getLogger("serve").info("Đọc khóa từ file: %s", ", ".join(loaded))

    # Báo lỗi cấu hình đăng nhập gọn một dòng thay vì traceback lúc uvicorn nạp app
    from wyckoff.db import DatabaseConfigError, DatabaseError
    from wyckoff.web.auth import Auth, AuthConfigError
    from wyckoff.web.store import Settings, database

    s = Settings()
    try:
        db = database(s)   # bắt buộc Postgres (#49): thiếu WYCKOFF_DATABASE_URL thì báo cách đặt
        db.check()         # kiểm tra kết nối trước, báo gọn một dòng
        Auth(s.auth_user, s.auth_password_hash, db, required=s.auth_required)
    except (AuthConfigError, DatabaseConfigError) as exc:
        print(f"Không khởi động: {exc}", file=sys.stderr)
        return 2
    except DatabaseError as exc:
        print(f"Không khởi động: không kết nối được {db.describe()} ({type(exc).__name__}).", file=sys.stderr)
        return 2
    from wyckoff.billing import BillingError, load_plans
    from wyckoff.legal import LegalError, load_docs
    from wyckoff.access import AccessConfigError, check_plans, load_tiers
    from wyckoff.llm_usage import UsageConfigError, load_prices
    from wyckoff.payments import GatewayConfigError, make_gateway
    try:
        load_plans(s.plans_path)
        check_plans(load_plans(s.plans_path, include_disabled=True), load_tiers(s.plans_path))
        load_prices(s.llm_prices_path)
        make_gateway(s.payment_gateway)
        load_docs(s.legal_operator, s.legal_contact)
    except (AccessConfigError, BillingError, GatewayConfigError, LegalError, UsageConfigError) as exc:
        print(f"Không khởi động: {exc}", file=sys.stderr)
        return 2

    import uvicorn

    uvicorn.run("wyckoff.web.app:create_app", factory=True, host=args.host, port=args.port, reload=args.reload)
    return 0


if __name__ == "__main__":
    sys.exit(main())
