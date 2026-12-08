"use client";

// Bản tin Kiểm toán sau mỗi vụ (#103): kết quả, thẻ chọn sai (rung nhẹ) và đáp án, khung Thanh tra Paper2Pro nhận xét gồm
// bằng chứng số liệu tính từ bảng hồ sơ (`evidenceOf`) và lời bình, link bài khóa Phân tích cơ bản để đọc lại.
import { ArrowRight, BookOpen, Check, ScrollText, Table2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { KIND_LESSON, KIND_NAME, MAGNIFIER_COST, OPTION_KEYS, evidenceOf, type CaseResult } from "@/lib/games/redflag";
import { OPTION_TEXT, type OptionId } from "@/lib/games/redflagCases";
import { lessonHref } from "@/lib/market";

export function CaseBulletin({ result, isLast, onNext, onShowLedger }: {
  result: CaseResult;
  isLast: boolean;
  onNext: () => void;
  /** Màn hẹp: cuộn lên bảng số liệu để xem dòng bằng chứng */
  onShowLedger: () => void;
}) {
  const c = result.round.c;
  const evidence = evidenceOf(c);
  const lesson = KIND_LESSON[c.kind];
  const timeout = result.choice === null;
  const keyOf = (id: OptionId) => OPTION_KEYS[result.round.options.findIndex((o) => o.id === id)];
  const boxRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // Focus nút Vụ án tiếp theo (Enter) nhưng không để trình duyệt cuộn xuống cuối bản tin: đưa đầu bản tin vào tầm nhìn
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
    const top = boxRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      boxRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }
  }, []);
  return (
    <section ref={boxRef} aria-label="Bản tin Kiểm toán Paper2Pro"
      className={cx("game-card flex scroll-mt-24 flex-col overflow-hidden rounded-xl", result.correct ? "animate-game-flash-pos" : "animate-game-flash-neg")}>
      <div className={cx("flex items-center justify-between gap-3 border-b px-3 py-2.5 sm:px-4", result.correct ? "border-game-solved/40 bg-game-solved/12" : "border-game-missed/40 bg-game-missed/12")} role="status">
        <p className={cx("m-0 text-[15px] font-bold", result.correct ? "text-game-solved" : "text-game-missed")}>
          {result.correct ? "Phá án thành công" : timeout ? "Hết giờ: bỏ lọt rủi ro" : "Bỏ lọt rủi ro"}
        </p>
        <span className={cx("font-mono text-sm font-bold tabular-nums", result.correct ? "text-medal-gold" : "text-muted")}>+{fmtInt(result.points)} Hạt Mầm</span>
      </div>

      <div className="flex flex-col gap-3 px-3 py-3 sm:px-4">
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
          <button type="button" onClick={onShowLedger} className="mt-1 inline-flex cursor-pointer items-center gap-1.5 py-1.5 text-[13px] font-semibold text-medal-gold @4xl:hidden">
            <Table2 className="size-3.5" aria-hidden /> Xem dòng bằng chứng trên bảng
          </button>
        </div>

        <Link href={lessonHref("co-ban", lesson.id)} className="inline-flex w-fit items-center gap-1.5 py-1.5 text-[13px] text-fg-2 underline decoration-dotted underline-offset-[3px] hover:text-fg hover:decoration-solid">
          <BookOpen className="size-3.5 text-game-accent" aria-hidden /> Đọc lại: {lesson.title}
        </Link>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 sm:px-4">
        <span className="hidden text-xs text-muted sm:block">Nhấn Enter để tiếp tục</span>
        <Button ref={nextRef} onClick={onNext} className="ml-auto inline-flex items-center gap-2 px-5">
          {isLast ? "Xem tổng kết" : "Vụ án tiếp theo"} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}
