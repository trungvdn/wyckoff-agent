// Ảnh chụp số của phiên đang hiện ở phần Chỉ số trang VN-Index: phiên DNSE mới hơn phân tích thì lấy số trong phiên của thẻ
// chỉ số, còn lại lấy phiên đã đóng gần nhất của `/api/market`; độ rộng chỉ ghép khi cùng phiên.
import type { BreadthState, MarketIndexCard, MarketOverview } from "@/lib/types";

export type Snapshot = {
  source: "live" | "close";
  day: string;
  value: number | null;
  change: number | null;
  change_pct: number | null;
  ref: number | null;
  o: number | null; h: number | null; l: number | null;
  volume: number | null;
  value_vnd: number | null;
  value_kind: "actual" | "estimated" | "none";
  vol_ratio: number | null;
  breadth: Record<BreadthState, number> | null;
};

export function buildSnapshot(d: MarketOverview, card: MarketIndexCard | undefined,
  today: { date: string; open: number; high: number; low: number } | undefined,
  breadth: { day: string | null; counts: Record<BreadthState, number> | null; value: number | null }): Snapshot {
  const last = d.bars.at(-1);
  // Phiên DNSE mới hơn phân tích (trong phiên, hoặc sau phiên khi máy chủ chưa đồng bộ): số của thanh chỉ số
  const useLive = card && card.current_index != null && card.points_day > d.as_of;
  if (useLive) {
    const c = card!;
    // Mở, cao, thấp: gộp ở server từ nến phút và luồng trực tiếp; thiếu thì dùng nến ngày gộp từ nến phút
    const ohlc = c.day_ohlc ?? (today && today.date === c.points_day ? today : null);
    const realtimeBreadth = c.source === "realtime" && c.breadth_session === c.points_day;
    const sameBreadth = breadth.day === c.points_day;
    return {
      source: "live", day: c.points_day, value: c.current_index, change: c.change, change_pct: c.change_pct, ref: c.ref_index,
      o: ohlc?.open ?? null, h: ohlc?.high ?? null, l: ohlc?.low ?? null,
      volume: c.total_volume, value_vnd: c.total_value,
      value_kind: c.total_value == null ? "none" : c.value_estimated ? "estimated" : "actual",
      vol_ratio: null,
      breadth: realtimeBreadth
        ? { ceiling: c.breadth.ceilings, up: c.breadth.advances - c.breadth.ceilings, unchanged: c.breadth.unchanged, down: c.breadth.declines - c.breadth.floors, floor: c.breadth.floors }
        : sameBreadth ? breadth.counts : null,
    };
  }
  const sameBreadth = breadth.day === d.as_of;
  return {
    source: "close", day: d.as_of, value: d.close, change: d.change, change_pct: d.change_pct,
    ref: d.bars.length > 1 ? d.bars[d.bars.length - 2].c : null,
    o: last?.o ?? null, h: last?.h ?? null, l: last?.l ?? null,
    volume: last?.v ?? null, value_vnd: sameBreadth ? breadth.value : null,
    value_kind: sameBreadth && breadth.value != null ? "estimated" : "none",
    vol_ratio: last?.vma ? last.v / last.vma : null,
    breadth: sameBreadth ? breadth.counts : null,
  };
}
