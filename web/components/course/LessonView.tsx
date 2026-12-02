"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, cx } from "@/components/ui/Card";
import { courseHasSlides, recordProgress, useCourseProgress } from "@/lib/course";
import { COURSE_HREF, chapterQuizHref, chapterQuizKey, courseHref, lessonHref } from "@/lib/market";
import type { CourseLesson, LessonRef } from "@/lib/types";
import { LessonReading } from "./LessonReading";
import { LessonVideo } from "./LessonVideo";
import { PracticeCard } from "./PracticeCard";
import { PracticeView } from "./PracticeView";
import { QuizView } from "./QuizView";
import { chapterIcon } from "./chapterIcons";
import { SlideView, type SlideCover } from "./SlideView";

type Tab = "slides" | "video" | "reading" | "quiz" | "practice";

const label = (x: LessonRef) => (x.number ? `${x.number} ${x.title}` : x.title);

function NavButton({ onClick, disabled, children, name }: { onClick: () => void; disabled: boolean; children: string; name: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={name}
      className="grid size-11 flex-none cursor-pointer place-items-center rounded-lg border border-line-strong text-lg text-fg transition-colors hover:enabled:border-muted disabled:cursor-default disabled:text-faint"
    >
      {children}
    </button>
  );
}

function LessonLink({ courseId, to, dir }: { courseId: string; to: LessonRef | null; dir: "prev" | "next" }) {
  if (!to) return <span />;
  return (
    <Link
      href={lessonHref(courseId, to.id)}
      className={cx("flex min-h-11 min-w-0 flex-col justify-center rounded-lg border border-line px-4 py-2 transition-colors hover:border-muted", dir === "next" && "items-end text-right")}
    >
      <span className="text-xs text-muted">{dir === "prev" ? "← Bài trước" : "Bài sau →"}</span>
      <span className="max-w-full truncate text-sm font-medium text-fg">{label(to)}</span>
    </Link>
  );
}

/**
 * Một bài học: trình chiếu slide (phím ← →), tab Video khi đã dựng (#37), tab Bài đọc hiện nguyên văn, tab Quiz khi bài có quiz (#45).
 * Khóa không có slide (`courseHasSlides`, Nhập môn) không có tab Slide, mở sẵn tab Video. Bài khóa Cơ bản có hình ở trang
 * Phân tích cơ bản có thêm tab Thực hành: câu hỏi sinh từ số liệu thật (#100 giai đoạn 3).
 */
export function LessonView({ lesson }: { lesson: CourseLesson }) {
  const courseId = lesson.course.id;
  const showSlides = courseHasSlides(courseId);
  const [tab, setTab] = useState<Tab>(showSlides ? "slides" : lesson.video ? "video" : "reading");
  const [index, setIndex] = useState(0);
  const progress = useCourseProgress(courseId);
  const total = lesson.slides.length;
  const slide = lesson.slides[index];
  const quizResult = progress.quiz[lesson.id];
  const practiceResult = progress.practice[lesson.id];
  const chapterResult = progress.quiz[chapterQuizKey(lesson.chapter.number)];
  const isCover = index === 0 && slide.kind === "title";
  const cover: SlideCover = {
    badge: `Chương ${lesson.chapter.number} · ${lesson.number ? `Bài ${lesson.number}` : `Part ${lesson.part.number}`}`,
    summary: lesson.summary,
    icon: chapterIcon(courseId, lesson.chapter.number),
  };

  const go = useCallback(
    (to: number) => {
      const next = Math.min(Math.max(to, 0), total - 1);
      setIndex(next);
      recordProgress(courseId, lesson.id, next, next === total - 1);
    },
    [courseId, lesson.id, total],
  );

  // Mở bài là ghi nhận "đang học"; bài chỉ có một slide thì coi như đã xem hết
  useEffect(() => recordProgress(courseId, lesson.id, 0, total <= 1), [courseId, lesson.id, total]);

  useEffect(() => {
    if (tab !== "slides") return;
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(index + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(total - 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, index, total, go]);

  const tabClass = (on: boolean) =>
    cx("h-11 cursor-pointer rounded-lg border px-4 text-sm font-medium transition-colors", on ? "border-pos bg-pos font-semibold text-on-pos" : "border-line-strong bg-surface text-fg hover:border-muted");

  return (
    <>
      <SetStatus kind="ok" text={!showSlides ? (lesson.video ? "Có video bài giảng" : "Bài đọc") : lesson.source === "llm" ? "Slide do AI soạn" : "Slide theo mẫu"} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1">
            <nav aria-label="Vị trí" className="text-[13px] text-muted">
              <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
              {" / "}
              <Link href={courseHref(courseId)} className="hover:text-fg">{lesson.course.title}</Link>
              {" / "}Chương {lesson.chapter.number}: {lesson.chapter.title}
              {lesson.part.number && <>{" / "}Part {lesson.part.number}</>}
            </nav>
            <h1 className="m-0 mt-1 text-xl font-semibold text-fg sm:text-2xl">{label(lesson)}</h1>
          </div>
          <div role="tablist" aria-label="Cách xem" className="flex gap-2">
            {showSlides && (
              <button type="button" role="tab" aria-selected={tab === "slides"} onClick={() => setTab("slides")} className={tabClass(tab === "slides")}>Slide</button>
            )}
            {lesson.video && (
              <button type="button" role="tab" aria-selected={tab === "video"} onClick={() => setTab("video")} className={tabClass(tab === "video")}>Video</button>
            )}
            <button type="button" role="tab" aria-selected={tab === "reading"} onClick={() => setTab("reading")} className={tabClass(tab === "reading")}>Bài đọc</button>
            {lesson.quiz > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "quiz"}
                aria-label={quizResult ? `Quiz, cao nhất đúng ${quizResult.best}/${quizResult.total} câu` : undefined}
                onClick={() => setTab("quiz")}
                className={tabClass(tab === "quiz")}
              >
                Quiz
                {quizResult && <span aria-hidden="true" className="ml-1.5 font-mono text-xs tabular-nums opacity-80">{quizResult.best}/{quizResult.total}</span>}
              </button>
            )}
            {lesson.practice && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "practice"}
                aria-label={practiceResult?.passed ? "Thực hành, đã đạt" : undefined}
                onClick={() => setTab("practice")}
                className={tabClass(tab === "practice")}
              >
                Thực hành
                {practiceResult?.passed && <span aria-hidden="true" className="ml-1.5 text-xs opacity-80">✓</span>}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="Các bài trong phần này" className="max-wide:hidden">
            <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
              {lesson.siblings.map((x) => (
                <li key={x.id}>
                  <Link
                    href={lessonHref(courseId, x.id)}
                    aria-current={x.id === lesson.id ? "page" : undefined}
                    className={cx(
                      "flex items-start gap-2 rounded-lg px-3 py-2 text-[13px] leading-snug transition-colors",
                      x.id === lesson.id ? "bg-pos-soft font-semibold text-pos-hover" : "text-fg-2 hover:bg-raised hover:text-fg",
                    )}
                  >
                    {/* Đã học: dấu tích xanh; bài đang mở chưa học xong: chấm xanh; còn lại để trống cho thẳng cột */}
                    <span aria-hidden="true" className="mt-px flex h-[1lh] w-3 flex-none items-center justify-center">
                      {progress.done.includes(x.id) ? (
                        <span className="text-pos">✓</span>
                      ) : x.id === lesson.id ? (
                        <span className="size-2 rounded-full bg-pos" />
                      ) : null}
                    </span>
                    <span>{label(x)}{progress.done.includes(x.id) && <span className="sr-only"> (đã học)</span>}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </nav>

          {tab === "slides" ? (
            <div className="flex min-w-0 flex-col gap-3">
              <Card aria-roledescription="slide" aria-label={`Slide ${index + 1} trên ${total}`} className={cx("min-h-[300px] gap-0 overflow-y-auto p-5 sm:aspect-video sm:p-9", isCover && "border-pos/30 bg-linear-to-br from-pos/10 via-surface to-surface")}>
                <SlideView slide={slide} cover={isCover ? cover : undefined} cards />
              </Card>
              <div className="flex items-center gap-3">
                <NavButton onClick={() => go(index - 1)} disabled={index === 0} name="Slide trước">←</NavButton>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <div className="h-full rounded-full bg-pos transition-[width] duration-150" style={{ width: `${((index + 1) / total) * 100}%` }} />
                </div>
                <span aria-live="polite" className="min-w-14 text-center font-mono text-[13px] text-muted tabular-nums">{index + 1} / {total}</span>
                <NavButton onClick={() => go(index + 1)} disabled={index === total - 1} name="Slide sau">→</NavButton>
              </div>
              {slide.notes && (
                <div className="rounded-lg border border-line bg-sunken px-4 py-3">
                  <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Lời giảng</p>
                  <p className="m-0 mt-1.5 leading-relaxed text-fg-2">{slide.notes}</p>
                </div>
              )}
              <p className={cx("m-0 text-[13px] text-muted", lesson.quiz === 0 && "max-sm:hidden")}>
                <span className="max-sm:hidden">Dùng phím <kbd className="font-mono">←</kbd> <kbd className="font-mono">→</kbd> để chuyển slide</span>
                {lesson.quiz > 0 && <><span className="max-sm:hidden"> · </span>Chuyển sang tab Quiz để làm bài kiểm tra.</>}
              </p>
            </div>
          ) : tab === "video" && lesson.video ? (
            <LessonVideo lesson={lesson} video={lesson.video} onFinished={() => go(total - 1)} />
          ) : tab === "reading" ? (
            <Card className="min-w-0 sm:p-8"><LessonReading markdown={lesson.markdown} /></Card>
          ) : tab === "practice" && lesson.practice ? (
            <PracticeView courseId={courseId} lessonId={lesson.id} practice={lesson.practice} />
          ) : (
            <QuizView courseId={courseId} lessonId={lesson.id} />
          )}
        </div>

        {lesson.practice && tab !== "practice" && (
          <PracticeCard
            lessonId={lesson.id}
            practice={lesson.practice}
            onQuiz={() => {
              setTab("practice");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {lesson.chapter.last && lesson.chapter.quiz > 0 && (
          <Card className="gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="m-0 font-semibold text-fg">Hết chương {lesson.chapter.number}: kiểm tra cuối chương</p>
              <p className="m-0 text-[13px] text-muted">
                {lesson.chapter.quiz} câu ôn lại các bài trong chương
                {chapterResult && ` · cao nhất đúng ${chapterResult.best}/${chapterResult.total} câu`}
              </p>
            </div>
            <Link href={chapterQuizHref(courseId, lesson.chapter.number)} className="flex min-h-11 flex-none items-center justify-center rounded-lg border border-line-strong px-[18px] py-2 text-sm font-semibold text-fg transition-colors hover:border-muted">
              {chapterResult ? "Làm lại bài kiểm tra" : "Làm bài kiểm tra"}
            </Link>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-3">
          <LessonLink courseId={courseId} to={lesson.prev} dir="prev" />
          <LessonLink courseId={courseId} to={lesson.next} dir="next" />
        </div>
      </main>
    </>
  );
}
