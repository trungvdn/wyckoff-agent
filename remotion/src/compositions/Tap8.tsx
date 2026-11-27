import React from "react";
import { CircleHelp, Receipt, Repeat, Scale, Stamp, TrendingUp } from "lucide-react";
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
import { VersusComparison } from "../components/VersusComparison";
import { loadAudioInfo } from "../lib/audio";
import { WordTiming, estimateTimings } from "../lib/captions";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO, formatNumber } from "../theme";

/**
 * Tập 8: Phí và thuế khi mua bán. Giọng Gemini Zephyr ở public/tap8.mp3, thời gian từng từ ở public/tap8.json
 * (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap8.txt).
 *
 * Số liệu ví dụ: 100 cổ phiếu giá 50.000đ, bán 51.000đ, phí 0,15% mỗi chiều, thuế 0,1% giá trị bán.
 */
export const TAP8_FALLBACK_SECONDS = 45;

/**
 * Mốc cảnh (giây thật của audio) theo public/tap8.json: cảnh 2 ở "Lý do là", cảnh 3 ở "Ví dụ",
 * cảnh 3b ở "Vì vậy" tới hết. Tạo lại giọng đọc thì xem lại các mốc này và các at(...).
 */
const SCENES = { s2: 6.7, s3: 27.0, s3b: 36.6 };

const BUY = 5_000_000;
const SELL = 5_100_000;
const FEE_RATE = 0.0015;
const TAX_RATE = 0.001;
const BUY_FEE = BUY * FEE_RATE; // 7.500
const SELL_FEE = SELL * FEE_RATE; // 7.650
const SELL_TAX = SELL * TAX_RATE; // 5.100
const GROSS = SELL - BUY; // 100.000
const NET = GROSS - BUY_FEE - SELL_FEE - SELL_TAX; // 79.750

export type Tap8Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap8DefaultProps: Tap8Props = {
  audioFile: "tap8.mp3",
  captionsFile: "tap8.json",
  audioSrc: null,
  words: null,
};

export const calculateTap8Metadata: CalculateMetadataFunction<Tap8Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP8_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Giá tăng hai phần trăm nhưng tiền về ít hơn bạn tính." },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Mỗi lần giao dịch có hai khoản bị trừ: phí và thuế." },
  { startSec: SCENES.s3, endSec: SCENES.s3b, text: "Lãi một trăm nghìn, về tay khoảng tám mươi nghìn." },
  { startSec: SCENES.s3b, endSec: TAP8_FALLBACK_SECONDS, text: "Đừng mua bán liên tục, hãy so sánh biểu phí." },
];

export const Tap8PhiVaThue: React.FC<Tap8Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s3b];
  const scenes = [Scene1, Scene2, Scene3, Scene3b];
  const names = ["Cảnh 1: Lãi 2% còn 1,6%", "Cảnh 2: Phí & thuế", "Cảnh 3: Ví dụ", "Cảnh 4: Bài học"];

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

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Phần trăm kiểu Việt Nam: 1.6 -> "1,6". */
const pct = (v: number) => v.toFixed(1).replace(".", ",");

// ---------- Cảnh 1 (0–6,7s): Lãi 2% mà về tay chưa tới 1,7%? ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Tiền về tài khoản" title={"Lãi 2% mà về tay\n[chưa tới 1,7%]?"} titleSize={88} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Thông báo khớp hiện ở "giá tăng hai phần trăm", số chạy lùi ở "tiền về tài khoản lại ít hơn" */}
      <FillNotice showAt={at(1.0)} dropAt={at(4.4)} />
    </Beat>
  </AbsoluteFill>
);

const FillNotice: React.FC<{ showAt: number; dropAt: number }> = ({ showAt, dropAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const drop = interpolate(frame, [dropAt, dropAt + 36], [0, 1], clamp);
  const value = 2 - drop * (2 - (NET / BUY) * 100);
  const tone = drop > 0.05 ? COLORS.accent : COLORS.gain;
  const question = spring({ frame: frame - dropAt - 36, fps, config: { damping: 8, stiffness: 170 } });
  return (
    <AnimatedUICard delay={showAt} glowTone={drop > 0.05 ? "accent" : "gain"}>
      <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 34, fontWeight: 700, color: COLORS.textMuted }}>
        <TrendingUp size={44} color={COLORS.gain} strokeWidth={2.6} /> Đã khớp lệnh bán · Cổ phiếu A
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 30, marginTop: 20 }}>
        <div style={{ fontSize: 170, fontWeight: 900, color: tone, lineHeight: 1 }}>+{pct(value)}%</div>
        <div style={{ transform: `scale(${Math.max(0, question)})` }}>
          <CircleHelp size={110} color={COLORS.accent} strokeWidth={2.4} />
        </div>
      </div>
      <div style={{ marginTop: 16, fontSize: 32, fontWeight: 500, color: COLORS.textMuted, textAlign: "center", opacity: drop }}>
        Tiền về tài khoản ít hơn bạn tính
      </div>
    </AnimatedUICard>
  );
};

// ---------- Cảnh 2 (6,7–27s): Phí giao dịch & thuế ----------

const Scene2: React.FC<SceneProps> = ({ at, end }) => {
  const vs = at(11.3);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.loss} />
      <TopHeader kicker="Hai khoản bị trừ" title={"Phí giao dịch\n& thuế"} titleSize={96} />
      {/* "hai khoản bị trừ: phí và thuế" */}
      <Beat from={0} durationInFrames={vs}>
        <div style={{ display: "flex", gap: 40, justifyContent: "center" }}>
          <MinusChip at={at(9.6)} label="Phí" color={COLORS.accent} />
          <MinusChip at={at(10.2)} label="Thuế" color={COLORS.loss} />
        </div>
      </Beat>
      {/* Cột phí ở "Thứ nhất là phí giao dịch", cột thuế ở "Thứ hai là thuế", ghi chú ở "kể cả khi bạn bán lỗ" */}
      <Beat from={vs} durationInFrames={end - vs} holdEnd>
        <VersusComparison
          leftAt={0}
          rightAt={at(18.8) - vs}
          highlightAt={at(24.3) - vs}
          left={{
            title: "Phí giao dịch",
            verdict: "~0,15% mỗi chiều",
            tone: "accent",
            icon: Receipt,
            score: 0,
            notes: ["Thu khi mua và khi bán"],
          }}
          right={{
            title: "Thuế TNCN",
            verdict: "0,1% giá trị bán",
            tone: "loss",
            icon: Stamp,
            score: 0,
            notes: ["Bán lỗ vẫn bị thu"],
          }}
        />
        <FadeNote at={at(16.0) - vs} text="Mức phí tùy công ty chứng khoán" />
      </Beat>
    </AbsoluteFill>
  );
};

const MinusChip: React.FC<{ at: number; label: string; color: string }> = ({ at, label, color }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - at, fps, config: { damping: 8, stiffness: 170 } });
  return (
    <div
      style={{
        padding: "34px 60px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `4px solid ${color}`,
        boxShadow: `${CARD_SHADOW}, 0 0 50px ${hexToRgba(color, 0.45)}`,
        fontSize: 96,
        fontWeight: 900,
        color,
        opacity: Math.min(1, pop * 1.5),
        transform: `scale(${Math.max(0, pop)})`,
      }}
    >
      − {label}
    </div>
  );
};

const FadeNote: React.FC<{ at: number; text: string }> = ({ at, text }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        marginTop: 26,
        fontSize: 30,
        fontWeight: 500,
        color: COLORS.textMuted,
        textAlign: "center",
        opacity: interpolate(frame, [at, at + 10], [0, 1], clamp),
      }}
    >
      {text}
    </div>
  );
};

// ---------- Cảnh 3 (27–36,6s): Lãi 100.000 còn bao nhiêu? ----------

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Ví dụ cụ thể" title={"Lãi 100.000\n[còn bao nhiêu]?"} titleSize={92} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Mua, bán ở "mua năm triệu", "bán được"; thanh lãi ở "Lãi trên giấy"; cắt ở "trừ phí hai chiều và thuế" */}
      <AnimatedUICard delay={at(27.4)}>
        <TradeLine buyAt={at(27.6)} sellAt={at(28.8)} />
        <ProfitBar
          grossAt={at(30.9)}
          cuts={[
            { at: at(32.9), label: "Phí mua", amount: BUY_FEE },
            { at: at(33.4), label: "Phí bán", amount: SELL_FEE },
            { at: at(33.8), label: "Thuế bán", amount: SELL_TAX },
          ]}
          netAt={at(34.5)}
        />
      </AnimatedUICard>
    </Beat>
  </AbsoluteFill>
);

const TradeLine: React.FC<{ buyAt: number; sellAt: number }> = ({ buyAt, sellAt }) => {
  const frame = useCurrentFrame();
  const item = (t: number, label: string, value: string, align: "left" | "right") => (
    <div style={{ opacity: interpolate(frame, [t, t + 8], [0, 1], clamp), textAlign: align }}>
      <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.textMuted }}>{label}</div>
      <div style={{ fontSize: 44, fontWeight: 900, color: COLORS.text, whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 30, marginBottom: 34 }}>
      {item(buyAt, "Mua", `${formatNumber(BUY)}đ`, "left")}
      {item(sellAt, "Bán", `${formatNumber(SELL)}đ`, "right")}
    </div>
  );
};

type Cut = { at: number; label: string; amount: number };

/** Thanh lãi 100.000đ bị cắt dần từ phải sang trái theo từng khoản, phần còn lại phát sáng xanh. */
const ProfitBar: React.FC<{ grossAt: number; cuts: Cut[]; netAt: number }> = ({ grossAt, cuts, netAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grow = interpolate(frame, [grossAt, grossAt + 14], [0, 1], clamp);
  const net = spring({ frame: frame - netAt, fps, config: { damping: 10, stiffness: 150 } });
  const removed = cuts.reduce((sum, c) => sum + c.amount * interpolate(frame, [c.at, c.at + 8], [0, 1], clamp), 0);
  const left = GROSS - removed;
  const COLORS_CUT = [COLORS.accent, "#F97316", COLORS.loss];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, opacity: grow }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 32, fontWeight: 700, color: COLORS.textMuted }}>Lãi trên giấy</span>
        <span style={{ fontSize: 40, fontWeight: 900, color: COLORS.text }}>{formatNumber(GROSS)}đ</span>
      </div>
      <div style={{ position: "relative", height: 64, borderRadius: 16, overflow: "hidden", background: COLORS.cardBorder }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: `${grow * 100}%`,
            display: "flex",
          }}
        >
          <div
            style={{
              width: `${(left / GROSS) * 100}%`,
              background: COLORS.gain,
              boxShadow: `0 0 ${40 * net}px ${hexToRgba(COLORS.gain, 0.9)}`,
            }}
          />
          {cuts.map((c, i) => {
            const p = interpolate(frame, [c.at, c.at + 8], [0, 1], clamp);
            return (
              <div
                key={c.label}
                style={{
                  width: `${((c.amount * p) / GROSS) * 100}%`,
                  background: `repeating-linear-gradient(45deg, ${COLORS_CUT[i]}, ${COLORS_CUT[i]} 8px, ${hexToRgba(COLORS_CUT[i], 0.5)} 8px, ${hexToRgba(COLORS_CUT[i], 0.5)} 16px)`,
                }}
              />
            );
          })}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {cuts.map((c, i) => (
          <div
            key={c.label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 32,
              fontWeight: 700,
              color: COLORS_CUT[i],
              opacity: interpolate(frame, [c.at, c.at + 6], [0, 1], clamp),
            }}
          >
            <span>{c.label}</span>
            <span>−{formatNumber(c.amount)}đ</span>
          </div>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 24,
          paddingTop: 16,
          borderTop: `2px solid ${COLORS.cardBorder}`,
          opacity: Math.min(1, net * 1.5),
          transform: `scale(${interpolate(net, [0, 1], [0.9, 1])})`,
        }}
      >
        <span style={{ fontSize: 36, fontWeight: 700, color: COLORS.text }}>Về tay</span>
        <span style={{ fontSize: 64, fontWeight: 900, color: COLORS.gain }}>
          ≈ {formatNumber(NET)}đ <span style={{ fontSize: 40 }}>({pct((NET / BUY) * 100)}%)</span>
        </span>
      </div>
    </div>
  );
};

// ---------- Cảnh 4 (36,6s–hết): Bài học rút ra ----------

const Scene3b: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Bài học rút ra" title={"Phí nhỏ,\n[cộng dồn lớn]"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* "đừng mua bán liên tục", "hãy so sánh biểu phí" */}
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 30 }}>
        <AnimatedUICard delay={at(37.4)} row icon={Repeat} iconTone="loss" label="Đừng" value="Mua bán liên tục vì chênh lệch nhỏ" valueSize={40} />
        <AnimatedUICard delay={at(39.9)} row icon={Scale} iconTone="gain" label="Nên" value="So sánh biểu phí trước khi chọn công ty chứng khoán" valueSize={40} />
      </div>
    </Beat>
  </AbsoluteFill>
);
