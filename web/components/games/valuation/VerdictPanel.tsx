"use client";

// Bảng giải thích sau mỗi doanh nghiệp của Cân Định Giá (#103): đúng/sai, +10 Hạt Mầm, bạn chốt gì, đáp án, PEG tính từ
// số liệu của tình huống (`pegText`), lời của Cố vấn Paper2Pro và bài khóa Phân tích cơ bản để đọc lại; nút Câu tiếp theo.
import { ArrowRight, BookOpen, Calculator, CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { VERDICTS, VERDICT_TONE, pegText, type CaseResult } from "@/lib/games/valuation";
import { CASE_SECONDS } from "@/lib/games/valuationCases";
import { lessonHref } from "@/lib/market";

export function VerdictPanel({ result, isLast, onNext }: { result: CaseResult; isLast: boolean; onNext: () => void }) {
  const c = result.c;
  const timeout = result.choice === null;
  const right = VERDICT_TONE[c.correctVerdict];
  const boxRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // Focus nút Câu tiếp theo (Enter) nhưng không để trình duyệt cuộn tới cuối bảng: đưa đầu bảng vào tầm nhìn
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
    const top = boxRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      boxRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }
  }, []);
  const chosen = VERDICTS.find((v) => v.id === result.choice);

  return (
    <section ref={boxRef} aria-label="Kết quả định giá" className="game-card flex scroll-mt-24 animate-game-rise flex-col overflow-hidden rounded-xl">
      <div className={cx("flex items-center justify-between gap-3 border-b px-3 py-2.5 sm:px-4", result.correct ? "border-pos-dim bg-pos-soft" : "border-neg-dim bg-neg-soft")} role="status">
        <p className={cx("m-0 flex items-center gap-2 text-[15px] font-bold", result.correct ? "text-pos" : "text-neg")}>
          {result.correct ? <CheckCircle2 className="size-5" aria-hidden /> : <XCircle className="size-5" aria-hidden />}
          {result.correct ? "Chính xác" : timeout ? "Hết giờ: chưa chốt định giá" : "Lệch cân rồi"}
        </p>
        <span className={cx("font-mono text-sm font-bold tabular-nums", result.correct ? "text-medal-gold" : "text-muted")}>+{fmtInt(result.points)} Hạt Mầm</span>
      </div>

      <div className="flex flex-col gap-3 px-3 py-3 sm:px-4">
        <dl className="m-0 grid gap-1.5 text-[13px]">
          {!result.correct && (
            <div className="rounded-lg bg-sunken px-3 py-2">
              <dt className="text-xs text-muted">Bạn chốt</dt>
              <dd className="m-0 text-fg-2">{timeout ? `Chưa chọn trước khi hết ${CASE_SECONDS} giây` : chosen?.label}</dd>
            </div>
          )}
          <div className={cx("rounded-lg border bg-sunken px-3 py-2", right.border)}>
            <dt className="text-xs text-muted">Đáp án</dt>
            <dd className={cx("m-0 font-bold", right.text)}>{c.verdictLabel}</dd>
          </div>
        </dl>

        <div className="rounded-xl border border-medal-gold/40 bg-medal-gold/8 px-3 py-2.5">
          <p className="m-0 mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wide text-medal-gold uppercase">
            <Calculator className="size-3.5" aria-hidden /> Công thức PEG
          </p>
          <p className="m-0 font-mono text-[13px] leading-relaxed text-fg tabular-nums">{pegText(c)}</p>
        </div>

        <div className="flex items-start gap-2.5">
          <MamMascot size="xs" className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="m-0 mb-1 text-xs font-semibold text-fg-2">Góc nhìn nhà phân tích</p>
            <p className="m-0 text-[13px] leading-relaxed text-fg-2">{c.mentorExplanation}</p>
          </div>
        </div>

        <Link href={lessonHref("co-ban", c.lesson.id)} className="inline-flex min-h-9 w-fit items-center gap-1.5 rounded-lg border border-game-accent/40 bg-game-accent/8 px-3 py-1.5 text-[13px] font-semibold text-fg hover:border-game-accent">
          <BookOpen className="size-3.5 text-game-accent" aria-hidden /> Đọc lại: {c.lesson.title}
        </Link>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
        <span className="hidden text-xs text-muted sm:block">Nhấn Enter để tiếp tục</span>
        <Button ref={nextRef} onClick={onNext} className="ml-auto inline-flex items-center gap-2 px-5">
          {isLast ? "Xem tổng kết" : "Câu tiếp theo"} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}
