import type { Metadata } from "next";
import { CourseOverview } from "@/components/course/CourseOverview";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card } from "@/components/ui/Card";
import { ApiError, getCourse } from "@/lib/api";

export const metadata: Metadata = { title: "Khóa học" };

/** /khoa-hoc: mục lục khóa học Wyckoff. Tài liệu và slide do FastAPI đọc (wyckoff/course.py). */
export default async function CoursePage() {
  const result = await getCourse().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được khóa học";
    return <ErrorPanel title={title} message={result.message} />;
  }
  if (!result.chapters.length) {
    return (
      <>
        <SetStatus kind="ok" text="Chưa có tài liệu" />
        <Card className="items-center py-16 text-center">
          <p className="m-0 text-lg font-semibold">Chưa có tài liệu khóa học</p>
          <p className="m-0 max-w-xl leading-relaxed text-fg-2">
            Đặt các file <code className="font-mono text-fg">chapter-NN-ten.md</code> vào thư mục <code className="font-mono text-fg">docs/wyckoff</code> trên máy chủ rồi tải lại trang.
          </p>
        </Card>
      </>
    );
  }
  return <CourseOverview outline={result} />;
}
