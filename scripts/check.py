"""Chạy trên máy đúng các bước CI (.github/workflows/ci.yml) trước khi push.

Repo private trên gói GitHub Free nên nhánh `main` không bắt buộc check `python`, `web` xanh mới merge được
(từ 14/11/2026). Chạy lệnh này trước mỗi lần push và trước khi merge PR.

    python scripts/check.py              # pytest -q, rồi typecheck, lint, build của web/
    python scripts/check.py --python     # chỉ pytest
    python scripts/check.py --web        # chỉ web/
    python scripts/check.py --no-build   # bỏ `npm run build` (bước lâu nhất)

Dừng ở bước lỗi đầu tiên và trả mã khác 0.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def steps(python: bool, web: bool, build: bool) -> list[tuple[str, list[str], Path]]:
    npm = shutil.which("npm") or "npm"   # npm.cmd trên Windows
    out = []
    if python:
        out.append(("pytest", [sys.executable, "-m", "pytest", "-q"], ROOT))
    if web:
        out += [(f"web {s}", [npm, "run", s], ROOT / "web") for s in ("typecheck", "lint")]
        if build:
            out.append(("web build", [npm, "run", "build"], ROOT / "web"))
    return out


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Chạy các bước CI trên máy trước khi push")
    p.add_argument("--python", action="store_true", help="chỉ chạy pytest")
    p.add_argument("--web", action="store_true", help="chỉ chạy typecheck, lint, build của web/")
    p.add_argument("--no-build", action="store_true", help="bỏ npm run build")
    args = p.parse_args()
    both = not args.python and not args.web

    results = []
    for name, cmd, cwd in steps(args.python or both, args.web or both, not args.no_build):
        print(f"\n=== {name} ===", flush=True)
        start = time.monotonic()
        code = subprocess.call(cmd, cwd=cwd)
        results.append((name, code, time.monotonic() - start))
        if code != 0:
            break

    print("\n=== Kết quả ===")
    for name, code, secs in results:
        print(f"  {'OK ' if code == 0 else 'LỖI'}  {name:<15} {secs:6.1f} giây")
    failed = [name for name, code, _ in results if code != 0]
    if failed:
        print(f"Không push: {failed[0]} lỗi.")
        return 1
    print("Tất cả xanh, có thể push.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
