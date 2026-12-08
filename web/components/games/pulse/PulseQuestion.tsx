"use client";

// Cột phải của bàn dự đoán (#103), cùng kiểu bảng nghi vấn của Thám Tử Báo Cáo Tài Chính: một câu mỗi bước, lựa chọn lớn có
// phím A–D (hoặc 1–4), chọn xong thì hiện thanh tâm lý đám đông (xanh ngọc: tỷ lệ chọn giống bạn, đỏ: chọn khác) trong
// vùng cao cố định. Tỷ lệ do server tính từ phiếu thật, dưới ngưỡng thì không hiện; số liệu mẫu chỉ ở máy phát triển.
// Bước cuối là phiếu xem lại với nút Gieo Hạt Dự Đoán.
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Pencil, Sprout, Users } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtWeekdayDate } from "@/lib/format";
import { MAX_SEEDS, optionLabel, QUESTION_IDS, TONE, type PulseCrowd, type PulsePicks, type PulseQuestion as Question } from "@/lib/games/pulse";

export const OPTION_KEYS = ["A", "B", "C", "D"] as const;

export function PulseQuestion({ n, question, pick, crowd, onPick, onBack, onNext }: {
  n: number;
  question: Question;
  pick: string | undefined;
  crowd: PulseCrowd;
  onPick: (id: string) => void;
  onBack: (() => void) | null;
  onNext: () => void;
}) {
  const pct = crowd.pct?.[question.id] ?? null;
  const sector = question.id === "sector";
  const title = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section aria-labelledby="pulse-q-title" className="flex animate-game-rise flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
      <div>
        <p className="m-0 text-xs font-bold tracking-wide text-pos uppercase">Câu {n}/3</p>
        <h2 id="pulse-q-title" ref={title} tabIndex={-1} className="m-0 outline-none text-base leading-snug font-black text-fg">{question.title}</h2>
        <p className="m-0 mt-0.5 text-xs text-muted">Chọn một đáp án (phím {OPTION_KEYS.slice(0, question.options.length).join("–")}). Đổi được tới giờ chốt sổ.</p>
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0" role="radiogroup" aria-labelledby="pulse-q-title">
        {question.options.map((o, i) => {
          const on = pick === o.id;
          const tone = TONE[sector ? "pos" : o.tone];
          return (
            <li key={o.id}>
              <button type="button" role="radio" aria-checked={on} onClick={() => onPick(o.id)}
                aria-label={`${OPTION_KEYS[i]}. ${o.label}, ${o.hint}`}
                className={cx(
                  "group relative flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-raised py-2.5 pr-3 pl-2.5 text-left transition-[border-color,background-color,transform] duration-150",
                  "before:absolute before:-top-[5px] before:left-3 before:h-[6px] before:w-14 before:rounded-t-md before:border before:border-b-0 before:bg-raised before:content-['']",
                  "hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-pos",
                  on ? cx(tone.ring, tone.soft, tone.tab)
                    : "border-line before:border-line hover:border-pos/60 hover:bg-pos/5",
                )}>
                <span className={cx("grid size-7 shrink-0 place-items-center rounded-md font-mono text-sm font-bold",
                  on ? cx(tone.bar, "text-on-pos") : "bg-sunken text-pos")}>
                  {on ? <Check className="size-4" aria-hidden /> : OPTION_KEYS[i]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block text-[14px] leading-snug font-semibold", on ? tone.text : "text-fg")}>{o.label}</span>
                  <span className="block text-xs text-muted">{o.hint}</span>
                </span>
                {pick && pct && (
                  <span className="shrink-0 text-right">
                    <span className="block font-mono text-sm font-bold text-fg-2 tabular-nums">{fmtInt(pct[o.id] ?? 0)}%</span>
                    <span className="block h-1 w-12 overflow-hidden rounded-full bg-sunken">
                      <span className={cx("block h-full", on ? "bg-pos" : "bg-muted/60")} style={{ width: `${pct[o.id] ?? 0}%` }} />
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Vùng cao cố định: chọn đáp án không đẩy nút điều hướng */}
      <div className="min-h-[74px] border-t border-line pt-3" aria-live="polite">
        {pick
          ? <Sentiment pick={pick} pct={pct} crowd={crowd} label={question.options.find((o) => o.id === pick)?.label ?? ""} />
          : <p className="m-0 flex items-center gap-1.5 text-xs text-muted"><Users aria-hidden className="size-3.5" />Chọn đáp án để xem cộng đồng Paper2Pro đang nghĩ gì.</p>}
      </div>

      <div className="flex items-center justify-between gap-3">
        {onBack
          ? <Button variant="ghost" onClick={onBack} className="inline-flex items-center gap-2"><ArrowLeft className="size-4" aria-hidden />Câu trước</Button>
          : <span className="hidden text-xs text-muted sm:block">Nhấn Enter để tiếp tục</span>}
        <Button onClick={onNext} disabled={!pick} className="ml-auto inline-flex items-center gap-2 px-5 disabled:cursor-not-allowed">
          {n < 3 ? "Câu tiếp theo" : "Xem lại phiếu"} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Sentiment({ pick, pct, crowd, label }: { pick: string; pct: Record<string, number> | null; crowd: PulseCrowd; label: string }) {
  if (!pct) {
    return (
      <p className="m-0 flex items-start gap-1.5 text-xs text-muted">
        <Users aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        Chưa đủ phiếu để hiện tỷ lệ cộng đồng ({fmtInt(crowd.total)} phiếu cho phiên này). Bạn đang là người mở đường.
      </p>
    );
  }
  const mine = pct[pick] ?? 0;
  const withCrowd = mine > 0 && mine === Math.max(...Object.values(pct));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <span className={cx("font-bold", withCrowd ? "text-pos" : "text-neg")}>{withCrowd ? "Bạn đang đi cùng số đông" : "Bạn đang đi ngược đám đông"}</span>
        <span className="text-muted">{crowd.sample ? "Số liệu mẫu (máy phát triển)" : `${fmtInt(crowd.total)} phiếu`}</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-raised" role="img" aria-label={`${fmtInt(mine)}% chọn ${label}, ${fmtInt(100 - mine)}% chọn khác`}>
        <span className="h-full bg-pos transition-[width] duration-500" style={{ width: `${mine}%` }} />
        <span className="h-full bg-neg/80 transition-[width] duration-500" style={{ width: `${100 - mine}%` }} />
      </div>
      <div className="flex justify-between font-mono text-[11px] tabular-nums">
        <span className="text-pos">Cùng bạn {fmtInt(mine)}%</span>
        <span className="text-neg">Khác bạn {fmtInt(100 - mine)}%</span>
      </div>
    </div>
  );
}

/** Bước cuối: xem lại 3 lựa chọn, bấm từng dòng để sửa, nút Gieo Hạt Dự Đoán sáng khi đủ 3 câu. */
export function PulseReview({ picks, questions, day, saving, error, voted, changed, onEdit, onSubmit, onCancel }: {
  picks: Partial<PulsePicks>;
  questions: Question[];
  day: string;
  saving: boolean;
  error: string | null;
  /** Đang sửa phiếu đã gieo */
  voted: boolean;
  changed: boolean;
  onEdit: (i: number) => void;
  onSubmit: () => void;
  onCancel: (() => void) | null;
}) {
  const complete = QUESTION_IDS.every((q) => picks[q]);
  const ready = complete && !saving && (!voted || changed);
  const reviewTitle = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section aria-labelledby="pulse-review-title" className="flex animate-game-rise flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
      <div>
        <p className="m-0 text-xs font-bold tracking-wide text-pos uppercase">Phiếu dự đoán</p>
        <h2 id="pulse-review-title" ref={reviewTitle} tabIndex={-1} className="m-0 outline-none text-base leading-snug font-black text-fg">Phiên {fmtWeekdayDate(day)}</h2>
      </div>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {QUESTION_IDS.map((q, i) => (
          <li key={q}>
            <button type="button" onClick={() => onEdit(i)}
              aria-label={`Sửa câu ${i + 1}: ${picks[q] ? optionLabel(questions, q, picks[q]) : "chưa chọn"}`} className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 text-left hover:border-pos/60">
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sunken font-mono text-sm font-bold text-pos">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs leading-snug text-muted">{questions.find((x) => x.id === q)?.title}</span>
                <span className={cx("block text-[14px] font-semibold", picks[q] ? "text-fg" : "text-neg")}>{picks[q] ? optionLabel(questions, q, picks[q]) : "Chưa chọn"}</span>
              </span>
              <Pencil className="size-4 shrink-0 text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <p className={cx("m-0 min-h-5 text-xs text-neg", !error && "invisible")} role="alert">{error ?? "—"}</p>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        {onCancel ? <Button variant="ghost" onClick={onCancel}>{voted ? "Hủy thay đổi" : "Về sảnh"}</Button> : <span className="hidden text-xs text-muted sm:block">Thưởng tới +{MAX_SEEDS} Hạt Mầm</span>}
        <Button onClick={onSubmit} disabled={!ready}
          className={cx("ml-auto inline-flex h-12 items-center gap-2 px-6 text-[15px] disabled:cursor-not-allowed", ready && "shadow-[0_0_24px_-4px_var(--color-pos)]")}>
          {saving ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <Sprout aria-hidden className="size-4" />}
          {voted ? "Lưu lựa chọn mới" : "Gieo Hạt Dự Đoán"}
        </Button>
      </div>
    </section>
  );
}

/** Đưa focus vào tiêu đề khi câu hoặc bước xem lại vừa mở: nút vừa bấm bị gỡ khỏi DOM, không để focus rơi về body. */
function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}
