"use client";

// Tiến độ học lưu ở server theo tài khoản (#45), đồng bộ giữa các máy. Trước #45 tiến độ nằm ở localStorage:
// lần đầu tải, bản đó được gộp lên server (POST .../progress/import) rồi xóa khỏi trình duyệt.
// Kèm bảng nhãn dashboard -> bài học (GET .../links), tải một lần cho mỗi khóa.
import { useCallback, useSyncExternalStore } from "react";
import { getCourseLinks, getCourseProgress, importCourseProgress, recordCourseProgress } from "./api";
import type { CourseLinks, CourseProgress, PracticeResultSummary, QuizResultSummary } from "./types";

export type { CourseProgress } from "./types";

/** Khóa học mà nhãn trên dashboard trỏ tới. */
export const DASHBOARD_COURSE = "wyckoff";
/** Khóa mà hình trên trang Phân tích cơ bản trỏ tới (#100 giai đoạn 2). */
export const FUNDAMENTAL_COURSE = "co-ban";

const LAST_FUNDAMENTAL_KEY = "wyckoff.fundamental.last";

/** Mã vừa xem ở trang Phân tích cơ bản, làm mã mặc định cho nút "Xem trên mã thật"; trình duyệt chặn lưu thì bỏ qua. */
export function rememberFundamentalSymbol(symbol: string) {
  try {
    window.localStorage.setItem(LAST_FUNDAMENTAL_KEY, symbol);
  } catch {
    // chế độ riêng tư hoặc bị chặn: nút dùng mã ví dụ
  }
}

export function lastFundamentalSymbol(): string | null {
  try {
    const v = window.localStorage.getItem(LAST_FUNDAMENTAL_KEY);
    return v && /^[A-Z0-9]{1,10}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** Khóa chỉ có Video, Bài đọc và Quiz (Nhập môn): không có tab Slide, mục lục không đếm thẻ. */
const NO_SLIDE_COURSES = new Set(["nhap-mon", "co-ban"]);
export const courseHasSlides = (courseId: string) => !NO_SLIDE_COURSES.has(courseId);

const EMPTY: CourseProgress = { done: [], last: null, quiz: {}, practice: {} };
const legacyKey = (courseId: string) => `wyckoff.course.${courseId}.v1`;

interface Entry {
  value: CourseProgress;
  /** Đang tải hoặc đã tải xong; lỗi thì về null để lần sau thử lại */
  loading: Promise<void> | null;
  status: ProgressStatus;
  /** Số lần ghi; chỉ lần ghi mới nhất được lấy kết quả server đè lên */
  seq: number;
  /** Chuỗi ghi tuần tự, để các PUT tới server đúng thứ tự xem slide */
  queue: Promise<unknown>;
}

/** Tiến độ của khóa đã về chưa: giao diện không hiện 0% như số thật khi đang tải hoặc tải lỗi. */
export type ProgressStatus = "loading" | "ready" | "error";

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function entry(courseId: string): Entry {
  let e = entries.get(courseId);
  if (!e) {
    e = { value: EMPTY, loading: null, status: "loading", seq: 0, queue: Promise.resolve() };
    entries.set(courseId, e);
  }
  return e;
}

/** Chuẩn hóa tiến độ: API bản cũ (máy chủ chưa khởi động lại sau khi cập nhật) không có `quiz`, `practice`. */
function normalize(value: Partial<CourseProgress>): CourseProgress {
  return { done: value.done ?? [], last: value.last ?? null, quiz: value.quiz ?? {}, practice: value.practice ?? {} };
}

/** Tăng mỗi lần tiến độ của bất kỳ khóa nào đổi: snapshot ổn định cho `useCoursesProgress`. */
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((fn) => fn());
}

/** Sửa bản đang hiện tại chỗ; không đổi trạng thái tải (chưa tải được thì vẫn chưa phải số thật). */
function patch(courseId: string, value: Partial<CourseProgress>) {
  entry(courseId).value = normalize(value);
  emit();
}

/** Nhận bản đầy đủ từ server. */
function set(courseId: string, value: Partial<CourseProgress>) {
  entry(courseId).status = "ready";
  patch(courseId, value);
}

/** Tiến độ cũ ở localStorage; không có hoặc hỏng thì null. */
function readLegacy(courseId: string): CourseProgress | null {
  try {
    const raw = window.localStorage.getItem(legacyKey(courseId));
    if (raw == null) return null;
    const v = JSON.parse(raw) as Partial<CourseProgress>;
    const done = Array.isArray(v.done) ? v.done.filter((x): x is string => typeof x === "string") : [];
    const last = v.last && typeof v.last.id === "string" && Number.isInteger(v.last.slide) && v.last.slide >= 0 ? { id: v.last.id, slide: v.last.slide } : null;
    return { done, last, quiz: {}, practice: {} };
  } catch {
    return null; // trình duyệt chặn localStorage hoặc dữ liệu hỏng
  }
}

function dropLegacy(courseId: string) {
  try {
    window.localStorage.removeItem(legacyKey(courseId));
  } catch {
    // không xóa được thì lần sau gộp lại; server bỏ qua bài đã có
  }
}

function load(courseId: string): Promise<void> {
  const e = entry(courseId);
  e.loading ??= (async () => {
    try {
      const old = readLegacy(courseId);
      const seq = e.seq;
      const value = old ? await importCourseProgress(courseId, old) : await getCourseProgress(courseId);
      if (old) dropLegacy(courseId);
      // Đã ghi trong lúc tải thì chồng bài đã học và vị trí vừa ghi lên bản của server
      if (e.seq === seq) set(courseId, value);
      else set(courseId, { ...value, done: [...new Set([...(value.done ?? []), ...e.value.done])], last: e.value.last });
    } catch {
      e.loading = null;
      if (e.status !== "ready") {
        e.status = "error";
        emit();
      }
    }
  })();
  return e.loading;
}

/** Tiến độ của một khóa; trên server và trước khi tải xong trả về tiến độ rỗng. */
export function useCourseProgress(courseId: string): CourseProgress {
  const subscribe = useCallback(
    (onChange: () => void) => {
      listeners.add(onChange);
      void load(courseId);
      return () => listeners.delete(onChange);
    },
    [courseId],
  );
  const snapshot = useCallback(() => entry(courseId).value, [courseId]);
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Tiến độ của nhiều khóa cùng lúc (trang /khoa-hoc), cùng thứ tự với `courseIds`; trên server trả tiến độ rỗng. */
export function useCoursesProgress(courseIds: readonly string[]): CourseProgress[] {
  const key = courseIds.join("|");
  const subscribe = useCallback(
    (onChange: () => void) => {
      listeners.add(onChange);
      for (const id of key ? key.split("|") : []) void load(id);
      return () => listeners.delete(onChange);
    },
    [key],
  );
  const ready = useSyncExternalStore(subscribe, () => version, () => -1);
  return courseIds.map((id) => (ready < 0 ? EMPTY : entry(id).value));
}

/** Trạng thái tải chung của nhiều khóa; dùng cùng `useCourseProgress(es)` (hook đó mới là bên bắt đầu tải). */
export function useProgressStatus(courseIds: readonly string[]): ProgressStatus {
  const key = courseIds.join("|");
  const subscribe = useCallback((onChange: () => void) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }, []);
  const snapshot = useCallback((): ProgressStatus => {
    const all = (key ? key.split("|") : []).map((id) => entry(id).status);
    if (all.includes("error")) return "error";
    return all.includes("loading") ? "loading" : "ready";
  }, [key]);
  return useSyncExternalStore(subscribe, snapshot, () => "loading");
}

export function retryProgress(courseIds: readonly string[]) {
  for (const id of courseIds) {
    const e = entry(id);
    if (e.status !== "error") continue;
    e.status = "loading";
    emit();
    void load(id);
  }
}

/** Ghi nhận slide đang xem; `finished` đánh dấu bài đã học xong. Hiện ngay trên giao diện rồi gửi lên server. */
export function recordProgress(courseId: string, id: string, slide: number, finished: boolean) {
  const e = entry(courseId);
  const current = e.value;
  const done = finished && !current.done.includes(id) ? [...current.done, id] : current.done;
  const seq = ++e.seq;
  patch(courseId, { ...current, done, last: { id, slide } });
  e.queue = e.queue
    .then(() => load(courseId))
    .then(() => recordCourseProgress(courseId, id, slide, finished))
    .then((value) => {
      if (e.seq === seq) set(courseId, value);
    })
    .catch(() => {
      // mất kết nối: giữ bản trên giao diện, lần ghi sau gửi lại vị trí mới nhất
    });
}

/** Ghi kết quả quiz vừa nộp vào tiến độ đang hiện (server đã lưu khi chấm). */
export function setQuizResult(courseId: string, lessonId: string, result: QuizResultSummary) {
  const current = entry(courseId).value;
  patch(courseId, { ...current, quiz: { ...current.quiz, [lessonId]: result } });
}

/** Ghi kết quả thực hành vừa nộp (server đã lưu khi chấm); đạt thì bài tính là đã học, như server. */
export function setPracticeResult(courseId: string, lessonId: string, result: PracticeResultSummary) {
  const current = entry(courseId).value;
  const done = result.passed && !current.done.includes(lessonId) ? [...current.done, lessonId] : current.done;
  patch(courseId, { ...current, done, practice: { ...current.practice, [lessonId]: result } });
}

const links = new Map<string, CourseLinks | "loading">();
const linkListeners = new Set<() => void>();

function loadLinks(courseId: string) {
  if (links.has(courseId)) return;
  links.set(courseId, "loading");
  getCourseLinks(courseId)
    .then((v) => links.set(courseId, v))
    .catch(() => links.delete(courseId)) // lỗi: nhãn hiện như chữ thường, lần sau thử lại
    .finally(() => linkListeners.forEach((fn) => fn()));
}

/** Nhãn dashboard -> bài học; null khi chưa tải xong hoặc lỗi. */
export function useCourseLinks(courseId: string = DASHBOARD_COURSE): CourseLinks | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      linkListeners.add(onChange);
      loadLinks(courseId);
      return () => linkListeners.delete(onChange);
    },
    [courseId],
  );
  const snapshot = useCallback(() => {
    const v = links.get(courseId);
    return v === undefined || v === "loading" ? null : v;
  }, [courseId]);
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
