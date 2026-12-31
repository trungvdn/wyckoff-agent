import type { Analysis } from "./types";

/** Range vẽ khung vùng giá. API bản cũ chưa có `drawn` (web và API lên server lệch nhau) thì lấy range của cấu trúc hiện tại. */
export function boxRange(ranges: Analysis["ranges"]): Analysis["ranges"][number] | null {
  return ranges.find((r) => r.drawn ?? r.current) ?? null;
}

/** Các đoạn pha của cấu trúc đang vẽ khung vùng giá: từ đoạn chứa phiên đầu của khung (pha A có thể mở sớm hơn khung, ở SC) tới phiên
 * cuối. Pha của những range trước thuộc chu kỳ khác nên không vẽ cạnh khung hiện tại. Không có khung thì giữ mọi đoạn. */
export function structurePhases(d: Pick<Analysis, "phase_segments" | "ranges">): Analysis["phase_segments"] {
  const box = boxRange(d.ranges);
  return box ? d.phase_segments.filter((g) => g.i1 >= box.i0) : d.phase_segments;
}
