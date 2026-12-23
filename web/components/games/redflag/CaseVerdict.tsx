"use client";

// Lời giải sau khi kết luận một vụ (#103), hiện ngay cạnh hồ sơ: kết luận đúng, vì sao, cặp nên ghim, chỗ dễ nhầm.
import { BookOpen } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { ROWS, VERDICT, explain, proofNote, type CaseResult } from "@/lib/games/redflag";
import { lessonHref } from "@/lib/market";
import { GHOST, PRIMARY } from "./styles";

export function CaseVerdict({ result, pairShown, isLast, onShowPair, onNext }: {
  result: CaseResult;
  /** Biểu đồ đang hiện đúng cặp nên ghim */
  pairShown: boolean;
  isLast: boolean;
  onShowPair: () => void;
  onNext: () => void;
}) {
  const boxRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
    // Khung một cột: lời giải nằm dưới bảng, kéo vào tầm mắt
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    boxRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, []);

  const { c, correct } = result;
  const { label, lesson } = VERDICT[c.kind];
  const note = proofNote(result);
  const formal = c.proofs[0].filter((k) => ROWS[k].formal !== ROWS[k].label);
  return (
    <section ref={boxRef} role="status" className={cx("game-card flex min-w-0 scroll-mb-4 animate-game-rise flex-col gap-2.5 rounded-xl p-4 text-base text-fg ring-1", correct ? "ring-game-solved" : "ring-game-missed")}>
      <h2 className={cx("m-0 text-[21px] leading-tight font-bold", correct ? "text-game-solved" : "text-game-missed")}>
        {!correct && <span className="block text-sm font-semibold text-muted">Kết luận đúng</span>}{label}
      </h2>
      <p className="m-0 tabular-nums">{explain(c)}</p>
      {note && <p className="m-0">{note.text}</p>}
      {note?.showPair && !pairShown && <button type="button" onClick={onShowPair} className={cx(GHOST, "self-start")}>Xem cặp này</button>}
      <p className="m-0 border-t border-line pt-2.5 text-fg-2 tabular-nums"><b className="text-fg">Chỗ dễ nhầm.</b> {c.trap}</p>
      {formal.length > 0 && (
        <p className="m-0 text-sm text-muted">{formal.map((k) => `${ROWS[k].label} trên báo cáo ghi là “${ROWS[k].formal}”.`).join(" ")}</p>
      )}
      {/* Nút bên trái: góc phải dưới là linh vật hỗ trợ (SupportWidget) */}
      <div className="mt-0.5 flex flex-wrap items-center gap-x-5 gap-y-1">
        <button ref={nextRef} type="button" onClick={onNext} className={PRIMARY}>{isLast ? "Xem tổng kết" : "Vụ tiếp theo"}</button>
        <Link href={lessonHref("co-ban", lesson.id)} target="_blank" className="flex min-h-11 items-center gap-1.5 text-sm text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">
          <BookOpen className="size-4 shrink-0" aria-hidden />{lesson.title}
        </Link>
      </div>
    </section>
  );
}
