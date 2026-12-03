import React from "react";
import type { LucideIcon } from "lucide-react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, Tone, toneColor } from "../theme";
import { hexToRgba } from "./DarkGridBackground";

type Props = {
  /** Số frame chờ trước khi thẻ trượt lên (tính trong Sequence chứa thẻ). */
  delay?: number;
  icon?: LucideIcon;
  iconTone?: Tone;
  /** Nhãn nhỏ phía trên số liệu. */
  label?: string;
  /** Số liệu hoặc câu chính cỡ lớn. */
  value?: string;
  valueTone?: Tone;
  valueSize?: number;
  /** Dòng chú thích dưới số liệu. */
  caption?: string;
  /** Gạch ngang màu đỏ cho quan niệm sai lầm, chạy ở frame này (tính từ lúc thẻ xuất hiện). */
  strikeAt?: number;
  /** Viền phát sáng theo màu, ví dụ thẻ kết luận. */
  glowTone?: Tone;
  width?: number | string;
  /** Bố cục ngang: icon bên trái, chữ bên phải (dùng cho dòng chi tiêu). */
  row?: boolean;
  /** Cỡ gọn cho dòng `row` khi cột phải chia đôi với hình minh họa (`SplitStage`): icon, chữ nhỏ hơn. */
  compact?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
};

/** Thẻ giao diện bo góc 20px, trượt lên với độ nảy spring. */
export const AnimatedUICard: React.FC<Props> = ({
  delay = 0,
  icon: Icon,
  iconTone = "accent",
  label,
  value,
  valueTone = "text",
  valueSize = 96,
  caption,
  strikeAt,
  glowTone,
  width = "100%",
  row = false,
  compact = false,
  style,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame - delay;

  const enter = spring({ frame: local, fps, config: { damping: 11, stiffness: 120, mass: 0.9 } });
  const opacity = interpolate(local, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const strike =
    strikeAt === undefined
      ? 0
      : interpolate(local, [strikeAt, strikeAt + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const glow = glowTone ? toneColor(glowTone) : null;
  const iconColor = toneColor(iconTone);

  return (
    <div
      style={{
        width,
        boxSizing: "border-box",
        background: COLORS.card,
        border: `2px solid ${glow ?? COLORS.cardBorder}`,
        borderRadius: RADIUS,
        boxShadow: glow ? `${CARD_SHADOW}, 0 0 60px ${hexToRgba(glow, 0.35)}` : CARD_SHADOW,
        padding: row ? (compact ? "14px 24px" : "30px 36px") : "48px 44px",
        fontFamily: FONT_FAMILY,
        color: COLORS.text,
        opacity,
        transform: `translateY(${interpolate(enter, [0, 1], [140, 0])}px) scale(${interpolate(enter, [0, 1], [0.92, 1])})`,
        display: "flex",
        flexDirection: row ? "row" : "column",
        alignItems: "center",
        gap: row ? (compact ? 20 : 30) : 22,
        textAlign: row ? "left" : "center",
        ...style,
      }}
    >
      {Icon ? (
        <div
          style={{
            width: row ? (compact ? 60 : 96) : 132,
            height: row ? (compact ? 60 : 96) : 132,
            flexShrink: 0,
            borderRadius: RADIUS,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: hexToRgba(iconColor, 0.12),
            border: `2px solid ${hexToRgba(iconColor, 0.35)}`,
          }}
        >
          <Icon size={row ? (compact ? 34 : 52) : 72} color={iconColor} strokeWidth={2.2} />
        </div>
      ) : null}

      {label || value || caption ? (
        <div style={{ flex: row ? 1 : undefined, display: "flex", flexDirection: "column", gap: 10 }}>
          {label ? (
            <div style={{ fontSize: row ? (compact ? 32 : 40) : 38, fontWeight: 700, color: row ? COLORS.text : COLORS.textMuted }}>
              {label}
            </div>
          ) : null}
          {value ? (
            <div style={{ position: "relative", display: "inline-block", alignSelf: row ? "flex-start" : "center" }}>
              <div
                style={{
                  fontSize: valueSize,
                  fontWeight: 900,
                  lineHeight: 1.05,
                  color: toneColor(valueTone),
                  opacity: strikeAt === undefined ? 1 : interpolate(strike, [0, 1], [1, 0.55]),
                }}
              >
                {value}
              </div>
              {strikeAt !== undefined ? (
                <div
                  style={{
                    position: "absolute",
                    left: -8,
                    top: "52%",
                    height: 10,
                    borderRadius: 5,
                    width: `calc(${strike * 100}% + 16px)`,
                    background: COLORS.loss,
                    boxShadow: `0 0 20px ${hexToRgba(COLORS.loss, 0.7)}`,
                    transform: "rotate(-4deg)",
                  }}
                />
              ) : null}
            </div>
          ) : null}
          {caption ? <div style={{ fontSize: compact ? 26 : 34, fontWeight: 500, color: COLORS.textMuted }}>{caption}</div> : null}
        </div>
      ) : null}

      {children}
    </div>
  );
};
