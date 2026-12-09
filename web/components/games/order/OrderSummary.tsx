"use client";

// Tổng kết ván Bản Lĩnh Vào Lệnh (#103): danh hiệu theo số lệnh đạt chuẩn, điểm trung bình, Hạt Mầm và Giọt Sương server
// đã cộng (`SeedReceipt`), ba thẻ lệnh kèm điểm 4 trụ cột và bẫy đã mắc. Pháo giấy khi có lệnh đạt chuẩn; nút chơi ván mới
// và quay lại Sảnh Gieo Hạt.
import { motion } from "framer-motion";
import { ArrowRight, Crosshair, Gamepad2, RotateCcw, Star } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { ROUNDS, type DrillRound } from "@/lib/games/order";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";
import { DewIcon } from "../arcade/DewIcon";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-teal", "--color-dew", "--color-confetti-silver"];
const TITLES = [
  { min: 3, title: "Bậc Thầy Vào Lệnh", hint: "Cả ba lệnh đều có logic: đúng loại lệnh, đúng giá, đúng tỷ trọng, kỷ luật đòn bẩy." },
  { min: 2, title: "Nhà Giao Dịch Bản Lĩnh", hint: "Hai lệnh đạt chuẩn. Xem lại lệnh còn mắc bẫy để hoàn thiện." },
  { min: 1, title: "Tay Lệnh Tập Sự", hint: "Một lệnh đạt chuẩn. Đọc kỹ sổ lệnh và Rtt trước khi bấm." },
  { min: 0, title: "Còn Mắc Bẫy Cảm Xúc", hint: "Chưa lệnh nào đạt 85 điểm. Đọc gợi ý tối ưu ở từng lệnh rồi thử ván mới." },
];

export function OrderSummary({ rounds, receipt, onNewRun }: { rounds: DrillRound[]; receipt: Receipt | null; onNewRun: () => void }) {
  const passed = rounds.filter((r) => r.score.passed).length;
  const avg = rounds.length ? rounds.reduce((s, r) => s + r.score.total, 0) / rounds.length : 0;
  const t = TITLES.find((x) => passed >= x.min) ?? TITLES[TITLES.length - 1];
  const shownAvg = useCountUp(avg, 900, 200);
  const play = receipt && typeof receipt === "object" ? receipt : null;

  useEffect(() => {
    // Màn hẹp: thẻ tổng kết chiếm hết bề ngang, pháo giấy nào cũng rơi qua chữ nên không bắn
    if (passed < 1 || !window.matchMedia("(min-width: 1024px)").matches) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      // Hai cột pháo giấy bắn gần thẳng đứng sát hai mép màn hình (ngoài thẻ 1000px), ít mảnh, rơi nhanh: không bay ngang
      // qua điểm, danh hiệu và thẻ lệnh ở giữa
      const colors = CONFETTI.map((c) => css.getPropertyValue(c).trim()).filter(Boolean);
      const count = passed === ROUNDS ? 36 : 22;
      for (const [x, angle] of [[0.01, 84], [0.99, 96]] as const) {
        confetti({ particleCount: count, angle, spread: 14, startVelocity: 52, gravity: 1.4, drift: 0, scalar: 0.75, ticks: 120,
          origin: { x, y: 1 }, colors, disableForReducedMotion: true, zIndex: 60 });
      }
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [passed]);

  return (
    <section aria-labelledby="order-summary" className="game-card-hi relative mx-auto flex w-full max-w-[1000px] animate-game-rise flex-col overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-game-order/15 blur-3xl" />
      <div className="relative flex flex-col items-center gap-2 px-4 pt-6 pb-5 text-center sm:px-8">
        <span className="grid size-14 animate-game-pop place-items-center rounded-full border border-game-order/50 bg-game-order/12 text-game-order">
          <Crosshair className="size-7" aria-hidden />
        </span>
        <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Danh hiệu đạt được</p>
        <h1 id="order-summary" className="m-0 text-[26px] leading-tight font-bold text-fg sm:text-[30px]">{t.title}</h1>
        <p className="m-0 max-w-md text-sm text-fg-2">{t.hint}</p>

        <dl className="m-0 mt-3 grid w-full max-w-xl grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Lệnh đạt chuẩn" value={`${fmtInt(passed)}/${ROUNDS}`} />
          <Stat label="Điểm trung bình" value={fmtInt(Math.round(shownAvg))} />
          <Stat label="Giọt Sương" value={play ? `+${fmtInt(play.dew)}` : "—"} icon={<DewIcon className="size-4" bright />} tone="text-dew" />
          <Stat label="XP nhận được" value={play ? `+${fmtInt(play.seeds)}` : "—"} icon={<Star className="size-4 text-game-xp" aria-hidden />} />
        </dl>
        <SeedReceipt receipt={receipt} challenge className="mt-1" />
      </div>

      <div className="relative border-t border-line px-4 py-4 sm:px-6">
        <h2 className="m-0 mb-3 text-sm font-semibold text-fg">Ba lệnh của ván</h2>
        <ol className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-3">
          {rounds.map((r, i) => (
            <motion.li key={r.brief.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 * i }}
              className={cx("flex flex-col gap-2 rounded-xl border border-t-[3px] bg-sunken p-3", r.score.passed ? "border-pos/40 border-t-pos" : "border-neg/35 border-t-neg")}>
              <div className="flex items-center justify-between gap-2 font-mono text-xs text-muted tabular-nums">
                <span>{r.brief.clock} · {r.brief.symbol}</span>
                <span className={cx("text-sm font-bold", r.score.passed ? "text-pos" : "text-fg")}>{fmtInt(r.score.total)}/100</span>
              </div>
              <h3 className="m-0 text-sm leading-snug font-bold text-fg">{r.brief.title}</h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-fg-2">
                {r.score.pillars.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2"><span className="truncate">{p.title}</span><span className="font-mono tabular-nums">{fmtInt(p.score)}/{fmtInt(p.max)}</span></li>
                ))}
              </ul>
              <p className="m-0 mt-auto min-h-5 text-xs text-muted">{r.score.traps.length ? `Bẫy: ${r.score.traps.join(", ")}` : r.score.timeout ? "Hết giờ" : "Không mắc bẫy"}</p>
            </motion.li>
          ))}
        </ol>
      </div>

      <div className="relative flex flex-col-reverse items-stretch gap-2 border-t border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-fg-2 hover:border-line-strong hover:text-fg sm:mr-auto">
          <Gamepad2 className="size-4" aria-hidden />Về Sảnh Gieo Hạt
        </Link>
        <Button autoFocus onClick={onNewRun} className="inline-flex items-center justify-center gap-2">
          <RotateCcw className="size-4" aria-hidden />Chơi ván mới <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon?: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 flex items-center gap-1 font-mono text-xl font-bold whitespace-nowrap tabular-nums", tone ?? "text-fg")}>{icon}{value}</dd>
    </div>
  );
}
