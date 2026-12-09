"use client";

// Popup giải thích sau mỗi doanh nghiệp của Cân Định Giá (#103, khung `RoundResultModal`): đúng/sai, +10 Hạt Mầm, bạn chốt
// gì, đáp án, PEG tính từ số liệu của tình huống (`pegText`), lời của Cố vấn Paper2Pro và bài khóa Phân tích cơ bản để đọc
// lại; nút Câu tiếp theo. "Xem lại cân" thu popup để nhìn cân đã xoay về đáp án và thẻ doanh nghiệp.
import { BookOpen, Calculator, CheckCircle2, Clock3, XCircle } from "lucide-react";
import Link from "next/link";
import { MamMascot } from "@/components/common/MamMascot";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { VERDICTS, VERDICT_TONE, pegText, type CaseResult } from "@/lib/games/valuation";
import { CASE_SECONDS } from "@/lib/games/valuationCases";
import { lessonHref } from "@/lib/market";
import { RoundResultModal } from "../common/RoundResultModal";

export function VerdictPanel({ result, index, total, isLast, onNext }: { result: CaseResult; index: number; total: number; isLast: boolean; onNext: () => void }) {
  const c = result.c;
  const timeout = result.choice === null;
  const right = VERDICT_TONE[c.correctVerdict];
  const chosen = VERDICTS.find((v) => v.id === result.choice);

  return (
    <RoundResultModal
      tone={result.correct ? "pos" : timeout ? "warn" : "neg"}
      icon={result.correct ? <CheckCircle2 className="size-5" aria-hidden /> : timeout ? <Clock3 className="size-5" aria-hidden /> : <XCircle className="size-5" aria-hidden />}
      eyebrow={`Doanh nghiệp ${index + 1}/${total} · Kết quả định giá`}
      title={result.correct ? "Chính xác" : timeout ? "Hết giờ: chưa chốt định giá" : "Lệch cân rồi"}
      aside={<span className={cx("rounded-full bg-surface/80 px-3 py-1 font-mono text-sm font-bold tabular-nums", result.correct ? "text-medal-gold" : "text-muted")}>+{fmtInt(result.points)} Hạt Mầm</span>}
      ringClass="ring-game-valuation/40" width="md" peekLabel="Xem lại cân"
      nextLabel={isLast ? "Xem tổng kết" : "Câu tiếp theo"} onNext={onNext}>
      <div className="flex flex-col gap-3">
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
    </RoundResultModal>
  );
}
