// Biểu tượng tròn theo loại tin (chuông, trang /thong-bao). Màu chỉ để nhận diện loại và mức độ, theo bảng ở
// docs/notifications.md#giao-diện: khớp xanh ngọc, khớp một phần xanh dương, lỗi và giải chấp đỏ, cảnh báo hổ phách,
// giải đấu vàng huy chương, Hành trình tím, Tài khoản lục lam; lệnh đặt, hủy, hết hạn xám.
import {
  Activity, ArrowLeftRight, CalendarClock, CircleCheck, CircleX, Clock, CreditCard, Flag, Gift, Inbox, PencilLine,
  Send, ShieldAlert, ShieldCheck, Swords, TriangleAlert, Trophy, User, UserCheck, UserMinus, UserPlus, type LucideIcon,
} from "lucide-react";
import { cx } from "@/components/ui/Card";

type Tone = "neutral" | "muted" | "pos" | "info" | "neg" | "warn" | "gold" | "journey" | "account";

const TONES: Record<Tone, string> = {
  neutral: "bg-raised text-fg-2",
  muted: "bg-raised text-muted",
  pos: "bg-pos/12 text-pos",
  info: "bg-notice-info/12 text-notice-info",
  neg: "bg-neg/12 text-neg",
  warn: "bg-notice-warn/12 text-notice-warn",
  gold: "bg-medal-gold/12 text-medal-gold",
  journey: "bg-notice-journey/12 text-notice-journey",
  account: "bg-notice-account/12 text-notice-account",
};

/** Mức độ của loại tin: `high` (đỏ) và `warn` (hổ phách) có nhãn "Quan trọng" ở danh sách. */
export type Severity = "high" | "warn" | null;

type Look = { icon: LucideIcon; tone: Tone; severity?: Severity };

const LOOKS: Record<string, Look> = {
  placed: { icon: Send, tone: "neutral" },
  modified: { icon: PencilLine, tone: "neutral" },
  canceled: { icon: CircleX, tone: "muted" },
  partial: { icon: Activity, tone: "info" },
  partial_closed: { icon: Activity, tone: "info" },
  filled: { icon: CircleCheck, tone: "pos" },
  expired: { icon: Clock, tone: "muted" },
  force_sell: { icon: TriangleAlert, tone: "neg", severity: "high" },
  rule_profit: { icon: ShieldCheck, tone: "pos" },
  rule_loss: { icon: ShieldAlert, tone: "warn", severity: "warn" },
  rule_near: { icon: ShieldAlert, tone: "info" },     // quy tắc bán chuyển sang Gần đạt
  margin_call: { icon: ShieldAlert, tone: "neg", severity: "high" },
  ranked: { icon: Trophy, tone: "gold" },
  sessions_warning: { icon: CalendarClock, tone: "warn", severity: "warn" },
  // Giải nhóm (#102 bước 4, 5)
  league_ranked: { icon: Trophy, tone: "gold" },
  league_ended: { icon: Flag, tone: "gold" },
  league_joined: { icon: UserPlus, tone: "gold" },
  league_rules: { icon: PencilLine, tone: "warn", severity: "warn" },
  league_kicked: { icon: UserMinus, tone: "muted" },
  league_canceled: { icon: CircleX, tone: "muted" },
  league_rematch: { icon: Send, tone: "gold" },        // bước 5: mời lại nhóm cũ vào giải mới
  // Thách đấu 1v1 Đấu Trường Nến Mù (#103): lời thách đấu trong giải nhóm, có người đấu xong phòng của mình
  duel_challenge: { icon: Swords, tone: "gold" },
  duel_result: { icon: Swords, tone: "gold" },
  stage_done: { icon: Flag, tone: "journey" },
  chest: { icon: Gift, tone: "journey" },
  activated: { icon: UserCheck, tone: "account" },
  plan_granted: { icon: CreditCard, tone: "account" },
  plan_expiring: { icon: Clock, tone: "warn", severity: "warn" },
  plan_expired: { icon: CreditCard, tone: "muted", severity: "warn" },
};

export const severityOf = (kind: string): Severity => LOOKS[kind]?.severity ?? null;

export function NotificationIcon({ kind, size = "md" }: { kind: string; size?: "sm" | "md" | "lg" }) {
  const look = LOOKS[kind] ?? LOOKS.placed;
  const Icon = look.icon;
  return (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-full", TONES[look.tone],
      size === "sm" ? "size-7" : size === "lg" ? "size-11" : "size-9")}>
      <Icon className={size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-[18px]"} strokeWidth={2} />
    </span>
  );
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  trade: ArrowLeftRight, risk: ShieldAlert, contest: Trophy, journey: Flag, account: User,
};
const CATEGORY_TONES: Record<string, Tone> = {
  trade: "pos", risk: "warn", contest: "gold", journey: "journey", account: "account",
};

/** Biểu tượng nhóm (hộp thả xuống của chuông): tròn có nền như biểu tượng loại tin. */
export function CategoryIcon({ category }: { category: string }) {
  const Icon = CATEGORY_ICONS[category] ?? Inbox;
  return (
    <span aria-hidden="true" className={cx("grid size-9 flex-none place-items-center rounded-full", TONES[CATEGORY_TONES[category] ?? "neutral"])}>
      <Icon className="size-[18px]" strokeWidth={2} />
    </span>
  );
}

/** Biểu tượng nét của nhóm, không nền (cột nhóm của trang /thong-bao). `null` là Tất cả. */
export function CategoryGlyph({ category, className }: { category: string | null; className?: string }) {
  const Icon = category ? CATEGORY_ICONS[category] ?? Inbox : Inbox;
  return <Icon aria-hidden="true" className={cx("size-4 flex-none", className)} strokeWidth={2} />;
}
