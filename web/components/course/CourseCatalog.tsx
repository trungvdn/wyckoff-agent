"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { useCoursesProgress, type CourseProgress } from "@/lib/course";
import { fmtDuration, fmtInt } from "@/lib/format";
import { courseHref, lessonHref } from "@/lib/market";
import type { CourseSummary, CourseSummaryLesson } from "@/lib/types";
import { CourseCover, type CoverKind } from "./CourseCovers";

/** Khóa đang biên soạn: chỉ hiện thẻ "Sắp ra mắt", chưa có mục lục hay bài học. */
const COMING_SOON: { id: CoverKind; title: string; description: string }[] = [
  {
    id: "co-ban",
    title: "Phân tích cơ bản doanh nghiệp",
    description: "Đọc báo cáo tài chính, doanh thu, lợi nhuận, dòng tiền, các chỉ số định giá P/E, P/B, ROE và cách so sánh doanh nghiệp cùng ngành.",
  },
  {
    id: "ky-thuat",
    title: "Phân tích kỹ thuật",
    description: "Xu hướng, hỗ trợ và kháng cự, mô hình giá, đường trung bình, RSI, MACD và cách kết hợp chỉ báo với khối lượng.",
  },
  {
    id: "rui-ro",
    title: "Quản trị rủi ro & Tâm lý giao dịch",
    description: "Cách đi vốn, tính khối lượng lệnh, đặt điểm cắt lỗ chuẩn xác và kiểm soát tâm lý FOMO, hoảng loạn khi giao dịch.",
  },
  {
    id: "dong-tien",
    title: "Dòng tiền lớn & Vĩ mô Việt Nam",
    description: "Đọc vị hành vi khối ngoại, tự doanh, sóng ngành và tác động của lãi suất, tỷ giá, chính sách tiền tệ lên thị trường Việt Nam.",
  },
];

const LEVEL: Record<CourseSummary["level"], { label: string; className: string }> = {
  basic: { label: "Cơ bản · Đề xuất học trước", className: "bg-pos-soft text-pos-hover" },
  advanced: { label: "Chuyên sâu", className: "bg-event-soft text-event" },
};

interface CourseState {
  done: number;
  pct: number;
  /** Bài mở gần nhất, còn trong tài liệu */
  last: CourseSummaryLesson | null;
  /** Bài nút chính mở: bài đang học dở, không có thì bài đầu tiên chưa học */
  next: CourseSummaryLesson | null;
  finished: boolean;
}

function courseState(course: CourseSummary, progress: CourseProgress): CourseState {
  const done = new Set(progress.done);
  const count = course.lessons.filter((x) => done.has(x.id)).length;
  const last = course.lessons.find((x) => x.id === progress.last?.id) ?? null;
  const finished = course.total_lessons > 0 && count >= course.total_lessons;
  const next = last ?? course.lessons.find((x) => !done.has(x.id)) ?? course.lessons[0] ?? null;
  const pct = course.total_lessons ? Math.round((count / course.total_lessons) * 100) : 0;
  return { done: count, pct, last, next, finished };
}

const lessonLabel = (x: CourseSummaryLesson) => (x.number ? `Bài ${x.number} · ${x.title}` : x.title);
const chapterLabel = (x: CourseSummaryLesson) => `Chương ${x.chapter}${x.chapter_title ? ` · ${x.chapter_title}` : ""}`;

function ProgressBar({ pct, label }: { pct: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-pos transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

const btn = "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150";
const primaryBtn = cx(btn, "bg-pos text-on-pos hover:bg-pos-hover");
const ghostBtn = cx(btn, "border border-line-strong text-fg hover:border-pos/60 hover:text-pos-hover");

/** Banner ngay dưới tiêu đề: bài đang học dở gần nhất; chưa học bài nào thì mời bắt đầu khóa đầu lộ trình. */
function ContinueBanner({ courses, states }: { courses: CourseSummary[]; states: CourseState[] }) {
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
    <section
      aria-label={started ? "Tiếp tục học" : "Bắt đầu học"}
      className="flex flex-col gap-4 rounded-xl border border-pos/30 bg-sunken p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="m-0 text-xs font-semibold tracking-wide text-pos uppercase">{started ? "Tiếp tục học" : "Bắt đầu lộ trình"}</p>
        <p className="m-0 text-[13px] text-muted">
          {course.title} · {chapterLabel(lesson)}
        </p>
        <h2 className="m-0 truncate text-base font-semibold text-fg sm:text-lg">{lessonLabel(lesson)}</h2>
        <div className="mt-1 flex items-center gap-3">
          <div className="min-w-0 flex-1 sm:w-80 sm:flex-none"><ProgressBar pct={s.pct} label={`Tiến độ ${course.title}`} /></div>
          <span className="text-xs whitespace-nowrap text-muted tabular-nums">
            {fmtInt(s.done)}/{fmtInt(course.total_lessons)} bài · {fmtInt(s.pct)}%
          </span>
        </div>
      </div>
      <Link href={lessonHref(course.id, lesson.id)} className={cx(primaryBtn, "self-start sm:self-auto")}>
        {started ? "Tiếp tục bài học →" : "Bắt đầu bài đầu tiên →"}
      </Link>
    </section>
  );
}

/** Khung chung của thẻ: ảnh bìa, nhãn cấp độ, nội dung, hàng nút ở đáy. */
function CardShell({ cover, badge, muted, children }: { cover: ReactNode; badge: ReactNode; muted?: boolean; children: ReactNode }) {
  return (
    <article
      className={cx(
        "flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-surface transition-all duration-200",
        muted ? "border-line" : "border-line hover:-translate-y-0.5 hover:border-pos/50 hover:shadow-lg hover:shadow-pos/5",
      )}
    >
      <div className={cx("relative flex aspect-[16/9] items-center overflow-hidden bg-range px-6 pt-10 pb-3", muted && "opacity-50 grayscale")}>
        {cover}
        <div className="absolute top-3 left-3">{badge}</div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">{children}</div>
    </article>
  );
}

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cx("inline-block rounded-md px-2 py-1 text-xs font-semibold shadow-sm", className)}>{children}</span>;
}

function CourseCard({ course, state }: { course: CourseSummary; state: CourseState }) {
  const level = LEVEL[course.level] ?? LEVEL.advanced;
  const cta = state.finished ? "Ôn lại →" : state.last ? "Tiếp tục học →" : "Bắt đầu học →";
  return (
    <CardShell cover={<CourseCover kind={course.id} />} badge={<Badge className={level.className}>{level.label}</Badge>}>
      <h2 className="m-0 text-lg leading-snug font-semibold text-fg">
        <Link href={courseHref(course.id)} className="hover:text-pos-hover">{course.title}</Link>
      </h2>
      <p className="m-0 text-[13px] text-muted tabular-nums">
        {fmtInt(course.chapters)} chương · {fmtInt(course.total_lessons)} bài · {fmtDuration(course.minutes)}
      </p>
      <p className="m-0 line-clamp-3 text-sm leading-relaxed text-fg-2">{course.description}</p>
      <div className="mt-auto flex flex-col gap-1.5 pt-3">
        <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
          <span className="text-fg-2">
            Đã học {fmtInt(state.done)}/{fmtInt(course.total_lessons)} bài · {fmtInt(state.pct)}%
          </span>
          {state.finished && <span className="font-semibold text-pos">Đã học xong</span>}
        </div>
        <ProgressBar pct={state.pct} label={`Tiến độ ${course.title}`} />
        <div className="flex flex-nowrap gap-2 pt-3 [&>a]:px-3 xl:[&>a]:px-4">
          {state.next && <Link href={lessonHref(course.id, state.next.id)} className={primaryBtn}>{cta}</Link>}
          <Link href={courseHref(course.id)} className={ghostBtn}>Xem mục lục</Link>
        </div>
      </div>
    </CardShell>
  );
}

function ComingSoonCard({ item }: { item: (typeof COMING_SOON)[number] }) {
  return (
    <CardShell muted cover={<CourseCover kind={item.id} />} badge={<Badge className="bg-raised text-fg-2">Sắp ra mắt</Badge>}>
      <h2 className="m-0 text-lg leading-snug font-semibold text-fg-2">{item.title}</h2>
      <p className="m-0 text-[13px] text-muted">Đang biên soạn</p>
      <p className="m-0 line-clamp-3 text-sm leading-relaxed text-muted">{item.description}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <span aria-disabled="true" className={cx(btn, "cursor-not-allowed border border-dashed border-line-strong text-faint")}>Sắp ra mắt</span>
      </div>
    </CardShell>
  );
}

/** /khoa-hoc: banner Tiếp tục học, các khóa theo lộ trình (cơ bản trước), rồi các khóa sắp ra mắt. */
export function CourseCatalog({ courses }: { courses: CourseSummary[] }) {
  const progress = useCoursesProgress(courses.map((c) => c.id));
  const states = courses.map((c, i) => courseState(c, progress[i]));
  return (
    <>
      <SetStatus kind="ok" text={`${courses.length} khóa học`} />
      <main className="mx-auto flex w-full max-w-[1380px] flex-col gap-5 sm:gap-6">
        <div>
          <h1 className="m-0 text-2xl font-semibold text-fg">Khóa học</h1>
          <p className="m-0 mt-1 text-fg-2">Lộ trình đầu tư chứng khoán bài bản từ nền tảng đến thực chiến.</p>
        </div>
        <ContinueBanner courses={courses} states={states} />
        <ul className="m-0 grid list-none grid-cols-1 gap-6 p-0 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((c, i) => (
            <li key={c.id} className="flex min-w-0 flex-col"><CourseCard course={c} state={states[i]} /></li>
          ))}
          {COMING_SOON.map((c) => (
            <li key={c.id} className="flex min-w-0 flex-col"><ComingSoonCard item={c} /></li>
          ))}
        </ul>
      </main>
    </>
  );
}
