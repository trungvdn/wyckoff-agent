"use client";

import { motion, MotionConfig } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, checkQuizAnswer, getChapterQuiz, getQuiz, submitChapterQuiz, submitQuiz } from "@/lib/api";
import { setQuizResult } from "@/lib/course";
import { fmtDateTime } from "@/lib/format";
import { chapterQuizKey, lessonHref } from "@/lib/market";
import type { QuizChecked, QuizGraded, QuizQuestion, QuizResultSummary } from "@/lib/types";
import { ghostBtn, primaryBtn } from "./parts";
import { QuizResultDialog, type Onward } from "./QuizResultDialog";

type QuizData = { questions: QuizQuestion[]; result: QuizResultSummary | null };

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function ResultLine({ r }: { r: QuizResultSummary }) {
  return (
    <p className="m-0 text-[13px] text-muted">
      Lần gần nhất: đúng {r.score}/{r.total} câu, cao nhất {r.best}/{r.total}, {r.count} lần nộp, {fmtDateTime(r.at)}
    </p>
  );
}

/** Thanh câu hỏi: mỗi câu một đoạn, tô theo đúng sai; bấm để quay lại câu đã làm. */
function Steps({ checks, step, reachable, onGo }: { checks: (QuizChecked | null)[]; step: number; reachable: number; onGo: (i: number) => void }) {
  return (
    <ol aria-label="Các câu hỏi" className="m-0 flex list-none gap-1.5 p-0">
      {checks.map((c, i) => (
        <li key={i} className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onGo(i)}
            disabled={i > reachable}
            aria-current={i === step ? "step" : undefined}
            aria-label={`Câu ${i + 1}${c ? (c.correct ? ", đúng" : ", chưa đúng") : ", chưa trả lời"}`}
            className="flex h-10 w-full cursor-pointer items-center disabled:cursor-default"
          >
            <span className={cx("h-2 w-full rounded-full transition-colors", c ? (c.correct ? "bg-pos" : "bg-neg") : i === step ? "bg-fg-2" : "bg-line", i === step && c && "ring-2 ring-fg-2 ring-offset-2 ring-offset-surface")} />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Đoạn trích làm căn cứ và giải thích, hiện ngay sau khi chọn đáp án. */
function Explanation({ courseId, result }: { courseId: string; result: QuizChecked }) {
  return (
    <div className={cx("flex flex-col gap-2 rounded-r-lg border-l-4 px-4 py-3", result.correct ? "border-pos bg-pos/7" : "border-neg bg-neg-soft/60")}>
      <p className={cx("m-0 flex items-center gap-2 font-semibold", result.correct ? "text-pos-hover" : "text-neg")}>
        {result.correct ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
        {result.correct ? "Chính xác" : `Chưa chính xác: đáp án là ${LETTERS[result.answer]}`}
      </p>
      <p className="m-0 text-sm font-semibold text-fg">Giải thích chi tiết</p>
      <p className="m-0 text-sm leading-relaxed text-fg-2">{result.explain}</p>
      <p className="m-0 text-sm leading-relaxed text-muted">
        {result.lesson ? (
          <>
            Trích từ{" "}
            <Link href={lessonHref(courseId, result.lesson.id)} className="text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg">
              bài {result.lesson.number} {result.lesson.title}
            </Link>
            :{" "}
          </>
        ) : "Trích từ bài: "}
        <mark className="rounded bg-event/20 box-decoration-clone px-1 text-fg">{result.evidence}</mark>
      </p>
    </div>
  );
}

type Props = { courseId: string; initial?: QuizData; onward: Onward } & ({ lessonId: string; chapter?: never } | { chapter: number; lessonId?: never });

/** Tab Quiz của một bài (#45), hoặc bài kiểm tra cuối chương khi có `chapter`: từng câu một, chọn là thấy ngay đúng sai,
 * giải thích và đoạn trích (server chấm từng câu, không lưu); xong câu cuối thì nộp cả đề để ghi điểm. */
export function QuizView({ courseId, lessonId, chapter, initial, onward }: Props) {
  const [quiz, setQuiz] = useState<QuizData | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState(0);
  const [checks, setChecks] = useState<(QuizChecked | null)[]>(() => initial?.questions.map(() => null) ?? []);
  const [picking, setPicking] = useState<number | null>(null);
  const [graded, setGraded] = useState<QuizGraded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const actions = useRef<HTMLDivElement>(null);
  const answeredHere = useRef(false);

  const key = chapter !== undefined ? chapterQuizKey(chapter) : lessonId;
  const hasInitial = initial !== undefined;

  useEffect(() => {
    if (hasInitial) return;
    const ctrl = new AbortController();
    (chapter !== undefined ? getChapterQuiz(courseId, chapter, ctrl.signal) : getQuiz(courseId, lessonId, ctrl.signal))
      .then((q) => {
        setQuiz(q);
        setChecks(q.questions.map(() => null));
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setLoadError(e instanceof ApiError ? e.message : "Không tải được quiz.");
      });
    return () => ctrl.abort();
  }, [courseId, lessonId, chapter, hasInitial, attempt]);

  // Đổi câu bằng nút thì đưa focus về đề bài của câu mới
  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [step]);

  // Vừa trả lời: cuộn vừa đủ để thấy nút đi tiếp, không bị thanh chuyển bài dính đáy che
  useEffect(() => {
    if (!answeredHere.current) return;
    answeredHere.current = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    actions.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [checks]);

  const go = useCallback((i: number) => {
    moved.current = true;
    setError(null);
    setStep(i);
  }, []);

  if (loadError) {
    return (
      <Card className="items-start" aria-live="polite">
        <p className="m-0 text-neg">{loadError}</p>
        <button type="button" className={ghostBtn} onClick={() => { setLoadError(null); setAttempt((n) => n + 1); }}>Thử lại</button>
      </Card>
    );
  }
  if (!quiz) {
    return (
      <Card aria-busy="true" aria-label="Đang tải quiz" className="gap-3">
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-6 w-3/4" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[52px] w-full rounded-xl" />)}
      </Card>
    );
  }

  const total = quiz.questions.length;
  const results = graded ? graded.results : checks;
  const q = quiz.questions[step];
  const res = results[step];
  const answered = checks.filter(Boolean).length;
  // Được nhảy tới câu đã trả lời và câu chưa trả lời đầu tiên
  const firstOpen = checks.findIndex((c) => !c);
  const reachable = graded || firstOpen < 0 ? total - 1 : firstOpen;
  const summary = graded?.result ?? quiz.result;

  async function pick(choice: number) {
    if (res || picking !== null) return;
    setPicking(choice);
    setError(null);
    try {
      const r = await checkQuizAnswer(courseId, chapter ?? lessonId!, step, choice);
      answeredHere.current = true;
      setChecks((c) => c.map((x, i) => (i === step ? r : x)));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không chấm được câu này, chọn lại để thử.");
    } finally {
      setPicking(null);
    }
  }

  async function submit() {
    if (answered < total || busy) return;
    setBusy(true);
    setError(null);
    try {
      const answers = checks.map((c) => c!.chosen);
      const r = chapter !== undefined ? await submitChapterQuiz(courseId, chapter, answers) : await submitQuiz(courseId, lessonId, answers);
      setGraded(r);
      // "Làm lại" xóa graded: giữ lượt vừa nộp ở dòng "Lần gần nhất"
      setQuiz((old) => old && { ...old, result: r.result });
      setCelebrate(true);
      setQuizResult(courseId, key, r.result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không nộp được, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setGraded(null);
    setChecks(quiz!.questions.map(() => null));
    go(0);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-w-0 flex-col gap-3 tabular-nums">
        {celebrate && graded && (
          <QuizResultDialog score={graded.score} total={graded.total} onward={onward} onReview={() => { setCelebrate(false); go(0); }} />
        )}
        <Card className="gap-4 sm:p-7">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="m-0 text-sm font-semibold text-pos">
                {chapter !== undefined ? "Kiểm tra cuối chương" : "Quiz"}
                {graded && <span className="ml-2 text-fg">Đúng {graded.score}/{graded.total} câu</span>}
              </p>
              <p className="m-0 font-mono text-sm text-muted">Câu {step + 1}/{total}</p>
            </div>
            <Steps checks={results} step={step} reachable={reachable} onGo={go} />
            {summary && <ResultLine r={summary} />}
          </div>

          <div role="group" aria-labelledby="quiz-question" className="flex flex-col gap-3">
            <h2 id="quiz-question" ref={heading} tabIndex={-1} className="m-0 text-lg leading-snug font-semibold text-fg outline-none sm:text-xl">
              {q.question}
            </h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {q.options.map((opt, oi) => {
                const chosen = res ? res.chosen === oi : picking === oi;
                const isAnswer = res?.answer === oi;
                const wrongPick = Boolean(res && chosen && !res.correct);
                return (
                  <li key={`${step}-${oi}`}>
                    <motion.button
                      type="button"
                      onClick={() => pick(oi)}
                      aria-pressed={chosen}
                      aria-disabled={Boolean(res) || picking !== null}
                      whileTap={res ? undefined : { scale: 0.98 }}
                      animate={chosen && res ? { scale: [1, 1.018, 1] } : { scale: 1 }}
                      transition={{ duration: 0.28 }}
                      className={cx(
                        "flex min-h-[52px] w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-[15px] leading-snug text-fg transition-colors",
                        res ? "cursor-default" : "cursor-pointer hover:border-pos/60 hover:bg-raised/50",
                        isAnswer ? "border-pos bg-pos-soft" : wrongPick ? "border-neg bg-neg-soft" : chosen ? "border-fg-2" : "border-line",
                      )}
                    >
                      <span aria-hidden="true" className={cx("grid size-8 flex-none place-items-center rounded-lg border font-mono text-sm font-semibold", isAnswer ? "border-pos bg-pos text-on-pos" : wrongPick ? "border-neg bg-neg text-on-neg" : "border-line-strong text-muted")}>
                        {LETTERS[oi]}
                      </span>
                      <span className="min-w-0 flex-1">{opt}</span>
                      {isAnswer && <span className="flex-none text-[13px] font-semibold text-pos-hover">Đáp án</span>}
                      {wrongPick && <span className="flex-none text-[13px] font-semibold text-neg">Bạn chọn</span>}
                    </motion.button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div aria-live="polite">{res && <Explanation courseId={courseId} result={res} />}</div>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}

          <div ref={actions} className="flex scroll-mb-24 flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={cx(ghostBtn, "disabled:invisible")}>
              <ArrowLeft size={16} aria-hidden="true" />
              Câu trước
            </button>
            {step < total - 1 ? (
              <button type="button" onClick={() => go(step + 1)} disabled={!res} className={primaryBtn}>
                Câu tiếp theo
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : graded ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={restart} className={ghostBtn}>Làm lại</button>
                <Link href={onward.href} className={primaryBtn}>
                  {onward.label}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <button type="button" onClick={submit} disabled={answered < total || busy} className={primaryBtn}>
                {busy ? "Đang chấm…" : "Xem kết quả"}
              </button>
            )}
          </div>
        </Card>
      </div>
    </MotionConfig>
  );
}
