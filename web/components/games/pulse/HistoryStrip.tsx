// Dải 20 phiên gần nhất trên mỗi luống của Dự Đoán Phiên Mai (#103). Luống chỉ số: cột lên xuống theo % thay đổi, tô màu theo ô mà
// phiên đó rơi vào. Luống khối lượng: cột so với trung bình 20 phiên (nét đứt), cột cuối là hôm nay.
import type { PulseStrip } from "@/lib/games/pulse";
import { fmtDateShort } from "@/lib/format";

const W = 400, H = 92;
const MAX_SWING = 2.4;       // % thay đổi chạm mép dải
const MIN_TOP = 1.9;         // khối lượng: mép trên ít nhất gấp chừng này trung bình

export function HistoryStrip({ strip, bed, edges }: { strip: PulseStrip | null; bed: 0 | 1; edges: number[] }) {
  if (!strip) return <p className="m-0 grid size-full place-items-center px-3 text-center text-sm text-muted">Chưa có số liệu 20 phiên gần nhất.</p>;
  const values = bed === 0 ? strip.index : strip.volume;
  const step = W / values.length;
  if (bed === 0) {
    const y = (v: number) => H / 2 - (Math.max(-MAX_SWING, Math.min(MAX_SWING, v)) / MAX_SWING) * (H / 2 - 5);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`VN-Index lên xuống 20 phiên, tới phiên ${fmtDateShort(strip.day)}`} className="block size-full">
        {edges.map((e) => <path key={e} d={`M0 ${y(e)}H${W}`} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" className="stroke-line-strong" />)}
        {values.map((v, i) => {
          const zone = edges.filter((e) => v > e).length;
          return <rect key={i} x={i * step + 3} width={step - 6} y={Math.min(y(0), y(v)) - 0.7} height={Math.abs(y(v) - y(0)) + 1.4} rx={1.5} style={{ fill: `var(--color-plot-index-${zone})` }} />;
        })}
      </svg>
    );
  }
  const top = Math.max(MIN_TOP, ...values);
  const y = (v: number) => H - (v / top) * (H - 20);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Khối lượng 20 phiên, cột cuối là phiên ${fmtDateShort(strip.day)}`} className="block size-full">
      {values.map((v, i) => {
        const now = i === values.length - 1;
        return <rect key={i} x={i * step + 3} width={step - 6} y={y(v)} height={H - y(v)} rx={1.5} opacity={now ? 1 : 0.6} style={{ fill: now ? "var(--color-game-pulse)" : "var(--color-plot-volume-2)" }} />;
      })}
      <path d={`M0 ${y(1)}H${W}`} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" className="stroke-fg-2" />
    </svg>
  );
}
