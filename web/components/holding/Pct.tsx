import { cx } from "@/components/ui/Card";
import { fmtPct2 } from "@/lib/format";
import css from "./Holding.module.css";

export const toneOf = (v: number) => (v > 0 ? css.up : v < 0 ? css.down : undefined);

/** Phần trăm có dấu, hai chữ số, màu theo lãi lỗ */
export const Pct = ({ value, className }: { value: number; className?: string }) => <strong className={cx(toneOf(value), className)}>{fmtPct2(value)}</strong>;
