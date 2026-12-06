"use client";

// Hồ sơ nông trại (#103, Sảnh Gieo Hạt): huy hiệu danh hiệu (`LevelEmblem`), số dư ví Hạt Mầm (nhảy số mượt khi đổi),
// huy hiệu chuỗi ngày chơi và thang cấp bậc liền mạch: một đường nối 5 node, phần đã đạt phát sáng tới đúng vị trí tổng
// tích lũy; di chuột hoặc focus vào node hiện tên danh hiệu. Mọi con số do server tính (`/api/games/lobby`).
import { Flame, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { SeedWallet } from "@/lib/games/arcade";
import { useCountTo } from "@/lib/games/useCountUp";
import { LevelEmblem } from "./LevelEmblem";

export function ProfileCard({ wallet }: { wallet: SeedWallet }) {
  const balance = useCountTo(wallet.balance, 900);
  const n = wallet.levels.length;
  // Vị trí đã đạt trên đường (0..1): cấp hiện tại là một node, phần tiến tới cấp kế tiếp là đoạn lẻ
  const fill = n > 1 ? Math.min(1, (wallet.level - 1 + (wallet.next_title ? wallet.progress_pct / 100 : 0)) / (n - 1)) : 1;
  return (
    <section aria-labelledby="arcade-profile" className="relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-20 size-72 rounded-full bg-pos/10 blur-3xl" />
      <div className="relative flex items-center gap-4">
        <LevelEmblem level={wallet.level} className="size-20 shrink-0 animate-game-pop drop-shadow-[0_0_14px_color-mix(in_srgb,var(--color-pos)_45%,transparent)] sm:size-24" />
        <div className="min-w-0 flex-1">
          <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Cấp {wallet.level} · Danh hiệu</p>
          <h2 id="arcade-profile" className="m-0 text-lg leading-tight font-bold text-fg sm:text-xl">{wallet.title}</h2>
          <p className="m-0 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap",
              wallet.streak > 0 ? "border-medal-gold/50 bg-medal-gold/15 text-medal-gold" : "border-line bg-raised text-muted")}>
              <Flame className={cx("size-4", wallet.streak > 0 && "motion-safe:animate-flame drop-shadow-[0_0_6px_var(--color-medal-gold)]")} aria-hidden />
              Chuỗi <b className="font-mono tabular-nums">{fmtInt(wallet.streak)}</b> ngày chơi
            </span>
            {!wallet.played_today && wallet.streak > 0 && <span className="text-xs text-muted">Chơi hôm nay để giữ chuỗi</span>}
          </p>
        </div>
      </div>

      <div className="relative flex flex-wrap items-end justify-between gap-3 rounded-xl border border-line bg-sunken/70 px-4 py-3">
        <div>
          <p className="m-0 text-xs text-muted">Ví Hạt Mầm</p>
          <p className="m-0 inline-flex items-center gap-2 font-mono text-[28px] leading-tight font-bold text-pos tabular-nums sm:text-[32px]" aria-label={`${fmtInt(wallet.balance)} Hạt Mầm`}>
            <Sprout className="size-6" aria-hidden />{fmtInt(Math.round(balance))}
          </p>
        </div>
        <p className="m-0 text-right text-xs text-muted">Tổng tích lũy<br /><b className="font-mono text-sm text-fg tabular-nums">{fmtInt(wallet.total)}</b></p>
      </div>

      <div className="relative mt-auto flex flex-col gap-3">
        <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] text-fg-2">
          {wallet.next_title
            ? <span>Tới <b className="text-fg">{wallet.next_title}</b>: còn <b className="font-mono text-fg tabular-nums">{fmtInt(wallet.missing)}</b> Hạt Mầm</span>
            : <span>Bạn đã đạt cấp cao nhất của Sảnh Gieo Hạt.</span>}
          {wallet.next != null && <span className="font-mono text-xs text-muted tabular-nums">{fmtInt(wallet.total)} / {fmtInt(wallet.next)}</span>}
        </p>
        {/* Thang cấp bậc: đường nền + đường sáng (width theo `fill`) và 5 node đặt đều, bù nửa node hai đầu */}
        <div className="px-4 pb-7">
          <div className="relative h-8" role="progressbar" aria-label="Tiến độ tới cấp kế tiếp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill * 100)}>
            {/* đường nối đi từ tâm node đầu tới tâm node cuối (node rộng 32px nên thụt 16px mỗi đầu) */}
            <div className="absolute inset-x-4 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised">
              <div className="h-full rounded-full bg-gradient-to-r from-pos-dim to-pos shadow-[0_0_10px_var(--color-pos)] transition-[width] duration-700" style={{ width: `${fill * 100}%` }} />
            </div>
            <ol className="absolute inset-0 m-0 flex list-none items-center justify-between p-0" aria-label="Thang cấp bậc">
              {wallet.levels.map((lv) => {
                const reached = wallet.level >= lv.level;
                const current = wallet.level === lv.level;
                return (
                  <li key={lv.level} aria-current={current ? "step" : undefined} className="group relative grid size-8 place-items-center">
                    <span tabIndex={0} aria-label={`Cấp ${lv.level}: ${lv.title}, từ ${fmtInt(lv.floor)} Hạt Mầm`}
                      className={cx("grid size-7 cursor-default place-items-center rounded-full border-2 font-mono text-[11px] font-bold tabular-nums outline-none transition-transform group-hover:scale-110 focus-visible:scale-110 focus-visible:ring-2 focus-visible:ring-pos",
                        reached ? "border-pos bg-pos-soft text-pos shadow-[0_0_10px_var(--color-pos)]" : "border-line bg-surface text-faint",
                        current && "ring-2 ring-pos/40 ring-offset-2 ring-offset-surface")}>
                      {lv.level}
                    </span>
                    <span className="absolute top-full mt-1 font-mono text-[10px] text-muted tabular-nums">{fmtInt(lv.floor)}</span>
                    <span role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1.5 hidden w-max max-w-40 rounded-md border border-line bg-raised px-2 py-1 text-center text-[11px] leading-tight font-semibold text-fg shadow-lg group-focus-within:block group-hover:block">
                      {lv.title}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
