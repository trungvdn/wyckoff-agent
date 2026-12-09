// Biểu đồ nến của tình huống (Bản Lĩnh Vào Lệnh, #103): 30 phiên trước và nến hôm nay (nếu đang trong phiên), volume,
// đường hỗ trợ, kháng cự, tham chiếu và mức giá dự kiến khớp. SVG tĩnh, không tương tác, màu từ token; dữ liệu do server
// dựng tất định (`wyckoff/order_drill.py::chart_of`). Server Component được: không có state.
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice } from "@/lib/format";
import type { DrillBrief } from "@/lib/games/order";

// Hai khổ: rộng (640, đủ 31 nến) cho màn lớn; gọn (360, 20 nến gần nhất, chữ to hơn) cho điện thoại để nhãn đọc được
const SIZES = {
  wide: { W: 640, H: 250, PAD_R: 58, PRICE_H: 178, VOL_TOP: 192, VOL_H: 46, bars: 0, fs: 10, font: "text-[10px]", tag: "text-[11px]" },
  compact: { W: 360, H: 250, PAD_R: 50, PRICE_H: 182, VOL_TOP: 196, VOL_H: 44, bars: 20, fs: 12, font: "text-[12px]", tag: "text-[12px]" },
} as const;

export function DrillChart({ brief, className, compact = false }: { brief: DrillBrief; className?: string; compact?: boolean }) {
  const { W, H, PAD_R, PRICE_H, VOL_TOP, VOL_H, bars: keep, fs, font, tag } = SIZES[compact ? "compact" : "wide"];
  const bars = keep ? brief.bars.slice(-keep) : brief.bars;
  const levels = [brief.support, brief.resistance, brief.ref, brief.indicative];
  const lo = Math.min(...bars.map((b) => b.l), ...levels);
  const hi = Math.max(...bars.map((b) => b.h), ...levels);
  const span = hi - lo || 1;
  const y = (p: number) => 20 + ((hi - p) / span) * (PRICE_H - 28);
  const slot = (W - PAD_R) / bars.length;
  const body = Math.max(3, slot * 0.62);
  const vMax = Math.max(...bars.map((b) => b.v), 1);
  const lines = [
    { p: brief.resistance, label: "Kháng cự", cls: "stroke-neg", text: "fill-neg", dash: "5 4" },
    { p: brief.support, label: "Hỗ trợ", cls: "stroke-pos", text: "fill-pos", dash: "5 4" },
    { p: brief.ref, label: "TC", cls: "stroke-ref", text: "fill-ref", dash: "2 3" },
  ];
  const ix = W - PAD_R + 4;
  return (
    <figure className={cx("m-0", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="block h-auto w-full"
        aria-label={`Biểu đồ nến ${brief.symbol} ${bars.length} phiên: hỗ trợ ${fmtBoardPrice(brief.support)}, kháng cự ${fmtBoardPrice(brief.resistance)}, tham chiếu ${fmtBoardPrice(brief.ref)}, ${brief.indicative_label.toLowerCase()} ${fmtBoardPrice(brief.indicative)}`}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={W - PAD_R} y1={8 + f * (PRICE_H - 16)} y2={8 + f * (PRICE_H - 16)} className="stroke-grid" strokeWidth={1} />
        ))}
        {lines.map((l) => (
          <g key={l.label}>
            <line x1={0} x2={W - PAD_R} y1={y(l.p)} y2={y(l.p)} className={l.cls} strokeWidth={1.2} strokeDasharray={l.dash} opacity={0.85} />
          </g>
        ))}
        {bars.map((b, i) => {
          const x = i * slot + slot / 2;
          const up = b.c >= b.o;
          const tone = up ? "fill-pos stroke-pos" : "fill-neg stroke-neg";
          const top = y(Math.max(b.o, b.c));
          const h = Math.max(1.2, Math.abs(y(b.o) - y(b.c)));
          const vh = (b.v / vMax) * VOL_H;
          return (
            <g key={i} className={tone} opacity={b.today ? 1 : 0.88}>
              <line x1={x} x2={x} y1={y(b.h)} y2={y(b.l)} strokeWidth={1.2} />
              <rect x={x - body / 2} y={top} width={body} height={h} rx={1} />
              <rect x={x - body / 2} y={VOL_TOP + VOL_H - vh} width={body} height={vh} opacity={b.today ? 0.75 : 0.35} stroke="none" />
              {b.today && <rect x={x - slot / 2} y={2} width={slot} height={VOL_TOP + VOL_H - 2} className="fill-game-order/10 stroke-game-order" strokeDasharray="3 3" />}
            </g>
          );
        })}
        {/* Nhãn đường vẽ sau nến, trên nền mờ cùng màu thẻ: nến không đè lên chữ */}
        {lines.map((l) => {
          const text = `${l.label} ${fmtBoardPrice(l.p)}`;
          const w = text.length * fs * 0.6 + 8;
          return (
            <g key={`nhan-${l.label}`}>
              <rect x={2} y={y(l.p) - fs - 5} width={w} height={fs + 5} rx={3} className="fill-game-elev-1" opacity={0.85} />
              <text x={6} y={y(l.p) - 4.5} className={cx(l.text, font, "font-semibold")}>{text}</text>
            </g>
          );
        })}
        {/* Mức giá dự kiến khớp (ATO, ATC) hoặc giá khớp gần nhất, ghim ở cột phải */}
        <line x1={W - PAD_R - 6} x2={W - PAD_R + 2} y1={y(brief.indicative)} y2={y(brief.indicative)} className="stroke-game-order" strokeWidth={2} />
        <rect x={ix} y={y(brief.indicative) - 9} width={PAD_R - 6} height={18} rx={4} className="fill-game-order" />
        <text x={ix + (PAD_R - 6) / 2} y={y(brief.indicative) + 4} textAnchor="middle" className={cx("fill-bg font-mono font-bold", tag)}>
          {fmtBoardPrice(brief.indicative)}
        </text>
        <text x={4} y={VOL_TOP + 9} className="fill-muted text-[9px]">Khối lượng</text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
        <span>{bars.length} phiên gần nhất{bars.at(-1)?.today ? ", nến cuối là phiên hôm nay đang chạy" : ""}</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-2.5 w-3 rounded-sm bg-game-order" />{brief.indicative_label}</span>
      </figcaption>
    </figure>
  );
}
