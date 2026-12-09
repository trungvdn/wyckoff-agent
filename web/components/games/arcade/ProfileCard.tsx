"use client";

// Hồ sơ người chơi (Progression HUD, #103, Sảnh Gieo Hạt): Cây Hạt Mầm ở cột phải (`GoldenTree`, tưới mỗi ngày một lần),
// huy hiệu cấp bậc nổi khối trong khung lục giác (`LevelEmblem`),
// thanh kinh nghiệm tới cấp kế tiếp có vệt sáng chạy, hàng HUD ba ô (Hạt Mầm là điểm kinh nghiệm chỉ tăng, nhảy số
// mượt khi đổi, là điểm đến của hạt bay khi nhận thưởng; chuỗi ngày chơi; Giọt Sương quý hiếm để đổi quà, khung viền
// sang hơn, chỉ nhận từ Thử thách Thực chiến) và thang 5 cấp bậc: di chuột hoặc focus vào node hiện tên.
// Mọi con số do server tính (`/api/games/lobby`).
import { Flame, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { SeedWallet } from "@/lib/games/arcade";
import { useCountTo } from "@/lib/games/useCountUp";
import { WALLET_TARGET_ID } from "./CoinFlight";
import { DEW_HINT, DewIcon, SEED_HINT } from "./DewIcon";
import { GoldenTree } from "./GoldenTree";
import { LevelEmblem } from "./LevelEmblem";

export function ProfileCard({ wallet }: { wallet: SeedWallet }) {
  const balance = useCountTo(wallet.balance, 900);
  const n = wallet.levels.length;
  const top = !wallet.next_title;
  const xp = top ? 100 : wallet.progress_pct;
  // Vị trí đã đạt trên thang (0..1): cấp hiện tại là một node, phần tiến tới cấp kế tiếp là đoạn lẻ
  const fill = n > 1 ? Math.min(1, (wallet.level - 1 + (top ? 0 : wallet.progress_pct / 100)) / (n - 1)) : 1;
  return (
    <section aria-labelledby="arcade-profile" className="game-card relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl p-4 sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 size-80 rounded-full bg-game-xp/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-16 -bottom-24 size-64 rounded-full bg-medal-gold/8 blur-3xl" />

      {/* Hai cột từ sm: hồ sơ (cấp, kinh nghiệm, HUD) bên trái, Cây Hạt Mầm bên phải */}
      <div className="relative grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
      <div className="flex min-w-0 flex-col justify-between gap-4">
      <div className="relative flex items-center gap-4">
        {/* Huy hiệu nổi khối: đế tối, viền sáng mép trên, bóng đổ xuống dưới */}
        <div className="relative grid size-24 shrink-0 place-items-center rounded-3xl bg-linear-to-b from-game-elev-3 to-sunken shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_10px_24px_-10px_var(--color-game-shadow),0_4px_0_var(--color-sunken)] sm:size-28">
          <LevelEmblem level={wallet.level} className="size-20 animate-game-pop drop-shadow-[0_6px_10px_color-mix(in_srgb,var(--color-game-xp)_40%,transparent)] sm:size-24" />
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-game-xp/50 bg-surface px-2 py-0.5 font-mono text-[11px] font-black whitespace-nowrap text-game-xp tabular-nums shadow">
            Cấp {wallet.level}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Cấp {wallet.level} · Danh hiệu</p>
          <h2 id="arcade-profile" className="m-0 text-lg leading-tight font-bold text-fg sm:text-xl">{wallet.title}</h2>
          {/* Thanh kinh nghiệm: tiến độ trong cấp hiện tại, vệt sáng chạy qua phần đã đạt */}
          <div className="mt-3">
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-fg-2">{top ? "Cấp cao nhất" : <>Tới <b className="text-fg">{wallet.next_title}</b></>}</span>
              {wallet.next != null && <span className="font-mono text-muted tabular-nums">{fmtInt(wallet.total)} / {fmtInt(wallet.next)}</span>}
            </div>
            <div className="relative h-3 overflow-hidden rounded-full bg-sunken shadow-[inset_0_1px_2px_var(--color-game-shadow)]"
              role="progressbar" aria-label="Kinh nghiệm tới cấp kế tiếp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(xp)}>
              <div className="relative h-full overflow-hidden rounded-full bg-linear-to-r from-pos-dim via-pos to-game-xp shadow-[0_0_12px_var(--color-game-xp)] transition-[width] duration-700 ease-out" style={{ width: `${Math.max(xp, 3)}%` }}>
                <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-game-xp-glow to-transparent motion-safe:animate-game-shimmer" />
              </div>
            </div>
            <p className="m-0 mt-1 text-xs text-muted">
              {top ? "Bạn đã đạt cấp cao nhất của Sảnh Gieo Hạt." : <>Còn <b className="font-mono text-fg tabular-nums">{fmtInt(wallet.missing)}</b> Hạt Mầm để lên cấp</>}
            </p>
          </div>
        </div>
      </div>

      {/* Hàng HUD: ví (điểm đến của hạt bay), chuỗi ngày, tổng tích lũy */}
      <div className="relative grid grid-cols-3 gap-2">
        <div id={WALLET_TARGET_ID} className="game-card-hi ring-1 ring-pos/30 shadow-[0_0_22px_-8px_var(--color-pos)] col-span-3 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 sm:col-span-1 sm:block">
          <p className="m-0 text-xs text-muted">Hạt Mầm <span className="text-faint">· kinh nghiệm</span></p>
          <p className="m-0 inline-flex items-center gap-1.5 font-mono text-[22px] leading-tight font-black text-pos tabular-nums" aria-label={`${fmtInt(wallet.balance)} Hạt Mầm. ${SEED_HINT}`} title={SEED_HINT}>
            <Sprout className="size-5 drop-shadow-[0_0_6px_var(--color-pos)]" aria-hidden /><span className="drop-shadow-[0_0_10px_color-mix(in_srgb,var(--color-pos)_55%,transparent)]">{fmtInt(Math.round(balance))}</span>
          </p>
        </div>
        <div className={cx("game-card-hi col-span-3 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 sm:col-span-1 sm:block", wallet.streak > 0 && "ring-1 ring-medal-gold/40")}>
          <p className="m-0 text-xs text-muted">Chuỗi ngày chơi</p>
          <p className={cx("m-0 inline-flex items-center gap-1.5 font-mono text-[22px] leading-tight font-black tabular-nums", wallet.streak > 0 ? "text-medal-gold" : "text-faint")}>
            <Flame className={cx("size-5", wallet.streak > 0 && "fill-current motion-safe:animate-flame drop-shadow-[0_0_6px_var(--color-medal-gold)]")} aria-hidden />
            {fmtInt(wallet.streak)}<span className="text-xs font-semibold">ngày</span>
          </p>
        </div>
        {/* Giọt Sương: khung viền sang hơn ô Hạt Mầm, vệt sáng lướt chéo, rê chuột hiện giải thích */}
        <div tabIndex={0} aria-label={`Giọt Sương: ${fmtInt(wallet.dew)}. ${DEW_HINT}`}
          className="dew-frame group relative col-span-3 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-dew sm:col-span-1 sm:block">
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
            <span className="absolute inset-y-0 left-0 w-1/4 bg-linear-to-r from-transparent via-white/30 to-transparent motion-safe:animate-dew-glint" />
          </span>
          <p className="relative m-0 text-xs text-muted">Giọt Sương <span className="text-faint">· đổi quà</span></p>
          <p className="relative m-0 inline-flex items-center gap-1.5 font-mono text-[22px] leading-tight font-black text-dew tabular-nums">
            <DewIcon className="size-5 drop-shadow-[0_0_6px_var(--color-dew)]" />{fmtInt(wallet.dew)}
          </p>
          <span role="tooltip" className="pointer-events-none absolute right-0 bottom-full z-20 mb-2 hidden w-60 rounded-lg border border-line bg-raised px-3 py-2 text-left text-xs leading-snug text-fg-2 shadow-lg group-focus-within:block group-hover:block">
            <b className="text-dew">Giọt Sương.</b> {DEW_HINT}
          </span>
        </div>
      </div>
      <p className="relative m-0 -mt-2 min-h-4 text-xs text-muted">
        {!wallet.played_today && wallet.streak > 0 ? "Chơi một ván hôm nay để giữ chuỗi ngày." : `Hạt Mầm chỉ tăng, lên cấp cây. Giọt Sương hôm nay ${fmtInt(wallet.dew_today)}/${fmtInt(wallet.dew_cap)}, nhận từ Thử thách Thực chiến.`}
      </p>
      </div>
      <GoldenTree wallet={wallet} />
      </div>

      {/* Thang cấp bậc: đường nền + đường sáng (width theo `fill`) và 5 node đặt đều, bù nửa node hai đầu */}
      <div className="relative mt-auto px-3 pb-6">
        <div className="relative h-10" role="progressbar" aria-label="Thang cấp bậc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill * 100)}>
          <div className="absolute inset-x-5 top-1/2 h-1 -translate-y-1/2 rounded-full bg-sunken">
            <div className="h-full rounded-full bg-linear-to-r from-pos-dim to-pos transition-[width] duration-700" style={{ width: `${fill * 100}%` }} />
          </div>
          <ol className="absolute inset-0 m-0 flex list-none items-center justify-between p-0" aria-label="Các cấp bậc">
            {wallet.levels.map((lv) => {
              const reached = wallet.level >= lv.level;
              const current = wallet.level === lv.level;
              return (
                <li key={lv.level} aria-current={current ? "step" : undefined} className="group relative grid size-10 place-items-center">
                  <span tabIndex={0} aria-label={`Cấp ${lv.level}: ${lv.title}, từ ${fmtInt(lv.floor)} Hạt Mầm`}
                    className={cx("grid size-10 cursor-default place-items-center rounded-full bg-surface outline-none transition-transform group-hover:scale-110 focus-visible:scale-110 focus-visible:ring-2 focus-visible:ring-pos",
                      reached ? "ring-1 ring-pos/50" : "ring-1 ring-line",
                      current && "ring-2 ring-pos ring-offset-2 ring-offset-surface")}>
                    <LevelEmblem level={lv.level} className={cx("size-9", !reached && "opacity-40 grayscale")} />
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
    </section>
  );
}
