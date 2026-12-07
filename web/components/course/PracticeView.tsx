"use client";

// Tab Thực hành của bài khóa Cơ bản (#100 giai đoạn 3, docs/financials.md#thực-hành-trên-số-liệu-thật): 2–3 câu trắc
// nghiệm do server sinh từ báo cáo tài chính của một mã và chấm; giao diện chỉ hiện đề, gửi lựa chọn và hiện kết quả.
// Mỗi câu có link mở đúng thẻ trên trang Phân tích cơ bản (tab mới, giữ bài đang làm). Mã là ví dụ, không khuyến nghị.
import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, getPractice, submitPractice } from "@/lib/api";
import { setPracticeResult } from "@/lib/course";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { practiceHref } from "@/lib/market";
import type { LessonPractice, PracticeExam, PracticeGraded } from "@/lib/types";
import { usePracticeSymbols } from "./PracticeCard";

const LETTERS = ["A", "B", "C", "D"];

type Props = { courseId: string; lessonId: string; practice: LessonPractice };

export function PracticeView({ courseId, lessonId, practice }: Props) {
  const { symbols } = usePracticeSymbols(practice);
  const [picked, setPicked] = useState<string | null>(null);
  const symbol = picked ?? symbols[0];
  const [exam, setExam] = useState<PracticeExam | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choices, setChoices] = useState<(number | null)[]>([]);
  const [graded, setGraded] = useState<PracticeGraded | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!symbol) return;
    const ctrl = new AbortController();
    getPractice(courseId, lessonId, symbol, ctrl.signal)
      .then((x) => {
        setExam(x);
        setLoadError(null);
        setChoices(x.questions.map(() => null));
        setGraded(null);
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setExam(null);
        setLoadError(e instanceof ApiError ? e.message : "Không tải được bài thực hành.");
      });
    return () => ctrl.abort();
  }, [courseId, lessonId, symbol, reload]);

  useEffect(() => {
    if (graded) resultRef.current?.focus();
  }, [graded]);

  const loading = !!symbol && exam?.symbol !== symbol && !loadError;
  const total = exam?.questions.length ?? 0;
  const answered = choices.filter((c) => c !== null).length;
  const summary = graded?.result ?? exam?.result ?? null;

  async function submit() {
    if (!exam || answered < total || busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const r = await submitPractice(courseId, lessonId, exam.symbol, exam.key, choices as number[]);
      setGraded(r);
      setPracticeResult(courseId, lessonId, r.result);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSubmitError(e.message);
        setReload((n) => n + 1);
      } else {
        setSubmitError(e instanceof ApiError ? e.message : "Không nộp được, thử lại sau.");
      }
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setGraded(null);
    setChoices((c) => c.map(() => null));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pick(s: string) {
    if (s === symbol) return;
    setPicked(s);
    setLoadError(null);
    setSubmitError(null);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="gap-3">
        <Eyebrow>Thực hành trên số liệu thật</Eyebrow>
        {graded ? (
          <h2 ref={resultRef} tabIndex={-1} className="m-0 text-lg font-semibold text-fg outline-none">
            Đúng {graded.score}/{graded.total} câu
            <span className={cx("ml-2 text-sm font-semibold", graded.passed ? "text-pos" : "text-muted")}>
              {graded.passed ? "· Đạt, bài được tính là đã học" : "· Cần đúng từ 70% số câu để đạt"}
            </span>
          </h2>
        ) : (
          <p className="m-0 text-fg-2">
            Câu hỏi sinh từ báo cáo tài chính đã công bố của mã bạn chọn và chấm ngay. Mở hình trên trang Phân tích cơ bản để
            đọc số rồi chọn đáp án.
          </p>
        )}
        <div role="group" aria-label="Chọn mã để thực hành" className="flex flex-wrap items-center gap-2">
          {symbols.map((s) => (
            <button key={s} type="button" aria-pressed={s === symbol} onClick={() => pick(s)} disabled={busy}
              className={cx("inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-3 font-mono text-sm font-semibold transition-colors",
                s === symbol ? "border-pos bg-pos-soft text-pos-hover" : "border-line-strong text-fg hover:border-muted")}>
              {s}
            </button>
          ))}
        </div>
        <p className="m-0 min-h-5 text-[13px] text-muted" aria-live="polite">
          {exam && exam.symbol === symbol
            ? <>Số liệu {exam.label} của <span className="font-mono font-semibold text-fg-2">{exam.symbol}</span>
              {exam.price_day && <>, giá đóng cửa {fmtDate(exam.price_day)}</>}. Mã là ví dụ để đọc số, không phải khuyến nghị mua bán.</>
            : loading ? "Đang tải đề…" : null}
        </p>
        {summary && (
          <p className="m-0 text-[13px] text-muted">
            Lần gần nhất: {summary.symbol} đúng {summary.score}/{summary.total} câu · {summary.count} lần nộp ·{" "}
            {summary.passed ? <span className="text-pos">đã đạt</span> : "chưa đạt"} · {fmtDateTime(summary.at)}
          </p>
        )}
      </Card>

      {loadError ? (
        <Card><p role="alert" className="m-0 text-neg">{loadError}</p></Card>
      ) : !exam || loading ? (
        <Card aria-busy="true"><p className="m-0 text-muted">Đang tải đề…</p></Card>
      ) : (
        <>
          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {exam.questions.map((q, qi) => {
              const res = graded?.results[qi];
              return (
                <li key={q.id}>
                  <Card className="gap-3">
                    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={!!graded}>
                      <legend className="mb-2 p-0 font-semibold text-fg">
                        <span className="mr-2 font-mono text-[13px] text-muted">Câu {qi + 1}</span>
                        {q.prompt}
                      </legend>
                      {q.options.map((opt, oi) => {
                        const chosen = choices[qi] === oi;
                        const isAnswer = res?.answer === oi;
                        const wrongPick = res && chosen && !res.correct;
                        return (
                          <label key={oi}
                            className={cx(
                              "flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                              graded ? "cursor-default" : "cursor-pointer hover:border-muted",
                              isAnswer ? "border-pos bg-pos-soft" : wrongPick ? "border-neg bg-neg-soft" : chosen ? "border-fg" : "border-line",
                            )}>
                            <input type="radio" name={`p-${qi}`} checked={chosen}
                              onChange={() => setChoices((c) => c.map((x, i) => (i === qi ? oi : x)))}
                              className="mt-0.5 size-4 flex-none accent-pos" />
                            <span className="w-4 flex-none font-mono text-[13px] text-muted">{LETTERS[oi]}</span>
                            <span className="min-w-0 flex-1 text-fg tabular-nums">{opt}</span>
                            {isAnswer && <span className="flex-none text-[13px] font-semibold text-pos-hover">Đáp án</span>}
                            {wrongPick && <span className="flex-none text-[13px] font-semibold text-neg">Bạn chọn</span>}
                          </label>
                        );
                      })}
                    </fieldset>
                    {res && (
                      <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
                        <p className={cx("m-0 font-semibold", res.correct ? "text-pos" : "text-neg")}>
                          {res.correct ? "Đúng" : `Chưa đúng: đáp án là ${LETTERS[res.answer]}`}
                        </p>
                        {res.note && <p className="m-0 leading-relaxed text-fg-2">Phương án bạn chọn: {res.note}</p>}
                        <p className="m-0 leading-relaxed text-fg-2">Cách tính: {res.explain}</p>
                      </div>
                    )}
                    <a href={practiceHref(exam.symbol, q.tab, q.chart, lessonId)} target="_blank" rel="noopener"
                      className="inline-flex min-h-11 items-center gap-1.5 self-start text-[13px] font-medium text-fg-2 underline decoration-line-strong underline-offset-2 hover:text-fg hover:decoration-fg">
                      Xem trên hình <ExternalLink aria-hidden="true" className="size-3.5" />
                      <span className="sr-only">(mở tab mới)</span>
                    </a>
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
                <Button onClick={submit} disabled={answered < total || busy} aria-describedby="practice-progress">
                  {busy ? "Đang chấm…" : "Nộp bài"}
                </Button>
                <span id="practice-progress" className="text-[13px] text-muted">Đã chọn {answered}/{total} câu</span>
              </>
            )}
            {submitError && <p role="alert" className="m-0 text-[13px] text-neg">{submitError}</p>}
          </div>
        </>
      )}
    </div>
  );
}
