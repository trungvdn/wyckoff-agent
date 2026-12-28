// Giữ con trỏ bàn phím trong lớp phủ `aria-modal`: Tab ở phần tử cuối quay về đầu, Shift+Tab ở đầu về cuối.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Gọi trong `keydown` của document; không làm gì với phím khác Tab. */
export function trapTab(e: KeyboardEvent, box: HTMLElement | null): void {
  if (e.key !== "Tab" || !box) return;
  const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0);
  if (items.length === 0) return;
  const at = document.activeElement;
  const [first, last] = [items[0], items[items.length - 1]];
  const outside = !box.contains(at);
  if (e.shiftKey ? outside || at === first : outside || at === last) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}
