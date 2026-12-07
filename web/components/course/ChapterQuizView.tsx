"use client";

import Link from "next/link";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { QuizView } from "@/components/course/QuizView";
import { COURSE_HREF, courseHref } from "@/lib/market";
import type { ChapterQuiz } from "@/lib/types";

/** /khoa-hoc/<khóa>/kiem-tra/<chương>: bài kiểm tra cuối chương, câu hỏi lấy từ nhiều bài trong chương. */
export function ChapterQuizView({ quiz }: { quiz: ChapterQuiz }) {
  const { course, chapter } = quiz;
  return (
    <>
      <SetStatus kind="ok" text={`${quiz.questions.length} câu`} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 tabular-nums sm:gap-5">
        <Card className="gap-2">
          <nav aria-label="Vị trí" className="text-[13px] text-muted">
            <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
            {" / "}
            <Link href={`${courseHref(course.id)}#chuong-${chapter.number}`} className="hover:text-fg">{course.title}</Link>
            {" / "}Chương {chapter.number}
          </nav>
          <h1 className="m-0 text-2xl font-semibold text-fg">Kiểm tra cuối chương {chapter.number}: {chapter.title}</h1>
          <p className="m-0 max-w-2xl leading-relaxed text-fg-2">
            Ôn lại {chapter.lessons} bài của chương. Câu hỏi và đáp án lấy nguyên từ nội dung bài học, không phải lời khuyên mua bán.
          </p>
        </Card>
        <QuizView
          courseId={course.id}
          chapter={chapter.number}
          initial={quiz}
          onward={{ href: `${courseHref(course.id)}#chuong-${chapter.number}`, label: "Về mục lục" }}
        />
      </main>
    </>
  );
}
