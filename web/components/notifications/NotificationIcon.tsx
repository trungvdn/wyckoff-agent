// Biểu tượng theo loại tin và nhãn mức độ (chuông, trang /thong-bao). Màu chỉ để nhận diện loại, theo bảng ở
// docs/notifications.md#giao-diện: khớp xanh ngọc (pos: kết quả giao dịch), khớp một phần xanh dương, lỗi và giải chấp đỏ,
// cảnh báo hổ phách, giải đấu vàng huy chương, Hành trình tím, Tài khoản lục lam; lệnh đặt, hủy, hết hạn xám.
// Trạng thái chưa đọc, đang chọn dùng màu chàm `attn`, không dùng xanh pos (pos chỉ mang nghĩa lãi, khớp).
import {
  Activity, ArrowLeftRight, Award, CalendarClock, CircleCheck, CircleX, Clock, CreditCard, Flag, Gift, Inbox, OctagonAlert,
  ListFilterPlus, PencilLine, Send, ShieldAlert, ShieldCheck, Sprout, Swords, TriangleAlert, Trophy, User, UserCheck, UserRound, UserMinus, UserPlus,
  type LucideIcon,
} from "lucide-react";
import { cx } from "@/components/ui/Card";
import type { NotificationItem } from "@/lib/types";

type Tone = "neutral" | "muted" | "pos" | "info" | "neg" | "warn" | "gold" | "journey" | "account";

const TONES: Record<Tone, string> = {
  neutral: "bg-raised text-fg-2",
  muted: "bg-raised text-muted",
  pos: "bg-pos/12 text-pos",
  info: "bg-notice-info/12 text-notice-info",
  neg: "bg-neg/12 text-neg",
  warn: "bg-notice-warn/12 text-notice-warn",
  gold: "bg-medal-gold/12 text-medal-gold-fg",
  journey: "bg-notice-journey/12 text-notice-journey",
  account: "bg-notice-account/12 text-notice-account",
};

type Look = { icon: LucideIcon; tone: Tone };

const LOOKS: Record<string, Look> = {
  placed: { icon: Send, tone: "neutral" },
  modified: { icon: PencilLine, tone: "neutral" },
  canceled: { icon: CircleX, tone: "muted" },
  partial: { icon: Activity, tone: "info" },
  partial_closed: { icon: Activity, tone: "info" },
  filled: { icon: CircleCheck, tone: "pos" },
  expired: { icon: Clock, tone: "muted" },
  force_sell: { icon: TriangleAlert, tone: "neg" },
  rule_profit: { icon: ShieldCheck, tone: "pos" },
  rule_loss: { icon: ShieldAlert, tone: "warn" },
  rule_near: { icon: ShieldAlert, tone: "info" },     // quy tắc bán chuyển sang Gần đạt
  // Kế hoạch của bạn ở Phương pháp Wyckoff (#106)
  wyplan_confirm: { icon: ShieldCheck, tone: "pos" },
  wyplan_stop: { icon: ShieldAlert, tone: "warn" },
  wyplan_change: { icon: Activity, tone: "info" },
  // Luận điểm ở Phân tích cơ bản (#100)
  thesis_broken: { icon: ShieldAlert, tone: "warn" },
  thesis_met: { icon: ShieldCheck, tone: "pos" },
  ltsr_test_detected: { icon: Activity, tone: "info" },   // mẫu hình LTSR đổi trạng thái (docs/ltsr.md)
  ltsr_sell_off_detected: { icon: Activity, tone: "info" },
  ltsr_rejection_detected: { icon: Activity, tone: "info" },
  ltsr_retest_detected: { icon: Activity, tone: "info" },
  ltsr_confirmed: { icon: Activity, tone: "info" },
  ltsr_failed: { icon: ShieldAlert, tone: "warn" },
  screener_match: { icon: ListFilterPlus, tone: "info" },   // bộ lọc đã lưu có mã mới khớp (#109)
  margin_call: { icon: ShieldAlert, tone: "neg" },
  ranked: { icon: Trophy, tone: "gold" },
  sessions_warning: { icon: CalendarClock, tone: "warn" },
  // Giải nhóm (#102 bước 4, 5)
  league_ranked: { icon: Trophy, tone: "gold" },
  league_ended: { icon: Flag, tone: "gold" },
  league_joined: { icon: UserPlus, tone: "gold" },
  league_rules: { icon: PencilLine, tone: "warn" },
  league_kicked: { icon: UserMinus, tone: "muted" },
  league_canceled: { icon: CircleX, tone: "muted" },
  league_rematch: { icon: Send, tone: "gold" },        // bước 5: mời lại nhóm cũ vào giải mới
  // Thách đấu 1v1 Đấu Trường Nến Mù (#103)
  duel_challenge: { icon: Swords, tone: "gold" },
  duel_result: { icon: Swords, tone: "gold" },
  // Dự Đoán Phiên Mai (#103): kết quả phiếu của phiên, nhóm Giải đấu
  pulse_result: { icon: Sprout, tone: "gold" },
  game_launch: { icon: Sprout, tone: "gold" },        // trò sắp ra mắt đã mở (Nhắc tôi ở Sảnh Gieo Hạt)
  stage_done: { icon: Flag, tone: "journey" },
  chest: { icon: Gift, tone: "journey" },
  certificate: { icon: Award, tone: "journey" },
  activated: { icon: UserCheck, tone: "account" },
  plan_granted: { icon: CreditCard, tone: "account" },
  plan_expiring: { icon: Clock, tone: "warn" },
  plan_expired: { icon: CreditCard, tone: "muted" },
};

export type Severity = NotificationItem["severity"];

export const SEVERITY_LABEL = { high: "Khẩn", warn: "Cần chú ý" } as const;

/** Nhãn mức độ do server gắn theo loại tin: Khẩn (đỏ, bát giác) và Cần chú ý (hổ phách, tam giác). Hình khác nhau để
 *  không chỉ dựa vào màu. Tin thường không vẽ gì. */
export function SeverityBadge({ severity, className }: { severity: Severity | undefined; className?: string }) {
  if (!severity) return null;
  const Icon = severity === "high" ? OctagonAlert : TriangleAlert;
  return (
    <span className={cx("inline-flex flex-none items-center gap-1 text-xs leading-none font-semibold",
      severity === "high" ? "text-neg" : "text-sev-warn", className)}>
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

export function NotificationIcon({ kind, size = "md" }: { kind: string; size?: "sm" | "md" | "lg" }) {
  const look = LOOKS[kind] ?? LOOKS.placed;
  const Icon = look.icon;
  return (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-lg", TONES[look.tone],
      size === "sm" ? "size-7" : size === "lg" ? "size-11 rounded-xl" : "size-8")}>
      <Icon className={size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-4"} strokeWidth={2} />
    </span>
  );
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  trade: ArrowLeftRight, risk: ShieldAlert, contest: Trophy, journey: Flag, account: User,
};
/** Popup chuông: biểu tượng nét mảnh và màu của nhóm theo mockup 28/12/2026. */
export const POPUP_ICONS: Record<string, LucideIcon> = { ...CATEGORY_ICONS, account: UserRound };
const POPUP_TONES: Record<string, string> = {
  trade: "text-notif-trade", risk: "text-notif-risk", contest: "text-notif-contest", journey: "text-notif-journey",
  account: "text-notif-account",
};

/** Biểu tượng nhóm trong popup chuông: hình tròn, nền cùng màu rất nhạt. */
export function CategoryIcon({ category }: { category: string }) {
  const Icon = POPUP_ICONS[category] ?? Inbox;
  return (
    <span aria-hidden="true" className={cx("grid size-[38px] flex-none place-items-center rounded-full bg-current/11 max-sm:size-8", POPUP_TONES[category] ?? "text-notif-account")}>
      <Icon className="size-5 max-sm:size-[17px]" strokeWidth={1.7} />
    </span>
  );
}

/** Biểu tượng nét của nhóm, không nền (nút lọc nhóm của trang /thong-bao). `null` là Tất cả. */
export function CategoryGlyph({ category, className }: { category: string | null; className?: string }) {
  const Icon = category ? CATEGORY_ICONS[category] ?? Inbox : Inbox;
  return <Icon aria-hidden="true" className={cx("size-4 flex-none", className)} strokeWidth={2} />;
}
