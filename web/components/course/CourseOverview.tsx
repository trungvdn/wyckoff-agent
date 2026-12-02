"use client";

import Link from "next/link";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import type { MouseEvent } from "react";
import { ArrowRight, ChartCandlestick, CircleCheck, Clock } from "lucide-react";
import { LockIcon } from "@/components/billing/PlanRequired";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { courseHasSlides, useCourseProgress } from "@/lib/course";
import { fmtInt } from "@/lib/format";
import { COURSE_HREF, PAPER_BOARD_HREF, chapterQuizHref, chapterQuizKey, exercisesHref, lessonHref } from "@/lib/market";
import type { CourseOutline, QuizResultSummary } from "@/lib/types";
import { chapterIcon } from "./chapterIcons";

type Chapter = CourseOutline["chapters"][number];

const lessonsOf = (ch: Chapter) => ch.parts.flatMap((p) => p.lessons);

const chapterAnchor = (n: number) => `chuong-${n}`;

function Bar({ value, total, size = "sm" }: { value: number; total: number; size?: "sm" | "lg" }) {
  return (
    <div className={cx("overflow-hidden rounded-full bg-line", size === "lg" ? "h-2.5" : "h-1.5")} aria-hidden="true">
      <div className="h-full rounded-full bg-pos transition-[width] duration-500" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </div>
  );
}

/** Ô số liệu nhỏ trong hero: nhãn trên, số dưới. */
function HeroStat({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-line bg-surface/60 px-3 py-2">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-lg leading-tight font-semibold text-fg tabular-nums">
        {fmtInt(value)}/{fmtInt(total)}
      </span>
    </div>
  );
}

/** Trạng thái quiz của bài hoặc bài kiểm tra cuối chương: "Chưa làm Quiz" hoặc "Đã hoàn thành" kèm điểm cao nhất. */
function QuizStatus({ result }: { result?: QuizResultSummary }) {
  if (!result) {
    return (
      <span className="inline-flex flex-none items-center rounded-full border border-line px-2 py-0.5 text-xs whitespace-nowrap text-muted">
        Chưa làm Quiz
      </span>
    );
  }
  const perfect = result.best === result.total;
  return (
    <span className={cx("inline-flex flex-none items-center gap-1 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap", perfect ? "border-pos/40 bg-pos/10 text-pos" : "border-line-strong text-fg-2")}>
      <CircleCheck size={12} aria-hidden="true" />
      Đã hoàn thành
      <span className="font-mono tabular-nums">· {result.best}/{result.total}</span>
      <span className="sr-only"> câu đúng (lần cao nhất)</span>
    </span>
  );
}

/** "~3 phút · 4 thẻ": phút đọc do server ước tính, số thẻ là số slide của bài (`slides` null: khóa không có slide). */
function LessonMeta({ minutes, slides }: { minutes: number; slides: number | null }) {
  return (
    <span className="inline-flex flex-none items-center gap-1 text-[13px] whitespace-nowrap text-muted">
      <Clock size={13} aria-hidden="true" />~{fmtInt(minutes)} phút{slides !== null && <> · {fmtInt(slides)} thẻ</>}
    </span>
  );
}

/** Cuộn mượt tới danh sách bài của chương; tôn trọng "giảm chuyển động" của hệ điều hành. */
function scrollToChapter(e: MouseEvent<HTMLAnchorElement>, n: number) {
  const el = document.getElementById(chapterAnchor(n));
  if (!el) return;
  e.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  history.replaceState(null, "", `#${chapterAnchor(n)}`);
  // Chuyển focus để bàn phím và trình đọc màn hình theo đúng vị trí mới
  el.focus({ preventScroll: true });
}

/** /khoa-hoc/<khóa>: hero tiến độ, thẻ từng chương, danh sách bài theo Part, cầu nối sang Đầu tư giả lập. Tiến độ đọc từ server (#45). */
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
  const pct = outline.total_lessons ? Math.round((doneCount / outline.total_lessons) * 100) : 0;

  return (
    <>
      <SetStatus kind="ok" text={`${outline.total_lessons} bài`} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card className="gap-5 border-pos/30 bg-linear-to-br from-pos/15 via-surface to-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-col gap-2">
              <nav aria-label="Vị trí" className="text-[13px] text-muted">
                <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
                {" / "}{outline.provider}
              </nav>
              <h1 className="m-0 text-2xl font-semibold text-fg sm:text-[28px]">{outline.title}</h1>
              <p className="m-0 max-w-2xl leading-relaxed text-fg-2">{outline.description}</p>
              <p className="m-0 text-[13px] text-muted">
                {outline.chapters.length} chương · {outline.total_lessons} bài
              </p>
            </div>
            <div className="flex flex-none flex-wrap gap-2">
              {resume && (
                <Link href={lessonHref(outline.id, resume.id)} className="flex min-h-11 max-w-full flex-none items-center justify-center gap-2 rounded-lg bg-pos px-[18px] py-2 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
                  <span className="truncate">{started ? "Học tiếp" : "Bắt đầu"}: {resume.number || resume.title}</span>
                  <ArrowRight size={16} aria-hidden="true" className="flex-none" />
                </Link>
              )}
              <Link href={exercisesHref(outline.id)} className="flex min-h-11 flex-none items-center justify-center rounded-lg border border-line-strong bg-surface/60 px-[18px] py-2 text-sm font-semibold text-fg transition-colors hover:border-muted">
                Bài tập
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-fg-2">Tiến độ khóa học</span>
              <span className="font-mono text-lg leading-tight font-semibold text-pos tabular-nums">{fmtInt(pct)}%</span>
            </div>
            <div role="progressbar" aria-label="Tiến độ khóa học" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <Bar value={doneCount} total={outline.total_lessons} size="lg" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              <HeroStat label="Bài đã học" value={doneCount} total={outline.total_lessons} />
              {quizLessons.length > 0 && <HeroStat label="Quiz đã hoàn thành" value={quizDone} total={quizLessons.length} />}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-5 wide:grid-cols-3">
          {outline.chapters.map((ch) => {
            const lessons = lessonsOf(ch);
            const n = lessons.filter((x) => done.has(x.id)).length;
            const Icon = chapterIcon(outline.id, ch.number);
            const current = resume !== undefined && lessons.some((x) => x.id === resume.id);
            return (
              <a key={ch.number} href={`#${chapterAnchor(ch.number)}`} onClick={(e) => scrollToChapter(e, ch.number)} className="group rounded-xl outline-offset-2">
                <Card className={cx("h-full gap-2 transition-colors group-hover:border-muted", current && "border-pos-dim")}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Eyebrow>Chương {ch.number}</Eyebrow>
                      {ch.locked && <><LockIcon size={14} /><span className="sr-only">Cần gói dịch vụ</span></>}
                    </span>
                    <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-lg border border-pos/30 bg-pos/10 text-pos transition-colors group-hover:bg-pos/20">
                      <Icon size={18} />
                    </span>
                  </span>
                  <p className="m-0 text-base font-semibold text-fg">{ch.title}</p>
                  {ch.summary && <p className="m-0 line-clamp-2 text-[13px] leading-snug text-fg-2">{ch.summary}</p>}
                  <span className="mt-auto flex flex-col gap-1.5 pt-1">
                    <span className="flex items-center justify-between text-[13px] text-muted">
                      <span>{n === lessons.length ? `${lessons.length} bài · đã xong` : `${n}/${lessons.length} bài`}</span>
                      {current && <span className="text-xs font-medium text-pos">Đang học</span>}
                    </span>
                    <Bar value={n} total={lessons.length} />
                  </span>
                </Card>
              </a>
            );
          })}
        </div>

        {outline.chapters.map((ch) => (
          <Card key={ch.number} id={chapterAnchor(ch.number)} tabIndex={-1} labelledBy={`${chapterAnchor(ch.number)}-ten`} className="scroll-mt-4 gap-1 outline-none">
            <h2 id={`${chapterAnchor(ch.number)}-ten`} className="m-0 mb-2 text-lg font-semibold text-fg">
              Chương {ch.number}: {ch.title}
            </h2>
            {ch.locked && (
              // Gói hiện tại chưa mở chương này (#36): mục lục vẫn hiện để xem nội dung, mở bài thì báo cần gói
              <p className="m-0 mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <LockIcon size={14} />
                Gói hiện tại chưa mở chương này.
                <UpgradeLink />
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
                  <ol className="m-0 mb-2 flex list-none flex-col gap-1 p-0">
                    {p.lessons.map((x) => {
                      const next = x.id === resume?.id;
                      const learned = done.has(x.id);
                      return (
                        <li key={x.id}>
                          <Link
                            href={lessonHref(outline.id, x.id)}
                            aria-current={next ? "step" : undefined}
                            className={cx(
                              "flex min-h-11 items-center gap-3 rounded-lg border px-2 py-1.5 text-sm transition-colors sm:pl-6",
                              next ? "border-pos/30 bg-pos/10 hover:bg-pos/15" : "border-transparent hover:bg-raised/60",
                            )}
                          >
                            <span aria-hidden="true" className={cx("w-4 flex-none text-center", learned ? "text-pos" : next ? "text-pos" : "text-faint")}>
                              {learned ? "✓" : next ? "▸" : "○"}
                            </span>
                            {x.number && <span className="w-10 flex-none font-mono text-[13px] text-muted">{x.number}</span>}
                            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                              <span className={cx("min-w-0 flex-1", next ? "font-semibold text-fg" : "text-fg-2")}>
                                {x.title}
                                {learned && <span className="sr-only"> (đã học)</span>}
                                {next && <span className="sr-only"> (bài tiếp theo)</span>}
                              </span>
                              <span className="flex flex-none flex-wrap items-center gap-2">
                                {x.quiz > 0 && <QuizStatus result={progress.quiz[x.id]} />}
                                {progress.practice[x.id]?.passed && (
                                  <span className="inline-flex flex-none items-center gap-1 rounded-full border border-pos/40 bg-pos/10 px-2 py-0.5 text-xs whitespace-nowrap text-pos">
                                    <CircleCheck size={12} aria-hidden="true" />
                                    Thực hành
                                    <span className="sr-only"> đã đạt</span>
                                  </span>
                                )}
                                <LessonMeta minutes={x.minutes} slides={courseHasSlides(outline.id) ? x.slides : null} />
                              </span>
                            </span>
                            {next && (
                              // Cùng bài với nút "Học tiếp" ở hero (`resume`); cả dòng là link nên đây chỉ là nhãn
                              <span aria-hidden="true" className="inline-flex flex-none items-center gap-1 text-[13px] font-semibold whitespace-nowrap text-pos">
                                Học ngay
                                <ArrowRight size={14} />
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </details>
              );
            })}
            {ch.quiz > 0 && (
              <Link href={chapterQuizHref(outline.id, ch.number)} className="flex min-h-11 items-center gap-3 rounded-lg border-t border-line px-2 py-2 text-sm transition-colors hover:bg-raised/60 sm:pl-6">
                <span aria-hidden="true" className={cx("w-4 flex-none text-center", progress.quiz[chapterQuizKey(ch.number)] ? "text-pos" : "text-faint")}>
                  {progress.quiz[chapterQuizKey(ch.number)] ? "✓" : "○"}
                </span>
                <span className="min-w-0 flex-1 font-medium text-fg">Kiểm tra cuối chương</span>
                <span className="flex flex-none flex-wrap items-center justify-end gap-2 text-[13px] text-muted">
                  <QuizStatus result={progress.quiz[chapterQuizKey(ch.number)]} />
                  {ch.quiz} câu
                </span>
              </Link>
            )}
          </Card>
        ))}

        <Card labelledBy="thuc-hanh" className="gap-4 border-pos/30 bg-linear-to-r from-pos/10 via-surface to-surface sm:flex-row sm:items-center">
          <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-xl border border-pos/30 bg-pos/10 text-pos">
            <ChartCandlestick size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="thuc-hanh" className="m-0 text-base font-semibold text-fg">Thực hành ngay với Đầu tư giả lập</h2>
            <p className="m-0 text-sm leading-relaxed text-fg-2">
              Đặt lệnh bằng tiền ảo trên giá thật để quen với phiên giao dịch, lô 100, bước giá và T+2 vừa học, không dùng tiền thật.
            </p>
          </div>
          <Link href={PAPER_BOARD_HREF} className="flex min-h-11 flex-none items-center justify-center gap-2 rounded-lg border border-pos/40 px-[18px] py-2 text-sm font-semibold text-pos transition-colors hover:bg-pos/10">
            Mở Đầu tư giả lập
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      </main>
    </>
  );
}
