// Trạng thái học của một khóa, tính từ tiến độ (wyckoff/course_progress.py): dùng chung cho trang danh sách và trang khóa.
import type { CourseProgress } from "@/lib/types";

interface LessonLike {
  id: string;
  number: string;
  title: string;
}

export interface CourseState<T extends LessonLike> {
  done: ReadonlySet<string>;
  /** Số bài đã học, chỉ tính bài còn trong tài liệu */
  count: number;
  started: boolean;
  finished: boolean;
  /** Bài nút chính mở: bài đang học dở, không có thì bài đầu tiên chưa học, học hết thì bài đầu */
  next: T | null;
  /** `next` là bài đã mở mà chưa xong, không phải bài kế tiếp chưa mở lần nào */
  resuming: boolean;
}

export function courseState<T extends LessonLike>(lessons: T[], progress: CourseProgress): CourseState<T> {
  const done = new Set(progress.done);
  const count = lessons.filter((x) => done.has(x.id)).length;
  const last = lessons.find((x) => x.id === progress.last?.id);
  const next = (last && !done.has(last.id) ? last : undefined) ?? lessons.find((x) => !done.has(x.id)) ?? lessons[0] ?? null;
  const resuming = next !== null && next === last && !done.has(next.id);
  return { done, count, started: count > 0 || last !== undefined, finished: lessons.length > 0 && count === lessons.length, next, resuming };
}

/** "Bài 2.4 Giá tham chiếu, giá trần và giá sàn"; đoạn mở đầu Part không có số thì chỉ có tên. */
export const lessonName = (x: LessonLike) => (x.number ? `Bài ${x.number} ${x.title}` : x.title);
/** Tên ngắn cho nút: "bài 2.4", đoạn mở đầu Part là "bài mở đầu". */
export const lessonShort = (x: LessonLike) => (x.number ? `bài ${x.number}` : "bài mở đầu");
