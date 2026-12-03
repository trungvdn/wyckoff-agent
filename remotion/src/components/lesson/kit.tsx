import React from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ArrowRight, Check, Smartphone } from "lucide-react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedUICard } from "../AnimatedUICard";
import { Beat } from "../Beat";
import { DarkGridBackground, hexToRgba } from "../DarkGridBackground";
import { TopHeader } from "../TopHeader";
import { LayoutProvider, useLayout } from "../../lib/layout";
import { LessonProps, LessonVideo, SceneRenderer } from "../../lib/lesson";
import { CARD_SHADOW, COLORS, FONT_FAMILY, RADIUS, STYLE, Tone, toneColor } from "../../theme";

/**
 * Bộ dựng cảnh dùng chung cho video khóa Nhập môn (khổ ngang): khung cảnh có tiêu đề, chuỗi nhịp hình theo cụm từ
 * của lời đọc, câu hỏi nhanh có đếm ngược và cảnh đáp án.
 */

type ShellProps = {
  kicker: string;
  /** Tiêu đề, phần trong [ngoặc vuông] tô màu `tone`; xuống dòng bằng \n, mỗi dòng tối đa khoảng 13 ký tự. */
  title: string;
  tone?: Tone;
  titleSize?: number;
  children: React.ReactNode;
};

export const SceneShell: React.FC<ShellProps> = ({ kicker, title, tone = "accent", titleSize = 92, children }) => (
  <AbsoluteFill>
    <DarkGridBackground glowColor={toneColor(tone === "text" ? "accent" : tone)} />
    <TopHeader kicker={kicker} title={title} highlightTone={tone} titleSize={titleSize} />
    {children}
  </AbsoluteFill>
);

/** Vùng thẻ giữ suốt cảnh (không mờ dần), cho cảnh có nhiều thẻ hiện lần lượt. */
export const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { durationInFrames } = useVideoConfig();
  return (
    <Beat from={0} durationInFrames={durationInFrames} holdEnd>
      {children}
    </Beat>
  );
};

/**
 * Cột phải chia đôi: nội dung (thẻ, danh sách) ở trên, hình minh họa (biểu đồ giá, khối lượng, sự kiện) ở dưới.
 * `top` và `bottom` là `Stage` hoặc `Beats` bình thường; mỗi phần nhận vùng stage riêng nên không phải tính tọa độ.
 * Khổ ngang: vùng 910×700 chia 330 / 350; khổ dọc: 936×760 chia theo cùng tỷ lệ. Nội dung trên nên gọn
 * (`RowList compact`, tối đa 3 dòng, hoặc một thẻ), hình dưới dùng `PriceVolumeChart` cao bằng `illustrationHeight()`.
 */
export const SplitStage: React.FC<{ top: React.ReactNode; bottom: React.ReactNode; ratio?: number }> = ({ top, bottom, ratio = 0.47 }) => {
  const layout = useLayout();
  const s = layout.stage;
  const topH = Math.round(s.height * ratio);
  const gap = 20;
  // Tham số `minh_hoa: tat`: bỏ nửa minh họa, nội dung chiếm cả vùng
  if (!STYLE.illustrations) return <>{top}</>;
  return (
    <>
      <LayoutProvider value={{ ...layout, stage: { ...s, height: topH } }}>{top}</LayoutProvider>
      <LayoutProvider value={{ ...layout, stage: { ...s, top: s.top + topH + gap, height: s.height - topH - gap } }}>{bottom}</LayoutProvider>
    </>
  );
};

/** Chiều cao hình minh họa vừa nửa dưới của `SplitStage` (theo khổ đang dựng). */
export const useIllustrationHeight = (ratio = 0.47): number => {
  const { stage } = useLayout();
  return stage.height - Math.round(stage.height * ratio) - 20 - 8;
};

/** Nhịp hình nối tiếp: nhịp i hiện từ `starts[i]` tới nhịp sau; nhịp cuối giữ tới hết cảnh. */
export const Beats: React.FC<{ starts: number[]; frames: number; children: React.ReactNode[] }> = ({ starts, frames, children }) => (
  <>
    {children.map((node, i) => {
      const from = i === 0 ? 0 : starts[i];
      const to = i + 1 < children.length ? starts[i + 1] : frames;
      const last = i === children.length - 1;
      return (
        <Beat key={i} from={from} durationInFrames={Math.max(1, to - from)} holdEnd={last}>
          {node}
        </Beat>
      );
    })}
  </>
);

/** Cột thẻ hàng ngang hiện lần lượt, mỗi thẻ ở frame `at[i]` (tính từ đầu nhịp chứa nó). */
export type RowItem = { icon: LucideIcon; tone?: Tone; label: string; caption?: string; children?: React.ReactNode };

export const RowList: React.FC<{ items: RowItem[]; at: number[]; gap?: number; compact?: boolean }> = ({ items, at, gap = 22, compact = false }) => (
  <div style={{ display: "flex", flexDirection: "column", gap, width: "100%" }}>
    {items.map((x, i) => (
      <AnimatedUICard key={x.label} row compact={compact} delay={at[i] ?? 0} icon={x.icon} iconTone={x.tone ?? "accent"} label={x.label} caption={x.caption} style={compact ? undefined : { padding: "24px 32px" }}>
        {x.children}
      </AnimatedUICard>
    ))}
  </div>
);

/** Nhãn viên thuốc phía trên một hình, ví dụ "Thị trường sơ cấp". */
export const Tag: React.FC<{ text: string; tone?: Tone }> = ({ text, tone = "accent" }) => {
  const color = toneColor(tone);
  return (
    <div
      style={{
        alignSelf: "center",
        padding: "10px 28px",
        borderRadius: 999,
        background: hexToRgba(color, 0.15),
        border: `2px solid ${hexToRgba(color, 0.55)}`,
        color,
        fontSize: 32,
        fontWeight: 900,
        fontFamily: FONT_FAMILY,
        textTransform: "uppercase",
        letterSpacing: 2,
      }}
    >
      {text}
    </div>
  );
};

/** Cột dọc gồm nhãn và hình bên dưới. */
export const Column: React.FC<{ children: React.ReactNode; gap?: number }> = ({ children, gap = 30 }) => (
  <div style={{ display: "flex", flexDirection: "column", gap, width: "100%", alignItems: "stretch" }}>{children}</div>
);

/** Hàng ngang các thẻ chia đều. */
export const Row: React.FC<{ children: React.ReactNode; gap?: number }> = ({ children, gap = 24 }) => (
  <div style={{ display: "flex", gap, width: "100%", alignItems: "stretch" }}>
    {React.Children.map(children, (c) => (
      <div style={{ flex: 1, minWidth: 0, display: "grid" }}>{c}</div>
    ))}
  </div>
);

/** Tạo component bài học từ bảng cảnh. */
export const lessonComponent = (
  number: string,
  renderers: Record<string, SceneRenderer>,
  courseLabel = "Nhập môn chứng khoán",
  /** Logo FinMầm góc trên bên trái (`LessonVideo.brand`). */
  brand = false,
): React.FC<LessonProps> => {
  const C: React.FC<LessonProps> = (props) => <LessonVideo {...props} badge={`${courseLabel} · Bài ${number}`} renderers={renderers} brand={brand} />;
  return C;
};

// ---------- Hai bên trao đổi ----------

export const Flow: React.FC<{
  left: { icon: LucideIcon; label: string; tone?: Tone };
  right: { icon: LucideIcon; label: string; tone?: Tone };
  top: { label: string; tone?: Tone; at?: number };
  bottom?: { label: string; tone?: Tone; at: number };
}> = ({ left, right, top, bottom }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const go = spring({ frame: frame - (top.at ?? 10), fps, config: { damping: 14 } });
  const back = bottom ? spring({ frame: frame - bottom.at, fps, config: { damping: 14 } }) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, width: "100%", fontFamily: FONT_FAMILY }}>
      <AnimatedUICard icon={left.icon} iconTone={left.tone ?? "gain"} label={left.label} width={250} style={{ padding: "36px 18px" }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 34 }}>
        <Arrow progress={go} tone={top.tone ?? "accent"} label={top.label} direction="right" />
        {bottom ? <Arrow progress={back} tone={bottom.tone ?? "gain"} label={bottom.label} direction="left" /> : null}
      </div>
      <AnimatedUICard icon={right.icon} iconTone={right.tone ?? "accent"} label={right.label} width={250} delay={6} style={{ padding: "36px 18px" }} />
    </div>
  );
};

const Arrow: React.FC<{ progress: number; tone: Tone; label: string; direction: "left" | "right" }> = ({ progress, tone, label, direction }) => {
  const color = toneColor(tone);
  const Icon = direction === "right" ? ArrowRight : ArrowLeft;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, opacity: progress }}>
      <div style={{ fontSize: 30, fontWeight: 900, color, textAlign: "center" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", flexDirection: direction === "right" ? "row" : "row-reverse", width: "100%" }}>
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

/** Đường giá minh họa lên xuống, không phải giá thật. */
export const Wiggle: React.FC<{ width?: number; height?: number; tone?: Tone }> = ({ width = 200, height = 80, tone = "accent" }) => {
  const frame = useCurrentFrame();
  const pts = Array.from({ length: 12 }, (_, i) => {
    const y = height / 2 + (height / 3.2) * Math.sin(i * 1.3 + frame / 12) + (height / 8) * Math.sin(i * 2.7);
    return `${(i * width) / 11},${y}`;
  }).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible" }}>
      <polyline points={pts} fill="none" stroke={toneColor(tone)} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

/** Thẻ chữ lớn: một con số hoặc nhãn nổi bật, ví dụ "±7%". */
export const BigStat: React.FC<{ value: string; label: string; tone?: Tone; delay?: number; size?: number }> = ({
  value,
  label,
  tone = "accent",
  delay = 0,
  size = 76,
}) => (
  <AnimatedUICard delay={delay} style={{ padding: "30px 20px", gap: 10 }}>
    <div style={{ fontSize: size, fontWeight: 900, color: toneColor(tone), lineHeight: 1 }}>{value}</div>
    <div style={{ fontSize: 30, fontWeight: 700, color: COLORS.textMuted }}>{label}</div>
  </AnimatedUICard>
);

// ---------- Câu hỏi nhanh ----------

export type QuizOption = { key: string; text: string };

export const QuizList: React.FC<{ options: QuizOption[]; answer: string; appearAt: number[]; revealAt: number | null }> = ({
  options,
  answer,
  appearAt,
  revealAt,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reveal = revealAt === null ? 0 : spring({ frame: frame - revealAt, fps, config: { damping: 14 } });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, width: "100%", fontFamily: FONT_FAMILY }}>
      {options.map((o, i) => {
        const enter = spring({ frame: frame - appearAt[i], fps, config: { damping: 12, stiffness: 130 } });
        const right = o.key === answer;
        const on = right && reveal > 0.5;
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
              border: `3px solid ${right && reveal > 0.05 ? hexToRgba(COLORS.gain, reveal) : COLORS.cardBorder}`,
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
                background: on ? COLORS.gain : hexToRgba(COLORS.accent, 0.15),
                color: on ? COLORS.background : COLORS.accent,
              }}
            >
              {on ? <Check size={42} strokeWidth={3.5} /> : o.key}
            </div>
            <div style={{ fontSize: 38, fontWeight: 700, color: COLORS.text }}>{o.text}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Thanh đếm ngược sau câu hỏi, số lớn 3, 2, 1; trước `from` chỉ giữ chỗ. */
export const Countdown: React.FC<{ from: number; until: number }> = ({ from, until }) => {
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

export type QuizDef = {
  /** Tiêu đề cảnh câu hỏi, ví dụ "Mua cổ phiếu\nnghĩa là [gì]?". */
  question: string;
  options: QuizOption[];
  answer: string;
  /** Tiêu đề cảnh đáp án, ví dụ "[B]: sở hữu\nmột phần". */
  answerTitle: string;
  /** Việc nhỏ trên app: dòng chính và chú thích. */
  task: { value: string; caption: string };
  /** Nhãn thẻ việc nhỏ, mặc định "Việc nhỏ trên app". */
  taskLabel?: string;
  /** Cụm từ mở đầu phần việc nhỏ trong lời đọc cảnh đáp án. */
  taskCue: string;
  /** Cỡ chữ tiêu đề của cả hai cảnh khi câu dài. */
  titleSize?: number;
};

/** Cảnh câu hỏi (A, B, C hiện theo lời đọc, đếm ngược ở khoảng chờ `padAfter`) và cảnh đáp án kèm việc nhỏ trên app. */
export const quizScenes = (q: QuizDef): [SceneRenderer, SceneRenderer] => {
  const Question: SceneRenderer = ({ cue, speechFrames, frames }) => {
    const at = q.options.map((o, i) => cue(o.key, 3 + 3 * i));
    return (
      <SceneShell kicker="Câu hỏi nhanh" title={q.question} titleSize={q.titleSize}>
        <Stage>
          <QuizList options={q.options} answer={q.answer} appearAt={at} revealAt={null} />
          <Countdown from={speechFrames} until={frames} />
        </Stage>
      </SceneShell>
    );
  };
  const Answer: SceneRenderer = ({ frames, cue }) => {
    const task = cue(q.taskCue, 6.5);
    return (
      <SceneShell kicker="Đáp án" title={q.answerTitle} tone="gain" titleSize={q.titleSize}>
        <Beats starts={[0, task]} frames={frames}>
          <QuizList options={q.options} answer={q.answer} appearAt={q.options.map(() => -30)} revealAt={0} />
          <AnimatedUICard icon={Smartphone} label={q.taskLabel ?? "Việc nhỏ trên app"} value={q.task.value} valueTone="accent" valueSize={62} caption={q.task.caption} glowTone="accent" />
        </Beats>
      </SceneShell>
    );
  };
  return [Question, Answer];
};

export type OutroDef = {
  /** Tiêu đề cảnh kết, ví dụ "Gọi tên chỉ là\n[bước đầu]". */
  title: string;
  kicker?: string;
  titleSize?: number;
  /** Ý chính của bài, hiện trước thẻ việc nhỏ. */
  summary: { icon: LucideIcon; label: string; value: string };
  /** `path`: các cụm đường dẫn trên app, sáng lần lượt khi lời đọc nhắc tới (`cue` là cụm từ trong lời đọc). */
  task: { value: string; caption: string; path?: { text: string; cue: string; fallback: number }[] };
  taskLabel?: string;
  /** Cụm từ mở đầu phần việc nhỏ trong lời đọc. */
  taskCue: string;
};

/**
 * Cảnh kết không có câu hỏi, cho bài giới thiệu hoặc bài đơn giản: ý chính của bài rồi việc nhỏ trên app. Bài giải thích
 * khái niệm kỹ thuật phức tạp mới dùng `quizScenes`.
 */
export const outroScene = (o: OutroDef): SceneRenderer => {
  const Outro: SceneRenderer = ({ frames, cue }) => {
    const start = cue(o.taskCue, 4);
    const path = o.task.path;
    return (
      <SceneShell kicker={o.kicker ?? "Ghi nhớ"} title={o.title} tone="gain" titleSize={o.titleSize}>
        <Beats starts={[0, start]} frames={frames}>
          <AnimatedUICard icon={o.summary.icon} iconTone="gain" label={o.summary.label} value={o.summary.value} valueTone="gain" valueSize={64} glowTone="gain" />
          <AnimatedUICard icon={Smartphone} label={o.taskLabel ?? "Việc nhỏ trên app"} value={o.task.value} valueTone="accent" valueSize={62} caption={path ? undefined : o.task.caption} glowTone="accent">
            {/* Frame trong nhịp tính từ lúc thẻ việc nhỏ hiện, nên trừ mốc bắt đầu */}
            {path ? <PathChips steps={path.map((x) => ({ text: x.text, at: cue(x.cue, x.fallback) - start }))} /> : null}
          </AnimatedUICard>
        </Beats>
      </SceneShell>
    );
  };
  return Outro;
};

/** Đường dẫn trên app tách thành cụm, cụm i sáng lên ở frame `at[i]` (tính từ đầu nhịp chứa nó), cụm chưa tới để mờ. */
const PathChips: React.FC<{ steps: { text: string; at: number }[] }> = ({ steps }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 10, marginTop: 14, fontFamily: FONT_FAMILY }}>
      {steps.map((x, i) => {
        const lit = spring({ frame: frame - x.at, fps, config: { damping: 14, stiffness: 140 } });
        return (
          <React.Fragment key={x.text}>
            {i > 0 ? <span style={{ fontSize: 34, fontWeight: 800, color: hexToRgba(COLORS.accent, 0.35 + 0.65 * lit) }}>›</span> : null}
            <span
              style={{
                padding: "8px 18px",
                borderRadius: 12,
                fontSize: 30,
                fontWeight: 800,
                color: lit > 0.5 ? COLORS.text : COLORS.textMuted,
                background: hexToRgba(COLORS.accent, 0.2 * lit),
                border: `2px solid ${hexToRgba(COLORS.accent, 0.15 + 0.75 * lit)}`,
                boxShadow: `0 0 ${24 * lit}px ${hexToRgba(COLORS.accent, 0.35 * lit)}`,
                opacity: interpolate(lit, [0, 1], [0.45, 1]),
                transform: `scale(${interpolate(lit, [0, 0.6, 1], [1, 1.08, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`,
              }}
            >
              {x.text}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
