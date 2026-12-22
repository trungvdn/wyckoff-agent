// Phần dùng chung của trang Phương pháp Wyckoff: màu theo nhóm sự kiện, nhãn trạng thái, tông màu giai đoạn, range hiện tại.
// Chỉ sắp xếp và trình bày dữ liệu API trả về (`Analysis`), không tính lại sự kiện hay pha.
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtPrice } from "@/lib/format";
import type { Analysis, RangeBox, RevisionChange, StageInfo, StageSegment, WyckoffEvent } from "@/lib/types";

/** Nhóm sự kiện để tô màu badge và marker trên biểu đồ: cao trào (cam), phản ứng (xanh dương), phía cầu (xanh ngọc),
 *  phía cung (đỏ), Test (vàng). Cột giữa là tên token màu (`--color-<token>`) cho canvas của biểu đồ. */
const KIND_GROUPS: [RegExp, string, string][] = [
  [/^(PS|SC|BC|PSY)\b/, "evt-climax", "border-evt-climax/40 bg-evt-climax/12 text-evt-climax"],
  [/^(AR|ST)\b/, "evt-reaction", "border-evt-reaction/40 bg-evt-reaction/12 text-evt-reaction"],
  [/^(Spring|SOS|LPS|JAC|BU)\b/, "pos", "border-pos/40 bg-pos/12 text-pos"],
  [/^(UTAD|UT|SOW|LPSY)\b/, "neg", "border-neg/40 bg-neg/12 text-neg"],
  [/^Test\b/, "event", "border-event/40 bg-event/12 text-event"],
];

export const kindTone = (kind: string) => KIND_GROUPS.find(([re]) => re.test(kind))?.[2] ?? "border-line-strong bg-raised text-fg-2";

/** Token màu của nhóm sự kiện (vd. "evt-climax"), dùng cho marker vẽ bằng canvas. */
export const kindToken = (kind: string) => KIND_GROUPS.find(([re]) => re.test(kind))?.[1] ?? "fg-2";

/** Loại gốc để lọc trên biểu đồ: "SOW nội bộ" -> "SOW", "AR(d)" -> "AR(d)". */
export const baseKind = (kind: string) => kind.split(" ")[0].replace(/\?$/, "");

export function KindBadge({ kind, className }: { kind: string; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 min-w-11 items-center justify-center rounded-md border px-1.5 font-mono text-[11px] font-bold whitespace-nowrap", kindTone(kind), className)}>
      {kind}
    </span>
  );
}

export type EventStatus = RevisionChange["status"];

export const STATUS_LABEL: Record<EventStatus, string> = { potential: "Tiềm năng", developing: "Đang hình thành", confirmed: "Xác nhận", rejected: "Bác bỏ" };
export const STATUS_TEXT: Record<EventStatus, string> = { potential: "text-event", developing: "text-event", confirmed: "text-pos", rejected: "text-neg" };
export const STATUS_DOT: Record<EventStatus, string> = {
  potential: "border border-event bg-transparent",
  developing: "border border-event bg-event/40",
  confirmed: "bg-pos",
  rejected: "bg-neg",
};

export function StatusMark({ status, className }: { status: EventStatus; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap", STATUS_TEXT[status], className)}>
      <span aria-hidden="true" className={cx("size-1.5 flex-none rounded-full", STATUS_DOT[status])} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export interface Tone { badge: string; text: string; bar: string; border: string }

export const TONES: Record<"pos" | "neg" | "acc" | "dist" | "none", Tone> = {
  pos: { badge: "border-pos/40 bg-pos/12 text-pos", text: "text-pos", bar: "bg-pos", border: "border-pos" },
  neg: { badge: "border-neg/40 bg-neg/12 text-neg", text: "text-neg", bar: "bg-neg", border: "border-neg" },
  acc: { badge: "border-event/40 bg-event/12 text-event", text: "text-event", bar: "bg-event", border: "border-event" },
  dist: { badge: "border-stage-dist/40 bg-stage-dist/12 text-stage-dist", text: "text-stage-dist", bar: "bg-stage-dist", border: "border-stage-dist" },
  none: { badge: "border-line-strong bg-raised text-fg", text: "text-fg", bar: "bg-fg-2", border: "border-line-strong" },
};

/** Tông màu giai đoạn: Markup xanh, Markdown đỏ, trong range theo giả thuyết chính (tích lũy vàng, phân phối tím). */
export function stageTone(s: StageInfo): Tone {
  if (s.stage === "Markup") return TONES.pos;
  if (s.stage === "Markdown") return TONES.neg;
  if (s.view === "range") return s.primary === "distribution" ? TONES.dist : TONES.acc;
  return TONES.none;
}

/** Nhóm cấu trúc của một đoạn giai đoạn, dùng tô range trên biểu đồ (cùng màu dải giai đoạn ở đáy). */
export type StructureKind = "accumulation" | "reaccumulation" | "distribution" | null;

export function structureOf(kind: StageSegment["kind"]): StructureKind {
  if (kind.startsWith("reaccumulation")) return "reaccumulation";
  if (kind.startsWith("accumulation")) return "accumulation";
  if (kind.startsWith("distribution") || kind.startsWith("redistribution")) return "distribution";
  return null;
}

/** Đoạn giai đoạn có cấu trúc trùng nhiều phiên nhất với một range (nhãn do server đặt, vd. "Accumulation?").
 *  `lifecycle` đọc từ hậu tố của đoạn: `_potential` tiềm năng, `_developing` đang hình thành, còn lại đã xác nhận. */
export function rangeStructure(r: RangeBox, segments: StageSegment[]): { kind: StructureKind; label: string; lifecycle: EventStatus } | null {
  let best: { kind: StructureKind; label: string; seg: StageSegment["kind"]; overlap: number } | null = null;
  for (const s of segments) {
    const kind = structureOf(s.kind);
    if (!kind) continue;
    const overlap = Math.min(r.i1, s.i1) - Math.max(r.i0, s.i0);
    if (overlap >= 0 && (!best || overlap > best.overlap)) best = { kind, label: s.label, seg: s.kind, overlap };
  }
  if (!best) return null;
  const lifecycle: EventStatus = best.seg.endsWith("_potential") ? "potential" : best.seg.endsWith("_developing") ? "developing" : "confirmed";
  return { kind: best.kind, label: best.label, lifecycle };
}

/** Range của cấu trúc hiện tại; không có thì range gần nhất (đã thoát). */
export function currentRange(d: Analysis): { range: RangeBox; current: boolean } | null {
  const cur = d.ranges.find((r) => r.current);
  if (cur) return { range: cur, current: true };
  const last = [...d.ranges].sort((a, b) => b.i1 - a.i1)[0];
  return last ? { range: last, current: false } : null;
}

/** Sự kiện theo thời gian tăng dần (ổn định theo thứ tự API khi trùng ngày). */
export const byDate = (events: WyckoffEvent[]) => [...events].sort((a, b) => a.date.localeCompare(b.date));

/** Phần trăm chênh của `price` so với `ref`, null khi thiếu. */
export const distancePct = (price: number | null | undefined, ref: number | null | undefined) =>
  price == null || ref == null || ref <= 0 ? null : (price / ref - 1) * 100;

/** Câu hỏi gợi ý cho Hỏi Agent, ghép từ chính báo cáo hiện tại (giai đoạn, sự kiện mới nhất, kịch bản, mức vô hiệu). */
export function suggestQuestions(d: Analysis): string[] {
  const latest = byDate(d.events.filter((e) => e.status !== "rejected")).at(-1);
  const current = d.scenarios.items.find((x) => x.current);
  const invalid = d.levels.find((l) => l.type === "invalidate" && l.price != null);
  return [
    `Giai đoạn ${d.stage.title} của ${d.symbol} đang có những bằng chứng nào?`,
    latest && `Sự kiện ${latest.kind} ngày ${fmtDate(latest.date)} có đáng tin không?`,
    current && `Cần thấy điều gì để xác nhận kịch bản ${current.title}?`,
    invalid && `Vì sao mức ${fmtPrice(invalid.price)} làm giả thuyết hiện tại mất hiệu lực?`,
  ].filter((q): q is string => !!q);
}
