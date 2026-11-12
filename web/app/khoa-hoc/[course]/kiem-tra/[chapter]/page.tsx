import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChapterQuizView } from "@/components/course/ChapterQuizView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getChapterQuiz } from "@/lib/api";
import { CHAPTER_RE, COURSE_ID_RE } from "@/lib/market";

type Props = { params: Promise<{ course: string; chapter: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = (await params).chapter;
  return CHAPTER_RE.test(n) ? { title: `Kiểm tra chương ${n}` } : {};
}

/** /khoa-hoc/wyckoff/kiem-tra/1: bài kiểm tra cuối chương (data/course/quiz/chuong-N.json). */
export default async function ChapterQuizPage({ params }: Props) {
  const { course, chapter } = await params;
  if (!COURSE_ID_RE.test(course) || !CHAPTER_RE.test(chapter)) notFound();
  const result = await getChapterQuiz(course, Number(chapter)).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : result.status === 404 ? "Chương này chưa có bài kiểm tra" : "Không tải được bài kiểm tra";
    return <ErrorPanel title={title} message={result.message} />;
  }
  // key: đổi chương -> làm bài từ đầu
  return <ChapterQuizView key={`${course}-${result.chapter.number}`} quiz={result} />;
}
