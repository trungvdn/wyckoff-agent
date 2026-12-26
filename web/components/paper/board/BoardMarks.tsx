// Ký hiệu nhỏ của Bảng giá: thước biên độ, nét giá 30 phiên, cán cân dư mua bán. Chỉ là hình vẽ từ số do server trả.
import { memo } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtInt } from "@/lib/format";
import type { PaperBoardRow } from "@/lib/types";
import { tone } from "./boardModel";

/**
 * Thước biên độ: hai đầu là sàn (xanh lơ) và trần (tím), vạch vàng là tham chiếu, thanh xám là khoảng thấp – cao trong
 * ngày, vạch đậm là giá khớp. Thay năm cột số ở chế độ Tiêu điểm.
 */
export const BandTrack = memo(function BandTrack({ r, className }: { r: PaperBoardRow; className?: string }) {
  if (r.floor == null || r.ceiling == null || r.ref == null || r.ceiling <= r.floor) return <span className="text-faint">-</span>;
  const { floor, ceiling } = r;
  const at = (x: number) => Math.min(100, Math.max(0, ((x - floor) / (ceiling - floor)) * 100));
  const label = `Sàn ${fmtBoardPrice(floor)}, tham chiếu ${fmtBoardPrice(r.ref)}, trần ${fmtBoardPrice(ceiling)}`
    + (r.price == null ? ", chưa khớp lệnh" : `, thấp ${fmtBoardPrice(r.low)}, cao ${fmtBoardPrice(r.high)}, giá ${fmtBoardPrice(r.price)}`);
  return (
    <div role="img" aria-label={label} title={label} className={cx("relative h-[18px]", className)}>
      <span className="absolute inset-x-0 top-2 h-0.5 bg-line-strong" />
      <span className="absolute top-[5px] left-0 h-2 w-0.5 bg-floor" />
      <span className="absolute top-[5px] right-0 h-2 w-0.5 bg-ceiling" />
      {r.low != null && r.high != null && (
        <span className="absolute top-[7px] h-1 rounded-full bg-faint" style={{ left: `${at(r.low)}%`, width: `${at(r.high) - at(r.low)}%` }} />
      )}
      <span className="absolute top-1 h-2.5 w-px bg-ref" style={{ left: `${at(r.ref)}%` }} />
      {r.price != null && (
        <span className={cx("absolute top-1 -ml-0.5 h-2.5 w-1 rounded-[1px] bg-current", tone(r.price_state))} style={{ left: `${at(r.price)}%` }} />
      )}
    </div>
  );
});

/** Đóng cửa 30 phiên gần nhất, co theo cao thấp của chính mã: chỉ để thấy hình dáng. */
export const Spark = memo(function Spark({ v }: { v: number[] | undefined }) {
  if (!v || v.length < 2) return <span className="block h-[22px] w-14" />;
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  return (
    <svg aria-hidden="true" viewBox="0 0 56 22" className="ml-auto block h-[22px] w-14 text-muted">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round"
        points={v.map((x, i) => `${((i / (v.length - 1)) * 55 + 0.5).toFixed(1)},${(20 - ((x - lo) / span) * 18).toFixed(1)}`).join(" ")} />
    </svg>
  );
});

/** Tỷ lệ tổng dư mua và dư bán ở 3 mức giá tốt nhất. */
export const Balance = memo(function Balance({ bid, offer }: { bid: number | null; offer: number | null }) {
  if (!bid && !offer) return <span className="text-faint">-</span>;
  const label = `Dư mua ${fmtInt(bid ?? 0)}, dư bán ${fmtInt(offer ?? 0)} (3 mức giá)`;
  return (
    <span role="img" aria-label={label} title={label} className="ml-auto flex h-[5px] w-14 gap-0.5">
      {!!bid && <span className="rounded-[1px] bg-pos" style={{ flexGrow: bid, flexBasis: 0 }} />}
      {!!offer && <span className="rounded-[1px] bg-neg" style={{ flexGrow: offer, flexBasis: 0 }} />}
    </span>
  );
});

/** Chấm Đang giữ trên các dòng của bảng, cùng màu với thẻ ở ngăn chi tiết; không dùng xanh, đỏ của giá. */
export const HeldDot = () => (
  <span role="img" aria-label="Đang giữ" title="Đang giữ" className="size-1.5 shrink-0 rounded-full bg-attn" />
);

/** Thẻ Đang giữ ở ngăn chi tiết. */
export const HeldTag = ({ className }: { className?: string }) => (
  <span className={cx("inline-flex h-5 items-center rounded bg-attn px-1.5 text-xs font-semibold whitespace-nowrap text-on-attn", className)}>Đang giữ</span>
);
