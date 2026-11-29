import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChartCandlestick,
  Check,
  Coffee,
  Coins,
  Cpu,
  PiggyBank,
  ShieldAlert,
  Smartphone,
  TrendingUp,
  UserRound,
  Users,
  Vote,
} from "lucide-react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedUICard } from "../components/AnimatedUICard";
import { Beat } from "../components/Beat";
import { DarkGridBackground, hexToRgba } from "../components/DarkGridBackground";
import { TopHeader } from "../components/TopHeader";
import { VersusComparison } from "../components/VersusComparison";
import { LessonProps, LessonVideo, SceneRenderer } from "../lib/lesson";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, Tone, toneColor } from "../theme";

/**
 * Bài 1.1 khóa Nhập môn chứng khoán: Cổ phiếu là gì (docs/intro/chapter-01-thi-truong.md).
 * Kịch bản ở scripts/nhap-mon/1-1/, giọng và thời gian từng từ ở public/nhap-mon/1-1/.
 * Nhịp hình trong cảnh đặt theo cụm từ của lời đọc (`cue`), nên tạo lại giọng không phải chỉnh mốc giây.
 */
export const nhapMon11DefaultProps: LessonProps = { lessonDir: "nhap-mon/1-1", spec: null, scenes: null };

export const NhapMon11: React.FC<LessonProps> = (props) => (
  <LessonVideo {...props} badge="Nhập môn chứng khoán · Bài 1.1" renderers={RENDERERS} brand />
);

// ---------- Cảnh 1: làm chủ một phần công ty lớn ----------

const Scene1: SceneRenderer = ({ frames, cue }) => {
  const reveal = cue("Bí mật", 5);
  return (
    <AbsoluteFill>
      <DarkGridBackground />
      <TopHeader kicker="Không cần hàng trăm tỷ" title={"Làm chủ\n[công ty lớn]\nViệt Nam"} titleSize={92} />
      <Beat from={0} durationInFrames={reveal}>
        <AnimatedUICard
          icon={Building2}
          label="Bạn vẫn có thể sở hữu"
          value="Một phần nhỏ"
          valueTone="accent"
          caption="của những công ty lớn nhất Việt Nam"
        />
      </Beat>
      <Beat from={reveal} durationInFrames={frames - reveal} holdEnd>
        <AnimatedUICard icon={ChartCandlestick} label="Bí mật nằm ở hai chữ" value="CỔ PHIẾU" valueTone="accent" valueSize={130} glowTone="accent" />
      </Beat>
    </AbsoluteFill>
  );
};

// ---------- Cảnh 2: quán cà phê chia 1.000 phần ----------

const Scene2: SceneRenderer = ({ frames, cue }) => {
  const split = cue("Chủ quán", 3.5);
  const own = cue("Ai góp", 10);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Ví dụ đời thường" title={"Quán cà phê\n[chia 1.000\nphần]"} highlightTone="gain" titleSize={92} />
      <Beat from={0} durationInFrames={split}>
        <AnimatedUICard icon={Coffee} iconTone="gain" label="Mở thêm chi nhánh cần" value="1 tỷ đồng" valueTone="gain" caption="Chủ quán không đủ tiền" />
      </Beat>
      <Beat from={split} durationInFrames={frames - split} holdEnd>
        <PartsGrid highlightAt={own - split} />
      </Beat>
    </AbsoluteFill>
  );
};

/** Lưới 1.000 ô (40 × 25) hiện dần; tới `highlightAt` một ô sáng lên là phần của bạn. */
const PartsGrid: React.FC<{ highlightAt: number }> = ({ highlightAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cols = 40;
  const rows = 25;
  const mine = 12 * cols + 19;
  const glow = spring({ frame: frame - highlightAt, fps, config: { damping: 12 } });
  const cells = [];
  for (let i = 0; i < cols * rows; i++) {
    const appear = interpolate(frame, [i * 0.03, i * 0.03 + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const isMine = i === mine;
    cells.push(
      <div
        key={i}
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          opacity: appear * (isMine ? 1 : interpolate(glow, [0, 1], [1, 0.45])),
          background: isMine ? interpolateTone(glow) : hexToRgba(COLORS.gain, 0.55),
          transform: isMine ? `scale(${1 + 1.4 * glow})` : undefined,
          boxShadow: isMine ? `0 0 ${24 * glow}px ${hexToRgba(COLORS.accent, 0.9)}` : undefined,
          zIndex: isMine ? 2 : 1,
        }}
      />,
    );
  }
  return (
    <AnimatedUICard style={{ padding: "36px 40px", gap: 26 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 12px)`, gap: 3 }}>{cells}</div>
      <div style={{ display: "flex", gap: 40, alignItems: "baseline" }}>
        <span style={{ fontSize: 46, fontWeight: 900 }}>1.000 phần</span>
        <span style={{ fontSize: 34, fontWeight: 700, color: COLORS.textMuted }}>× 1 triệu đồng mỗi phần</span>
      </div>
      <div
        style={{
          fontSize: 38,
          fontWeight: 900,
          color: COLORS.accent,
          opacity: glow,
          transform: `translateY(${interpolate(glow, [0, 1], [20, 0])}px)`,
        }}
      >
        Góp 1 phần = sở hữu 1/1.000 quán
      </div>
    </AnimatedUICard>
  );
};

const interpolateTone = (t: number): string => (t > 0.5 ? COLORS.accent : hexToRgba(COLORS.gain, 0.55));

// ---------- Cảnh 3: cổ phiếu và cổ đông ----------

const Scene3: SceneRenderer = ({ frames, cue }) => {
  const holder = cue("Người nắm", 4);
  return (
    <AbsoluteFill>
      <DarkGridBackground />
      <TopHeader kicker="Định nghĩa" title={"Cổ phiếu =\n[một phần]\ncông ty"} titleSize={100} />
      <Beat from={0} durationInFrames={holder}>
        <AnimatedUICard icon={ChartCandlestick} label="Cổ phiếu" value="Phần sở hữu" valueTone="accent" caption="của một công ty cổ phần" />
      </Beat>
      <Beat from={holder} durationInFrames={frames - holder} holdEnd>
        <AnimatedUICard icon={Users} iconTone="gain" label="Người nắm cổ phiếu" value="Cổ đông" valueTone="gain" valueSize={120} caption="Là chủ sở hữu công ty, dù phần rất nhỏ" glowTone="gain" />
      </Beat>
    </AbsoluteFill>
  );
};

// ---------- Cảnh 4: hai cách hưởng lợi ----------

const Scene4: SceneRenderer = ({ cue }) => {
  const first = cue("Thứ nhất", 2);
  const second = cue("Thứ hai", 7);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Cổ đông được gì" title={"Hai cách\n[hưởng lợi]"} highlightTone="gain" />
      <Stage>
        <div style={{ display: "flex", flexDirection: "column", gap: 28, width: "100%" }}>
          <AnimatedUICard row delay={first} icon={Coins} iconTone="gain" label="1. Cổ tức" caption="Công ty có lãi, chia một phần lợi nhuận cho cổ đông" />
          <AnimatedUICard row delay={second} icon={TrendingUp} iconTone="accent" label="2. Chênh lệch giá" caption="Mua giá thấp, bán giá cao hơn thì lãi; ngược lại thì lỗ" />
        </div>
      </Stage>
    </AbsoluteFill>
  );
};

/** Vùng thẻ giữ suốt cảnh (không mờ dần), cho cảnh có nhiều thẻ hiện lần lượt. */
const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { durationInFrames } = useVideoConfig();
  return (
    <Beat from={0} durationInFrames={durationInFrames} holdEnd>
      {children}
    </Beat>
  );
};

// ---------- Cảnh 5: quyền biểu quyết ----------

const Scene5: SceneRenderer = ({ cue }) => {
  const meeting = cue("đại hội", 2.2);
  return (
    <AbsoluteFill>
      <DarkGridBackground />
      <TopHeader kicker="Ngoài ra" title={"Quyền\n[biểu quyết]"} />
      <Stage>
        <AnimatedUICard icon={Vote} label="Đại hội cổ đông" value="Cùng quyết định" valueTone="accent" valueSize={84} caption="những việc lớn của công ty">
          <Votes startAt={meeting} />
        </AnimatedUICard>
      </Stage>
    </AbsoluteFill>
  );
};

const Votes: React.FC<{ startAt: number }> = ({ startAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "flex", gap: 22, marginTop: 8 }}>
      {Array.from({ length: 7 }, (_, i) => {
        const up = spring({ frame: frame - startAt - i * 4, fps, config: { damping: 10, stiffness: 160 } });
        return (
          <div
            key={i}
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: hexToRgba(COLORS.accent, 0.15 + 0.2 * up),
              border: `2px solid ${hexToRgba(COLORS.accent, 0.5)}`,
              transform: `translateY(${interpolate(up, [0, 1], [30, 0])}px)`,
              opacity: up,
            }}
          >
            <UserRound size={34} color={COLORS.accent} strokeWidth={2.4} />
          </div>
        );
      })}
    </div>
  );
};

// ---------- Cảnh 6: không có lãi suất cố định ----------

const Scene6: SceneRenderer = ({ frames, cue }) => {
  const stock = cue("Giá có thể", 4.5);
  const warn = cue("Vì vậy", 9.5);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.loss} />
      <TopHeader kicker="Điều quan trọng nhất" title={"Không có\n[lãi suất\ncố định]"} highlightTone="loss" />
      <Beat from={0} durationInFrames={warn}>
        <VersusComparison
          left={{ title: "Gửi tiết kiệm", verdict: "Lãi suất cố định", tone: "text", icon: PiggyBank, score: 0, bars: [0.5, 0.5, 0.5, 0.5, 0.5] }}
          right={{ title: "Cổ phiếu", verdict: "Giá lên, xuống", tone: "accent", icon: ChartCandlestick, score: 0, bars: [0.45, 0.8, 0.3, 0.65, 0.2] }}
          leftAt={0}
          rightAt={Math.max(10, stock - 20)}
          highlightAt={stock}
        />
      </Beat>
      <Beat from={warn} durationInFrames={frames - warn} holdEnd>
        <AnimatedUICard icon={ShieldAlert} iconTone="loss" label="Có thể không chia cổ tức" value="Có rủi ro" valueTone="loss" caption="Hiểu rõ rủi ro trước khi bỏ tiền vào" glowTone="loss" />
      </Beat>
    </AbsoluteFill>
  );
};

// ---------- Cảnh 7: vì sao có thị trường chứng khoán ----------

const Scene7: SceneRenderer = ({ cue }) => {
  const back = cue("còn nhà", 2.5);
  return (
    <AbsoluteFill>
      <DarkGridBackground />
      <TopHeader kicker="Hai bên cùng có lợi" title={"Vì sao có\n[thị trường\nchứng khoán]"} titleSize={92} />
      <Stage>
        <Exchange backAt={back} />
      </Stage>
    </AbsoluteFill>
  );
};

const Exchange: React.FC<{ backAt: number }> = ({ backAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const go = spring({ frame: frame - 10, fps, config: { damping: 14 } });
  const back = spring({ frame: frame - backAt, fps, config: { damping: 14 } });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, width: "100%", fontFamily: FONT_FAMILY }}>
      <AnimatedUICard icon={Users} iconTone="gain" label="Nhà đầu tư" width={260} style={{ padding: "36px 20px" }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 34 }}>
        <Arrow progress={go} tone="accent" label="Vốn để mở rộng" direction="right" />
        <Arrow progress={back} tone="gain" label="Chia sẻ thành quả" direction="left" />
      </div>
      <AnimatedUICard icon={Building2} label="Công ty" width={260} delay={6} style={{ padding: "36px 20px" }} />
    </div>
  );
};

const Arrow: React.FC<{ progress: number; tone: Tone; label: string; direction: "left" | "right" }> = ({
  progress,
  tone,
  label,
  direction,
}) => {
  const color = toneColor(tone);
  const Icon = direction === "right" ? ArrowRight : ArrowLeft;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, opacity: progress }}>
      <div style={{ fontSize: 30, fontWeight: 900, color }}>{label}</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          flexDirection: direction === "right" ? "row" : "row-reverse",
          width: "100%",
        }}
      >
        <div
          style={{
            height: 8,
            borderRadius: 4,
            width: `${progress * 100}%`,
            background: color,
            boxShadow: `0 0 18px ${hexToRgba(color, 0.6)}`,
            marginLeft: direction === "left" ? "auto" : 0,
          }}
        />
        <Icon size={44} color={color} strokeWidth={3} style={{ margin: "0 -14px" }} />
      </div>
    </div>
  );
};

// ---------- Cảnh 8: ví dụ FPT ----------

const Scene8: SceneRenderer = ({ frames, cue }) => {
  const buy = cue("Giả sử", 4.5);
  const yearly = cue("Mỗi năm", 10);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Ví dụ Việt Nam" title={"Trở thành\n[cổ đông FPT]"} highlightTone="gain" titleSize={96} />
      <Beat from={0} durationInFrames={buy}>
        <AnimatedUICard icon={Cpu} iconTone="gain" label="Công ty công nghệ" value="FPT" valueTone="gain" valueSize={130} caption="Cổ phiếu giao dịch trên sàn HOSE" />
      </Beat>
      <Beat from={buy} durationInFrames={yearly - buy}>
        <AnimatedUICard icon={UserRound} label="Giả sử bạn mua" value="100 cổ phiếu FPT" valueTone="accent" valueSize={80} caption="Bạn là cổ đông, phần sở hữu rất nhỏ" glowTone="accent" />
      </Beat>
      <Beat from={yearly} durationInFrames={frames - yearly} holdEnd>
        <div style={{ display: "flex", flexDirection: "column", gap: 28, width: "100%" }}>
          <AnimatedUICard row icon={Coins} iconTone="gain" label="Cổ tức mỗi năm (nếu có)" caption="Bằng tiền mặt hoặc bằng cổ phiếu" />
          <AnimatedUICard row delay={cue("còn giá", 4, 0) - yearly} icon={ChartCandlestick} iconTone="accent" label="Giá trên bảng điện" caption="Thay đổi từng ngày theo cung cầu">
            <Wiggle />
          </AnimatedUICard>
        </div>
      </Beat>
    </AbsoluteFill>
  );
};

/** Đường giá minh họa lên xuống, không phải giá thật. */
const Wiggle: React.FC = () => {
  const frame = useCurrentFrame();
  const pts = Array.from({ length: 12 }, (_, i) => {
    const y = 40 + 26 * Math.sin(i * 1.3 + frame / 12) + 10 * Math.sin(i * 2.7);
    return `${i * 18},${y}`;
  }).join(" ");
  return (
    <svg width={200} height={80} viewBox="0 0 200 80">
      <polyline points={pts} fill="none" stroke={COLORS.accent} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

// ---------- Cảnh 9, 10: câu hỏi nhanh và đáp án ----------

const OPTIONS = [
  { key: "A", text: "Cho vay, nhận lãi suất cố định" },
  { key: "B", text: "Sở hữu một phần nhỏ của công ty" },
  { key: "C", text: "Gửi tiền tiết kiệm có kỳ hạn" },
];
const ANSWER = "B";

const Scene9: SceneRenderer = ({ cue, speechFrames, frames }) => {
  const at = [cue("A", 4), cue("B", 7), cue("C", 10)];
  return (
    <AbsoluteFill>
      <DarkGridBackground />
      <TopHeader kicker="Câu hỏi nhanh" title={"Mua cổ phiếu\nnghĩa là [gì]?"} titleSize={92} />
      <Stage>
        <Quiz appearAt={at} revealAt={null} />
        <Countdown from={speechFrames} until={frames} />
      </Stage>
    </AbsoluteFill>
  );
};

const Scene10: SceneRenderer = ({ frames, cue }) => {
  const task = cue("Giờ hãy", 6.5);
  return (
    <AbsoluteFill>
      <DarkGridBackground glowColor={COLORS.gain} />
      <TopHeader kicker="Đáp án" title={"[B]: sở hữu\nmột phần\ncông ty"} highlightTone="gain" titleSize={92} />
      <Beat from={0} durationInFrames={task}>
        <Quiz appearAt={[-30, -30, -30]} revealAt={0} />
      </Beat>
      <Beat from={task} durationInFrames={frames - task} holdEnd>
        <AnimatedUICard icon={Smartphone} label="Việc nhỏ trên app" value="Mở trang cổ phiếu FPT" valueTone="accent" valueSize={68} caption="Xem tên mã và sàn niêm yết" glowTone="accent" />
      </Beat>
    </AbsoluteFill>
  );
};

const Quiz: React.FC<{ appearAt: number[]; revealAt: number | null }> = ({ appearAt, revealAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reveal = revealAt === null ? 0 : spring({ frame: frame - revealAt, fps, config: { damping: 14 } });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, width: "100%", fontFamily: FONT_FAMILY }}>
      {OPTIONS.map((o, i) => {
        const enter = spring({ frame: frame - appearAt[i], fps, config: { damping: 12, stiffness: 130 } });
        const right = o.key === ANSWER;
        const border = right ? hexToRgba(COLORS.gain, reveal) : COLORS.cardBorder;
        return (
          <div
            key={o.key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 26,
              padding: "26px 32px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `3px solid ${reveal > 0.05 && right ? border : COLORS.cardBorder}`,
              boxShadow: right ? `${CARD_SHADOW}, 0 0 ${50 * reveal}px ${hexToRgba(COLORS.gain, 0.4 * reveal)}` : CARD_SHADOW,
              opacity: interpolate(enter, [0, 0.5], [0, 1], { extrapolateRight: "clamp" }) * (right ? 1 : interpolate(reveal, [0, 1], [1, 0.4])),
              transform: `translateX(${interpolate(enter, [0, 1], [80, 0])}px) scale(${right ? 1 + 0.04 * reveal : 1})`,
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 38,
                fontWeight: 900,
                background: right && reveal > 0.5 ? COLORS.gain : hexToRgba(COLORS.accent, 0.15),
                color: right && reveal > 0.5 ? COLORS.background : COLORS.accent,
              }}
            >
              {right && reveal > 0.5 ? <Check size={42} strokeWidth={3.5} /> : o.key}
            </div>
            <div style={{ fontSize: 40, fontWeight: 700, color: COLORS.text }}>{o.text}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Thanh đếm ngược 3 giây sau câu hỏi, số lớn 3, 2, 1. */
const Countdown: React.FC<{ from: number; until: number }> = ({ from, until }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return <div style={{ height: 70 }} />;
  const total = Math.max(1, until - from - Math.round(0.4 * fps));
  const t = Math.min(1, (frame - from) / total);
  const left = Math.max(1, Math.ceil(3 * (1 - t)));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, width: "100%", height: 70, marginTop: 10 }}>
      <div style={{ flex: 1, height: 14, borderRadius: 7, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
        <div style={{ width: `${(1 - t) * 100}%`, height: "100%", background: COLORS.accent, boxShadow: `0 0 20px ${hexToRgba(COLORS.accent, 0.7)}` }} />
      </div>
      <div style={{ fontSize: 64, fontWeight: 900, color: COLORS.accent, width: 60, textAlign: "center" }}>{left}</div>
    </div>
  );
};

const RENDERERS: Record<string, SceneRenderer> = {
  scene1: Scene1,
  scene2: Scene2,
  scene3: Scene3,
  scene4: Scene4,
  scene5: Scene5,
  scene6: Scene6,
  scene7: Scene7,
  scene8: Scene8,
  scene9: Scene9,
  scene10: Scene10,
};

