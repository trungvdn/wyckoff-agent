import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useLayout } from "../lib/layout";
import { COLORS, FONT_FAMILY, Tone, toneColor, STYLE } from "../theme";

type Props = {
  /** Dòng phụ chữ hoa nhỏ phía trên. */
  kicker: string;
  /** Tiêu đề chính; phần trong [ngoặc vuông] được tô màu nhấn. */
  title: string;
  highlightTone?: Tone;
  /** Cỡ chữ tiêu đề, giảm khi câu dài. */
  titleSize?: number;
};

const parseTitle = (title: string) =>
  title.split(/(\[[^\]]+\])/g).filter(Boolean).map((part) =>
    part.startsWith("[") ? { text: part.slice(1, -1), highlight: true } : { text: part, highlight: false },
  );

/** Tiêu đề ở 1/3 trên màn hình: dòng phụ rồi tiêu đề in hoa cực lớn. */
export const TopHeader: React.FC<Props> = ({ kicker, title, highlightTone = "accent", titleSize = 104 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { header } = useLayout();

  const kickerIn = spring({ frame, fps, config: { damping: 200 } });
  const titleIn = spring({ frame: frame - 4, fps, config: { damping: 13, stiffness: 140 } });
  const parts = parseTitle(title);

  return (
    <div
      style={{
        position: "absolute",
        top: header.top,
        left: header.left,
        width: header.width,
        height: header.height,
        display: "flex",
        flexDirection: "column",
        justifyContent: header.height ? "center" : "flex-start",
        textAlign: header.align,
        fontFamily: FONT_FAMILY,
      }}
    >
      <div
        style={{
          fontSize: 34,
          fontWeight: 700,
          letterSpacing: 6,
          textTransform: "uppercase",
          color: COLORS.textMuted,
          opacity: kickerIn,
          transform: `translateY(${interpolate(kickerIn, [0, 1], [-20, 0])}px)`,
          marginBottom: 22,
        }}
      >
        {kicker}
      </div>
      <div
        style={{
          fontSize: titleSize,
          lineHeight: 1.08,
          fontWeight: 900,
          textTransform: "uppercase",
          color: COLORS.text,
          letterSpacing: -1,
          whiteSpace: "pre-line",
          opacity: interpolate(titleIn, [0, 0.4], [0, 1], { extrapolateRight: "clamp" }),
          transformOrigin: header.align === "left" ? "left center" : "center",
          transform: `scale(${interpolate(titleIn, [0, 1], [0.85, 1])}) translateY(${interpolate(titleIn, [0, 1], [40, 0])}px)`,
          textShadow: STYLE.light ? "none" : "0 8px 30px rgba(0, 0, 0, 0.6)",
        }}
      >
        {parts.map((part, i) =>
          part.highlight ? (
            <span key={i} style={{ color: toneColor(highlightTone) }}>
              {part.text}
            </span>
          ) : (
            <span key={i}>{part.text}</span>
          ),
        )}
      </div>
    </div>
  );
};
