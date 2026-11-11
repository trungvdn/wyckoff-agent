"use client";

// Tiến độ học của từng khóa lưu ở localStorage của trình duyệt (giai đoạn 1 chỉ có một người dùng; #45 chuyển lên server).
import { useCallback, useMemo, useSyncExternalStore } from "react";

const key = (courseId: string) => `wyckoff.course.${courseId}.v1`;
const EMPTY = '{"done":[],"last":null}';

export interface CourseProgress {
  /** Mã các bài đã xem tới slide cuối */
  done: string[];
  /** Bài mở gần nhất và slide đang xem (tính từ 0) */
  last: { id: string; slide: number } | null;
}

const listeners = new Set<() => void>();

function read(courseId: string): string {
  try {
    return window.localStorage.getItem(key(courseId)) ?? EMPTY;
  } catch {
    return EMPTY; // trình duyệt chặn localStorage
  }
}

function parse(raw: string): CourseProgress {
  try {
    const v = JSON.parse(raw) as Partial<CourseProgress>;
    const done = Array.isArray(v.done) ? v.done.filter((x): x is string => typeof x === "string") : [];
    const last = v.last && typeof v.last.id === "string" && Number.isInteger(v.last.slide) ? { id: v.last.id, slide: v.last.slide } : null;
    return { done, last };
  } catch {
    return { done: [], last: null };
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Tiến độ của một khóa; trên server và lúc hydrate trả về tiến độ rỗng. */
export function useCourseProgress(courseId: string): CourseProgress {
  const snapshot = useCallback(() => read(courseId), [courseId]);
  const raw = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  return useMemo(() => parse(raw), [raw]);
}

/** Ghi nhận slide đang xem; `finished` đánh dấu bài đã học xong. */
export function recordProgress(courseId: string, id: string, slide: number, finished: boolean) {
  const current = parse(read(courseId));
  const done = finished && !current.done.includes(id) ? [...current.done, id] : current.done;
  try {
    window.localStorage.setItem(key(courseId), JSON.stringify({ done, last: { id, slide } } satisfies CourseProgress));
  } catch {
    return;
  }
  listeners.forEach((fn) => fn());
}
