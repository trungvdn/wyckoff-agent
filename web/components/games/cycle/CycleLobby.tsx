"use client";

// Sảnh chờ của Vòng Quay Khủng Hoảng (#103): vòng quay minh họa, ba bước chơi, danh hiệu và Hạt Mầm, lượt thưởng còn trong
// ngày; có ván đang dở thì cho chơi tiếp. Đang tải thì giữ chỗ, lỗi thì cho thử lại.
import { ArrowRight, ChevronDown, Eye, Layers, Play, RotateCcw, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDec1, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import type { CycleHome } from "@/lib/games/cycle";
import { CycleWheel } from "./CycleWheel";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Eye, title: "Đoán", text: "Đọc tin, đoán nền kinh tế đang ở đâu trên vòng quay" },
  { icon: Layers, title: "Chia vốn", text: "Xếp vốn vào bốn cột, phần còn lại là tiền mặt" },
  { icon: Zap, title: "Vượt sốc", text: "Có 10 giây để xử lý tin xấu bất ngờ" },
];
const noop = () => {};

export function CycleLobby({ home, busy, error, onRetry, onStart, onResume }: {
  home: CycleHome | null; busy: boolean; error: string | null; onRetry: () => void; onStart: () => void; onResume: () => void;
}) {
  const active = home?.active;
  // Có ván dở: bấm Ván mới lần đầu chỉ hỏi lại, lần hai mới bỏ ván dở
  const [confirmNew, setConfirmNew] = useState(false);
  return (
    <section aria-labelledby="cycle-title" className="game-card mx-auto grid w-full max-w-[1100px] animate-game-rise gap-5 rounded-2xl p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] md:gap-8">
      <div className="flex min-w-0 flex-col justify-center gap-5">
        <div className="flex flex-col gap-2">
          <h1 id="cycle-title" className="m-0 text-[30px] leading-[1.08] font-bold tracking-tight text-balance text-fg sm:text-[42px]">Vòng Quay Khủng Hoảng</h1>
          <p className="m-0 text-base leading-relaxed text-fg-2">
            Bạn giữ quỹ <b className="whitespace-nowrap text-fg tabular-nums">{fmtMoney(home?.rules.capital ?? 1_000_000_000)}</b> qua 8 quý. Sóng tới lúc nào, không ai báo trước.
          </p>
        </div>
        <ol className="m-0 grid list-none gap-3 p-0">
          {STEPS.map((s) => (
            <li key={s.title} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-game-cycle/15 text-game-cycle"><s.icon className="size-5" aria-hidden /></span>
              <span className="text-sm leading-snug text-fg-2"><b className="block text-[15px] text-fg">{s.title}</b>{s.text}</span>
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="m-0 flex flex-wrap items-center gap-3 text-sm text-neg">{error}
            {!home && <Button variant="ghost" onClick={onRetry}>Thử lại</Button>}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {active ? (
            <>
              <Button onClick={onResume} disabled={busy} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
                <Play className="size-4" aria-hidden />Chơi tiếp quý {active.quarter + 1}
              </Button>
              <Button variant="ghost" onClick={() => (confirmNew ? onStart() : setConfirmNew(true))} disabled={busy} className="inline-flex h-12 items-center gap-2 px-4">
                <RotateCcw className="size-4" aria-hidden />{confirmNew ? "Bỏ ván dở, chơi ván mới" : "Ván mới"}
              </Button>
            </>
          ) : (
            <Button onClick={onStart} disabled={busy || !home} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
              Bắt đầu chu kỳ <ArrowRight className="size-4" aria-hidden />
            </Button>
          )}
        </div>
        {home ? (
          <p className="m-0 min-h-5 text-sm text-muted">
            {home.best_pct != null && <>Kỷ lục <b className="font-mono text-fg tabular-nums">{fmtPct2(home.best_pct)}</b><span aria-hidden> · </span></>}
            Còn <b className="font-mono text-fg tabular-nums">{fmtInt(home.rewards_left)}/{fmtInt(home.daily_rewards)}</b> lượt có thưởng hôm nay
          </p>
        ) : <Skeleton className="h-5 w-56" />}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div aria-hidden inert className="mx-auto w-full max-w-[340px] md:max-w-none"><CycleWheel stage="play" history={[]} guess={null} onGuess={noop} demo /></div>
        <details className="group text-sm text-fg-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold hover:text-fg">Danh hiệu và luật tính<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {(home?.rules.titles ?? []).map((t) => (
              <li key={t.id} className="flex items-start gap-3 text-[13px] leading-snug">
                <span className="min-w-0 flex-1"><b className="text-fg">{t.label}</b><span className="block text-muted">{t.rule}</span></span>
                <span className="font-mono font-semibold whitespace-nowrap text-medal-gold tabular-nums">+{fmtInt(t.seeds)}</span>
              </li>
            ))}
          </ul>
          <p className="m-0 mt-2 text-[13px] leading-snug text-muted">
            Chia đều là quỹ luôn để 25% mỗi lớp. Đổi tỷ trọng tốn phí {fmtDec1(home?.rules.fee_pct ?? 0.3)}% trên phần vốn chuyển lớp.
          </p>
        </details>
        <p className="m-0 text-xs leading-relaxed text-muted">Sự kiện và lợi suất là mô phỏng hư cấu, không phải dự báo hay khuyến nghị mua bán.</p>
      </div>
    </section>
  );
}
