"use client";

// Ô nháy của tab Bảng giá (#85): giá, khối lượng đổi giữa hai lần tải thì nền ô nháy ~700ms rồi mờ dần (keyframes
// `board-*` trong app/globals.css). Giá tăng: xanh; giảm: đỏ; khối lượng đổi hoặc giá đổi về đúng tham chiếu: vàng.
// Hiệu năng: ô là `memo` chỉ nhận số và chuỗi nên chỉ ô có số đổi mới vẽ lại; lớp nháy gắn thẳng vào DOM trong effect
// (không qua state) nên nháy không gây thêm lượt render. Lần vẽ đầu (đổi nhóm, đổi tài khoản, dòng mới) không nháy.
// Người dùng bật giảm chuyển động (prefers-reduced-motion) thì không nháy.
import { memo, useEffect, useRef, type ReactNode } from "react";

export type FlashKind = "up" | "down" | "same";

const FLASH_CLS: Record<FlashKind, string> = {
  up: "animate-board-up",
  down: "animate-board-down",
  same: "animate-board-same",
};
const ALL = Object.values(FLASH_CLS);

/** Kiểu nháy khi số đổi từ `prev` sang `next`. Giá: so với lần trước, đúng bằng tham chiếu thì vàng; khối lượng luôn vàng.
 * Thiếu một trong hai số (chưa khớp lệnh, chưa có bước giá) thì không nháy. */
export function flashKind(prev: number | null | undefined, next: number | null | undefined,
  mode: "price" | "volume", ref?: number | null): FlashKind | null {
  if (prev == null || next == null || prev === next) return null;
  if (mode === "volume") return "same";
  if (ref != null && Math.abs(next - ref) < 1e-9) return "same";
  return next > prev ? "up" : "down";
}

/** Gắn lớp nháy vào phần tử khi `value` đổi. Trả ref cho `<td>` (hoặc nút) cần nháy. */
export function useFlash<T extends HTMLElement>(value: number | null | undefined, mode: "price" | "volume",
  ref?: number | null) {
  const el = useRef<T>(null);
  const prev = useRef(value);
  useEffect(() => {
    const kind = flashKind(prev.current, value, mode, ref);
    prev.current = value;
    const node = el.current;
    if (!kind || !node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    node.classList.remove(...ALL);
    void node.offsetWidth;              // khởi động lại animation khi số đổi liên tiếp trước khi lần nháy cũ hết
    node.classList.add(FLASH_CLS[kind]);
    const done = () => node.classList.remove(FLASH_CLS[kind]);
    node.addEventListener("animationend", done, { once: true });
    return () => node.removeEventListener("animationend", done);
  }, [value, mode, ref]);
  return el;
}

/** Ô số chỉ hiển thị (KL, Tổng KL, Cao, Thấp, NN): `text` là chuỗi đã định dạng để memo so được. */
export const FlashCell = memo(function FlashCell({ value, text, mode, refPrice, className }: {
  value: number | null | undefined; text: string | null; mode: "price" | "volume"; refPrice?: number | null; className?: string;
}) {
  const el = useFlash<HTMLTableCellElement>(value, mode, refPrice);
  return <td ref={el} className={className}>{text == null ? DASH : text}</td>;
});

/** Ô thiếu số liệu (giống `DASH` của bảng giá). */
export const DASH: ReactNode = <span className="text-faint">-</span>;
