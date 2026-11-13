import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExerciseView } from "@/components/course/ExerciseView";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getExercise } from "@/lib/api";
import { COURSE_ID_RE, EXERCISE_ID_RE } from "@/lib/market";

type Props = { params: Promise<{ course: string; exercise: string }> };

export const metadata: Metadata = { title: "Bài tập" };

/** /khoa-hoc/wyckoff/bai-tap/<mã đề>: đánh dấu sự kiện trên biểu đồ đã ẩn mã và ngày, nộp để so với engine. */
export default async function ExercisePage({ params }: Props) {
  const { course, exercise: id } = await params;
  if (!COURSE_ID_RE.test(course) || !EXERCISE_ID_RE.test(id)) notFound();
  const result = await getExercise(course, id).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  // Cần gói dịch vụ (#36): báo gói nào mở được, không chuyển trang
  if (result instanceof ApiError && result.code === PLAN_REQUIRED) return <PlanRequired message={result.message} />;
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : result.status === 404 ? "Không có bài tập này" : "Không tải được bài tập";
    return <ErrorPanel title={title} message={result.message} />;
  }
  // key: đổi đề -> xóa dấu và kết quả của đề trước
  return <ExerciseView key={result.id} courseId={course} exercise={result} />;
}
