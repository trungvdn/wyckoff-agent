"""Biểu đồ trang Phương pháp Wyckoff: dựng một lần, không mất vùng nến khi rê chuột, đổi tab, bật tắt lớp, đổi cỡ, và tự vẽ
lại khi trình duyệt trả lại canvas trống (docs/handoff-dashboard.md, Vòng đời biểu đồ)."""
from __future__ import annotations

from playwright.sync_api import Page, expect

# Số điểm có màu (nến xanh, đỏ) trên canvas chính của vùng giá: 0 là vùng nến trống
INK = """() => {
  const c = document.querySelector('[data-chart-box] tr td:nth-child(2) canvas');
  const s = document.createElement('canvas'); s.width = 300; s.height = 120;
  const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 300, 120);
  const p = x.getImageData(0, 0, 300, 120).data; let n = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.max(p[i], p[i+1], p[i+2]) - Math.min(p[i], p[i+1], p[i+2]) > 45) n++;
  return n;
}"""
SAME = "() => document.querySelector('[data-chart-box] .tv-lightweight-charts') === window.__chart"


def _open(page: Page) -> None:
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/co-phieu/DEMO")
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    page.wait_for_function(f"() => ({INK})() > 100")
    page.evaluate("() => { window.__chart = document.querySelector('[data-chart-box] .tv-lightweight-charts'); }")


def test_bieu_do_khong_dung_lai(page: Page) -> None:
    _open(page)
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    for i in range(12):
        page.mouse.move(box["x"] + 40 + i * 40, box["y"] + 80 + i * 15)
    assert page.evaluate(SAME) and page.evaluate(INK) > 100
    for tab in ("Kịch bản", "Hỏi Agent", "Tổng quan"):
        page.get_by_role("tab", name=tab, exact=True).click()
        assert page.evaluate(SAME) and page.evaluate(INK) > 100, tab
    volume = page.get_by_role("button", name="Khối lượng", exact=True)
    for pressed in ("false", "true"):
        volume.click()
        expect(volume).to_have_attribute("aria-pressed", pressed)
        page.wait_for_timeout(100)
        assert page.evaluate(SAME) and page.evaluate(INK) > 100
    page.get_by_role("button", name="Thu gọn Watchlist").click()
    page.wait_for_timeout(200)
    assert page.evaluate(SAME) and page.evaluate(INK) > 100


def test_ve_lai_khi_canvas_bi_xoa(page: Page) -> None:
    _open(page)
    # Giả lập trình duyệt thu hồi rồi trả lại bộ nhớ canvas: nội dung mất, sau đó có sự kiện khôi phục
    page.evaluate("""() => {
      const c = document.querySelector('[data-chart-box] tr td:nth-child(2) canvas');
      c.width = c.width;
      window.__c = c;
    }""")
    assert page.evaluate(INK) == 0
    page.evaluate("() => { window.__c.dispatchEvent(new Event('contextrestored')); }")
    page.wait_for_function(f"() => ({INK})() > 100", timeout=3_000)


def test_hai_cot_ben_khong_de_len_cac_tab_khi_cuon(page: Page) -> None:
    _open(page)
    page.set_viewport_size({"width": 1440, "height": 600})   # màn thấp để trang cuộn được qua hết thẻ biểu đồ
    page.wait_for_timeout(300)
    tops = """() => {
      const top = (e) => Math.round(e.getBoundingClientRect().top);
      const card = document.querySelector('[data-chart-box]').closest('section');
      return { bieu_do: top(card), chan_doan: top(document.querySelector('#diag-tabpanel').parentElement),
               watchlist: top(document.querySelector('[aria-label="Thu gọn Watchlist"]').closest('section, aside')) };
    }"""
    for y in (0, 200, 5_000):
        page.evaluate("(y) => window.scrollTo(0, y)", y)
        page.wait_for_timeout(100)
        t = page.evaluate(tops)
        assert abs(t["chan_doan"] - t["bieu_do"]) <= 1 and abs(t["watchlist"] - t["bieu_do"]) <= 1, (y, t)
    assert page.evaluate("() => scrollY") > 300
