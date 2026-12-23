"use client";

// Cú sốc giữa quý (#103): 10 giây chọn giảm rủi ro, giữ nguyên hay mua thêm. Đồng hồ ở đây chỉ để hiện; server tính giờ
// riêng, quá giờ thì coi là giữ nguyên. Chốt cú sốc có thật hay chỉ là tin đồn chỉ biết sau khi chọn.
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { CycleShock, ShockChoice } from "@/lib/games/cycle";

const OPTIONS: { id: ShockChoice; label: string; note: string }[] = [
  { id: "cut", label: "Giảm rủi ro", note: "Bán nửa Tăng trưởng" },
  { id: "hold", label: "Giữ nguyên", note: "Hết giờ cũng là giữ" },
  { id: "buy", label: "Mua thêm", note: "Lấy tới 20% tiền mặt" },
];
const RING = 2 * Math.PI * 40;

export function ShockDialog({ shock, busy, error, onChoose }: {
  shock: CycleShock; busy: boolean; error: string | null; onChoose: (c: ShockChoice) => void;
}) {
  const [left, setLeft] = useState(shock.left);
  const box = useRef<HTMLDivElement>(null);
  const choose = useRef(onChoose);
  useEffect(() => { choose.current = onChoose; });

  useEffect(() => {
    const end = Date.now() + shock.left * 1000;
    const id = window.setInterval(() => {
      const t = Math.max(0, (end - Date.now()) / 1000);
      setLeft(t);
      if (t <= 0) {
        window.clearInterval(id);
        choose.current("hold");
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [shock.left]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>("[data-choice=hold]")?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const all = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    if (!all.length) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4 backdrop-blur-sm">
      <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby="cycle-shock" onKeyDown={trap}
        initial={{ x: 0, opacity: 0 }} animate={{ x: [0, -9, 8, -5, 3, 0], opacity: 1 }} transition={{ duration: 0.5 }}
        className="game-card-hi relative grid w-full max-w-[620px] justify-items-center gap-4 overflow-hidden rounded-2xl p-5 text-center ring-2 ring-neg/60 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -top-32 size-72 rounded-full bg-neg/25 blur-3xl" />
        <div role="timer" aria-label={`Còn ${Math.ceil(left)} giây`} className="relative grid size-[92px] place-items-center font-mono text-[32px] font-bold text-fg tabular-nums">
          <svg viewBox="0 0 92 92" aria-hidden className="absolute inset-0 -rotate-90">
            <circle cx={46} cy={46} r={40} fill="none" strokeWidth={8} className="stroke-line-strong" />
            <circle cx={46} cy={46} r={40} fill="none" strokeWidth={8} className="stroke-neg" strokeDasharray={RING} strokeDashoffset={RING * (1 - left / shock.seconds)} />
          </svg>
          {Math.ceil(left)}
        </div>
        <h2 id="cycle-shock" className="relative m-0 text-[22px] leading-tight font-bold text-balance text-fg sm:text-[28px]">{shock.title}</h2>
        <div className="relative grid w-full gap-2.5 sm:grid-cols-3">
          {OPTIONS.map((o) => (
            <button key={o.id} type="button" data-choice={o.id} disabled={busy} onClick={() => onChoose(o.id)}
              className="grid cursor-pointer gap-0.5 rounded-xl border border-line-strong bg-game-elev-3 px-2 py-3 transition-colors hover:enabled:border-fg-2 disabled:cursor-progress disabled:opacity-60">
              <b className="text-base text-fg">{o.label}</b>
              <span className="text-[13px] text-muted">{o.note}</span>
            </button>
          ))}
        </div>
        {error && <p role="alert" className="relative m-0 text-sm text-neg">{error} Chọn lại để thử tiếp.</p>}
      </motion.div>
    </div>
  );
}
