"use client";

// Phần dùng chung của các trang Giải nhóm (#102): nhãn trạng thái, thể thức, dòng luật, huy hiệu CLB (crest), nút chép.
// Bề mặt theo bộ "Đấu trường" của Giải tháng (`arenaPanel`, token `game-*`, `medal-*`). Mọi con số do server trả.
import { Check, Copy, Crown, Medal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtVnd } from "@/lib/format";
import type { LeagueFormat, LeagueItem, LeagueStatus } from "@/lib/types";

export const LEAGUE_STATUS: Record<LeagueStatus, { label: string; cls: string }> = {
  running: { label: "Đang diễn ra", cls: "border-pos/45 bg-pos-soft text-pos-hover shadow-[0_0_16px_-4px_var(--color-pos)]" },
  upcoming: { label: "Sảnh chờ", cls: "border-event/40 bg-event-soft text-event" },
  ended: { label: "Đã kết thúc", cls: "border-line-strong bg-raised text-muted" },
  canceled: { label: "Đã hủy", cls: "border-line-strong bg-raised text-muted" },
};

export const FORMAT_LABEL: Record<LeagueFormat, string> = {
  score: "Wyckoff & Kỷ luật",
  roi: "Lợi nhuận",
};

export const FORMAT_HINT: Record<LeagueFormat, string> = {
  score: "Xếp theo Paper2Pro Score: 50 điểm hiệu suất so với VN-Index, 30 điểm kiểm soát sụt giảm, 20 điểm làm đúng quy tắc bán tự đặt.",
  roi: "Xếp theo ROI như giải tháng; bằng ROI thì sụt giảm thấp hơn đứng trên.",
};

export const DURATION_LABEL: Record<string, string> = { week: "1 tuần", month: "1 tháng", quarter: "1 quý" };

/** Số ngày tới ngày khai mạc (giờ Việt Nam); null khi đã tới hoặc qua. */
export function daysUntil(day: string, now: number): number | null {
  const d = Math.ceil((Date.parse(`${day}T00:00:00+07:00`) - now) / 86_400_000);
  return d > 0 ? d : null;
}

/** Nhãn trạng thái. `wait`: số ngày tới khai mạc, có thì Sảnh chờ ghi "Khai mạc sau N ngày". */
export function LeagueStatusPill({ status, wait }: { status: LeagueStatus; wait?: number | null }) {
  const s = LEAGUE_STATUS[status];
  const label = status === "upcoming" && wait != null ? `Khai mạc sau ${fmtInt(wait)} ngày` : s.label;
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums", s.cls)}>
      {status === "running" && (
        <span className="relative flex size-2" aria-hidden="true">
          <span className="absolute inline-flex size-full rounded-full bg-pos opacity-70 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-pos" />
        </span>
      )}
      {status === "upcoming" && <span className="size-1.5 rounded-full bg-event" aria-hidden="true" />}
      {label}
    </span>
  );
}

/** Huy hiệu CLB: khiên chữ cái đầu của tên giải. Đang diễn ra sắc ngọc, sảnh chờ hổ phách, đã xong xám kim loại. */
export function LeagueCrest({ name, status, size = "md" }: { name: string; status: LeagueStatus; size?: "md" | "lg" }) {
  const tone = status === "running"
    ? "from-pos to-pos-dim text-on-pos shadow-[0_8px_22px_-10px_var(--color-pos)]"
    : status === "upcoming"
      ? "from-event to-event-dim text-on-pos shadow-[0_8px_22px_-12px_var(--color-event)]"
      : "from-game-elev-3 to-game-elev-2 text-muted";
  return (
    <span aria-hidden="true" className={cx("relative grid shrink-0 place-items-center bg-linear-to-b font-brand font-extrabold",
      "[clip-path:polygon(50%_0,100%_14%,100%_62%,50%_100%,0_62%,0_14%)]", tone,
      size === "lg" ? "h-16 w-14 text-2xl" : "h-12 w-11 text-xl")}>
      <span className="-mt-1">{(name.trim()[0] ?? "G").toUpperCase()}</span>
    </span>
  );
}

/** Huy chương theo hạng: 1 vàng (vương miện), 2 bạc, 3 đồng; từ hạng 4 là số trong vòng tròn mờ. */
const MEDAL = ["text-medal-gold border-medal-gold/60 from-medal-gold/35", "text-medal-silver border-medal-silver/60 from-medal-silver/30", "text-medal-bronze border-medal-bronze/60 from-medal-bronze/30"];
export function RankMedal({ rank, className }: { rank: number; className?: string }) {
  if (rank >= 1 && rank <= 3) {
    const Icon = rank === 1 ? Crown : Medal;
    return (
      <span className={cx("relative grid size-8 shrink-0 place-items-center rounded-full border bg-linear-to-b to-transparent", MEDAL[rank - 1], className)}>
        <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
        <span className="sr-only">Hạng {rank}</span>
        <span aria-hidden="true" className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-game-elev-3 font-mono text-[10px] font-bold text-fg tabular-nums">{rank}</span>
      </span>
    );
  }
  return <span className={cx("grid size-8 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-sm text-fg-2 tabular-nums", className)}>{fmtInt(rank)}</span>;
}

/** Chép chữ vào clipboard, trả lại khóa vừa chép trong 2 giây để nút đổi sang "Đã chép". */
export function useCopy<K extends string>() {
  const [copied, setCopied] = useState<K | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const copy = useCallback((key: K, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 2000);
    }).catch(() => { /* trình duyệt chặn clipboard: mã vẫn hiện trên trang */ });
  }, []);
  return { copied, copy };
}

/** Icon nút chép: hai trang ở trạng thái thường, dấu tích khi vừa chép */
export function CopyIcon({ done }: { done: boolean }) {
  return done ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />;
}

/** "phiên 7/20", "bắt đầu 08/12/2026", "kết thúc 02/12/2026" theo trạng thái. */
export function progressText(lg: LeagueItem): string {
  if (lg.status === "running") return `phiên ${fmtInt(lg.session_no)}/${fmtInt(lg.sessions)}`;
  if (lg.status === "upcoming") return `bắt đầu ${fmtDate(lg.start_day)}`;
  if (lg.status === "canceled") return "đã hủy trước phiên đầu";
  return `kết thúc ${fmtDate(lg.end_day)}`;
}

/** Luật của giải dạng danh sách nhãn - giá trị, cho sảnh chờ và trang mời. */
export function LeagueRules({ lg }: { lg: LeagueItem }) {
  const rows: [string, string][] = [
    ["Thể thức", FORMAT_LABEL[lg.format]],
    ["Thời gian", `${fmtDate(lg.start_day)} – ${fmtDate(lg.end_day)} (${fmtInt(lg.sessions)} phiên)`],
    ["Vốn mỗi người", `${fmtVnd(lg.capital)} tiền ảo`],
    ["Tỷ trọng tối đa một mã", lg.max_weight_pct == null ? "Không giới hạn" : `${fmtInt(lg.max_weight_pct)}% tổng tài sản`],
    ["Vào muộn", lg.late_join_sessions > 0 ? `Tới hết phiên ${fmtInt(lg.late_join_sessions)}` : "Không, chỉ trước phiên đầu"],
    ["Thành viên tối đa", fmtInt(lg.max_members)],
  ];
  return (
    <dl className="m-0 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="m-0 text-fg tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const VIRTUAL_NOTE = "Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.";
