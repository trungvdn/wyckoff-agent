"use client";

import { ArrowRight, BookOpen, ChartCandlestick, ChevronDown, CircleCheck, CirclePlay, Clock, Trophy } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { LockIcon } from "@/components/billing/PlanRequired";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { courseHasSlides, retryProgress, useCourseProgress, useProgressStatus } from "@/lib/course";
import { fmtDuration, fmtInt } from "@/lib/format";
import { COURSE_HREF, PAPER_BOARD_HREF, chapterQuizHref, chapterQuizKey, exercisesHref, lessonHref } from "@/lib/market";
import type { CourseOutline, CourseProgress, QuizResultSummary } from "@/lib/types";
import { ghostBtn, primaryBtn, ProgressBar, ProgressError, ProgressRing, Tag } from "./parts";

type Chapter = CourseOutline["chapters"][number];
type Lesson = Chapter["parts"][number]["lessons"][number];

const lessonsOf = (ch: Chapter) => ch.parts.flatMap((p) => p.lessons);

const chapterAnchor = (n: number) => `chuong-${n}`;

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Trạng thái quiz: "Chưa làm Quiz" hoặc điểm cao nhất. */
function QuizTag({ result }: { result?: QuizResultSummary }) {
  if (!result) return <Tag tone="plain">Chưa làm Quiz</Tag>;
  return (
    <Tag tone={result.best === result.total ? "done" : "plain"}>
      <CircleCheck size={12} aria-hidden="true" />
      Quiz {result.best}/{result.total}
      <span className="sr-only"> câu đúng (lần cao nhất)</span>
    </Tag>
  );
}

function LessonRow({ courseId, lesson, progress, current, ready }: { courseId: string; lesson: Lesson; progress: CourseProgress; current: boolean; ready: boolean }) {
  const learned = progress.done.includes(lesson.id);
  const Icon = lesson.video ? CirclePlay : BookOpen;
  return (
    <li>
      <Link
        href={lessonHref(courseId, lesson.id)}
        aria-current={current ? "step" : undefined}
        className={cx(
          "group/row flex min-h-14 items-center gap-3 rounded-lg border px-2 py-2 transition-colors sm:px-3",
          current ? "border-pos/50 bg-pos/10 hover:bg-pos/15" : "border-transparent hover:border-line-strong hover:bg-raised/60",
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "grid size-9 flex-none place-items-center rounded-lg border transition-colors",
            learned ? "border-pos/40 bg-pos/10 text-pos" : current ? "border-pos bg-pos text-on-pos" : "border-line-strong text-muted group-hover/row:text-fg",
          )}
        >
          <Icon size={17} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cx("text-sm leading-snug", current ? "font-semibold text-fg" : "text-fg")}>
              {lesson.number && <span className="mr-2 font-mono text-[13px] text-muted">{lesson.number}</span>}
              {lesson.title}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-muted">
              {lesson.video ? "Video" : "Bài đọc"}
              <Clock size={12} aria-hidden="true" className="ml-1" />~{fmtInt(lesson.minutes)} phút
              {courseHasSlides(courseId) && <span className="ml-1">{fmtInt(lesson.slides)} thẻ</span>}
            </span>
          </span>
          <span className="flex flex-none flex-wrap items-center gap-1.5">
            {learned ? <Tag tone="done">Đã học</Tag> : current && <Tag tone="current">Đang học</Tag>}
            {ready && lesson.quiz > 0 && <QuizTag result={progress.quiz[lesson.id]} />}
            {progress.practice[lesson.id]?.passed && (
              <Tag tone="done">
                <CircleCheck size={12} aria-hidden="true" />
                Thực hành<span className="sr-only"> đã đạt</span>
              </Tag>
            )}
          </span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="flex-none text-faint transition-transform group-hover/row:text-pos motion-safe:group-hover/row:translate-x-0.5 max-sm:hidden" />
      </Link>
    </li>
  );
}

/** Một chương trong mục lục: đầu mục đóng mở được, bài chia theo Part, bài kiểm tra cuối chương ở cuối. */
function ChapterSection({ outline, chapter, progress, currentId, ready, open, onToggle }: {
  outline: CourseOutline;
  chapter: Chapter;
  progress: CourseProgress;
  currentId?: string;
  ready: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const lessons = lessonsOf(chapter);
  const n = lessons.filter((x) => progress.done.includes(x.id)).length;
  const minutes = lessons.reduce((sum, x) => sum + x.minutes, 0);
  const id = chapterAnchor(chapter.number);
  const quiz = progress.quiz[chapterQuizKey(chapter.number)];
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-ten`} className="scroll-mt-28 overflow-hidden rounded-xl border border-line bg-surface outline-offset-2">
      <h3 className="m-0">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-bai`} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left transition-colors hover:bg-raised/40 sm:gap-4 sm:px-5">
          <span className="min-w-0 flex-1">
            <span id={`${id}-ten`} className="block text-base leading-snug font-semibold text-fg">Chương {chapter.number}: {chapter.title}</span>
            <span className="mt-0.5 block text-[13px] font-normal text-muted">
              {ready ? `${fmtInt(n)}/${fmtInt(lessons.length)} bài đã học` : `${fmtInt(lessons.length)} bài`}, {fmtDuration(minutes)}
            </span>
          </span>
          {chapter.locked && <><LockIcon size={16} /><span className="sr-only">Cần gói dịch vụ</span></>}
          <span className="w-24 flex-none max-sm:hidden"><ProgressBar value={ready ? n : 0} total={lessons.length} /></span>
          <ChevronDown size={18} aria-hidden="true" className={cx("flex-none text-muted transition-transform duration-200", open && "rotate-180")} />
        </button>
      </h3>
      <div id={`${id}-bai`} hidden={!open} className="border-t border-line px-2 py-2 sm:px-3">
        {chapter.locked && (
          // Gói hiện tại chưa mở chương này (#36): mục lục vẫn hiện để xem nội dung, mở bài thì báo cần gói
          <p className="m-0 mb-2 flex flex-wrap items-center gap-2 px-2 text-sm text-muted">
            <LockIcon size={14} />
            Gói hiện tại chưa mở chương này.
            <UpgradeLink />
          </p>
        )}
        {chapter.parts.map((p) => (
          <div key={p.number}>
            {chapter.parts.length > 1 && (
              <h4 className="m-0 px-2 pt-3 pb-1 text-[13px] font-semibold text-fg-2 sm:px-3">
                {p.number ? `Part ${p.number}${p.title ? `: ${p.title}` : ""}` : "Các bài trong chương"}
              </h4>
            )}
            <ol className="m-0 flex list-none flex-col gap-1 p-0">
              {p.lessons.map((x) => <LessonRow key={x.id} courseId={outline.id} lesson={x} progress={progress} current={x.id === currentId} ready={ready} />)}
            </ol>
          </div>
        ))}
        {chapter.quiz > 0 && (
          <Link href={chapterQuizHref(outline.id, chapter.number)} className="mt-1 flex min-h-14 items-center gap-3 rounded-lg border border-dashed border-line-strong px-2 py-2 transition-colors hover:border-event/60 hover:bg-event-soft/60 sm:px-3">
            <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-lg border border-event/40 text-event"><Trophy size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-fg">Kiểm tra cuối chương</span>
              <span className="block text-xs text-muted">{fmtInt(chapter.quiz)} câu</span>
            </span>
            {ready && <QuizTag result={quiz} />}
          </Link>
        )}
      </div>
    </section>
  );
}

/** /khoa-hoc/<khóa>: đầu trang hai cột (giới thiệu, bảng tiến độ), lộ trình chương, mục lục đóng mở, cầu nối sang Đầu tư
 * giả lập. Tiến độ đọc từ server (#45). */
export function CourseOverview({ outline }: { outline: CourseOutline }) {
  const progress = useCourseProgress(outline.id);
  const status = useProgressStatus([outline.id]);
  const ready = status === "ready";
  const done = new Set(progress.done);
  const all = outline.chapters.flatMap(lessonsOf);
  const doneCount = all.filter((x) => done.has(x.id)).length;
  // Học tiếp: bài mở gần nhất nếu chưa xong, không thì bài chưa học đầu tiên
  const last = all.find((x) => x.id === progress.last?.id);
  const resume = last && !done.has(last.id) ? last : (all.find((x) => !done.has(x.id)) ?? all[0]);
  const started = doneCount > 0 || progress.last !== null;
  const quizLessons = all.filter((x) => x.quiz > 0);
  const quizDone = quizLessons.filter((x) => progress.quiz[x.id]).length;
  const currentChapter = outline.chapters.find((c) => lessonsOf(c).some((x) => x.id === resume?.id))?.number;
  // Chương người dùng tự đóng mở; chưa đụng tới thì mở chương trong địa chỉ (#chuong-N), không có thì chương đang học
  // (đợi tiến độ về mới mở, tránh mở chương 1 rồi đổi)
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const target = outline.chapters.find((c) => hash === `#${chapterAnchor(c.number)}`)?.number;
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const isOpen = (n: number) => toggled[n] ?? (target !== undefined ? n === target : status !== "loading" && n === currentChapter);
  const minutes = all.reduce((sum, x) => sum + x.minutes, 0);

  /** Mở chương rồi cuộn tới; tôn trọng "giảm chuyển động" của hệ điều hành. */
  function jump(e: MouseEvent<HTMLAnchorElement>, n: number) {
    const el = document.getElementById(chapterAnchor(n));
    if (!el) return;
    e.preventDefault();
    // Giữ nguyên chương đang học trước khi địa chỉ đổi: có #chuong-N thì mặc định chỉ mở chương đó
    setToggled((t) => ({ ...t, ...(currentChapter !== undefined && { [currentChapter]: isOpen(currentChapter) }), [n]: true }));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Đợi một khung hình để chương vừa mở có đủ chiều cao rồi mới cuộn
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", `#${chapterAnchor(n)}`);
      // Chuyển focus để bàn phím và trình đọc màn hình theo đúng vị trí mới
      el.focus({ preventScroll: true });
    });
  }

  return (
    <>
      <SetStatus kind="ok" text={`${outline.total_lessons} bài`} />
      <main className="flex flex-col gap-6 tabular-nums sm:gap-8">
        {status === "error" && <ProgressError onRetry={() => retryProgress([outline.id])} />}
        <header className="grid gap-5 wide:grid-cols-[minmax(0,1fr)_380px] wide:items-stretch wide:gap-8">
          <div className="flex min-w-0 flex-col justify-center gap-3">
            <nav aria-label="Vị trí" className="text-[13px] text-muted">
              <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
              {" / "}{outline.provider}
            </nav>
            <h1 className="m-0 text-3xl leading-tight font-semibold text-balance text-fg sm:text-4xl">{outline.title}</h1>
            <p className="m-0 max-w-2xl text-base leading-relaxed text-fg-2">{outline.description}</p>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm text-muted">
              <li><span className="font-semibold text-fg">{fmtInt(outline.chapters.length)}</span> chương</li>
              <li><span className="font-semibold text-fg">{fmtInt(outline.total_lessons)}</span> bài học</li>
              <li><span className="font-semibold text-fg">{fmtDuration(minutes)}</span> đọc</li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href={exercisesHref(outline.id)} className={ghostBtn}>Bài tập</Link>
            </div>
          </div>

          <section aria-label="Tiến độ của bạn" className="learn-spot flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-5">
              <ProgressRing value={doneCount} total={outline.total_lessons} label="Tiến độ khóa học" pending={!ready} />
              <dl className="m-0 grid min-w-0 flex-1 gap-3">
                {[
                  { term: "Bài đã học", value: doneCount, total: outline.total_lessons },
                  ...(quizLessons.length ? [{ term: "Quiz đã hoàn thành", value: quizDone, total: quizLessons.length }] : []),
                ].map((row) => (
                  <div key={row.term}>
                    <dt className="text-xs text-muted">{row.term}</dt>
                    <dd className="m-0 font-mono text-xl font-semibold text-fg">
                      {status === "loading" ? <Skeleton className="my-1 h-5 w-16" /> : ready ? `${fmtInt(row.value)}/${fmtInt(row.total)}` : "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {resume && (status === "loading" ? (
              <Skeleton className="mt-auto h-11 w-full rounded-lg" />
            ) : (
              <Link href={lessonHref(outline.id, resume.id)} className={cx(primaryBtn, "mt-auto w-full")}>
                <span className="min-w-0 truncate">
                  {!ready ? "Vào học" : started ? "Học tiếp" : "Bắt đầu"}: {resume.number ? `Bài ${resume.number}` : resume.title} →
                </span>
              </Link>
            ))}
          </section>
        </header>

        <section aria-labelledby="lo-trinh-chuong" className="flex flex-col gap-3">
          <h2 id="lo-trinh-chuong" className="m-0 text-lg font-semibold text-fg">Lộ trình chương</h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 min-[480px]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
            {outline.chapters.map((ch) => {
              const lessons = lessonsOf(ch);
              const n = lessons.filter((x) => done.has(x.id)).length;
              const finished = ready && lessons.length > 0 && n === lessons.length;
              const current = ready && !finished && ch.number === currentChapter;
              return (
                <li key={ch.number} className="min-w-0">
                  <a
                    href={`#${chapterAnchor(ch.number)}`}
                    onClick={(e) => jump(e, ch.number)}
                    className={cx(
                      "group relative flex h-full min-h-44 flex-col gap-2 overflow-hidden rounded-xl border bg-surface p-4 transition-[border-color,box-shadow,translate] duration-200 motion-safe:hover:-translate-y-0.5",
                      current ? "border-pos shadow-lg shadow-pos/15" : finished ? "border-pos/40 bg-pos/5 hover:border-pos" : "border-line hover:border-muted",
                    )}
                  >
                    <span aria-hidden="true" className={cx("pointer-events-none absolute -top-5 -right-1 font-mono text-[96px] leading-none font-semibold select-none", current || finished ? "text-pos/15" : "text-line-strong/50")}>
                      {ch.number}
                    </span>
                    <span className="relative flex min-h-6 items-center gap-2">
                      {ch.locked ? (
                        <Tag tone="plain"><LockIcon size={12} />Chưa mở</Tag>
                      ) : finished ? (
                        <Tag tone="done"><CircleCheck size={12} aria-hidden="true" />Đã xong</Tag>
                      ) : current ? (
                        <Tag tone="current">Đang học</Tag>
                      ) : (
                        ready && <Tag tone="plain">{n ? "Dở dang" : "Chưa học"}</Tag>
                      )}
                    </span>
                    <span className="relative text-base leading-snug font-semibold text-fg">
                      <span className="sr-only">Chương {ch.number}: </span>{ch.title}
                    </span>
                    {ch.summary && <span className="relative line-clamp-2 text-[13px] leading-snug text-fg-2">{ch.summary}</span>}
                    <span className="relative mt-auto flex flex-col gap-1.5 pt-2">
                      <span className="text-xs text-muted">{ready ? `${fmtInt(n)}/${fmtInt(lessons.length)} bài` : `${fmtInt(lessons.length)} bài`}</span>
                      <ProgressBar value={ready ? n : 0} total={lessons.length} />
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="muc-luc" className="flex flex-col gap-3">
          <h2 id="muc-luc" className="m-0 text-lg font-semibold text-fg">Nội dung khóa học</h2>
          {outline.chapters.map((ch) => (
            <ChapterSection
              key={ch.number}
              outline={outline}
              chapter={ch}
              progress={progress}
              currentId={ready ? resume?.id : undefined}
              ready={ready}
              open={isOpen(ch.number)}
              onToggle={() => setToggled((t) => ({ ...t, [ch.number]: !isOpen(ch.number) }))}
            />
          ))}
        </section>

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
          <Link href={PAPER_BOARD_HREF} className={cx(ghostBtn, "flex-none border-pos/40 text-pos")}>
            Mở Đầu tư giả lập
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      </main>
    </>
  );
}
