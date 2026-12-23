"use client";

// Đầu trang /khoa-hoc: bài đang học dở (hoặc bài đầu lộ trình) bên trái, khung hình lấy từ chính video của bài bên phải.
import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { lessonVideoUrl } from "@/lib/api";
import { fmtClock, fmtInt } from "@/lib/format";
import { courseHref, lessonHref } from "@/lib/market";
import type { CourseSummary, CourseSummaryLesson } from "@/lib/types";
import { CourseCover } from "./CourseCovers";
import { lessonShort, type CourseState } from "./courseState";
import { ghostBtn, primaryBtn } from "./parts";

const grid = "grid items-center gap-6 wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] wide:gap-12";

/** Khung hình từ video của bài; bài chưa có video, hoặc không tải được (mất mạng, gói chưa mở) thì dùng hình bìa khóa. */
function Still({ courseId, lesson }: { courseId: string; lesson: CourseSummaryLesson }) {
  const [failed, setFailed] = useState(false);
  if (!lesson.video || failed) {
    return (
      <span className="absolute inset-0 grid place-items-center bg-linear-to-b from-sunken to-range/25 px-6">
        <span className="w-full max-w-xl"><CourseCover kind={courseId} /></span>
      </span>
    );
  }
  return (
    <video
      src={`${lessonVideoUrl(courseId, lesson.id, "mp4")}#t=${lesson.video.still}`}
      preload="metadata"
      muted
      playsInline
      tabIndex={-1}
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover"
    />
  );
}

/** `ready` sai là chưa tải được tiến độ: khóa nào chưa có số liệu thì không nói người học đã hay chưa học. */
export function ResumeHero({ course, state, fresh, ready }: { course: CourseSummary; state: CourseState<CourseSummaryLesson>; fresh: boolean; ready: boolean }) {
  const lesson = state.next;
  if (!lesson) return null;
  const from = course.lessons.indexOf(lesson);
  const after = course.lessons.filter((x, i) => i > from && !state.done.has(x.id)).slice(0, 2);
  const left = course.total_lessons - state.count;
  const known = ready || state.started;
  const kicker = !known ? "Theo thứ tự lộ trình" : fresh ? "Bắt đầu từ đây" : state.finished ? "Ôn lại từ đầu" : state.resuming ? "Bài đang học dở" : "Bài tiếp theo";
  const cta = !known ? "Vào học" : fresh ? "Học bài đầu tiên" : state.finished ? "Ôn lại" : "Học tiếp";
  const facts = [`${fmtInt(lesson.minutes)} phút`, lesson.quiz ? `quiz ${fmtInt(lesson.quiz)} câu` : ""].filter(Boolean).join(", ");
  return (
    <section aria-labelledby="bai-tiep" className={grid}>
      <div className="flex min-w-0 flex-col items-start gap-4 max-wide:order-2">
        <p className="m-0 text-sm text-muted">{kicker}</p>
        <h2 id="bai-tiep" className="m-0 text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-fg sm:text-4xl xl:text-[44px]">{lesson.title}</h2>
        <p className="m-0 text-sm leading-relaxed text-muted">
          {lesson.number ? `Bài ${lesson.number}, ` : ""}{lesson.chapter_title}, {facts}
          <br />
          {course.title}{known && !fresh && left > 0 ? `, còn ${fmtInt(left)} bài` : ""}
        </p>
        <div className="flex w-full flex-wrap gap-2.5">
          <Link href={lessonHref(course.id, lesson.id)} className={cx(primaryBtn, "px-5 max-sm:w-full")}>
            {cta}<ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href={courseHref(course.id)} className={cx(ghostBtn, "max-sm:w-full")}>Mục lục khóa</Link>
        </div>
        {after.length > 0 && (
          <div className="w-full border-t border-line pt-3">
            <p className="m-0 text-[13px] text-muted">Sau bài này</p>
            <ul className="m-0 list-none p-0">
              {after.map((x) => (
                <li key={x.id}>
                  <Link href={lessonHref(course.id, x.id)} className="flex min-h-11 items-center gap-3 py-1.5 text-sm text-fg hover:text-pos-hover">
                    <span className="w-9 flex-none text-muted">{x.number}</span>
                    <span className="min-w-0">{x.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {/* Cùng đích với nút chính: bỏ khỏi thứ tự Tab để không dừng hai lần, và không ngược thứ tự nhìn ở màn hẹp */}
      <Link href={lessonHref(course.id, lesson.id)} tabIndex={-1} aria-label={`Mở ${lessonShort(lesson)}: ${lesson.title}`} className="group relative block aspect-video overflow-hidden rounded-xl border border-line bg-sunken">
        <Still key={`${course.id}/${lesson.id}`} courseId={course.id} lesson={lesson} />
        <span className="absolute bottom-3 left-3 flex items-center gap-2.5 rounded-full border border-line-strong bg-surface py-1.5 pr-4 pl-1.5 text-sm font-medium text-fg sm:bottom-4 sm:left-4">
          <span className="grid size-9 place-items-center rounded-full bg-pos text-on-pos transition-colors group-hover:bg-pos-hover">
            {lesson.video ? <Play size={16} fill="currentColor" aria-hidden="true" className="ml-0.5" /> : <ArrowRight size={16} aria-hidden="true" />}
          </span>
          {lesson.video ? `Video ${fmtClock(lesson.video.duration)}` : "Mở bài học"}
        </span>
      </Link>
    </section>
  );
}

/** Giữ chỗ khi đang tải tiến độ: cùng bố cục, cùng tỉ lệ khung hình với bản thật. */
export function ResumeHeroSkeleton() {
  return (
    <div aria-hidden="true" className={grid}>
      <div className="flex w-full flex-col gap-4 max-wide:order-2">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-[68px] sm:h-20 xl:h-[98px]" />
        <Skeleton className="h-11 w-3/4" />
        <Skeleton className="h-[98px] sm:h-11 sm:w-72" />
        <Skeleton className="h-[121px]" />
      </div>
      <Skeleton className="aspect-video rounded-xl" />
    </div>
  );
}
