import React from "react";
import { ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, Equal, Pin } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  AbsoluteFill,
  CalculateMetadataFunction,
  Html5Audio,
  Sequence,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Beat } from "../components/Beat";
import { DarkGridBackground, hexToRgba } from "../components/DarkGridBackground";
import { KaraokeSubtitle } from "../components/KaraokeSubtitle";
import { TopHeader } from "../components/TopHeader";
import { loadAudioInfo } from "../lib/audio";
import { WordTiming, estimateTimings } from "../lib/captions";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO } from "../theme";

/**
 * Tập 4: Đọc bảng giá qua 5 màu. Giọng Gemini Zephyr ở public/tap4.mp3, thời gian từng từ ở
 * public/tap4.json (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap4.txt).
 */
export const TAP4_FALLBACK_SECONDS = 42;

/**
 * Mốc cảnh (giây thật của audio) ở điểm kết câu trong public/tap4.json: cảnh 2 sau "năm màu sắc
 * cơ bản thôi.", cảnh 3 sau "cổ phiếu đang giảm.", cảnh 4 sau "mức giảm sâu nhất có thể.".
 * Tạo lại giọng đọc thì xem lại các mốc này và mốc nhịp trong từng cảnh.
 */
const SCENES = { s2: 11.7, s3: 25.4, s4: 34.8 };

/** Màu bảng giá chứng khoán Việt Nam. */
const BOARD = {
  ref: "#EAB308",
  up: "#22C55E",
  down: "#EF4444",
  ceil: "#A855F7",
  floor: "#06B6D4",
} as const;

export type Tap4Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap4DefaultProps: Tap4Props = {
  audioFile: "tap4.mp3",
  captionsFile: "tap4.json",
  audioSrc: null,
  words: null,
};

export const calculateTap4Metadata: CalculateMetadataFunction<Tap4Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP4_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Bảng giá nhìn như ma trận, nhưng chỉ xoay quanh năm màu cơ bản." },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Vàng là giá tham chiếu, xanh lá là tăng, đỏ là giảm." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "Tím là giá trần, xanh lơ là giá sàn." },
  { startSec: SCENES.s4, endSec: TAP4_FALLBACK_SECONDS, text: "Lưu ngay video này để tra cứu nhé!" },
];

export const Tap4DocBangGia: React.FC<Tap4Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4];
  const scenes = [Scene1, Scene2, Scene3, Scene4];
  const names = ["Cảnh 1: Bảng giá như ma trận", "Cảnh 2: 3 màu cơ bản", "Cảnh 3: 2 màu kịch biên độ", "Cảnh 4: Đọc được 80%"];

  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      {scenes.map((SceneComponent, i) => {
        const start = bounds[i];
        const from = Math.round(start * fps);
        const to = i === scenes.length - 1 ? durationInFrames : Math.round(bounds[i + 1] * fps);
        const at = (sec: number) => Math.max(0, Math.round((sec - start) * fps));
        return (
          <Sequence key={names[i]} from={from} durationInFrames={Math.max(1, to - from)} name={names[i]}>
            <SceneComponent at={at} end={to - from} />
          </Sequence>
        );
      })}
      <KaraokeSubtitle words={timings} />
      {audioSrc ? <Html5Audio src={audioSrc} /> : null}
    </AbsoluteFill>
  );
};

/** `at(giây audio)` -> frame trong cảnh; `end` là số frame của cảnh. */
type SceneProps = { at: (sec: number) => number; end: number };

// ---------- Cảnh 1 (0–11,7s): Bảng giá như ma trận -> chỉ 5 màu ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Lần đầu mở bảng giá" title={"Bảng giá như\n[ma trận?]"} titleSize={110} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Mờ dần khi nói "chóng mặt như xem ma trận", thu thành thanh 5 màu ở "chỉ xoay quanh đúng năm màu" */}
      <MatrixToBar blurFrom={at(3.6)} collapseAt={at(8.6)} />
    </Beat>
  </AbsoluteFill>
);

const TICKERS = ["ACB", "BID", "CTG", "DGC", "FPT", "GAS", "HPG", "MBB", "MSN", "MWG", "SSI", "TCB", "VCB", "VHM", "VIC", "VNM"];
const PALETTE = [BOARD.up, BOARD.down, BOARD.ref, BOARD.ceil, BOARD.floor, BOARD.up, BOARD.down];

/** Bảng giá mô phỏng nhấp nháy rối mắt, mờ dần rồi thu gọn thành thanh ngang 5 ô màu. */
const MatrixToBar: React.FC<{ blurFrom: number; collapseAt: number }> = ({ blurFrom, collapseAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 13 } });
  const blur = interpolate(frame, [blurFrom, blurFrom + 30], [0, 7], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const collapse = interpolate(frame, [collapseAt, collapseAt + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const bar = spring({ frame: frame - collapseAt - 10, fps, config: { damping: 11, stiffness: 140 } });
  const tick = Math.floor(frame / 4); // đổi màu ô mỗi 4 frame cho cảm giác nhấp nháy
  const cols = 5;

  return (
    <div style={{ position: "relative", width: "100%", height: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          position: "absolute",
          width: "100%",
          boxSizing: "border-box",
          padding: 20,
          borderRadius: RADIUS,
          background: COLORS.card,
          border: `2px solid ${COLORS.cardBorder}`,
          boxShadow: CARD_SHADOW,
          filter: `blur(${blur}px)`,
          opacity: enter * (1 - collapse),
          transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px) scaleY(${1 - 0.9 * collapse})`,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {TICKERS.slice(0, 13).map((code, r) => (
          <div key={code} style={{ display: "grid", gridTemplateColumns: `130px repeat(${cols}, 1fr)`, gap: 8, padding: "6px 0", borderBottom: `1px solid ${COLORS.cardBorder}` }}>
            <div style={{ fontSize: 30, fontWeight: 900, color: COLORS.text }}>{code}</div>
            {Array.from({ length: cols }, (_, c) => {
              const seed = `${r}-${c}-${tick}`;
              const color = PALETTE[Math.floor(random(seed) * PALETTE.length)];
              const flash = random(`f${seed}`) > 0.8;
              return (
                <div
                  key={c}
                  style={{
                    fontSize: 28,
                    fontWeight: 700,
                    textAlign: "right",
                    color: flash ? COLORS.background : color,
                    background: flash ? color : "transparent",
                    borderRadius: 4,
                    padding: "0 4px",
                  }}
                >
                  {(10 + random(`p${seed}`) * 90).toFixed(2).replace(".", ",")}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 30,
          opacity: interpolate(bar, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }),
          transform: `scaleX(${interpolate(bar, [0, 1], [0.3, 1])})`,
        }}
      >
        <div style={{ display: "flex", gap: 14, padding: 18, borderRadius: RADIUS, background: COLORS.card, border: `2px solid ${COLORS.cardBorder}`, boxShadow: CARD_SHADOW }}>
          {[BOARD.ceil, BOARD.up, BOARD.ref, BOARD.down, BOARD.floor].map((color, i) => {
            const pop = spring({ frame: frame - collapseAt - 14 - i * 4, fps, config: { damping: 9, stiffness: 160 } });
            return (
              <div
                key={color}
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: 16,
                  background: color,
                  boxShadow: `0 0 30px ${hexToRgba(color, 0.55)}`,
                  transform: `scale(${pop})`,
                }}
              />
            );
          })}
        </div>
        <div style={{ fontSize: 56, fontWeight: 900, color: COLORS.text }}>
          Chỉ <span style={{ color: COLORS.accent }}>5 màu</span> cơ bản
        </div>
      </div>
    </div>
  );
};

// ---------- Thang giá dùng chung cho cảnh 2 và 3 ----------

type Level = { key: keyof typeof BOARD; title: string; note: string; icon: LucideIcon };

const LEVELS: Record<keyof typeof BOARD, Level> = {
  ceil: { key: "ceil", title: "Giá Trần", note: "Tăng kịch khung trong ngày", icon: ChevronsUp },
  up: { key: "up", title: "Tăng giá", note: "Cao hơn giá tham chiếu", icon: ArrowUp },
  ref: { key: "ref", title: "Tham chiếu", note: "= Giá đóng cửa hôm qua", icon: Equal },
  down: { key: "down", title: "Giảm giá", note: "Thấp hơn giá tham chiếu", icon: ArrowDown },
  floor: { key: "floor", title: "Giá Sàn", note: "Giảm tối đa trong ngày", icon: ChevronsDown },
};

const ORDER: (keyof typeof BOARD)[] = ["ceil", "up", "ref", "down", "floor"];

/**
 * Thang 5 mức xếp dọc. `appear[key]` là frame thẻ đó nảy lên; không có thì không hiện
 * (giữ chỗ để 3 màu cơ bản không nhảy vị trí khi thêm trần, sàn). `compact` thu nhỏ thẻ để vừa 5 tầng.
 */
const PriceLadder: React.FC<{ appear: Partial<Record<keyof typeof BOARD, number>>; compact: boolean; dimBasics?: number }> = ({ appear, compact, dimBasics = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const height = compact ? 124 : 150;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compact ? 14 : 18, width: "100%" }}>
      {ORDER.map((key) => {
        const level = LEVELS[key];
        const start = appear[key];
        const visible = start !== undefined;
        const s = visible ? spring({ frame: frame - start, fps, config: { damping: 10, stiffness: 150 } }) : 0;
        const color = BOARD[key];
        const Icon = level.icon;
        const extreme = key === "ceil" || key === "floor";
        const opacity = extreme ? 1 : dimBasics;
        if (!visible && !extreme) return null;
        return (
          <div
            key={key}
            style={{
              height,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              gap: 26,
              padding: "0 30px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `3px solid ${hexToRgba(color, 0.85)}`,
              boxShadow: `${CARD_SHADOW}, 0 0 ${36 * s}px ${hexToRgba(color, 0.35)}`,
              opacity: visible ? interpolate(s, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }) * opacity : 0,
              transform: `translateY(${interpolate(s, [0, 1], [80, 0])}px) scale(${interpolate(s, [0, 1], [0.85, 1])})`,
            }}
          >
            <div
              style={{
                width: compact ? 76 : 92,
                height: compact ? 76 : 92,
                flexShrink: 0,
                borderRadius: 16,
                background: color,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: `0 0 24px ${hexToRgba(color, 0.6)}`,
              }}
            >
              <Icon size={compact ? 48 : 58} color={COLORS.background} strokeWidth={3} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: compact ? 46 : 54, fontWeight: 900, color }}>{level.title}</div>
              <div style={{ fontSize: compact ? 30 : 34, fontWeight: 500, color: COLORS.textMuted }}>{level.note}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ---------- Cảnh 2 (11,7–25,4s): 3 màu cơ bản ----------

const Scene2: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={BOARD.ref} />
    <TopHeader kicker="Bước 1" title={"[3 màu] cơ bản\ncần nhớ"} titleSize={104} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Vàng ở "Đầu tiên là màu vàng", xanh lá ở "Cao hơn giá vàng", đỏ ở "Thấp hơn giá vàng" */}
      <PriceLadder compact appear={{ ref: at(12.0), up: at(18.0), down: at(22.2) }} />
    </Beat>
  </AbsoluteFill>
);

// ---------- Cảnh 3 (25,4–34,8s): 2 màu kịch biên độ ----------

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={BOARD.ceil} />
    <TopHeader kicker="Bước 2" title={"[2 màu] kịch\nbiên độ"} titleSize={110} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* 3 màu cơ bản đã có từ cảnh trước (hiện sẵn, mờ nhẹ), tím ở "màu tím, gọi là giá trần", xanh lơ ở "màu xanh lơ" */}
      <PriceLadder compact appear={{ ref: -30, up: -30, down: -30, ceil: at(27.6), floor: at(31.4) }} dimBasics={0.55} />
    </Beat>
  </AbsoluteFill>
);

// ---------- Cảnh 4 (34,8s–hết): Đọc được 80% bảng điện ----------

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Hiểu 5 màu này" title={"Đọc được [80%]\nbảng điện"} titleSize={104} />
    <Beat from={0} durationInFrames={end} holdEnd>
      <ProgressCard />
      {/* Nút ghim ở "Lưu ngay video này" */}
      <SavePin delay={at(38.5)} />
    </Beat>
  </AbsoluteFill>
);

/** Thanh tiến trình chạy tới 80%, các vạch màu bảng giá chạy theo. */
const ProgressCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 13 } });
  const p = interpolate(frame, [10, 55], [0, 0.8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <div
      style={{
        width: "100%",
        boxSizing: "border-box",
        padding: "40px 40px 44px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `2px solid ${p >= 0.8 ? COLORS.gain : COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}, 0 0 ${p >= 0.8 ? 50 : 0}px ${hexToRgba(COLORS.gain, 0.35)}`,
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px)`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 22 }}>
        <div style={{ fontSize: 40, fontWeight: 700, color: COLORS.text }}>Bảng điện bạn đọc được</div>
        <div style={{ fontSize: 76, fontWeight: 900, color: COLORS.gain, fontVariantNumeric: "tabular-nums" }}>{Math.round(p * 100)}%</div>
      </div>
      <div style={{ position: "relative", height: 48, borderRadius: 24, background: "#0F1017", border: `2px solid ${COLORS.cardBorder}`, overflow: "hidden" }}>
        <div
          style={{
            width: `${p * 100}%`,
            height: "100%",
            borderRadius: 24,
            background: `linear-gradient(90deg, ${BOARD.floor}, ${BOARD.down}, ${BOARD.ref}, ${BOARD.up}, ${BOARD.ceil})`,
            boxShadow: `0 0 24px ${hexToRgba(COLORS.gain, 0.5)}`,
          }}
        />
      </div>
    </div>
  );
};

/** Nút ghim phát sáng "Lưu lại để tra cứu 📌". */
const SavePin: React.FC<{ delay: number }> = ({ delay }) => {
  const frame = useCurrentFrame() - delay;
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 9, stiffness: 150 } });
  const glow = 0.5 + 0.5 * Math.sin(frame / 5);
  const wobble = Math.sin(frame / 2.5) * 12 * interpolate(frame, [6, 14, 26, 34], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <div
      style={{
        marginTop: 36,
        display: "flex",
        alignItems: "center",
        gap: 20,
        padding: "28px 52px",
        borderRadius: 999,
        background: COLORS.accent,
        color: COLORS.background,
        fontSize: 54,
        fontWeight: 900,
        opacity: frame < 0 ? 0 : 1,
        transform: `scale(${interpolate(enter, [0, 1], [0.3, 1]) * (1 + 0.03 * Math.sin(frame / 5))})`,
        boxShadow: `0 0 ${40 + 40 * glow}px ${hexToRgba(COLORS.accent, 0.45 + 0.25 * glow)}`,
      }}
    >
      <div style={{ transform: `rotate(${wobble}deg)` }}>
        <Pin size={58} color={COLORS.background} fill={COLORS.background} strokeWidth={2.4} />
      </div>
      Lưu lại để tra cứu 📌
    </div>
  );
};
