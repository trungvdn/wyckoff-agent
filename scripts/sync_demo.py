"""Mã DEMO trên server: kiểm tra phân tích, báo cáo tài chính và cờ chỉ mở mã DEMO (docs/deploy.md#mã-demo).

Server tự sinh dữ liệu DEMO từ wyckoff/synthetic.py (giá) và `demo_report` (báo cáo tài chính), không đọc CSV trong
cache/, nên không có file nào phải đẩy lên. Script chạy trên máy này rồi qua ssh gọi chính nó trong container `api`
(`--local`) để xác nhận bản code trên VM dựng được DEMO đầy đủ, và in cờ `WYCKOFF_ANALYSIS_DEMO_ONLY` đang áp dụng.

    python scripts/sync_demo.py --host azureuser@<ip-VM> --dry-run   # chỉ in lệnh sẽ chạy trên VM
    python scripts/sync_demo.py --host azureuser@<ip-VM>             # kiểm tra trong container api trên VM
    python scripts/sync_demo.py --local                              # kiểm tra ngay trên máy đang chạy
"""
from __future__ import annotations

import argparse
import shlex
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

CONFIG = Path(__file__).resolve().parents[1] / "config" / "v3.yaml"


def check_local() -> int:
    """Dựng DEMO như API (`/api/analysis/DEMO`, `/api/stocks/DEMO/financials`); lỗi phần nào thì mã thoát 1."""
    from wyckoff.config import load_config
    from wyckoff.financials import DEMO_SYMBOL, demo_report, financial_view
    from wyckoff.service import DEFAULT_START, run_analysis
    from wyckoff.web.store import Settings

    failed = 0
    cfg = load_config(CONFIG)
    try:
        res = run_analysis(DEMO_SYMBOL, "1D", cfg, start=DEFAULT_START["1D"])
        cur = res.current()
        print(f"Phân tích {DEMO_SYMBOL} 1D: {len(res.df)} nến, nến cuối {res.df.index[-1]:%d/%m/%Y}, "
              f"{len(res.events)} sự kiện, pha hiện tại {cur.phase or 'chưa xác định'}")
    except Exception as exc:  # noqa: BLE001 - báo lỗi rồi kiểm tra phần còn lại
        failed += 1
        print(f"Phân tích {DEMO_SYMBOL} 1D: LỖI {exc}", file=sys.stderr)
    try:
        view = financial_view(demo_report())
        if not view.get("available"):
            raise RuntimeError("financial_view trả available = false")
        print(f"Báo cáo tài chính {DEMO_SYMBOL}: có số liệu")
    except Exception as exc:  # noqa: BLE001
        failed += 1
        print(f"Báo cáo tài chính {DEMO_SYMBOL}: LỖI {exc}", file=sys.stderr)
    on = Settings().analysis_demo_only
    print(f"WYCKOFF_ANALYSIS_DEMO_ONLY: {'bật, người dùng chỉ xem mã DEMO (admin không giới hạn)' if on else 'tắt, mở mọi mã'}")
    return 1 if failed else 0


def remote_command(remote_dir: str, compose: str, service: str) -> str:
    """Lệnh chạy trên VM: gọi script này với `--local` trong container của API (cùng bản code đang phục vụ)."""
    return (f"cd {shlex.quote(remote_dir)} && docker compose -f {shlex.quote(compose)} exec -T {shlex.quote(service)} "
            "python scripts/sync_demo.py --local")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Kiểm tra mã DEMO trên server (dữ liệu do server tự sinh, không đẩy file)")
    p.add_argument("--host", help="user@server để chạy kiểm tra qua ssh")
    p.add_argument("--local", action="store_true", help="kiểm tra ngay trên máy này (trong container khi gọi qua --host)")
    p.add_argument("--remote-dir", default="/opt/wyckoff-agent", help="thư mục code trên VM")
    p.add_argument("--compose", default="docker-compose.azure.yml", help="file docker compose trên VM")
    p.add_argument("--service", default="api", help="service chạy FastAPI")
    p.add_argument("--dry-run", action="store_true", help="chỉ in lệnh sẽ chạy, không kết nối server")
    args = p.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    if args.local:
        return check_local()
    if not args.host:
        p.error("cần --host, hoặc dùng --local")
    cmd = remote_command(args.remote_dir, args.compose, args.service)
    if args.dry_run:
        print(f"ssh {args.host} {shlex.quote(cmd)}")
        return 0
    return subprocess.run(["ssh", args.host, cmd], check=False).returncode


if __name__ == "__main__":
    raise SystemExit(main())
