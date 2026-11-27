import React from "react";
import { Bookmark, CalendarDays, Coins, Factory, HandCoins, Wallet } from "lucide-react";
import {
  AbsoluteFill,
  CalculateMetadataFunction,
  Html5Audio,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AnimatedUICard } from "../components/AnimatedUICard";
import { Beat } from "../components/Beat";
import { DarkGridBackground, hexToRgba } from "../components/DarkGridBackground";
import { KaraokeSubtitle } from "../components/KaraokeSubtitle";
import { TopHeader } from "../components/TopHeader";
import { loadAudioInfo } from "../lib/audio";
import { WordTiming, estimateTimings } from "../lib/captions";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO, formatNumber } from "../theme";

/**
 * Tập 3: Quy tắc lô 100. Giọng Gemini Zephyr ở public/tap3.mp3, thời gian từng từ ở public/tap3.json
 * (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap3.txt).
 */
export const TAP3_FALLBACK_SECONDS = 34;

/**
 * Mốc cảnh (giây thật của audio) đặt ở điểm kết câu trong public/tap3.json: cảnh 2 sau
 * "cả trăm triệu đâu!", cảnh 3 sau "từ một cổ phiếu cũng được.", cảnh 4 sau "doanh nghiệp nghìn tỷ rồi.".
 * Tạo lại giọng đọc thì xem lại các mốc này và mốc nhịp trong từng cảnh.
 */
const SCENES = { s2: 9.7, s3: 14.9, s4: 26.7 };

export type Tap3Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap3DefaultProps: Tap3Props = {
  audioFile: "tap3.mp3",
  captionsFile: "tap3.json",
  audioSrc: null,
  words: null,
};

export const calculateTap3Metadata: CalculateMetadataFunction<Tap3Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP3_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Lương mười lăm triệu thì đầu tư chứng khoán kiểu gì?" },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Một lô chẵn chỉ là một trăm cổ phiếu, mua lẻ từ một cổ phiếu cũng được." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "Hai mươi lăm nghìn nhân một trăm là hai triệu năm trăm nghìn đồng." },
  { startSec: SCENES.s4, endSec: TAP3_FALLBACK_SECONDS, text: "Lưu video này lại cho ngày nhận lương nhé!" },
];

export const Tap3QuyTacLo100: React.FC<Tap3Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4];
  const scenes = [Scene1, Scene2, Scene3, Scene4];
  const names = ["Cảnh 1: Lương 15 triệu đầu tư gì", "Cảnh 2: 1 lô chẵn 100 cổ phiếu", "Cảnh 3: Chỉ từ 2,5 triệu", "Cảnh 4: Kỳ lương tới"];

  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      {scenes.map((SceneComponent, i) => {
        const start = bounds[i];
        const from = Math.round(start * fps);
        const to = i === scenes.length - 1 ? durationInFrames : Math.round(bounds[i + 1] * fps);
        // Mốc nhịp viết theo giây thật của audio, đổi về frame tính từ đầu cảnh.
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

const vnd = (value: number) => `${formatNumber(value)}đ`;

// ---------- Cảnh 1 (0–9,7s): Lương 15 triệu đầu tư gì? ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.loss} />
    <TopHeader kicker="Đồng nghiệp hỏi mình" title={"Lương 15 triệu\n[đầu tư gì?]"} titleSize={96} />
    {/* "Lương văn phòng mười lăm triệu," */}
    <Beat from={0} durationInFrames={at(3.0)}>
      <AnimatedUICard icon={Wallet} label="Lương văn phòng" value={vnd(15_000_000)} valueTone="accent" valueSize={110} />
    </Beat>
    {/* "cuối tháng dư có hai đến ba triệu thì đầu tư chứng khoán kiểu gì?" */}
    <Beat from={at(3.0)} durationInFrames={at(6.6) - at(3.0)}>
      <AnimatedUICard
        icon={Coins}
        iconTone="gain"
        label="Cuối tháng còn dư"
        value="2–3 triệu"
        valueTone="gain"
        valueSize={110}
        caption="Đủ để đầu tư chứng khoán không?"
      />
    </Beat>
    {/* "Sự thật là bạn không cần cả trăm triệu đâu!" */}
    <Beat from={at(6.6)} durationInFrames={end - at(6.6)} holdEnd>
      <AnimatedUICard label="Phải có sẵn" value={vnd(100_000_000)} valueSize={100} strikeAt={22} caption="Không cần cả trăm triệu" />
    </Beat>
  </AbsoluteFill>
);

// ---------- Cảnh 2 (9,7–14,9s): 1 lô chẵn = 100 cổ phiếu, lô lẻ từ 1 cổ phiếu ----------

const Scene2: React.FC<SceneProps> = ({ end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Quy tắc trên sàn Việt Nam" title={"1 lô chẵn\n[100 cổ phiếu]"} titleSize={108} />
    <Beat from={0} durationInFrames={end} holdEnd>
      <LotGrid />
    </Beat>
  </AbsoluteFill>
);

/** Lưới 10x10: từng ô sáng lần lượt, đếm tới 100 rồi hiện nhãn "1 LÔ CHẴN = 100 CP" và dòng lô lẻ. */
const LotGrid: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fillStart = 6;
  const fillFrames = 66; // khoảng 2,2 giây cho 100 ô
  const lit = interpolate(frame, [fillStart, fillStart + fillFrames], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const done = spring({ frame: frame - fillStart - fillFrames, fps, config: { damping: 10, stiffness: 150 } });
  const enter = spring({ frame, fps, config: { damping: 13 } });

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div
        style={{
          width: 480,
          padding: 24,
          borderRadius: RADIUS,
          background: COLORS.card,
          border: `2px solid ${done > 0.5 ? COLORS.accent : COLORS.cardBorder}`,
          boxShadow: `${CARD_SHADOW}, 0 0 ${60 * done}px ${hexToRgba(COLORS.accent, 0.35 * done)}`,
          display: "grid",
          gridTemplateColumns: "repeat(10, 1fr)",
          gap: 8,
          opacity: enter,
          transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px)`,
        }}
      >
        {Array.from({ length: 100 }, (_, i) => {
          const on = interpolate(lit - i, [0, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div
              key={i}
              style={{
                aspectRatio: "1",
                borderRadius: 6,
                background: on > 0 ? hexToRgba(COLORS.accent, 0.2 + 0.8 * on) : "#20232F",
                boxShadow: on > 0 ? `0 0 ${12 * on}px ${hexToRgba(COLORS.accent, 0.6 * on)}` : "none",
                transform: `scale(${1 + 0.25 * (on > 0 && on < 1 ? 1 - on : 0)})`,
              }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 18, fontWeight: 900 }}>
        <span style={{ fontSize: 64, color: COLORS.text, minWidth: 130, textAlign: "right" }}>{Math.floor(lit)}</span>
        <span style={{ fontSize: 40, color: COLORS.textMuted }}>/ 100 CP</span>
      </div>
      <div
        style={{
          padding: "18px 46px",
          borderRadius: 999,
          background: COLORS.accent,
          color: COLORS.background,
          fontSize: 60,
          fontWeight: 900,
          transform: `scale(${done})`,
          boxShadow: `0 0 40px ${hexToRgba(COLORS.accent, 0.5)}`,
        }}
      >
        1 LÔ CHẴN = 100 CP
      </div>
      <div style={{ fontSize: 34, fontWeight: 700, color: COLORS.textMuted, opacity: done }}>
        Lô lẻ: mua từ 1 cổ phiếu
      </div>
    </div>
  );
};

// ---------- Cảnh 3 (14,9–26,7s): Chỉ từ 2,5 triệu đồng ----------

const PRICE = 25_000;
const LOT = 100;

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Làm phép tính" title={"Chỉ từ\n[2,5 triệu đồng]"} highlightTone="gain" titleSize={108} />
    {/* "Ví dụ một mã cổ phiếu ... giá hai mươi lăm nghìn đồng," */}
    <Beat from={0} durationInFrames={at(18.8)}>
      <AnimatedUICard icon={HandCoins} label="Ví dụ giá một cổ phiếu" value={vnd(PRICE)} valueTone="accent" valueSize={120} caption="Giá minh họa" />
    </Beat>
    {/* "bạn chỉ cần nhân với một trăm, tức là chỉ với hai triệu năm trăm nghìn đồng," */}
    <Beat from={at(18.8)} durationInFrames={at(23.0) - at(18.8)}>
      <Formula resultAt={at(20.6) - at(18.8)} />
    </Beat>
    {/* "bạn đã sở hữu trọn vẹn một lô cổ phiếu của doanh nghiệp nghìn tỷ rồi." */}
    <Beat from={at(23.0)} durationInFrames={end - at(23.0)} holdEnd>
      <AnimatedUICard icon={Factory} iconTone="gain" label="Bạn sở hữu trọn vẹn" value="1 lô cổ phiếu" valueTone="gain" valueSize={96} caption="của một doanh nghiệp nghìn tỷ" glowTone="gain" />
    </Beat>
  </AbsoluteFill>
);

/** Phép tính 25.000đ × 100 = 2.500.000đ: từng vế nảy lên, kết quả xanh ngọc. */
const Formula: React.FC<{ resultAt: number }> = ({ resultAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = (delay: number) => spring({ frame: frame - delay, fps, config: { damping: 8, stiffness: 170 } });
  const a = pop(0);
  const b = pop(12);
  const r = pop(resultAt);

  const term = (text: string, s: number, color: string, size: number) => (
    <div
      style={{
        fontSize: size,
        fontWeight: 900,
        color,
        opacity: interpolate(s, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }),
        transform: `scale(${interpolate(s, [0, 1], [0.4, 1])}) translateY(${interpolate(s, [0, 1], [60, 0])}px)`,
      }}
    >
      {text}
    </div>
  );

  return (
    <div
      style={{
        width: "100%",
        boxSizing: "border-box",
        padding: "54px 40px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `2px solid ${r > 0.5 ? COLORS.gain : COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}, 0 0 ${70 * r}px ${hexToRgba(COLORS.gain, 0.4 * r)}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
        fontFamily: FONT_FAMILY,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        {term(vnd(PRICE), a, COLORS.accent, 96)}
        {term("×", b, COLORS.textMuted, 80)}
        {term(String(LOT), b, COLORS.text, 96)}
      </div>
      {term("=", r, COLORS.textMuted, 80)}
      <div style={{ textShadow: `0 0 ${40 * r}px ${hexToRgba(COLORS.gain, 0.6)}` }}>{term(vnd(PRICE * LOT), r, COLORS.gain, 128)}</div>
    </div>
  );
};

// ---------- Cảnh 4 (26,7s–hết): Bắt đầu từ kỳ lương tới ----------

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Đừng đợi có nhiều tiền" title={"Bắt đầu từ\n[kỳ lương tới]"} titleSize={108} />
    {/* "Đừng đợi có nhiều tiền mới đầu tư, hãy đầu tư từ số tiền nhỏ mỗi tháng khi nhận lương." */}
    <Beat from={0} durationInFrames={at(31.3)}>
      <AnimatedUICard icon={CalendarDays} iconTone="accent" label="Mỗi tháng nhận lương" value="Mua thêm 1 lô" valueTone="accent" valueSize={92}>
        <LotsPerMonth />
      </AnimatedUICard>
    </Beat>
    {/* "Lưu video này lại để chuẩn bị cho ngày nhận lương sắp tới nhé!" */}
    <Beat from={at(31.3)} durationInFrames={end - at(31.3)} holdEnd>
      <SaveCard />
    </Beat>
  </AbsoluteFill>
);

/** 6 tháng, mỗi tháng thêm một khối 1 lô: số tiền nhỏ, đều đặn. */
const LotsPerMonth: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const months = 6;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 18, height: 230, width: "100%" }}>
      {Array.from({ length: months }, (_, m) => (
        <div key={m} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "column-reverse", gap: 6 }}>
            {Array.from({ length: m + 1 }, (_, k) => {
              const s = spring({ frame: frame - 14 - m * 9 - k * 2, fps, config: { damping: 12 } });
              return (
                <div
                  key={k}
                  style={{
                    width: 74,
                    height: 24,
                    borderRadius: 6,
                    background: k === m ? COLORS.accent : hexToRgba(COLORS.accent, 0.45),
                    opacity: s,
                    transform: `translateY(${interpolate(s, [0, 1], [-40, 0])}px)`,
                  }}
                />
              );
            })}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: COLORS.textMuted }}>T{m + 1}</div>
        </div>
      ))}
    </div>
  );
};

/** Icon Bookmark phát sáng và lời nhắc lưu video. */
const SaveCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 9, stiffness: 140 } });
  const glow = 0.5 + 0.5 * Math.sin(frame / 6);
  const fill = interpolate(frame, [16, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AnimatedUICard glowTone="accent">
      <div
        style={{
          width: 220,
          height: 220,
          borderRadius: 110,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: hexToRgba(COLORS.accent, 0.1 + 0.08 * glow),
          boxShadow: `0 0 ${50 + 40 * glow}px ${hexToRgba(COLORS.accent, 0.45 + 0.25 * glow)}`,
          transform: `scale(${interpolate(enter, [0, 1], [0.4, 1])})`,
        }}
      >
        <Bookmark size={120} color={COLORS.accent} fill={hexToRgba(COLORS.accent, fill)} strokeWidth={2.4} />
      </div>
      <div style={{ fontSize: 54, fontWeight: 900, lineHeight: 1.2 }}>
        Lưu video cho
        <br />
        <span style={{ color: COLORS.accent }}>ngày nhận lương</span> 📌
      </div>
    </AnimatedUICard>
  );
};
