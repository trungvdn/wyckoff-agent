import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CaptionChunk, WordTiming, chunkWords } from "../lib/captions";
import { useLayout } from "../lib/layout";
import { COLORS, FONT_FAMILY, RADIUS, STYLE } from "../theme";
import { hexToRgba } from "./DarkGridBackground";

type Props = {
  /** Thời gian từng từ tính từ đầu video; đặt component ở cấp ngoài cùng, không trong Sequence. */
  words: WordTiming[];
  maxWords?: number;
};

/** Phụ đề karaoke ở 1/3 dưới: 4–6 từ mỗi nhịp, từ đang đọc nền vàng chữ đen. */
export const KaraokeSubtitle: React.FC<Props> = ({ words, maxWords: maxIn = 5 }) => {
  // `ca-cau`: nhịp dài hơn, không tô từ đang đọc; `tat`: không phụ đề
  const whole = STYLE.subtitles === "ca-cau";
  const maxWords = whole ? Math.max(maxIn, 9) : maxIn;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { subtitle } = useLayout();
  const chunks = useMemo(() => chunkWords(words, maxWords), [words, maxWords]);
  const nowMs = (frame / fps) * 1000;

  const index = findChunk(chunks, nowMs);
  if (index === -1 || STYLE.subtitles === "tat") return null;
  const chunk = chunks[index];
  const chunkFrame = Math.round((chunk.startMs / 1000) * fps);
  const pop = spring({ frame: frame - chunkFrame, fps, config: { damping: 14, stiffness: 200 } });

  return (
    <div
      style={{
        position: "absolute",
        top: subtitle.top,
        left: subtitle.left,
        width: subtitle.width,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: COLORS.subtitleBox,
          border: `2px solid ${COLORS.cardBorder}`,
          borderRadius: RADIUS,
          padding: "22px 28px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "10px 8px",
          maxWidth: "100%",
          fontFamily: FONT_FAMILY,
          fontSize: subtitle.fontSize,
          fontWeight: 900,
          lineHeight: 1.2,
          boxShadow: STYLE.light ? "0 12px 30px rgba(15, 23, 42, 0.15)" : "0 20px 50px rgba(0, 0, 0, 0.6)",
          opacity: interpolate(pop, [0, 0.5], [0, 1], { extrapolateRight: "clamp" }),
          transform: `scale(${interpolate(pop, [0, 1], [0.9, 1])})`,
        }}
      >
        {chunk.words.map((word, i) => {
          const active = !whole && nowMs >= word.startMs && (nowMs < word.endMs || i === chunk.words.length - 1);
          const spoken = nowMs >= word.endMs;
          return (
            <span
              key={`${word.startMs}-${i}`}
              style={{
                padding: "2px 14px",
                borderRadius: 12,
                background: active ? COLORS.accent : "transparent",
                color: active ? COLORS.onAccent : spoken || whole ? COLORS.text : hexToRgba(COLORS.text, 0.55),
                transform: active ? "scale(1.06)" : "none",
              }}
            >
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Nhịp đang hiện: giữ tới khi nhịp sau bắt đầu, tối đa 600 ms sau từ cuối. */
const findChunk = (chunks: CaptionChunk[], nowMs: number): number => {
  for (let i = chunks.length - 1; i >= 0; i--) {
    if (nowMs >= chunks[i].startMs) {
      const next = chunks[i + 1];
      const until = next ? Math.min(next.startMs, chunks[i].endMs + 600) : chunks[i].endMs + 600;
      return nowMs < until ? i : -1;
    }
  }
  return -1;
};
