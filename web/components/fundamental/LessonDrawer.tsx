"use client";

// Nối trang Phân tích cơ bản với khóa Cơ bản (#100 giai đoạn 2, docs/financials.md#nối-với-khóa-học):
// - `ChartLesson`: nhãn bài học ở góc mỗi thẻ (bảng hình -> bài do `/api/courses/co-ban/links` trả, nhóm `charts`);
// - `LessonChip`: cùng kiểu nhãn cho bài do server chọn theo số liệu (Nhận xét nhanh, mẫu hình dòng tiền, dấu hiệu);
// - `LessonDrawer`: ngăn bên đọc bài ngay trên trang. Bài đang mở ghi ở `?bai=` nên nút Back đóng ngăn, link gửi đi mở
//   đúng bài. Mở bài ghi "đang học" như mở trang bài học.
import { BookOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LessonReading } from "@/components/course/LessonReading";
import { cx } from "@/components/ui/Card";
import { getLesson } from "@/lib/api";
import { FUNDAMENTAL_COURSE, recordProgress, useCourseLinks } from "@/lib/course";
import { lessonHref } from "@/lib/market";
import type { CourseLesson } from "@/lib/types";

const LESSON_PARAM = "bai";
const LESSON_ID = /^\d+-\d+$/;

/** "2-3" -> "Bài 2.3" */
export const lessonNumber = (id: string) => `Bài ${id.replace("-", ".")}`;

/** Ngăn được mở bằng nhãn trong phiên trang này (có mục lịch sử để Back); mở thẳng từ link thì đóng bằng thay URL. */
let pushedHere = false;

function useLessonParam() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get(LESSON_PARAM);
  const id = raw && LESSON_ID.test(raw) ? raw : null;
  const open = useCallback((lesson: string) => {
    const q = new URLSearchParams(params.toString());
    q.set(LESSON_PARAM, lesson);
    if (id) router.replace(`${pathname}?${q}`, { scroll: false });   // đổi bài khi ngăn đang mở: không chồng lịch sử
    else {
      pushedHere = true;
      router.push(`${pathname}?${q}`, { scroll: false });
    }
  }, [router, pathname, params, id]);
  const close = useCallback(() => {
    if (pushedHere) {
      pushedHere = false;
      router.back();
      return;
    }
    const q = new URLSearchParams(params.toString());
    q.delete(LESSON_PARAM);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [router, pathname, params]);
  return { id, open, close };
}

/** Nhãn bài học: "Bài 2.3", bấm mở ngăn bên. Mặc định là liên kết chữ nhỏ, không nền (góc thẻ biểu đồ, giảm nhiễu; tên bài ở
 *  tooltip); `full` thêm khung nhẹ và tên bài (Nhận xét nhanh, dấu hiệu). */
export function LessonChip({ id, title, full = false }: {
  id: string;
  title?: string;
  /** Hiện tên bài (dòng riêng như Nhận xét nhanh); mặc định chỉ số bài, tên ở tooltip */
  full?: boolean;
}) {
  const { open } = useLessonParam();
  return (
    <button
      type="button"
      onClick={() => open(id)}
      aria-haspopup="dialog"
      aria-label={`Mở ${lessonNumber(id)}${title ? ` ${title}` : ""} trong ngăn bên`}
      title={title ? `Bài học: ${title}` : undefined}
      className={cx(
        "inline-flex h-7 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-pos",
        full ? "border border-line bg-sunken text-fg-2 hover:border-pos/50 hover:text-fg" : "-mx-1.5 text-muted hover:bg-pos-soft hover:text-pos",
      )}
    >
      <BookOpen aria-hidden="true" className={cx("size-3.5 flex-none", full && "text-pos")} />
      <span className="flex-none">{lessonNumber(id)}</span>
      {title && full && <span className="truncate font-normal text-fg-2">{title}</span>}
    </button>
  );
}

/** Nhãn bài học của một thẻ theo id thẻ; bài chưa có trên máy chủ thì không hiện. */
export function ChartLesson({ chart }: { chart: string }) {
  const ref = useCourseLinks(FUNDAMENTAL_COURSE)?.charts?.[chart];
  return ref ? <LessonChip id={ref.id} title={ref.title} /> : null;
}

/** Bài đã tải trong phiên trang: mở lại không hỏi API. */
const cache = new Map<string, CourseLesson>();

export function LessonDrawer() {
  const { id, close } = useLessonParam();
  if (!id) return null;
  return <Drawer key={id} id={id} onClose={close} />;
}

function Drawer({ id, onClose }: { id: string; onClose: () => void }) {
  const [lesson, setLesson] = useState<CourseLesson | null>(() => cache.get(id) ?? null);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (cache.has(id)) return;
    let live = true;
    getLesson(FUNDAMENTAL_COURSE, id)
      .then((x) => { cache.set(id, x); if (live) setLesson(x); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : "Không tải được bài học."); });
    return () => { live = false; };
  }, [id]);

  // Mở bài là ghi nhận "đang học", như trang bài học (LessonView)
  useEffect(() => {
    if (lesson) recordProgress(FUNDAMENTAL_COURSE, lesson.id, 0, lesson.slides.length <= 1);
  }, [lesson]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Đóng bài học" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-drawer-title"
        className={cx(
          "absolute flex flex-col border-line-strong bg-surface shadow-2xl",
          "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl border-t pb-[env(safe-area-inset-bottom)]",
          "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[min(560px,92vw)] sm:rounded-none sm:border-t-0 sm:border-l sm:pb-0",
        )}
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-xs text-muted">
              {lesson ? `${lesson.course.title} · Chương ${lesson.chapter.number}: ${lesson.chapter.title}` : "Khóa Phân tích cơ bản doanh nghiệp"}
            </span>
            <h2 id="lesson-drawer-title" className="m-0 text-base font-semibold text-fg sm:text-lg">
              {lessonNumber(id)}{lesson ? ` ${lesson.title}` : ""}
            </h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Đóng bài học"
            className="grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {error ? (
            <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>
          ) : lesson ? (
            <LessonReading markdown={lesson.markdown} />
          ) : (
            <div aria-busy="true" className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-5 animate-pulse rounded bg-sunken" style={{ width: `${90 - i * 12}%` }} />)}
            </div>
          )}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6">
          <span className="text-xs text-muted">
            {lesson && (lesson.video || lesson.quiz > 0)
              ? `Trang bài học có ${[lesson.video && "video", lesson.quiz > 0 && `quiz ${lesson.quiz} câu`].filter(Boolean).join(" và ")}.`
              : "Đọc xong, quay lại hình để đối chiếu với số liệu thật."}
          </span>
          <Link href={lessonHref(FUNDAMENTAL_COURSE, id)}
            className="flex min-h-11 items-center rounded-lg border border-line-strong px-4 text-sm font-semibold text-fg transition-colors hover:border-muted">
            Mở trang bài học →
          </Link>
        </footer>
      </div>
    </div>
  );
}
