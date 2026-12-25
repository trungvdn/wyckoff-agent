import type { StageGroup } from "@/lib/types";

/** Chấm màu theo nhóm giai đoạn: tích lũy vàng sự kiện (như thẻ Giai đoạn), tăng xanh, phân phối tím, giảm đỏ. Chỉ chấm
 *  mang màu, chữ giữ màu thường để cột lặp nhiều dòng không quá nổi. */
export const STAGE_DOT: Record<StageGroup, string> = {
  Accumulation: "bg-event",
  "Re-accumulation": "bg-event",
  Markup: "bg-pos",
  Distribution: "bg-stage-dist",
  "Re-distribution": "bg-stage-dist",
  Markdown: "bg-neg",
  unclear: "bg-faint",
};
