import React from "react";
import { ArrowRight, CalendarCheck, CircleCheckBig, CircleHelp, Landmark, Search, Sprout, TrendingDown, TriangleAlert, Wallet } from "lucide-react";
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
 * Tập 9: Lãi kép và đầu tư định kỳ. Giọng Gemini Vindemiatrix (tạo theo từng cảnh) ở public/tap9.mp3, thời gian từng từ ở public/tap9.json
 * (scripts/tts_gemini.py rồi scripts/align_captions.py, kịch bản scripts/tap9.txt).
 *
 * Số liệu: góp 2 triệu cuối mỗi tháng, lợi nhuận giả định 10%/năm chia đều 12 tháng, tới 60 tuổi.
 * Bắt đầu 20 tuổi: vốn 960 triệu, tài sản ≈ 12,65 tỷ; bắt đầu 30 tuổi: vốn 720 triệu, ≈ 4,52 tỷ.
 * Số danh nghĩa, chưa trừ lạm phát và phí (video có chú thích).
 */
export const TAP9_FALLBACK_SECONDS = 150;

/**
 * Mốc cảnh (giây thật của audio) theo public/tap9.json: cảnh 2 ở "Giả sử", cảnh 3 ở "Còn nếu chờ",
 * cảnh 4 (bước 1) ở "Với dân văn phòng",
 * cảnh 5 ở "Bước hai", cảnh 6 ở "Bước ba", cảnh 7 ở "Nhiều người hỏi", cảnh 8 ở "Cổ phiếu riêng lẻ",
 * cảnh 9 ở "Nhưng khi cả thị trường", cảnh 10 ở "Để đi qua giai đoạn giảm sâu". Tạo lại giọng đọc thì xem lại các mốc này và các at(...).
 */
const SCENES = { s2: 9.89, s3: 38.95, s4: 46.64, s5: 57.47, s6: 70.15, s7: 85.62, s8: 90.59, s9: 102.4, s10: 127.92 };

const MONTHLY = 2_000_000;
const RATE = 0.1 / 12;
const END_AGE = 60;

/** Tài sản tại tuổi `age` khi bắt đầu góp từ `start` (góp cuối tháng, lãi gộp hằng tháng). */
const wealthAt = (start: number, age: number) => {
  const n = Math.max(0, (age - start) * 12);
  return (MONTHLY * ((1 + RATE) ** n - 1)) / RATE;
};
const contributedAt = (start: number, age: number) => Math.max(0, (age - start) * 12) * MONTHLY;

const START_AGE = 20;
const LATE_AGE = 30;
const MAX_WEALTH = wealthAt(START_AGE, END_AGE);

/** Triệu đồng: 960e6 -> "960 triệu". */
const trieu = (v: number) => `${formatNumber(Math.round(v / 1e6))} triệu`;

/** Tỷ đồng kiểu Việt Nam, một chữ số thập phân: 12.65e9 -> "12,6". */
const ty = (v: number) => (v / 1e9).toFixed(1).replace(".", ",");

export type Tap9Props = {
  audioFile: string;
  captionsFile: string;
  audioSrc: string | null;
  words: WordTiming[] | null;
};

export const tap9DefaultProps: Tap9Props = {
  audioFile: "tap9.mp3",
  captionsFile: "tap9.json",
  audioSrc: null,
  words: null,
};

export const calculateTap9Metadata: CalculateMetadataFunction<Tap9Props> = async ({ props }) => {
  const info = await loadAudioInfo(props.audioFile, props.captionsFile, TAP9_FALLBACK_SECONDS);
  return {
    durationInFrames: Math.max(1, Math.ceil(info.durationInSeconds * VIDEO.fps)),
    props: { ...props, audioSrc: info.audioSrc, words: info.words },
  };
};

const FALLBACK_TEXT = [
  { startSec: 0, endSec: SCENES.s2, text: "Mỗi tháng hai triệu có thể thành mười tỷ nhờ lãi kép." },
  { startSec: SCENES.s2, endSec: SCENES.s3, text: "Bắt đầu từ hai mươi tuổi: sau hai mươi năm hơn một tỷ rưỡi, đến sáu mươi tuổi vượt mười hai tỷ." },
  { startSec: SCENES.s3, endSec: SCENES.s4, text: "Bắt đầu từ ba mươi tuổi chỉ còn khoảng bốn phẩy năm tỷ." },
  { startSec: SCENES.s4, endSec: SCENES.s5, text: "Bước một: ngày nhận lương, trích trước hai triệu." },
  { startSec: SCENES.s5, endSec: SCENES.s6, text: "Bước hai: mua chứng chỉ quỹ mở hoặc ETF." },
  { startSec: SCENES.s6, endSec: SCENES.s7, text: "Bước ba: mua đều mỗi tháng, giá giảm thì mua được nhiều hơn." },
  { startSec: SCENES.s7, endSec: SCENES.s9, text: "Một mã giảm tám mươi phần trăm, quỹ hai mươi mã chỉ giảm bốn phần trăm." },
  { startSec: SCENES.s9, endSec: SCENES.s10, text: "Thị trường giảm sâu, mua đều kéo giá vốn bình quân xuống." },
  { startSec: SCENES.s10, endSec: TAP9_FALLBACK_SECONDS, text: "Tiền nhàn rỗi, không vay, không bán tháo. Bắt đầu sớm và kiên trì." },
];

export const Tap9LaiKep: React.FC<Tap9Props> = ({ audioSrc, words }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const timings = words ?? estimateTimings(FALLBACK_TEXT);
  const bounds = [0, SCENES.s2, SCENES.s3, SCENES.s4, SCENES.s5, SCENES.s6, SCENES.s7, SCENES.s8, SCENES.s9, SCENES.s10];
  const scenes = [Scene1, Scene2, Scene3, Scene4, Scene5, Scene6, Scene7, Scene8, Scene9, Scene10];
  const names = ["Cảnh 1: Quả cầu tuyết", "Cảnh 2: Từ 20 tuổi", "Cảnh 3: 20 vs 30 tuổi", "Cảnh 4: Bước 1", "Cảnh 5: Bước 2", "Cảnh 6: Bước 3", "Cảnh 7: Câu hỏi", "Cảnh 8: 1 mã vs cả rổ", "Cảnh 9: Giảm sâu", "Cảnh 10: 3 điều"];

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

// ---------- Cảnh 1 (0–9,5s): 2 triệu mỗi tháng thành 10 tỷ? ----------

const Scene1: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Sức mạnh thời gian" title={"2 triệu/tháng\nthành [10 tỷ]?"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Cầu tuyết lăn từ "Bí mật nằm ở lãi kép", nhãn "lãi của lãi" ở "tiếp tục sinh lãi", lớn hẳn ở "càng lăn càng lớn" */}
      <AnimatedUICard delay={at(0.4)}>
        <Snowball rollFrom={at(3.1)} rollTo={at(9.5)} vonAt={at(3.1)} laiAt={at(4.0)} laiLaiAt={at(6.2)} />
      </AnimatedUICard>
    </Beat>
  </AbsoluteFill>
);

type SnowballProps = { rollFrom: number; rollTo: number; vonAt: number; laiAt: number; laiLaiAt: number };

/** Quả cầu tuyết lăn sang phải trên trục năm, bán kính tăng theo hàm mũ; ba nhãn vốn, lãi, lãi của lãi. */
const Snowball: React.FC<SnowballProps> = ({ rollFrom, rollTo, vonAt, laiAt, laiLaiAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [rollFrom, rollTo], [0, 1], clamp);
  const eased = p * p;
  const W = 820;
  const H = 420;
  const ground = H - 60;
  const r = 30 + 120 * eased;
  const x = 60 + r + (W - 2 * r - 120) * p;
  const angle = p * 900;
  const ticks = ["Năm 1", "Năm 10", "Năm 20", "Năm 40"];

  const chip = (t: number, text: string, color: string) => {
    const s = spring({ frame: frame - t, fps, config: { damping: 9, stiffness: 160 } });
    return (
      <div
        style={{
          padding: "10px 24px",
          borderRadius: 999,
          border: `3px solid ${color}`,
          background: hexToRgba(color, 0.15),
          color,
          fontSize: 32,
          fontWeight: 900,
          opacity: Math.min(1, s * 1.5),
          transform: `scale(${Math.max(0, s)})`,
          whiteSpace: "nowrap",
        }}
      >
        {text}
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {/* Vệt tuyết phía sau quả cầu */}
        <rect x={60} y={ground} width={Math.max(0, x - 60)} height={8} rx={4} fill={hexToRgba(COLORS.accent, 0.35)} />
        <line x1={40} y1={ground + 8} x2={W - 40} y2={ground + 8} stroke={COLORS.cardBorder} strokeWidth={4} />
        {ticks.map((t, i) => {
          const tx = 60 + ((W - 120) * i) / (ticks.length - 1);
          return (
            <g key={t}>
              <line x1={tx} y1={ground + 8} x2={tx} y2={ground + 24} stroke={COLORS.cardBorder} strokeWidth={4} />
              <text x={tx} y={ground + 54} fill={COLORS.textMuted} fontSize={26} fontWeight={700} textAnchor="middle" fontFamily={FONT_FAMILY}>
                {t}
              </text>
            </g>
          );
        })}
        <g transform={`translate(${x} ${ground - r}) rotate(${angle})`}>
          <circle r={r} fill="#EDEFF7" stroke={COLORS.accent} strokeWidth={6} />
          <circle r={r * 0.62} fill="none" stroke={hexToRgba(COLORS.accent, 0.55)} strokeWidth={4} strokeDasharray="10 12" />
          <circle r={r * 0.3} fill="none" stroke={hexToRgba(COLORS.accent, 0.8)} strokeWidth={4} />
          <line x1={-r} y1={0} x2={r} y2={0} stroke={hexToRgba("#0B0C10", 0.25)} strokeWidth={4} />
        </g>
      </svg>
      <div style={{ display: "flex", gap: 18 }}>
        {chip(vonAt, "Vốn", COLORS.textMuted)}
        {chip(laiAt, "+ Lãi", COLORS.gain)}
        {chip(laiLaiAt, "+ Lãi của lãi", COLORS.accent)}
      </div>
    </div>
  );
};

// ---------- Cảnh 2: Bắt đầu từ 20 tuổi ----------

/** Giây audio của các mốc trong cảnh 2 (theo public/tap9.json). */
const S2 = {
  card: 10.0, // "Giả sử"
  monthly: 13.2, // "hai triệu mỗi tháng"
  rate: 15.5, // "mười phần trăm"
  rows: [17.3, 22.1, 26.4, 29.2], // "Sau năm năm", "Sau mười năm", "Sau mười lăm năm", "Sau hai mươi năm"
  times: 31.4, // "gấp ba lần vốn góp"
  chart: 33.1, // "Đến sáu mươi tuổi"
  von: 34.4, // "tổng vốn bỏ ra"
  wealth: 37.9, // "vượt mười hai tỷ"
};

const MILESTONE_YEARS = [5, 10, 15, 20];

const Scene2: React.FC<SceneProps> = ({ at, end }) => {
  const chartFrom = at(S2.chart);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Giả định 10%/năm" title={"Bắt đầu từ\n[20 tuổi]"} titleSize={100} />
      {/* Bảng mốc 5, 10, 15, 20 năm: từng dòng hiện ở "Sau ... năm", cột "Gấp" sáng ở "gấp ba lần" */}
      <Beat from={0} durationInFrames={chartFrom}>
        <AnimatedUICard delay={at(S2.card)}>
          <MilestoneTable monthlyAt={at(S2.monthly)} rateAt={at(S2.rate)} rowsAt={S2.rows.map(at)} timesAt={at(S2.times)} />
        </AnimatedUICard>
      </Beat>
      {/* Cột mọc ở "Đến sáu mươi tuổi"; vốn ở "tổng vốn bỏ ra", tài sản ở "vượt mười hai tỷ" */}
      <Beat from={chartFrom} durationInFrames={Math.max(1, end - chartFrom)} holdEnd>
        <AnimatedUICard delay={0}>
          <GrowthChart growFrom={0} growTo={at(S2.von) - chartFrom} vonAt={at(S2.von) - chartFrom} wealthAt_={at(S2.wealth) - chartFrom} />
        </AnimatedUICard>
        <FadeLine at={at(S2.wealth) - chartFrom} text={`Số danh nghĩa sau ${END_AGE - START_AGE} năm, chưa trừ lạm phát và phí`} color={COLORS.textMuted} size={28} />
      </Beat>
    </AbsoluteFill>
  );
};

type MilestoneTableProps = { monthlyAt: number; rateAt: number; rowsAt: number[]; timesAt: number };

/** Bảng Năm · Vốn góp · Tài sản · Gấp sau 5, 10, 15, 20 năm; số tính từ wealthAt, contributedAt. */
const MilestoneTable: React.FC<MilestoneTableProps> = ({ monthlyAt, rateAt, rowsAt, timesAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = (t: number) => spring({ frame: frame - t, fps, config: { damping: 11, stiffness: 150 } });
  const glow = interpolate(frame, [timesAt, timesAt + 10], [0, 1], clamp);
  const chip = (t: number, text: string, color: string) => {
    const s = pop(t);
    return (
      <div
        style={{
          padding: "10px 26px",
          borderRadius: 999,
          border: `3px solid ${color}`,
          background: hexToRgba(color, 0.15),
          color,
          fontSize: 34,
          fontWeight: 900,
          opacity: Math.min(1, s * 1.5),
          transform: `scale(${Math.max(0, s)})`,
        }}
      >
        {text}
      </div>
    );
  };
  const cols = "170px 1fr 1fr 140px";
  return (
    <div style={{ width: 860, display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 18, marginBottom: 8 }}>
        {chip(monthlyAt, `${formatNumber(MONTHLY / 1e6)} triệu/tháng`, COLORS.text)}
        {chip(rateAt, "10%/năm", COLORS.gain)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: cols, fontSize: 28, fontWeight: 700, color: COLORS.textMuted, padding: "0 20px" }}>
        <span>Sau</span>
        <span style={{ textAlign: "right" }}>Vốn góp</span>
        <span style={{ textAlign: "right" }}>Tài sản</span>
        <span style={{ textAlign: "right" }}>Gấp</span>
      </div>
      {MILESTONE_YEARS.map((years, i) => {
        const s = pop(rowsAt[i]);
        const age = START_AGE + years;
        const w = wealthAt(START_AGE, age);
        const c = contributedAt(START_AGE, age);
        const last = i === MILESTONE_YEARS.length - 1;
        const times = (w / c).toFixed(2).replace(".", ",");
        return (
          <div
            key={years}
            style={{
              display: "grid",
              gridTemplateColumns: cols,
              alignItems: "center",
              padding: "18px 20px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `2px solid ${last ? hexToRgba(COLORS.gain, 0.3 + 0.7 * glow) : COLORS.cardBorder}`,
              boxShadow: last ? `0 0 ${36 * glow}px ${hexToRgba(COLORS.gain, 0.5)}` : "none",
              opacity: Math.min(1, s * 1.5),
              transform: `translateY(${interpolate(s, [0, 1], [30, 0])}px)`,
              fontSize: 40,
              fontWeight: 900,
            }}
          >
            <span style={{ color: COLORS.text, whiteSpace: "nowrap" }}>{years} năm</span>
            <span style={{ textAlign: "right", color: COLORS.textMuted }}>{trieu(c)}</span>
            <span style={{ textAlign: "right", color: COLORS.gain }}>{trieu(w)}</span>
            <span style={{ textAlign: "right", color: last ? COLORS.accent : COLORS.text }}>×{times}</span>
          </div>
        );
      })}
    </div>
  );
};

const AGES = Array.from({ length: 20 }, (_, i) => START_AGE + 2 + i * 2); // 22, 24, ..., 60

/** Biểu đồ cột chồng: phần vốn góp (xám) và phần lãi (xanh) theo tuổi, từ 20 đến 60. */
const GrowthChart: React.FC<{ growFrom: number; growTo: number; vonAt: number; wealthAt_: number }> = ({ growFrom, growTo, vonAt, wealthAt_ }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ages = AGES.filter((a) => a <= END_AGE);
  const shown = interpolate(frame, [growFrom, growTo], [0, ages.length], clamp);
  const H = 440;
  const von = spring({ frame: frame - vonAt, fps, config: { damping: 11, stiffness: 140 } });
  const total = spring({ frame: frame - wealthAt_, fps, config: { damping: 9, stiffness: 160 } });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: H }}>
        {ages.map((age, i) => {
          const grow = Math.min(1, Math.max(0, shown - i));
          const w = wealthAt(START_AGE, age);
          const c = contributedAt(START_AGE, age);
          const hTotal = (w / MAX_WEALTH) * H * grow;
          const hVon = (c / MAX_WEALTH) * H * grow;
          return (
            <div key={age} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}>
              <div
                style={{
                  height: Math.max(0, hTotal - hVon),
                  background: COLORS.gain,
                  borderRadius: "6px 6px 0 0",
                  boxShadow: i === ages.length - 1 ? `0 0 ${40 * total}px ${hexToRgba(COLORS.gain, 0.8)}` : "none",
                }}
              />
              <div style={{ height: hVon, background: "#5B6075" }} />
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, fontWeight: 700, color: COLORS.textMuted }}>
        <span>{START_AGE} tuổi</span>
        <span>40 tuổi</span>
        <span>60 tuổi</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20 }}>
        <div style={{ opacity: Math.min(1, von * 1.5), transform: `translateY(${interpolate(von, [0, 1], [20, 0])}px)` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 28, fontWeight: 700, color: COLORS.textMuted }}>
            <span style={{ width: 22, height: 22, borderRadius: 4, background: "#5B6075", display: "inline-block" }} /> Vốn góp
          </div>
          <div style={{ fontSize: 54, fontWeight: 900, color: COLORS.text }}>{trieu(contributedAt(START_AGE, END_AGE))}</div>
        </div>
        <div style={{ textAlign: "right", opacity: Math.min(1, total * 1.5), transform: `scale(${interpolate(total, [0, 1], [0.8, 1])})` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, fontSize: 28, fontWeight: 700, color: COLORS.textMuted }}>
            <span style={{ width: 22, height: 22, borderRadius: 4, background: COLORS.gain, display: "inline-block" }} /> Tài sản lúc 60 tuổi
          </div>
          <div style={{ fontSize: 54, fontWeight: 900, color: COLORS.gain }}>≈ {ty(MAX_WEALTH)} tỷ</div>
        </div>
      </div>
    </div>
  );
};

// ---------- Cảnh 3: 20 tuổi vs 30 tuổi ----------

const BAR_AGES = [40, 45, 50, 55, 60];

const Scene3: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.loss} />
    <TopHeader kicker="Chậm 10 năm" title={"20 tuổi [VS]\n30 tuổi"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Cột 20 tuổi có sẵn, cột 30 tuổi ở "con số chỉ còn", cột thắng sáng ở "Chậm mười năm" */}
      <VersusComparison
        leftAt={at(39.2)}
        rightAt={at(41.7)}
        highlightAt={at(44.4)}
        left={{
          title: "Từ 20 tuổi",
          verdict: `≈ ${ty(wealthAt(START_AGE, END_AGE))} tỷ`,
          tone: "gain",
          icon: Sprout,
          score: 1,
          bars: BAR_AGES.map((a) => wealthAt(START_AGE, a) / MAX_WEALTH),
          notes: [`Vốn góp ${trieu(contributedAt(START_AGE, END_AGE))}`],
        }}
        right={{
          title: "Từ 30 tuổi",
          verdict: `≈ ${ty(wealthAt(LATE_AGE, END_AGE))} tỷ`,
          tone: "loss",
          icon: TrendingDown,
          score: 0,
          bars: BAR_AGES.map((a) => wealthAt(LATE_AGE, a) / MAX_WEALTH),
          notes: [`Vốn góp ${trieu(contributedAt(LATE_AGE, END_AGE))}`],
        }}
      />
      <LossBadge at={at(45.3)} />
    </Beat>
  </AbsoluteFill>
);

const LossBadge: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - at, fps, config: { damping: 8, stiffness: 170 } });
  return (
    <div
      style={{
        marginTop: 28,
        padding: "16px 40px",
        borderRadius: 999,
        background: COLORS.loss,
        color: COLORS.text,
        fontSize: 44,
        fontWeight: 900,
        boxShadow: `0 0 50px ${hexToRgba(COLORS.loss, 0.6)}`,
        opacity: Math.min(1, pop * 1.5),
        transform: `scale(${Math.max(0, pop)})`,
      }}
    >
      Mất gần 2/3
    </div>
  );
};

// ---------- Cảnh 4 (29–40,1s): Bước 1, ngày nhận lương ----------

const STEPS = ["Trích lương", "Mua cả rổ", "Mua đều"];

const Scene4: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Đầu tư định kỳ · Bước 1" title={"Ngày\n[nhận lương]"} titleSize={104} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Ba bước hiện ở "làm theo ba bước"; lương về ở "ngày nhận lương"; 2 triệu tách ra ở "ví dụ hai triệu", bay vào tài khoản ở "chuyển vào" */}
      <StepRail appearAt={at(49.9)} active={0} activeAt={at(51.1)} />
      <SalaryFlow salaryAt={at(51.9)} splitAt={at(54.5)} moveAt={at(55.4)} ruleAt={at(56.5)} />
    </Beat>
  </AbsoluteFill>
);

/** Dải 3 bước, bước đang nói sáng vàng. */
const StepRail: React.FC<{ appearAt: number; active: number; activeAt: number }> = ({ appearAt, active, activeAt }) => {
  const frame = useCurrentFrame();
  const lit = interpolate(frame, [activeAt, activeAt + 8], [0, 1], clamp);
  return (
    <div style={{ display: "flex", gap: 14, marginBottom: 44 }}>
      {STEPS.map((s, i) => {
        const show = interpolate(frame, [appearAt + i * 6, appearAt + i * 6 + 8], [0, 1], clamp);
        const on = i === active ? lit : i < active ? 1 : 0;
        return (
          <div
            key={s}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 22px",
              borderRadius: 999,
              border: `3px solid ${on > 0.5 ? COLORS.accent : COLORS.cardBorder}`,
              background: on > 0.5 ? COLORS.accent : COLORS.card,
              color: on > 0.5 ? COLORS.background : COLORS.textMuted,
              fontSize: 30,
              fontWeight: 900,
              opacity: show * (i === active || i < active ? 1 : 0.7),
              transform: `translateY(${interpolate(show, [0, 1], [20, 0])}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {i + 1}. {s}
          </div>
        );
      })}
    </div>
  );
};

type SalaryFlowProps = { salaryAt: number; splitAt: number; moveAt: number; ruleAt: number };

/** Thẻ lương về -> tách 2 triệu -> bay sang ô tài khoản chứng khoán. */
const SalaryFlow: React.FC<SalaryFlowProps> = ({ salaryAt, splitAt, moveAt, ruleAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const salary = spring({ frame: frame - salaryAt, fps, config: { damping: 11, stiffness: 140 } });
  const split = spring({ frame: frame - splitAt, fps, config: { damping: 9, stiffness: 170 } });
  const move = interpolate(frame, [moveAt, moveAt + 18], [0, 1], { ...clamp, easing: (t) => 1 - (1 - t) ** 3 });
  const landed = move >= 1;
  const rule = interpolate(frame, [ruleAt, ruleAt + 10], [0, 1], clamp);

  const box = (children: React.ReactNode, glow: string | null, style?: React.CSSProperties) => (
    <div
      style={{
        width: 380,
        height: 300,
        boxSizing: "border-box",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `3px solid ${glow ?? COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}${glow ? `, 0 0 50px ${hexToRgba(glow, 0.45)}` : ""}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
      <div style={{ position: "relative", display: "flex", gap: 90, alignItems: "center" }}>
        {box(
          <>
            <Wallet size={84} color={COLORS.gain} strokeWidth={2.2} />
            <div style={{ fontSize: 34, fontWeight: 700, color: COLORS.textMuted }}>Lương về</div>
            <div style={{ fontSize: 38, fontWeight: 900, color: COLORS.text, textAlign: "center", lineHeight: 1.2 }}>Mỗi tháng</div>
          </>,
          null,
          { opacity: Math.min(1, salary * 1.5), transform: `translateY(${interpolate(salary, [0, 1], [60, 0])}px)`, width: 380 },
        )}
        <ArrowRight size={70} color={move > 0 ? COLORS.accent : COLORS.cardBorder} strokeWidth={3} style={{ position: "absolute", left: 395 }} />
        {box(
          <>
            <Landmark size={84} color={landed ? COLORS.accent : COLORS.textMuted} strokeWidth={2.2} />
            <div style={{ fontSize: 34, fontWeight: 700, color: COLORS.textMuted, textAlign: "center", lineHeight: 1.2 }}>
              Tài khoản{"\n"}chứng khoán
            </div>
            <div style={{ fontSize: 48, fontWeight: 900, color: COLORS.accent, opacity: landed ? 1 : 0 }}>+2 triệu</div>
          </>,
          landed ? COLORS.accent : null,
          { opacity: Math.min(1, salary * 1.5), whiteSpace: "pre-line" },
        )}
        {/* Đồng 2 triệu tách khỏi thẻ lương rồi bay sang phải */}
        <div
          style={{
            position: "absolute",
            top: -40,
            left: 120 + move * 470,
            padding: "12px 26px",
            borderRadius: 999,
            background: COLORS.accent,
            color: COLORS.background,
            fontSize: 38,
            fontWeight: 900,
            boxShadow: `0 0 40px ${hexToRgba(COLORS.accent, 0.7)}`,
            opacity: landed ? 0 : Math.min(1, split * 1.5),
            transform: `scale(${Math.max(0, split)})`,
            whiteSpace: "nowrap",
          }}
        >
          2 triệu
        </div>
      </div>
      <div style={{ fontSize: 44, fontWeight: 900, color: COLORS.gain, opacity: rule }}>Trích trước, tiêu sau</div>
    </div>
  );
};

// ---------- Cảnh 5 (40,1–51,7s): Bước 2, mua cả rổ ----------

const Scene5: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.gain} />
    <TopHeader kicker="Đầu tư định kỳ · Bước 2" title={"Mua\n[cả rổ]"} titleSize={110} />
    <Beat from={0} durationInFrames={end} holdEnd>
      <StepRail appearAt={0} active={1} activeAt={0} />
      {/* "chưa cần tự chọn từng mã" gạch bỏ; giỏ ở "chứng chỉ quỹ mở hoặc quỹ ETF"; chip đổ vào ở "cả một rổ"; công tắc ở "cài lệnh mua tự động" */}
      <AnimatedUICard delay={at(58.4)}>
        <PickVsBasket pickAt={at(58.5)} strikeAt={at(60.0)} basketAt={at(61.1)} fillFrom={at(64.6)} fillTo={at(66.2)} />
        <AutoToggle showAt={at(67.0)} onAt={at(68.7)} />
      </AnimatedUICard>
      <FadeLine at={at(67.6)} text="Quỹ có thu phí quản lý, xem biểu phí trước khi mua" color={COLORS.textMuted} size={26} />
    </Beat>
  </AbsoluteFill>
);

const TICKERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "K", "L", "M"];

type PickVsBasketProps = { pickAt: number; strikeAt: number; basketAt: number; fillFrom: number; fillTo: number };

const PickVsBasket: React.FC<PickVsBasketProps> = ({ pickAt, strikeAt, basketAt, fillFrom, fillTo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pick = interpolate(frame, [pickAt, pickAt + 8], [0, 1], clamp);
  const strike = interpolate(frame, [strikeAt, strikeAt + 8], [0, 1], clamp);
  const basket = spring({ frame: frame - basketAt, fps, config: { damping: 10, stiffness: 150 } });
  const filled = interpolate(frame, [fillFrom, fillTo], [0, TICKERS.length], clamp);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: pick * (1 - 0.5 * strike) }}>
        <Search size={44} color={COLORS.textMuted} strokeWidth={2.4} />
        <div style={{ position: "relative", fontSize: 36, fontWeight: 700, color: COLORS.textMuted }}>
          Tự chọn từng mã
          <div
            style={{
              position: "absolute",
              left: 0,
              top: "52%",
              height: 5,
              width: `${strike * 100}%`,
              background: COLORS.loss,
              borderRadius: 3,
            }}
          />
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.loss, opacity: strike }}>Chưa cần</div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 30,
          opacity: Math.min(1, basket * 1.5),
          transform: `translateY(${interpolate(basket, [0, 1], [50, 0])}px)`,
        }}
      >
        <div
          style={{
            width: 250,
            height: 190,
            flexShrink: 0,
            boxSizing: "border-box",
            borderRadius: "16px 16px 40px 40px",
            border: `5px solid ${COLORS.gain}`,
            borderTopStyle: "dashed",
            background: hexToRgba(COLORS.gain, 0.08),
            boxShadow: `0 0 40px ${hexToRgba(COLORS.gain, 0.3)}`,
          }}
        >
          <div
            style={{
              height: "100%",
              boxSizing: "border-box",
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 8,
              padding: 14,
              alignContent: "end",
            }}
          >
            {TICKERS.map((t, i) => {
              const on = Math.min(1, Math.max(0, filled - i));
              return (
                <div
                  key={t}
                  style={{
                    height: 40,
                    borderRadius: 8,
                    background: i % 3 === 0 ? COLORS.gain : i % 3 === 1 ? COLORS.accent : "#60A5FA",
                    color: COLORS.background,
                    fontSize: 20,
                    fontWeight: 900,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: on,
                    transform: `translateY(${(1 - on) * -80}px)`,
                  }}
                >
                  {t}
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.textMuted }}>Mua một lần, sở hữu cả rổ</div>
          <div style={{ fontSize: 52, fontWeight: 900, color: COLORS.gain, lineHeight: 1.15 }}>
            Chứng chỉ quỹ mở{"\n"}hoặc ETF
          </div>
        </div>
      </div>
    </div>
  );
};

/** Công tắc "Lệnh mua tự động hằng tháng" gạt sang bật. */
const AutoToggle: React.FC<{ showAt: number; onAt: number }> = ({ showAt, onAt }) => {
  const frame = useCurrentFrame();
  const show = interpolate(frame, [showAt, showAt + 10], [0, 1], clamp);
  const on = interpolate(frame, [onAt, onAt + 8], [0, 1], clamp);
  return (
    <div
      style={{
        marginTop: 30,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "20px 26px",
        borderRadius: RADIUS,
        background: "#0F1017",
        border: `3px solid ${on > 0.5 ? COLORS.gain : COLORS.cardBorder}`,
        opacity: show,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, fontWeight: 700, color: COLORS.text }}>
        <CalendarCheck size={44} color={on > 0.5 ? COLORS.gain : COLORS.textMuted} strokeWidth={2.4} />
        Lệnh mua tự động hằng tháng
      </div>
      <div
        style={{
          width: 120,
          height: 64,
          borderRadius: 32,
          background: on > 0.5 ? COLORS.gain : COLORS.cardBorder,
          position: "relative",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 6,
            left: 6 + on * 56,
            width: 52,
            height: 52,
            borderRadius: 26,
            background: COLORS.text,
          }}
        />
      </div>
    </div>
  );
};

// ---------- Cảnh 6 (51,7–65,7s): Bước 3, mua đều mỗi tháng ----------

const Scene6: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Đầu tư định kỳ · Bước 3" title={"Mua [đều]\nmỗi tháng"} titleSize={104} />
    <Beat from={0} durationInFrames={end} holdEnd>
      <StepRail appearAt={0} active={2} activeAt={0} />
      {/* Tháng 1 ở "Tháng giá hai mươi nghìn", tháng 2 ở "Tháng giá giảm"; "+25 CCQ" ở "một trăm hai mươi lăm" */}
      <div style={{ display: "flex", gap: 30, width: "100%" }}>
        <MonthCard at={at(74.9)} resultAt={at(77.3)} month="Tháng 1" price={20_000} />
        <MonthCard at={at(79.0)} resultAt={at(80.9)} month="Tháng 2" price={16_000} bonusAt={at(81.8)} />
      </div>
      <FadeLine at={at(82.3)} text="Giá giảm = cùng tiền, mua được nhiều hơn" color={COLORS.gain} size={40} />
    </Beat>
  </AbsoluteFill>
);

type MonthCardProps = { at: number; resultAt: number; month: string; price: number; bonusAt?: number; compact?: boolean };

const MonthCard: React.FC<MonthCardProps> = ({ at, resultAt, month, price, bonusAt, compact = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - at, fps, config: { damping: 11, stiffness: 140 } });
  const result = interpolate(frame, [resultAt, resultAt + 8], [0, 1], clamp);
  const units = Math.floor(MONTHLY / price);
  const bonus = bonusAt === undefined ? 0 : spring({ frame: frame - bonusAt, fps, config: { damping: 8, stiffness: 170 } });
  const glow = bonusAt !== undefined && bonus > 0.1;
  return (
    <div
      style={{
        flex: 1,
        position: "relative",
        padding: compact ? "22px 14px" : "28px 26px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `3px solid ${glow ? COLORS.gain : COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}${glow ? `, 0 0 50px ${hexToRgba(COLORS.gain, 0.45 * bonus)}` : ""}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        opacity: Math.min(1, enter * 1.5),
        transform: `translateY(${interpolate(enter, [0, 1], [80, 0])}px)`,
      }}
    >
      <div style={{ fontSize: 32, fontWeight: 700, color: COLORS.textMuted }}>{month}</div>
      <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.text }}>Giá {formatNumber(price)}đ</div>
      <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.textMuted }}>Góp 2 triệu</div>
      <div style={{ fontSize: compact ? 64 : 76, fontWeight: 900, color: glow ? COLORS.gain : COLORS.accent, opacity: result, lineHeight: 1.1 }}>
        {price % 1000 === 0 && MONTHLY % price !== 0 ? `≈ ${units}` : units}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.textMuted, opacity: result }}>chứng chỉ quỹ</div>
      {bonusAt !== undefined ? (
        <div
          style={{
            position: "absolute",
            top: -26,
            right: -14,
            padding: "8px 20px",
            borderRadius: 999,
            background: COLORS.gain,
            color: COLORS.background,
            fontSize: 32,
            fontWeight: 900,
            opacity: Math.min(1, bonus * 1.5),
            transform: `scale(${Math.max(0, bonus)})`,
          }}
        >
          +{units - Math.round(MONTHLY / 20_000)} CCQ
        </div>
      ) : null}
    </div>
  );
};

const FadeLine: React.FC<{ at: number; text: string; color: string; size: number }> = ({ at, text, color, size }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        marginTop: 22,
        fontSize: size,
        fontWeight: 700,
        color,
        textAlign: "center",
        opacity: interpolate(frame, [at, at + 10], [0, 1], clamp),
      }}
    >
      {text}
    </div>
  );
};

const ClosingPill: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 160 } });
  return (
    <div
      style={{
        marginTop: 24,
        padding: "20px 48px",
        borderRadius: 999,
        background: COLORS.gain,
        color: COLORS.background,
        fontSize: 46,
        fontWeight: 900,
        boxShadow: `${CARD_SHADOW}, 0 0 50px ${hexToRgba(COLORS.gain, 0.6)}`,
        opacity: Math.min(1, pop * 1.5),
        transform: `scale(${Math.max(0, pop)})`,
      }}
    >
      Bắt đầu sớm & kiên trì
    </div>
  );
};

// ---------- Cảnh 7 (65,7–71s): Câu hỏi thường gặp ----------

const Scene7: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.accent} />
    <TopHeader kicker="Câu hỏi thường gặp" title={"Quỹ hay cổ phiếu\n[riêng lẻ]?"} titleSize={88} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* "sao không mua thẳng một cổ phiếu", "nếu thị trường giảm sâu thì sao" */}
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 30 }}>
        <AnimatedUICard delay={at(85.9)} row icon={CircleHelp} iconTone="accent" value="Mua 1 mã cho nhanh giàu?" valueSize={46} />
        <AnimatedUICard delay={at(88.6)} row icon={TrendingDown} iconTone="loss" value="Thị trường giảm sâu thì sao?" valueSize={46} />
      </div>
    </Beat>
  </AbsoluteFill>
);

// ---------- Cảnh 8 (71–82,3s): 1 mã vs cả rổ ----------

const Scene8: React.FC<SceneProps> = ({ at, end }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={COLORS.loss} />
    <TopHeader kicker="Khi 1 doanh nghiệp gặp chuyện" title={"1 mã [VS] cả rổ"} titleSize={100} />
    <Beat from={0} durationInFrames={end} holdEnd>
      {/* Mã đơn lẻ sập ở "giảm tám mươi phần trăm"; rổ ở "giả sử quỹ chia đều"; 1 ô đỏ ở "một mã giảm"; quỹ -4% ở "cả quỹ chỉ giảm" */}
      <div style={{ width: "100%", display: "flex", gap: 30 }}>
        <SingleCard appearAt={at(90.8)} dropAt={at(93.2)} />
        <BasketCard appearAt={at(95.8)} hitAt={at(98.7)} dropAt={at(100.5)} />
      </div>
    </Beat>
  </AbsoluteFill>
);

const cardStyle = (enter: number, border: string, glow: string | null): React.CSSProperties => ({
  flex: 1,
  boxSizing: "border-box",
  padding: "30px 24px",
  borderRadius: RADIUS,
  background: COLORS.card,
  border: `3px solid ${border}`,
  boxShadow: `${CARD_SHADOW}${glow ? `, 0 0 50px ${hexToRgba(glow, 0.4)}` : ""}`,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 18,
  opacity: Math.min(1, enter * 1.5),
  transform: `translateY(${interpolate(enter, [0, 1], [120, 0])}px)`,
});

/** Một khối cổ phiếu, sập đỏ còn 20% chiều cao, số chạy về -80%. */
const SingleCard: React.FC<{ appearAt: number; dropAt: number }> = ({ appearAt, dropAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - appearAt, fps, config: { damping: 12, stiffness: 130 } });
  const drop = interpolate(frame, [dropAt, dropAt + 20], [0, 1], clamp);
  return (
    <div style={cardStyle(enter, drop > 0.1 ? COLORS.loss : COLORS.cardBorder, drop > 0.1 ? COLORS.loss : null)}>
      <div style={{ fontSize: 38, fontWeight: 900, color: COLORS.text }}>Cổ phiếu riêng lẻ</div>
      <div style={{ height: 240, width: 170, display: "flex", alignItems: "flex-end" }}>
        <div
          style={{
            width: "100%",
            height: `${100 - 80 * drop}%`,
            borderRadius: 14,
            background: drop > 0.1 ? COLORS.loss : COLORS.gain,
            boxShadow: `0 0 40px ${hexToRgba(drop > 0.1 ? COLORS.loss : COLORS.gain, 0.5)}`,
          }}
        />
      </div>
      <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.textMuted, textAlign: "center" }}>Dồn vào 1 mã</div>
      <div style={{ fontSize: 96, fontWeight: 900, color: drop > 0.1 ? COLORS.loss : COLORS.textMuted, lineHeight: 1 }}>
        {drop > 0 ? `−${Math.round(80 * drop)}%` : "0%"}
      </div>
    </div>
  );
};

/** Rổ 20 ô (mỗi mã 5%), đúng 1 ô chuyển đỏ, số quỹ chạy về -4%. */
const BasketCard: React.FC<{ appearAt: number; hitAt: number; dropAt: number }> = ({ appearAt, hitAt, dropAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - appearAt, fps, config: { damping: 12, stiffness: 130 } });
  const hit = interpolate(frame, [hitAt, hitAt + 10], [0, 1], clamp);
  const drop = interpolate(frame, [dropAt, dropAt + 16], [0, 1], clamp);
  const settled = drop >= 1;
  return (
    <div style={cardStyle(enter, settled ? COLORS.gain : COLORS.cardBorder, settled ? COLORS.gain : null)}>
      <div style={{ fontSize: 38, fontWeight: 900, color: COLORS.text }}>Quỹ 20 mã</div>
      <div style={{ height: 240, display: "grid", gridTemplateColumns: "repeat(5, 54px)", gridAutoRows: "54px", gap: 8, alignContent: "end" }}>
        {Array.from({ length: 20 }, (_, i) => {
          const bad = i === 7;
          return (
            <div
              key={i}
              style={{
                borderRadius: 10,
                background: bad && hit > 0 ? COLORS.loss : COLORS.gain,
                opacity: bad ? 1 : 0.85,
                transform: bad ? `scale(${1 - 0.45 * hit})` : "none",
                boxShadow: bad && hit > 0 ? `0 0 24px ${hexToRgba(COLORS.loss, 0.8)}` : "none",
              }}
            />
          );
        })}
      </div>
      <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.textMuted }}>1 mã −80% chỉ là 5% quỹ</div>
      <div style={{ fontSize: 96, fontWeight: 900, color: drop > 0 ? COLORS.gain : COLORS.textMuted, lineHeight: 1 }}>
        {drop > 0 ? `−${Math.round(4 * drop)}%` : "0%"}
      </div>
    </div>
  );
};

// ---------- Cảnh 9 (82,3–105,2s): Cả thị trường giảm, vẫn mua đều ----------

/** Giá đóng cửa VN-Index lấy mỗi 5 phiên từ cache/VNINDEX_1D.csv (11/2021–09/2025), giữ đủ ngày đỉnh, đáy, về lại đỉnh. */
const VNI: [string, number][] = [["2021-11-01", 1439.0], ["2021-11-08", 1467.6], ["2021-11-15", 1476.6], ["2021-11-22", 1447.2], ["2021-11-29", 1484.8], ["2021-12-06", 1413.6], ["2021-12-13", 1476.2], ["2021-12-20", 1477.3], ["2021-12-27", 1488.9], ["2022-01-04", 1525.6], ["2022-01-06", 1528.6], ["2022-01-11", 1492.3], ["2022-01-18", 1438.9], ["2022-01-25", 1479.6], ["2022-02-08", 1501.0], ["2022-02-15", 1492.8], ["2022-02-22", 1503.5], ["2022-03-01", 1498.8], ["2022-03-08", 1473.7], ["2022-03-15", 1452.7], ["2022-03-22", 1503.8], ["2022-03-29", 1497.8], ["2022-04-05", 1520.0], ["2022-04-13", 1477.2], ["2022-04-20", 1384.7], ["2022-04-27", 1353.8], ["2022-05-06", 1329.3], ["2022-05-13", 1182.8], ["2022-05-20", 1240.7], ["2022-05-27", 1285.5], ["2022-06-03", 1288.0], ["2022-06-10", 1284.1], ["2022-06-17", 1217.3], ["2022-06-24", 1185.5], ["2022-07-01", 1198.9], ["2022-07-08", 1171.3], ["2022-07-15", 1179.2], ["2022-07-22", 1194.8], ["2022-07-29", 1206.3], ["2022-08-05", 1252.7], ["2022-08-12", 1262.3], ["2022-08-19", 1269.2], ["2022-08-26", 1282.6], ["2022-09-06", 1277.4], ["2022-09-13", 1248.4], ["2022-09-20", 1218.9], ["2022-09-27", 1166.5], ["2022-10-04", 1078.1], ["2022-10-11", 1006.2], ["2022-10-18", 1063.7], ["2022-10-25", 997.7], ["2022-11-01", 1033.8], ["2022-11-08", 981.6], ["2022-11-15", 911.9], ["2022-11-22", 952.1], ["2022-11-29", 1032.2], ["2022-12-06", 1048.7], ["2022-12-13", 1047.5], ["2022-12-20", 1023.1], ["2022-12-27", 1004.6], ["2023-01-04", 1046.3], ["2023-01-11", 1055.8], ["2023-01-18", 1098.3], ["2023-02-01", 1076.0], ["2023-02-08", 1072.2], ["2023-02-15", 1048.2], ["2023-02-22", 1054.3], ["2023-03-01", 1040.5], ["2023-03-08", 1049.2], ["2023-03-15", 1062.2], ["2023-03-22", 1040.5], ["2023-03-29", 1056.3], ["2023-04-05", 1080.9], ["2023-04-12", 1069.5], ["2023-04-19", 1049.0], ["2023-04-26", 1040.8], ["2023-05-08", 1053.4], ["2023-05-15", 1065.7], ["2023-05-22", 1070.6], ["2023-05-29", 1075.0], ["2023-06-05", 1097.8], ["2023-06-12", 1116.0], ["2023-06-19", 1105.4], ["2023-06-26", 1132.0], ["2023-07-03", 1125.5], ["2023-07-10", 1149.0], ["2023-07-17", 1173.1], ["2023-07-24", 1190.7], ["2023-07-31", 1222.9], ["2023-08-07", 1241.4], ["2023-08-14", 1236.8], ["2023-08-21", 1179.8], ["2023-08-28", 1201.7], ["2023-09-06", 1245.5], ["2023-09-13", 1238.4], ["2023-09-20", 1226.1], ["2023-09-27", 1153.8], ["2023-10-04", 1128.7], ["2023-10-11", 1150.8], ["2023-10-18", 1103.4], ["2023-10-25", 1101.7], ["2023-11-01", 1039.7], ["2023-11-08", 1113.4], ["2023-11-15", 1122.5], ["2023-11-22", 1113.8], ["2023-11-29", 1102.8], ["2023-12-06", 1126.4], ["2023-12-13", 1114.2], ["2023-12-20", 1100.8], ["2023-12-27", 1122.0], ["2024-01-04", 1150.7], ["2024-01-11", 1162.2], ["2024-01-18", 1169.1], ["2024-01-25", 1170.4], ["2024-02-01", 1173.0], ["2024-02-15", 1202.5], ["2024-02-22", 1227.3], ["2024-02-29", 1252.7], ["2024-03-07", 1268.5], ["2024-03-14", 1264.3], ["2024-03-21", 1276.4], ["2024-03-28", 1290.2], ["2024-04-04", 1268.2], ["2024-04-11", 1258.2], ["2024-04-19", 1174.8], ["2024-04-26", 1209.5], ["2024-05-08", 1250.5], ["2024-05-15", 1254.4], ["2024-05-22", 1266.9], ["2024-05-29", 1272.6], ["2024-06-05", 1284.3], ["2024-06-12", 1300.2], ["2024-06-19", 1279.8], ["2024-06-26", 1261.2], ["2024-07-03", 1276.8], ["2024-07-10", 1285.9], ["2024-07-17", 1268.7], ["2024-07-24", 1238.5], ["2024-07-31", 1251.5], ["2024-08-07", 1215.9], ["2024-08-14", 1230.4], ["2024-08-21", 1284.0], ["2024-08-28", 1281.4], ["2024-09-06", 1274.0], ["2024-09-13", 1251.7], ["2024-09-20", 1272.0], ["2024-09-27", 1290.9], ["2024-10-04", 1270.6], ["2024-10-11", 1288.4], ["2024-10-18", 1285.5], ["2024-10-25", 1252.7], ["2024-11-01", 1254.9], ["2024-11-08", 1252.6], ["2024-11-15", 1218.6], ["2024-11-22", 1228.1], ["2024-11-29", 1250.5], ["2024-12-06", 1270.1], ["2024-12-13", 1262.6], ["2024-12-20", 1257.5], ["2024-12-27", 1275.1], ["2025-01-06", 1246.3], ["2025-01-13", 1235.7], ["2025-01-20", 1249.5], ["2025-02-03", 1253.0], ["2025-02-10", 1263.3], ["2025-02-17", 1272.7], ["2025-02-24", 1304.6], ["2025-03-03", 1309.4], ["2025-03-10", 1330.3], ["2025-03-17", 1336.3], ["2025-03-24", 1330.3], ["2025-03-31", 1306.9], ["2025-04-08", 1132.8], ["2025-04-15", 1227.8], ["2025-04-22", 1197.1], ["2025-04-29", 1226.3], ["2025-05-09", 1267.3], ["2025-05-16", 1301.4], ["2025-05-23", 1314.5], ["2025-05-30", 1332.6], ["2025-06-06", 1329.9], ["2025-06-13", 1315.5], ["2025-06-20", 1349.3], ["2025-06-27", 1371.4], ["2025-07-04", 1387.0], ["2025-07-11", 1457.8], ["2025-07-18", 1497.3], ["2025-07-25", 1531.1], ["2025-08-01", 1495.2], ["2025-08-08", 1585.0], ["2025-08-15", 1630.0], ["2025-08-22", 1645.5], ["2025-08-29", 1682.2], ["2025-09-09", 1637.3], ["2025-09-16", 1680.9], ["2025-09-23", 1635.3], ["2025-09-30", 1661.7]];
const VNI_PEAK = "2022-01-06";
const VNI_TROUGH = "2022-11-15";
const VNI_BACK = "2025-07-25";

const Scene9: React.FC<SceneProps> = ({ at, end }) => {
  const buy = at(113.8);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.loss} />
      <TopHeader kicker="Cả thị trường đi xuống" title={"Giảm sâu,\nvẫn [mua đều]"} titleSize={100} />
      {/* Đường vẽ từ "Năm hai nghìn không trăm hai mươi hai"; -40% ở "giảm hơn bốn mươi"; về đỉnh ở "hơn ba năm" */}
      <Beat from={0} durationInFrames={buy}>
        <AnimatedUICard delay={at(102.9)} label="VN-Index · giá đóng cửa">
          <VniChart drawFrom={at(105.8)} drawTo={at(112.6)} troughAt={at(108.8)} backAt={at(111.4)} />
        </AnimatedUICard>
      </Beat>
      {/* Hai tháng đầu như bước 3; tháng 3 ở "Nếu tháng thứ ba"; giá vốn ở "Giá vốn bình quân"; có lãi ở "đã có lãi" */}
      <Beat from={buy} durationInFrames={end - buy} holdEnd>
        <div style={{ display: "flex", gap: 22, width: "100%" }}>
          <MonthCard at={at(114.0) - buy} resultAt={at(114.0) - buy} month="Tháng 1" price={20_000} compact />
          <MonthCard at={at(115.0) - buy} resultAt={at(115.0) - buy} month="Tháng 2" price={16_000} compact />
          <MonthCard at={at(116.8) - buy} resultAt={at(118.8) - buy} month="Tháng 3" price={12_000} compact />
        </div>
        <AvgCost avgAt={at(121.9) - buy} backAt={at(124.4) - buy} profitAt={at(126.9) - buy} />
      </Beat>
    </AbsoluteFill>
  );
};

const VniChart: React.FC<{ drawFrom: number; drawTo: number; troughAt: number; backAt: number }> = ({ drawFrom, drawTo, troughAt, backAt }) => {
  const frame = useCurrentFrame();
  const W = 840;
  const H = 400;
  const PAD = { l: 10, r: 10, t: 50, b: 50 };
  const vals = VNI.map((p) => p[1]);
  const lo = Math.min(...vals) - 60;
  const hi = Math.max(...vals) + 40;
  const xOf = (i: number) => PAD.l + ((W - PAD.l - PAD.r) * i) / (VNI.length - 1);
  const yOf = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  const shown = interpolate(frame, [drawFrom, drawTo], [1, VNI.length], clamp);
  const n = Math.max(1, Math.floor(shown));
  const line = VNI.slice(0, n)
    .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p[1]).toFixed(1)}`)
    .join(" ");
  const iPeak = VNI.findIndex((p) => p[0] === VNI_PEAK);
  const iTrough = VNI.findIndex((p) => p[0] === VNI_TROUGH);
  const iBack = VNI.findIndex((p) => p[0] === VNI_BACK);
  const peakV = VNI[iPeak][1];
  const troughV = VNI[iTrough][1];
  const trough = interpolate(frame, [troughAt, troughAt + 10], [0, 1], clamp);
  const back = interpolate(frame, [backAt, backAt + 10], [0, 1], clamp);
  const years = ["2022", "2023", "2024", "2025"].map((y) => ({ y, i: VNI.findIndex((p) => p[0] >= `${y}-01-01`) }));
  const pct = Math.round((1 - troughV / peakV) * 1000) / 10;

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ marginTop: 10 }}>
      {years.map(({ y, i }) => (
        <g key={y}>
          <line x1={xOf(i)} y1={PAD.t - 10} x2={xOf(i)} y2={H - PAD.b} stroke={COLORS.cardBorder} strokeWidth={2} strokeDasharray="4 8" />
          <text x={xOf(i) + 8} y={H - 16} fill={COLORS.textMuted} fontSize={26} fontWeight={700} fontFamily={FONT_FAMILY}>
            {y}
          </text>
        </g>
      ))}
      {/* Mức đỉnh cũ, hiện khi về lại đỉnh */}
      <line x1={xOf(iPeak)} y1={yOf(peakV)} x2={xOf(iBack)} y2={yOf(peakV)} stroke={COLORS.gain} strokeWidth={3} strokeDasharray="10 8" opacity={back} />
      <path d={line} fill="none" stroke={COLORS.text} strokeWidth={5} strokeLinejoin="round" />
      {n > iPeak ? <circle cx={xOf(iPeak)} cy={yOf(peakV)} r={10} fill={COLORS.accent} /> : null}
      {n > iPeak ? (
        <text x={xOf(iPeak) + 4} y={yOf(peakV) - 18} fill={COLORS.accent} fontSize={28} fontWeight={900} fontFamily={FONT_FAMILY}>
          Đỉnh 01/2022
        </text>
      ) : null}
      <g opacity={trough}>
        <circle cx={xOf(iTrough)} cy={yOf(troughV)} r={12} fill={COLORS.loss} />
        <text x={xOf(iTrough) + 22} y={yOf(troughV) + 10} fill={COLORS.loss} fontSize={40} fontWeight={900} fontFamily={FONT_FAMILY}>
          −{String(pct).replace(".", ",")}% (11/2022)
        </text>
      </g>
      <g opacity={back}>
        <circle cx={xOf(iBack)} cy={yOf(VNI[iBack][1])} r={10} fill={COLORS.gain} />
        <text x={xOf(iBack) - 12} y={yOf(peakV) + 44} fill={COLORS.gain} fontSize={28} fontWeight={900} textAnchor="end" fontFamily={FONT_FAMILY}>
          07/2025 mới về lại đỉnh
        </text>
      </g>
    </svg>
  );
};

/** Giá vốn bình quân sau 3 tháng góp 2 triệu ở giá 20.000, 16.000, 12.000đ. */
const AVG_PRICES = [20_000, 16_000, 12_000];
const AVG_COST = (MONTHLY * AVG_PRICES.length) / AVG_PRICES.reduce((s, p) => s + MONTHLY / p, 0);

const AvgCost: React.FC<{ avgAt: number; backAt: number; profitAt: number }> = ({ avgAt, backAt, profitAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const avg = interpolate(frame, [avgAt, avgAt + 10], [0, 1], clamp);
  const backP = interpolate(frame, [backAt, backAt + 10], [0, 1], clamp);
  const profit = spring({ frame: frame - profitAt, fps, config: { damping: 8, stiffness: 170 } });
  const row = (o: number, label: string, value: string, color: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", opacity: o, gap: 20 }}>
      <span style={{ fontSize: 34, fontWeight: 700, color: COLORS.textMuted }}>{label}</span>
      <span style={{ fontSize: 52, fontWeight: 900, color }}>{value}</span>
    </div>
  );
  return (
    <div
      style={{
        marginTop: 28,
        width: "100%",
        boxSizing: "border-box",
        padding: "24px 30px",
        borderRadius: RADIUS,
        background: COLORS.card,
        border: `3px solid ${profit > 0.1 ? COLORS.gain : COLORS.cardBorder}`,
        boxShadow: `${CARD_SHADOW}${profit > 0.1 ? `, 0 0 50px ${hexToRgba(COLORS.gain, 0.4)}` : ""}`,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        opacity: avg,
      }}
    >
      {row(avg, "Giá vốn bình quân", `≈ ${formatNumber(Math.round(AVG_COST / 100) * 100)}đ`, COLORS.accent)}
      {row(backP, "Giá hồi về", `${formatNumber(16_000)}đ`, COLORS.text)}
      <div
        style={{
          alignSelf: "center",
          marginTop: 6,
          padding: "12px 36px",
          borderRadius: 999,
          background: COLORS.gain,
          color: COLORS.background,
          fontSize: 40,
          fontWeight: 900,
          opacity: Math.min(1, profit * 1.5),
          transform: `scale(${Math.max(0, profit)})`,
        }}
      >
        Đã có lãi, dù giá vẫn thấp hơn lúc đầu
      </div>
      <div style={{ alignSelf: "center", fontSize: 26, fontWeight: 500, color: COLORS.textMuted, opacity: Math.min(1, profit * 1.5) }}>
        Lãi ≈ {String(Math.round((16_000 / AVG_COST - 1) * 1000) / 10).replace(".", ",")}% trước phí bán quỹ
      </div>
    </div>
  );
};

// ---------- Cảnh 10 (105,2s–hết): 3 điều cần nhớ, rồi kết ----------

const Scene10: React.FC<SceneProps> = ({ at, end }) => {
  const close = at(140.4);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Đi qua giai đoạn giảm sâu" title={"[3 điều]\ncần nhớ"} titleSize={110} />
      {/* Ba thẻ theo "tiền nhàn rỗi", "không vay", "không bán tháo"; cảnh báo ở "Riêng với cổ phiếu đơn lẻ" */}
      <Beat from={0} durationInFrames={close}>
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 22 }}>
          <AnimatedUICard delay={at(130.9)} row icon={CircleCheckBig} iconTone="gain" value="Chỉ dùng tiền nhàn rỗi" valueSize={42} />
          <AnimatedUICard delay={at(132.4)} row icon={CircleCheckBig} iconTone="gain" value="Không vay để đầu tư" valueSize={42} />
          <AnimatedUICard delay={at(133.6)} row icon={CircleCheckBig} iconTone="gain" value="Không bán tháo vì hoảng sợ" valueSize={42} />
          <AnimatedUICard
            delay={at(135.5)}
            row
            icon={TriangleAlert}
            iconTone="accent"
            glowTone="accent"
            label="Cổ phiếu đơn lẻ"
            value="Đừng nhắm mắt mua đều"
            valueSize={42}
            caption="Doanh nghiệp có thể không hồi phục"
          />
        </div>
      </Beat>
      {/* "Nhớ rằng mười phần trăm chỉ là giả định"; chốt ở "Điều quan trọng nhất" */}
      <Beat from={close} durationInFrames={end - close} holdEnd>
        <StepRail appearAt={0} active={3} activeAt={0} />
        <FadeLine at={0} text="10%/năm chỉ là giả định, có năm lãi, có năm lỗ" color={COLORS.textMuted} size={30} />
        <ClosingPill at={at(147.1) - close} />
      </Beat>
    </AbsoluteFill>
  );
};
