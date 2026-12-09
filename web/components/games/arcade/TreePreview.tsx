"use client";

// Xem thử thẻ Cây Hạt Mầm không cần server: nút chuyển Chưa tưới / Đã tưới, chọn cấp 1 đến 5, bấm Tưới để xem hiệu ứng.
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import type { SeedWallet } from "@/lib/games/arcade";
import { GoldenTree } from "./GoldenTree";

const LEVELS = [
  { level: 1, floor: 0, title: "Hạt Giống Mới Gieo", icon: "seed" },
  { level: 2, floor: 400, title: "Mầm Xanh Tập Sự", icon: "sprout" },
  { level: 3, floor: 1200, title: "Cây Non Vững Vàng", icon: "sapling" },
  { level: 4, floor: 3000, title: "Nhà Đầu Tư Bản Lĩnh", icon: "tree" },
  { level: 5, floor: 7000, title: "Cổ Thụ Thị Trường", icon: "oak" },
] as const;

function mockWallet(level: number, done: boolean): SeedWallet {
  const cur = LEVELS[level - 1];
  const nxt = LEVELS[level] ?? null;
  const total = nxt ? Math.round((cur.floor + nxt.floor) / 2) : cur.floor;
  return {
    balance: total, total, level, title: cur.title, icon: cur.icon, floor: cur.floor,
    next: nxt?.floor ?? null, next_title: nxt?.title ?? null, missing: nxt ? nxt.floor - total : 0, progress_pct: nxt ? 50 : 100,
    streak: 3, played_today: true, items: {}, welcome: 50, dew: 2, dew_total: 5, dew_today: 1, dew_cap: 3, watered_today: done, water_seeds: 10,
    levels: LEVELS.map((l) => ({ level: l.level, floor: l.floor, title: l.title, icon: l.icon })),
  };
}

export function TreePreview() {
  const [level, setLevel] = useState(2);
  const [done, setDone] = useState(false);
  const chip = "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none";
  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex max-w-sm flex-col gap-4 p-4">
        <h1 className="m-0 text-lg font-bold text-fg">Xem thử Cây Hạt Mầm</h1>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Trạng thái">
          {([false, true] as const).map((d) => (
            <button key={String(d)} type="button" onClick={() => setDone(d)} aria-pressed={done === d}
              className={cx(chip, done === d ? "border-pos bg-pos-soft text-pos" : "border-line bg-surface text-muted hover:text-fg")}>
              {d ? "Đã tưới" : "Chưa tưới"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cấp cây">
          {LEVELS.map((l) => (
            <button key={l.level} type="button" onClick={() => setLevel(l.level)} aria-pressed={level === l.level}
              className={cx(chip, "font-mono tabular-nums", level === l.level ? "border-pos bg-pos-soft text-pos" : "border-line bg-surface text-muted hover:text-fg")}>
              Cấp {l.level}
            </button>
          ))}
        </div>
        <div className="w-[232px]">
          <GoldenTree wallet={mockWallet(level, done)} demo={{ done, setDone }} />
        </div>
      </div>
    </MotionConfig>
  );
}
