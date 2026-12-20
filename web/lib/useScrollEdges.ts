// Khung cuộn ngang (bảng Bản đồ nhiệt, Tác động trên màn hẹp): còn nội dung khuất bên trái, bên phải hay không, để vẽ
// dải mờ báo "còn cột". Đo lại khi cuộn và khi khung hoặc bảng đổi cỡ.
import { useEffect, useState, type RefObject } from "react";

/** `mounted`: đổi khi khung cuộn được dựng lại (bảng trống rồi có dòng) để gắn lại bộ đo. */
export function useScrollEdges(ref: RefObject<HTMLElement | null>, mounted: unknown = true): { l: boolean; r: boolean } {
  const [edges, setEdges] = useState({ l: false, r: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = () => setEdges((e) => {
      const l = el.scrollLeft > 1, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      return e.l === l && e.r === r ? e : { l, r };
    });
    on();
    el.addEventListener("scroll", on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", on); ro.disconnect(); };
  }, [ref, mounted]);
  return edges;
}
