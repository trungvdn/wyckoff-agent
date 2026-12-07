import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonView } from "@/components/course/LessonView";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getCourse, getLesson } from "@/lib/api";
import { COURSE_ID_RE, LESSON_ID_RE } from "@/lib/market";

type Props = { params: Promise<{ course: string; lesson: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).lesson;
  return LESSON_ID_RE.test(id) ? { title: `Bài ${id.replace("-", ".")}` } : {};
}

/** /khoa-hoc/wyckoff/5-24: một bài học; mục lục chỉ để dựng danh mục chương bên trái, lỗi thì bỏ qua. */
export default async function LessonPage({ params }: Props) {
  const { course, lesson: id } = await params;
  if (!COURSE_ID_RE.test(course) || !LESSON_ID_RE.test(id)) notFound();
  const [result, outline] = await Promise.all([
    getLesson(course, id).catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err; // lỗi không lường trước -> error.tsx
    }),
    getCourse(course).catch(() => null),
  ]);
  // Cần gói dịch vụ (#36): báo gói nào mở được, không chuyển trang
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : result.status === 404 ? "Không có bài học này" : "Không tải được bài học";
    return <ErrorPanel title={title} message={result.message} />;
  }
  // key: đổi bài -> về slide đầu và tab Slide
  const parts = outline?.chapters
    .find((c) => c.number === result.chapter.number)
    ?.parts.map((p) => ({ number: p.number, title: p.title, lessons: p.lessons.map(({ id, number, title }) => ({ id, number, title })) }));
  return <LessonView key={`${course}-${result.id}`} lesson={result} parts={parts} />;
}
