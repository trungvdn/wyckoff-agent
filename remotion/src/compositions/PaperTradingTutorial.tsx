import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  CalculateMetadataFunction,
  Freeze,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { WordTiming } from "../lib/captions";
import { FONT_FAMILY } from "../theme";

/**
 * Video hướng dẫn trang Đầu tư giả lập (1920x1080, 60fps).
 *
 * Nguồn: public/raw-demo.webm và public/action-timestamps.json do scripts/record_paper_demo.py quay,
 * giọng đọc public/audio/sceneN.mp3 cùng thời gian từng từ sceneN.json (scripts/tts_series.py: một lần gọi
 * Gemini TTS cho mọi cảnh nên cùng một chất giọng).
 *
 * Độ dài mỗi cảnh tính lại từ audio hiện có: lời dài hơn đoạn quay thì giữ khung cuối của đoạn quay (Freeze),
 * lời ngắn hơn thì giữ nguyên đoạn quay. Nhờ vậy tạo lại giọng đọc không cần quay lại màn hình.
 */

export const TUTORIAL = { width: 1920, height: 1080, fps: 60 } as const;
export const TUTORIAL_FALLBACK_SECONDS = 240;

type Rect = { x: number; y: number; width: number; height: number };

type Action = {
  t: number;
  type: string;
  label: string;
  x: number;
  y: number;
  box: Rect | null;
  focus: Rect | null;
};

type Scene = {
  id: string;
  title: string;
  audio: string;
  audioSec: number;
  /** Độ dài và mốc bắt đầu của cảnh trong bản quay (giây, tính từ đầu cảnh 1). */
  durationSec: number;
  startSec: number;
  actions: Action[];
};

export type Timeline = {
  fps: number;
  width: number;
  height: number;
  prePadSec: number;
  postPadSec: number;
  videoOffsetSec: number;
  totalSec: number;
  scenes: Scene[];
};

/** Vị trí của cảnh trên video hướng dẫn (frame), sau khi tính lại theo audio. */
type Slot = { from: number; frames: number; recordedFrames: number };

export type PaperTradingTutorialProps = {
  timelineFile: string;
  videoFile: string;
  /** Do calculateMetadata điền, không sửa tay. */
  timeline: Timeline | null;
  slots: Slot[];
  captions: Record<string, WordTiming[]>;
};

export const paperTradingTutorialDefaultProps: PaperTradingTutorialProps = {
  timelineFile: "action-timestamps.json",
  videoFile: "raw-demo.webm",
  timeline: null,
  slots: [],
  captions: {},
};

export const calculatePaperTradingTutorialMetadata: CalculateMetadataFunction<PaperTradingTutorialProps> = async ({
  props,
}) => {
  const res = await fetch(staticFile(props.timelineFile));
  if (!res.ok) {
    return { durationInFrames: TUTORIAL_FALLBACK_SECONDS * TUTORIAL.fps };
  }
  const timeline = (await res.json()) as Timeline;
  const fps = TUTORIAL.fps;
  const captions: Record<string, WordTiming[]> = {};
  const slots: Slot[] = [];
  let from = 0;
  for (const scene of timeline.scenes) {
    const c = await fetch(staticFile(scene.audio.replace(/\.mp3$/, ".json")));
    if (c.ok) captions[scene.id] = ((await c.json()) as WordTiming[]).filter((w) => w.text.trim().length > 0);
    const audioSec = await getAudioDurationInSeconds(staticFile(scene.audio));
    const recordedFrames = Math.round(scene.durationSec * fps);
    const needed = Math.ceil((timeline.prePadSec + audioSec + timeline.postPadSec) * fps);
    const frames = Math.max(recordedFrames, needed);
    slots.push({ from, frames, recordedFrames });
    from += frames;
  }
  return {
    durationInFrames: from,
    props: { ...props, timeline, slots, captions },
  };
};

// ------------------------------------------------------------------ màu, kích thước

const C = {
  accent: "#2DD4BF",
  accentSoft: "rgba(45, 212, 191, 0.18)",
  panel: "rgba(11, 14, 20, 0.86)",
  border: "rgba(255, 255, 255, 0.12)",
  text: "#FFFFFF",
  muted: "#9AA4B2",
  dim: "rgba(2, 4, 8, 0.58)",
};

const MIN_ZOOM = 1.2;
const MAX_ZOOM = 1.35;
/** Camera tới khung trước thao tác một chút để người xem kịp nhìn. */
const LEAD_SEC = 0.55;
const SPOT_PAD = 14;
/** Spotlight mờ dần khi hết chương và hiện dần ở thao tác đầu của chương mới. */
const SPOT_FADE_FRAMES = 12;
const BADGE_TOP = 48;
/** Cảnh có thẻ tiêu đề đặt ngay dưới một khung (thanh tab) thay vì góc trên: id cảnh -> nhãn thao tác có khung đó. */
const BADGE_BELOW: Record<string, string> = {
  scene1: "Tab Bảng giá",
  scene14: "Tab Sổ lệnh",
  scene15: "Tab Tài sản",
  scene16: "Tab Lịch sử",
  scene17: "Về tab Đặt lệnh",
};

const clampFrame = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// ------------------------------------------------------------------ camera

type Cam = { s: number; cx: number; cy: number };

type Keyframe = { frame: number; target: Cam };

const camFor = (focus: Rect, W: number, H: number): Cam => {
  // Zoom sao cho khung chiếm khoảng 70% chiều rộng hoặc 62% chiều cao, giới hạn 1,2–1,35
  const fit = Math.min((W * 0.7) / focus.width, (H * 0.62) / focus.height);
  const s = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, fit));
  const halfW = W / (2 * s);
  const halfH = H / (2 * s);
  return {
    s,
    cx: Math.min(Math.max(focus.x + focus.width / 2, halfW), W - halfW),
    cy: Math.min(Math.max(focus.y + focus.height / 2, halfH), H - halfH),
  };
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const mixRect = (a: Rect, b: Rect, k: number): Rect => ({
  x: mix(a.x, b.x, k),
  y: mix(a.y, b.y, k),
  width: mix(a.width, b.width, k),
  height: mix(a.height, b.height, k),
});

const mixCam = (a: Cam, b: Cam, k: number): Cam => ({ s: mix(a.s, b.s, k), cx: mix(a.cx, b.cx, k), cy: mix(a.cy, b.cy, k) });

const progressAt = (frames: number, fps: number) =>
  spring({ frame: frames, fps, config: { damping: 200, mass: 1, stiffness: 70 }, durationInFrames: Math.round(fps * 0.9) });

/** Frame trên video hướng dẫn của một mốc giây trong bản quay thuộc cảnh i. */
const frameOf = (timeline: Timeline, slots: Slot[], i: number, t: number, fps: number) =>
  slots[i].from + Math.round((t - timeline.scenes[i].startSec) * fps);

type Focus = { frame: number; rect: Rect };

/** Các khung cần làm nổi bật của từng cảnh, theo frame của video hướng dẫn. */
const sceneFocuses = (timeline: Timeline, slots: Slot[], fps: number): Focus[][] =>
  timeline.scenes.map((scene, i) => {
    const out: Focus[] = [];
    for (const a of scene.actions) {
      if (!a.focus) continue;
      const frame = Math.max(frameOf(timeline, slots, i, a.t - LEAD_SEC, fps), (out[out.length - 1]?.frame ?? slots[i].from) + 1);
      out.push({ frame, rect: a.focus });
    }
    return out;
  });

const buildKeyframes = (timeline: Timeline, slots: Slot[], focuses: Focus[][], fps: number): Keyframe[] => {
  const { width: W, height: H } = timeline;
  const overview: Cam = { s: 1, cx: W / 2, cy: H / 2 };
  const keys: Keyframe[] = [{ frame: 0, target: overview }];
  timeline.scenes.forEach((_, i) => {
    // Đầu mỗi cảnh lùi về toàn cảnh một nhịp rồi mới zoom vào thao tác đầu tiên
    keys.push({ frame: Math.max(slots[i].from, keys[keys.length - 1].frame + 1), target: overview });
    for (const f of focuses[i]) {
      keys.push({ frame: Math.max(f.frame, keys[keys.length - 1].frame + 1), target: camFor(f.rect, W, H) });
    }
  });
  const last = slots[slots.length - 1];
  keys.push({ frame: Math.max(last.from + last.frames - Math.round(0.9 * fps), keys[keys.length - 1].frame + 1), target: overview });
  return keys;
};

/** Trạng thái camera ở từng mốc: mỗi đoạn đi từ vị trí thật lúc bắt đầu (không giật khi mốc gần nhau). */
const resolveStarts = (keys: Keyframe[], fps: number): Cam[] => {
  const starts: Cam[] = [keys[0].target];
  for (let i = 1; i < keys.length; i++) {
    const prev = keys[i - 1];
    starts.push(mixCam(starts[i - 1], prev.target, progressAt(keys[i].frame - prev.frame, fps)));
  }
  return starts;
};

const cameraAt = (frame: number, keys: Keyframe[], starts: Cam[], fps: number): Cam => {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].frame <= frame) i++;
  return mixCam(starts[i], keys[i].target, progressAt(frame - keys[i].frame, fps));
};

/** Khung spotlight trong cảnh: trượt mượt giữa các thao tác, thao tác đầu của cảnh không trượt từ cảnh trước. */
const spotRectAt = (frame: number, focuses: Focus[], fps: number): Rect | null => {
  if (!focuses.length) return null;
  let i = 0;
  while (i + 1 < focuses.length && focuses[i + 1].frame <= frame) i++;
  let rect = focuses[0].rect;
  for (let k = 1; k <= i; k++) {
    rect = mixRect(rect, focuses[k].rect, progressAt(Math.min(frame, focuses[k + 1]?.frame ?? frame) - focuses[k].frame, fps));
  }
  return rect;
};

/** Độ hiện của spotlight: hiện dần ở thao tác đầu của cảnh, mờ dần trước khi hết cảnh (interpolate, 12 frame). */
const spotOpacity = (frame: number, slot: Slot, focuses: Focus[]): number => {
  if (!focuses.length) return 0;
  const start = focuses[0].frame;
  const end = slot.from + slot.frames;
  const fadeIn = interpolate(frame, [start, start + SPOT_FADE_FRAMES], [0, 1], clampFrame);
  const fadeOut = interpolate(frame, [end - SPOT_FADE_FRAMES, end], [1, 0], clampFrame);
  return Math.min(fadeIn, fadeOut);
};

const toScreen = (r: Rect, cam: Cam, W: number, H: number): Rect => ({
  x: (r.x - cam.cx) * cam.s + W / 2,
  y: (r.y - cam.cy) * cam.s + H / 2,
  width: r.width * cam.s,
  height: r.height * cam.s,
});

// ------------------------------------------------------------------ lớp phủ

const Spotlight: React.FC<{ rect: Rect | null; opacity: number }> = ({ rect, opacity }) => {
  if (!rect || opacity < 0.01) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity }}>
      <div
        style={{
          position: "absolute",
          left: rect.x - SPOT_PAD,
          top: rect.y - SPOT_PAD,
          width: rect.width + SPOT_PAD * 2,
          height: rect.height + SPOT_PAD * 2,
          borderRadius: 18,
          boxShadow: `0 0 0 4000px ${C.dim}`,
          border: `2px solid ${C.accent}`,
          outline: `6px solid ${C.accentSoft}`,
        }}
      />
    </AbsoluteFill>
  );
};

const CalloutBadge: React.FC<{ title: string; durationInFrames: number; top: number }> = ({ title, durationInFrames, top }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const exit = interpolate(frame, [durationInFrames - 18, durationInFrames - 2], [0, 1], clampFrame);
  const [num, ...rest] = title.split(". ");
  const label = rest.join(". ");
  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        top,
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "14px 30px 14px 14px",
        borderRadius: 999,
        background: C.panel,
        border: `1px solid ${C.border}`,
        boxShadow: "0 18px 40px -12px rgba(0,0,0,.75)",
        backdropFilter: "blur(10px)",
        transform: `translateX(${interpolate(enter, [0, 1], [-60, 0]) - exit * 40}px)`,
        opacity: enter * (1 - exit),
        fontFamily: FONT_FAMILY,
      }}
    >
      <div
        style={{
          width: 52,
          height: 52,
          borderRadius: 999,
          background: C.accent,
          color: "#06201C",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 28,
          fontWeight: 900,
        }}
      >
        {num}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ color: C.muted, fontSize: 18, fontWeight: 500, letterSpacing: 1.5, textTransform: "uppercase" }}>
          Đầu tư giả lập
        </span>
        <span style={{ color: C.text, fontSize: 30, fontWeight: 700 }}>{label}</span>
      </div>
    </div>
  );
};

type Chunk = { words: WordTiming[]; startMs: number; endMs: number };

const SUB_MAX_CHARS = 52;

/** Từ nối mở đầu một vế: ngắt trước chúng nghe tự nhiên ("... bất cứ lúc nào | để bắt đầu lại"). */
const CONNECTIVES = new Set(["để", "và", "hoặc", "hay", "khi", "như", "trước", "theo", "của", "giúp", "rồi", "nhưng", "thì", "tại", "với", "cũng"]);

const textLen = (ws: WordTiming[]) => ws.reduce((n, w) => n + w.text.length + 1, -1);

/** Chia đôi đoạn quá dài ở điểm cân bằng nhất, ưu tiên ngay trước từ nối; lặp tới khi mọi phần vừa một dòng. */
const splitBalanced = (ws: WordTiming[]): WordTiming[][] => {
  if (textLen(ws) <= SUB_MAX_CHARS || ws.length < 2) return [ws];
  let best = 1;
  let bestCost = Infinity;
  for (let j = 1; j < ws.length; j++) {
    const cost = Math.abs(textLen(ws.slice(0, j)) - textLen(ws.slice(j))) - (CONNECTIVES.has(ws[j].text.toLowerCase()) ? 30 : 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = j;
    }
  }
  return [...splitBalanced(ws.slice(0, best)), ...splitBalanced(ws.slice(best))];
};

/**
 * Nhịp phụ đề một dòng: tách theo dấu câu, vế quá dài chia đôi cân bằng (không cắt giữa cụm như "lúc | nào"),
 * mảnh ngắn ("Cuối cùng,", "tiền khả dụng") gộp vào mảnh sau trong cùng câu, không được thì mảnh trước.
 */
const chunkByChars = (words: WordTiming[]): Chunk[] => {
  const clauses: WordTiming[][] = [];
  let cur: WordTiming[] = [];
  for (const w of words) {
    cur.push(w);
    if (/[.?!…,:;]$/.test(w.text)) {
      clauses.push(cur);
      cur = [];
    }
  }
  if (cur.length) clauses.push(cur);
  const pieces = clauses.flatMap(splitBalanced);
  const endsSentence = (ws: WordTiming[]) => /[.?!…]$/.test(ws[ws.length - 1].text);
  for (let i = 0; i < pieces.length; i++) {
    if (pieces.length < 2 || textLen(pieces[i]) >= 18) continue;
    const next = pieces[i + 1];
    const prev = pieces[i - 1];
    if (next && !endsSentence(pieces[i]) && textLen([...pieces[i], ...next]) <= SUB_MAX_CHARS) {
      pieces.splice(i, 2, [...pieces[i], ...next]);
      i--;
    } else if (prev && !endsSentence(prev) && textLen([...prev, ...pieces[i]]) <= SUB_MAX_CHARS) {
      pieces.splice(i - 1, 2, [...prev, ...pieces[i]]);
      i -= 2;
    }
  }
  return pieces.map((ws) => ({ words: ws, startMs: ws[0].startMs, endMs: ws[ws.length - 1].endMs }));
};

/** Phụ đề một dòng, cách mép dưới 70px (trên thanh chương); từ đang đọc sáng màu nhấn. */
const Subtitles: React.FC<{ words: WordTiming[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chunks = useMemo(() => chunkByChars(words), [words]);
  const ms = (frame / fps) * 1000;
  const idx = chunks.findIndex((c, i) => ms >= c.startMs - 120 && (i + 1 >= chunks.length || ms < chunks[i + 1].startMs - 120));
  if (idx < 0) return null;
  const chunk = chunks[idx];
  const appear = interpolate(ms - (chunk.startMs - 120), [0, 160], [0, 1], clampFrame);
  const fadeOut = idx === chunks.length - 1 ? interpolate(ms, [chunk.endMs + 500, chunk.endMs + 800], [1, 0], clampFrame) : 1;
  const chars = chunk.words.reduce((n, w) => n + w.text.length + 1, 0);
  // Một dòng: nhịp dài bất thường thì thu nhỏ chữ thay vì xuống dòng
  const fontSize = Math.min(42, Math.floor((42 * (SUB_MAX_CHARS + 8)) / Math.max(chars, 1)));
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 70,
        display: "flex",
        justifyContent: "center",
        opacity: appear * fadeOut,
        transform: `translateY(${(1 - appear) * 10}px)`,
      }}
    >
      <div
        style={{
          maxWidth: "85%",
          padding: "14px 34px",
          borderRadius: 16,
          background: C.panel,
          border: `1px solid ${C.border}`,
          boxShadow: "0 18px 40px -12px rgba(0,0,0,.7)",
          fontFamily: FONT_FAMILY,
          fontSize,
          fontWeight: 600,
          lineHeight: 1.35,
          whiteSpace: "nowrap",
          textAlign: "center",
          color: C.text,
        }}
      >
        {chunk.words.map((w, i) => {
          const spoken = ms >= w.startMs;
          const active = ms >= w.startMs && ms < w.endMs + 60;
          return (
            <span key={i} style={{ color: active ? C.accent : spoken ? C.text : "rgba(255,255,255,.62)" }}>
              {w.text}
              {i < chunk.words.length - 1 ? " " : ""}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Thanh chương ở cạnh dưới: mỗi cảnh một đoạn, đoạn đang xem chạy dần. */
const ChapterBar: React.FC<{ slots: Slot[] }> = ({ slots }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 56, right: 56, bottom: 28, display: "flex", gap: 8 }}>
      {slots.map((s, i) => {
        const p = Math.min(1, Math.max(0, (frame - s.from) / s.frames));
        return (
          <div key={i} style={{ flex: s.frames, height: 6, borderRadius: 3, background: "rgba(255,255,255,.16)" }}>
            <div style={{ width: `${p * 100}%`, height: "100%", borderRadius: 3, background: C.accent }} />
          </div>
        );
      })}
    </div>
  );
};

/** Đoạn quay của một cảnh: phát đúng đoạn trong raw-demo.webm, phần dư (lời dài hơn đoạn quay) giữ khung cuối. */
const SceneVideo: React.FC<{ src: string; trimBefore: number; slot: Slot }> = ({ src, trimBefore, slot }) => {
  const played = Math.min(slot.frames, slot.recordedFrames);
  return (
    <>
      <Sequence durationInFrames={played} name="Đoạn quay">
        <OffthreadVideo src={src} trimBefore={trimBefore} muted />
      </Sequence>
      {slot.frames > played && (
        <Sequence from={played} durationInFrames={slot.frames - played} name="Giữ khung cuối">
          <Freeze frame={played - 1}>
            <OffthreadVideo src={src} trimBefore={trimBefore} muted />
          </Freeze>
        </Sequence>
      )}
    </>
  );
};

// ------------------------------------------------------------------ composition

export const PaperTradingTutorial: React.FC<PaperTradingTutorialProps> = ({ timeline, slots, captions, videoFile }) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const focuses = useMemo(() => (timeline ? sceneFocuses(timeline, slots, fps) : []), [timeline, slots, fps]);
  const keys = useMemo(() => (timeline ? buildKeyframes(timeline, slots, focuses, fps) : []), [timeline, slots, focuses, fps]);
  const starts = useMemo(() => resolveStarts(keys, fps), [keys, fps]);

  if (!timeline || slots.length !== timeline.scenes.length) {
    return (
      <AbsoluteFill style={{ background: "#0B0C10", color: "#fff", fontFamily: FONT_FAMILY, fontSize: 40, alignItems: "center", justifyContent: "center" }}>
        Chưa có public/action-timestamps.json: chạy scripts/record_paper_demo.py
      </AbsoluteFill>
    );
  }

  const cam = cameraAt(frame, keys, starts, fps);
  const current = Math.max(0, slots.findIndex((s) => frame >= s.from && frame < s.from + s.frames));
  const spot = spotRectAt(frame, focuses[current], fps);
  const pre = Math.round(timeline.prePadSec * fps);
  const src = staticFile(videoFile);

  return (
    <AbsoluteFill style={{ background: "#0B0C10", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transformOrigin: "0 0",
          transform: `translate(${W / 2 - cam.cx * cam.s}px, ${H / 2 - cam.cy * cam.s}px) scale(${cam.s})`,
        }}
      >
        {timeline.scenes.map((scene, i) => (
          <Sequence key={scene.id} from={slots[i].from} durationInFrames={slots[i].frames} name={`Quay ${scene.id}`}>
            <SceneVideo src={src} trimBefore={Math.round((timeline.videoOffsetSec + scene.startSec) * fps)} slot={slots[i]} />
          </Sequence>
        ))}
      </AbsoluteFill>
      <Spotlight rect={spot ? toScreen(spot, cam, W, H) : null} opacity={spotOpacity(frame, slots[current], focuses[current])} />
      {/* Viền tối nhẹ quanh khung cho chiều sâu */}
      <AbsoluteFill style={{ pointerEvents: "none", boxShadow: "inset 0 0 220px rgba(0,0,0,.55)" }} />
      {timeline.scenes.map((scene, i) => {
        const below = BADGE_BELOW[scene.id];
        const anchor = below ? scene.actions.find((a) => a.label === below)?.focus : null;
        // Dưới thanh tab theo camera hiện tại, để thẻ không che tab đang bấm
        const top = anchor ? Math.max(BADGE_TOP, toScreen(anchor, cam, W, H).y + anchor.height * cam.s + SPOT_PAD + 24) : BADGE_TOP;
        return (
          <Sequence key={scene.id} from={slots[i].from} durationInFrames={slots[i].frames} name={scene.title}>
            <CalloutBadge title={scene.title} durationInFrames={slots[i].frames} top={top} />
            <Sequence from={pre} name={`Giọng ${scene.id}`}>
              <Audio src={staticFile(scene.audio)} />
              {captions[scene.id] && <Subtitles words={captions[scene.id]} />}
            </Sequence>
          </Sequence>
        );
      })}
      <ChapterBar slots={slots} />
    </AbsoluteFill>
  );
};
