import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS, FONT_FAMILY, RADIUS, Tone, toneColor } from "../../theme";
import { hexToRgba } from "../DarkGridBackground";

/**
 * Biểu đồ minh họa giá và khối lượng cho video bài học (số giả định, không phải giá thật): nến vẽ dần theo `reveal`,
 * đường kháng cự / hỗ trợ và các dấu chú thích hiện đúng lúc lời đọc nhắc tới (`at` là frame trong cảnh).
 * Dùng ở nửa dưới cột phải (`SplitStage`), cỡ mặc định vừa vùng minh họa khổ ngang 910×360.
 */

export type ChartBar = { o: number; h: number; l: number; c: number; v: number };

export type ChartLine = { price: number; label: string; tone: Tone; at: number };

export type ChartMark =
  /** Tô sáng cột khối lượng của các phiên, kèm nhãn trên vùng khối lượng. */
  | { kind: "volume"; bars: number[]; label: string; tone: Tone; at: number }
  /** Mũi tên chỉ vào các phiên: `down` đặt trên đỉnh (thất bại, cung), `up` đặt dưới đáy (giữ được, cầu). */
  | { kind: "arrow"; bars: number[]; dir: "up" | "down"; label?: string; tone: Tone; at: number }
  /** Khung bao một đoạn phiên trên vùng giá, nhãn ở mép trên. */
  | { kind: "zone"; from: number; to: number; label: string; tone: Tone; at: number; labelAt?: "top" | "bottom" };

type Props = {
  bars: ChartBar[];
  lines?: ChartLine[];
  marks?: ChartMark[];
  /** Số nến đã vẽ theo frame: [[frame, số nến], ...] nội suy tuyến tính; mặc định vẽ hết trong 40 frame đầu. */
  reveal?: [number, number][];
  height?: number;
  /** Chú thích nhỏ góc trên trái, mặc định ghi rõ số minh họa. */
  note?: string;
  /** false: bỏ vùng khối lượng, giá chiếm cả chiều cao (biểu đồ chỉ gọi tên sự kiện). */
  volume?: boolean;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const W = 860;

export const PriceVolumeChart: React.FC<Props> = ({ bars, lines = [], marks = [], reveal, height = 330, note = "Minh họa, không phải giá thật", volume = true }) => {
  const frame = useCurrentFrame();
  const H = height - 28;
  // Chừa chỗ trên cho nhãn mũi tên chỉ xuống, chỗ dưới cho nhãn khối lượng (nhãn đặt dưới cột, không đè nến)
  const downLabels = marks.some((m) => m.kind === "arrow" && m.dir === "down" && m.label);
  const volLabels = marks.some((m) => m.kind === "volume");
  // Nhãn mũi tên chỉ lên nằm dưới đáy nến: chừa một dải giữa vùng giá và vùng khối lượng
  const upLabels = marks.some((m) => m.kind === "arrow" && m.dir === "up" && m.label);
  // Nhãn đường kháng cự nằm trên đường: chừa chỗ để không đè dòng chú thích khi không có dải nhãn mũi tên
  const priceTop = 30 + (downLabels ? 58 : lines.length ? 26 : 0);
  const upPad = upLabels ? 56 : 0;
  const bottomBand = volume && volLabels ? 34 : 4;
  const volH = volume ? (H - priceTop - upPad - bottomBand) * 0.26 : 0;
  const priceH = H - priceTop - upPad - bottomBand - volH - (volume ? 14 : 0);
  const volTop = priceTop + priceH + upPad + 14;
  const hi = Math.max(...bars.map((b) => b.h), ...lines.map((l) => l.price));
  const lo = Math.min(...bars.map((b) => b.l), ...lines.map((l) => l.price));
  const pad = (hi - lo) * 0.08;
  const y = (p: number) => priceTop + ((hi + pad - p) / (hi - lo + 2 * pad)) * priceH;
  const vmax = Math.max(...bars.map((b) => b.v));
  const step = (W - 20) / bars.length;
  const cx = (i: number) => 10 + step * i + step / 2;
  const bw = Math.max(5, step * 0.55);
  const pts = reveal ?? [[0, 0], [40, bars.length]];
  const shown = interpolate(frame, pts.map((p) => p[0]), pts.map((p) => p[1]), clamp);
  const on = (at: number) => interpolate(frame - at, [0, 10], [0, 1], clamp);
  const volHighlight = new Map<number, string>();
  for (const m of marks) if (m.kind === "volume" && frame >= m.at) for (const i of m.bars) volHighlight.set(i, toneColor(m.tone));

  return (
    <div
      style={{
        width: "100%",
        height,
        boxSizing: "border-box",
        padding: "14px 18px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `2px solid ${COLORS.cardBorder}`,
        fontFamily: FONT_FAMILY,
        position: "relative",
      }}
    >
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ overflow: "visible" }}>
        <text x={8} y={18} fontSize={20} fontWeight={600} fill={COLORS.textMuted}>{note}</text>
        {volume ? <text x={8} y={volTop + 18} fontSize={18} fontWeight={700} fill={COLORS.textMuted}>KL</text> : null}
        {lines.map((l) => {
          const k = on(l.at);
          const color = toneColor(l.tone);
          return (
            <g key={l.label} opacity={k}>
              <line x1={0} x2={W * k} y1={y(l.price)} y2={y(l.price)} stroke={color} strokeWidth={3} strokeDasharray="12 8" />
              <text x={6} y={y(l.price) - 10} fontSize={22} fontWeight={800} fill={color} stroke={COLORS.card} strokeWidth={6} paintOrder="stroke">
                {l.label}
              </text>
            </g>
          );
        })}
        {marks.map((m, k) =>
          m.kind === "zone" ? (
            <ZoneMark key={k} x1={cx(m.from) - step / 2} x2={cx(m.to) + step / 2} y1={priceTop - 4} y2={priceTop + priceH + 4} label={m.label} labelAt={m.labelAt ?? "top"} color={toneColor(m.tone)} k={on(m.at)} />
          ) : null,
        )}
        {bars.map((b, i) => {
          if (i >= shown) return null;
          const up = b.c >= b.o;
          const color = up ? COLORS.gain : COLORS.loss;
          const hl = volHighlight.get(i);
          const vh = (volH * b.v) / vmax;
          return (
            <g key={i}>
              <line x1={cx(i)} x2={cx(i)} y1={y(b.h)} y2={y(b.l)} stroke={color} strokeWidth={2.5} />
              <rect x={cx(i) - bw / 2} y={y(Math.max(b.o, b.c))} width={bw} height={Math.max(3, Math.abs(y(b.o) - y(b.c)))} fill={color} rx={2} />
              {volume ? <rect x={cx(i) - bw / 2} y={volTop + volH - vh} width={bw} height={vh} rx={2} fill={hl ?? hexToRgba(color, 0.4)} /> : null}
            </g>
          );
        })}
        {marks.map((m, k) => {
          if (m.kind === "volume") {
            const k2 = on(m.at);
            const color = toneColor(m.tone);
            const top = volTop - 6;
            // Phiên liền nhau gộp một khung; phiên rời nhau mỗi phiên một khung, nhãn đặt trên khung cuối
            const runs: number[][] = [];
            for (const i of [...m.bars].sort((a, b) => a - b)) {
              const last = runs[runs.length - 1];
              if (last && i === last[last.length - 1] + 1) last.push(i);
              else runs.push([i]);
            }
            const box = (r: number[]) => [cx(r[0]) - step / 2 - 2, cx(r[r.length - 1]) + step / 2 + 2];
            const [lx1, lx2] = box(runs[runs.length - 1]);
            const [fx1] = box(runs[0]);
            return (
              <g key={k} opacity={k2}>
                {runs.map((r) => {
                  const [x1, x2] = box(r);
                  return <rect key={r[0]} x={x1} y={top} width={x2 - x1} height={volH + 10} rx={8} fill="none" stroke={color} strokeWidth={2.5} strokeDasharray="8 6" />;
                })}
                <Label x={runs.length > 1 ? (fx1 + lx2) / 2 : (lx1 + lx2) / 2} y={volTop + volH + 32} text={m.label} color={color} />
              </g>
            );
          }
          if (m.kind === "arrow") {
            const k2 = on(m.at);
            const color = toneColor(m.tone);
            return (
              <g key={k} opacity={k2}>
                {m.bars.map((i, j) => {
                  const b = bars[i];
                  const tip = m.dir === "down" ? y(b.h) - 6 : y(b.l) + 6;
                  const tail = m.dir === "down" ? tip - 34 * k2 : tip + 34 * k2;
                  const head = m.dir === "down" ? -1 : 1;
                  return (
                    <g key={i}>
                      <line x1={cx(i)} x2={cx(i)} y1={tail} y2={tip + head * 2} stroke={color} strokeWidth={4} strokeLinecap="round" />
                      <path d={`M ${cx(i) - 9} ${tip - head * 12} L ${cx(i)} ${tip} L ${cx(i) + 9} ${tip - head * 12}`} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                      {m.label && j === m.bars.length - 1 ? <Label x={cx(i)} y={m.dir === "down" ? tail - 8 : tail + 26} text={m.label} color={color} /> : null}
                    </g>
                  );
                })}
              </g>
            );
          }
          return null;
        })}
      </svg>
    </div>
  );
};

const Label: React.FC<{ x: number; y: number; text: string; color: string }> = ({ x, y, text, color }) => {
  const w = text.length * 12 + 24;
  const cx = Math.min(Math.max(x, w / 2 + 2), W - w / 2 - 2);
  return (
    <g>
      <rect x={cx - w / 2} y={y - 22} width={w} height={30} rx={8} fill={hexToRgba(color, 0.18)} stroke={color} strokeWidth={1.5} />
      <text x={cx} y={y} textAnchor="middle" fontSize={20} fontWeight={800} fill={color} fontFamily={FONT_FAMILY}>
        {text}
      </text>
    </g>
  );
};

const ZoneMark: React.FC<{ x1: number; x2: number; y1: number; y2: number; label: string; labelAt: "top" | "bottom"; color: string; k: number }> = ({ x1, x2, y1, y2, label, labelAt, color, k }) => (
  <g opacity={k}>
    <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} rx={10} fill={hexToRgba(color, 0.08)} stroke={hexToRgba(color, 0.7)} strokeWidth={2} strokeDasharray="10 7" />
    <Label x={(x1 + x2) / 2} y={labelAt === "top" ? y1 + 26 : y2 - 8} text={label} color={color} />
  </g>
);

/**
 * Dựng nến từ giá đóng cửa: mở cửa bằng đóng cửa phiên trước, bóng nến `wick` (theo đơn vị giá) hoặc đỉnh, đáy ghi đè
 * qua `highs`, `lows` (chỉ số phiên -> giá) cho các phiên cần nhấn như Upthrust, Spring.
 */
export const barsFromCloses = (
  closes: number[],
  vols: number[],
  wick = 0.8,
  highs: Record<number, number> = {},
  lows: Record<number, number> = {},
  open0?: number,
): ChartBar[] =>
  closes.map((c, i) => {
    const o = i === 0 ? (open0 ?? c - 0.6) : closes[i - 1];
    const wob = ((i * 37) % 7) / 10;
    return {
      o,
      c,
      h: highs[i] ?? Math.max(o, c) + wick * (0.5 + wob),
      l: lows[i] ?? Math.min(o, c) - wick * (0.5 + (0.6 - wob)),
      v: vols[i] ?? 50,
    };
  });
