"use client";

// Đồng hồ một vụ của Thám tử Composite Man (#103): chỉ chạy khi đang hỏi (`running`), đứng lại lúc đọc lời giải, lúc tab bị ẩn và lúc hộp thoại (Góp ý) đang mở. Tự giữ
// thời gian để bàn chơi không vẽ lại mỗi nhịp; sang vụ khác thì đổi `key`.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { CASE_MS } from "@/lib/games/composite";

const TICK_MS = 100;
/** Menu điện thoại (TopNav) luôn có trong trang, lúc đóng thì `inert`: không tính là đang mở */
const OPEN_DIALOG = "[role=dialog]:not([inert] *)";

export function CaseClock({ running, onOut }: { running: boolean; onOut: () => void }) {
  const [left, setLeft] = useState(CASE_MS);
  const rest = useRef(CASE_MS);
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now(), passed = now - last;
      last = now;
      if (document.hidden || document.querySelector(OPEN_DIALOG)) return;
      // Tab vừa hiện lại: khoảng bị ẩn không tính vào giờ chơi
      rest.current = Math.max(0, rest.current - Math.min(passed, TICK_MS * 4));
      setLeft(rest.current);
      if (rest.current > 0) return;
      window.clearInterval(id);
      onOut();
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, onOut]);

  const seconds = Math.ceil(left / 1000), low = seconds <= 10;
  return (
    <div role="timer" aria-label={`Còn ${seconds} giây`} className={cx("flex items-center gap-2.5 text-[21px] font-bold tabular-nums", low ? "text-neg" : "text-fg")}>
      <span aria-hidden className="block h-1.5 w-[110px] overflow-hidden rounded-full bg-game-elev-3 max-md:hidden">
        <span className={cx("block h-full origin-left rounded-full", low ? "bg-neg" : "bg-fg-2")} style={{ transform: `scaleX(${left / CASE_MS})` }} />
      </span>
      <span aria-hidden className="min-w-[3ch] text-right">{seconds}s</span>
    </div>
  );
}
