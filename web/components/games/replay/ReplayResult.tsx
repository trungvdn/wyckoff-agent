"use client";

// Thẻ kết quả một ván (#103): đúng, chưa đúng hoặc hết giờ; điểm theo đúng luật (+10 khi đúng, sai không trừ điểm
// nhưng chuỗi thắng về 0); diễn biến giá thật của 15 phiên; phân tích Wyckoff, tín hiệu then chốt, vì sao lựa chọn
// khác chưa phù hợp và bài học trong khóa Wyckoff. Kịch bản biểu đồ thật: lộ mã, phiên quyết định và mẫu hình thành
// công hay thất bại (đáp án theo giá thật 15 phiên sau, mẫu hình thất bại thì không dùng lời "vì sao" của mẫu hình).
import { ArrowRight, BookOpen, CircleCheck, CircleX, Lightbulb, TimerOff } from "lucide-react";
import { Fragment } from "react";
import { LessonHint } from "@/components/course/LessonLink";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct, fmtPrice } from "@/lib/format";
import { ACTION_LABEL, PATTERN_GUIDE, POINTS_PER_WIN, familyOf, type ReplayScenario, type RoundResult } from "@/lib/games/replay";
import { useCountUp } from "@/lib/games/useCountUp";

/** Thuật ngữ Wyckoff và cụm về khối lượng được tô sáng trong lời giải thích khi trả lời chưa đúng (LPSY đứng trước LPS). */
const KEY_TERMS = /(LPSY|LPS|Spring|UTAD|SOS|SOW|Upthrust|thanh khoản cạn kiệt|cạn cung|khối lượng (?:thấp|lớn|tăng|giảm|cạn)|vùng tích lũy|vùng phân phối)/gi;

/** Tách câu thành đoạn thường và thuật ngữ được đánh dấu bằng thẻ mark. */
function Highlight({ text, on }: { text: string; on: boolean }) {
  if (!on) return <>{text}</>;
  return (
    <>
      {text.split(KEY_TERMS).map((part, i) =>
        i % 2 === 1
          ? <mark key={i} className="rounded-[3px] bg-event-soft px-0.5 font-semibold text-event">{part}</mark>
          : <Fragment key={i}>{part}</Fragment>)}
    </>
  );
}

/** Nhãn kết quả của mẫu hình ở kịch bản thật; pha B "thành công" là giá vẫn đi ngang. */
function outcomeBadge(s: ReplayScenario): { text: string; tone: string } | null {
  if (!s.outcome) return null;
  const range = familyOf(s) === "phase-b";
  if (s.outcome === "success") return { text: range ? "Vẫn đi ngang" : "Mẫu hình thành công", tone: "border-pos-dim bg-pos-soft text-pos" };
  if (s.outcome === "failed") return { text: range ? "Giá rời vùng" : "Mẫu hình thất bại", tone: "border-neg-dim bg-neg-soft text-neg" };
  return { text: "Chưa đi tiếp", tone: "border-line-strong bg-raised text-ref" };
}

export function ReplayResult({ result, streak, lostStreak, isLast, onNext }: {
  result: RoundResult;
  /** Chuỗi thắng sau ván này */
  streak: number;
  lostStreak: boolean;
  isLast: boolean;
  onNext: () => void;
}) {
  const s = result.scenario;
  const guide = PATTERN_GUIDE[familyOf(s)];
  const timeout = result.choice === null;
  const start = s.initialCandles[s.initialCandles.length - 1].c;
  const end = s.futureCandles[s.futureCandles.length - 1].c;
  const tone = s.priceChangePct > 0 ? "text-pos" : s.priceChangePct < 0 ? "text-neg" : "text-ref";
  const Icon = result.correct ? CircleCheck : timeout ? TimerOff : CircleX;
  const title = result.correct ? "Chính xác!" : timeout ? "Hết giờ" : "Chưa chính xác";
  const pointsLine = result.correct
    ? `+${fmtInt(POINTS_PER_WIN)} Hạt Mầm · chuỗi thắng ${fmtInt(streak)}`
    : `+0 Hạt Mầm${lostStreak ? " · mất chuỗi thắng" : ""}`;
  // Lời "vì sao" viết cho trường hợp mẫu hình diễn ra đúng sách; mẫu hình thất bại thì lời giải thích đã nói rõ
  const why = result.choice && !result.correct && (!s.outcome || s.outcome === "success") ? guide.wrong[result.choice] : null;
  const badge = outcomeBadge(s);
  // Số % đếm từ 0 tới diễn biến thật, chạy sau khi thẻ hiện
  const pct = useCountUp(s.priceChangePct, 800, 150);

  return (
    <section
      aria-live="polite"
      aria-label={`Kết quả ván: ${title}`}
      className={cx(
        "relative overflow-hidden rounded-xl border bg-surface lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain",
        result.correct ? "animate-game-rise border-pos-dim" : "animate-game-nudge border-neg-dim",
      )}
    >
      <div aria-hidden className={cx("pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b to-transparent", result.correct ? "from-pos/12" : "from-neg/10")} />
      <div className="relative flex flex-wrap items-center justify-between gap-4 px-4 pt-4 sm:px-5">
        <div className="flex items-center gap-3">
          <span className={cx("grid size-11 animate-game-pop place-items-center rounded-full", result.correct ? "bg-pos text-on-pos" : "bg-neg-soft text-neg")}>
            <Icon className="size-6" aria-hidden />
          </span>
          <div>
            <p className={cx("m-0 text-lg font-bold", result.correct ? "text-pos" : "text-neg")}>{title}</p>
            <p className={cx("m-0 text-sm font-semibold", result.correct ? "text-medal-gold" : "text-muted")}>{pointsLine}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="m-0 text-xs tracking-wide text-muted uppercase">Diễn biến 15 phiên sau</p>
          <p className={cx("m-0 font-mono text-[28px] leading-tight font-bold tabular-nums", tone, result.correct && "drop-shadow-[0_0_12px_var(--color-pos)]")}>{fmtPct(pct)}</p>
          <p className="m-0 font-mono text-xs tabular-nums text-muted">{fmtPrice(start)} → {fmtPrice(end)}</p>
        </div>
      </div>

      <div className="relative grid gap-4 px-4 py-4 sm:px-5 md:grid-cols-[1.35fr_1fr] lg:grid-cols-1">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-event-dim bg-event-soft px-2 py-0.5 text-xs font-bold text-event">{s.patternName}</span>
            <span className="text-xs text-muted">{guide.side}</span>
            {badge && <span className={cx("rounded-md border px-2 py-0.5 text-xs font-semibold", badge.tone)}>{badge.text}</span>}
            {s.symbol && <span className="ml-auto font-mono text-xs text-muted" title="Mã và phiên quyết định thật">{s.symbol} · {s.decisionDate}</span>}
          </div>
          <p className="m-0 text-sm leading-relaxed text-fg-2"><Highlight text={s.explanation} on={!result.correct} /></p>
          <div className="rounded-lg border border-line bg-sunken p-3">
            <p className="m-0 mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-game-accent">
              <Lightbulb className="size-3.5" aria-hidden /> Tín hiệu then chốt của {guide.name}
            </p>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-fg-2">
              {guide.signals.map((t) => (
                <li key={t} className="flex gap-2"><span aria-hidden className="mt-[7px] size-1 shrink-0 rounded-full bg-game-accent" /><span><Highlight text={t} on={!result.correct} /></span></li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <dl className="m-0 grid grid-cols-2 gap-2">
            <Choice label="Bạn chọn" value={result.choice ? ACTION_LABEL[result.choice] : "Hết giờ"} tone={result.correct ? "text-pos" : "text-neg"} />
            <Choice label={s.outcome ? "Phù hợp với giá thật" : "Hành động phù hợp"} value={ACTION_LABEL[s.correctAction]} tone="text-fg" />
            <Choice label="Hỗ trợ" value={fmtPrice(s.support)} mono />
            <Choice label="Kháng cự" value={fmtPrice(s.resistance)} mono />
          </dl>
          {why && (
            <p className="m-0 rounded-lg border border-neg-dim/60 bg-neg-soft/60 p-3 text-[13px] leading-relaxed text-fg-2">
              <span className="font-semibold text-neg">Vì sao {ACTION_LABEL[result.choice!].toLowerCase()} chưa phù hợp: </span><Highlight text={why} on /> 
            </p>
          )}
          {timeout && (
            <p className="m-0 rounded-lg border border-line bg-sunken p-3 text-[13px] leading-relaxed text-fg-2">
              Hết 20 giây chưa chọn nên ván này tính là chưa chính xác. Mẹo: nhìn khối lượng ở phiên cuối trước, rồi so vị trí giá với hai biên.
            </p>
          )}
          <div className="flex items-center gap-2 text-muted">
            <BookOpen className="size-4 shrink-0" aria-hidden />
            <LessonHint group={guide.lesson.group} label={guide.lesson.label} />
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 sm:px-5 lg:sticky lg:bottom-0">
        <span className="hidden text-xs text-muted sm:block">Nhấn <kbd className="rounded border border-line-strong bg-raised px-1 font-mono text-[11px]">Enter</kbd> hoặc <kbd className="rounded border border-line-strong bg-raised px-1 font-mono text-[11px]">Space</kbd> để tiếp tục</span>
        <Button autoFocus onClick={onNext} className="ml-auto inline-flex items-center gap-2 px-5">
          {isLast ? "Xem tổng kết" : "Ván tiếp theo"} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Choice({ label, value, tone = "text-fg-2", mono }: { label: string; value: string; tone?: string; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-sunken px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 text-sm font-semibold", tone, mono && "font-mono tabular-nums")}>{value}</dd>
    </div>
  );
}
