"use client";

import Link from "next/link";
import { SetStatus } from "@/components/layout/StatusContext";
import { useCourseProgress } from "@/lib/course";
import { courseHref } from "@/lib/market";
import type { CourseSummary } from "@/lib/types";
import { WyckoffSchematic } from "./WyckoffSchematic";

function CourseCard({ course }: { course: CourseSummary }) {
  const progress = useCourseProgress(course.id);
  const ids = new Set(course.lesson_ids);
  const done = progress.done.filter((id) => ids.has(id)).length;
  const state = done === 0 ? (progress.last ? "Đang học" : "Chưa học") : done >= course.total_lessons ? "Đã học xong" : `Đã học ${done}/${course.total_lessons} bài`;
  return (
    <Link
      href={courseHref(course.id)}
      className="group flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-2 transition-colors hover:border-muted"
    >
      {/* Ảnh bìa: sơ đồ Accumulation thay cho ảnh chụp, để không cần file ảnh riêng cho từng khóa */}
      <div className="flex aspect-[16/9] items-center overflow-hidden rounded-lg bg-range px-4">
        <WyckoffSchematic diagram="accumulation" highlight="" decorative />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-2 pb-2">
        <p className="m-0 flex items-center gap-2 text-[13px] text-fg-2">
          <span aria-hidden="true" className="grid size-5 flex-none place-items-center rounded border border-line-strong text-2xs font-bold text-pos">W</span>
          {course.provider}
        </p>
        <h2 className="m-0 text-base leading-snug font-semibold text-fg group-hover:text-pos-hover">{course.title}</h2>
        <p className="m-0 text-[13px] text-muted">
          {course.kind} · {course.chapters} chương · {course.total_lessons} bài
        </p>
        <p className="m-0 line-clamp-2 text-[13px] leading-relaxed text-fg-2">{course.description}</p>
        <p className="m-0 mt-auto pt-2">
          <span className="inline-block rounded-md bg-pos-soft px-2 py-1 text-xs font-semibold text-pos-hover">{state}</span>
        </p>
        <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-pos" style={{ width: `${course.total_lessons ? (done / course.total_lessons) * 100 : 0}%` }} />
        </div>
      </div>
    </Link>
  );
}

/** /khoa-hoc: mỗi khóa học một thẻ; bấm thẻ để mở mục lục của khóa. */
export function CourseCatalog({ courses }: { courses: CourseSummary[] }) {
  return (
    <>
      <SetStatus kind="ok" text={`${courses.length} khóa học`} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <div>
          <h1 className="m-0 text-2xl font-semibold text-fg">Khóa học</h1>
          <p className="m-0 mt-1 text-fg-2">Chọn một khóa để xem mục lục và học tiếp.</p>
        </div>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {courses.map((c) => (
            <li key={c.id} className="flex min-w-0"><CourseCard course={c} /></li>
          ))}
        </ul>
      </main>
    </>
  );
}
