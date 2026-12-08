"use client";

// Bản tin vĩ mô khẩn của Tín Hiệu Vĩ Mô (#103): dải tiêu đề "Bản tin khẩn" nhấp nháy, vùng (Việt Nam / Thế giới), tiêu đề,
// bối cảnh và lưới 3–4 thẻ chỉ số (giá trị, mũi tên và thay đổi có dấu; mũi tên kèm chữ nên không chỉ dựa vào màu). Thẻ chỉ
// số trồi lên lần lượt. Tạm dừng thì che nội dung để không đọc trước khi đồng hồ dừng.
import { ArrowDownRight, ArrowUpRight, Globe2, MapPin, Minus, Radio } from "lucide-react";
import { motion } from "framer-motion";
import { cx } from "@/components/ui/Card";
import { ROUNDS, direction, fmtChange, fmtIndicator } from "@/lib/games/macroSignal";
import type { SignalCase } from "@/lib/games/macroSignalCases";

const DIR = {
  up: { icon: ArrowUpRight, tone: "text-pos bg-pos-soft", word: "tăng" },
  down: { icon: ArrowDownRight, tone: "text-neg bg-neg-soft", word: "giảm" },
  flat: { icon: Minus, tone: "text-ref bg-raised", word: "đứng" },
} as const;

export function BulletinCard({ item, index, hidden }: { item: SignalCase; index: number; hidden: boolean }) {
  const RegionIcon = item.region === "Việt Nam" ? MapPin : Globe2;
  return (
    <article aria-labelledby={`bulletin-${item.id}`} className="game-card-hi relative h-full overflow-hidden rounded-2xl ring-1 ring-game-signal/30">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-game-signal/12 blur-3xl" />
      <header className="relative flex items-center justify-between gap-3 border-b border-game-signal/30 bg-game-signal/10 px-4 py-2 sm:px-5">
        <span className="inline-flex items-center gap-2 text-xs font-black tracking-widest text-game-signal uppercase">
          <span className="relative flex size-2.5" aria-hidden>
            <span className="absolute inline-flex size-full rounded-full bg-game-signal opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2.5 rounded-full bg-game-signal" />
          </span>
          <Radio className="size-3.5" aria-hidden />Bản tin vĩ mô khẩn
        </span>
        <span className="font-mono text-xs font-bold text-fg-2 tabular-nums">Vòng {index + 1}/{ROUNDS}</span>
      </header>

      <div className={cx("relative flex flex-col gap-4 px-4 py-4 transition-[filter,opacity] sm:px-5 sm:py-5", hidden && "pointer-events-none opacity-30 blur-md select-none")}
        aria-hidden={hidden}>
        <div className="flex flex-col gap-1.5">
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-line bg-sunken px-2 py-0.5 text-[11px] font-semibold text-fg-2">
            <RegionIcon className="size-3" aria-hidden />{item.region}
          </span>
          <h2 id={`bulletin-${item.id}`} className="m-0 text-xl leading-snug font-black text-balance text-fg sm:text-2xl">{item.headline}</h2>
          <p className="m-0 max-w-[62ch] text-[15px] leading-relaxed text-fg-2">{item.body}</p>
        </div>

        <ul className={cx("m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2")} aria-label="Chỉ số biến động">
          {item.indicators.map((ind, i) => {
            const d = DIR[direction(ind)];
            const Icon = d.icon;
            return (
              <motion.li key={ind.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i, duration: 0.28, ease: "easeOut" }}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-sunken px-3 py-2.5">
                <div className="min-w-0">
                  <p className="m-0 truncate text-xs text-muted" title={ind.label}>{ind.label}</p>
                  <p className="m-0 font-mono text-lg leading-tight font-bold text-fg tabular-nums">{fmtIndicator(ind)}</p>
                </div>
                <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-mono text-[13px] font-bold tabular-nums", d.tone)}
                  aria-label={`${d.word} ${fmtChange(ind)}`}>
                  <Icon className="size-4" aria-hidden />{fmtChange(ind)}
                </span>
              </motion.li>
            );
          })}
        </ul>
        <p className="m-0 text-xs text-muted">Số liệu minh họa. Nhóm ngành nào hưởng lợi trực tiếp và mạnh nhất từ cú hích này?</p>
      </div>
    </article>
  );
}
