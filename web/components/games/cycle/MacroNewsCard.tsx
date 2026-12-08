"use client";

// Bản tin vĩ mô của quý (#103), dạng terminal: băng tin có pha chu kỳ (xanh tăng trưởng, hổ phách lạm phát, đỏ khủng
// hoảng), tiêu đề, nội dung, 3 chỉ số vĩ mô kèm hướng đổi so với quý trước, tâm lý Sợ hãi / Tham lam và gợi ý chu kỳ
// (ẩn sẵn, bấm bóng đèn để xem). Không có lợi suất: server chỉ trả lợi suất sau khi chốt quý.
import { ArrowDown, ArrowUp, Gauge, Lightbulb, Minus, Radio } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtRate } from "@/lib/format";
import { phaseTone, sentimentLabel, type CycleNews } from "@/lib/games/cycle";

export function MacroNewsCard({ news, prev }: { news: CycleNews; /** Bản tin quý trước (không có ở quý 1) */ prev?: CycleNews }) {
  const mood = sentimentLabel(news.sentiment);
  const tone = phaseTone(news.phase);
  return (
    <article key={news.id} aria-labelledby="cycle-news-title" className="game-card flex animate-game-rise flex-col overflow-hidden rounded-xl">
      <div className={cx("h-0.5 w-full", tone.bar)} aria-hidden />
      <header className="flex items-center justify-between gap-2 border-b border-line bg-sunken/60 px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-widest text-muted uppercase">
          <Radio className={cx("size-3.5", tone.text)} aria-hidden />Bản tin vĩ mô · Q{news.quarter}
        </span>
        <span className={cx("rounded-full border px-2.5 py-0.5 text-xs font-bold", tone.chip)}>{news.phase_label}</span>
      </header>
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-2">
          <h2 id="cycle-news-title" className="m-0 text-lg leading-snug font-bold text-fg sm:text-xl">{news.title}</h2>
          <p className="m-0 text-sm leading-relaxed text-fg-2">{news.body}</p>
        </div>
        <dl className="m-0 grid grid-cols-3 gap-2">
          <Metric label="Lãi suất điều hành" value={news.policy_rate} prev={prev?.policy_rate} />
          <Metric label="Lạm phát (CPI)" value={news.cpi} prev={prev?.cpi} hotAbove={5} />
          <Metric label="Lãi tiết kiệm/năm" value={news.deposit_rate} prev={prev?.deposit_rate} />
        </dl>
        <Sentiment value={news.sentiment} label={mood.label} tone={mood.tone} />
        <Hint key={news.id} text={news.hint} />
      </div>
    </article>
  );
}

/** Mũi tên hướng đổi so với quý trước; chỉ là thông tin, không tô xanh đỏ theo "tốt xấu". */
function Metric({ label, value, prev, hotAbove }: { label: string; value: number; prev?: number; hotAbove?: number }) {
  const d = prev == null ? null : Math.round((value - prev) * 100) / 100;
  const Arrow = d == null || d === 0 ? Minus : d > 0 ? ArrowUp : ArrowDown;
  const hot = hotAbove != null && value >= hotAbove;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <dt className="text-xs leading-tight text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-lg leading-none font-bold tabular-nums", hot ? "text-neg" : "text-fg")}>{fmtRate(value)}</dd>
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted tabular-nums"
        aria-label={d == null ? "Quý đầu, chưa có quý trước để so" : d === 0 ? "Không đổi so với quý trước" : `${d > 0 ? "Tăng" : "Giảm"} ${fmtRate(Math.abs(d))} so với quý trước`}>
        <Arrow className="size-3" aria-hidden />
        {d == null ? "quý đầu" : d === 0 ? "không đổi" : `${d > 0 ? "▲" : "▼"} ${fmtRate(Math.abs(d))}`}
      </span>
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

/** Gợi ý chu kỳ ẩn sẵn để giữ thử thách; mở ra là xem được, đóng lại khi sang quý khác (key theo bản tin). */
function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-medal-gold/30 bg-medal-gold/10">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] font-semibold text-fg">
        <Lightbulb className={cx("size-4 shrink-0 text-medal-gold transition-transform", open && "rotate-12")} aria-hidden />
        <span className="flex-1">Gợi ý chiến lược</span>
        <span className="text-xs font-normal text-muted">{open ? "Ẩn" : "Xem gợi ý"}</span>
      </button>
      {open && <p className="m-0 animate-game-rise px-3 pb-3 text-[13px] leading-relaxed text-fg-2">{text}</p>}
    </div>
  );
}
