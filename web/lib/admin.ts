// Phần tính thuần của trang quản trị (/quan-tri): chuỗi theo ngày, thang trục, bộ lọc, danh sách Cần xử lý. Không gọi API,
// không định dạng số; test ở admin.test.mjs. Số tổng hợp (doanh thu, chi phí, số gói) do API tính.
import type { AdminContest, AdminFeedback, AdminLogEntry, AdminUser, InviteRequest } from "./types";

const DAY = 86_400_000;

/** "2026-12-31" + 1 -> "2027-01-01". Chỉ làm việc trên ngày nên không phụ thuộc múi giờ của máy. */
export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

export type DayValue = { day: string; value: number };

/** `count` ngày liên tiếp từ `from`, ngày không có số là 0 (API chỉ trả ngày có phát sinh). */
export function daySeries(from: string, count: number, values: Map<string, number>): DayValue[] {
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(from, i);
    return { day, value: values.get(day) ?? 0 };
  });
}

/** Đếm theo ngày của các chuỗi ISO, bỏ giá trị thiếu. */
export function countByDay(dates: (string | null)[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of dates) if (d) out.set(d.slice(0, 10), (out.get(d.slice(0, 10)) ?? 0) + 1);
  return out;
}

/** Mốc trục tung từ 0, tối đa 5 mốc, bước 1, 2, 2,5, 5, 10 × lũy thừa 10. `whole`: số đếm, bước là số nguyên. 0 -> [0, 1]. */
export function axisTicks(max: number, whole = false): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) ?? 10 * mag;
  if (whole) step = Math.max(1, Math.ceil(step));
  const n = Math.max(1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

export type UserFilter = "all" | "active" | "expiring" | "awaiting_invite" | "pending" | "locked";

export const USER_FILTERS: { id: UserFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "active", label: "Đang dùng" },
  { id: "expiring", label: "Sắp hết hạn" },
  { id: "awaiting_invite", label: "Chờ mã mời" },
  { id: "pending", label: "Chưa xác minh" },
  { id: "locked", label: "Bị khóa" },
];

export function matchUser(u: AdminUser, filter: UserFilter, query = ""): boolean {
  if (filter === "expiring" ? u.plan.status !== "expiring" : filter !== "all" && u.status !== filter) return false;
  const q = query.trim().toLowerCase();
  return !q || u.login.toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q);
}

/** Chữ cái đầu cho ảnh tròn: "linh.do@example.com" -> "LD", "admin" -> "AD". */
export function initials(login: string): string {
  const words = login.split("@")[0].split(/[._+-]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

/** Số giờ còn lại tới hạn phản hồi, tính tới `now`; âm là đã quá hạn. Làm tròn ra xa 0 để quá 5 phút vẫn là "quá hạn 1 giờ". */
export function hoursLeft(createdAt: string, slaHours: number, now: string): number {
  const h = slaHours - (Date.parse(now) - Date.parse(createdAt)) / 3_600_000;
  return h < 0 ? Math.floor(h) : Math.max(1, Math.ceil(h));
}

const oldestFirst = (a: { created_at: string }, b: { created_at: string }) => Date.parse(a.created_at) - Date.parse(b.created_at);

/** Góp ý chưa phản hồi, gửi sớm nhất trước (gần hạn nhất trước). */
export const openFeedback = (items: AdminFeedback[]) => items.filter((f) => f.status === "new").sort(oldestFirst);

export type QueueItem =
  | { kind: "feedback"; item: AdminFeedback }
  | { kind: "contest"; item: AdminContest }
  | { kind: "invite"; item: InviteRequest };

/** Cần xử lý, gấp nhất trước: góp ý quá hạn, giải chờ duyệt, yêu cầu mã mời (xin sớm nhất trước), góp ý còn hạn. */
export function buildQueue(feedback: AdminFeedback[], contests: AdminContest[], invites: InviteRequest[]): QueueItem[] {
  const open = openFeedback(feedback);
  const fb = (item: AdminFeedback): QueueItem => ({ kind: "feedback", item });
  return [
    ...open.filter((f) => f.overdue).map(fb),
    ...contests.filter((c) => c.status === "review").map((item): QueueItem => ({ kind: "contest", item })),
    ...invites.filter((r) => r.status === "pending").map((item): QueueItem => ({ kind: "invite", item })),
    ...open.filter((f) => !f.overdue).map(fb),
  ];
}

export type LogGroup = "grant" | "account" | "invite" | "feedback" | "contest";

export const LOG_GROUPS: { id: LogGroup; label: string }[] = [
  { id: "grant", label: "Gói" },
  { id: "account", label: "Tài khoản" },
  { id: "invite", label: "Mã mời" },
  { id: "feedback", label: "Góp ý" },
  { id: "contest", label: "Giải đấu" },
];

export function logGroup(action: AdminLogEntry["action"]): LogGroup {
  if (action === "grant") return "grant";
  if (action === "lock" || action === "unlock") return "account";
  if (action.startsWith("invite_")) return "invite";
  if (action.startsWith("feedback_")) return "feedback";
  return "contest";
}

/** Hạn mới khi cộng `days` ngày, cùng quy tắc `new_end` của wyckoff/billing.py: còn hạn thì nối tiếp, hết hạn thì từ hôm nay. */
export function grantEnd(currentEnd: string | null, today: string, days: number): { end: string; continues: boolean } {
  const continues = currentEnd != null && currentEnd.slice(0, 10) >= today;
  return { end: addDays(continues ? currentEnd : addDays(today, -1), days), continues };
}

/** Số ngày cộng tay hợp lệ: số nguyên 1 tới 3650, sai thì null. */
export function parseDays(raw: string): number | null {
  const n = Number(raw.trim());
  return /^\d+$/.test(raw.trim()) && n >= 1 && n <= 3650 ? n : null;
}
