import React from "react";
import {
  Armchair,
  BellRing,
  Briefcase,
  Clock,
  Coins,
  HandCoins,
  Landmark,
  PiggyBank,

} from "lucide-react";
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
import { AnimatedUICard } from "../components/AnimatedUICard";
import { Beat } from "../components/Beat";
import { DarkGridBackground, hexToRgba } from "../components/DarkGridBackground";
import { FollowButton } from "../components/FollowButton";
import { KaraokeSubtitle } from "../components/KaraokeSubtitle";
import { TopHeader } from "../components/TopHeader";
import { VersusComparison } from "../components/VersusComparison";
import { loadAudioInfo } from "../lib/audio";
import { WordTiming, estimateTimings } from "../lib/captions";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO } from "../theme";

/**
 * Tập 2: Cổ tức là gì. Giọng Gemini Zephyr ở public/tap2.mp3, thời gian từng từ ở
 * public/tap2.json (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap2.txt).
 * Mốc cảnh đặt ở điểm kết câu trong public/tap2.json (giây thật của audio); cảnh 4 kéo tới hết audio.
 * Tạo lại giọng đọc thì xem lại SCENES theo thời gian câu mới.
 */
export const TAP2_FALLBACK_SECONDS = 38;

/** Kết cảnh 1 sau "phê thật sự!", cảnh 2 sau "chia đều cho các cổ đông.", cảnh 3 sau "gửi tiết kiệm.". */
const SCENES = { s2: 6.4, s3: 20.2, s4: 29.9 };

export type Tap2Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap2DefaultProps: Tap2Props = {
  audioFile: "tap2.mp3",
  captionsFile: "tap2.json",
  audioSrc: null,
  words: null,
};

export const calculateTap2Metadata: CalculateMetadataFunction<Tap2Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP2_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: 6.4, text: "Đang ngồi họp với sếp thì điện thoại báo ting ting nhận tiền cổ tức." },
  { startSec: 6.4, endSec: 20.2, text: "Cách nhàn nhất là đầu tư để nhận cổ tức." },
  { startSec: 20.2, endSec: 29.9, text: "Cuối năm công ty có lãi, họ trích tiền mặt chia cho cổ đông." },
  { startSec: 29.9, endSec: 37.6, text: "Follow kênh để tập sau mình chỉ cách trích mười phần trăm lương." },
];

export const Tap2CoTucLaGi: React.FC<Tap2Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const f = (sec: number) => Math.round(sec * fps);
  const timings = words ?? estimateTimings(FALLBACK_TEXT);

  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      <Sequence from={0} durationInFrames={f(SCENES.s2)} name="Cảnh 1: Ting ting cổ tức">
        <Scene1 f={f} />
      </Sequence>
      <Sequence from={f(SCENES.s2)} durationInFrames={f(SCENES.s3) - f(SCENES.s2)} name="Cảnh 2: Không cần canh bảng">
        <Scene2 f={f} />
      </Sequence>
      <Sequence from={f(SCENES.s3)} durationInFrames={f(SCENES.s4) - f(SCENES.s3)} name="Cảnh 3: Tiết kiệm vs Cổ tức">
        <Scene3 f={f} />
      </Sequence>
      <Sequence from={f(SCENES.s4)} durationInFrames={Math.max(1, durationInFrames - f(SCENES.s4))} name="Cảnh 4: Trích 10% lương">
        <Scene4 f={f} sceneFrames={Math.max(1, durationInFrames - f(SCENES.s4))} />
      </Sequence>
      <KaraokeSubtitle words={timings} />
      {audioSrc ? <Html5Audio src={audioSrc} /> : null}
    </AbsoluteFill>
  );
};

type SceneProps = { f: (sec: number) => number };

// ---------- Cảnh 1 (0–9s): Ting ting nhận cổ tức ----------

const Scene1: React.FC<SceneProps> = ({ f }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Đang họp với sếp thì..." title={"[Ting ting]\nnhận cổ tức"} highlightTone="gain" titleSize={116} />
    <Beat from={0} durationInFrames={f(3.6)}>
      <BalanceNotification />
    </Beat>
    <Beat from={f(3.6)} durationInFrames={f(SCENES.s2) - f(3.6)} holdEnd>
      <AnimatedUICard
        icon={Armchair}
        iconTone="gain"
        label="Thu nhập thụ động"
        value="Tiền tự về"
        valueTone="gain"
        valueSize={104}
        caption="Bạn đang họp, tiền vẫn chạy về tài khoản"
      />
    </Beat>
  </AbsoluteFill>
);

/** Thẻ thông báo biến động số dư như trên điện thoại. */
const BalanceNotification: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ring = Math.sin(frame / 2) * 16 * interpolate(frame, [4, 10, 26, 34], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const amountIn = spring({ frame: frame - 16, fps, config: { damping: 10, stiffness: 160 } });

  return (
    <AnimatedUICard glowTone="gain" style={{ alignItems: "stretch", textAlign: "left", padding: "36px 40px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <div
          style={{
            width: 84,
            height: 84,
            borderRadius: 18,
            background: hexToRgba(COLORS.gain, 0.15),
            border: `2px solid ${hexToRgba(COLORS.gain, 0.4)}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transform: `rotate(${ring}deg)`,
          }}
        >
          <BellRing size={48} color={COLORS.gain} strokeWidth={2.4} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 36, fontWeight: 900 }}>Biến động số dư</div>
          <div style={{ fontSize: 28, fontWeight: 500, color: COLORS.textMuted }}>Tài khoản chứng khoán · vừa xong</div>
        </div>
      </div>
      <div
        style={{
          fontSize: 86,
          fontWeight: 900,
          whiteSpace: "nowrap",
          color: COLORS.gain,
          textAlign: "center",
          margin: "18px 0 6px",
          transform: `scale(${interpolate(amountIn, [0, 1], [0.6, 1])})`,
          opacity: interpolate(amountIn, [0, 0.4], [0, 1], { extrapolateRight: "clamp" }),
          textShadow: `0 0 40px ${hexToRgba(COLORS.gain, 0.5)}`,
        }}
      >
        + 2.450.000 VNĐ
      </div>
      <div style={{ fontSize: 32, fontWeight: 500, color: COLORS.textMuted, textAlign: "center" }}>
        Nội dung: <span style={{ color: COLORS.text, fontWeight: 700 }}>Chi trả cổ tức bằng tiền</span>
      </div>
    </AnimatedUICard>
  );
};

// ---------- Cảnh 2 (9–21s): Không cần canh bảng điện ----------

const Scene2: React.FC<SceneProps> = ({ f }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.loss} />
    <TopHeader kicker="Không lướt sóng" title={"Không cần\n[canh bảng điện]"} titleSize={100} />
    <Beat from={0} durationInFrames={f(10.5 - SCENES.s2)}>
      <AnimatedUICard row icon={Clock} iconTone="loss" label="Dân văn phòng: 8 tiếng ở công ty" value="0 phút canh bảng" valueTone="loss" valueSize={52} />
      <CrossedChart />
    </Beat>
    <Beat from={f(10.5 - SCENES.s2)} durationInFrames={f(14.7 - SCENES.s2) - f(10.5 - SCENES.s2)}>
      <AnimatedUICard
        icon={HandCoins}
        iconTone="accent"
        label="Cách nhàn nhất"
        value="Đầu tư nhận CỔ TỨC"
        valueTone="accent"
        valueSize={78}
        caption="Không cần nhìn giá lên xuống từng phút"
      />
    </Beat>
    <Beat from={f(14.7 - SCENES.s2)} durationInFrames={f(SCENES.s3 - SCENES.s2) - f(14.7 - SCENES.s2)} holdEnd>
      <ProfitPie />
      <AnimatedUICard delay={10} row icon={Coins} iconTone="accent" label="Chia lợi nhuận cuối năm" value="cho từng cổ đông" valueTone="accent" valueSize={56} />
    </Beat>
  </AbsoluteFill>
);

/** Biểu đồ nến dày đặc khó đọc, sau đó bị gạch chéo đỏ. */
const CrossedChart: React.FC = () => {
  const frame = useCurrentFrame();
  const W = 860;
  const H = 400;
  const count = 46;
  let price = 0.5;
  const candles = Array.from({ length: count }, (_, i) => {
    const open = price;
    price = Math.min(0.9, Math.max(0.1, price + (random(`c${i}`) - 0.5) * 0.16));
    const close = price;
    const high = Math.max(open, close) + random(`h${i}`) * 0.07;
    const low = Math.min(open, close) - random(`l${i}`) * 0.07;
    return { open, close, high, low };
  });
  const shown = interpolate(frame, [0, 30], [0, count], { extrapolateRight: "clamp" });
  const cross = interpolate(frame, [42, 56], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const step = W / count;
  const y = (v: number) => H - v * H;

  return (
    <AnimatedUICard style={{ padding: 24, width: "100%" }}>
      <div style={{ position: "relative", width: W, height: H }}>
        <svg width={W} height={H} style={{ opacity: interpolate(cross, [0, 1], [1, 0.45]) }}>
          {[0.2, 0.4, 0.6, 0.8].map((g) => (
            <line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke={COLORS.cardBorder} strokeWidth={2} />
          ))}
          {candles.map((c, i) =>
            i < shown ? (
              <g key={i}>
                <line x1={i * step + step / 2} x2={i * step + step / 2} y1={y(c.high)} y2={y(c.low)} stroke={c.close >= c.open ? COLORS.gain : COLORS.loss} strokeWidth={2} />
                <rect
                  x={i * step + 3}
                  width={step - 6}
                  y={y(Math.max(c.open, c.close))}
                  height={Math.max(3, Math.abs(c.close - c.open) * H)}
                  fill={c.close >= c.open ? COLORS.gain : COLORS.loss}
                />
              </g>
            ) : null,
          )}
        </svg>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {[
            [40, 40, W - 40, H - 40],
            [W - 40, 40, 40, H - 40],
          ].map(([x1, y1, x2, y2], i) => {
            const t = interpolate(cross, [i * 0.5, i * 0.5 + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x1 + (x2 - x1) * t}
                y2={y1 + (y2 - y1) * t}
                stroke={COLORS.loss}
                strokeWidth={22}
                strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 16px ${hexToRgba(COLORS.loss, 0.8)})` }}
              />
            );
          })}
        </svg>
      </div>
      <div style={{ fontSize: 38, fontWeight: 700, color: COLORS.loss, opacity: cross }}>Canh bảng cả ngày để lướt sóng</div>
    </AnimatedUICard>
  );
};

/** Bánh lợi nhuận: một phần giữ lại, phần phát sáng vàng chia cho cổ đông. */
const ProfitPie: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12 } });
  const slice = spring({ frame: frame - 14, fps, config: { damping: 10, stiffness: 120 } });
  const R = 190;
  const share = 0.35; // phần chia cổ tức, minh họa
  const angle = share * Math.PI * 2;
  const end = { x: R * Math.sin(angle), y: -R * Math.cos(angle) };
  const pull = 36 * slice;
  const mid = angle / 2;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 36, opacity: enter, transform: `scale(${interpolate(enter, [0, 1], [0.7, 1])})` }}>
      <svg width={2 * R + 80} height={2 * R + 80} viewBox={`${-R - 40} ${-R - 40} ${2 * R + 80} ${2 * R + 80}`}>
        <circle r={R} fill={COLORS.card} stroke={COLORS.cardBorder} strokeWidth={4} />
        <path
          d={`M 0 0 L 0 ${-R} A ${R} ${R} 0 0 1 ${end.x} ${end.y} Z`}
          fill={COLORS.accent}
          transform={`translate(${pull * Math.sin(mid)} ${-pull * Math.cos(mid)})`}
          style={{ filter: `drop-shadow(0 0 ${24 * slice}px ${hexToRgba(COLORS.accent, 0.8)})` }}
        />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, fontSize: 34, fontWeight: 700 }}>
        <LegendRow color={COLORS.accent} text="Chia cổ đông" />
        <LegendRow color={COLORS.cardBorder} text="Giữ lại phát triển" />
      </div>
    </div>
  );
};

const LegendRow: React.FC<{ color: string; text: string }> = ({ color, text }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14, color: COLORS.text }}>
    <div style={{ width: 30, height: 30, borderRadius: 8, background: color }} />
    {text}
  </div>
);

// ---------- Cảnh 3 (21–34s): Tiết kiệm vs Cổ tức ----------

const Scene3: React.FC<SceneProps> = ({ f }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Cùng một khoản tiền nhàn rỗi" title={"Tiết kiệm\nvs [cổ tức]"} highlightTone="gain" titleSize={112} />
    <Beat from={0} durationInFrames={f(SCENES.s4 - SCENES.s3)} holdEnd>
      <VersusComparison
        leftAt={6}
        rightAt={f(2.6)}
        highlightAt={f(5.4)}
        left={{
          title: "Gửi tiết kiệm",
          verdict: "Lãi cố định",
          tone: "text",
          icon: PiggyBank,
          score: 0,
          bars: [0.42, 0.42, 0.42, 0.42, 0.42],
          notes: ["Không lo giá giảm"],
        }}
        right={{
          title: "Cổ phiếu cổ tức",
          verdict: "Tiền mặt mỗi năm",
          tone: "gain",
          icon: Landmark,
          score: 1,
          bars: [0.38, 0.48, 0.55, 0.66, 0.78],
          notes: ["Doanh nghiệp đầu ngành", "Ví dụ: Vinamilk, ngân hàng lớn"],
        }}
      />
      <RiskNote at={f(6.6)} />
    </Beat>
  </AbsoluteFill>
);

/** Video giáo dục: nhắc cổ tức không cố định, tên mã chỉ là ví dụ. */
const RiskNote: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [at, at + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ marginTop: 6, fontSize: 28, fontWeight: 500, color: COLORS.textMuted, opacity: o, textAlign: "center", lineHeight: 1.35 }}>
      Cổ tức không cố định, giá cổ phiếu có thể giảm.
      <br />
      Ví dụ minh họa, không phải khuyến nghị mua bán.
    </div>
  );
};

// ---------- Cảnh 4 (34s–hết): Cách trích 10% lương đầu tư ----------

const Scene4: React.FC<SceneProps & { sceneFrames: number }> = ({ f, sceneFrames }) => {
  // "Muốn tự do tài chính... thay mình." kết ở 33,1 giây, sau đó là lời mời Follow.
  const b2 = Math.min(f(3.2), sceneFrames);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.accent} />
      <TopHeader kicker="Tập sau" title={"Cách trích [10% lương]\nđầu tư"} titleSize={84} />
      <Beat from={0} durationInFrames={b2}>
        <AnimatedUICard icon={Briefcase} iconTone="accent" label="Muốn tự do tài chính" value="Bắt tiền làm việc thay mình" valueTone="accent" valueSize={70} />
      </Beat>
      <Beat from={b2} durationInFrames={Math.max(1, sceneFrames - b2)} holdEnd>
        <FollowButton label="Follow Kênh" />
        <FollowCaption />
      </Beat>
    </AbsoluteFill>
  );
};

const FollowCaption: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [12, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        marginTop: 40,
        padding: "26px 36px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `2px solid ${COLORS.cardBorder}`,
        boxShadow: CARD_SHADOW,
        fontSize: 40,
        fontWeight: 700,
        textAlign: "center",
        color: COLORS.text,
        opacity: o,
        transform: `translateY(${interpolate(o, [0, 1], [30, 0])}px)`,
      }}
    >
      Tập sau: trích <span style={{ color: COLORS.accent }}>10% lương</span>
      <br />
      mỗi tháng mua cổ phiếu
    </div>
  );
};
