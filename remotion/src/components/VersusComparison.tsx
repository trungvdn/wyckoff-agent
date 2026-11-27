import React from "react";
import type { LucideIcon } from "lucide-react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, Tone, toneColor } from "../theme";
import { hexToRgba } from "./DarkGridBackground";

export type VersusSide = {
  title: string;
  /** Kết quả ngắn, ví dụ "Mất đi". */
  verdict: string;
  tone: Tone;
  icon: LucideIcon;
  /** Điểm để tự chọn cột tối ưu hơn; cột điểm cao hơn được viền xanh ngọc. */
  score: number;
  /** Chiều cao cột tiền theo thời gian (0..1), vẽ dần từ trái sang phải; bỏ trống thì không vẽ cột. */
  bars?: number[];
  notes?: string[];
};

type Props = {
  left: VersusSide;
  right: VersusSide;
  /** Frame cột trái, cột phải xuất hiện và frame làm nổi bật cột thắng. */
  leftAt?: number;
  rightAt?: number;
  highlightAt?: number;
};

/** Thẻ đối đầu hai cột, tự viền xanh ngọc cột có điểm cao hơn. */
export const VersusComparison: React.FC<Props> = ({ left, right, leftAt = 0, rightAt = 20, highlightAt = 60 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const winner: "left" | "right" | null = left.score === right.score ? null : left.score > right.score ? "left" : "right";
  const highlight = spring({ frame: frame - highlightAt, fps, config: { damping: 14 } });
  const vsIn = spring({ frame: frame - rightAt - 6, fps, config: { damping: 9, stiffness: 160 } });

  return (
    <div style={{ position: "relative", display: "flex", gap: 28, width: "100%", fontFamily: FONT_FAMILY }}>
      <Column side={left} appearAt={leftAt} highlightAt={highlightAt} highlight={highlight} isWinner={winner === "left"} hasWinner={winner !== null} />
      <Column side={right} appearAt={rightAt} highlightAt={highlightAt} highlight={highlight} isWinner={winner === "right"} hasWinner={winner !== null} />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 110,
          width: 96,
          height: 96,
          marginLeft: -48,
          borderRadius: 48,
          background: COLORS.accent,
          color: COLORS.background,
          fontSize: 38,
          fontWeight: 900,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: `0 0 40px ${hexToRgba(COLORS.accent, 0.55)}`,
          transform: `scale(${vsIn})`,
        }}
      >
        VS
      </div>
    </div>
  );
};

type ColumnProps = {
  side: VersusSide;
  appearAt: number;
  highlightAt: number;
  highlight: number;
  isWinner: boolean;
  /** Hai cột bằng điểm thì không cột nào bị làm mờ. */
  hasWinner: boolean;
};

const Column: React.FC<ColumnProps> = ({ side, appearAt, highlightAt, highlight, isWinner, hasWinner }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - appearAt, fps, config: { damping: 12, stiffness: 120 } });
  const color = toneColor(side.tone);
  const Icon = side.icon;

  // Cột thua mờ đi khi cột thắng được làm nổi bật.
  const dim = isWinner || !hasWinner ? 1 : interpolate(highlight, [0, 1], [1, 0.55]);
  const border = isWinner
    ? `3px solid ${interpolateColor(highlight, COLORS.cardBorder, COLORS.gain)}`
    : `3px solid ${COLORS.cardBorder}`;
  const glow = isWinner ? `, 0 0 ${70 * highlight}px ${hexToRgba(COLORS.gain, 0.45 * highlight)}` : "";

  return (
    <div
      style={{
        flex: 1,
        background: COLORS.card,
        border,
        borderRadius: RADIUS,
        boxShadow: CARD_SHADOW + glow,
        padding: "30px 24px 28px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        color: COLORS.text,
        opacity: interpolate(frame - appearAt, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * dim,
        transform: `translateY(${interpolate(enter, [0, 1], [160, 0])}px) scale(${isWinner ? 1 + 0.04 * highlight : 1})`,
      }}
    >
      <div
        style={{
          width: 92,
          height: 92,
          borderRadius: RADIUS,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: hexToRgba(color, 0.12),
          border: `2px solid ${hexToRgba(color, 0.4)}`,
        }}
      >
        <Icon size={52} color={color} strokeWidth={2.2} />
      </div>
      <div style={{ fontSize: 40, fontWeight: 900, textAlign: "center", lineHeight: 1.15 }}>{side.title}</div>
      {side.bars ? <MoneyBars bars={side.bars} color={color} startAt={appearAt + 12} /> : null}
      <div style={{ fontSize: 42, fontWeight: 900, color, textAlign: "center", lineHeight: 1.1 }}>{side.verdict}</div>
      {side.notes?.map((note, i) => (
        <div
          key={note}
          style={{
            fontSize: 28,
            fontWeight: 500,
            color: COLORS.textMuted,
            textAlign: "center",
            opacity: interpolate(frame - highlightAt - 8 * i, [0, 10], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          {note}
        </div>
      ))}
      {isWinner ? (
        <div
          style={{
            marginTop: 6,
            padding: "8px 22px",
            borderRadius: 999,
            background: COLORS.gain,
            color: COLORS.background,
            fontSize: 28,
            fontWeight: 900,
            transform: `scale(${highlight})`,
          }}
        >
          TỐI ƯU HƠN
        </div>
      ) : null}
    </div>
  );
};

/** Cột tiền mọc lần lượt, thay cho biểu đồ nến. */
const MoneyBars: React.FC<{ bars: number[]; color: string; startAt: number }> = ({ bars, color, startAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const height = 150;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height, width: "100%", justifyContent: "center" }}>
      {bars.map((value, i) => {
        const grow = spring({ frame: frame - startAt - i * 7, fps, config: { damping: 15 } });
        return (
          <div
            key={i}
            style={{
              width: 42,
              height: Math.max(6, value * height * grow),
              borderRadius: "10px 10px 4px 4px",
              background: `linear-gradient(180deg, ${color}, ${hexToRgba(color, 0.35)})`,
              boxShadow: `0 0 18px ${hexToRgba(color, 0.35)}`,
            }}
          />
        );
      })}
    </div>
  );
};

const interpolateColor = (t: number, from: string, to: string): string => {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = parse(from);
  const b = parse(to);
  const mix = a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))));
  return `rgb(${mix.join(", ")})`;
};
