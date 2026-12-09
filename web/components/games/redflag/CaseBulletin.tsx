"use client";

// Popup Bản tin Kiểm toán sau mỗi vụ (#103, khung `RoundResultModal`): kết quả, thẻ chọn sai (rung nhẹ) và đáp án, khung
// Thanh tra Paper2Pro nhận xét gồm bằng chứng số liệu tính từ bảng hồ sơ (`evidenceOf`) và lời bình, link bài khóa Phân
// tích cơ bản để đọc lại. "Xem hồ sơ" thu popup để đối chiếu dòng bằng chứng đã tô trên bảng số liệu.
import { BookOpen, Check, Clock3, ScrollText, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { KIND_LESSON, KIND_NAME, MAGNIFIER_COST, OPTION_KEYS, evidenceOf, type CaseResult } from "@/lib/games/redflag";
import { OPTION_TEXT, type OptionId } from "@/lib/games/redflagCases";
import { lessonHref } from "@/lib/market";
import { RoundResultModal } from "../common/RoundResultModal";

export function CaseBulletin({ result, index, total, isLast, onNext }: {
  result: CaseResult;
  index: number;
  total: number;
  isLast: boolean;
  onNext: () => void;
}) {
  const c = result.round.c;
  const evidence = evidenceOf(c);
  const lesson = KIND_LESSON[c.kind];
  const timeout = result.choice === null;
  const keyOf = (id: OptionId) => OPTION_KEYS[result.round.options.findIndex((o) => o.id === id)];
  return (
    <RoundResultModal
      tone={result.correct ? "pos" : timeout ? "warn" : "neg"}
      icon={result.correct ? <ShieldCheck className="size-5" aria-hidden /> : timeout ? <Clock3 className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
      eyebrow={`Vụ án ${index + 1}/${total} · Bản tin Kiểm toán Paper2Pro`}
      title={result.correct ? "Phá án thành công" : timeout ? "Hết giờ: bỏ lọt rủi ro" : "Bỏ lọt rủi ro"}
      aside={<span className={cx("rounded-full bg-surface/80 px-3 py-1 font-mono text-sm font-bold tabular-nums", result.correct ? "text-medal-gold" : "text-muted")}>+{fmtInt(result.points)} Hạt Mầm</span>}
      ringClass="ring-game-redflag/40" width="md" peekLabel="Xem hồ sơ"
      nextLabel={isLast ? "Xem tổng kết" : "Vụ án tiếp theo"} onNext={onNext}>
      <div className="flex flex-col gap-3">
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
          {!result.correct && (
            <li className={cx("flex items-start gap-2.5 rounded-lg border px-2.5 py-2", timeout ? "border-line bg-sunken" : "animate-game-shake border-game-missed bg-game-missed/10")}>
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-sunken text-game-missed"><X className="size-4" /></span>
              <span className="min-w-0">
                <span className="block text-xs text-muted">{timeout ? "Bạn kết luận" : `Bạn chọn ${keyOf(result.choice!)}`}</span>
                <span className="text-fg-2">{timeout ? "Chưa chọn trước khi hết giờ" : OPTION_TEXT[result.choice!]}</span>
              </span>
            </li>
          )}
          <li className="flex items-start gap-2.5 rounded-lg border border-game-solved bg-game-solved/10 px-2.5 py-2">
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-sunken text-game-solved"><Check className="size-4" /></span>
            <span className="min-w-0">
              <span className="block text-xs text-muted">Đáp án {keyOf(c.kind)} · {KIND_NAME[c.kind]}</span>
              <span className="font-semibold text-fg">{OPTION_TEXT[c.kind]}</span>
            </span>
          </li>
        </ul>
        {result.correct && result.usedMagnifier && (
          <p className="m-0 text-xs text-muted">{result.freeLens ? "Dùng kính lúp trong kho: không trừ điểm." : `Đã trừ ${MAGNIFIER_COST} Hạt Mầm vì dùng kính lúp.`}</p>
        )}

        <div className="rounded-lg border border-medal-gold/30 bg-medal-gold/5 px-3 py-2.5">
          <p className="m-0 mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-medal-gold uppercase">
            <ScrollText className="size-3.5" aria-hidden /> Thanh tra Paper2Pro nhận xét
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] leading-relaxed text-fg tabular-nums">
            {evidence.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className={cx("mt-[7px] size-1.5 shrink-0 rounded-full", i === 0 ? "bg-medal-gold" : "bg-faint")} />
                <span className={i === 0 ? "font-semibold" : undefined}>{e}</span>
              </li>
            ))}
          </ul>
          <p className="m-0 mt-2 border-t border-line pt-2 text-[13px] leading-relaxed text-fg-2">{c.investigationNote}</p>
        </div>

        <Link href={lessonHref("co-ban", lesson.id)} className="inline-flex w-fit items-center gap-1.5 py-1.5 text-[13px] text-fg-2 underline decoration-dotted underline-offset-[3px] hover:text-fg hover:decoration-solid">
          <BookOpen className="size-3.5 text-game-accent" aria-hidden /> Đọc lại: {lesson.title}
        </Link>
      </div>

    </RoundResultModal>
  );
}
