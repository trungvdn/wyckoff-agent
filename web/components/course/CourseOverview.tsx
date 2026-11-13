"use client";

import Link from "next/link";
import { LockIcon } from "@/components/billing/PlanRequired";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { useCourseProgress } from "@/lib/course";
import { BILLING_HREF, COURSE_HREF, chapterQuizHref, chapterQuizKey, exercisesHref, lessonHref } from "@/lib/market";
import type { CourseOutline, QuizResultSummary } from "@/lib/types";

type Chapter = CourseOutline["chapters"][number];

const lessonsOf = (ch: Chapter) => ch.parts.flatMap((p) => p.lessons);

function Bar({ value, total }: { value: number; total: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div className="h-full rounded-full bg-pos" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </div>
  );
}

/** Điểm quiz cao nhất của bài, hoặc "Quiz" khi bài có quiz mà chưa làm. */
function QuizBadge({ result }: { result?: QuizResultSummary }) {
  return (
    <span className={cx("mr-2 rounded-full border px-2 py-0.5 font-mono text-xs tabular-nums", result ? (result.best === result.total ? "border-pos-dim text-pos" : "border-line-strong text-fg-2") : "border-line text-muted")}>
      {result ? <>Quiz {result.best}/{result.total}<span className="sr-only"> câu đúng (lần cao nhất)</span></> : "Quiz"}
      <span className="sr-only">, </span>
    </span>
  );
}

/** /khoa-hoc/<khóa>: tiến độ, thẻ từng chương, danh sách bài theo Part. Tiến độ đọc từ server (#45). */
export function CourseOverview({ outline }: { outline: CourseOutline }) {
  const progress = useCourseProgress(outline.id);
  const done = new Set(progress.done);
  const all = outline.chapters.flatMap(lessonsOf);
  const doneCount = all.filter((x) => done.has(x.id)).length;
  // Học tiếp: bài mở gần nhất nếu chưa xong, không thì bài chưa học đầu tiên
  const last = all.find((x) => x.id === progress.last?.id);
  const resume = last && !done.has(last.id) ? last : (all.find((x) => !done.has(x.id)) ?? all[0]);
  const started = doneCount > 0 || progress.last !== null;
  const quizLessons = all.filter((x) => x.quiz > 0);
  const quizDone = quizLessons.filter((x) => progress.quiz[x.id]).length;

  return (
    <>
      <SetStatus kind="ok" text={`${outline.total_lessons} bài`} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <nav aria-label="Vị trí" className="text-[13px] text-muted">
              <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
              {" / "}{outline.provider}
            </nav>
            <h1 className="m-0 text-2xl font-semibold text-fg">{outline.title}</h1>
            <p className="m-0 max-w-2xl leading-relaxed text-fg-2">{outline.description}</p>
            <p className="m-0 text-[13px] text-muted">
              {outline.chapters.length} chương · {outline.total_lessons} bài · đã học {doneCount}
              {quizLessons.length > 0 && ` · quiz đã làm ${quizDone}/${quizLessons.length} bài`}
            </p>
            <div className="w-full max-w-sm"><Bar value={doneCount} total={outline.total_lessons} /></div>
          </div>
          <div className="flex flex-none flex-wrap gap-2">
            {resume && (
              <Link href={lessonHref(outline.id, resume.id)} className="flex min-h-11 max-w-full flex-none items-center justify-center rounded-lg bg-pos px-[18px] py-2 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
                <span className="truncate">{started ? "Học tiếp" : "Bắt đầu"}: {resume.number || resume.title}</span>
              </Link>
            )}
            <Link href={exercisesHref(outline.id)} className="flex min-h-11 flex-none items-center justify-center rounded-lg border border-line-strong px-[18px] py-2 text-sm font-semibold text-fg transition-colors hover:border-muted">
              Bài tập
            </Link>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 wide:grid-cols-3">
          {outline.chapters.map((ch) => {
            const lessons = lessonsOf(ch);
            const n = lessons.filter((x) => done.has(x.id)).length;
            return (
              <a key={ch.number} href={`#chuong-${ch.number}`} className="rounded-xl outline-offset-2">
                <Card className={cx("h-full gap-2 transition-colors hover:border-muted", resume && lessons.some((x) => x.id === resume.id) && "border-pos-dim")}>
                  <span className="flex items-center justify-between gap-2">
                    <Eyebrow>Chương {ch.number}</Eyebrow>
                    {ch.locked && <><LockIcon size={14} /><span className="sr-only">Cần gói dịch vụ</span></>}
                  </span>
                  <p className="m-0 text-base font-semibold text-fg">{ch.title}</p>
                  <p className="m-0 text-[13px] text-muted">{n === lessons.length ? `${lessons.length} bài · đã xong` : `${n}/${lessons.length} bài`}</p>
                  <Bar value={n} total={lessons.length} />
                </Card>
              </a>
            );
          })}
        </div>

        {outline.chapters.map((ch) => (
          <Card key={ch.number} id={`chuong-${ch.number}`} labelledBy={`chuong-${ch.number}-ten`} className="scroll-mt-4 gap-1">
            <h2 id={`chuong-${ch.number}-ten`} className="m-0 mb-2 text-lg font-semibold text-fg">
              Chương {ch.number}: {ch.title}
            </h2>
            {ch.locked && (
              // Gói hiện tại chưa mở chương này (#36): mục lục vẫn hiện để xem nội dung, mở bài thì báo cần gói
              <p className="m-0 mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <LockIcon size={14} />
                Gói hiện tại chưa mở chương này.
                <Link href={BILLING_HREF} className="font-semibold text-pos hover:text-pos-hover">Xem các gói</Link>
              </p>
            )}
            {ch.parts.map((p) => {
              const here = resume !== undefined && p.lessons.some((x) => x.id === resume.id);
              const n = p.lessons.filter((x) => done.has(x.id)).length;
              return (
                // key đổi theo `here`: Part đang học tự mở sau khi tải xong tiến độ từ server
                <details key={`${p.number}-${here}`} open={here || ch.parts.length === 1} className="group border-t border-line">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
                    <span aria-hidden="true" className="w-3 text-muted transition-transform group-open:rotate-90">›</span>
                    <span className="min-w-0 flex-1 font-medium text-fg">
                      {p.number ? `Part ${p.number}${p.title ? `: ${p.title}` : ""}` : "Các bài trong chương"}
                    </span>
                    <span className="flex-none text-[13px] text-muted">{n}/{p.lessons.length} bài</span>
                  </summary>
                  <ol className="m-0 mb-2 flex list-none flex-col p-0">
                    {p.lessons.map((x) => (
                      <li key={x.id}>
                        <Link href={lessonHref(outline.id, x.id)} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-raised sm:pl-6">
                          <span aria-hidden="true" className={cx("w-4 flex-none text-center", done.has(x.id) ? "text-pos" : x.id === resume?.id ? "text-event" : "text-faint")}>
                            {done.has(x.id) ? "✓" : x.id === resume?.id ? "▸" : "○"}
                          </span>
                          {x.number && <span className="w-10 flex-none font-mono text-[13px] text-muted">{x.number}</span>}
                          <span className={cx("min-w-0 flex-1", x.id === resume?.id ? "font-semibold text-fg" : "text-fg-2")}>
                            {x.title}
                            {done.has(x.id) && <span className="sr-only"> (đã học)</span>}
                          </span>
                          <span className="flex-none text-right text-[13px] text-muted">
                            {x.quiz > 0 && <QuizBadge result={progress.quiz[x.id]} />}
                            {x.slides} slide
                            <span className={cx("ml-2 max-sm:hidden", x.source === "llm" ? "text-pos" : "text-faint")}>{x.source === "llm" ? "AI soạn" : "theo mẫu"}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </details>
              );
            })}
            {ch.quiz > 0 && (
              <Link href={chapterQuizHref(outline.id, ch.number)} className="flex min-h-11 items-center gap-3 border-t border-line px-2 py-2 text-sm transition-colors hover:bg-raised sm:pl-6">
                <span aria-hidden="true" className={cx("w-4 flex-none text-center", progress.quiz[chapterQuizKey(ch.number)] ? "text-pos" : "text-faint")}>
                  {progress.quiz[chapterQuizKey(ch.number)] ? "✓" : "○"}
                </span>
                <span className="min-w-0 flex-1 font-medium text-fg">Kiểm tra cuối chương</span>
                <span className="flex-none text-right text-[13px] text-muted">
                  <QuizBadge result={progress.quiz[chapterQuizKey(ch.number)]} />
                  {ch.quiz} câu
                </span>
              </Link>
            )}
          </Card>
        ))}
      </main>
    </>
  );
}
