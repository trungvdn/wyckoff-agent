// Điều kiện của một kịch bản kèm số hiện tại (`pro.scenarios[].checks`): dùng ở thẻ Tổng quan, hộp Đánh giá kịch bản, hộp Wyckoff AI.
// Giá có đạt hay chưa do server so; khối lượng chỉ xét ở phiên giá qua mốc nên không có dấu đạt.
import { cx } from "@/components/ui/Card";
import type { ProCheck } from "@/lib/types";
import css from "./Pro.module.css";

const STATE = { yes: ["✓", "Đã đạt", "text-pos"], no: ["○", "Chưa đạt", "text-pro"], later: ["–", "Chưa tới lúc xét", "text-muted"] } as const;

export function CheckList({ items, wide }: {
  items: ProCheck[];
  /** Hai điều kiện nằm ngang khi đủ chỗ */
  wide?: boolean;
}) {
  return (
    <ul className={cx(css.checks, wide && css.pairs)}>
      {items.map((c) => {
        const [mark, state, tone] = STATE[c.met === null ? "later" : c.met ? "yes" : "no"];
        return (
          <li key={`${c.key}-${c.need}`}>
            <span aria-hidden="true" title={state} className={cx(css.checkMark, tone)}>{mark}</span>
            <span><span className="sr-only">{state}: </span><b>{c.need}</b><small>{c.now}{c.note ? `. ${c.note}.` : ""}</small></span>
          </li>
        );
      })}
    </ul>
  );
}
