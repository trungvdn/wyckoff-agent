"""Quay thao tác trang Đầu tư giả lập cho video hướng dẫn (composition PaperTradingTutorial).

    python scripts/record_paper_demo.py --creds <file.json> [--base http://localhost:3000] [--rehearse]

Cần web (`npm run dev`) và API (`serve.py`) đang chạy, tài khoản thử có dữ liệu Đầu tư giả lập
(`scripts/seed_demo.py` ghi email, mật khẩu vào file --creds, khóa "paid"; `seed_paper_demo.py` dựng dữ liệu và
`--admin on` thêm khóa hai lớp "totp"). Không in mật khẩu. Cảnh Đặt lệnh Mua đặt lệnh thật trong tài khoản thử nên chạy
lại `seed_paper_demo.py` trước mỗi lần quay. `--rehearse` chạy hết thao tác không chờ, không quay, để kiểm selector.

Mỗi cảnh dài đúng: 0,5 giây chờ + độ dài public/audio/sceneN.mp3 + 0,8 giây nghỉ. Thao tác trong cảnh bám theo
mốc của từ trong lời đọc (`Recorder.cue`, thời gian từng từ ở public/audio/sceneN.json), nên đổi lời đọc chỉ cần
tạo lại giọng rồi quay lại, không phải chỉnh mốc giây.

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

# Thứ tự cảnh trong video: theo thứ tự tab Bảng giá -> Đặt lệnh -> Sổ lệnh -> Tài sản -> Lịch sử.
SCENES = [
    ("scene1", "1. Giới thiệu"),
    ("scene2", "2. Thẻ chỉ số"),
    ("scene3", "3. Bảng giá"),
    ("scene4", "4. Danh mục bảng giá"),
    ("scene5", "5. Sang Đặt lệnh"),
    ("scene6", "6. Tổng quan tài khoản"),
    ("scene7", "7. Biểu đồ"),
    ("scene8", "8. Đặt lệnh Mua"),
    ("scene9", "9. Khớp lệnh & Thông tin"),
    ("scene10", "10. Giao dịch Margin"),
    ("scene11", "11. Danh mục & lệnh Bán"),
    ("scene12", "12. Quy tắc bán"),
    ("scene13", "13. Lệnh trong ngày"),
    ("scene14", "14. Sổ lệnh"),
    ("scene15", "15. Tài sản"),
    ("scene16", "16. Lịch sử"),
    ("scene17", "17. Đặt lại vốn"),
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


def _norm(word: str) -> str:
    return re.sub(r"[^\w%/]+", "", word.lower())


class Recorder:
    def __init__(self, page: Page, rehearse: bool = False) -> None:
        self.page = page
        self.rehearse = rehearse
        self.mouse = (W / 2, H / 2)
        self.t0 = 0.0             # đồng hồ máy ứng với đầu cảnh 1
        self.scene_start = 0.0
        self.scene = ""
        self.words: list[dict] = []
        self.word_i = 0
        self.actions: list[dict] = []

    def begin(self, scene: str, start: float) -> None:
        self.scene, self.scene_start, self.word_i = scene, start, 0
        self.words = json.loads((PUBLIC / "audio" / f"{scene}.json").read_text(encoding="utf-8"))

    def cue(self, phrase: str, lead: float = 0.5) -> None:
        """Chờ tới lúc giọng đọc bắt đầu cụm `phrase` (tìm sau cụm của lần gọi trước), sớm hơn `lead` giây."""
        toks = [_norm(t) for t in phrase.split()]
        ws = self.words
        for i in range(self.word_i, len(ws) - len(toks) + 1):
            if all(_norm(ws[i + k]["text"]) == toks[k] for k in range(len(toks))):
                self.word_i = i + 1
                self.at(PRE + ws[i]["startMs"] / 1000 - lead)
                return
        raise ValueError(f"{self.scene}: không thấy '{phrase}' trong lời đọc (sau từ thứ {self.word_i})")

    def end(self, before: float = 0.0) -> None:
        """Chờ tới lúc giọng đọc hết câu cuối, sớm hơn `before` giây (âm: muộn hơn)."""
        if self.words:
            self.at(PRE + self.words[-1]["endMs"] / 1000 - before)

    # --- thời gian ---
    def now(self) -> float:
        return time.perf_counter() - self.t0

    def at(self, t: float) -> None:
        """Chờ tới giây t tính từ đầu cảnh hiện tại; trễ hơn thì báo."""
        if self.rehearse:
            return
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
        if self.rehearse:
            dur = 0.05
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

    def scroll_into(self, loc: Locator, label: str, above: float = 160) -> None:
        """Cuộn trang để `loc` nằm cách mép trên `above` px."""
        top = self.page.evaluate("(el) => el.getBoundingClientRect().top + window.scrollY", loc.element_handle())
        self.scroll_to(max(0, top - above), label)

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
# Mỗi thao tác chờ tới từ tương ứng trong lời đọc (r.cue), xem scripts/dau-tu-gia-lap/sceneN.txt.


def page_tabs(page: Page) -> Locator:
    return page.get_by_role("navigation", name="Đầu tư giả lập")


def board(page: Page) -> Locator:
    return page.get_by_role("region", name="Bảng giá", exact=True)


def groups(page: Page) -> Locator:
    return board(page).get_by_role("group", name="Lọc theo nhóm")


def ticket(page: Page) -> Locator:
    return page.get_by_role("form", name="Đặt lệnh giả lập")


def ticket_card(page: Page) -> Locator:
    return page.get_by_role("region", name=re.compile(r"^Đặt lệnh, bước giá và thông tin"))


def ticket_tab(page: Page, name: str) -> Locator:
    return ticket_card(page).get_by_role("tablist").first.get_by_role("tab", name=name, exact=True)


def bottom(page: Page) -> Locator:
    return page.get_by_role("region", name="Danh mục và lệnh trong ngày")


def kpi(page: Page, title: str) -> Locator:
    # Tiêu đề thẻ (kèm nút ?) là span con trực tiếp của thẻ Stat
    return page.locator("main span.text-xs.text-muted", has_text=title).first.locator("xpath=..")


def card(page: Page, key: str) -> Locator:
    return page.locator(f"section[aria-labelledby='paper-{key}-h']")


FULL = {"x": 90, "y": 20, "width": 1800, "height": 1040}


def scene_intro(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    tb = r.box(tabs)
    r.cue("Chào mừng", 0.2)
    r.hover(page.locator("main:visible").first, "Trang Đầu tư giả lập", focus=FULL, dur=0.9)
    for name in ("Bảng giá", "Đặt lệnh", "Sổ lệnh", "Tài sản", "Lịch sử"):
        r.cue(name, 0.4)
        r.hover(tabs.get_by_role("link", name=name, exact=True), f"Tab {name}", focus=tb, dur=0.4)
    guide = page.get_by_role("button", name="Hướng dẫn", exact=True)
    r.cue("Nút Hướng dẫn")
    r.click(guide, "Mở Hướng dẫn")
    dialog = page.get_by_role("dialog", name="Hướng dẫn sử dụng")
    r.cue("tóm tắt", 0.2)
    r.hover(dialog.get_by_text("Chọn mã ở Bảng giá").first, "Các bước bắt đầu", focus=dialog, dur=0.6)
    # Đóng sớm: hộp đóng chậm thì còn che thẻ chỉ số ở đầu cảnh 2
    r.cue("bắt đầu.", 0.2)
    r.click(dialog.get_by_role("button", name="Đóng hướng dẫn"), "Đóng Hướng dẫn", dur=0.4)


def scene_indices(r: Recorder) -> None:
    page = r.page
    cards = page.get_by_role("region", name="Chỉ số thị trường")
    cb = r.box(cards)
    r.cue("bốn thẻ", 0.3)
    r.hover(cards, "Bốn thẻ chỉ số", focus=cb, dur=0.8)
    for name in ("VNINDEX", "VN30", "HNX30", "HNXINDEX"):
        r.cue(name, 0.4)
        r.hover(cards.get_by_role("article", name=name, exact=True), name, focus=cb, dur=0.5)
    vni = cards.get_by_role("article", name="VNINDEX", exact=True)
    r.cue("đường điểm", 0.3)
    r.hover(vni.get_by_role("img").first, "Đường điểm trong phiên", focus=vni, dur=0.6)
    r.cue("số mã", 0.3)
    r.hover(vni.get_by_text("Đóng cửa").first, "Số mã tăng giảm", focus=vni, dx=-300, dur=0.6)
    frame = vni.get_by_role("group", name="Khung biểu đồ VNINDEX")
    r.cue("Bấm Ngày")
    r.click(frame.get_by_role("button", name="Ngày"), "Nến ngày", focus=vni)
    r.cue("bấm tên")
    r.click(frame.get_by_role("button", name="Phút"), "Về Phút", focus=vni, dur=0.4)
    r.click(vni.get_by_role("button", name="VNINDEX", exact=True), "Bấm VNINDEX lọc HOSE",
            focus=union(cb, r.box(groups(page))), dur=0.5)


def scene_board(r: Recorder) -> None:
    page = r.page
    bd = board(page)
    table = bd.get_by_role("table")
    g = groups(page)
    r.cue("Bảng giá trình bày", 0.2)
    r.click(g.get_by_role("button", name="VN30", exact=True), "Nhóm VN30", focus={"x": 92, "y": 300, "width": 1800, "height": 760},
            dur=0.6)
    for cue, head in (("giá trần,", "Cơ bản"), ("ba mức", "Bên mua"), ("giá khớp,", "Khớp lệnh"),
                      ("tổng khối lượng", "Thống kê & ĐTNN")):
        r.cue(cue, 0.4)
        col = table.get_by_role("columnheader", name=head, exact=True)
        hb = r.box(col)
        r.hover(col, head, focus={"x": hb["x"], "y": hb["y"], "width": hb["width"], "height": 620}, dur=0.6)
    r.cue("Chọn nhóm", 0.3)
    r.click(g.get_by_role("button", name="HOSE", exact=True), "Nhóm HOSE", focus=r.box(g), dur=0.5)
    r.cue("HNX", 0.3)
    r.click(g.get_by_role("button", name="HNX", exact=True), "Nhóm HNX", focus=r.box(g), dur=0.4)
    r.cue("UPCOM", 0.3)
    r.click(g.get_by_role("button", name="UPCOM", exact=True), "Nhóm UPCOM", focus=r.box(g), dur=0.4)
    search = bd.get_by_role("searchbox", name="Tìm mã hoặc tên công ty")
    r.cue("gõ mã", 0.4)
    r.click(search, "Ô tìm mã", dur=0.6)
    r.type("HPG", "Gõ HPG", focus=union(r.box(search), {"x": 110, "y": 370, "width": 1760, "height": 140}), delay=150)
    r.end(0.2)
    page.keyboard.press("Control+A")
    page.keyboard.press("Backspace")


def scene_lists(r: Recorder) -> None:
    page = r.page
    r.cue("Nút Danh mục", 0.3)
    r.click(groups(page).get_by_role("button", name=re.compile(r"^Danh mục")), "Mở Danh mục")
    pop = page.get_by_role("dialog", name="Danh mục")
    pb = r.box(pop)
    r.cue("Danh mục Nắm giữ", 0.3)
    r.hover(pop.get_by_role("button", name=re.compile(r"^Nắm giữ")).first, "Danh mục Nắm giữ", focus=pb)
    r.cue("danh mục riêng", 0.4)
    r.hover(pop.get_by_role("button", name=re.compile(r"Tạo danh mục mới")).first, "Tạo danh mục mới", focus=pb)
    r.cue("nhóm Ngân hàng", 0.4)
    r.click(pop.get_by_role("button", name=re.compile(r"^Ngân hàng")).first, "Danh mục Ngân hàng", focus=pb)
    page.wait_for_timeout(600)
    r.hover(board(page).get_by_role("table"), "Bảng lọc theo danh mục", focus={"x": 92, "y": 300, "width": 1800, "height": 480},
            dx=-500, dur=0.8)


def scene_to_order(r: Recorder) -> None:
    page = r.page
    g = groups(page)
    r.cue("Bấm vào một mã", 0.6)
    r.click(g.get_by_role("button", name="VN30", exact=True), "Về VN30", focus=r.box(g), dur=0.5)
    row = board(page).get_by_role("row").filter(has=page.get_by_role("button", name="HPG", exact=True))
    r.cue("một mã", 0.2)
    r.hover(row.get_by_role("button", name="HPG", exact=True), "Mã HPG", focus=r.box(row), dur=0.6)
    sell1 = row.get_by_role("button", name=re.compile(r"^Đặt lệnh HPG giá")).nth(3)    # Giá bán 1
    r.cue("một ô giá", 0.4)
    r.hover(sell1, "Ô giá Bên bán", focus=r.box(row), dur=0.6)
    r.cue("điền luôn", 0.4)
    r.click(sell1, "Bấm giá bán 1 sang Đặt lệnh", focus=r.box(row), dur=0.3)
    price = ticket(page).get_by_label("Giá (nghìn đồng)")
    r.end(0.6)
    r.hover(price, "Giá đã điền vào lệnh", focus=r.box(ticket(page)), dur=0.6)


def scene_kpi(r: Recorder) -> None:
    page = r.page
    titles = ["Tài sản ròng", "Lãi lỗ trong phiên", "Sức mua", "Giá trị cổ phiếu"]
    cues = ["tài sản ròng", "lãi lỗ trong", "sức mua", "giá trị cổ phiếu"]
    r.at(0.2)
    r.scroll_to(0, "Đầu trang")
    cards = [kpi(page, t) for t in titles]
    row = union(*[r.box(c) for c in cards])
    for i, c in enumerate(cards):
        r.cue(cues[i], 0.4)
        r.hover(c, titles[i], focus=row if i == 0 else None, dur=0.7)


def scene_chart(r: Recorder) -> None:
    page = r.page
    chart = page.get_by_role("img", name=re.compile(r"^Biểu đồ nến ngày HPG"))
    cbox = r.box(chart)
    region = page.get_by_role("region", name="Biểu đồ HPG")
    legend = region.get_by_role("list", name="Chú thích biểu đồ")
    group = region.get_by_role("group", name="Khoảng thời gian hiển thị")
    gb = r.box(group)
    r.cue("Biểu đồ nến", 0.3)
    r.hover(chart, "Biểu đồ nến", focus=r.box(region), dx=cbox["width"] * 0.1, dur=0.9)
    r.cue("giá trần,", 0.3)
    r.hover(chart, "Trần, tham chiếu, sàn", focus=cbox, dx=cbox["width"] * 0.42, dur=0.8)
    r.cue("đường giá vốn", 0.3)
    r.hover(legend, "Giá vốn, lệnh chờ", focus=union(cbox, r.box(legend)), dur=0.6)
    r.cue("dấu Mua", 0.3)
    r.click(group.get_by_role("button", name="3T", exact=True), "Khung 3T", focus=cbox, dur=0.5)
    r.hover(chart, "Dấu Mua tại phiên khớp", focus=cbox, dx=cbox["width"] * 0.3, dur=0.7)
    r.cue("ba tháng", 0.3)
    r.hover(group.get_by_role("button", name="3T", exact=True), "3T", focus=gb, dur=0.4)
    r.cue("toàn bộ lịch sử", 0.3)
    r.click(group.get_by_role("button", name="Tất cả", exact=True), "Tất cả", focus=gb, dur=0.5)
    search = region.get_by_role("combobox", name="Tìm cổ phiếu theo mã hoặc tên công ty")
    r.cue("tìm mã khác", 0.3)
    r.hover(search, "Ô tìm mã", focus=union(r.box(search), gb), dur=0.6)
    r.end(0.3)
    r.click(group.get_by_role("button", name="6T", exact=True), "Về 6T", dur=0.4)


def scene_buy(r: Recorder) -> None:
    page = r.page
    form = ticket(page)
    fb = r.box(form)
    book = form.get_by_role("table", name="Ba mức giá mua, bán tốt nhất")
    r.cue("Khung Đặt lệnh", 0.2)
    r.hover(form.get_by_role("button", name="Mua", exact=True), "Chiều Mua", focus=fb, dur=0.6)
    r.cue("ba mức", 0.4)
    r.hover(book, "Ba mức giá", focus=r.box(book), dur=0.6)
    r.cue("bấm vào một mức", 0.4)
    r.click(book.get_by_role("button", name=re.compile(r"^Điền giá")).first, "Bấm giá mua 1", focus=r.box(book), dur=0.6)
    price = form.get_by_label("Giá (nghìn đồng)")
    qty = form.get_by_label("Khối lượng (cổ phiếu)")
    pq = union(r.box(price), r.box(qty))
    r.cue("Nhập khối lượng", 0.5)
    b = r.click(qty, "Ô Khối lượng", focus=pq, dur=0.5)
    page.keyboard.press("Control+A")
    r.type("100", "Khối lượng 100", focus=b, delay=140)
    power = form.get_by_role("button", name=re.compile(r"^Điền khối lượng tối đa")).first
    r.cue("bấm Sức mua", 0.4)
    r.hover(power, "Sức mua", focus=r.box(power.locator("xpath=..")), dur=0.6)
    r.cue("ghi lý do", 0.4)
    r.click(form.get_by_role("button", name="Thêm lý do vào lệnh (không bắt buộc)"), "Thêm lý do vào lệnh", focus=fb, dur=0.5)
    chips = form.get_by_role("group", name="Lý do vào lệnh")
    r.cue("xem lại", 0.3)
    r.click(chips.get_by_role("button", name="Tập đặt lệnh", exact=True), "Lý do: Tập đặt lệnh", focus=fb, dur=0.5)
    r.cue("Bấm Đặt lệnh Mua", 0.4)
    r.click(form.get_by_role("button", name="Đặt lệnh Mua"), "Đặt lệnh Mua", focus=fb)
    dialog = page.get_by_role("dialog", name="Xác nhận lệnh giả lập")
    confirm = dialog.get_by_role("button", name="Xác nhận đặt lệnh")
    r.cue("kiểm tra tóm tắt", 0.3)
    r.hover(confirm, "Tóm tắt lệnh", focus=dialog, dur=0.5)
    r.cue("xác nhận", 0.3)
    r.click(confirm, "Xác nhận", focus=dialog, dur=0.3)


def scene_tape_info(r: Recorder) -> None:
    page = r.page
    tcard = ticket_card(page)
    r.cue("Tab Khớp lệnh", 0.4)
    r.click(ticket_tab(page, "Khớp lệnh"), "Tab Khớp lệnh", focus=tcard)
    tape = tcard.get_by_role("region", name="Lệnh khớp")
    r.cue("theo thời gian", 0.4)
    r.hover(tape.get_by_role("tab", name="Thời gian"), "Theo thời gian", focus=tape, dur=0.5)
    r.cue("theo mức giá", 0.4)
    r.click(tape.get_by_role("tab", name="Mức giá"), "Theo mức giá", focus=tape, dur=0.5)
    r.cue("thanh khớp chủ động", 0.4)
    r.hover(tape.get_by_text("Khớp chủ động").first, "Khớp chủ động", focus=tape, dur=0.5)
    r.cue("Tab Thông tin", 0.4)
    r.click(ticket_tab(page, "Thông tin"), "Tab Thông tin", focus=tcard)
    metrics = tcard.locator("dl[aria-label^='Chỉ số']").first
    for cue, term in (("giá trị giao dịch", "Tổng GT"), ("khối lượng trung bình", "KLTB 20 phiên"), ("P/E", "P/E"),
                      ("vốn hóa", "Vốn hóa"), ("hiệu suất", "Hiệu suất")):
        r.cue(cue, 0.4)
        r.hover(metrics.locator("dt", has_text=term).first, term, focus=metrics, dur=0.5)
    week = tcard.get_by_role("region", name="Biên độ giá 52 tuần")
    r.cue("biên độ giá", 0.4)
    r.hover(week, "Biên độ giá 52 tuần", focus=week, dur=0.5)


def scene_margin(r: Recorder) -> None:
    page = r.page
    r.cue("Với mã", 0.6)
    r.click(ticket_tab(page, "Đặt lệnh"), "Về tab Đặt lệnh", focus=ticket_card(page), dur=0.5)
    form = ticket(page)
    code = form.get_by_label("Mã", exact=True)
    b = r.click(code, "Ô Mã", dur=0.4)
    page.keyboard.press("Control+A")
    r.type("FPT", "Mã FPT", focus=b, delay=80)
    page.keyboard.press("Enter")
    r.cue("rổ VN30", 0.3)
    r.hover(form.get_by_text("Margin 50%").first, "Mã thuộc rổ VN30", focus=r.box(form))
    funds = form.get_by_role("radiogroup", name="Nguồn vốn của lệnh mua")
    r.cue("chọn Margin", 0.4)
    r.click(funds.get_by_role("radio", name=re.compile(r"^Margin")), "Chọn Margin",
            focus=union(r.box(funds), r.box(funds.locator("xpath=.."))))
    card4 = kpi(page, "Giá trị cổ phiếu")
    c4 = r.box(card4)
    r.cue("Thẻ Giá trị cổ phiếu", 0.4)
    r.hover(card4, "Thẻ Giá trị cổ phiếu", focus=c4, dur=0.8)
    r.cue("dư nợ", 0.3)
    r.hover(card4.get_by_text(re.compile(r"^Vay Margin")).first, "Dư nợ", focus=c4, dur=0.5)
    r.cue("tỷ lệ ký quỹ", 0.3)
    r.hover(card4.get_by_text(re.compile(r"Rtt")).first, "Tỷ lệ ký quỹ Rtt", focus=c4, dur=0.5)
    r.cue("vùng Cảnh báo", 0.3)
    r.hover(card4.get_by_text("Cảnh báo").first, "Vùng Cảnh báo", focus=c4, dur=0.5)
    fpt = bottom(page).get_by_role("row").filter(has=page.get_by_role("button", name="Chọn FPT lên biểu đồ và form đặt lệnh"))
    r.cue("ngưỡng giải chấp", 0.4)
    r.hover(fpt.get_by_text(re.compile(r"^Vay Margin")).first, "FPT vay Margin", focus=r.box(fpt), dur=0.8)
    r.end(0.2)
    r.click(funds.get_by_role("radio", name=re.compile(r"^Tiền mặt")), "Về Tiền mặt", dur=0.6)


def scene_sell(r: Recorder) -> None:
    page = r.page
    panel = bottom(page)
    r.at(0.1)
    r.scroll_into(panel, "Cuộn tới Danh mục", above=380)
    pb = r.box(panel)
    rows = panel.get_by_role("row")
    vre = rows.filter(has=page.get_by_role("button", name="Chọn VRE lên biểu đồ và form đặt lệnh"))
    fpt = rows.filter(has=page.get_by_role("button", name="Chọn FPT lên biểu đồ và form đặt lệnh"))
    r.cue("giá vốn", 0.4)
    r.hover(panel.get_by_role("columnheader", name=re.compile(r"^Giá vốn")), "Giá vốn", focus=pb, dur=0.7)
    r.cue("lãi lỗ từng", 0.4)
    r.hover(vre.locator("td").nth(5), "Lãi lỗ từng mã", focus=pb, dur=0.7)
    r.cue("nhãn Chốt lỗ", 0.4)
    r.hover(fpt.get_by_role("button", name=re.compile(r"^Chốt lỗ")), "Nhãn Chốt lỗ", focus=r.box(fpt), dur=0.6)
    form = ticket(page)
    r.cue("Chọn Bán", 0.4)
    r.click(form.get_by_role("button", name="Bán", exact=True), "Chọn Bán", focus=r.box(form))
    rules = form.get_by_role("region", name="Quy tắc bán của FPT")
    toggle = rules.get_by_role("button", name=re.compile(r"^Quy tắc bán \("))
    r.cue("thanh Quy tắc bán", 0.4)
    r.click(toggle, "Mở Quy tắc bán", focus=r.box(form))
    r.cue("quy tắc nào đã đạt", 0.4)
    r.hover(rules.get_by_text(re.compile(r"^Đạt")).first, "Quy tắc đã đạt", focus=rules, dur=0.6)
    r.cue("xem lại", 0.3)
    r.hover(form.get_by_role("button", name="Đặt lệnh Bán"), "Nút Đặt lệnh Bán", focus=r.box(form), dur=0.6)
    r.end(0.1)
    r.click(toggle, "Thu gọn", dur=0.4)
    r.click(form.get_by_role("button", name="Mua", exact=True), "Về Mua", dur=0.4)


def scene_rules(r: Recorder) -> None:
    page = r.page
    r.cue("Bấm Đặt quy tắc bán", 0.3)
    r.click(page.get_by_role("button", name="Đặt quy tắc bán cho VRE"), "Đặt quy tắc bán cho VRE")
    dialog = page.get_by_role("dialog", name="Thêm quy tắc bán")
    dbox = r.box(dialog)
    kind = dialog.get_by_label("Loại quy tắc")
    # Ô mức %: nhãn do server đặt ("Mức lỗ (%)"...); lọc input để bỏ ô chọn loại
    value = dialog.locator("label", has_text="(%)").locator("input:not([type=radio]):not([type=checkbox])")
    for cue, (k, v, label) in zip(("mức lãi", "mức lỗ", "giá xuống dưới"),
                                  (("profit_pct", "15", "Mức lãi"), ("loss_pct", "7", "Mức lỗ"),
                                   ("below_sma_fast", "4", "Dưới đường trung bình"))):
        r.cue(cue, 0.5)
        r.hover(kind, f"Loại quy tắc: {label}", focus=dbox, dur=0.4)
        kind.select_option(k)
        page.wait_for_timeout(200)
        b = r.click(value.first, f"Nhập {v}%", focus=dbox, dur=0.3)
        page.keyboard.press("Control+A")
        r.type(v, f"{label} {v}%", focus=b, delay=100)
    preview = dialog.get_by_role("status", name="Xem trước")
    r.cue("Khung xem trước", 0.4)
    r.hover(preview, "Mức giá kích hoạt", focus=preview)
    r.cue("chỉ cảnh báo", 0.4)
    r.hover(dialog.get_by_text(re.compile(r"bạn tự quyết định bán")).first, "Bạn tự quyết định bán", focus=dbox, dur=0.6)
    r.end(0.2)
    r.click(dialog.get_by_role("button", name="Hủy"), "Đóng hộp", dur=0.5)


def scene_today(r: Recorder) -> None:
    page = r.page
    panel = bottom(page)
    pb = r.box(panel)
    tabs = panel.get_by_role("tablist", name="Danh mục và lệnh")
    r.cue("Tab Lệnh chờ khớp", 0.4)
    r.click(tabs.get_by_role("tab", name=re.compile(r"^Lệnh chờ khớp")), "Tab Lệnh chờ khớp", focus=pb)
    r.cue("lệnh vừa đặt", 0.4)
    r.hover(panel.get_by_role("row").nth(1), "Lệnh vừa đặt", focus=pb, dur=0.6)
    r.cue("nút Sửa", 0.4)
    r.hover(panel.get_by_role("button", name=re.compile(r"^Sửa lệnh mua HPG")), "Nút Sửa", focus=pb, dur=0.5)
    r.cue("nút Hủy", 0.4)
    r.hover(panel.get_by_role("button", name=re.compile(r"^Hủy.* mua HPG")), "Nút Hủy", focus=pb, dur=0.4)
    r.cue("Tab Lệnh đã khớp", 0.4)
    r.click(tabs.get_by_role("tab", name=re.compile(r"^Lệnh đã khớp")), "Tab Lệnh đã khớp trong ngày", focus=pb)
    r.cue("giá khớp bình quân", 0.5)
    r.click(panel.get_by_role("button", name=re.compile(r"^Khớp hết")).first, "Xem chi tiết khớp", focus=pb, dur=0.5)
    detail = panel.locator("[id^='paper-fill-']").first
    r.cue("phí và thuế", 0.4)
    r.hover(detail, "Giá khớp, phí, thuế", focus=detail, dur=0.7)
    r.end(-0.1)
    r.scroll_to(0, "Lên đầu trang")


def scene_orders(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    r.cue("Tab Sổ lệnh", 0.6)
    r.click(tabs.get_by_role("link", name="Sổ lệnh", exact=True), "Tab Sổ lệnh", focus=r.box(tabs))
    book = page.get_by_role("region", name="Sổ lệnh giả lập")
    r.cue("toàn bộ lệnh", 0.3)
    r.hover(book, "Sổ lệnh", focus=book, dx=200, dur=0.8)
    group = book.get_by_role("group", name="Lọc theo trạng thái")
    r.cue("lệnh chờ khớp", 0.4)
    r.click(group.get_by_role("button", name="Chờ khớp"), "Lọc Chờ khớp", focus=book)
    r.cue("đã đóng", 0.4)
    r.click(group.get_by_role("button", name="Đã đóng"), "Lọc Đã đóng", focus=book)
    r.cue("file CSV", 0.6)
    r.hover(book.get_by_role("link", name="Xuất CSV"), "Xuất CSV", focus=book)
    r.end(-0.2)
    r.click(group.get_by_role("button", name="Tất cả"), "Tất cả", dur=0.4)


def scene_assets(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    r.cue("Tab Tài sản", 0.6)
    r.click(tabs.get_by_role("link", name="Tài sản", exact=True), "Tab Tài sản", focus=r.box(tabs))
    growth = card(page, "assets-growth")
    growth.wait_for()
    gb = r.box(growth)
    r.cue("tài sản ròng", 0.3)
    r.hover(growth.get_by_role("img").first, "Tài sản ròng theo phiên", focus=gb, dx=150, dur=0.9)
    r.cue("so với VN-Index", 0.3)
    r.hover(growth.get_by_role("switch"), "So với VN-Index", focus=gb, dur=0.6)
    periods = growth.get_by_role("group", name="Chọn kỳ")
    r.cue("cùng số vốn", 0.2)
    r.click(periods.get_by_role("button", name="3T", exact=True), "Kỳ 3T", focus=gb, dur=0.5)
    r.cue("đỉnh tài sản", 0.4)
    r.hover(growth.get_by_text("Đỉnh tài sản").first, "Đỉnh tài sản", focus=gb, dur=0.5)
    r.cue("mức sụt giảm", 0.4)
    r.hover(growth.get_by_text("Max Drawdown").first, "Max Drawdown", focus=gb, dur=0.5)
    alloc = card(page, "assets-alloc")
    r.cue("cơ cấu", 0.4)
    r.hover(alloc, "Cơ cấu tài sản", focus=alloc, dur=0.7)
    attr = card(page, "assets-attr")
    r.cue("nguồn gốc", 0.6)
    r.scroll_into(attr, "Cuộn tới Nguồn gốc biến động", above=260)
    ab = r.box(attr)
    ab = {**ab, "height": min(ab["height"], 760)}
    for cue, text in (("đã chốt", "Lãi/lỗ đã chốt"), ("tạm tính", "Lãi/lỗ tạm tính"), ("phí thuế", "Phí & thuế"),
                      ("lãi vay", "Lãi vay Margin")):
        r.cue(cue, 0.4)
        r.hover(attr.get_by_text(text).first, text, focus=ab, dur=0.4)
    r.end(-0.1)
    r.scroll_to(0, "Lên đầu trang")


def scene_history(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    r.cue("Tab Lịch sử", 0.6)
    r.click(tabs.get_by_role("link", name="Lịch sử", exact=True), "Tab Lịch sử", focus=r.box(tabs))
    realized = card(page, "realized")
    realized.wait_for()
    r.cue("lãi lỗ đã chốt", 0.3)
    r.hover(realized, "Lãi lỗ đã chốt", focus=realized, dur=0.7)
    reasons = card(page, "reasons")
    r.cue("kết quả theo lý do", 0.4)
    r.hover(reasons, "Kết quả theo lý do vào lệnh", focus=reasons, dur=0.6)
    fills = card(page, "fills")
    r.cue("danh sách lệnh", 0.6)
    r.scroll_into(fills, "Cuộn tới Lệnh đã khớp")
    fb = r.box(fills)
    r.hover(fills.get_by_role("row").nth(1), "Lệnh đã khớp", focus={**fb, "height": min(fb["height"], 700)}, dur=0.6)
    ledger = card(page, "ledger")
    r.cue("sổ cái", 0.6)
    r.scroll_into(ledger, "Cuộn tới Sổ cái tiền")
    # Sổ cái rất dài (lãi vay từng ngày): khung nổi bật chỉ phần đang thấy
    r.hover(ledger.get_by_role("row").nth(1), "Sổ cái tiền", focus={**r.box(ledger), "height": 760}, dur=0.6)
    r.end(-0.1)
    r.scroll_to(0, "Lên đầu trang")


def scene_reset(r: Recorder) -> None:
    page = r.page
    tabs = page_tabs(page)
    r.cue("bấm Đặt lại vốn", 0.9)
    r.click(tabs.get_by_role("link", name="Đặt lệnh", exact=True), "Về tab Đặt lệnh", focus=r.box(tabs))
    reset = page.get_by_role("button", name="Đặt lại vốn")
    r.cue("Đặt lại vốn", 0.1)
    r.hover(reset, "Nút Đặt lại vốn", focus=reset)
    r.cue("100 triệu", 0.3)
    r.hover(reset, "Nhận lại 100 triệu đồng", focus=reset, dx=-20)
    r.cue("Chúc bạn", 0.3)
    r.hover(page.locator("main:visible").first, "Kết thúc", focus=FULL, dur=1.0)


ACTIONS = {
    "scene1": scene_intro, "scene2": scene_indices, "scene3": scene_board, "scene4": scene_lists,
    "scene5": scene_to_order, "scene6": scene_kpi, "scene7": scene_chart, "scene8": scene_buy,
    "scene9": scene_tape_info, "scene10": scene_margin, "scene11": scene_sell, "scene12": scene_rules,
    "scene13": scene_today, "scene14": scene_orders, "scene15": scene_assets, "scene16": scene_history,
    "scene17": scene_reset,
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
    ap.add_argument("--rehearse", action="store_true", help="chạy thao tác không chờ, không quay")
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
        # Hộp Hướng dẫn tự mở lần đầu: ghi đã xem; banner mở tài khoản thật: bấm Đóng (server nhớ)
        lp.evaluate("() => { try { localStorage.setItem('has_seen_onboarding_guide', '1') } catch (e) {} }")
        # Next dev biên dịch route ở lần mở đầu: mở trước các tab để lúc quay chuyển tab không bị trễ
        for sub in ("/so-lenh", "/lich-su", "/tai-san", "", "/bang-gia"):
            lp.goto(args.path + sub)
            lp.wait_for_load_state("networkidle")
        banner = lp.get_by_role("button", name="Đóng thông báo")
        if banner.count():
            banner.first.click()
            lp.wait_for_timeout(500)
        state = login.storage_state()
        login.close()

        record = {} if args.rehearse else {"record_video_dir": str(tmp), "record_video_size": {"width": W, "height": H}}
        ctx = browser.new_context(viewport={"width": W, "height": H}, base_url=args.base, storage_state=state,
                                  locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", **record)
        ctx.add_init_script(CURSOR_JS)
        ctx.route("**/api/stocks/*/summary", mock_summary)
        page = ctx.new_page()
        video_zero = time.perf_counter()
        page.goto(args.path + "/bang-gia")
        page.wait_for_load_state("networkidle")
        board(page).get_by_role("table").wait_for()
        page.mouse.move(W / 2, H / 2)
        page.wait_for_timeout(2500)

        r = Recorder(page, args.rehearse)
        r.t0 = time.perf_counter()
        cursor = 0.0
        for scene in plan:
            r.begin(scene["id"], cursor)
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
        if args.rehearse:
            browser.close()
            print(f"Chạy thử xong: {sum(len(s['actions']) for s in plan)} thao tác")
            return 0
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
