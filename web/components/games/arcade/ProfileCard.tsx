"use client";

// Hồ sơ nông trại (#103, Sảnh Gieo Hạt): cây theo cấp bậc, danh hiệu, số dư ví Hạt Mầm, chuỗi ngày chơi, thanh tiến độ
// tới cấp kế tiếp và thang 5 cấp. Mọi con số do server tính (`/api/games/lobby`).
import { Flame, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { SeedWallet } from "@/lib/games/arcade";
import { useCountUp } from "@/lib/games/useCountUp";
import { LEVEL_ICON } from "./levels";

export function ProfileCard({ wallet }: { wallet: SeedWallet }) {
  const Icon = LEVEL_ICON[wallet.icon];
  const balance = useCountUp(wallet.balance, 900);
  return (
    <section aria-labelledby="arcade-profile" className="relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-20 size-72 rounded-full bg-pos/10 blur-3xl" />
      <div className="relative flex items-center gap-4">
        <span className="grid size-16 shrink-0 animate-game-pop place-items-center rounded-2xl border border-pos/40 bg-pos/10 text-pos sm:size-20">
          <Icon className="size-8 sm:size-10" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Cấp {wallet.level} · Danh hiệu</p>
          <h2 id="arcade-profile" className="m-0 text-lg leading-tight font-bold text-fg sm:text-xl">{wallet.title}</h2>
          <p className="m-0 mt-1 text-[13px] text-fg-2">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Flame className={cx("size-4", wallet.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />
              Chuỗi <b className="font-mono text-fg tabular-nums">{fmtInt(wallet.streak)}</b> ngày chơi
            </span>
            {!wallet.played_today && wallet.streak > 0 && <span className="block text-xs text-muted">Chơi hôm nay để giữ chuỗi</span>}
          </p>
        </div>
      </div>

      <div className="relative flex flex-wrap items-end justify-between gap-3 rounded-xl border border-line bg-sunken/70 px-4 py-3">
        <div>
          <p className="m-0 text-xs text-muted">Ví Hạt Mầm</p>
          <p className="m-0 inline-flex items-center gap-2 font-mono text-[28px] leading-tight font-bold text-pos tabular-nums sm:text-[32px]">
            <Sprout className="size-6" aria-hidden />{fmtInt(Math.round(balance))}
          </p>
        </div>
        <p className="m-0 text-right text-xs text-muted">Tổng tích lũy<br /><b className="font-mono text-sm text-fg tabular-nums">{fmtInt(wallet.total)}</b></p>
      </div>

      <div className="relative flex flex-col gap-1.5">
        <div className="h-2.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={wallet.progress_pct} aria-label="Tiến độ tới cấp kế tiếp">
          <div className="h-full rounded-full bg-pos transition-[width] duration-700" style={{ width: `${wallet.progress_pct}%` }} />
        </div>
        <p className="m-0 text-[13px] text-fg-2">
          {wallet.next_title
            ? <>Còn thiếu <b className="font-mono text-fg tabular-nums">{fmtInt(wallet.missing)}</b> Hạt Mầm nữa để thăng hạng lên <b className="text-fg">{wallet.next_title}</b></>
            : "Bạn đã đạt cấp cao nhất của Sảnh Gieo Hạt."}
        </p>
      </div>

      <ol className="relative m-0 mt-auto grid list-none grid-cols-5 gap-1.5 p-0" aria-label="Thang cấp bậc">
        {wallet.levels.map((lv) => {
          const LI = LEVEL_ICON[lv.icon];
          const reached = wallet.level >= lv.level;
          return (
            <li key={lv.level} title={`${lv.title}: từ ${fmtInt(lv.floor)} Hạt Mầm`} aria-current={wallet.level === lv.level ? "step" : undefined}
              className={cx("flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-center",
                wallet.level === lv.level ? "border-pos/60 bg-pos/10" : "border-line bg-raised", !reached && "opacity-50")}>
              <LI className={cx("size-4", reached ? "text-pos" : "text-faint")} aria-hidden />
              <span className="font-mono text-[11px] text-muted tabular-nums">{fmtInt(lv.floor)}</span>
              <span className="sr-only">{lv.title}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
