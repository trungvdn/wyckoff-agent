"""Quay thao tác trang Đầu tư giả lập cho video hướng dẫn (composition PaperTradingTutorial).

    python scripts/record_paper_demo.py --creds <file.json> [--base http://localhost:3000]

Cần web (`npm run dev`) và API (`serve.py`) đang chạy, một tài khoản thử có dữ liệu Đầu tư giả lập
(`scripts/seed_demo.py` ghi email, mật khẩu vào file --creds, khóa "paid"). Không in mật khẩu.

Mỗi cảnh dài đúng: 0,5 giây chờ + độ dài public/audio/sceneN.mp3 + 0,8 giây nghỉ. Thao tác trong cảnh
chạy theo mốc giây định trước (tính từ đầu cảnh) nên khớp với lời đọc.

Đầu ra:
- public/raw-demo.webm: video 1920x1080 do Playwright quay.
- public/action-timestamps.json: mốc giây (tính từ đầu cảnh 1 trên dòng thời gian video hướng dẫn) và tọa độ
  của từng thao tác, khung cần làm nổi bật, cùng `videoOffsetSec` (giây trong raw-demo.webm ứng với đầu cảnh 1).
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Locator, Page, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from wyckoff.mfa import totp  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FFPROBE = ROOT / "node_modules" / "@remotion" / "compositor-win32-x64-msvc" / "ffprobe.exe"
W, H = 1920, 1080
PRE, POST = 0.5, 0.8

# Thứ tự cảnh trong video (mã cảnh là tên file audio, không theo thứ tự).
SCENES = [
    ("scene1", "1. Theo dõi tài sản"),
    ("scene2", "2. Phân tích biểu đồ"),
    ("scene6", "3. Thông tin cổ phiếu"),
    ("scene9", "4. Bước giá"),
    ("scene3", "5. Đặt lệnh Mua"),
    ("scene10", "6. Lệnh Bán & quy tắc"),
    ("scene7", "7. Giao dịch Margin"),
    ("scene4", "8. Quản lý danh mục"),
    ("scene8", "9. Đặt quy tắc bán"),
    ("scene11", "10. Lệnh trong ngày"),
    ("scene5", "11. Sổ lệnh"),
    ("scene12", "12. Lịch sử giao dịch"),
    ("scene13", "13. Đặt lại vốn"),
]

# Con trỏ chuột vẽ trong trang: Chromium headless không vẽ con trỏ vào video.
CURSOR_JS = """
(() => {
  if (window.__demoCursor) return;
  window.__demoCursor = true;
  const install = () => {
    const c = document.createElement('div');
    c.id = '__demo_cursor';
    c.innerHTML = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2 L4 19 L8.6 14.8 L11.6 21.4 L14.4 20.2 L11.4 13.7 L17.6 13.7 Z"
      fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    Object.assign(c.style, {position: 'fixed', left: '0px', top: '0px', zIndex: 2147483647, pointerEvents: 'none',
      transform: 'translate(-4px,-2px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.5))', transition: 'none'});
    document.documentElement.appendChild(c);
    window.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    window.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      Object.assign(r.style, {position: 'fixed', left: (e.clientX - 22) + 'px', top: (e.clientY - 22) + 'px', width: '44px',
        height: '44px', borderRadius: '50%', border: '3px solid rgba(45,212,191,.95)', zIndex: 2147483646,
        pointerEvents: 'none', transform: 'scale(.3)', opacity: '1', transition: 'transform .45s ease-out, opacity .45s ease-out'});
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.4)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 600);
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
"""


def second_factor(page: Page, secret: str) -> None:
    """Bước hai lớp: mã của bước 30 giây hiện tại; bị từ chối (mã vừa dùng ở lần đăng nhập trước) thì chờ bước sau."""
    page.get_by_role("heading", name="Xác thực hai lớp").wait_for()
    for _ in range(2):
        page.get_by_label("Mã xác thực").fill(totp(secret, time.time()))
        page.get_by_role("button", name="Xác nhận").click()
        try:
            page.wait_for_url(lambda u: "/dang-nhap" not in u, timeout=4_000)
            return
        except Exception:
            time.sleep(30 - time.time() % 30 + 1)
    raise RuntimeError("Không qua được bước hai lớp")


def audio_seconds(path: Path) -> float:
    out = subprocess.run([str(FFPROBE), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


class Recorder:
    def __init__(self, page: Page) -> None:
        self.page = page
        self.mouse = (W / 2, H / 2)
        self.t0 = 0.0             # đồng hồ máy ứng với đầu cảnh 1
        self.scene_start = 0.0
        self.actions: list[dict] = []

    # --- thời gian ---
    def now(self) -> float:
        return time.perf_counter() - self.t0

    def at(self, t: float) -> None:
        """Chờ tới giây t tính từ đầu cảnh hiện tại; trễ hơn thì báo."""
        target = self.scene_start + t
        lag = self.now() - target
        if lag > 0.25:
            print(f"  trễ {lag:.2f} giây ở mốc {t:.1f}")
        while self.now() < target:
            self.page.wait_for_timeout(max(1, min(50, (target - self.now()) * 1000)))

    # --- ghi nhận ---
    def log(self, kind: str, label: str, box: dict | None, focus: dict | None = None, x: float | None = None,
            y: float | None = None) -> None:
        if x is None and box:
            x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        self.actions.append({
            "t": round(self.now(), 3), "type": kind, "label": label,
            "x": round(x or 0, 1), "y": round(y or 0, 1),
            "box": _rect(box), "focus": _rect(focus or box),
        })

    # --- chuột ---
    def move(self, x: float, y: float, dur: float = 0.7) -> None:
        x0, y0 = self.mouse
        steps = max(2, int(dur * 60))
        start = time.perf_counter()
        for i in range(1, steps + 1):
            k = i / steps
            e = 0.5 - 0.5 * math.cos(math.pi * k)       # ease-in-out
            self.page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e)
            wait = start + dur * k - time.perf_counter()
            if wait > 0:
                time.sleep(wait)
        self.mouse = (x, y)

    def box(self, loc: Locator) -> dict:
        loc.wait_for(state="visible", timeout=10_000)
        b = loc.bounding_box()
        assert b, f"không thấy {loc}"
        return b

    def hover(self, loc: Locator, label: str, focus: dict | Locator | None = None, dur: float = 0.7,
              dx: float = 0.0) -> dict:
        b = self.box(loc)
        self.move(b["x"] + b["width"] / 2 + dx, b["y"] + b["height"] / 2, dur)
        self.log("hover", label, b, self._focus(focus))
        return b

    def click(self, loc: Locator, label: str, focus: dict | Locator | None = None, dur: float = 0.6) -> dict:
        b = self.box(loc)
        self.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, dur)
        self.log("click", label, b, self._focus(focus))
        self.page.mouse.down()
        self.page.wait_for_timeout(70)
        self.page.mouse.up()
        return b

    def type(self, text: str, label: str, focus: dict | Locator | None = None, delay: int = 170) -> None:
        self.log("type", label, None, self._focus(focus), *self.mouse)
        self.page.keyboard.type(text, delay=delay)

    def scroll_to(self, top: float, label: str, focus: dict | Locator | None = None) -> None:
        self.page.evaluate("(top) => window.scrollTo({top, behavior: 'smooth'})", top)
        self.page.wait_for_timeout(900)
        self.log("scroll", label, None, self._focus(focus), *self.mouse)

    def _focus(self, focus: dict | Locator | None) -> dict | None:
        if focus is None or isinstance(focus, dict):
            return focus
        return self.box(focus)


def _rect(b: dict | None) -> dict | None:
    if not b:
        return None
    return {k: round(b[k], 1) for k in ("x", "y", "width", "height")}


def union(*boxes: dict) -> dict:
    x0 = min(b["x"] for b in boxes)
    y0 = min(b["y"] for b in boxes)
    x1 = max(b["x"] + b["width"] for b in boxes)
    y1 = max(b["y"] + b["height"] for b in boxes)
    return {"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0}


# ---------------------------------------------------------------- các cảnh
# Mốc giây trong từng cảnh = PRE (0,5) + giây của từ tương ứng trong public/audio/sceneN.json.

CARD_TITLES = ["Tổng tài sản", "Lãi lỗ so với vốn", "Lãi lỗ trong phiên", "Tiền khả dụng", "Giá trị cổ phiếu",
               "Ký quỹ (Margin)"]


def stat_card(page: Page, title: str) -> Locator:
    # Tiêu đề thẻ (kèm nút ?) là span con trực tiếp của thẻ Stat
    return page.locator("main span.text-xs.text-muted", has_text=title).first.locator("xpath=..")


def scene_assets(r: Recorder) -> None:
    cards = [stat_card(r.page, t) for t in CARD_TITLES]
    row = union(*[r.box(c) for c in cards])
    for i, c in enumerate(cards):
        r.at(0.6 + i * 1.6)
        r.hover(c, CARD_TITLES[i], focus=row if i == 0 else None, dur=0.8)


def scene_chart(r: Recorder) -> None:
    page = r.page
    search = page.get_by_placeholder("Mã hoặc tên công ty").first
    r.at(0.4)
    r.click(search, "Ô tìm mã")
    r.at(1.2)
    r.type("HPG", "Gõ HPG", focus=search)
    page.wait_for_timeout(500)
    r.at(2.3)
    page.keyboard.press("Enter")
    r.log("key", "Chọn HPG", None, r.box(search), *r.mouse)
    chart = page.get_by_role("img", name=re.compile(r"^Biểu đồ nến ngày HPG"))
    chart_box = r.box(chart)
    r.at(3.6)
    ceiling = page.locator("li", has_text="Trần").first
    r.hover(chart, "Trần, tham chiếu, sàn", focus=chart_box, dx=chart_box["width"] * 0.38, dur=1.0)
    r.at(5.4)
    r.hover(ceiling, "Chú thích Trần, Sàn", focus=chart_box)
    group = page.get_by_role("group", name="Khoảng thời gian hiển thị")
    r.at(6.8)
    r.hover(group.get_by_role("button", name="6T", exact=True), "Khung 6T", focus=r.box(group))
    r.at(7.8)
    r.click(group.get_by_role("button", name="1N", exact=True), "Chuyển sang 1N", focus=r.box(group))
    r.at(9.0)
    r.hover(chart, "Biểu đồ 1 năm", focus=chart_box, dx=-chart_box["width"] * 0.1, dur=1.0)


def ticket(page: Page) -> Locator:
    return page.get_by_role("form", name="Đặt lệnh giả lập")


def ticket_panel(page: Page) -> Locator:
    return page.get_by_role("tab", name="Đặt lệnh").locator("xpath=ancestor::*[contains(@class,'rounded')][1]")


def scene_info(r: Recorder) -> None:
    page = r.page
    panel = ticket_panel(page)
    r.at(0.4)
    r.click(page.get_by_role("tab", name="Thông tin"), "Tab Thông tin", focus=panel)
    metrics = page.get_by_label("Chỉ số HPG")
    r.at(2.7)
    r.hover(page.get_by_text(re.compile(r"^Ngành:")).first, "Ngành", focus=panel)
    r.at(5.5)
    r.hover(metrics.locator("dt", has_text="P/E").first, "P/E, EPS", focus=metrics)
    r.at(6.6)
    r.hover(metrics.locator("dt", has_text="KLTB 20 phiên").first, "KLTB 20 phiên", focus=metrics)
    r.at(7.8)
    r.hover(metrics.locator("dt", has_text="Hiệu suất").first, "Hiệu suất", focus=metrics)
    week = page.get_by_role("region", name="Biên độ giá 52 tuần")
    r.at(8.8)
    r.hover(week, "Biên độ giá 52 tuần", focus=week)


def scene_depth(r: Recorder) -> None:
    page = r.page
    r.at(0.3)
    r.click(page.get_by_role("tab", name="Bước giá"), "Tab Bước giá", focus=ticket_panel(page))
    panel = page.get_by_role("tabpanel", name="Bước giá")
    prices = panel.locator("dl[aria-label='Giá']")
    prices.wait_for()
    # Khung Bước giá cao hơn màn hình: cuộn để thấy cả danh sách Lệnh khớp
    r.at(1.0)
    r.scroll_to(260, "Cuộn xuống khung Bước giá", focus=panel)
    r.at(2.0)
    r.hover(prices.locator("dt", has_text="Trần").first, "Giá trần, sàn, tham chiếu", focus=prices)
    r.at(3.5)
    book = panel.get_by_role("table", name="Ba mức giá mua, bán tốt nhất")
    r.hover(book, "Ba mức giá mua, bán tốt nhất", focus=book)
    trades = panel.get_by_role("region", name="Lệnh khớp")
    r.at(5.4)
    r.hover(trades, "Lệnh khớp trong phiên", focus=trades, dur=0.9)
    pick = trades.get_by_role("button", name=re.compile(r"^Điền giá")).first
    r.at(7.3)
    r.hover(pick, "Một mức giá khớp", focus=trades)
    r.at(8.4)
    r.click(pick, "Bấm để điền giá", focus=trades)
    price = ticket(page).get_by_label("Giá (nghìn đồng)")
    r.at(9.7)
    r.hover(price, "Giá đã điền vào lệnh", focus=price)


def scene_order(r: Recorder) -> None:
    page = r.page
    form = ticket(page)
    form_box = r.box(form)
    r.at(0.4)
    r.click(form.get_by_role("button", name="Mua", exact=True), "Chọn Mua", focus=form_box)
    price = form.get_by_label("Giá (nghìn đồng)")
    qty = form.get_by_label("Khối lượng (cổ phiếu)")
    r.at(1.6)
    b = r.click(price, "Ô Giá", focus=union(r.box(price), r.box(qty)))
    page.keyboard.press("Control+A")
    r.type("19.90", "Giá 19.90", focus=b)
    r.at(3.4)
    b = r.click(qty, "Ô Khối lượng", focus=union(r.box(price), r.box(qty)))
    page.keyboard.press("Control+A")
    r.type("100", "Khối lượng 100", focus=b)
    r.at(5.0)
    power = form.locator("p", has_text="Sức mua").first
    r.hover(power, "Sức mua", focus=power, dx=-120)
    total = form.get_by_label("Tổng tiền dự kiến")
    r.at(6.3)
    r.hover(total.get_by_text("Tổng tiền cần có"), "Tổng tiền cần có", focus=total)
    r.at(8.2)
    r.click(form.get_by_role("button", name="Đặt lệnh Mua"), "Đặt lệnh Mua")
    dialog = page.get_by_role("dialog", name="Xác nhận lệnh giả lập")
    confirm = dialog.get_by_role("button", name="Xác nhận đặt lệnh")
    r.at(9.2)
    r.hover(confirm, "Xác nhận đặt lệnh", focus=dialog)
    r.at(10.1)
    r.click(confirm, "Bấm xác nhận", focus=dialog, dur=0.3)


def scene_sell(r: Recorder) -> None:
    page = r.page
    form = ticket(page)
    code = form.get_by_label("Mã", exact=True)
    r.at(0.1)
    b = r.click(code, "Ô Mã", dur=0.4)
    page.keyboard.press("Control+A")
    r.type("FPT", "Mã FPT", focus=b, delay=80)
    page.keyboard.press("Enter")
    r.at(1.2)
    r.click(form.get_by_role("button", name="Bán", exact=True), "Chọn Bán", focus=form)
    rules = form.locator("section[aria-label='Quy tắc bán của FPT']")
    r.at(3.3)
    r.click(rules.get_by_role("button", name=re.compile(r"^Quy tắc bán \(")), "Khung Quy tắc bán", focus=rules)
    item = rules.get_by_role("listitem").first
    r.at(5.2)
    r.hover(item.get_by_text("Đạt", exact=True), "Quy tắc đã đạt", focus=rules)
    r.at(6.6)
    r.hover(item.get_by_text(re.compile(r"^Mức kích hoạt")), "Mức kích hoạt", focus=rules)
    qty = form.get_by_label("Khối lượng (cổ phiếu)")
    r.at(7.7)
    b = r.click(qty, "Ô Khối lượng", focus=form, dur=0.4)
    page.keyboard.press("Control+A")
    r.type("100", "Khối lượng 100", focus=b, delay=80)
    r.at(8.4)
    r.click(form.get_by_role("button", name=re.compile(r"^Điền giá tham chiếu")), "Giá tham chiếu", focus=form, dur=0.4)
    r.at(8.9)
    r.click(form.get_by_role("button", name="Đặt lệnh Bán"), "Đặt lệnh Bán", focus=form, dur=0.4)
    dialog = page.get_by_role("dialog", name="Xác nhận lệnh giả lập")
    r.at(9.6)
    r.hover(dialog.get_by_text("Tiền nhận về dự kiến"), "Tiền nhận về dự kiến", focus=dialog, dur=0.5)
    r.at(10.3)
    r.click(dialog.get_by_role("button", name="Quay lại"), "Quay lại xem quy tắc", focus=dialog, dur=0.4)


def scene_margin(r: Recorder) -> None:
    page = r.page
    form = ticket(page)
    r.at(0.1)
    r.scroll_to(0, "Cuộn lên đầu trang")
    r.at(1.1)
    r.click(form.get_by_role("button", name="Mua", exact=True), "Chọn Mua", focus=form)
    r.at(1.9)
    r.hover(form.get_by_text("Margin 50%").first, "Mã thuộc rổ VN30, Margin 50%", focus=form)
    switch = form.get_by_role("switch", name="Dùng Margin (1:1)")
    power = form.locator("p", has_text="Sức mua").first
    r.at(3.1)
    r.click(switch, "Bật Dùng Margin", focus=power)
    r.at(4.7)
    r.hover(power, "Sức mua khi dùng Margin", focus=power, dx=-120)
    card = stat_card(page, "Ký quỹ (Margin)")
    card_box = r.box(card)
    r.at(6.4)
    r.hover(card.locator("span.font-mono.text-base").first, "Số tiền đang vay", focus=card_box, dur=1.0)
    r.at(8.6)
    r.hover(card.get_by_text("Tỷ lệ ký quỹ").first, "Tỷ lệ ký quỹ", focus=card_box)
    meter = card.get_by_role("meter", name="Tỷ lệ ký quỹ")
    r.at(10.8)
    r.hover(meter, "FPT giảm sâu", focus=card_box)
    r.at(12.9)
    r.hover(card.get_by_text("Cảnh báo", exact=True), "Vùng Cảnh báo", focus=card_box)
    r.at(14.7)
    r.hover(meter, "Ngưỡng giải chấp", focus=card_box, dx=-40)
    r.at(16.9)
    r.click(switch, "Tắt Dùng Margin", focus=power, dur=0.8)


def portfolio_table(page: Page) -> Locator:
    return page.get_by_role("region", name="Danh mục", exact=True)


def scene_portfolio(r: Recorder) -> None:
    page = r.page
    table = portfolio_table(page)
    r.at(0.3)
    top = page.evaluate("(el) => el.getBoundingClientRect().top + window.scrollY", table.element_handle())
    r.scroll_to(max(0, top - 220), "Cuộn tới Danh mục")
    tb = r.box(table)
    r.log("focus", "Bảng Danh mục", tb)
    r.at(3.4)
    r.hover(table.get_by_role("row").filter(has_text="VRE").locator("td").nth(5), "Lãi lỗ từng mã", focus=tb, dur=0.9)
    fpt = table.get_by_role("row").filter(has_text="FPT").first
    r.at(5.4)
    r.hover(fpt.get_by_role("button", name=re.compile(r"^Chốt lỗ")), "Nhãn Chốt lỗ của FPT", focus=r.box(fpt))
    r.at(6.6)
    r.hover(fpt.get_by_text(re.compile(r"^Vay Margin")), "Vay Margin của FPT", focus=r.box(fpt))
    r.at(7.9)
    vre = table.get_by_role("button", name="Đặt quy tắc bán cho VRE")
    r.hover(vre, "+ Đặt quy tắc bán của VRE", focus=r.box(table.get_by_role("row").filter(has_text="VRE").first))


def scene_rules(r: Recorder) -> None:
    page = r.page
    r.at(0.4)
    r.click(page.get_by_role("button", name="Đặt quy tắc bán cho VRE"), "Mở hộp quy tắc bán")
    dialog = page.get_by_role("dialog").filter(has_text="Lưu quy tắc")
    dbox = r.box(dialog)
    kind = dialog.get_by_label("Loại quy tắc")
    # Ô mức %: nhãn do server đặt ("Mức lỗ (%)"...); nhãn của ô chọn loại cũng chứa "(%)" trong tên lựa chọn nên lọc input
    value = dialog.locator("label", has_text="(%)").locator("input:not([type=radio]):not([type=checkbox])")
    for t, (k, v, label) in zip((2.4, 4.0, 5.6), (("profit_pct", "15", "Mức lãi"), ("loss_pct", "7", "Mức lỗ"),
                                                   ("below_sma_fast", "4", "Dưới đường trung bình"))):
        r.at(t)
        r.hover(kind, f"Loại quy tắc: {label}", focus=dbox, dur=0.5)
        kind.select_option(k)
        page.wait_for_timeout(250)
        b = r.click(value.first, f"Nhập {v}%", focus=dbox, dur=0.4)
        page.keyboard.press("Control+A")
        r.type(v, f"{label} {v}%", focus=b, delay=120)
    preview = dialog.get_by_role("status", name="Xem trước")
    r.at(7.6)
    r.hover(preview, "Xem trước mức giá kích hoạt", focus=preview)
    r.at(11.6)
    r.click(dialog.get_by_role("button", name="Hủy"), "Đóng hộp", focus=dbox)


def scene_today(r: Recorder) -> None:
    page = r.page
    today = page.get_by_role("region", name="Lệnh trong ngày")
    r.at(0.2)
    top = page.evaluate("(el) => el.getBoundingClientRect().top + window.scrollY", today.element_handle())
    r.scroll_to(max(0, top - 420), "Cuộn tới Lệnh trong ngày")
    tb = r.box(today)
    r.log("focus", "Bảng Lệnh trong ngày", tb)
    rows = today.get_by_role("row")
    r.at(2.4)
    r.hover(rows.filter(has_text="HPG").first.locator("td").nth(5), "Chờ khớp", focus=tb)
    r.at(3.9)
    r.hover(rows.filter(has_text="Đã sửa").first.locator("td").nth(5), "Đã sửa", focus=tb)
    filled = today.get_by_role("button", name=re.compile(r"^Khớp hết"))
    r.at(4.9)
    r.hover(filled, "Khớp hết", focus=tb)
    r.at(6.2)
    r.click(filled, "Xem chi tiết lệnh khớp", focus=tb)
    detail = today.locator("[id^='paper-fill-']").first
    r.at(7.6)
    r.hover(detail, "Giá khớp bình quân, phí, thuế", focus=detail, dur=0.9)
    r.at(10.0)
    r.hover(detail, "Phí và thuế", focus=detail, dx=200, dur=0.9)


def page_tabs(page: Page) -> Locator:
    return page.get_by_role("navigation", name="Đầu tư giả lập")


def scene_orders(r: Recorder) -> None:
    page = r.page
    r.at(0.1)
    r.scroll_to(0, "Cuộn lên đầu trang")
    tabs = page_tabs(page)
    r.at(1.0)
    r.click(tabs.get_by_role("link", name="Sổ lệnh"), "Tab Sổ lệnh", focus=r.box(tabs))
    book = page.get_by_role("region", name="Sổ lệnh giả lập")
    r.at(2.2)
    r.hover(book, "Sổ lệnh", focus=book, dx=200, dur=0.9)
    group = book.get_by_role("group", name="Lọc theo trạng thái")
    r.at(3.8)
    r.click(group.get_by_role("button", name="Chờ khớp"), "Lọc Chờ khớp", focus=book)
    r.at(5.0)
    r.click(group.get_by_role("button", name="Đã đóng"), "Lọc Đã đóng", focus=book)
    r.at(6.1)
    r.hover(book.get_by_role("link", name="Xuất CSV"), "Xuất CSV", focus=book)


def history_region(page: Page, key: str) -> Locator:
    return page.locator(f"section[aria-labelledby='paper-{key}-h']")


def scroll_region(r: Recorder, loc: Locator, label: str, above: float = 160) -> None:
    top = r.page.evaluate("(el) => el.getBoundingClientRect().top + window.scrollY", loc.element_handle())
    r.scroll_to(max(0, top - above), label)


def scene_history(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    r.at(0.3)
    r.click(tabs.get_by_role("link", name="Lịch sử"), "Tab Lịch sử", focus=r.box(tabs))
    realized = history_region(page, "realized")
    realized.wait_for()
    r.at(1.8)
    r.hover(page.locator("main").first, "Tổng quan Lịch sử", focus={"x": 390, "y": 130, "width": 1350, "height": 900},
            dx=150, dur=0.9)
    r.at(3.9)
    r.hover(realized, "Lãi lỗ đã chốt", focus=realized)
    reasons = history_region(page, "reasons")
    r.at(8.6)
    r.hover(reasons, "Kết quả theo lý do vào lệnh", focus=reasons)
    fills = history_region(page, "fills")
    r.at(13.2)
    scroll_region(r, fills, "Cuộn tới Lệnh đã khớp")
    r.at(14.2)
    r.hover(fills.get_by_role("row").nth(1), "Giá, phí thuế, ngày về khả dụng", focus=fills)
    ledger = history_region(page, "ledger")
    r.at(17.0)
    scroll_region(r, ledger, "Cuộn tới Sổ cái tiền")
    # Sổ cái rất dài (lãi vay từng ngày): khung nổi bật chỉ phần đang thấy
    r.at(18.0)
    r.hover(ledger.get_by_role("row").nth(1), "Sổ cái tiền", focus={**r.box(ledger), "height": 760})
    r.at(20.3)
    r.hover(ledger.get_by_role("row").filter(has_text=re.compile("lãi", re.I)).first, "Lãi vay Margin",
            focus={**r.box(ledger), "height": 760})


def scene_reset(r: Recorder) -> None:
    page = r.page
    r.at(0.1)
    r.scroll_to(0, "Cuộn lên đầu trang")
    tabs = page_tabs(page)
    r.at(1.0)
    r.click(tabs.get_by_role("link", name="Tổng quan"), "Về Tổng quan", focus=r.box(tabs))
    reset = page.get_by_role("button", name="Đặt lại vốn")
    r.at(2.5)
    r.hover(reset, "Nút Đặt lại vốn", focus=reset)
    r.at(4.6)
    r.hover(reset, "Nhận lại 100 triệu đồng", focus=reset, dx=-20)


ACTIONS = {
    "scene1": scene_assets, "scene2": scene_chart, "scene6": scene_info, "scene9": scene_depth, "scene3": scene_order,
    "scene10": scene_sell, "scene7": scene_margin, "scene4": scene_portfolio, "scene8": scene_rules,
    "scene11": scene_today, "scene5": scene_orders, "scene12": scene_history, "scene13": scene_reset,
}

# P/E, EPS, ngành chưa có số liệu thật (config/fundamentals.csv trống): video dùng số minh họa, chỉ thay trong
# trình duyệt lúc quay, không ghi vào dữ liệu.
FAKE_FUNDAMENTALS = {
    "HPG": ("Thép", 2310.0), "FPT": ("Công nghệ thông tin", 5420.0), "VNM": ("Thực phẩm", 4480.0),
    "VRE": ("Bất động sản", 1950.0), "MSN": ("Hàng tiêu dùng", 1720.0), "STB": ("Ngân hàng", 4060.0),
}


def mock_summary(route) -> None:
    resp = route.fetch()
    body = resp.json()
    fake = FAKE_FUNDAMENTALS.get(body.get("symbol"))
    if fake:
        body["industry"], body["eps_ttm"] = fake
        body["eps_period"] = "Q3/2026"
        if body.get("price"):
            body["pe"] = round(body["price"] * 1000 / fake[1], 2)
    route.fulfill(response=resp, json=body)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--creds", required=True, help="file JSON của seed_demo.py (khóa paid: email, password)")
    ap.add_argument("--base", default="http://localhost:3000")
    ap.add_argument("--path", default="/dau-tu-gia-lap")
    args = ap.parse_args()
    acc = json.loads(Path(args.creds).read_text(encoding="utf-8"))["paid"]

    plan = []
    for sid, title in SCENES:
        audio = audio_seconds(PUBLIC / "audio" / f"{sid}.mp3")
        plan.append({"id": sid, "title": title, "audio": f"audio/{sid}.mp3", "audioSec": round(audio, 3),
                     "durationSec": round(PRE + audio + POST, 3)})

    tmp = Path(tempfile.mkdtemp(prefix="paper-demo-"))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        login = browser.new_context(viewport={"width": W, "height": H}, base_url=args.base)
        lp = login.new_page()
        lp.goto("/dang-nhap")
        lp.get_by_label("Email", exact=True).fill(acc["email"])
        lp.get_by_label("Mật khẩu", exact=True).fill(acc["password"])
        lp.get_by_role("button", name="Đăng nhập").click()
        if acc.get("totp"):
            # Tài khoản thử được cấp admin tạm (tab Bước giá) nên phải qua bước hai lớp; khóa TOTP nằm trong file --creds
            second_factor(lp, acc["totp"])
        lp.wait_for_url(lambda u: "/dang-nhap" not in u)
        # Next dev biên dịch route ở lần mở đầu: mở trước các tab để lúc quay chuyển tab không bị trễ
        for sub in ("/so-lenh", "/lich-su", ""):
            lp.goto(args.path + sub)
            lp.wait_for_load_state("networkidle")
        state = login.storage_state()
        login.close()

        ctx = browser.new_context(viewport={"width": W, "height": H}, base_url=args.base, storage_state=state,
                                  record_video_dir=str(tmp), record_video_size={"width": W, "height": H},
                                  locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh")
        ctx.add_init_script(CURSOR_JS)
        ctx.route("**/api/stocks/*/summary", mock_summary)
        page = ctx.new_page()
        video_zero = time.perf_counter()
        page.goto(args.path)
        page.wait_for_load_state("networkidle")
        ticket(page).wait_for()
        page.mouse.move(W / 2, H / 2)
        page.wait_for_timeout(2500)

        r = Recorder(page)
        r.t0 = time.perf_counter()
        cursor = 0.0
        for scene in plan:
            r.scene_start = cursor
            r.at(0)
            print(f"{scene['id']} ({scene['title']}) bắt đầu {cursor:.2f}s")
            first = len(r.actions)
            ACTIONS[scene["id"]](r)
            scene["startSec"] = round(cursor, 3)
            scene["actions"] = r.actions[first:]
            cursor += scene["durationSec"]
            if r.now() > cursor:
                print(f"  cảnh {scene['id']} vượt {r.now() - cursor:.2f} giây")
        r.scene_start = cursor
        r.at(0.6)
        end_wall = time.perf_counter()
        video = page.video
        ctx.close()
        src = Path(video.path())
        browser.close()

    out_video = PUBLIC / "raw-demo.webm"
    shutil.move(str(src), out_video)
    shutil.rmtree(tmp, ignore_errors=True)
    # Khung hình đầu của video ứng với lúc tạo trang (đã kiểm bằng khung hình quanh một cú bấm, lệch dưới 0,2 giây).
    # Độ dài file không dùng được: bộ quay còn ghi trong lúc đóng context nên file dài hơn thời gian thao tác.
    offset = r.t0 - video_zero
    print(f"raw-demo.webm {audio_seconds(out_video):.2f} giây; đầu cảnh 1 ở giây {offset:.2f}")

    data = {"fps": 60, "width": W, "height": H, "prePadSec": PRE, "postPadSec": POST,
            "videoOffsetSec": round(offset, 3), "totalSec": round(cursor, 3), "scenes": plan}
    (PUBLIC / "action-timestamps.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Ghi {out_video.relative_to(ROOT)} và public/action-timestamps.json ({sum(len(s['actions']) for s in plan)} thao tác)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
