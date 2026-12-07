"use client";

import { BookOpen, Clock, Layers } from "lucide-react";
import Link from "next/link";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { retryProgress, useCoursesProgress, useProgressStatus, type CourseProgress, type ProgressStatus } from "@/lib/course";
import { fmtDuration, fmtInt } from "@/lib/format";
import { courseHref, lessonHref } from "@/lib/market";
import type { CourseSummary, CourseSummaryLesson } from "@/lib/types";
import { CourseCover } from "./CourseCovers";
import { ghostBtn, percent, primaryBtn, ProgressBar, ProgressError, ProgressRing, Tag } from "./parts";
import { UpcomingCourses } from "./UpcomingCourses";

const LEVEL: Record<CourseSummary["level"], { label: string; className: string }> = {
  basic: { label: "Cơ bản", className: "border-pos/40 text-pos" },
  advanced: { label: "Chuyên sâu", className: "border-event/40 text-event" },
};

interface CourseState {
  done: number;
  /** Bài mở gần nhất, còn trong tài liệu */
  last: CourseSummaryLesson | null;
  /** Bài nút chính mở: bài đang học dở, không có thì bài đầu tiên chưa học */
  next: CourseSummaryLesson | null;
  finished: boolean;
  /** Phút đọc ước tính của các bài chưa học; null khi server chưa trả phút từng bài */
  minutesLeft: number | null;
}

function courseState(course: CourseSummary, progress: CourseProgress): CourseState {
  const done = new Set(progress.done);
  const count = course.lessons.filter((x) => done.has(x.id)).length;
  const last = course.lessons.find((x) => x.id === progress.last?.id) ?? null;
  const finished = course.total_lessons > 0 && count >= course.total_lessons;
  const next = (last && !done.has(last.id) ? last : null) ?? course.lessons.find((x) => !done.has(x.id)) ?? course.lessons[0] ?? null;
  const left = course.lessons.filter((x) => !done.has(x.id));
  const minutesLeft = left.every((x) => x.minutes !== undefined) ? left.reduce((sum, x) => sum + (x.minutes ?? 0), 0) : null;
  return { done: count, last, next, finished, minutesLeft };
}

const lessonLabel = (x: CourseSummaryLesson) => (x.number ? `Bài ${x.number}: ${x.title}` : x.title);

/** Thẻ đầu trang: bài đang học dở gần nhất; chưa học bài nào thì mời bắt đầu khóa đầu lộ trình. */
function ResumeSpotlight({ courses, states }: { courses: CourseSummary[]; states: CourseState[] }) {
  // API không trả thời điểm mở bài, nên lấy khóa đầu tiên theo lộ trình đang học dở
  let i = states.findIndex((s) => s.last && !s.finished);
  if (i < 0) i = states.findIndex((s) => s.last);
  const started = i >= 0;
  if (!started) i = states.findIndex((s) => !s.finished);
  if (i < 0) return null;
  const course = courses[i];
  const s = states[i];
  const lesson = s.next;
  if (!lesson) return null;
  return (
    <section aria-label={started ? "Tiếp tục học" : "Bắt đầu học"} className="learn-spot flex flex-col gap-5 rounded-2xl p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-7">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="m-0 text-sm font-semibold text-pos-hover">{started ? "Tiếp tục học" : "Bắt đầu lộ trình"}</p>
        <h2 className="m-0 text-xl leading-snug font-semibold text-balance text-fg sm:text-2xl">{lessonLabel(lesson)}</h2>
        <p className="m-0 text-sm text-fg-2">
          {course.title}, chương {lesson.chapter}{lesson.chapter_title ? `: ${lesson.chapter_title}` : ""}
        </p>
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
          {lesson.minutes !== undefined && (
            <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" />Bài này ~{fmtInt(lesson.minutes)} phút</span>
          )}
          {started && s.minutesLeft !== null && s.minutesLeft > 0 && <span>Cả khóa còn {fmtDuration(s.minutesLeft)}</span>}
        </p>
        <Link href={lessonHref(course.id, lesson.id)} className={cx(primaryBtn, "mt-2 w-full px-6 sm:w-fit")}>
          {started ? "Tiếp tục bài học →" : "Bắt đầu bài đầu tiên →"}
        </Link>
      </div>
      <div className="flex flex-none items-center gap-4 sm:flex-col sm:gap-2">
        <ProgressRing value={s.done} total={course.total_lessons} label={`Tiến độ ${course.title}`} size={124} />
        <span className="text-[13px] text-muted">{fmtInt(s.done)}/{fmtInt(course.total_lessons)} bài đã học</span>
      </div>
    </section>
  );
}

function CourseCard({ course, state, status }: { course: CourseSummary; state: CourseState; status: ProgressStatus }) {
  const level = LEVEL[course.level] ?? LEVEL.advanced;
  const ready = status === "ready";
  const cta = !ready ? "Vào học" : state.finished ? "Ôn lại" : state.last || state.done ? "Tiếp tục học" : "Bắt đầu học";
  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,box-shadow,translate] duration-200 hover:border-pos/50 hover:shadow-xl hover:shadow-pos/10 motion-safe:hover:-translate-y-0.5">
      <Link href={courseHref(course.id)} tabIndex={-1} aria-hidden="true" className="relative flex aspect-[2/1] items-center border-b border-line bg-linear-to-b from-sunken to-range/25 px-4">
        <CourseCover kind={course.id} />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx("rounded-md border px-2 py-0.5 text-xs font-semibold", level.className)}>{level.label}</span>
          {course.level === "basic" && <span className="text-xs text-muted">Nên học trước</span>}
          {ready && state.finished && <span className="ml-auto"><Tag tone="done">Đã học xong</Tag></span>}
        </div>
        <h3 className="m-0 text-lg leading-snug font-semibold text-fg">
          <Link href={courseHref(course.id)} className="hover:text-pos-hover">{course.title}</Link>
        </h3>
        <p className="m-0 line-clamp-3 text-sm leading-relaxed text-fg-2">{course.description}</p>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-muted">
          <li className="inline-flex items-center gap-1.5"><Layers size={14} aria-hidden="true" />{fmtInt(course.chapters)} chương</li>
          <li className="inline-flex items-center gap-1.5"><BookOpen size={14} aria-hidden="true" />{fmtInt(course.total_lessons)} bài</li>
          <li className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" />{fmtDuration(course.minutes)}</li>
        </ul>
        <div className="mt-auto flex flex-col gap-1.5 pt-1">
          <div className="flex min-h-4 items-baseline justify-between gap-2 text-xs text-fg-2">
            {status === "loading" ? (
              <Skeleton className="h-3 w-28" />
            ) : (
              <>
                <span>{ready ? `Đã học ${fmtInt(state.done)}/${fmtInt(course.total_lessons)} bài` : "Chưa tải được tiến độ"}</span>
                {ready && <span className="font-mono font-semibold text-fg">{fmtInt(percent(state.done, course.total_lessons))}%</span>}
              </>
            )}
          </div>
          <ProgressBar value={ready ? state.done : 0} total={course.total_lessons} label={`Tiến độ ${course.title}`} />
          <div className="grid grid-cols-2 gap-2 pt-3">
            {state.next && <Link href={lessonHref(course.id, state.next.id)} className={cx(primaryBtn, "px-3 whitespace-nowrap")}>{cta}</Link>}
            <Link href={courseHref(course.id)} className={cx(ghostBtn, "px-3 whitespace-nowrap")}>Xem mục lục</Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/** /khoa-hoc: thẻ Tiếp tục học, các khóa theo lộ trình (cơ bản trước), rồi các khóa sắp ra mắt. */
export function CourseCatalog({ courses }: { courses: CourseSummary[] }) {
  const ids = courses.map((c) => c.id);
  const progress = useCoursesProgress(ids);
  const status = useProgressStatus(ids);
  const states = courses.map((c, i) => courseState(c, progress[i]));
  return (
    <>
      <SetStatus kind="ok" text={`${courses.length} khóa học`} />
      <main className="flex w-full flex-col gap-6 tabular-nums sm:gap-8">
        {/* Tên trang đã ở tiêu đề chung (PageTitle): chỉ giữ h1 cho trình đọc màn hình và dòng mô tả */}
        <div className="flex flex-col gap-4">
          <h1 className="sr-only">Khóa học</h1>
          <p className="m-0 text-fg-2">Lộ trình đầu tư chứng khoán bài bản từ nền tảng đến thực chiến.</p>
          {status === "error" && <ProgressError onRetry={() => retryProgress(ids)} />}
          {status === "loading" && <Skeleton className="h-[405px] rounded-2xl sm:h-[234px]" />}
          {status === "ready" && <ResumeSpotlight courses={courses} states={states} />}
        </div>
        <section aria-labelledby="lo-trinh" className="flex flex-col gap-3">
          <h2 id="lo-trinh" className="m-0 text-lg font-semibold text-fg">Lộ trình học</h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 sm:gap-5 xl:grid-cols-3">
            {courses.map((c, i) => (
              <li key={c.id} className="flex min-w-0 flex-col"><CourseCard course={c} state={states[i]} status={status} /></li>
            ))}
          </ul>
        </section>
        <UpcomingCourses />
      </main>
    </>
  );
}
