"""Đăng ký địa chỉ webhook với PayOS (một lần, sau khi đã mở đường webhook ra internet).

    python scripts/payos_webhook.py --url https://wyckoff.example.vn --dry-run
    python scripts/payos_webhook.py --url https://wyckoff.example.vn

Địa chỉ đăng ký là `<url>/api/payments/webhook`. PayOS gọi thử địa chỉ đó khi đăng ký, nên máy chủ phải đang chạy
với cổng `payos`. Đọc khóa từ `.env` hoặc /run/secrets như máy chủ; không in khóa. Gọi ra ngoài nên cần `--yes`
nếu không dùng `--dry-run`.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff.payments import GatewayError, PayOSGateway  # noqa: E402
from wyckoff.web.app import WEBHOOK_PATH  # noqa: E402
from wyckoff.web.store import Settings  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", required=True, help="địa chỉ gốc công khai của hệ thống, không có đường dẫn")
    ap.add_argument("--dry-run", action="store_true", help="chỉ in địa chỉ sẽ đăng ký")
    ap.add_argument("--yes", action="store_true", help="xác nhận gọi PayOS")
    args = ap.parse_args()
    webhook = args.url.rstrip("/") + WEBHOOK_PATH
    if not webhook.startswith("https://"):
        print("Địa chỉ webhook phải dùng https.", file=sys.stderr)
        return 2
    print(f"Webhook sẽ đăng ký: {webhook}")
    if args.dry_run:
        return 0
    if not args.yes:
        print("Thêm --yes để gọi PayOS thật.", file=sys.stderr)
        return 2
    s = Settings()
    try:
        PayOSGateway(s.payos_client_id, s.payos_api_key, s.payos_checksum_key).confirm_webhook(webhook)
    except GatewayError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print("PayOS đã nhận webhook.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
