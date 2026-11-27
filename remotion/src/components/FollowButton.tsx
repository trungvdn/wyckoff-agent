import React from "react";
import { Plus } from "lucide-react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONT_FAMILY } from "../theme";
import { hexToRgba } from "./DarkGridBackground";

type Props = {
  label?: string;
  delay?: number;
};

/** Nút "Follow" vàng phát sáng, nảy vào rồi nhịp đập nhẹ; có vòng sáng lan ra mỗi giây. */
export const FollowButton: React.FC<Props> = ({ label = "Follow Kênh", delay = 0 }) => {
  const frame = useCurrentFrame() - delay;
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 9, stiffness: 150 } });
  const pulse = 1 + 0.045 * Math.sin(frame / 5);
  const ripple = (frame % fps) / fps;

  return (
    <div style={{ position: "relative", display: "flex", justifyContent: "center", fontFamily: FONT_FAMILY }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 999,
          border: `4px solid ${hexToRgba(COLORS.accent, 0.8 * (1 - ripple))}`,
          transform: `scale(${1 + ripple * 0.35})`,
          opacity: frame > 10 ? 1 : 0,
        }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: "30px 64px",
          borderRadius: 999,
          background: COLORS.accent,
          color: COLORS.background,
          fontSize: 72,
          fontWeight: 900,
          boxShadow: `0 0 ${50 + 30 * Math.sin(frame / 5)}px ${hexToRgba(COLORS.accent, 0.6)}, 0 20px 40px rgba(0, 0, 0, 0.6)`,
          transform: `scale(${interpolate(enter, [0, 1], [0.3, 1]) * pulse})`,
          opacity: interpolate(frame, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        {label}
        <Plus size={72} strokeWidth={3.4} color={COLORS.background} />
      </div>
    </div>
  );
};
