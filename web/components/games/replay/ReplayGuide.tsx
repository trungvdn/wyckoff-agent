"use client";

// Hộp Hướng dẫn (#103): luật chơi và tín hiệu then chốt của 5 mẫu hình. Mở trong lúc chọn thì trò chơi tự tạm dừng.
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { fmtInt } from "@/lib/format";
import { MOVE_PCT, PATTERN_GUIDE, POINTS_PER_WIN, ROUND_SECONDS, ROUNDS, type ReplayFamily } from "@/lib/games/replay";

const FAMILIES: ReplayFamily[] = ["spring", "sos", "utad", "lpsy", "phase-b"];

export function ReplayGuide({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    // capture: chạy trước các phím tắt chung của trang
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/70 p-3 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="replay-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[640px] animate-game-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="replay-guide-title" className="m-0 text-base font-bold text-fg">Hướng dẫn chơi</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Đóng hướng dẫn (Esc)" className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
            <X className="size-[18px]" aria-hidden />
          </button>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4 text-sm text-fg-2">
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 leading-relaxed">
            <li>{ROUNDS} ván, mỗi ván {ROUND_SECONDS} giây. Chọn bằng chuột hoặc phím 1, 2, 3; P tạm dừng (biểu đồ được che lại).</li>
            <li>Biểu đồ thật trong quá khứ, chấm theo giá 15 phiên sau phiên 35: tăng từ {fmtInt(MOVE_PCT)}% thì Mua vào đúng, giảm từ {fmtInt(MOVE_PCT)}% thì Bán / Tránh rủi ro đúng, ở giữa thì Đứng ngoài đúng. Mẫu hình có lúc thất bại.</li>
            <li>Đúng: +{fmtInt(POINTS_PER_WIN)} Hạt Mầm, chuỗi thắng tăng. Sai hoặc hết giờ: không trừ điểm nhưng chuỗi thắng về 0.</li>
            <li>Phiên 35 là phiên hiện tại; vùng gạch chéo bên phải là 15 phiên chưa biết, sẽ tua sau khi bạn chọn.</li>
            <li>Đường nét đứt màu vàng là hỗ trợ và kháng cự của vùng giao dịch.</li>
          </ul>
          <div className="flex flex-col gap-2">
            <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Tín hiệu cần nhìn</p>
            {FAMILIES.map((f) => {
              const g = PATTERN_GUIDE[f];
              return (
                <div key={f} className="rounded-lg border border-line bg-sunken p-3">
                  <p className="m-0 mb-1 text-sm font-semibold text-fg">{g.name} <span className="text-xs font-normal text-muted">· {g.side}</span></p>
                  <p className="m-0 text-[13px] leading-relaxed text-muted">{g.signals.join(" · ")}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
