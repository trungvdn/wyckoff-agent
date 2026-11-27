import React from "react";
import { CalendarClock, CircleCheckBig, CircleX, Hourglass, ShieldCheck, ShoppingCart, Unlock } from "lucide-react";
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
import { FollowButton } from "../components/FollowButton";
import { KaraokeSubtitle } from "../components/KaraokeSubtitle";
import { TopHeader } from "../components/TopHeader";
import { loadAudioInfo } from "../lib/audio";
import { WordTiming, estimateTimings } from "../lib/captions";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO } from "../theme";

/**
 * Tập 6: Quy tắc giao dịch (T+2.5, biên độ 3 sàn). Giọng Gemini Zephyr ở public/tap6.mp3, thời gian
 * từng từ ở public/tap6.json (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap6.txt).
 */
export const TAP6_FALLBACK_SECONDS = 40;

/**
 * Mốc cảnh (giây thật của audio) theo public/tap6.json: cảnh 2 ở "Lý do là", cảnh 3 ở "Ngoài ra",
 * cảnh 4 ở "Nắm rõ hai quy tắc". Tạo lại giọng đọc thì xem lại các mốc này và các at(...) bên dưới.
 */
const SCENES = { s2: 6.7, s3: 18.7, s4: 31.9 };

export type Tap6Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap6DefaultProps: Tap6Props = {
  audioFile: "tap6.mp3",
  captionsFile: "tap6.json",
  audioSrc: null,
  words: null,
};

export const calculateTap6Metadata: CalculateMetadataFunction<Tap6Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP6_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Mua sáng, chiều giá tăng vội bán nhưng hệ thống báo lỗi." },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Chu kỳ thanh toán T cộng hai phẩy năm: chiều thứ Tư hàng mới về." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "Biên độ: HOSE bảy, HNX mười, UPCoM mười lăm phần trăm." },
  { startSec: SCENES.s4, endSec: TAP6_FALLBACK_SECONDS, text: "Follow kênh để xem tập cuối về quản trị rủi ro nhé!" },
];

export const Tap6QuyTacGiaoDich: React.FC<Tap6Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4];
  const scenes = [Scene1, Scene2, Scene3, Scene4];
  const names = ["Cảnh 1: Bán chiều bị lỗi", "Cảnh 2: T+2.5", "Cảnh 3: Biên độ 3 sàn", "Cảnh 4: Tập tiếp theo"];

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

const UPCOM_COLOR = "#A855F7";

// ---------- Cảnh 1 (0–7,1s): Mua sáng bán chiều được không? ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.loss} />
    <TopHeader kicker="Luật chơi thị trường" title={"Mua sáng\n[bán chiều]\nđược không?"} titleSize={92} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Nút bán hiện ở "vội bấm bán", lỗi đỏ bật ra ở "hệ thống báo lỗi" */}
      <SellAttempt pressAt={at(3.2)} errorAt={at(5.0)} />
    </Beat>
  </AbsoluteFill>
);

const SellAttempt: React.FC<{ pressAt: number; errorAt: number }> = ({ pressAt, errorAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const press = spring({ frame: frame - pressAt, fps, config: { damping: 10, stiffness: 200 } });
  const pressed = frame >= pressAt && frame < pressAt + 6;
  const err = spring({ frame: frame - errorAt, fps, config: { damping: 9, stiffness: 160 } });
  const shake = frame >= errorAt && frame < errorAt + 14 ? Math.sin((frame - errorAt) * 2.2) * 14 * (1 - (frame - errorAt) / 14) : 0;

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 40 }}>
      <AnimatedUICard delay={0} row icon={ShoppingCart} iconTone="gain" label="Sáng nay 9:30 · Đã mua" value="Cổ phiếu A" valueSize={64} caption="Chiều 14:00: giá tăng +3%" />
      <div
        style={{
          padding: "26px 90px",
          borderRadius: 999,
          background: COLORS.loss,
          color: COLORS.text,
          fontSize: 50,
          fontWeight: 900,
          opacity: press,
          transform: `scale(${pressed ? 0.92 : interpolate(press, [0, 1], [0.6, 1])})`,
          boxShadow: `0 0 40px ${hexToRgba(COLORS.loss, 0.5)}`,
        }}
      >
        BÁN NGAY
      </div>
      <div
        style={{
          width: "100%",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          gap: 28,
          padding: "30px 34px",
          borderRadius: RADIUS,
          background: hexToRgba(COLORS.loss, 0.12),
          border: `3px solid ${COLORS.loss}`,
          boxShadow: `${CARD_SHADOW}, 0 0 60px ${hexToRgba(COLORS.loss, 0.45)}`,
          opacity: Math.min(1, err * 1.5),
          transform: `translateX(${shake}px) scale(${interpolate(err, [0, 1], [0.7, 1])})`,
        }}
      >
        <CircleX size={96} color={COLORS.loss} strokeWidth={2.6} style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.loss }}>LỖI ĐẶT LỆNH</div>
          <div style={{ fontSize: 38, fontWeight: 700, color: COLORS.text, lineHeight: 1.25, whiteSpace: "nowrap" }}>
            Không đủ số dư chứng khoán khả dụng
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------- Cảnh 2 (7,1–19,3s): Quy tắc T+2.5 ----------

const Scene2: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Chu kỳ thanh toán" title={"Quy tắc [T+2.5]\ntại Việt Nam"} titleSize={96} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Dấu T+2.5 nảy ở "T cộng hai phẩy năm"; mốc ngày hiện theo "thứ Hai", "thì phải đến", "chiều thứ Tư" */}
      <SettlementBadge at={at(10.1)} />
      <Timeline day1={at(12.4)} day2={at(13.9)} day3={at(14.5)} sellAt={at(16.8)} />
    </Beat>
  </AbsoluteFill>
);

const SettlementBadge: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - at, fps, config: { damping: 8, stiffness: 170 } });
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        marginBottom: 56,
        padding: "18px 40px",
        borderRadius: 999,
        border: `3px solid ${COLORS.accent}`,
        background: hexToRgba(COLORS.accent, 0.12),
        color: COLORS.accent,
        fontSize: 44,
        fontWeight: 900,
        opacity: Math.min(1, pop * 1.5),
        transform: `scale(${Math.max(0, pop)})`,
      }}
    >
      <CalendarClock size={52} color={COLORS.accent} strokeWidth={2.4} /> Hàng về sau 2,5 ngày
    </div>
  );
};

type DayProps = { delay: number; day: string; note: string; icon: typeof ShoppingCart; tone: string; glowAt?: number };

const DayNode: React.FC<DayProps> = ({ delay, day, note, icon: Icon, tone, glowAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - delay, fps, config: { damping: 11, stiffness: 140 } });
  const glow = glowAt === undefined ? 0 : interpolate(frame, [glowAt, glowAt + 10], [0, 1], clamp);
  const pulse = glow > 0 ? 1 + 0.05 * Math.sin((frame - (glowAt ?? 0)) / 4) * glow : 1;
  return (
    <div
      style={{
        width: 290,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
        opacity: Math.min(1, enter * 1.4),
        transform: `translateY(${interpolate(enter, [0, 1], [80, 0])}px) scale(${pulse})`,
      }}
    >
      <div
        style={{
          width: 150,
          height: 150,
          borderRadius: 75,
          background: glow > 0 ? hexToRgba(COLORS.gain, 0.2 * glow) : COLORS.card,
          border: `4px solid ${tone}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: `${CARD_SHADOW}, 0 0 ${80 * glow}px ${hexToRgba(COLORS.gain, 0.8)}`,
          zIndex: 1,
        }}
      >
        <Icon size={74} color={tone} strokeWidth={2.4} />
      </div>
      <div style={{ fontSize: 40, fontWeight: 900, color: COLORS.text, textAlign: "center" }}>{day}</div>
      <div style={{ fontSize: 30, fontWeight: 700, color: tone, textAlign: "center", lineHeight: 1.25, whiteSpace: "pre-line" }}>{note}</div>
    </div>
  );
};

const Timeline: React.FC<{ day1: number; day2: number; day3: number; sellAt: number }> = ({ day1, day2, day3, sellAt }) => {
  const frame = useCurrentFrame();
  const line1 = interpolate(frame, [day1 + 4, day2], [0, 1], clamp);
  const line2 = interpolate(frame, [day2 + 2, day3], [0, 1], clamp);
  const lineStyle = (p: number, color: string): React.CSSProperties => ({
    position: "absolute",
    top: 73,
    height: 8,
    borderRadius: 4,
    background: color,
    width: `${p * 26}%`,
  });
  return (
    <div style={{ position: "relative", width: 936, display: "flex", justifyContent: "space-between" }}>
      <div style={{ position: "absolute", top: 73, left: "16%", width: "68%", height: 8, borderRadius: 4, background: COLORS.cardBorder }} />
      <div style={{ ...lineStyle(line1, COLORS.textMuted), left: "16%" }} />
      <div style={{ ...lineStyle(line2, COLORS.gain), left: "50%" }} />
      <DayNode delay={day1} day="Thứ 2" note="Mua" icon={ShoppingCart} tone={COLORS.accent} />
      <DayNode delay={day2} day="Thứ 3" note="Chờ xử lý" icon={Hourglass} tone={COLORS.textMuted} />
      <DayNode delay={day3} day="Chiều Thứ 4" note={"Hàng về\nĐược bán"} icon={Unlock} tone={COLORS.gain} glowAt={sellAt} />
    </div>
  );
};

// ---------- Cảnh 3 (19,3–33,9s): Biên độ 3 sàn ----------

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Giới hạn tăng giảm trong ngày" title={"Biên độ [3 sàn]\ngiao dịch"} titleSize={96} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Mỗi cột mọc lên đúng lúc đọc tên sàn */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 48, height: 700 }}>
        <BandBar delay={at(23.9)} name="HOSE" pct={7} color={COLORS.gain} />
        <BandBar delay={at(25.7)} name="HNX" pct={10} color={COLORS.accent} />
        <BandBar delay={at(27.8)} name="UPCoM" pct={15} color={UPCOM_COLOR} note="Biến động mạnh nhất" />
      </div>
      <RefNote at={at(30.1)} />
    </Beat>
  </AbsoluteFill>
);

const BandBar: React.FC<{ delay: number; name: string; pct: number; color: string; note?: string }> = ({ delay, name, pct, color, note }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grow = spring({ frame: frame - delay, fps, config: { damping: 13, stiffness: 90 } });
  const height = pct * 30 * grow;
  const shown = frame >= delay;
  return (
    <div style={{ width: 260, display: "flex", flexDirection: "column", alignItems: "center", gap: 16, opacity: shown ? 1 : 0.25 }}>
      <div style={{ fontSize: 30, fontWeight: 700, color, height: 40, opacity: note ? interpolate(frame, [delay + 12, delay + 22], [0, 1], clamp) : 0, whiteSpace: "nowrap" }}>
        {note ?? ""}
      </div>
      <div style={{ fontSize: 76, fontWeight: 900, color, opacity: interpolate(frame, [delay + 6, delay + 14], [0, 1], clamp) }}>±{pct}%</div>
      <div
        style={{
          width: "100%",
          height: Math.max(6, height),
          borderRadius: `${RADIUS}px ${RADIUS}px 6px 6px`,
          background: `linear-gradient(180deg, ${color}, ${hexToRgba(color, 0.35)})`,
          boxShadow: `0 0 50px ${hexToRgba(color, 0.45 * grow)}`,
        }}
      />
      <div style={{ fontSize: 46, fontWeight: 900, color: COLORS.text }}>{name}</div>
    </div>
  );
};

const RefNote: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ marginTop: 26, fontSize: 32, fontWeight: 500, color: COLORS.textMuted, textAlign: "center", opacity: interpolate(frame, [at, at + 10], [0, 1], clamp) }}>
      Tính so với giá tham chiếu của phiên
    </div>
  );
};

// ---------- Cảnh 4 (33,9s–hết): Đón xem tập tiếp theo ----------

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Đón xem tập tiếp theo" title={"3 nguyên tắc\ngiữ tiền [an toàn]"} titleSize={96} />
    {/* "Nắm rõ hai quy tắc này": tóm tắt 2 quy tắc; "Follow kênh": thẻ Tập 7 */}
    <Beat from={0} durationInFrames={at(36.6)}>
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 30 }}>
        <RecapRow delay={at(32.1)} text="T+2.5: chiều thứ Tư mới bán được" />
        <RecapRow delay={at(32.7)} text="Biên độ: HOSE 7% · HNX 10% · UPCoM 15%" />
      </div>
    </Beat>
    <Beat from={at(36.6)} durationInFrames={end - at(36.6)} holdEnd>
      <AnimatedUICard delay={0} glowTone="accent" icon={ShieldCheck} iconTone="accent" label="Tập 7 · Tập cuối" value="Quản trị rủi ro" valueSize={96} caption="3 nguyên tắc giữ tiền an toàn">
        <div style={{ marginTop: 30 }}>
          <FollowButton label="Follow" delay={8} />
        </div>
      </AnimatedUICard>
    </Beat>
  </AbsoluteFill>
);

const RecapRow: React.FC<{ delay: number; text: string }> = ({ delay, text }) => (
  <AnimatedUICard delay={delay} row icon={CircleCheckBig} iconTone="gain" value={text} valueSize={40} />
);
