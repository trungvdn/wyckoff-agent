import React, { createContext, useContext } from "react";
import { Html5Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { WordTiming } from "../lib/captions";
import { PAPER } from "./look";
import { Hand, HandCaption } from "./kit";

/**
 * Phần dùng chung của cảnh phong cách Sổ tay giấy: thời gian từng từ của lời đọc (context), mốc hình theo từ (`useCue`),
 * phụ đề viết tay chạy theo từ, hiệu ứng âm thanh, tiêu đề.
 */

/** Thời gian từng từ của cảnh, tính từ lúc lời đọc bắt đầu; `offset` là khung bắt đầu lời đọc trong cảnh. */
export type SceneTiming = { words: WordTiming[]; offset: number };

const TimingContext = createContext<SceneTiming>({ words: [], offset: 0 });

export const SceneTimingProvider: React.FC<{ value: SceneTiming; children: React.ReactNode }> = ({ value, children }) => (
  <TimingContext.Provider value={value}>{children}</TimingContext.Provider>
);

const norm = (w: string) => w.toLowerCase().replace(/[.,:;!?…"“”()—-]/g, "");

/**
 * `cue(cụm từ, khung dự phòng, lần thứ)`: khung (trong cảnh) lúc lời đọc tới cụm từ. Chưa có giọng đọc (ảnh mẫu) hoặc
 * không tìm thấy thì trả khung dự phòng.
 */
export const useCue = () => {
  const { words, offset } = useContext(TimingContext);
  const { fps } = useVideoConfig();
  return (phrase: string, fallback: number, nth = 0): number => {
    const target = phrase.split(/\s+/).map(norm);
    let seen = 0;
    for (let i = 0; i + target.length <= words.length; i++) {
      if (target.every((t, k) => norm(words[i + k].text) === t)) {
        if (seen === nth) return offset + Math.round((words[i].startMs / 1000) * fps);
        seen++;
      }
    }
    return fallback;
  };
};

/**
 * Chia lời đọc thành cụm để phụ đề: tách theo dấu câu; vế dài hơn `max` từ thì chia đều thành các cụm gần bằng nhau
 * (không để sót một hai từ lẻ ở cụm sau); vế quá ngắn (dưới 3 từ) đi cùng vế sau.
 */
const chunk = (words: WordTiming[], max = 9): WordTiming[][] => {
  const clauses: WordTiming[][] = [];
  let cur: WordTiming[] = [];
  words.forEach((w) => {
    cur.push(w);
    if (/[.,:;!?…]$/.test(w.text)) {
      clauses.push(cur);
      cur = [];
    }
  });
  if (cur.length) clauses.push(cur);
  // Vế ngắn ("Ba,", "Một,") đi cùng vế sau; vế ngắn cuối cùng mới ghép vào vế trước
  const merged: WordTiming[][] = [];
  let carry: WordTiming[] = [];
  clauses.forEach((c) => {
    const joined = [...carry, ...c];
    if (joined.length < 3) carry = joined;
    else {
      merged.push(joined);
      carry = [];
    }
  });
  if (carry.length) {
    if (merged.length) merged[merged.length - 1].push(...carry);
    else merged.push(carry);
  }
  const out: WordTiming[][] = [];
  merged.forEach((c) => {
    const parts = Math.ceil(c.length / max);
    const size = Math.ceil(c.length / parts);
    for (let i = 0; i < c.length; i += size) out.push(c.slice(i, i + size));
  });
  return out;
};

/**
 * Phụ đề viết tay theo thời gian từng từ; từ đang đọc tô bút dạ. Chưa có giọng đọc thì dùng `fallback` (mốc ước tính).
 */
export const WordCaption: React.FC<{ fallback?: { text: string; from: number; to: number }[] }> = ({ fallback = [] }) => {
  const { words, offset } = useContext(TimingContext);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!words.length) {
    const part = fallback.find((p) => frame >= p.from && frame < p.to);
    if (!part) return null;
    const ws = part.text.split(" ");
    return <HandCaption words={ws} active={Math.min(ws.length - 1, Math.floor(((frame - part.from) / (part.to - part.from)) * ws.length))} />;
  }
  const ms = ((frame - offset) / fps) * 1000;
  const groups = chunk(words);
  const g = groups.find((grp, i) => {
    const nextStart = groups[i + 1]?.[0].startMs ?? Infinity;
    return ms >= grp[0].startMs - 120 && ms < nextStart - 120;
  });
  if (!g) return null;
  let active = 0;
  g.forEach((w, i) => {
    if (ms >= w.startMs - 40) active = i;
  });
  return <HandCaption words={g.map((w) => w.text)} active={active} />;
};

/** Hiệu ứng âm thanh ở khung `at` của cảnh (file ở public/<dir>/sfx/). */
/** Hiệu ứng âm thanh tại khung `at`; `duration` (khung) cắt file dài như tiếng bút chì, máy in theo độ dài hành động, có tắt dần 4 khung cuối. */
export const Sfx: React.FC<{ name: string; at: number; volume?: number; duration?: number; dir?: string }> = ({
  name,
  at,
  volume = 1,
  duration,
  dir = "mxh/nguoi-moi",
}) => (
  <Sequence from={Math.max(0, at)} durationInFrames={duration} layout="none">
    <Html5Audio
      src={staticFile(`${dir}/sfx/${name}`)}
      volume={duration ? (f) => volume * Math.min(1, Math.max(0, (duration - f) / 4)) : volume}
    />
  </Sequence>
);

export const Kicker: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = PAPER.red }) => (
  <Hand size={46} color={color} style={{ transform: "rotate(-2deg)" }}>
    {children}
  </Hand>
);

export const Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 118 }) => (
  <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: size, lineHeight: 0.98, color: PAPER.ink, letterSpacing: "-0.03em" }}>
    {children}
  </div>
);

/** Giọt mực bắn ra quanh mộc lúc đập xuống (mộc chạm giấy ở `at + 5`). */
export const Splatter: React.FC<{ at: number; color: string; cx: number; cy: number; seed?: number }> = ({ at, color, cx, cy, seed = 1 }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - at - 5, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (t <= 0) return null;
  const dots = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2 + Math.sin(i * 12.9898 * seed) * 0.5;
    const d = 210 + Math.abs(Math.sin(i * 78.233 * seed)) * 130;
    const r = 4 + Math.abs(Math.sin(i * 4.1 * seed)) * 9;
    return { x: cx + Math.cos(a) * d * (0.7 + 0.3 * t), y: cy + Math.sin(a) * d * 0.55 * (0.7 + 0.3 * t), r };
  });
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {dots.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r * t} fill={color} opacity={0.75} filter="url(#ink-line)" />
      ))}
    </svg>
  );
};

/** Vào cảnh: điểm xuất hiện từ khung `at` với độ mờ và trượt nhẹ (0..1). */
export const useEnter = (at: number, dur = 10) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [at, at + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
};
