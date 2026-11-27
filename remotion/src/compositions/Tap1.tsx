import React from "react";
import {
  Banknote,
  BadgeCheck,
  Building,
  ChartPie,
  Landmark,
  MessageCircle,
  Send,
  Ticket,
  TrendingUp,
  User,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO } from "../theme";

/**
 * Tập 1: Cổ phiếu là gì. Giọng Gemini Zephyr ở public/tap1.mp3, thời gian từng từ ở public/tap1.json
 * (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap1.txt).
 */
export const TAP1_FALLBACK_SECONDS = 40;

/**
 * Mốc cảnh (giây thật của audio) theo public/tap1.json: cảnh 2 ở "giá trị của mình thành hàng triệu
 * phần", cảnh 3 ở "Khi mua cổ phiếu", cảnh 4 ở "Bạn đang quan tâm". Tạo lại giọng đọc thì xem lại
 * các mốc này và mốc nhịp trong từng cảnh.
 */
const SCENES = { s2: 9.2, s3: 17.4, s4: 35.0 };

export type Tap1Props = {
  audioFile: string;
  captionsFile: string;
  /** Do calculateMetadata điền, không sửa tay. */
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap1DefaultProps: Tap1Props = {
  audioFile: "tap1.mp3",
  captionsFile: "tap1.json",
  audioSrc: null,
  words: null,
};

export const calculateTap1Metadata: CalculateMetadataFunction<Tap1Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP1_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Công ty cần vốn lớn: vay ngân hàng hay chia nhỏ cổ phần?" },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Giá trị công ty chia thành cổ phần, giấy chứng nhận là cổ phiếu." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "Mua cổ phiếu, bạn thành cổ đông, đồng sở hữu doanh nghiệp." },
  { startSec: SCENES.s4, endSec: TAP1_FALLBACK_SECONDS, text: "Bình luận mã cổ phiếu bên dưới nhé!" },
];

export const Tap1CoPhieuLaGi: React.FC<Tap1Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4];
  const scenes = [Scene1, Scene2, Scene3, Scene4];
  const names = ["Cảnh 1: Huy động vốn", "Cảnh 2: Cổ phần và cổ phiếu", "Cảnh 3: Đồng sở hữu", "Cảnh 4: Bình luận"];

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

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// ---------- Cảnh 1 (0–9,2s): Doanh nghiệp huy động vốn ra sao? ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Bài toán mở rộng quy mô" title={"Doanh nghiệp\n[huy động vốn]\nra sao?"} titleSize={84} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Nhánh vay ở "Thay vì đi vay ngân hàng", nhánh cổ phần sáng ở "công ty có thể chia nhỏ" */}
      <FundingChoice branchesAt={at(5.4)} highlightAt={at(7.9)} />
    </Beat>
  </AbsoluteFill>
);

/** Tòa nhà đang mở rộng, tách 2 nhánh: vay ngân hàng (xám) và chia nhỏ cổ phần (viền vàng). */
const FundingChoice: React.FC<{ branchesAt: number; highlightAt: number }> = ({ branchesAt, highlightAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12 } });
  const grow = interpolate(frame, [8, 60], [0, 1], clamp);
  const lines = interpolate(frame, [branchesAt, branchesAt + 14], [0, 1], clamp);
  const hi = spring({ frame: frame - highlightAt, fps, config: { damping: 12 } });

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "34px 36px",
          borderRadius: RADIUS,
          background: COLORS.card,
          border: `2px solid ${COLORS.cardBorder}`,
          boxShadow: CARD_SHADOW,
          display: "flex",
          alignItems: "center",
          gap: 30,
          opacity: enter,
          transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px)`,
        }}
      >
        <GrowingBuilding grow={grow} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: COLORS.textMuted }}>Mở rộng, xây nhà máy mới</div>
          <div style={{ fontSize: 66, fontWeight: 900, color: COLORS.accent }}>Cần vốn lớn</div>
        </div>
      </div>

      <svg width={760} height={110} style={{ opacity: lines }}>
        <path d="M 380 0 L 380 40 L 190 40 L 190 110" fill="none" stroke={COLORS.cardBorder} strokeWidth={6} strokeDasharray="600" strokeDashoffset={600 * (1 - lines)} />
        <path
          d="M 380 0 L 380 40 L 570 40 L 570 110"
          fill="none"
          stroke={interpolateHex(hi, COLORS.cardBorder, COLORS.accent)}
          strokeWidth={6}
          strokeDasharray="600"
          strokeDashoffset={600 * (1 - lines)}
        />
      </svg>

      <div style={{ display: "flex", gap: 24, width: "100%" }}>
        <OptionCard appearAt={branchesAt} icon={Landmark} title="Vay ngân hàng" note="Chịu lãi vay" tone="muted" dim={interpolate(hi, [0, 1], [1, 0.5])} />
        <OptionCard appearAt={branchesAt + 6} icon={ChartPie} title="Chia nhỏ cổ phần" note="Bán cho nhà đầu tư" tone="accent" glow={hi} />
      </div>
    </div>
  );
};

/** Tòa nhà mọc thêm tầng theo `grow` (0..1). */
const GrowingBuilding: React.FC<{ grow: number }> = ({ grow }) => {
  const floors = 3 + Math.floor(grow * 3);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 170, flexShrink: 0 }}>
      <div
        style={{
          width: 96,
          height: 170,
          borderRadius: 14,
          background: hexToRgba(COLORS.accent, 0.12),
          border: `2px solid ${hexToRgba(COLORS.accent, 0.4)}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Building size={62} color={COLORS.accent} strokeWidth={2.2} />
      </div>
      <div style={{ display: "flex", flexDirection: "column-reverse", gap: 5 }}>
        {Array.from({ length: floors }, (_, i) => (
          <div
            key={i}
            style={{
              width: 54,
              height: 22,
              borderRadius: 5,
              background: i >= 3 ? COLORS.accent : hexToRgba(COLORS.accent, 0.35),
              boxShadow: i >= 3 ? `0 0 14px ${hexToRgba(COLORS.accent, 0.6)}` : "none",
            }}
          />
        ))}
      </div>
    </div>
  );
};

const OptionCard: React.FC<{
  appearAt: number;
  icon: LucideIcon;
  title: string;
  note: string;
  tone: "muted" | "accent";
  dim?: number;
  glow?: number;
}> = ({ appearAt, icon: Icon, title, note, tone, dim = 1, glow = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - appearAt, fps, config: { damping: 11, stiffness: 140 } });
  const color = tone === "accent" ? COLORS.accent : COLORS.textMuted;
  return (
    <div
      style={{
        flex: 1,
        boxSizing: "border-box",
        padding: "30px 22px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `3px solid ${tone === "accent" ? interpolateHex(glow, COLORS.cardBorder, COLORS.accent) : COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}, 0 0 ${60 * glow}px ${hexToRgba(COLORS.accent, 0.45 * glow)}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14,
        textAlign: "center",
        opacity: interpolate(s, [0, 0.3], [0, 1], clamp) * dim,
        transform: `translateY(${interpolate(s, [0, 1], [80, 0])}px) scale(${1 + 0.05 * glow})`,
      }}
    >
      <Icon size={72} color={color} strokeWidth={2.2} />
      <div style={{ fontSize: 44, fontWeight: 900, color: tone === "accent" ? COLORS.text : COLORS.textMuted, lineHeight: 1.15 }}>{title}</div>
      <div style={{ fontSize: 32, fontWeight: 500, color: COLORS.textMuted }}>{note}</div>
    </div>
  );
};

// ---------- Cảnh 2 (9,2–17,4s): Cổ phần & cổ phiếu là gì? ----------

const Scene2: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Định nghĩa cốt lõi" title={"Cổ phần &\n[cổ phiếu] là gì?"} titleSize={104} />
    {/* "giá trị của mình thành hàng triệu phần bằng nhau, gọi là cổ phần." */}
    <Beat from={0} durationInFrames={at(13.0)}>
      <ValueSplit splitAt={at(10.0)} shareAt={at(12.0)} />
    </Beat>
    {/* "Giấy chứng nhận điện tử ... chính là cổ phiếu." */}
    <Beat from={at(13.0)} durationInFrames={end - at(13.0)} holdEnd>
      <Certificate stampAt={at(16.4) - at(13.0)} />
    </Beat>
  </AbsoluteFill>
);

const SPLIT = 10;

/** Khối tròn "100% giá trị công ty" tách thành lưới ô vuông, một ô nảy ra làm "1 Cổ phần". */
const ValueSplit: React.FC<{ splitAt: number; shareAt: number }> = ({ splitAt, shareAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12 } });
  const split = interpolate(frame, [splitAt, splitAt + 30], [0, 1], clamp);
  const share = spring({ frame: frame - shareAt, fps, config: { damping: 9, stiffness: 150 } });
  const size = 470;
  const mine = SPLIT * 4 + 6;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
      <div
        style={{
          position: "relative",
          width: size,
          height: size,
          borderRadius: "50%",
          overflow: "hidden",
          background: hexToRgba(COLORS.accent, interpolate(split, [0, 1], [0.9, 0])),
          boxShadow: `0 0 70px ${hexToRgba(COLORS.accent, 0.4)}`,
          transform: `scale(${interpolate(enter, [0, 1], [0.6, 1])})`,
          opacity: enter,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: `repeat(${SPLIT}, 1fr)`,
            gap: 6 * split,
            padding: 4 * split,
          }}
        >
          {Array.from({ length: SPLIT * SPLIT }, (_, i) => {
            const isMine = i === mine;
            return (
              <div
                key={i}
                style={{
                  borderRadius: 4 * split,
                  background: COLORS.accent,
                  opacity: split === 0 ? 0 : isMine ? 1 : interpolate(share, [0, 1], [0.95, 0.35]),
                  boxShadow: `0 0 ${10 * split}px ${hexToRgba(COLORS.accent, 0.6)}`,
                  outline: isMine && share > 0.1 ? `3px solid ${COLORS.text}` : "none",
                  transform: isMine ? `scale(${1 + share * 0.6})` : undefined,
                }}
              />
            );
          })}
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: COLORS.background,
            fontWeight: 900,
            opacity: 1 - split,
          }}
        >
          <div style={{ fontSize: 120, lineHeight: 1 }}>100%</div>
          <div style={{ fontSize: 40 }}>Giá trị công ty</div>
        </div>
      </div>
      <div
        style={{
          padding: "16px 44px",
          borderRadius: 999,
          background: COLORS.accent,
          color: COLORS.background,
          fontSize: 54,
          fontWeight: 900,
          transform: `scale(${share})`,
          boxShadow: `0 0 40px ${hexToRgba(COLORS.accent, 0.5)}`,
        }}
      >
        1 ô = 1 Cổ phần
      </div>
    </div>
  );
};

/** Thẻ chứng nhận điện tử: số cổ phần bạn nắm giữ, đóng dấu "1 Cổ phiếu = Quyền sở hữu". */
const Certificate: React.FC<{ stampAt: number }> = ({ stampAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stamp = spring({ frame: frame - stampAt, fps, config: { damping: 8, stiffness: 180 } });
  const row = (label: string, value: string, delay: number) => (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 36,
        padding: "14px 0",
        borderBottom: `1px dashed ${COLORS.cardBorder}`,
        opacity: interpolate(frame, [delay, delay + 8], [0, 1], clamp),
      }}
    >
      <span style={{ color: COLORS.textMuted, fontWeight: 500 }}>{label}</span>
      <span style={{ color: COLORS.text, fontWeight: 900 }}>{value}</span>
    </div>
  );

  return (
    <AnimatedUICard glowTone="accent" style={{ alignItems: "stretch", textAlign: "left", padding: "40px 44px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <BadgeCheck size={60} color={COLORS.accent} strokeWidth={2.4} />
        <div>
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: 4, color: COLORS.textMuted }}>CHỨNG NHẬN ĐIỆN TỬ</div>
          <div style={{ fontSize: 44, fontWeight: 900 }}>Sở hữu cổ phần</div>
        </div>
      </div>
      <div>
        {row("Người nắm giữ", "Bạn", 14)}
        {row("Số cổ phần", "100", 22)}
        {row("Doanh nghiệp", "Công ty A", 30)}
      </div>
      <div
        style={{
          alignSelf: "center",
          marginTop: 8,
          padding: "16px 34px",
          borderRadius: 16,
          border: `4px solid ${COLORS.gain}`,
          color: COLORS.gain,
          fontSize: 50,
          fontWeight: 900,
          transform: `rotate(-4deg) scale(${interpolate(stamp, [0, 1], [2.2, 1])})`,
          opacity: interpolate(stamp, [0, 0.2], [0, 1], { extrapolateRight: "clamp" }),
        }}
      >
        1 Cổ phiếu = Quyền sở hữu
      </div>
    </AnimatedUICard>
  );
};

// ---------- Cảnh 3 (17,4–35s): Đồng sở hữu doanh nghiệp ----------

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Quyền lợi của cổ đông" title={"[Đồng sở hữu]\ndoanh nghiệp"} titleSize={104} />
    {/* "Khi mua cổ phiếu ... bạn trở thành cổ đông, tức là người đồng sở hữu" */}
    <Beat from={0} durationInFrames={at(24.1)}>
      <AnimatedUICard
        icon={User}
        label="Mua cổ phiếu trên sàn"
        value="Bạn = CỔ ĐÔNG"
        valueTone="accent"
        valueSize={96}
        caption="Đồng sở hữu một phần công ty"
      />
    </Beat>
    {/* "Nếu doanh nghiệp phát triển tốt, giá trị cổ phiếu tăng lên hoặc được chia lợi nhuận hàng năm." */}
    <Beat from={at(24.1)} durationInFrames={at(29.7) - at(24.1)}>
      <BenefitCard delay={at(25.7) - at(24.1)} icon={TrendingUp} title="Giá cổ phiếu tăng" chart />
      <BenefitCard delay={at(27.4) - at(24.1)} icon={Banknote} title="Chia lợi nhuận hàng năm" />
      <div style={{ fontSize: 28, fontWeight: 500, color: COLORS.textMuted, textAlign: "center" }}>
        Khi doanh nghiệp phát triển tốt · giá cũng có thể giảm
      </div>
    </Beat>
    {/* "Hiểu đơn giản, cổ phiếu là tấm vé ... cùng các tập đoàn lớn." */}
    <Beat from={at(29.7)} durationInFrames={end - at(29.7)} holdEnd>
      <AnimatedUICard
        icon={Ticket}
        label="Hiểu đơn giản"
        value="Cổ phiếu = tấm vé"
        valueTone="accent"
        valueSize={78}
        caption="Đồng hành và hưởng thành quả cùng doanh nghiệp"
        glowTone="accent"
      />
    </Beat>
  </AbsoluteFill>
);

/** Thẻ lợi ích xanh ngọc; `chart` vẽ thêm mũi tên đi lên. */
const BenefitCard: React.FC<{ delay: number; icon: LucideIcon; title: string; chart?: boolean }> = ({ delay, icon, title, chart = false }) => {
  const frame = useCurrentFrame() - delay;
  const draw = interpolate(frame, [6, 26], [0, 1], clamp);
  return (
    <AnimatedUICard delay={delay} row icon={icon} iconTone="gain" label={title} glowTone="gain">
      {chart ? (
        <svg width={200} height={110} viewBox="0 0 200 110">
          <polyline
            points="10,95 60,70 95,80 140,40 185,15"
            fill="none"
            stroke={COLORS.gain}
            strokeWidth={8}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="260"
            strokeDashoffset={260 * (1 - draw)}
          />
          <polygon points="185,15 160,18 178,38" fill={COLORS.gain} opacity={draw} />
        </svg>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 54,
                height: 34,
                borderRadius: 6,
                background: COLORS.gain,
                opacity: interpolate(frame, [8 + i * 6, 14 + i * 6], [0, 1], clamp),
                transform: `translateY(${interpolate(frame, [8 + i * 6, 14 + i * 6], [-30, 0], clamp)}px)`,
              }}
            />
          ))}
        </div>
      )}
    </AnimatedUICard>
  );
};

// ---------- Cảnh 4 (35s–hết): Bạn quan tâm doanh nghiệp nào? ----------

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Thảo luận cùng nhau" title={"Bạn quan tâm\n[doanh nghiệp nào?]"} titleSize={80} />
    <Beat from={0} durationInFrames={end} holdEnd>
      <CommentBox typeAt={at(37.6)} />
    </Beat>
  </AbsoluteFill>
);

/** Ô bình luận mô phỏng: con trỏ nhấp nháy, chữ gõ dần, nút gửi sáng lên. */
const CommentBox: React.FC<{ typeAt: number }> = ({ typeAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12 } });
  const text = "Mã mình đang theo dõi là...";
  const typed = Math.floor(interpolate(frame, [typeAt, typeAt + 40], [0, text.length], clamp));
  const cursor = Math.floor(frame / 15) % 2 === 0;
  const send = interpolate(frame, [typeAt + 40, typeAt + 48], [0, 1], clamp);
  const bounce = Math.abs(Math.sin(frame / 6)) * 14;

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
      <div
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "32px 34px",
          borderRadius: RADIUS,
          background: COLORS.card,
          border: `2px solid ${COLORS.accent}`,
          boxShadow: `${CARD_SHADOW}, 0 0 50px ${hexToRgba(COLORS.accent, 0.3)}`,
          opacity: enter,
          transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px)`,
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 32, fontWeight: 700, color: COLORS.textMuted }}>
          <MessageCircle size={40} color={COLORS.accent} strokeWidth={2.4} />
          Bình luận
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              flexShrink: 0,
              background: hexToRgba(COLORS.accent, 0.15),
              border: `2px solid ${hexToRgba(COLORS.accent, 0.5)}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <User size={40} color={COLORS.accent} />
          </div>
          <div
            style={{
              flex: 1,
              padding: "20px 24px",
              borderRadius: 999,
              background: "#0F1017",
              border: `2px solid ${COLORS.cardBorder}`,
              fontSize: 36,
              fontWeight: 500,
              color: typed > 0 ? COLORS.text : COLORS.textMuted,
              whiteSpace: "nowrap",
              overflow: "hidden",
            }}
          >
            {typed > 0 ? text.slice(0, typed) : "Viết bình luận"}
            <span style={{ opacity: cursor ? 1 : 0, color: COLORS.accent }}>|</span>
          </div>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              flexShrink: 0,
              background: interpolateHex(send, COLORS.cardBorder, COLORS.accent),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Send size={38} color={send > 0.5 ? COLORS.background : COLORS.textMuted} />
          </div>
        </div>
      </div>
      <div style={{ fontSize: 52, fontWeight: 900, color: COLORS.text, textAlign: "center", lineHeight: 1.25, opacity: interpolate(frame, [10, 20], [0, 1], clamp) }}>
        Comment <span style={{ color: COLORS.accent }}>mã cổ phiếu</span>
        <br />
        bạn đang theo dõi
      </div>
      <div style={{ fontSize: 90, transform: `translateY(${bounce}px)` }}>👇</div>
    </div>
  );
};

const interpolateHex = (t: number, from: string, to: string): string => {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = parse(from);
  const b = parse(to);
  const k = Math.min(1, Math.max(0, t));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(", ")})`;
};
