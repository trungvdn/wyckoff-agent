import React from "react";
import { CircleCheckBig, LockKeyhole, Sunrise, Sunset, Zap } from "lucide-react";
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
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, VIDEO } from "../theme";

/**
 * Tập 5: Các loại lệnh. Giọng Gemini Zephyr ở public/tap5.mp3, thời gian từng từ ở public/tap5.json
 * (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap5.txt).
 */
export const TAP5_FALLBACK_SECONDS = 47;

/**
 * Mốc cảnh (giây thật của audio) theo public/tap5.json: cảnh 2 ở "Đầu tiên là lệnh LO", cảnh 3 ở
 * "Còn ATO và ATC", cảnh 4 ở "Với người mới". Tạo lại giọng đọc thì xem lại các mốc này và các at(...).
 */
const SCENES = { s2: 12.9, s3: 27.8, s4: 39.8 };

export type Tap5Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap5DefaultProps: Tap5Props = {
  audioFile: "tap5.mp3",
  captionsFile: "tap5.json",
  audioSrc: null,
  words: null,
};

export const calculateTap5Metadata: CalculateMetadataFunction<Tap5Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP5_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "LO, MP, ATO, ATC: bạn chỉ cần nắm vững bốn loại lệnh cốt lõi." },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Lệnh LO tự chốt giá, lệnh MP khớp ngay lập tức." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "ATO, ATC xác định giá mở cửa và đóng cửa, ưu tiên khớp trước LO." },
  { startSec: SCENES.s4, endSec: TAP5_FALLBACK_SECONDS, text: "Người mới hãy ưu tiên dùng lệnh LO nhé!" },
];

export const Tap5CacLoaiLenh: React.FC<Tap5Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4];
  const scenes = [Scene1, Scene2, Scene3, Scene4];
  const names = ["Cảnh 1: 4 ký hiệu lệnh", "Cảnh 2: LO vs MP", "Cảnh 3: ATO & ATC", "Cảnh 4: Ưu tiên LO"];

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

type OrderType = "LO" | "MP" | "ATO" | "ATC";
const ORDER_TYPES: OrderType[] = ["LO", "MP", "ATO", "ATC"];

// ---------- Màn hình đặt lệnh mô phỏng (dùng ở cảnh 1, 2) ----------

type PhoneProps = {
  /** Frame mỗi nút được gọi tên (nháy lên); không có thì nút đứng yên. */
  callAt?: Partial<Record<OrderType, number>>;
  /** Hiện dấu hỏi nhấp nháy trên các nút. */
  puzzled?: boolean;
  /** Frame cả 4 nút cùng sáng vàng, hết dấu hỏi. */
  allOnAt?: number;
  /** Nút đang chọn (tô vàng). */
  selected?: OrderType;
  children?: React.ReactNode;
};

/** Khung điện thoại đặt lệnh mua với hàng nút loại lệnh. */
const OrderPhone: React.FC<PhoneProps> = ({ callAt = {}, puzzled = false, allOnAt, selected, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12 } });
  const allOn = allOnAt === undefined ? 0 : interpolate(frame, [allOnAt, allOnAt + 12], [0, 1], clamp);

  return (
    <div
      style={{
        width: 640,
        boxSizing: "border-box",
        padding: "34px 30px 38px",
        borderRadius: 48,
        background: COLORS.card,
        border: `3px solid ${COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}, inset 0 0 0 10px #0F1017`,
        display: "flex",
        flexDirection: "column",
        gap: 24,
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [140, 0])}px)`,
      }}
    >
      <div style={{ alignSelf: "center", width: 120, height: 12, borderRadius: 6, background: "#0F1017" }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontSize: 40, fontWeight: 900, color: COLORS.text }}>Đặt lệnh mua</div>
        <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.textMuted }}>Cổ phiếu A</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        {ORDER_TYPES.map((type) => {
          const t = callAt[type];
          const call = t === undefined ? 0 : spring({ frame: frame - t, fps, config: { damping: 8, stiffness: 180 } });
          const isSel = selected === type || allOn > 0.5;
          const question = puzzled && !isSel && Math.floor((frame + ORDER_TYPES.indexOf(type) * 7) / 12) % 2 === 0;
          return (
            <div
              key={type}
              style={{
                position: "relative",
                height: 110,
                borderRadius: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 40,
                fontWeight: 900,
                background: isSel ? COLORS.accent : "#0F1017",
                color: isSel ? COLORS.background : COLORS.text,
                border: `3px solid ${isSel ? COLORS.accent : call > 0.1 ? COLORS.accent : COLORS.cardBorder}`,
                boxShadow: isSel ? `0 0 40px ${hexToRgba(COLORS.accent, 0.6)}` : "none",
                transform: `scale(${1 + 0.12 * call * (1 - Math.min(1, Math.max(0, (frame - (t ?? 0) - 14) / 10)))})`,
              }}
            >
              {type}
              {question ? (
                <div
                  style={{
                    position: "absolute",
                    top: -18,
                    right: -10,
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    background: COLORS.loss,
                    color: COLORS.text,
                    fontSize: 30,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  ?
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {children}
    </div>
  );
};

// ---------- Cảnh 1 (0–12,9s): Giải mã 4 ký hiệu lệnh ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Thao tác đặt lệnh" title={"Giải mã\n[4 ký hiệu]\nlệnh cơ bản"} titleSize={96} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Nút sáng đúng lúc đọc tên; "bốn loại lệnh cốt lõi" thì cả 4 cùng sáng */}
      <OrderPhone puzzled callAt={{ LO: at(3.4), MP: at(4.1), ATO: at(5.1), ATC: at(6.0) }} allOnAt={at(11.0)}>
        <Scene1Footer confusedAt={at(7.5)} fourAt={at(11.0)} />
      </OrderPhone>
    </Beat>
  </AbsoluteFill>
);

const Scene1Footer: React.FC<{ confusedAt: number; fourAt: number }> = ({ confusedAt, fourAt }) => {
  const frame = useCurrentFrame();
  const confused = interpolate(frame, [confusedAt, confusedAt + 8], [0, 1], clamp);
  const four = interpolate(frame, [fourAt, fourAt + 10], [0, 1], clamp);
  return (
    <div style={{ position: "relative", height: 70, fontSize: 36, fontWeight: 700, textAlign: "center" }}>
      <div style={{ position: "absolute", inset: 0, color: COLORS.loss, opacity: confused * (1 - four) }}>Người mới dễ lúng túng</div>
      <div style={{ position: "absolute", inset: 0, color: COLORS.accent, opacity: four }}>Chỉ cần nắm vững 4 lệnh cốt lõi</div>
    </div>
  );
};

// ---------- Cảnh 2 (12,9–27,8s): Lệnh LO vs lệnh MP ----------

const Scene2: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Hai lệnh phổ biến nhất" title={"Lệnh [LO VS MP]"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Cột LO ở "lệnh LO, tức lệnh giới hạn", cột MP ở "lệnh MP, tức lệnh thị trường" */}
      <VersusComparison
        leftAt={at(13.5)}
        rightAt={at(21.4)}
        highlightAt={at(25.5)}
        left={{
          title: "LO · Giới hạn",
          verdict: "Tự chốt giá mong muốn",
          tone: "gain",
          icon: LockKeyhole,
          score: 0,
          notes: ["Chạm đúng giá mới khớp", "Có thể không khớp"],
        }}
        right={{
          title: "MP · Thị trường",
          verdict: "Khớp ngay lập tức bằng mọi giá",
          tone: "accent",
          icon: Zap,
          score: 0,
          notes: ["Mua, bán ở giá đang có", "Có thể trượt giá"],
        }}
      />
    </Beat>
  </AbsoluteFill>
);

// ---------- Cảnh 3 (27,8–39,8s): Lệnh ưu tiên ATO & ATC ----------

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Phiên mở cửa & đóng cửa" title={"Lệnh ưu tiên\n[ATO & ATC]"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Đầu mút sáng ở "giá mở cửa", "giá đóng cửa"; nhãn ưu tiên ở "ưu tiên khớp trước lệnh LO" */}
      <AnimatedUICard delay={at(28.0)} label="Một phiên giao dịch">
        <SessionBar openAt={at(31.9)} closeAt={at(34.4)} priorityAt={at(37.4)} />
      </AnimatedUICard>
      <SessionNote at={at(38.6)} />
    </Beat>
  </AbsoluteFill>
);

type SessionEndProps = {
  at: number;
  icon: typeof Sunrise;
  time: string;
  name: string;
  sub: string;
  align: "flex-start" | "flex-end";
};

const SessionEnd: React.FC<SessionEndProps> = ({ at, icon: Icon, time, name, sub, align }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 160 } });
  const lit = Math.min(1, Math.max(0, pop));
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align, gap: 10, opacity: 0.3 + 0.7 * lit }}>
      <div
        style={{
          width: 110,
          height: 110,
          borderRadius: 55,
          background: hexToRgba(COLORS.accent, 0.15 * lit),
          border: `4px solid ${lit > 0.3 ? COLORS.accent : COLORS.cardBorder}`,
          boxShadow: `0 0 ${60 * lit}px ${hexToRgba(COLORS.accent, 0.7)}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${0.8 + 0.2 * lit})`,
        }}
      >
        <Icon size={62} color={lit > 0.3 ? COLORS.accent : COLORS.textMuted} strokeWidth={2.4} />
      </div>
      <div style={{ fontSize: 34, fontWeight: 900, color: COLORS.text, whiteSpace: "nowrap" }}>{time}</div>
      <div style={{ fontSize: 34, fontWeight: 900, color: COLORS.accent }}>{name}</div>
      <div style={{ fontSize: 28, fontWeight: 500, color: COLORS.textMuted }}>{sub}</div>
    </div>
  );
};

/** Thanh thời gian một phiên: hai đầu mút ATO 9:00–9:15 và ATC 14:30–14:45 phát sáng, giữa là khớp lệnh liên tục. */
const SessionBar: React.FC<{ openAt: number; closeAt: number; priorityAt: number }> = ({ openAt, closeAt, priorityAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const open = interpolate(frame, [openAt, openAt + 10], [0, 1], clamp);
  const close = interpolate(frame, [closeAt, closeAt + 10], [0, 1], clamp);
  const prio = spring({ frame: frame - priorityAt, fps, config: { damping: 9, stiffness: 160 } });
  const cap = (p: number): React.CSSProperties => ({
    width: "16%",
    height: "100%",
    background: COLORS.accent,
    opacity: 0.25 + 0.75 * p,
    boxShadow: `0 0 ${40 * p}px ${hexToRgba(COLORS.accent, 0.9)}`,
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 30, marginTop: 10 }}>
      <div style={{ display: "flex", height: 34, borderRadius: 17, overflow: "hidden", background: COLORS.cardBorder }}>
        <div style={cap(open)} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 700, color: COLORS.textMuted }}>
          Khớp lệnh liên tục (LO, MP)
        </div>
        <div style={cap(close)} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
        <SessionEnd at={openAt} icon={Sunrise} time="9:00 - 9:15" name="Lệnh ATO" sub="Mở cửa" align="flex-start" />
        <SessionEnd at={closeAt} icon={Sunset} time="14:30 - 14:45" name="Lệnh ATC" sub="Đóng cửa" align="flex-end" />
      </div>
      <div
        style={{
          alignSelf: "center",
          padding: "16px 36px",
          borderRadius: 999,
          background: COLORS.accent,
          color: COLORS.background,
          fontSize: 38,
          fontWeight: 900,
          opacity: Math.min(1, prio * 1.5),
          transform: `scale(${Math.max(0, prio)})`,
          boxShadow: `0 0 40px ${hexToRgba(COLORS.accent, 0.6)}`,
        }}
      >
        Ưu tiên khớp trước LO
      </div>
    </div>
  );
};

/** ATO chỉ có ở HOSE; ATC có ở HOSE và HNX. */
const SessionNote: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        marginTop: 20,
        fontSize: 28,
        fontWeight: 500,
        color: COLORS.textMuted,
        textAlign: "center",
        opacity: interpolate(frame, [at, at + 10], [0, 1], clamp),
      }}
    >
      ATO chỉ có trên HOSE · ATC có trên HOSE và HNX
    </div>
  );
};

// ---------- Cảnh 4 (39,8s–hết): Ưu tiên dùng lệnh LO ----------

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Gợi ý cho người mới" title={"Ưu tiên dùng\n[lệnh LO]"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Thẻ hiện ở "người mới và dân văn phòng", tích xanh nảy ở "ưu tiên dùng lệnh LO" */}
      <AnimatedUICard delay={at(40.2)} glowTone="gain">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
          <CheckBadge popAt={at(42.7)} />
          <div style={{ fontSize: 110, fontWeight: 900, color: COLORS.accent, lineHeight: 1 }}>Lệnh LO</div>
          <div style={{ fontSize: 42, fontWeight: 700, color: COLORS.text, textAlign: "center", lineHeight: 1.3, whiteSpace: "pre-line" }}>
            {"Chủ động giá mua —\nKhông lo trượt giá ✅"}
          </div>
        </div>
      </AnimatedUICard>
    </Beat>
  </AbsoluteFill>
);

const CheckBadge: React.FC<{ popAt: number }> = ({ popAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - popAt, fps, config: { damping: 8, stiffness: 180 } });
  return (
    <div
      style={{
        width: 150,
        height: 150,
        borderRadius: 75,
        background: hexToRgba(COLORS.gain, 0.15),
        border: `4px solid ${COLORS.gain}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: `0 0 50px ${hexToRgba(COLORS.gain, 0.5)}`,
        transform: `scale(${Math.max(0.4, pop)})`,
      }}
    >
      <CircleCheckBig size={92} color={COLORS.gain} strokeWidth={2.6} />
    </div>
  );
};
