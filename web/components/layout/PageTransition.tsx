"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Mờ dần vào và trượt nhẹ từ dưới lên (opacity 0 → 1, translateY 6px → 0, 180ms) mỗi lần `trigger` đổi.
 *  Chạy bằng Web Animations API trên chính khối bao, không gắn `key` nên nội dung con không bị dựng lại
 *  (giữ state, không tải lại dữ liệu). Không chạy lần vẽ đầu và khi người dùng bật giảm chuyển động. */
export function FadeIn({ trigger, className, children }: { trigger: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = box.current;
    if (!el || typeof el.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const anim = el.animate(
      [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
      { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    return () => anim.cancel();
  }, [trigger]);
  return <div ref={box} className={className}>{children}</div>;
}

/** Chuyển trang giữa các mục chính của menu: chỉ chạy khi đổi mục (đoạn đầu của đường dẫn). Đổi tab bên trong một mục
 *  thì hàng tiêu đề, hàng tab đứng yên; mục nào muốn nội dung tab mờ vào thì tự bọc `FadeIn` (Đầu tư giả lập: PaperHeader). */
export function PageTransition({ children }: { children: ReactNode }) {
  const section = usePathname().split("/")[1] ?? "";
  return (
    <FadeIn trigger={section} className="flex min-w-0 flex-col gap-4 sm:gap-5">
      {children}
    </FadeIn>
  );
}
