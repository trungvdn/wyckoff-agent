import React from "react";
import { AbsoluteFill, Html5Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LOOK } from "./look";
import { CartoonProps, Shot, Word } from "./timeline";

/**
 * Phong cách "Tranh kể chuyện" (mẫu: video hoạt hình kể chuyện trên TikTok): mỗi ý một tranh vẽ tay toàn khung, cắt
 * cảnh dứt khoát, tranh zoom chậm; phụ đề vài chữ một lần, chữ trắng in hoa viền đen ở giữa dưới; tiêu đề đỏ đầu video;
 * logo Paper2Pro nhỏ góc trên và thẻ follow ở tranh cuối. Code độc lập với phong cách cũ (`src/lib/lesson.tsx`).
 */

const STROKE = (w: number) => ({ WebkitTextStroke: `${w}px ${LOOK.ink}`, paintOrder: "stroke fill" as const });

// ---------- Tranh ----------

/** Tranh toàn khung, zoom chậm vào hoặc ra xen kẽ, lệch nhẹ để có cảm giác máy quay. */
const Picture: React.FC<{ shot: Shot; index: number }> = ({ shot, index }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, shot.frames], [0, 1], { extrapolateRight: "clamp" });
  const zoomIn = index % 2 === 0;
  const scale = zoomIn ? 1 + 0.07 * t : 1.07 - 0.07 * t;
  const dx = (index % 3 === 0 ? -1 : index % 3 === 1 ? 1 : 0) * 14 * t;
  if (!shot.exists) return <Placeholder shot={shot} index={index} />;
  return (
    <AbsoluteFill style={{ backgroundColor: LOOK.sky, overflow: "hidden" }}>
      <Img src={staticFile(shot.img)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `translateX(${dx}px) scale(${scale})` }} />
    </AbsoluteFill>
  );
};

/** Mây trắng hoạt hình: vài vòng tròn chồng nhau, viền mảnh. */
const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <svg style={{ position: "absolute", left: x, top: y }} width={260 * s} height={110 * s} viewBox="0 0 260 110">
    <path d="M30 95 Q0 95 10 70 Q15 45 50 52 Q55 15 100 22 Q125 0 160 20 Q205 8 215 48 Q255 50 248 80 Q245 98 215 95 Z" fill={LOOK.cloud} stroke="#DCE6EE" strokeWidth={3} />
  </svg>
);

/** Chưa có tranh: nền trời, mây và mô tả cảnh, để xem nhịp cắt cảnh trước khi tạo tranh. */
const Placeholder: React.FC<{ shot: Shot; index: number }> = ({ shot, index }) => (
  <AbsoluteFill style={{ background: `linear-gradient(${LOOK.sky}, ${LOOK.skyLow})` }}>
    <Cloud x={-40} y={120} s={1.1} />
    <Cloud x={620} y={60} s={1.4} />
    <div style={{ position: "absolute", left: 90, right: 90, top: 640, padding: 40, borderRadius: 32, border: `6px dashed ${LOOK.ink}`, background: "rgba(255,255,255,0.55)", fontFamily: LOOK.font, color: LOOK.ink }}>
      <div style={{ fontSize: 44, fontWeight: 800 }}>Tranh {index + 1} (chưa tạo)</div>
      <div style={{ fontSize: 32, fontWeight: 700, marginTop: 14, lineHeight: 1.3 }}>{shot.prompt}</div>
    </div>
  </AbsoluteFill>
);

// ---------- Chữ ----------

/** Gom từ thành cụm tối đa 2 chữ (chữ tiếng Việt là âm tiết), ngắt ở dấu câu, để phụ đề đọc kịp mà vẫn dồn dập. */
const chunk = (words: Word[]): Word[] => {
  const out: Word[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({ text: cur.map((w) => w.text).join(" "), from: cur[0].from, to: cur[cur.length - 1].to });
    cur = [];
  };
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 2 || /[.,:;?!]$/.test(w.text)) flush();
  }
  flush();
  // Cụm hiện tới khi cụm sau bắt đầu, không để khoảng trống nhấp nháy
  return out.map((c, i) => ({ ...c, to: i + 1 < out.length ? Math.max(c.to, out[i + 1].from) : c.to + 12 }));
};

const Caption: React.FC<{ words: Word[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const groups = React.useMemo(() => chunk(words), [words]);
  const g = groups.find((c) => frame >= c.from && frame < c.to);
  if (!g) return null;
  const pop = spring({ frame: frame - g.from, fps, config: { damping: 12, stiffness: 260 }, durationInFrames: 8 });
  return (
    <div style={{ position: "absolute", left: 40, right: 40, top: 1380, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          fontFamily: LOOK.font,
          fontWeight: 800,
          fontSize: 104,
          lineHeight: 1.05,
          textAlign: "center",
          textTransform: "uppercase",
          color: "#FFFFFF",
          ...STROKE(16),
          textShadow: "0 8px 0 rgba(0,0,0,0.35)",
          transform: `scale(${interpolate(pop, [0, 1], [0.7, 1])})`,
        }}
      >
        {g.text.replace(/[.,:;!]+$/, "")}
      </div>
    </div>
  );
};

/** Tiêu đề đỏ viền trắng ở đầu video, như trang bìa. */
const Title: React.FC<{ text: string; frames: number }> = ({ text, frames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 11 } });
  const out = interpolate(frame, [frames - 8, frames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 170, textAlign: "center", opacity: out, transform: `translateY(${interpolate(enter, [0, 1], [-60, 0])}px)` }}>
      <span style={{ fontFamily: LOOK.font, fontWeight: 800, fontSize: 112, lineHeight: 1.05, color: LOOK.title, WebkitTextStroke: "14px #FFFFFF", paintOrder: "stroke fill", textShadow: "0 10px 0 rgba(0,0,0,0.18)" }}>
        {text}
      </span>
    </div>
  );
};

// ---------- Thương hiệu ----------

const Logo: React.FC<{ height: number }> = ({ height }) => (
  <div style={{ display: "flex", alignItems: "center", gap: height * 0.22 }}>
    <Img src={staticFile("cartoon/brand/logo-paper2pro-mark.png")} style={{ height, width: height * (395 / 389) }} />
    <Img src={staticFile("cartoon/brand/logo-paper2pro-wordmark-light.png")} style={{ height: height * 0.62, width: height * 0.62 * (1340 / 294) }} />
  </div>
);

/** Nhãn dán logo góc trên bên trái suốt video: viên trắng viền đen như các nhãn trong tranh. */
const LogoSticker: React.FC = () => (
  <div style={{ position: "absolute", left: 36, top: 40, padding: "12px 22px", borderRadius: 999, background: "#FFFFFF", border: `5px solid ${LOOK.ink}`, boxShadow: "0 6px 0 rgba(0,0,0,0.25)" }}>
    <Logo height={46} />
  </div>
);

/** Thẻ cuối: logo lớn và nút follow vàng viền đen, lắc nhẹ cho bắt mắt. */
const FollowCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 6, fps, config: { damping: 9, stiffness: 140 } });
  const btn = spring({ frame: frame - 22, fps, config: { damping: 8, stiffness: 160 } });
  const wobble = Math.sin(frame / 6) * 2.5;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 230, display: "flex", flexDirection: "column", alignItems: "center", gap: 46 }}>
      <div style={{ padding: "26px 44px", borderRadius: 48, background: "#FFFFFF", border: `7px solid ${LOOK.ink}`, boxShadow: "0 12px 0 rgba(0,0,0,0.25)", transform: `scale(${enter})` }}>
        <Logo height={110} />
      </div>
      <div
        style={{
          padding: "22px 56px",
          borderRadius: 999,
          background: LOOK.sticker,
          border: `7px solid ${LOOK.ink}`,
          boxShadow: "0 12px 0 rgba(0,0,0,0.3)",
          fontFamily: LOOK.font,
          fontWeight: 800,
          fontSize: 82,
          color: LOOK.ink,
          transform: `scale(${btn}) rotate(${wobble}deg)`,
        }}
      >
        FOLLOW NGAY +
      </div>
    </div>
  );
};

// ---------- Video ----------

export const CartoonVideo: React.FC<CartoonProps> = ({ timeline }) => {
  if (!timeline) return null;
  const { shots, clips, words, title } = timeline;
  const last = shots[shots.length - 1];
  return (
    <AbsoluteFill style={{ backgroundColor: LOOK.sky }}>
      {shots.map((s, i) => (
        <Sequence key={s.img} from={s.from} durationInFrames={s.frames} name={`Tranh ${i + 1}`}>
          <Picture shot={s} index={i} />
        </Sequence>
      ))}
      {clips.map((c) => (
        <Sequence key={c.src} from={c.from} durationInFrames={c.frames} layout="none">
          <Html5Audio src={c.src} />
        </Sequence>
      ))}
      <Sequence from={0} durationInFrames={Math.min(shots[0].frames + (shots[1]?.frames ?? 0), 120)} name="Tiêu đề">
        <Title text={title} frames={Math.min(shots[0].frames + (shots[1]?.frames ?? 0), 120)} />
      </Sequence>
      <Sequence from={last.from} durationInFrames={last.frames} name="Follow">
        <FollowCard />
      </Sequence>
      <Caption words={words} />
      <LogoSticker />
    </AbsoluteFill>
  );
};
