"use client";

// Bản tin vĩ mô của quý (#103): pha chu kỳ, tiêu đề, nội dung, lãi suất điều hành, lãi tiết kiệm, CPI, chỉ số tâm lý
// Sợ hãi / Tham lam và một dòng gợi ý chu kỳ. Không có lợi suất: server chỉ trả lợi suất sau khi chốt quý.
import { Gauge, Lightbulb, Newspaper } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtRate } from "@/lib/format";
import { sentimentLabel, type CycleNews } from "@/lib/games/cycle";

export function MacroNewsCard({ news }: { news: CycleNews }) {
  const mood = sentimentLabel(news.sentiment);
  return (
    <article key={news.id} aria-labelledby="cycle-news-title" className="flex animate-game-rise flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-sunken/60 px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
          <Newspaper className="size-3.5" aria-hidden />Bản tin vĩ mô · Quý {news.quarter}
        </span>
        <span className="rounded-full border border-game-accent/40 bg-game-accent/10 px-2 py-0.5 text-xs font-semibold text-game-accent">{news.phase_label}</span>
      </header>
      <div className="flex flex-col gap-3 p-4">
        <h2 id="cycle-news-title" className="m-0 text-lg leading-snug font-bold text-fg sm:text-xl">{news.title}</h2>
        <p className="m-0 text-sm leading-relaxed text-fg-2">{news.body}</p>
        <dl className="m-0 grid grid-cols-3 gap-2">
          <Metric label="Lãi suất điều hành" value={fmtRate(news.policy_rate)} />
          <Metric label="Lãi tiết kiệm/năm" value={fmtRate(news.deposit_rate)} />
          <Metric label="Lạm phát (CPI)" value={fmtRate(news.cpi)} tone={news.cpi >= 5 ? "text-neg" : undefined} />
        </dl>
        <Sentiment value={news.sentiment} label={mood.label} tone={mood.tone} />
        <p className="m-0 flex gap-2 rounded-lg border border-medal-gold/30 bg-medal-gold/10 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-medal-gold" aria-hidden />
          <span><b className="text-fg">Gợi ý chu kỳ:</b> {news.hint}</span>
        </p>
      </div>
    </article>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised px-2.5 py-2">
      <dt className="text-xs leading-tight text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-base font-bold tabular-nums", tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}

function Sentiment({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted"><Gauge className="size-3.5" aria-hidden />Tâm lý thị trường</span>
        <span className={cx("font-semibold", tone)}>{label} · <span className="font-mono tabular-nums">{value}</span></span>
      </div>
      <div className="relative h-2.5 rounded-full bg-gradient-to-r from-neg via-ref to-pos" role="meter" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={value} aria-label={`Tâm lý thị trường: ${label}`}>
        <span aria-hidden className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-surface bg-fg shadow transition-[left] duration-500"
          style={{ left: `${value}%` }} />
      </div>
      <div aria-hidden className="flex justify-between text-[11px] text-muted"><span>Sợ hãi</span><span>Tham lam</span></div>
    </div>
  );
}
