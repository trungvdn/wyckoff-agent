import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExerciseList } from "@/components/course/ExerciseList";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getExercises } from "@/lib/api";
import { COURSE_ID_RE } from "@/lib/market";

type Props = { params: Promise<{ course: string }> };

export const metadata: Metadata = { title: "Bài tập" };

/** /khoa-hoc/wyckoff/bai-tap: danh sách đề đánh dấu sự kiện, chia bộ tích lũy và phân phối (wyckoff/exercises.py). */
export default async function ExercisesPage({ params }: Props) {
  const courseId = (await params).course;
  if (!COURSE_ID_RE.test(courseId)) notFound();
  const result = await getExercises(courseId).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  // Cần gói dịch vụ (#36): báo gói nào mở được, không chuyển trang
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : result.status === 404 ? "Khóa này chưa có bài tập" : "Không tải được bài tập";
    return <ErrorPanel title={title} message={result.message} />;
  }
  if (!result.exercises.length) {
    return <ErrorPanel title="Chưa có bài tập" message="Máy chủ chưa có đề bài tập. Dựng đề bằng `python scripts/build_exercises.py`." status="Chưa có bài tập" />;
  }
  return <ExerciseList courseId={courseId} courseTitle={result.course.title} sets={result.sets} items={result.exercises} />;
}
