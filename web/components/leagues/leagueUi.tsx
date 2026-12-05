// Phần dùng chung của các trang Giải nhóm (#102): nhãn trạng thái, thể thức, dòng luật. Mọi con số do server trả.
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtVnd } from "@/lib/format";
import type { LeagueFormat, LeagueItem, LeagueStatus } from "@/lib/types";

export const LEAGUE_STATUS: Record<LeagueStatus, { label: string; cls: string }> = {
  running: { label: "Đang diễn ra", cls: "border-pos/40 bg-pos-soft text-pos-hover" },
  upcoming: { label: "Sảnh chờ", cls: "border-event/30 bg-event-soft text-event" },
  ended: { label: "Đã kết thúc", cls: "border-line-strong bg-raised text-muted" },
  canceled: { label: "Đã hủy", cls: "border-line-strong bg-raised text-muted" },
};

export const FORMAT_LABEL: Record<LeagueFormat, string> = {
  score: "Wyckoff & Kỷ luật",
  roi: "Lợi nhuận",
};

export const FORMAT_HINT: Record<LeagueFormat, string> = {
  score: "Xếp theo Mamola Score: 50 điểm hiệu suất so với VN-Index, 30 điểm kiểm soát sụt giảm, 20 điểm làm đúng quy tắc bán tự đặt.",
  roi: "Xếp theo ROI như giải tháng; bằng ROI thì sụt giảm thấp hơn đứng trên.",
};

export const DURATION_LABEL: Record<string, string> = { week: "1 tuần", month: "1 tháng", quarter: "1 quý" };

export function LeagueStatusPill({ status }: { status: LeagueStatus }) {
  const s = LEAGUE_STATUS[status];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap", s.cls)}>
      {status === "running" && <span className="size-1.5 rounded-full bg-pos motion-safe:animate-pulse" aria-hidden="true" />}
      {s.label}
    </span>
  );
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
          <dd className="m-0 text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const VIRTUAL_NOTE = "Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.";
