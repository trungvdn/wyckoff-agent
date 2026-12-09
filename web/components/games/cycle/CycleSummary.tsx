"use client";

// Tổng kết chu kỳ (#103): danh hiệu, NAV cuối, % lợi nhuận, Max Drawdown, so với hai đường tham chiếu, Hạt Mầm nhận
// (hoặc lý do không nhận khi đã hết lượt thưởng trong ngày), biểu đồ NAV 8 quý và tóm tắt từng quý.
// Pháo giấy khi đạt từ Nhà Quản Lý Quỹ Bản Lĩnh; giảm chuyển động thì không bắn.
import { BadgeCheck, RefreshCcw, Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtMoney, fmtPct, fmtPct2, fmtPnl, fmtRate, fmtWeight } from "@/lib/format";
import { ASSET_IDS, ASSET_META, toneOf, type CycleQuarter, type CycleRun } from "@/lib/games/cycle";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";
import { DewIcon } from "../arcade/DewIcon";
import { DEW_NOTE } from "../arcade/SeedReceipt";
import { NavChart } from "./NavChart";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function CycleSummary({ run, seedsTotal, busy, onNew }: { run: CycleRun; seedsTotal: number | null; busy: boolean; onNew: () => void }) {
  const f = run.finished!;
  const nav = useCountUp(run.nav, 1200, 250);
  const seeds = useCountUp(f.seeds, 900, 500);
  const [sel, setSel] = useState<number | null>(null);
  const picked = sel == null ? null : run.history[sel] ?? null;
  const celebrate = f.title_id === "master" || f.title_id === "manager";

  useEffect(() => {
    if (!celebrate) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: f.title_id === "master" ? 100 : 60, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean),
        disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [celebrate, f.title_id]);

  return (
    <section aria-labelledby="cycle-summary" className="game-card-hi relative mx-auto flex w-full max-w-[960px] animate-game-rise flex-col overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-game-accent/10 blur-3xl" />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-7 pb-5 text-center sm:px-8">
        <div className="relative flex w-full max-w-2xl flex-col items-center gap-2 rounded-xl border-2 border-medal-gold/50 px-4 py-6 sm:px-8"
          style={{ background: "linear-gradient(180deg, color-mix(in srgb, var(--color-medal-gold) 9%, transparent), transparent 70%)" }}>
          <span aria-hidden className="pointer-events-none absolute inset-1.5 rounded-lg border border-medal-gold/25" />
          <span className="grid size-14 animate-game-pop place-items-center rounded-full border-2 border-medal-gold/60 bg-medal-gold/15 text-medal-gold">
            <BadgeCheck className="size-7" aria-hidden />
          </span>
          <p className="m-0 text-xs font-semibold tracking-[0.25em] text-medal-gold-fg uppercase">Chứng nhận Quản lý quỹ · 8 quý</p>
          <h1 id="cycle-summary" className="m-0 text-[26px] leading-tight font-bold text-fg sm:text-[32px]">{f.title}</h1>
          <p className="m-0 max-w-md text-sm text-fg-2">{f.title_rule}</p>
        </div>

        <dl className="m-0 mt-3 grid w-full max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Tài sản cuối" value={fmtMoney(Math.round(nav))} />
          <Stat label="Lợi nhuận" value={fmtPct2(run.return_pct)} tone={toneOf(run.return_pct)} />
          <Stat label="Max Drawdown" value={run.max_dd_pct > 0 ? `-${fmtWeight(run.max_dd_pct)}` : fmtWeight(0)} tone={run.max_dd_pct > 0 ? "text-neg" : "text-ref"} />
          <Stat label="Hạt Mầm" value={`+${fmtInt(Math.round(seeds))}`} tone="text-pos" icon={<Sprout className="size-4" aria-hidden />} />
        </dl>
        <p className="m-0 text-xs text-muted">
          {f.rewarded
            ? <>Đã cộng vào sổ Hạt Mầm{seedsTotal != null && <>, tổng <b className="font-mono text-fg tabular-nums">{fmtInt(seedsTotal)}</b></>}.</>
            : "Hôm nay đã đủ lượt có thưởng, ván này không cộng Hạt Mầm. Lượt thưởng mở lại vào ngày mai."}
        </p>
        {/* Giọt Sương: Vòng Quay là Thử thách Thực chiến; hiện số nhận hoặc lý do chưa nhận (hạng Bài Học không có) */}
        <p className="m-0 flex min-h-6 flex-wrap items-center justify-center gap-x-2 text-[13px] text-fg-2">
          {(run.dew ?? 0) > 0
            ? <><DewIcon className="size-4" /><span>Giọt Sương <b className="font-mono text-dew tabular-nums">+{fmtInt(run.dew ?? 0)}</b> đã vào ví</span></>
            : <><DewIcon className="size-4 opacity-50" /><span className="text-muted">{f.title_id === "lesson" ? "Hạng Bài Học chưa có Giọt Sương: giữ được vốn để nhận từ hạng Người Sống Sót." : DEW_NOTE[run.dew_note ?? "not_met"] ?? DEW_NOTE.not_met}</span></>}
        </p>
      </div>

      <div className="relative grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-line px-4 py-4 sm:px-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="m-0 text-sm font-semibold text-fg">Tài sản qua 8 quý so với tham chiếu</h2>
          <NavChart run={run} height={190} />
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted">
            <li>Gửi tiết kiệm thuần túy: <b className={cx("font-mono tabular-nums", toneOf(f.savings_pct))}>{fmtPct2(f.savings_pct)}</b></li>
            <li>Chia đều 25% không đổi: <b className={cx("font-mono tabular-nums", toneOf(f.equal_pct))}>{fmtPct2(f.equal_pct)}</b></li>
          </ul>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="m-0 text-sm font-semibold text-fg">Từng quý</h2>
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {run.history.map((q, i) => (
              <li key={q.quarter}>
                <button type="button" aria-pressed={sel === i} onClick={() => setSel(sel === i ? null : i)}
                  className={cx("flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors",
                    sel === i ? "border-game-accent/60 bg-game-accent/10" : "border-transparent bg-sunken hover:border-line-strong")}>
                  <span className="w-7 shrink-0 font-mono text-muted tabular-nums">Q{q.quarter}</span>
                  <span className="min-w-0 flex-1 truncate text-fg-2" title={q.title}>{q.phase_label}</span>
                  <span className={cx("font-mono whitespace-nowrap tabular-nums", toneOf(q.pnl_total))}>{fmtPnl(q.pnl_total, q.quarter_pct)}</span>
                </button>
              </li>
            ))}
          </ol>
          {picked ? <QuarterDetail q={picked} /> : <p className="m-0 text-xs text-muted">Bấm vào một quý để xem tỷ trọng bạn đã chọn.</p>}
        </div>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-2 border-t border-line px-4 py-4 sm:justify-end sm:px-8">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button autoFocus onClick={onNew} disabled={busy} className="inline-flex h-11 items-center gap-2 px-5">
          <RefreshCcw className="size-4" aria-hidden />Chơi Chu Kỳ Mới
        </Button>
      </div>
    </section>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon?: React.ReactNode; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 flex items-center gap-1 font-mono text-base font-bold whitespace-nowrap tabular-nums sm:text-lg", tone ?? "text-fg")}>{icon}{value}</dd>
    </div>
  );
}

/** Phân bổ đã chọn của một quý: thanh xếp chồng và lợi suất từng lớp. */
function QuarterDetail({ q }: { q: CycleQuarter }) {
  return (
    <div className="flex animate-game-rise flex-col gap-2 rounded-lg border border-line bg-raised p-3" aria-live="polite">
      <p className="m-0 text-xs font-semibold text-fg">Quý {q.quarter} · {q.title}</p>
      <div role="img" aria-label={ASSET_IDS.map((k) => `${ASSET_META[k].short} ${q.weights[k]}%`).join(", ")} className="flex h-5 w-full overflow-hidden rounded-md bg-sunken">
        {ASSET_IDS.map((k) => <span key={k} style={{ width: `${q.weights[k]}%`, background: ASSET_META[k].color }} />)}
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 text-xs">
        {ASSET_IDS.map((k) => (
          <li key={k} className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-fg-2"><span aria-hidden className="size-2 shrink-0 rounded-sm" style={{ background: ASSET_META[k].color }} /><span className="truncate">{ASSET_META[k].short}</span></span>
            <span className="font-mono whitespace-nowrap tabular-nums"><b className="text-fg">{fmtRate(q.weights[k])}</b> <span className={toneOf(q.returns[k])}>{fmtPct(q.returns[k])}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
