"use client";

// Hạt Mầm bay về ví (#103, Sảnh Gieo Hạt): khi nhận thưởng nhiệm vụ, 10 hạt bung từ nút Nhận thưởng rồi bay theo đường
// cong về ô ví ở Hồ sơ (`WALLET_TARGET_ID`), ô ví nảy nhẹ lúc hạt tới. Chỉ trang trí (aria-hidden), vẽ lên `document.body`
// bằng portal với `position: fixed` nên không đẩy layout. Giảm chuyển động thì quy tắc prefers-reduced-motion tắt hiệu ứng.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/Card";

/** `id` của ô ví Hạt Mầm ở hàng tab (GameSubNav): điểm đến của hạt bay. */
export const WALLET_TARGET_ID = "arcade-wallet-target";
const COINS = 10;
const DURATION_MS = 750;

export type Flight = { key: number; from: DOMRect };

export function CoinFlight({ flight, onDone, targetId = WALLET_TARGET_ID }: {
  flight: Flight | null;
  onDone: () => void;
  /** Ô đích khác ô ví của Sảnh (ví dụ ô điểm trên thanh trạng thái của một trò) */
  targetId?: string;
}) {
  const [to, setTo] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!flight) return;
    const el = document.getElementById(targetId);
    const r = el?.getBoundingClientRect();
    // Ô ví không có trên trang (tab khác): hạt bay thẳng lên rồi tắt
    const target = r ? { x: r.left + 28, y: r.top + r.height / 2 } : { x: flight.from.left + flight.from.width / 2, y: flight.from.top - 160 };
    const frame = requestAnimationFrame(() => setTo(target));
    const land = window.setTimeout(() => {
      el?.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
    }, DURATION_MS - 80);
    const done = window.setTimeout(() => {
      setTo(null);
      onDone();
    }, DURATION_MS + 200);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(land);
      window.clearTimeout(done);
    };
  }, [flight, onDone, targetId]);

  if (!flight || !to || typeof document === "undefined") return null;
  const x0 = flight.from.left + flight.from.width / 2;
  const y0 = flight.from.top + flight.from.height / 2;
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70]">
      {Array.from({ length: COINS }, (_, i) => {
        // tỏa nhẹ quanh nút trước khi bay, mỗi hạt trễ một chút để thành dòng
        const spread = (i - (COINS - 1) / 2) * 7;
        return (
          <span
            key={`${flight.key}-${i}`}
            className={cx("absolute size-3 rounded-full border motion-safe:animate-game-fly",
              i % 3 === 0 ? "border-medal-gold bg-medal-gold/90" : "border-pos bg-pos/90")}
            style={{
              left: x0 + spread, top: y0 - 6,
              "--dx": `${to.x - x0 - spread}px`, "--dy": `${to.y - y0}px`,
              animationDelay: `${i * 28}ms`,
              boxShadow: "0 0 8px var(--color-medal-gold)",
            } as React.CSSProperties}
          />
        );
      })}
    </div>,
    document.body,
  );
}
