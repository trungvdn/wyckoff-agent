import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseOverview } from "@/components/course/CourseOverview";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getCourse } from "@/lib/api";
import { COURSE_ID_RE } from "@/lib/market";

type Props = { params: Promise<{ course: string }> };

export const metadata: Metadata = { title: "Khóa học" };

/** /khoa-hoc/wyckoff: mục lục một khóa học. Tài liệu và slide do FastAPI đọc (wyckoff/course.py). */
export default async function CoursePage({ params }: Props) {
  const courseId = (await params).course;
  if (!COURSE_ID_RE.test(courseId)) notFound();
  const result = await getCourse(courseId).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : result.status === 404 ? "Không có khóa học này" : "Không tải được khóa học";
    return <ErrorPanel title={title} message={result.message} />;
  }
  if (!result.chapters.length) {
    return <ErrorPanel title="Chưa có tài liệu khóa học" message="Khóa học này chưa có tài liệu trên máy chủ." status="Chưa có tài liệu" />;
  }
  return <CourseOverview outline={result} />;
}
