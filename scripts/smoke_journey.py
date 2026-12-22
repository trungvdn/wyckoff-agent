"""Người dùng ảo: chạy hành trình bài học đầu -> đặt lệnh giả lập -> xem kết quả khớp và cảnh báo trên một server đang chạy
(docs/ui-tests.md#người-dùng-ảo-trên-server-thật).

Đăng ký và nhập mã mời làm tay một lần (cần đọc email). Cần Playwright: `pip install -r requirements-ui.txt` rồi
`python -m playwright install chromium`.

    python scripts/smoke_journey.py dat --url https://wyckoff.example.com --dry-run   # đăng nhập, chọn mã, không ghi
    python scripts/smoke_journey.py dat --url https://wyckoff.example.com             # trước 14:45 ngày giao dịch
    python scripts/smoke_journey.py kiem-tra --url https://wyckoff.example.com        # sau 16:30 cùng ngày

Email, mật khẩu lấy từ WYCKOFF_E2E_EMAIL, WYCKOFF_E2E_PASSWORD; thiếu thì script hỏi (mật khẩu không hiện). Không
ghi mật khẩu ra file. Chỉ dùng tài khoản thử: script đặt lệnh mua giả lập, thêm quy tắc bán và bật cảnh báo email.
"""
from __future__ import annotations

import argparse
import getpass
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]

COURSE = "wyckoff"
QUANTITY = 100
RULE_KIND = "below_sma_fast"   # đóng cửa dưới đường: chọn mã đang ở dưới đường thì quy tắc đạt ngay phiên khớp
CANDIDATES = "HPG,VNM,FPT,MWG,SSI,VIC,VCB,TCB,MSN,GAS"
OUT = ROOT / "output"


class StepError(Exception):
    """Một bước của hành trình không đạt."""


def say(ok: bool | None, text: str) -> None:
    print(f"{ {True: '[ĐẠT] ', False: '[CHƯA]', None: '[..]  '}[ok]} {text}")


def api(page, path: str) -> dict:
    """GET bằng fetch trong trang, dùng cookie của phiên đang đăng nhập."""
    out = page.evaluate(
        "async (p) => { const r = await fetch(p, {cache: 'no-store'});"
        " return {status: r.status, body: await r.json().catch(() => null)}; }", path)
    if out["status"] != 200:
        raise StepError(f"{path} trả {out['status']}: {out['body']}")
    return out["body"]


def login(page, email: str, password: str) -> None:
    page.goto("/dang-nhap")
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Mật khẩu", exact=True).fill(password)
    page.get_by_role("button", name="Đăng nhập").click()
    page.wait_for_url(lambda u: "/dang-nhap" not in u)
    session = api(page, "/api/auth/session")
    if not session.get("authenticated"):
        raise StepError("Đăng nhập xong nhưng chưa có phiên (còn bước mã mời hoặc đồng ý điều khoản).")
    if session.get("role") == "admin":
        raise StepError("Đây là tài khoản admin: admin bỏ qua phân quyền, hãy dùng tài khoản người dùng thường.")
    say(True, "Đăng nhập")


def first_lesson(page) -> dict:
    return api(page, f"/api/courses/{COURSE}")["chapters"][0]["parts"][0]["lessons"][0]


def learn(page) -> None:
    from playwright.sync_api import expect

    lesson = first_lesson(page)
    page.goto(f"/khoa-hoc/{COURSE}/{lesson['id']}")
    slides = page.get_by_label(re.compile(r"^Slide \d+ trên \d+$"))
    expect(slides).to_be_visible()
    total = lesson["slides"]
    for _ in range(3):   # phím End chỉ có tác dụng sau khi trang đã gắn xong sự kiện
        page.keyboard.press("End")
        if slides.get_attribute("aria-label") == f"Slide {total} trên {total}":
            break
        page.wait_for_timeout(1000)
    expect(slides).to_have_attribute("aria-label", f"Slide {total} trên {total}")
    page.wait_for_function(
        "async ([c, id]) => (await (await fetch(`/api/courses/${c}/progress`, {cache: 'no-store'})).json()).done.includes(id)",
        arg=[COURSE, lesson["id"]])
    say(True, f"Học xong bài {lesson['id']}: {lesson['title']}")

    if not lesson["quiz"]:
        say(None, "Bài này chưa có quiz, bỏ qua")
        return
    page.get_by_role("tab", name=re.compile("Quiz")).click()
    question = page.locator("[aria-labelledby='quiz-question']")
    for i in range(lesson["quiz"]):   # chọn đáp án đầu: kiểm tra luồng làm bài, không cần đúng
        expect(page.get_by_text(f"Câu {i + 1}/{lesson['quiz']}", exact=True)).to_be_visible()
        question.get_by_role("button").first.click()
        last = i == lesson["quiz"] - 1
        page.get_by_role("button", name="Xem kết quả" if last else "Câu tiếp theo").click()
    expect(page.get_by_text(re.compile(rf"Đúng \d+/{lesson['quiz']} câu")).first).to_be_visible()
    say(True, f"Làm quiz {lesson['quiz']} câu")


def enable_email(page, dry_run: bool) -> None:
    from playwright.sync_api import expect

    email = api(page, "/api/alerts/settings")["email"]
    if not email["available"]:
        say(False, "Không bật được cảnh báo email (tài khoản không có email đã xác minh, hoặc server chưa cấu hình SMTP)")
        return
    if email["enabled"]:
        say(True, "Cảnh báo email đã bật")
        return
    if dry_run:
        say(None, "Sẽ bật cảnh báo email")
        return
    page.goto("/tai-khoan/thong-bao")
    switch = page.get_by_role("switch", name=re.compile("^Nhận qua email"))
    switch.click()
    expect(switch).to_be_checked()
    say(True, "Bật cảnh báo email")


def pick_symbol(page, symbols: list[str]) -> tuple[str, bool]:
    """Mã đầu tiên mà quy tắc đang đạt; không có thì lấy mã đầu xem trước được."""
    fallback = None
    for sym in symbols:
        try:
            row = api(page, f"/api/paper/rules/preview?symbol={quote(sym)}&kind={RULE_KIND}&value=0&side=loss")
        except StepError:
            continue
        fallback = fallback or sym
        if row.get("met"):
            say(True, f"Chọn {sym}: đang đóng cửa dưới đường, quy tắc sẽ đạt nếu giá giữ nguyên phía")
            return sym, True
    if fallback is None:
        raise StepError(f"Không mã nào trong {', '.join(symbols)} có dữ liệu giá.")
    say(False, f"Không mã nào đang dưới đường; vẫn đặt {fallback}, nhưng sẽ không có cảnh báo quy tắc (đổi bằng --ma)")
    return fallback, False


def place_order(page, sym: str) -> None:
    from playwright.sync_api import expect

    orders = api(page, "/api/paper/orders")["orders"]
    held = api(page, f"/api/paper/rules/{quote(sym)}")["held"]
    if held or any(o["symbol"] == sym and o["status"] == "pending" for o in orders):
        say(None, f"Đã có cổ phiếu hoặc lệnh chờ của {sym}, không đặt thêm")
        return
    page.goto("/dau-tu-gia-lap")
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    box = form.get_by_role("textbox", name="Mã", exact=True)
    box.fill(sym)
    box.press("Enter")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")
    # LO ở giá trần: khớp theo giá thị trường của phút đầu tiên sau lúc đặt, không trả cao hơn
    form.get_by_role("button", name=re.compile(r"^Điền giá trần \d")).click()
    form.get_by_label("Khối lượng (cổ phiếu)").fill(str(QUANTITY))
    form.get_by_role("button", name="Đặt lệnh Mua").click()
    page.get_by_role("region", name="Xác nhận lệnh giả lập").get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text(f"{QUANTITY} {sym}")
    say(True, f"Đặt lệnh LO mua {QUANTITY} {sym} ở giá trần")


def add_rule(page, sym: str) -> None:
    from playwright.sync_api import expect

    if any(r.get("kind") == RULE_KIND for r in api(page, f"/api/paper/rules/{quote(sym)}")["rules"]):
        say(None, f"{sym} đã có quy tắc đóng cửa dưới đường")
        return
    page.goto("/dau-tu-gia-lap")
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    box = form.get_by_role("textbox", name="Mã", exact=True)
    box.fill(sym)
    box.press("Enter")
    form.get_by_role("group", name="Chiều lệnh").get_by_role("button", name="Bán", exact=True).click()
    page.get_by_role("region", name=f"Quy tắc bán của {sym}").get_by_role("button", name="Thêm quy tắc").click()
    dialog = page.get_by_role("dialog", name="Thêm quy tắc bán")
    dialog.get_by_label("Loại quy tắc").select_option(RULE_KIND)
    dialog.get_by_label("Dưới đường bao nhiêu (%)").fill("0")
    dialog.get_by_role("button", name="Lưu quy tắc").click()
    expect(dialog).to_be_hidden()
    say(True, f"Thêm quy tắc bán cho {sym}")


def run_dat(page, symbols: list[str], dry_run: bool) -> str | None:
    """Phần trước phiên khớp. Trả mã đã đặt; chạy thử thì trả None."""
    if dry_run:
        lesson = first_lesson(page)
        say(None, f"Sẽ học bài {lesson['id']} ({lesson['slides']} slide, quiz {lesson['quiz']} câu)")
        enable_email(page, True)
        sym, _ = pick_symbol(page, symbols)
        say(None, f"Sẽ đặt lệnh mua {QUANTITY} {sym} và thêm quy tắc bán. --dry-run: không ghi gì.")
        return None
    learn(page)
    enable_email(page, False)
    orders = api(page, "/api/paper/orders")["orders"]
    # Chạy lại: giữ mã ứng viên đang chờ khớp hoặc đang giữ, không đặt thêm mã khác
    mine = sorted({o["symbol"] for o in orders if o["side"] == "buy" and o["symbol"] in symbols
                   and (o["status"] == "pending" or api(page, f"/api/paper/rules/{quote(o['symbol'])}")["held"])})
    sym = mine[0] if mine else pick_symbol(page, symbols)[0]
    place_order(page, sym)
    add_rule(page, sym)
    return sym


def run_check(page, sym: str) -> bool:
    mine = [o for o in api(page, "/api/paper/orders")["orders"] if o["symbol"] == sym and o["side"] == "buy"]
    if not mine:
        say(False, f"Không thấy lệnh mua {sym}")
        return False
    order = max(mine, key=lambda o: o["id"])
    filled = order["status"] in ("filled", "partial")
    say(filled, f"Lệnh mua {sym}: trạng thái {order['status']}")

    notes = [n for n in api(page, "/api/notifications?limit=50")["items"]
             if sym in f"{n['title']} {n['body']}"]
    for n in notes:
        print(f"       chuông: {n['created'][:16]} · {n['title']}")
    say(bool(notes), f"Chuông thông báo có {len(notes)} tin về {sym}")

    rules = api(page, f"/api/paper/rules/{quote(sym)}")
    met = [r for r in rules["rules"] if r.get("met")]
    say(bool(met), f"Quy tắc bán đang đạt: {len(met)}/{len(rules['rules'])} (phiên {rules['as_of'] or 'chưa có'})")
    if met:
        print("       Kiểm tay hộp thư: phải có email mục ĐẦU TƯ GIẢ LẬP sau 16:25 (mỗi lần nắm giữ chỉ báo một lần).")
    return filled and bool(notes)


def launch(pw, headed: bool):
    """Chromium của Playwright; máy chưa tải thì dùng Microsoft Edge đã cài (Windows có sẵn)."""
    try:
        return pw.chromium.launch(headless=not headed)
    except Exception as exc:  # noqa: BLE001 - thiếu file trình duyệt
        if "Executable doesn't exist" not in str(exc):
            raise
    say(None, "Chưa có Chromium của Playwright, dùng Microsoft Edge")
    return pw.chromium.launch(channel="msedge", headless=not headed)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Người dùng ảo cho hành trình chính, trên server đang chạy")
    p.add_argument("buoc", choices=["dat", "kiem-tra"], help="dat: học bài, đặt lệnh; kiem-tra: xem khớp và cảnh báo")
    p.add_argument("--url", required=True, help="địa chỉ web, ví dụ https://wyckoff.example.com")
    p.add_argument("--ma", default=CANDIDATES, help="mã ứng viên, cách nhau dấu phẩy (dat), hoặc mã cần kiểm (kiem-tra)")
    p.add_argument("--dry-run", action="store_true", help="dat: chỉ đăng nhập, đọc và in việc sẽ làm")
    p.add_argument("--headed", action="store_true", help="mở cửa sổ trình duyệt để xem")
    args = p.parse_args()

    url = args.url.rstrip("/")
    symbols = [s.strip().upper() for s in args.ma.split(",") if s.strip()]
    state_file = OUT / "smoke_journey.json"
    if args.buoc == "kiem-tra" and args.ma == CANDIDATES:
        saved = json.loads(state_file.read_text(encoding="utf-8")) if state_file.is_file() else {}
        if saved.get("url") != url:
            print("Chưa có lượt `dat` nào cho địa chỉ này; truyền mã bằng --ma.", file=sys.stderr)
            return 2
        symbols = [saved["symbol"]]

    try:
        from playwright.sync_api import Error as PlaywrightError, sync_playwright
    except ImportError:
        print("Thiếu Playwright: pip install -r requirements-ui.txt; python -m playwright install chromium", file=sys.stderr)
        return 2
    email = os.environ.get("WYCKOFF_E2E_EMAIL") or input("Email tài khoản thử: ").strip()
    password = os.environ.get("WYCKOFF_E2E_PASSWORD") or getpass.getpass("Mật khẩu: ")

    with sync_playwright() as pw:
        browser = launch(pw, args.headed)
        ctx = browser.new_context(base_url=url, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh",
                                  viewport={"width": 1366, "height": 900})
        # Hộp Hướng dẫn sử dụng tự mở cho người mới và che form đặt lệnh: coi như đã xem
        ctx.add_init_script("try{localStorage.setItem('has_seen_onboarding_guide','1')}catch(e){}")
        ctx.set_default_timeout(30_000)
        page = ctx.new_page()
        try:
            login(page, email, password)
            if args.buoc == "kiem-tra":
                return 0 if run_check(page, symbols[0]) else 1
            sym = run_dat(page, symbols, args.dry_run)
            if sym:
                OUT.mkdir(exist_ok=True)
                state_file.write_text(json.dumps({"url": url, "symbol": sym,
                                                  "at": datetime.now().isoformat(timespec="seconds")}), encoding="utf-8")
                print("Xong phần trước phiên. Sau 16:30 ngày khớp lệnh, chạy bước kiem-tra.")
            return 0
        except (StepError, PlaywrightError, AssertionError) as exc:
            say(False, str(exc))
            OUT.mkdir(exist_ok=True)
            shot = OUT / "smoke_journey_loi.png"
            try:
                page.screenshot(path=str(shot))
                print(f"Ảnh màn hình lúc lỗi: {shot}")
            except PlaywrightError:
                pass
            return 1
        finally:
            browser.close()


if __name__ == "__main__":
    raise SystemExit(main())
