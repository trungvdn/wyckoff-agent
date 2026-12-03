import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { useLayout } from "../lib/layout";
import { COLORS, STYLE } from "../theme";

type Props = {
  /** Màu ánh sáng tỏa phía sau thẻ chính. */
  glowColor?: string;
  /** Tâm vùng sáng theo % chiều cao màn hình. */
  glowY?: number;
};

/** Nền đen than, lưới chấm bi trắng 6% và vùng sáng mờ phía sau thẻ. */
export const DarkGridBackground: React.FC<Props> = ({ glowColor = COLORS.accent, glowY }) => {
  const frame = useCurrentFrame();
  const { glow } = useLayout();
  const y = glowY ?? glow.y;
  // Vùng sáng "thở" rất chậm để nền không đứng im tuyệt đối.
  const breathe = interpolate(Math.sin(frame / 45), [-1, 1], [0.1, 0.16]);
  const drift = (frame * 0.15) % 36;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.background }}>
      {STYLE.grid ? <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(${COLORS.dot} 2px, transparent 2.6px)`,
          backgroundSize: "36px 36px",
          backgroundPosition: `0 ${drift}px`,
        }}
      /> : null}
      {STYLE.glow ? <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse ${glow.w}% ${glow.h}% at ${glow.x}% ${y}%, ${hexToRgba(glowColor, breathe)}, transparent 70%)`,
        }}
      /> : null}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 120% 80% at 50% 50%, transparent 55%, ${STYLE.light ? "rgba(15, 23, 42, 0.08)" : "rgba(0, 0, 0, 0.55)"} 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};

export const hexToRgba = (hex: string, alpha: number): string => {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
