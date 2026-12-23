"use client";

// Sảnh chờ của Cân Định Giá (#103): ba bước chơi cạnh một chiếc cân tự chất dần ba quả, nút bắt đầu và kỷ lục.
import { ArrowRight, Hammer, Scale, Weight, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { fmtInt } from "@/lib/format";
import { MAX_SEEDS } from "@/lib/games/valuation";
import { CASES, KNOCKS, ROUNDS, type MetricKey } from "@/lib/games/valuationCases";
import { BalanceScale } from "./BalanceScale";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Weight, title: "Mở quả cân", text: "Mỗi quả là một chỉ số, kéo cân về một bên" },
  { icon: Hammer, title: "Gõ quả đáng ngờ", text: `Có quả rỗng ruột, trông nặng mà không thật. Cả lượt chỉ có ${fmtInt(KNOCKS)} nhát búa` },
  { icon: Scale, title: "Chốt sớm", text: "Mở càng ít quả, giữ càng nhiều Hạt Mầm" },
];
const DEMO = CASES.find((c) => c.id === "khu-cong-nghiep") ?? CASES[0];
const DEMO_ORDER: MetricKey[] = ["pe", "debt", "growth"];

export function ValuationLobby({ best, onStart }: { best: number; onStart: () => void }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= DEMO_ORDER.length) return;
    const id = window.setTimeout(() => setShown(shown + 1), 700);
    return () => window.clearTimeout(id);
  }, [shown]);
  return (
    <section aria-labelledby="valuation-title" className="game-card mx-auto grid w-full max-w-[1100px] animate-game-rise gap-5 rounded-2xl p-4 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8">
      <div className="flex min-w-0 flex-col justify-center gap-5">
        <h1 id="valuation-title" className="m-0 text-[32px] leading-[1.06] font-bold tracking-tight text-balance text-fg sm:text-[46px]">Cân Định Giá: Đắt Hay Rẻ?</h1>
        <ol className="m-0 grid list-none gap-3.5 p-0">
          {STEPS.map((s) => (
            <li key={s.title} className="flex items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-medal-gold/15 text-medal-gold"><s.icon className="size-6" aria-hidden /></span>
              <span className="text-sm leading-snug text-fg-2 sm:text-[15px]"><b className="block text-base text-fg">{s.title}</b>{s.text}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={onStart} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">Mở tiệm cân <ArrowRight className="size-4" aria-hidden /></Button>
          <p className="m-0 text-sm text-muted">
            {fmtInt(ROUNDS)} khách · tối đa <b className="text-fg tabular-nums">{fmtInt(MAX_SEEDS)}</b> Hạt Mầm
            {best > 0 && <> · kỷ lục <b className="text-fg tabular-nums">{fmtInt(best)}</b></>}
          </p>
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted">Doanh nghiệp và số liệu là hư cấu, dựng để học. Không phải khuyến nghị mua bán.</p>
      </div>
      <div aria-hidden className="mx-auto flex w-full max-w-[400px] items-center md:max-w-none">
        <BalanceScale c={DEMO} open={DEMO_ORDER.slice(0, shown)} broken={[]} solid={[]} />
      </div>
    </section>
  );
}
