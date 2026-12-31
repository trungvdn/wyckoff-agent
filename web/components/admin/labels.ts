// Nhãn và câu chữ dùng chung của khung Quản trị.
import { fmtDate, fmtDateTime, fmtInt } from "@/lib/format";
import type { AccountStatus, AdminFeedback, AdminLogEntry, AdminUser, ContestStatus, FeedbackStatus, InviteRequest } from "@/lib/types";
import { hoursLeft } from "@/lib/admin";
import type { Tone } from "./ui";

type Label = { label: string; tone: Tone };

export const ACCOUNT_STATUS: Record<AccountStatus, Label> = {
  active: { label: "Đang dùng", tone: "ok" },
  awaiting_invite: { label: "Chờ mã mời", tone: "wait" },
  pending: { label: "Chưa xác minh", tone: "off" },
  locked: { label: "Bị khóa", tone: "bad" },
};

export const INVITE_STATUS: Record<InviteRequest["status"], Label> = {
  pending: { label: "Chờ duyệt", tone: "wait" },
  approved: { label: "Đã gửi mã", tone: "ok" },
  rejected: { label: "Từ chối", tone: "off" },
  waitlist: { label: "Chờ chỗ", tone: "wait" },
};

export const FEEDBACK_STATUS: Record<FeedbackStatus, Label> = {
  new: { label: "Mới", tone: "wait" },
  ack: { label: "Đã nhận", tone: "off" },
  fixed: { label: "Đã sửa", tone: "ok" },
  wontfix: { label: "Không sửa", tone: "off" },
};

export const CONTEST_TONE: Record<ContestStatus, Tone> = { upcoming: "off", running: "ok", review: "wait", awarded: "ok" };

/** Góp ý chưa phản hồi hiện hạn còn lại; đã phản hồi hiện trạng thái. */
export function feedbackLabel(f: AdminFeedback, slaHours: number, now: string): Label {
  if (f.status !== "new") return FEEDBACK_STATUS[f.status];
  const h = hoursLeft(f.created_at, slaHours, now);
  return h < 0 ? { label: `Quá hạn ${fmtInt(-h)} giờ`, tone: "bad" } : { label: `Còn ${fmtInt(h)} giờ`, tone: "wait" };
}

export const planName = (u: AdminUser) => (u.plan.status === "none" ? "Không có gói" : u.plan.plan_name ?? "Không có gói");

export function planEnd(u: AdminUser): string {
  if (!u.plan.end) return "—";
  return u.plan.status === "expired" ? `Hết ${fmtDate(u.plan.end)}` : `${fmtDate(u.plan.end)}, còn ${fmtInt(u.plan.days_left)} ngày`;
}

export function logText(e: AdminLogEntry): string {
  const d = e.detail;
  const contest = d.contest ?? "";
  switch (e.action) {
    case "lock": return `Khóa ${e.target}`;
    case "unlock": return `Mở khóa ${e.target}`;
    case "invite_approve": return `Gửi mã mời tới ${e.target}${d.guest_days ? ` (Khách mời ${fmtInt(d.guest_days)} ngày)` : ""}`;
    case "invite_reject": return `Từ chối yêu cầu mã mời của ${e.target}`;
    case "feedback_status": return `Đổi trạng thái góp ý ${e.target}: ${FEEDBACK_STATUS[d.status as FeedbackStatus]?.label ?? d.status ?? ""}`;
    case "contest_orders": return `Xem lệnh giải ${contest} của ${e.target}`;
    case "contest_disqualify": return `Loại ${e.target} khỏi giải ${contest}: ${d.reason ?? ""}`;
    case "contest_reinstate": return `Bỏ loại ${e.target} ở giải ${contest}`;
    case "contest_ceremony": return `Đặt lịch lễ trao giải ${contest} lúc ${fmtDateTime(d.starts_at)}`;
    case "contest_ceremony_cancel": return `Hủy lễ trao giải ${contest}`;
    case "contest_ceremony_pause": return `Tạm dừng lễ trao giải ${contest}`;
    case "contest_ceremony_resume": return `Chạy tiếp lễ trao giải ${contest}`;
    case "contest_speech": return `${d.status === "approved" ? "Duyệt" : "Ẩn"} lời phát biểu ở lễ ${contest}`;
    case "contest_reveal": return `Công bố bảng xếp hạng giải ${contest}`;
    case "contest_award": return `Trao ${d.prize ?? ""} giải ${contest} cho ${e.target}: ${d.plan_name ?? ""}, ${fmtInt(d.days)} ngày (tới ${fmtDate(d.end)})`;
    default: return `Gia hạn ${e.target}: ${d.plan_name ?? ""}, ${fmtInt(d.days)} ngày (${fmtDate(d.start)} – ${fmtDate(d.end)})`;
  }
}
