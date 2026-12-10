"""Chụp giao diện thật của Paper2Pro cho cảnh lật thẻ của video "Nhà đầu tư mới" (composition MXH-NguoiMoi).

    python remotion/scripts/mxh/nguoi-moi/chup_giao_dien.py --creds output/ui-demo.json [--base http://localhost:3000]

Cần web (`npm run dev`) và API (`serve.py`) đang chạy trên máy này, tài khoản thử của `scripts/seed_demo.py` (khóa
"paid"). Không in mật khẩu. Ảnh ghi vào remotion/public/mxh/nguoi-moi/ui-*.png. Chỉ chụp trang dùng mã DEMO hoặc
không có giá thị trường thật (docs/marketing.md, mục Ràng buộc nội dung).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "public" / "mxh" / "nguoi-moi"

# (tên file, đường dẫn, chờ thêm ms)
PAGES = [
    ("ui-khoa-hoc", "/khoa-hoc", 4000),
    ("ui-tro-choi", "/tro-choi", 5000),
    ("ui-dau-tu-gia-lap", "/dau-tu-gia-lap?ma=DEMO", 6000),
]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--creds", required=True)
    ap.add_argument("--base", default="http://localhost:3000")
    ap.add_argument("--only", nargs="*", help="chỉ chụp các tên file này")
    ap.add_argument("--theme", default="light", choices=["light", "dark"])
    args = ap.parse_args()
    acc = json.loads(Path(args.creds).read_text(encoding="utf-8"))["paid"]
    OUT.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2, base_url=args.base,
                                  locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", color_scheme=args.theme)
        page = ctx.new_page()
        page.goto("/dang-nhap")
        page.get_by_label("Email", exact=True).fill(acc["email"])
        page.get_by_label("Mật khẩu", exact=True).fill(acc["password"])
        page.get_by_role("button", name="Đăng nhập").click()
        page.wait_for_url(lambda u: "/dang-nhap" not in u, timeout=30_000)
        page.evaluate("() => { try { localStorage.setItem('has_seen_onboarding_guide', '1') } catch (e) {} }")
        for name, path, wait in PAGES:
            if args.only and name not in args.only:
                continue
            page.goto(path)
            page.wait_for_load_state("load")
            banner = page.get_by_role("button", name="Đóng thông báo")
            if banner.count():
                banner.first.click()
            page.wait_for_timeout(wait)
            page.screenshot(path=str(OUT / f"{name}.png"))
            print(f"{name}: {path}")
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
