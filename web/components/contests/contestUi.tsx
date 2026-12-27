// Phần dùng chung của trang Giải đấu và trang chi tiết giải (#86): nhãn trạng thái, màu ROI, nút dạng link, dòng bảng
// xếp hạng. Bảng chỉ có hạng, biệt danh, ROI, số phiên có lệnh: không mã, lệnh, danh mục hay tổng tài sản.
import { CheckCircle2, Crown, Medal, ShieldCheck, TriangleAlert } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import type { ContestPrize, ContestRow, ContestRowPrize, ContestSessionWarning, ContestStatus, MedalKind } from "@/lib/types";

export const STATUS_PILL: Record<ContestStatus, string> = {
  running: "border-pos/40 bg-pos-soft text-pos-hover",
  upcoming: "border-event/30 bg-event-soft text-event",
  review: "border-event/30 bg-event-soft text-event",
  awarded: "border-pos/30 bg-pos/15 text-pos",
};

export const roiTone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

/** Khung thẻ của trang Giải tháng: nền phẳng, viền mảnh, bo góc lớn */
export const monthPanel = "rounded-xl border border-line bg-surface";
export const monthHead = "flex min-h-14 items-center justify-between gap-3 px-3 py-2.5 sm:min-h-[66px] sm:px-[21px] sm:py-4";
export const monthTitle = "m-0 flex items-center gap-2 text-base font-semibold tracking-tight whitespace-nowrap sm:text-[19px]";

export const linkBtn = "inline-flex h-11 items-center rounded-lg px-[18px] text-sm font-semibold whitespace-nowrap transition-colors";
export const primaryLink = cx(linkBtn, "bg-pos text-on-pos hover:bg-pos-hover");
export const ghostLink = cx(linkBtn, "border border-line-strong text-fg hover:border-muted");

/** Nhãn trạng thái dạng viên thuốc: Đang diễn ra có chấm nhấp nháy (tắt khi người dùng chọn giảm chuyển động), Đã trao
 *  thưởng có dấu tích. */
export function StatusPill({ status, label }: { status: ContestStatus; label: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap", STATUS_PILL[status],
      status === "running" && "shadow-[0_0_16px_-4px_var(--color-pos)]")}>
      {status === "running" && (
        <span className="relative flex size-2" aria-hidden="true">
          <span className="absolute inline-flex size-full rounded-full bg-pos opacity-70 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-pos" />
        </span>
      )}
      {status === "awarded" && <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden="true" />}
      {label}
    </span>
  );
}

/** Câu nhắc thiếu phiên có lệnh khớp theo số phiên còn lại */
function warningText(w: ContestSessionWarning) {
  const need = fmtInt(w.required - w.active_sessions);
  if (w.sessions_left === 0) return `Giải không còn phiên đặt lệnh: chưa đủ ${fmtInt(w.required)} phiên có lệnh khớp nên chưa đủ điều kiện nhận giải.`;
  const left = `Giải còn ${fmtInt(w.sessions_left)} phiên`;
  return w.reachable
    ? `${left}: cần thêm ${need} phiên có lệnh khớp để đủ điều kiện nhận giải.`
    : `${left}, không còn kịp đủ ${fmtInt(w.required)} phiên có lệnh khớp: bạn vẫn có hạng nhưng chưa nhận giải.`;
}

/** Thanh nhắc thiếu phiên có lệnh khớp (vàng cam), kèm thanh tiến độ nhỏ X/N phiên. Chỉ vẽ khi API trả `warning`: giải
 *  Đang diễn ra còn không quá 5 phiên mà chưa đủ số phiên tối thiểu; đã đủ thì không có gì. */
export function SessionWarning({ w, className }: { w: ContestSessionWarning | null | undefined; className?: string }) {
  if (!w) return null;
  const pct = Math.min(100, (w.active_sessions / Math.max(1, w.required)) * 100);
  return (
    <div role="status" className={cx("flex flex-col gap-2 rounded-lg border border-ref/40 bg-ref/15 px-4 py-2.5 text-sm text-ref sm:flex-row sm:items-center sm:justify-between sm:gap-4", className)}>
      <p className="m-0 flex min-w-0 items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>{warningText(w)}</span>
      </p>
      <span className="flex flex-none items-center gap-2 max-sm:pl-6">
        <span role="progressbar" aria-label="Phiên có lệnh khớp" aria-valuemin={0} aria-valuemax={w.required} aria-valuenow={w.active_sessions}
          className="h-1.5 w-20 overflow-hidden rounded-full bg-ref/20">
          <span className="block h-full rounded-full bg-ref" style={{ width: `${pct}%` }} />
        </span>
        <span className="font-mono text-xs font-semibold whitespace-nowrap tabular-nums">{fmtInt(w.active_sessions)}/{fmtInt(w.required)} phiên</span>
      </span>
    </div>
  );
}

/** "gói năm" hoặc "90 ngày gói tháng" (plan là id trong config/plans.yaml) */
export function prizeText(p: Pick<ContestPrize, "plan" | "days">) {
  return p.plan === "year" && p.days === 365 ? "gói năm" : `${fmtInt(p.days)} ngày gói ${p.plan === "year" ? "năm" : "tháng"}`;
}

export type BoardLine = Omit<ContestRow, "rank"> & { rank: number | null; rank_frozen?: boolean };

/** Màu huy chương theo loại giải (token `medal-*`; giải còn lại và Giải Ổn định dùng `pos`) */
export const MEDAL_TONE: Record<MedalKind, { text: string; border: string; from: string }> = {
  cup: { text: "text-medal-gold", border: "border-medal-gold/50", from: "from-medal-gold/15" },
  silver: { text: "text-medal-silver", border: "border-medal-silver/50", from: "from-medal-silver/10" },
  bronze: { text: "text-medal-bronze", border: "border-medal-bronze/50", from: "from-medal-bronze/10" },
  honor: { text: "text-pos", border: "border-pos/40", from: "from-pos/10" },
};

/** Icon theo huy chương: vương miện cho Hạng 1, khiên cho Giải Ổn định, huy chương cho các giải khác */
export function MedalIcon({ medal, stable, className }: { medal: MedalKind; stable?: boolean; className?: string }) {
  const Icon = medal === "cup" ? Crown : stable ? ShieldCheck : Medal;
  return <Icon className={cx("shrink-0", MEDAL_TONE[medal].text, className)} strokeWidth={1.75} aria-hidden="true" />;
}

/** Ô giải thưởng của một dòng: huy chương và thời hạn gói (không ghi "Hạng N" để khỏi nhầm với cột Hạng); Giải Ổn định
 *  là nhãn riêng; dự kiến thì ghi rõ */
function PrizeCell({ prize }: { prize: ContestRowPrize | null | undefined }) {
  if (!prize) return <span className="text-faint">—</span>;
  const stable = prize.kind === "stable";
  return (
    <span className="inline-flex min-w-0 items-start gap-1.5">
      <MedalIcon medal={prize.medal} stable={stable} className="mt-0.5 size-4" />
      <span className="min-w-0 leading-tight">
        {stable
          ? <span className="inline-block rounded-full border border-pos/30 bg-pos/15 px-2 py-px text-xs text-pos">Giải Ổn định · {prizeText(prize)}</span>
          : <span className="block truncate text-fg">{prizeText(prize)}</span>}
        {prize.projected && <span className="block text-[11px] text-muted">dự kiến</span>}
      </span>
    </span>
  );
}

/** Viền sáng ngọc lục bảo của dòng của mình: kẻ trên, dưới ở mọi ô (bóng trong, không đổi bề rộng cột), thêm mép phải ở ô cuối */
const ME_EDGE = "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent)]";
const ME_EDGE_END = "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent),inset_-1px_0_0_color-mix(in_srgb,var(--color-pos)_55%,transparent)]";

/** Pill tiến độ phiên có lệnh X/N: nền lấp đầy theo tỷ lệ, đủ thì viền xanh */
function SessionPill({ done, required }: { done: number; required: number }) {
  const pct = Math.min(100, (done / Math.max(1, required)) * 100);
  const ok = done >= required;
  return (
    <span className={cx("relative inline-flex h-6 min-w-12 items-center justify-center overflow-hidden rounded-full border px-2 font-mono text-xs tabular-nums",
      ok ? "border-pos/50 text-pos" : "border-line-strong text-fg-2")}>
      <span className={cx("absolute inset-y-0 left-0", ok ? "bg-pos/20" : "bg-fg/10")} style={{ width: `${pct}%` }} aria-hidden="true" />
      <span className="relative">{fmtInt(done)}/{fmtInt(required)}</span>
    </span>
  );
}

/** Một dòng bảng xếp hạng. `maxAbs`: |ROI| lớn nhất của bảng, vẽ thanh mờ sau số ROI theo tỷ lệ; `withPrize`: thêm cột
 *  Giải thưởng (trang chi tiết); `required`: số phiên có lệnh tối thiểu, có thì cột phiên hiện dạng tiến độ X/N. */
export function BoardRow({ row, me, maxAbs, withPrize, required }: { row: BoardLine; me?: boolean; maxAbs?: number; withPrize?: boolean; required?: number }) {
  const bar = maxAbs ? Math.min(100, (Math.abs(row.roi_pct) / maxAbs) * 100) : 0;
  return (
    // Dòng của mình: nền xanh mờ, vạch trái nổi bật (bóng trong ở ô đầu, không chiếm bề rộng nên số hạng vẫn thẳng cột
    // với tiêu đề), chữ đậm, nhãn "Bạn"
    <tr className={cx("border-t border-line transition-colors", me ? "relative bg-pos/10 font-semibold" : "hover:bg-game-elev-2")} aria-current={me ? "true" : undefined}>
      <td className={cx("py-2.5 pr-3 pl-2 font-mono tabular-nums",
        me && "shadow-[inset_3px_0_0_var(--color-pos),inset_0_1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--color-pos)_55%,transparent)]")}>{fmtInt(row.rank)}</td>
      <td className={cx("py-2.5 pr-3 break-all", me ? cx("font-semibold", ME_EDGE) : "font-medium")}>
        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {row.nickname}
          {me && <span className="rounded-full bg-pos px-1.5 py-px text-[11px] leading-4 font-semibold text-on-pos">Bạn</span>}
        </span>
        {me && (row.top_pct != null || row.rank_frozen) && (
          <span className="block text-xs font-normal text-muted">
            {[row.top_pct != null ? `top ${fmtInt(row.top_pct)}%` : null, row.rank_frozen ? "ROI mới nhất" : null].filter(Boolean).join(" · ")}
          </span>
        )}
      </td>
      <td className={cx("py-2.5 pr-3 text-right", me && ME_EDGE)}>
        <span className="relative inline-flex w-full justify-end">
          {bar > 0 && <span className={cx("absolute inset-y-[-2px] right-0 rounded-sm", row.roi_pct > 0 ? "bg-pos/15" : "bg-neg/15")}
            style={{ width: `${bar}%` }} aria-hidden="true" />}
          {/* Chỉ đệm trái: mép phải của số trùng mép phải tiêu đề cột */}
          <span className={cx("relative pl-1 font-mono tabular-nums", roiTone(row.roi_pct))}>{fmtPct2(row.roi_pct)}</span>
        </span>
      </td>
      <td className={cx("py-2.5 text-right", withPrize ? "pr-8" : "pr-2", me && (withPrize ? ME_EDGE : ME_EDGE_END))}>
        {required != null ? (
          // Dạng tiến độ X/N đứng trước nhãn; ô nhãn giữ chỗ (ẩn khi đã đủ) nên số các dòng vẫn thẳng cột. Điện thoại: nhãn dưới số
          <span className="inline-flex items-center justify-end gap-1.5 max-sm:flex-col max-sm:items-end max-sm:gap-0.5">
            <SessionPill done={row.active_sessions} required={required} />
            <span aria-hidden={row.eligible_sessions || undefined}
              className={cx("rounded-md bg-event-soft px-1.5 py-0.5 text-[11px] whitespace-nowrap text-event", row.eligible_sessions && "invisible max-sm:hidden")}>Chưa đủ ĐK</span>
          </span>
        ) : (
          // Nhãn Chưa đủ ĐK đứng trước số (điện thoại: dưới số) để số phiên luôn sát mép phải, thẳng cột
          <span className="inline-flex items-center justify-end gap-1.5 max-sm:flex-col-reverse max-sm:items-end max-sm:gap-0.5">
            {!row.eligible_sessions && <span className="rounded-md bg-event-soft px-1.5 py-0.5 text-[11px] whitespace-nowrap text-event">Chưa đủ ĐK</span>}
            <span className="font-mono tabular-nums">{fmtInt(row.active_sessions)}</span>
          </span>
        )}
      </td>
      {withPrize && <td className={cx("py-2.5 pr-2", me && ME_EDGE_END)}><PrizeCell prize={row.prize} /></td>}
    </tr>
  );
}

/** Đầu bảng xếp hạng, dùng chung cho trang Giải đấu và trang chi tiết (`withPrize`: thêm cột Giải thưởng) */
export function BoardHead({ withPrize }: { withPrize?: boolean }) {
  return (
    <>
      {withPrize
        ? <colgroup><col className="w-[9%]" /><col className="w-[25%]" /><col className="w-[16%]" /><col className="w-[24%]" /><col className="w-[26%]" /></colgroup>
        : <colgroup><col className="w-[13%]" /><col className="w-[41%]" /><col className="w-[21%]" /><col className="w-[25%]" /></colgroup>}
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="py-2 pr-3 pl-2 font-medium">Hạng</th>
          <th className="py-2 pr-3 font-medium">Biệt danh</th>
          <th className="py-2 pr-3 text-right font-medium">ROI</th>
          <th className={cx("py-2 text-right font-medium", withPrize ? "pr-8" : "pr-2")}><span className="sm:hidden">Phiên</span><span className="max-sm:hidden">Phiên có lệnh</span></th>
          {withPrize && <th className="py-2 font-medium">Giải thưởng</th>}
        </tr>
      </thead>
    </>
  );
}
