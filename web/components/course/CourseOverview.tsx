"use client";

import { ArrowRight, BookOpen, Check, CirclePlay } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import { LockIcon } from "@/components/billing/PlanRequired";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { courseHasSlides, DASHBOARD_COURSE, retryProgress, useCourseProgress, useProgressStatus } from "@/lib/course";
import { fmtDuration, fmtInt } from "@/lib/format";
import { COURSE_HREF, PAPER_BOARD_HREF, chapterAnchor, chapterQuizHref, chapterQuizKey, exercisesHref, lessonHref } from "@/lib/market";
import type { CourseOutline, CourseProgress, QuizResultSummary } from "@/lib/types";
import { courseState, lessonShort } from "./courseState";
import { LessonStrip } from "./LessonStrip";
import { ghostBtn, percent, primaryBtn, ProgressError } from "./parts";

type Chapter = CourseOutline["chapters"][number];
type Lesson = Chapter["parts"][number]["lessons"][number];

/** Khóa từ ngần này bài mới có dải bài: ít hơn thì cột to thành khối, danh sách chương đã đủ để nhìn cả khóa. */
const STRIP_MIN_LESSONS = 40;

const lessonsOf = (ch: Chapter) => ch.parts.flatMap((p) => p.lessons);

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Trạng thái quiz: số câu khi chưa làm, điểm cao nhất khi đã làm. */
function QuizNote({ questions, result }: { questions: number; result?: QuizResultSummary }) {
  if (!result) return <span>Quiz {fmtInt(questions)} câu</span>;
  return (
    <span className={result.best === result.total ? "text-pos-hover" : undefined}>
      Quiz {fmtInt(result.best)}/{fmtInt(result.total)}<span className="sr-only"> câu đúng (lần cao nhất)</span>
    </span>
  );
}

function LessonRow({ courseId, lesson, progress, current, ready }: { courseId: string; lesson: Lesson; progress: CourseProgress; current: boolean; ready: boolean }) {
  const learned = ready && progress.done.includes(lesson.id);
  const Icon = lesson.video ? CirclePlay : BookOpen;
  return (
    <li className="border-line not-first:border-t">
      <Link
        href={lessonHref(courseId, lesson.id)}
        aria-current={current ? "step" : undefined}
        className={cx("-mx-3 grid min-h-14 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-lg px-3 py-2.5 transition-colors sm:grid-cols-[1.5rem_2.5rem_minmax(0,1fr)_auto_4.5rem]",
          current ? "bg-pos-soft" : "hover:bg-raised")}
      >
        <span className={cx("grid size-[22px] place-items-center rounded-full border", learned ? "border-pos bg-pos text-on-pos" : current ? "border-[6px] border-event" : "border-field-line")}>
          {learned && <Check size={13} strokeWidth={3} aria-hidden="true" />}
          <span className="sr-only">{learned ? "Đã học" : current ? "Bài tiếp theo" : ""}</span>
        </span>
        <span className="hidden text-sm text-muted sm:block">{lesson.number}</span>
        <span className={cx("min-w-0 text-[15px] leading-snug text-fg", current && "font-semibold")}>
          {lesson.number && <span className="mr-2 text-sm font-normal text-muted sm:hidden">{lesson.number}</span>}{lesson.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[13px] text-muted max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2">
          <span className="inline-flex items-center gap-1.5"><Icon size={14} aria-hidden="true" />{lesson.video ? "Video" : courseHasSlides(courseId) ? `${fmtInt(lesson.slides)} thẻ` : "Bài đọc"}</span>
          {lesson.quiz > 0 && <QuizNote questions={lesson.quiz} result={progress.quiz[lesson.id]} />}
          {progress.practice[lesson.id]?.passed && <span className="text-pos-hover">Đạt thực hành</span>}
        </span>
        <span className="text-right text-sm whitespace-nowrap text-muted max-sm:col-start-3 max-sm:row-start-1">{fmtInt(lesson.minutes)} phút</span>
      </Link>
    </li>
  );
}

/** Danh mục chương: cột trái dính khi cuộn; màn hẹp là hàng ngang cuộn được, tự đưa chương đang chọn vào giữa. */
function ChapterRail({ outline, selected, done, ready }: { outline: CourseOutline; selected: number; done: ReadonlySet<string>; ready: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = ref.current;
    const el = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && el) list.scrollLeft = el.offsetLeft - (list.clientWidth - el.clientWidth) / 2;
  }, [selected]);

  /** Chọn chương tại chỗ: đổi địa chỉ để chia sẻ và quay lại được. Đang ở sâu trong chương cũ thì đưa về đầu chương mới. */
  function choose(e: MouseEvent<HTMLAnchorElement>, n: number) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(history.state, "", `#${chapterAnchor(n)}`);
    window.dispatchEvent(new Event("hashchange"));
    requestAnimationFrame(() => {
      const panel = document.getElementById(chapterAnchor(n));
      if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView();
    });
  }

  return (
    <nav aria-label="Chương" className="min-w-0 wide:sticky wide:top-28 wide:max-h-[calc(100dvh-8rem)] wide:overflow-y-auto wide:scroll-thin">
      <ol ref={ref} className="relative m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1.5 scroll-thin wide:flex-col wide:gap-0.5 wide:overflow-visible wide:pb-0">
        {outline.chapters.map((ch) => {
          const lessons = lessonsOf(ch);
          const n = lessons.filter((x) => done.has(x.id)).length;
          return (
            <li key={ch.number} className="flex-none">
              <a href={`#${chapterAnchor(ch.number)}`} onClick={(e) => choose(e, ch.number)} aria-current={ch.number === selected ? "true" : undefined}
                className={cx("flex min-h-12 items-center gap-2.5 rounded-lg px-3 py-2 text-sm leading-snug whitespace-nowrap text-fg transition-colors max-wide:border max-wide:border-line-strong wide:whitespace-normal",
                  ch.number === selected ? "bg-pos-soft font-semibold max-wide:border-pos/50" : "hover:bg-raised")}>
                <span className="w-4 flex-none text-[13px] font-normal text-muted">{fmtInt(ch.number)}</span>
                <span className="min-w-0 flex-1">{ch.title}</span>
                {ch.locked && <><LockIcon size={14} className="flex-none" /><span className="sr-only">Cần gói dịch vụ</span></>}
                <span className="flex-none text-[13px] font-normal text-muted">{ready ? `${fmtInt(n)}/` : ""}{fmtInt(lessons.length)}<span className="sr-only"> bài{ready ? " đã học" : ""}</span></span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ChapterPanel({ outline, chapter, progress, currentId, ready }: { outline: CourseOutline; chapter: Chapter; progress: CourseProgress; currentId?: string; ready: boolean }) {
  const lessons = lessonsOf(chapter);
  const result = progress.quiz[chapterQuizKey(chapter.number)];
  return (
    <section id={chapterAnchor(chapter.number)} aria-labelledby="ten-chuong" className="min-w-0 scroll-mt-32">
      <h2 id="ten-chuong" className="m-0 text-xl leading-tight font-semibold tracking-tight text-balance text-fg sm:text-2xl">
        <span className="sr-only">Chương {chapter.number}: </span>{chapter.title}
      </h2>
      {chapter.summary && <p className="m-0 mt-1.5 max-w-[66ch] text-sm leading-relaxed text-fg-2">{chapter.summary}</p>}
      <p className="m-0 mt-1 text-sm text-muted">{fmtInt(lessons.length)} bài, {fmtDuration(lessons.reduce((sum, x) => sum + x.minutes, 0))}</p>
      {chapter.locked && (
        // Gói hiện tại chưa mở chương này (#36): mục lục vẫn hiện để xem nội dung, mở bài thì báo cần gói
        <p className="m-0 mt-3 flex flex-wrap items-center gap-2 text-sm text-fg-2">
          <LockIcon size={14} />Gói hiện tại chưa mở chương này.<UpgradeLink />
        </p>
      )}
      {chapter.parts.map((p) => (
        <div key={p.number} className="mt-4">
          {chapter.parts.length > 1 && (
            <h3 className="m-0 pt-2 pb-1 text-sm font-semibold text-fg-2">
              {p.number ? `Part ${p.number}${p.title ? `: ${p.title}` : ""}` : "Các bài trong chương"}
            </h3>
          )}
          <ol className="m-0 list-none p-0">
            {p.lessons.map((x) => <LessonRow key={x.id} courseId={outline.id} lesson={x} progress={progress} current={x.id === currentId} ready={ready} />)}
          </ol>
        </div>
      ))}
      {chapter.quiz > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-xl border border-line bg-sunken px-5 py-4">
          <div>
            <h3 className="m-0 text-[15px] font-semibold text-fg">Kiểm tra cuối chương</h3>
            <p className="m-0 text-sm text-muted">{fmtInt(chapter.quiz)} câu{result ? `, cao nhất đúng ${fmtInt(result.best)}/${fmtInt(result.total)}` : ""}</p>
          </div>
          <Link href={chapterQuizHref(outline.id, chapter.number)} className={ghostBtn}>{result ? "Làm lại" : "Làm bài kiểm tra"}</Link>
        </div>
      )}
    </section>
  );
}

/** /khoa-hoc/<khóa>: tiến độ và nút học tiếp, dải bài của khóa, danh mục chương bên trái và các bài của chương đang chọn.
 * Chương chọn nằm trong địa chỉ (#chuong-N); không có thì mở chương đang học. Tiến độ đọc từ server (#45). */
export function CourseOverview({ outline }: { outline: CourseOutline }) {
  const progress = useCourseProgress(outline.id);
  const status = useProgressStatus([outline.id]);
  const ready = status === "ready";
  const inChapters = outline.chapters.flatMap((ch) => lessonsOf(ch).map((x) => ({ ...x, chapter: ch.number, video: x.video === true })));
  const state = courseState(inChapters, progress);
  const next = state.next;
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const chapter = outline.chapters.find((c) => hash === `#${chapterAnchor(c.number)}`)
    ?? outline.chapters.find((c) => c.number === next?.chapter) ?? outline.chapters[0];

  // Mở thẳng một chương (từ trang danh sách, trang kiểm tra): chương trong địa chỉ chỉ biết ở trình duyệt nên tự cuộn tới
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!/^chuong-\d+$/.test(id)) return;
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <SetStatus kind="ok" text={`${outline.total_lessons} bài`} />
      <main className="flex flex-col gap-8 tabular-nums sm:gap-10">
        {status === "error" && <ProgressError onRetry={() => retryProgress([outline.id])} />}
        <header className="grid gap-x-10 gap-y-6 wide:grid-cols-[minmax(0,1fr)_auto] wide:items-end">
          <div className="min-w-0">
            <Link href={COURSE_HREF} className="inline-flex min-h-11 items-center text-sm font-semibold text-pos-hover underline-offset-4 hover:underline">Tất cả khóa học</Link>
            <h1 className="m-0 mt-1 text-3xl leading-tight font-semibold tracking-tight text-balance text-fg sm:text-[42px]">{outline.title}</h1>
            <p className="m-0 mt-3 max-w-[66ch] text-base leading-relaxed text-fg-2">{outline.description}</p>
          </div>
          <div className="flex flex-col items-start gap-3 wide:items-end">
            <div className="wide:text-right">
              <p className="m-0 h-11 text-[42px] leading-none font-semibold tracking-tight text-fg">
                {status === "loading" ? <Skeleton className="h-10 w-24 wide:ml-auto" /> : ready ? `${fmtInt(percent(state.count, outline.total_lessons))}%` : "—"}
              </p>
              <p className="m-0 mt-1 text-sm text-muted">
                {ready ? `${fmtInt(state.count)}/${fmtInt(outline.total_lessons)} bài đã học` : status === "loading" ? "Đang tải tiến độ" : "Chưa tải được tiến độ"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 wide:justify-end">
              {/* Bài tập đánh dấu sự kiện chỉ có ở khóa Wyckoff (exercise_banks trong wyckoff/web/app.py) */}
              {outline.id === DASHBOARD_COURSE && <Link href={exercisesHref(outline.id)} className={ghostBtn}>Bài tập trên biểu đồ</Link>}
              {next && (status === "loading" ? <Skeleton className="h-11 w-44 rounded-lg" /> : (
                <Link href={lessonHref(outline.id, next.id)} className={cx(primaryBtn, "px-5")}>
                  {!ready ? "Vào học" : state.finished ? "Ôn lại" : state.started ? "Học tiếp" : "Bắt đầu"} {lessonShort(next)}<ArrowRight size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </header>

        {inChapters.length >= STRIP_MIN_LESSONS && <section aria-label="Dải bài của khóa">
          <LessonStrip courses={[{ id: outline.id, title: outline.title, lessons: inChapters, done: state.done }]} nextKey={next ? `${outline.id}/${next.id}` : null} ready={ready} />
        </section>}

        <div className="grid items-start gap-6 wide:grid-cols-[300px_minmax(0,1fr)] wide:gap-12">
          <ChapterRail outline={outline} selected={chapter.number} done={state.done} ready={ready} />
          <ChapterPanel outline={outline} chapter={chapter} progress={progress} currentId={ready ? next?.id : undefined} ready={ready} />
        </div>

        <section aria-labelledby="thuc-hanh" className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-line pt-6">
          <div className="min-w-0">
            <h2 id="thuc-hanh" className="m-0 text-lg font-semibold text-fg">Dùng thử bằng vốn ảo</h2>
            <p className="m-0 mt-1 max-w-[66ch] text-sm leading-relaxed text-fg-2">Đặt lệnh theo giá thị trường thật để quen phiên giao dịch, lô 100, bước giá và T+2. Không dùng tiền thật.</p>
          </div>
          <Link href={PAPER_BOARD_HREF} className={ghostBtn}>Mở Đầu tư giả lập<ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </main>
    </>
  );
}
