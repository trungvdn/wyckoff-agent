"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, getQuiz, submitQuiz } from "@/lib/api";
import { setQuizResult } from "@/lib/course";
import { fmtDateTime } from "@/lib/format";
import type { Quiz, QuizGraded, QuizResultSummary } from "@/lib/types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function ResultLine({ r }: { r: QuizResultSummary }) {
  return (
    <p className="m-0 text-[13px] text-muted">
      Lần gần nhất: đúng {r.score}/{r.total} câu · cao nhất {r.best}/{r.total} · {r.count} lần nộp · {fmtDateTime(r.at)}
    </p>
  );
}

/** Tab Quiz của một bài (#45): chọn một đáp án mỗi câu, nộp để xem đáp án, giải thích và đoạn trích từ bài. */
export function QuizView({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choices, setChoices] = useState<(number | null)[]>([]);
  const [graded, setGraded] = useState<QuizGraded | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getQuiz(courseId, lessonId, ctrl.signal)
      .then((q) => {
        setQuiz(q);
        setChoices(q.questions.map(() => null));
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setLoadError(e instanceof ApiError ? e.message : "Không tải được quiz.");
      });
    return () => ctrl.abort();
  }, [courseId, lessonId]);

  useEffect(() => {
    if (graded) resultRef.current?.focus();
  }, [graded]);

  if (loadError) return <Card><p className="m-0 text-neg">{loadError}</p></Card>;
  if (!quiz) return <Card aria-busy="true"><p className="m-0 text-muted">Đang tải quiz…</p></Card>;

  const answered = choices.filter((c) => c !== null).length;
  const total = quiz.questions.length;
  const summary = graded?.result ?? quiz.result;

  async function submit() {
    if (answered < total || busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const r = await submitQuiz(courseId, lessonId, choices as number[]);
      setGraded(r);
      setQuizResult(courseId, lessonId, r.result);
    } catch (e) {
      setSubmitError(e instanceof ApiError ? e.message : "Không nộp được, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setGraded(null);
    setChoices(quiz!.questions.map(() => null));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="gap-2">
        <Eyebrow>Quiz</Eyebrow>
        {graded ? (
          <h2 ref={resultRef} tabIndex={-1} className="m-0 text-lg font-semibold text-fg outline-none">
            Đúng {graded.score}/{graded.total} câu
          </h2>
        ) : (
          <p className="m-0 text-fg-2">{total} câu trắc nghiệm, mỗi câu một đáp án, chỉ dựa trên nội dung bài này.</p>
        )}
        {summary && <ResultLine r={summary} />}
      </Card>

      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {quiz.questions.map((q, qi) => {
          const res = graded?.results[qi];
          return (
            <li key={qi}>
              <Card className="gap-3">
                <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={!!graded}>
                  <legend className="mb-2 p-0 font-semibold text-fg">
                    <span className="mr-2 font-mono text-[13px] text-muted">Câu {qi + 1}</span>
                    {q.question}
                  </legend>
                  {q.options.map((opt, oi) => {
                    const chosen = choices[qi] === oi;
                    const isAnswer = res?.answer === oi;
                    const wrongPick = res && chosen && !res.correct;
                    return (
                      <label
                        key={oi}
                        className={cx(
                          "flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                          graded ? "cursor-default" : "cursor-pointer hover:border-muted",
                          isAnswer ? "border-pos bg-pos-soft" : wrongPick ? "border-neg bg-neg-soft" : chosen ? "border-fg" : "border-line",
                        )}
                      >
                        <input
                          type="radio"
                          name={`q-${qi}`}
                          checked={chosen}
                          onChange={() => setChoices((c) => c.map((x, i) => (i === qi ? oi : x)))}
                          className="mt-0.5 size-4 flex-none accent-pos"
                        />
                        <span className="w-4 flex-none font-mono text-[13px] text-muted">{LETTERS[oi]}</span>
                        <span className="min-w-0 flex-1 text-fg">{opt}</span>
                        {isAnswer && <span className="flex-none text-[13px] font-semibold text-pos">Đáp án</span>}
                        {wrongPick && <span className="flex-none text-[13px] font-semibold text-neg">Bạn chọn</span>}
                      </label>
                    );
                  })}
                </fieldset>
                {res && (
                  <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
                    <p className={cx("m-0 font-semibold", res.correct ? "text-pos" : "text-neg")}>{res.correct ? "Đúng" : `Chưa đúng: đáp án là ${LETTERS[res.answer]}`}</p>
                    <p className="m-0 leading-relaxed text-fg-2">{res.explain}</p>
                    <p className="m-0 leading-relaxed text-muted">
                      Trong bài: <q className="text-fg-2">{res.evidence}</q>
                    </p>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        {graded ? (
          <Button onClick={restart}>Làm lại</Button>
        ) : (
          <>
            <Button onClick={submit} disabled={answered < total || busy} aria-describedby="quiz-progress">
              {busy ? "Đang chấm…" : "Nộp bài"}
            </Button>
            <span id="quiz-progress" className="text-[13px] text-muted">Đã chọn {answered}/{total} câu</span>
          </>
        )}
        {submitError && <p role="alert" className="m-0 text-[13px] text-neg">{submitError}</p>}
      </div>
    </div>
  );
}
