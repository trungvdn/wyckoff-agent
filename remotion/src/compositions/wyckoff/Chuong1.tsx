import React from "react";
import type { LucideIcon } from "lucide-react";
import {
  Ban,
  ChartColumnBig,
  Coins,
  Eye,
  Hand,
  Hourglass,
  Landmark,
  Layers,
  ListOrdered,
  Repeat,
  Route,
  Search,
  Target,
  BookOpen,
  Brain,
  CircleHelp,
  ChartCandlestick,
  ChartLine,
  ClipboardCheck,
  Cpu,
  Database,
  FileSearch,
  Gavel,
  Lightbulb,
  Percent,
  RefreshCw,
  Scale,
  ShieldX,
  TrendingDown,
  TrendingUp,
  User,
  Users,
  ShieldCheck,
  Tag as TagIcon,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { hexToRgba } from "../../components/DarkGridBackground";
import { BigStat, Beats, Column, Row, RowList, SceneShell, SplitStage, Stage, Tag, lessonComponent, outroScene, quizScenes, useIllustrationHeight } from "../../components/lesson/kit";
import { PriceVolumeChart, barsFromCloses } from "../../components/lesson/chart";
import { VersusComparison } from "../../components/VersusComparison";
import { useLayout } from "../../lib/layout";
import { COLORS, FONT_FAMILY, RADIUS, Tone, toneColor } from "../../theme";

/**
 * Chương 1 khóa Phương pháp Wyckoff (docs/wyckoff/chapter-01-*.md, không commit), cùng khung với khóa Phân tích cơ bản.
 */

const COURSE = "Phương pháp Wyckoff";

/** Chuỗi bước dọc gọn: số thứ tự, icon, tên bước; cả chuỗi hiện mờ từ đầu cảnh, bước i sáng lên ở frame `at[i]`. */
const StepChain: React.FC<{ steps: { icon: LucideIcon; label: string; tone?: Tone }[]; at: number[]; start?: number }> = ({
  steps,
  at,
  start = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", fontFamily: FONT_FAMILY }}>
      {steps.map((s, i) => {
        const enter = spring({ frame: frame - 4 * i, fps, config: { damping: 13, stiffness: 130 } });
        const lit = spring({ frame: frame - (at[i] ?? 0), fps, config: { damping: 14 } });
        const color = toneColor(s.tone ?? "accent");
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              padding: "18px 28px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `2px solid ${lit > 0.05 ? hexToRgba(color, 0.6 * lit) : COLORS.cardBorder}`,
              boxShadow: `0 0 ${36 * lit}px ${hexToRgba(color, 0.25 * lit)}`,
              opacity: interpolate(enter, [0, 0.5], [0, 1], { extrapolateRight: "clamp" }) * interpolate(lit, [0, 1], [0.35, 1]),
              transform: `translateX(${interpolate(enter, [0, 1], [80, 0])}px)`,
            }}
          >
            <div style={{ width: 56, fontSize: 40, fontWeight: 900, color: COLORS.textMuted, textAlign: "center" }}>{start + i}</div>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: hexToRgba(color, 0.15),
              }}
            >
              <Icon size={40} color={color} strokeWidth={2.5} />
            </div>
            <div style={{ fontSize: 42, fontWeight: 800, color: COLORS.text }}>{s.label}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Lưới nhãn thuật ngữ hai cột, hiện mờ từ đầu cảnh, nhãn i sáng lên ở frame `at[i]`. */
const TermGrid: React.FC<{ terms: string[]; at: number[] }> = ({ terms, at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, width: "100%", fontFamily: FONT_FAMILY }}>
      {terms.map((t, i) => {
        const enter = spring({ frame: frame - 3 * i, fps, config: { damping: 12, stiffness: 140 } });
        const lit = spring({ frame: frame - (at[i] ?? 0), fps, config: { damping: 12, stiffness: 140 } });
        return (
          <div
            key={t}
            style={{
              padding: "22px 20px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `2px solid ${hexToRgba(COLORS.accent, 0.45)}`,
              color: COLORS.accent,
              fontSize: 38,
              fontWeight: 900,
              textAlign: "center",
              opacity: interpolate(enter, [0, 0.5], [0, 1], { extrapolateRight: "clamp" }) * interpolate(lit, [0, 1], [0.3, 1]),
              transform: `scale(${interpolate(enter, [0, 1], [0.8, 1]) * interpolate(lit, [0, 0.5, 1], [1, 1.06, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`,
            }}
          >
            {t}
          </div>
        );
      })}
    </div>
  );
};

// ===================== Minh họa biểu đồ chương 1 (số giả định) =====================

/** Nửa phải chia đôi: nội dung ở trên, biểu đồ minh họa ở dưới (chiều cao biểu đồ truyền vào `chart`). */
const Illustrated: React.FC<{ top: React.ReactNode; chart: (h: number) => React.ReactNode }> = ({ top, chart }) => {
  const h = useIllustrationHeight(0.42);
  // Beats tự đặt vị trí trong vùng của nó; danh sách khác cần Stage bao ngoài
  const own = React.isValidElement(top) && top.type === Beats;
  return <SplitStage ratio={0.42} top={own ? top : <Stage>{top}</Stage>} bottom={<Stage>{chart(h)}</Stage>} />;
};

// 1.1: một chu kỳ đủ (giảm, SC, AR, Spring, SOS, LPS, tăng, UT, phân phối)
const BARS_11_CYCLE = barsFromCloses(
  [60, 57, 54, 50, 46, 41, 44, 47, 48.5, 46, 44, 42.5, 44, 46, 47, 45, 43, 42.5, 41.5, 44, 46.5, 50.5, 52, 49.8,
    52, 55, 58, 61, 64, 66, 68, 70, 67.5, 69, 71, 68, 66, 69, 67, 63],
  [],
  0.8,
  { 8: 50, 34: 74.5 },
  { 5: 39.2, 18: 39, 23: 48.9 },
);
// 1.2: hai đáy rồi thủng đáy
const BARS_12_DOUBLE = barsFromCloses(
  [60, 58, 56.5, 55, 53, 51, 49.5, 51, 52.5, 54, 53, 51.5, 50, 49.6, 51, 52, 50.5, 48, 46, 44.5, 43],
  [50, 52, 55, 54, 58, 62, 70, 55, 50, 48, 45, 47, 52, 58, 50, 46, 60, 72, 80, 76, 70],
  0.7,
  {},
  { 6: 48.6, 13: 48.8 },
);
// 1.2: vượt kháng cự rồi quay lại Trading Range
const BARS_12_FAKE = barsFromCloses(
  [46, 48, 49.3, 47.5, 45.5, 44.6, 46, 48.2, 49.4, 48, 46, 45, 46.8, 48.6, 51.5, 52.2, 50.4, 48.5, 46.8, 45.5, 46.5],
  [50, 55, 58, 48, 45, 52, 50, 56, 60, 50, 46, 48, 52, 58, 95, 88, 70, 62, 55, 50, 48],
  0.6,
);
// 1.3: đọc giá trong range (biên độ, vị trí đóng cửa, phản ứng tại hỗ trợ, kháng cự)
const BARS_13_PRICE = barsFromCloses(
  [44, 45.6, 47.2, 46.1, 44.8, 43, 41.2, 43.5, 45, 47.8, 46.5, 45, 43.4, 41.4, 43.8, 45.6, 47, 46],
  [50, 55, 60, 75, 58, 62, 80, 66, 58, 90, 60, 55, 62, 78, 64, 58, 62, 54],
  0.6,
  { 3: 48.6, 9: 48.2 },
  { 6: 40.2, 13: 40.4 },
);
// 1.3: khối lượng rất lớn mà giá gần như đứng yên
const BARS_13_EFFORT = barsFromCloses(
  [40, 41, 42.2, 43, 44.1, 45, 46.2, 47, 47.3, 47.1, 46.4, 45.5, 44.8],
  [40, 44, 48, 45, 50, 52, 55, 58, 150, 70, 62, 58, 55],
  0.6,
  { 8: 48 },
  { 8: 46.8 },
);
// 1.3: phiên giảm mạnh khối lượng lớn sau chuỗi giảm, rồi phản ứng các phiên sau
const BARS_13_CLIMAX = barsFromCloses(
  [60, 58.5, 57.5, 56, 54.8, 53, 51.8, 50.5, 49.2, 48, 44, 46.5, 47.8, 46.6, 47.9, 49],
  [45, 48, 46, 50, 52, 55, 54, 58, 60, 64, 160, 90, 70, 55, 60, 58],
  0.7,
  {},
  { 10: 43.2 },
);
// 1.5: phiên giảm 5%, khối lượng gấp đôi trung bình, đóng cửa gần đáy
const BARS_15_DROP = barsFromCloses(
  [50, 50.6, 51.2, 50.4, 49.8, 50.5, 51.4, 51, 50.2, 50.8, 51.6, 51.1, 50.5, 51.2, 50.9, 51.5, 50.8, 50.3, 50.9, 50.4, 47.9],
  [50, 48, 55, 52, 47, 50, 54, 49, 51, 53, 56, 50, 48, 52, 49, 54, 50, 47, 51, 50, 104],
  0.5,
  { 20: 50.7 },
  { 20: 47.7 },
);
// 1.5: Breakout rồi quay lại vùng Breakout với khối lượng giảm
const BARS_15_RETEST = barsFromCloses(
  [46, 47.5, 48.8, 47.6, 46.5, 47.8, 49.2, 48.4, 47.2, 48.6, 51.2, 52.8, 54.2, 55, 53.8, 52.6, 51.8, 51, 50.6, 51.8],
  [50, 55, 60, 48, 45, 52, 58, 50, 46, 55, 95, 88, 80, 76, 50, 42, 36, 30, 26, 40],
  0.6,
  { 2: 49.6, 6: 49.8 },
  { 18: 50.1 },
);

// ===================== Bài 1.1: Mục đích của khóa học =====================

// Bài giới thiệu khóa học: không đặt câu hỏi cuối, chỉ ghi nhớ ý chính và việc nhỏ trên app
const Outro11 = outroScene({
  title: "Gọi tên chỉ là\n[bước đầu]",
  titleSize: 84,
  summary: { icon: Lightbulb, label: "Mục tiêu khóa học", value: "Tư duy ra quyết định" },
  task: {
    value: "Bấm một nhãn",
    caption: "Phân tích cổ phiếu › tab Phương pháp Wyckoff › thẻ Sự kiện đã nhận diện",
    path: [
      { text: "Phân tích cổ phiếu", cue: "Phân tích", fallback: 7 },
      { text: "tab Phương pháp Wyckoff", cue: "tab", fallback: 8.5 },
      { text: "thẻ Sự kiện đã nhận diện", cue: "thẻ", fallback: 11 },
    ],
  },
  taskCue: "Giờ hãy",
});

export const Bai11 = lessonComponent(
  "1.1",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Trước khi xuống tiền" title={"Gọi đúng tên\nvẫn [lúng túng]?"} titleSize={84}>
        <Beats starts={[0, cue("Vì gọi", 4), cue("Bài đầu tiên", 8)]} frames={frames}>
          <Row>
            <AnimatedUICard icon={TagIcon} label="Đã thuộc" value="Spring" valueTone="accent" valueSize={64} />
            <AnimatedUICard icon={TagIcon} label="Đã thuộc" value="SOS" valueTone="accent" valueSize={64} delay={8} />
          </Row>
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Gọi đúng tên sự kiện" value="Chưa phải quyết định" valueTone="loss" valueSize={70} glowTone="loss" />
          <AnimatedUICard icon={BookOpen} label="Bài 1.1" value="Khóa học nhắm tới đâu" valueTone="gain" valueSize={68} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ cue }) => {
      // Biểu đồ đi trước lời đọc khoảng 12% để UT và vùng Distribution còn trên màn hình ~2 giây trước khi chuyển cảnh
      const fast = (f: number) => Math.round(f * 0.88);
      const [sc, ar, spr, sos, lps, ut, dis] = [cue("Selling", 3), cue("Automatic", 4), cue("Spring", 5), cue("Sign", 6), cue("Last", 7), cue("Upthrust", 8), cue("Distribution", 9)].map(fast);
      return (
        <SceneShell kicker="Sách Wyckoff thường dạy" title={"Các\n[khái niệm]"} titleSize={100}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: TrendingUp, tone: "gain", label: "Tích lũy", caption: "Selling Climax, Automatic Rally, Spring, Sign of Strength, LPS" },
                  { icon: TrendingDown, tone: "loss", label: "Phân phối", caption: "Upthrust, Distribution" },
                ]}
                at={[sc, ut]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                volume={false}
                bars={BARS_11_CYCLE}
                reveal={[[0, 0], [sc, 6], [ar, 9], [spr, 19], [sos, 22], [lps, 24], [ut, 35], [dis, 40]]}
                marks={[
                  { kind: "arrow", bars: [5], dir: "up", label: "SC", tone: "accent", at: sc },
                  { kind: "arrow", bars: [8], dir: "down", label: "AR", tone: "accent", at: ar },
                  { kind: "arrow", bars: [18], dir: "up", label: "Spring", tone: "gain", at: spr },
                  { kind: "arrow", bars: [21], dir: "down", label: "SOS", tone: "gain", at: sos },
                  { kind: "arrow", bars: [23], dir: "up", label: "LPS", tone: "gain", at: lps },
                  { kind: "arrow", bars: [34], dir: "down", label: "UT", tone: "loss", at: ut },
                  { kind: "zone", from: 31, to: 39, label: "Distribution", tone: "loss", at: dis, labelAt: "bottom" },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene3: ({ frames, cue }) => (
      <SceneShell kicker="Phần lớn tài liệu" title={"Dừng ở\n[ba việc]"} titleSize={100}>
        <Beats starts={[0, cue("Những việc", 8)]} frames={frames}>
          <StepChain
            at={[cue("Nhận diện", 2), cue("xác định", 4), cue("phân loại", 5.5)]}
            steps={[
              { icon: ChartCandlestick, label: "Nhận diện mô hình giá" },
              { icon: TagIcon, label: "Xác định sự kiện Wyckoff" },
              { icon: ChartLine, label: "Phân loại giai đoạn thị trường" },
            ]}
          />
          <Row>
            <AnimatedUICard icon={ShieldCheck} iconTone="gain" label="Những việc đó" value="Cần" valueTone="gain" valueSize={90} />
            <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Nhưng" value="Chưa đủ" valueTone="loss" valueSize={90} delay={cue("chưa đủ", 9.5) - cue("Những việc", 8)} glowTone="loss" />
          </Row>
        </Beats>
      </SceneShell>
    ),
    scene4: () => (
      <SceneShell kicker="Khóa học này" title={"Mục tiêu\n[rộng hơn]"} tone="gain" titleSize={96}>
        <Stage>
          <AnimatedUICard
            icon={Brain}
            iconTone="gain"
            label="Xây dựng tư duy"
            value="Ra quyết định đầu tư"
            valueTone="gain"
            valueSize={78}
            caption="Dựa trên phương pháp Wyckoff"
            glowTone="gain"
          />
        </Stage>
      </SceneShell>
    ),
    scene5: ({ frames, cue }) => (
      <SceneShell kicker="Cách dùng quen thuộc" title={"Đọc\n[biểu đồ]"} titleSize={100}>
        <Beats starts={[0, cue("Chuỗi này", 8)]} frames={frames}>
          <StepChain
            at={[cue("Phân tích", 2.5), cue("nhận diện", 4), cue("xác định", 5.5)]}
            steps={[
              { icon: ChartCandlestick, label: "Phân tích biểu đồ giá" },
              { icon: FileSearch, label: "Nhận diện mô hình" },
              { icon: TagIcon, label: "Xác định sự kiện Wyckoff" },
            ]}
          />
          <AnimatedUICard icon={TagIcon} label="Chuỗi này dừng ở" value="Gọi tên sự kiện" valueTone="accent" valueSize={80} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene6: ({ cue }) => (
      <SceneShell kicker="Hệ thống ra quyết định" title={"Từ dữ liệu\nđến [xác suất]"} titleSize={84}>
        <Stage>
          <StepChain
            at={[cue("dữ liệu", 4), cue("phân tích", 5.5), cue("thu thập", 7), cue("xây dựng", 8.5), cue("đánh giá", 10)]}
            steps={[
              { icon: Database, label: "Dữ liệu thị trường" },
              { icon: Scale, label: "Phân tích cung và cầu" },
              { icon: FileSearch, label: "Thu thập bằng chứng" },
              { icon: Lightbulb, label: "Xây dựng giả thuyết" },
              { icon: Percent, label: "Đánh giá xác suất", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Rồi mới hành động" title={"Từ quyết định\nđến [đánh giá lại]"} titleSize={70}>
        <Beats starts={[0, cue("Quyết định không", 9)]} frames={frames}>
          <StepChain
            start={6}
            at={[cue("Ra quyết", 2), cue("quản trị", 3.5), cue("đánh giá", 5.5)]}
            steps={[
              { icon: Gavel, label: "Ra quyết định đầu tư" },
              { icon: Wallet, label: "Quản trị danh mục và rủi ro" },
              { icon: RefreshCw, label: "Đánh giá lại khi có dữ liệu mới" },
            ]}
          />
          <AnimatedUICard icon={RefreshCw} iconTone="gain" label="Quyết định không phải" value="Điểm cuối" valueTone="gain" valueSize={96} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene8: ({ cue }) => (
      <SceneShell kicker="Nền tảng kiến thức" title={"Hệ thống\n[phân tích Wyckoff]"} titleSize={80}>
        <Stage>
          <Column gap={18}>
            <Tag text="Trong trang Phân tích cổ phiếu" />
            <Row>
              <AnimatedUICard icon={ChartLine} label="Đọc" value="Thị trường" valueTone="accent" valueSize={44} delay={cue("đọc", 9)} style={{ padding: "28px 16px" }} />
              <AnimatedUICard icon={ClipboardCheck} label="Đánh giá" value="Kịch bản" valueTone="accent" valueSize={44} delay={cue("đánh giá", 10.5)} style={{ padding: "28px 16px" }} />
              <AnimatedUICard icon={Cpu} iconTone="gain" label="Hỗ trợ" value="Phân bổ vốn" valueTone="gain" valueSize={44} delay={cue("hỗ trợ", 12)} style={{ padding: "28px 16px" }} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene9: Outro11,
  },
  COURSE,
  true,
);

// ===================== Bài 1.2: Vì sao nhận diện mô hình là chưa đủ =====================

const [Q12, A12] = quizScenes({
  question: "Vấn đề thật\ncủa [mô hình]\nkỹ thuật?",
  options: [
    { key: "A", text: "Mô hình kỹ thuật hoàn toàn vô dụng" },
    { key: "B", text: "Chưa thuộc đủ nhiều mô hình" },
    { key: "C", text: "Dùng mô hình như kết luận chắc chắn thay vì giả thuyết" },
  ],
  answer: "C",
  answerTitle: "[C]: mô hình\nlà giả thuyết",
  titleSize: 80,
  task: { value: "Xem thẻ Kịch bản", caption: "Phân tích cổ phiếu › tab Phương pháp Wyckoff › mức Xác nhận, Vô hiệu" },
  taskCue: "Giờ hãy",
});

export const Bai12 = lessonComponent(
  "1.2",
  {
    scene1: ({ frames, cue }) => {
      const [buy, brk, why] = [0, cue("rồi", 2.5), cue("Có thể", 4.5)];
      return (
        <SceneShell kicker="Bạn đã gặp chưa" title={"Hai đáy rồi\n[thủng đáy]?"} titleSize={88}>
          <Illustrated
            top={
              <Beats starts={[buy, brk, why]} frames={frames}>
                <AnimatedUICard row compact icon={ChartCandlestick} label="Thấy mô hình hai đáy" value="Mua vào" valueTone="accent" valueSize={52} />
                <AnimatedUICard row compact icon={TrendingDown} iconTone="loss" label="Vài phiên sau" value="Giá thủng đáy" valueTone="loss" valueSize={52} glowTone="loss" />
                <AnimatedUICard row compact icon={Lightbulb} iconTone="gain" label="Cái sai nằm ở" value="Cách dùng mô hình" valueTone="gain" valueSize={52} glowTone="gain" />
              </Beats>
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_12_DOUBLE}
                reveal={[[0, 0], [30, 15], [brk, 15], [brk + 24, 21]]}
                lines={[{ price: 48.6, label: "Đáy", tone: "loss", at: 20 }]}
                marks={[
                  { kind: "zone", from: 6, to: 14, label: "Hai đáy, mua vào", tone: "accent", at: 24, labelAt: "bottom" },
                  { kind: "arrow", bars: [18], dir: "down", label: "Thủng đáy", tone: "loss", at: brk + 16 },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene2: ({ frames, cue }) => (
      <SceneShell kicker="Câu hỏi quen thuộc" title={"Toàn câu hỏi\n[đoán giá]"} titleSize={88}>
        <Beats starts={[0, cue("Tất cả", 6.5)]} frames={frames}>
          <RowList
            items={[
              { icon: CircleHelp, label: "Đây có phải Spring không?" },
              { icon: CircleHelp, label: "Giá còn tăng nữa không?" },
              { icon: CircleHelp, label: "Khi nào thì bán?" },
            ]}
            at={[cue("đây", 1.5), cue("Giá", 3.5), cue("Khi", 5)]}
          />
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Tất cả đều là" value="Câu hỏi đoán giá" valueTone="loss" valueSize={78} glowTone="loss" />
        </Beats>
      </SceneShell>
    ),
    scene3: ({ frames, cue }) => (
      <SceneShell kicker="Kỹ thuật truyền thống" title={"Mô hình\nrồi [đoán giá]"} titleSize={92}>
        <Beats starts={[0, cue("Thấy", 6)]} frames={frames}>
          <StepChain
            at={[cue("Nhận diện", 2.5), cue("dự đoán", 4), cue("thực hiện", 5)]}
            steps={[
              { icon: FileSearch, label: "Nhận diện mô hình" },
              { icon: ChartLine, label: "Dự đoán giá" },
              { icon: Gavel, label: "Thực hiện giao dịch" },
            ]}
          />
          <Row>
            <AnimatedUICard icon={TrendingUp} iconTone="gain" label="Thấy hai đáy" value="Đoán tăng" valueTone="gain" valueSize={60} />
            <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Thấy vai đầu vai" value="Đoán giảm" valueTone="loss" valueSize={60} delay={cue("vai", 8) - cue("Thấy", 6)} />
          </Row>
        </Beats>
      </SceneShell>
    ),
    scene4: ({ cue }) => {
      const [fail, back] = [cue("Hai", 2.5), cue("Giá", 5)];
      return (
        <SceneShell kicker="Thực tế" title={"Thị trường\n[không giống sách]"} tone="loss" titleSize={80}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: ChartCandlestick, tone: "loss", label: "Hai đáy thất bại", caption: "Áp lực bán còn lớn" },
                  { icon: TrendingDown, tone: "loss", label: "Vượt kháng cự rồi quay lại", caption: "Về Trading Range" },
                ]}
                at={[fail, back]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_12_FAKE}
                reveal={[[0, 0], [back, 14], [back + 40, 21]]}
                lines={[{ price: 50, label: "Kháng cự", tone: "loss", at: back }]}
                marks={[
                  { kind: "arrow", bars: [15], dir: "down", label: "Vượt rồi thất bại", tone: "loss", at: back + 22 },
                  { kind: "zone", from: 0, to: 20, label: "Quay lại Trading Range", tone: "accent", at: back + 44, labelAt: "bottom" },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene5: ({ cue }) => {
      const right = cue("giả", 4.5);
      // Khổ dọc cột hẹp: tên dài chạm vòng VS, nên rút gọn tên và đưa phần còn lại xuống dòng kết quả
      const narrow = useLayout().header.align === "center";
      return (
        <SceneShell kicker="Mô hình vẫn có giá trị" title={"Kết luận hay\n[giả thuyết]?"} titleSize={88}>
          <Stage>
            <VersusComparison
              left={narrow
                ? { title: "Kết luận", verdict: "Dễ sai", tone: "loss", icon: Gavel, score: 0, notes: ["Coi là chắc chắn"] }
                : { title: "Kết luận chắc chắn", verdict: "Dễ sai", tone: "loss", icon: Gavel, score: 0 }}
              right={narrow
                ? { title: "Giả thuyết", verdict: "Đúng cách", tone: "gain", icon: Lightbulb, score: 1, notes: ["Cần kiểm chứng"] }
                : { title: "Giả thuyết cần kiểm chứng", verdict: "Đúng cách", tone: "gain", icon: Lightbulb, score: 1 }}
              leftAt={cue("kết", 2.5)}
              rightAt={right}
              highlightAt={right + 20}
            />
          </Stage>
        </SceneShell>
      );
    },
    scene6: ({ cue }) => (
      <SceneShell kicker="Nhà quản lý danh mục" title={"Hỏi\n[khác hẳn]"} titleSize={100}>
        <Stage>
          <StepChain
            at={[cue("bằng", 2.5), cue("Kịch", 4), cue("Mức", 6)]}
            steps={[
              { icon: FileSearch, label: "Bằng chứng gì?" },
              { icon: Lightbulb, label: "Kịch bản nào mạnh nhất?" },
              { icon: Percent, label: "Tin cậy tới đâu?" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene7: ({ cue }) => (
      <SceneShell kicker="Rồi mới tới" title={"Vốn và\n[điều kiện vô hiệu]"} titleSize={76}>
        <Stage>
          <StepChain
            start={4}
            at={[cue("phân", 1), cue("điều", 4)]}
            steps={[
              { icon: Wallet, label: "Tăng, giảm hay giữ tỷ trọng" },
              { icon: ShieldX, label: "Diễn biến nào chứng minh mình sai", tone: "loss" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene8: ({ cue }) => {
      const right = cue("Người", 3.5, 1);
      return (
        <SceneShell kicker="Hai cách tiếp cận" title={"Một đáp án\nhay [nhiều giả thuyết]"} titleSize={76}>
          <Stage>
            <VersusComparison
              left={{ title: "Người mới", verdict: "Một câu trả lời", tone: "loss", icon: User, score: 0, notes: ["Giá tăng hay giảm?"] }}
              right={{ title: "Người có kinh nghiệm", verdict: "Nhiều giả thuyết", tone: "gain", icon: Users, score: 1, notes: ["Cân bằng chứng từng cái", "Sẵn phương án hành động"] }}
              leftAt={0}
              rightAt={right}
              highlightAt={cue("chuẩn", 7)}
            />
          </Stage>
        </SceneShell>
      );
    },
    scene9: Q12,
    scene10: A12,
  },
  COURSE,
  true,
);

// ===================== Bài 1.3: Giá, khối lượng và thời gian là bằng chứng =====================

const [Q13, A13] = quizScenes({
  question: "Nến giảm mạnh,\n[khối lượng lớn]\nnghĩa là gì?",
  options: [
    { key: "A", text: "Còn tùy vị trí, bối cảnh và các phiên sau" },
    { key: "B", text: "Chắc chắn là phân phối" },
    { key: "C", text: "Chắc chắn là cao trào bán" },
  ],
  answer: "A",
  answerTitle: "[A]: còn tùy\nbối cảnh",
  titleSize: 76,
  task: { value: "Tìm phiên khối lượng lớn", caption: "Phân tích cổ phiếu › tab Phương pháp Wyckoff › Biểu đồ giá & khối lượng: giá đóng cửa ở đâu?" },
  taskCue: "Giờ hãy",
});

export const Bai13 = lessonComponent(
  "1.3",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Cùng một cây nến" title={"Ai [đúng]?"} titleSize={110}>
        <Beats starts={[0, cue("có", 2.5), cue("Còn", 6)]} frames={frames}>
          <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Một phiên" value="Nến giảm mạnh" valueTone="loss" valueSize={76} glowTone="loss" />
          <Row>
            <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Người A" value="Hoảng sợ bán" valueTone="loss" valueSize={50} />
            <AnimatedUICard icon={Eye} iconTone="gain" label="Người B" value="Thấy cơ hội" valueTone="gain" valueSize={50} delay={cue("có", 3.5, 1) - cue("có", 2.5)} />
          </Row>
          <AnimatedUICard icon={FileSearch} iconTone="gain" label="Còn tùy" value="Bằng chứng đi kèm" valueTone="gain" valueSize={72} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ frames, cue }) => (
      <SceneShell kicker="Câu hỏi của Wyckoff" title={"Thị trường\nđang [nói gì]?"} titleSize={88}>
        <Beats starts={[0, cue("Wyckoff", 2.5)]} frames={frames}>
          <AnimatedUICard icon={CircleHelp} iconTone="loss" label="Thay vì hỏi" value="Giá sẽ đi về đâu?" valueTone="loss" valueSize={68} strikeAt={45} />
          <Row>
            <AnimatedUICard icon={ChartCandlestick} label="Bằng chứng" value="Giá" valueTone="accent" valueSize={56} delay={cue("giá,", 5) - cue("Wyckoff", 2.5)} style={{ padding: "28px 16px" }} />
            <AnimatedUICard icon={ChartColumnBig} label="Bằng chứng" value="Khối lượng" valueTone="accent" valueSize={50} delay={cue("khối", 5.6) - cue("Wyckoff", 2.5)} style={{ padding: "28px 16px" }} />
            <AnimatedUICard icon={Hourglass} label="Bằng chứng" value="Thời gian" valueTone="accent" valueSize={50} delay={cue("thời", 6.3) - cue("Wyckoff", 2.5)} style={{ padding: "28px 16px" }} />
          </Row>
        </Beats>
      </SceneShell>
    ),
    scene3: ({ cue }) => {
      const [range, close, react] = [cue("biên", 1.5), cue("vị", 3), cue("phản", 4.5)];
      return (
        <SceneShell kicker="Bằng chứng thứ nhất" title={"Đọc\n[giá]"} titleSize={110}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: ChartCandlestick, label: "Biên độ dao động" },
                  { icon: Target, label: "Vị trí đóng cửa của nến" },
                  { icon: Layers, label: "Phản ứng tại hỗ trợ, kháng cự" },
                ]}
                at={[range, close, react]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_13_PRICE}
                reveal={[[0, 0], [range, 18]]}
                lines={[
                  { price: 48.7, label: "Kháng cự", tone: "loss", at: react },
                  { price: 40.1, label: "Hỗ trợ", tone: "gain", at: react },
                ]}
                marks={[
                  { kind: "arrow", bars: [9], dir: "down", label: "Biên độ rộng", tone: "accent", at: range + 6 },
                  { kind: "arrow", bars: [3], dir: "down", label: "Đóng cửa gần đáy nến", tone: "loss", at: close },
                  { kind: "arrow", bars: [6, 13], dir: "up", label: "Bật lại tại hỗ trợ", tone: "gain", at: react + 8 },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene4: ({ frames, cue }) => {
      const [part, alone, result] = [0, cue("Nhưng", 3), cue("Phải", 6)];
      return (
        <SceneShell kicker="Bằng chứng thứ hai" title={"Đọc\n[khối lượng]"} titleSize={100}>
          <Illustrated
            top={
              <Beats starts={[part, alone, result]} frames={frames}>
                <AnimatedUICard row compact icon={ChartColumnBig} label="Khối lượng cho biết" value="Mức độ tham gia" valueTone="accent" valueSize={52} />
                <AnimatedUICard row compact icon={Ban} iconTone="loss" label="Tự nó" value="Chưa nói ai thắng" valueTone="loss" valueSize={52} glowTone="loss" />
                <AnimatedUICard row compact icon={Scale} iconTone="gain" label="Phải đặt cạnh" value="Kết quả giá" valueTone="gain" valueSize={52} glowTone="gain" />
              </Beats>
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_13_EFFORT}
                reveal={[[0, 0], [30, 9], [result, 9], [result + 24, 13]]}
                marks={[
                  { kind: "volume", bars: [8], label: "KL rất lớn", tone: "accent", at: 24 },
                  { kind: "arrow", bars: [8], dir: "down", label: "Giá gần như đứng yên", tone: "loss", at: result },
                  { kind: "zone", from: 9, to: 12, label: "Phiên sau", tone: "accent", at: result + 20, labelAt: "bottom" },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene5: ({ cue }) => {
      const [tr, test] = [cue("Trading", 3), cue("kiểm", 7.5)];
      return (
        <SceneShell kicker="Bằng chứng thứ ba" title={"Đọc\n[thời gian]"} titleSize={100}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: Hourglass, label: "Trading Range kéo dài", caption: "Có thể là tích lũy hoặc phân phối" },
                  { icon: Layers, tone: "gain", label: "Kiểm tra hỗ trợ nhiều lần, không giảm sâu", caption: "Nguồn cung có thể đang yếu đi" },
                ]}
                at={[tr, test]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_14_RANGE}
                reveal={[[0, 0], [tr, 4], [tr + 70, 26]]}
                lines={[{ price: 40.5, label: "Hỗ trợ", tone: "gain", at: test }]}
                marks={[
                  { kind: "zone", from: 0, to: 25, label: "Trading Range kéo dài", tone: "accent", at: tr + 40 },
                  { kind: "arrow", bars: [4, 13, 21], dir: "up", label: "Không giảm sâu", tone: "gain", at: test + 6 },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene6: ({ cue }) => {
      const [pos, trend, react] = [cue("vị", 4.5), cue("bối", 6), cue("phản", 7.5)];
      return (
        <SceneShell kicker="Cùng một phiên" title={"Khác bối cảnh,\n[khác nghĩa]"} titleSize={80}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: Target, label: "Vị trí xuất hiện" },
                  { icon: ChartLine, label: "Bối cảnh xu hướng" },
                  { icon: Eye, label: "Phản ứng những phiên sau" },
                ]}
                at={[pos, trend, react]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_13_CLIMAX}
                reveal={[[0, 0], [40, 11], [react, 11], [react + 24, 16]]}
                marks={[
                  { kind: "volume", bars: [10], label: "KL lớn", tone: "accent", at: 30 },
                  { kind: "arrow", bars: [10], dir: "down", label: "Giảm mạnh", tone: "loss", at: pos },
                  { kind: "zone", from: 0, to: 9, label: "Sau chuỗi giảm", tone: "loss", at: trend },
                  { kind: "zone", from: 11, to: 15, label: "Phiên sau", tone: "accent", at: react + 10 },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Ghép lại" title={"Bối cảnh\n[quyết định]"} titleSize={92}>
        <Beats starts={[0, cue("Còn", 5)]} frames={frames}>
          <TermGrid terms={["Giá", "Khối lượng", "Thời gian", "Đều là bằng chứng"]} at={[cue("giá", 1), cue("khối", 2.5), cue("thời", 4), cue("thời", 4)]} />
          <AnimatedUICard icon={Brain} iconTone="gain" label="Bối cảnh quyết định" value="Cách đọc bằng chứng" valueTone="gain" valueSize={70} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene8: ({ frames, cue }) => (
      <SceneShell kicker="Không yếu tố nào" title={"Tự nó\n[chắc chắn]"} tone="loss" titleSize={96}>
        <Beats starts={[0, cue("Mỗi", 3.5)]} frames={frames}>
          <AnimatedUICard icon={Ban} iconTone="loss" label="Một yếu tố đơn lẻ" value="Sự chắc chắn" valueTone="loss" valueSize={80} strikeAt={40} />
          <AnimatedUICard icon={RefreshCw} iconTone="gain" label="Mỗi quan sát mới" value="Cập nhật độ tin cậy" valueTone="gain" valueSize={70} caption="Tăng hoặc giảm, không phải đúng sai tuyệt đối" glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene9: Q13,
    scene10: A13,
  },
  COURSE,
  true,
);

// ===================== Bài 1.4: Phía sau giá: cung cầu và dòng vốn lớn =====================

// Nến minh họa bài 1.4 (số giả định): đi ngang rồi tăng gấp đôi; tăng mạnh rồi khối lượng lớn ở vùng cao, vượt kháng
// cự thất bại; đi ngang, kiểm tra hỗ trợ với khối lượng thấp.
const BARS_14_SIDEWAYS = barsFromCloses(
  [32, 31.2, 32.4, 33.2, 31.8, 30.9, 32, 33.4, 32.6, 31.4, 30.8, 31.9, 33, 32.2, 31.1, 31.6, 32.8, 31.9,
    34.5, 37, 39.8, 42.5, 45.2, 48.6, 51.4, 54, 57.2, 59.8, 62.4, 64.8],
  [40, 35, 38, 42, 36, 30, 34, 40, 33, 31, 29, 35, 38, 32, 30, 31, 36, 33, 70, 78, 82, 85, 90, 88, 92, 86, 95, 90, 88, 84],
  0.7,
);
const BARS_14_TOP = barsFromCloses(
  [50, 51.2, 52.5, 52, 54, 55.6, 55, 57, 58.8, 60.5, 60, 62.5, 64.5, 67,
    70, 68.6, 70.4, 69, 70.8, 69.2, 68, 70.6, 69.4, 67.8, 70.2, 68.4],
  [45, 48, 50, 42, 55, 58, 46, 60, 62, 65, 52, 70, 75, 85, 120, 110, 125, 105, 135, 115, 100, 130, 118, 108, 128, 112],
  0.8,
  { 18: 74.6, 21: 74.2, 24: 74.4 },
);
const BARS_14_RANGE = barsFromCloses(
  [46, 44.5, 43, 42, 41.2, 42.5, 44, 45.5, 47, 46, 44.5, 42.8, 41.5, 41.4, 43, 45, 46.8, 47.5, 46, 44, 42.5, 41.6, 42.8, 44.5, 46.2, 47.4],
  [70, 65, 62, 50, 18, 55, 60, 72, 68, 58, 55, 45, 35, 16, 52, 60, 66, 70, 58, 50, 42, 14, 50, 58, 64, 68],
  0.6,
  {},
  { 4: 40.7, 13: 40.8, 21: 40.9 },
);

const [Q14, A14] = quizScenes({
  question: "Composite Man\nlà [gì]?",
  options: [
    { key: "A", text: "Một quỹ lớn đang điều khiển thị trường" },
    { key: "B", text: "Mô hình tư duy về hành vi chung của dòng vốn lớn" },
    { key: "C", text: "Tên một chỉ báo kỹ thuật" },
  ],
  answer: "B",
  answerTitle: "[B]: một\nmô hình tư duy",
  titleSize: 80,
  task: { value: "Xem thẻ Giai đoạn", caption: "Phân tích cổ phiếu › tab Phương pháp Wyckoff › thẻ Giai đoạn của mã đó" },
  taskCue: "Giờ hãy",
});

export const Bai14 = lessonComponent(
  "1.4",
  {
    scene1: ({ frames, cue }) => {
      const h = useIllustrationHeight(0.42);
      const rally = cue("rồi", 3.5);
      return (
        <SceneShell kicker="Bán vì chán" title={"Đi ngang\n[cả năm]"} titleSize={100}>
          <SplitStage
            ratio={0.42}
            top={
              <Beats starts={[0, rally, cue("Đi", 5.5, 1)]} frames={frames}>
                <AnimatedUICard row compact icon={Hourglass} label="Cổ phiếu đi ngang" value="Chán, bán đi" valueTone="loss" valueSize={52} />
                <AnimatedUICard row compact icon={TrendingUp} iconTone="gain" label="Sau khi bán" value="Tăng gấp đôi" valueTone="gain" valueSize={52} glowTone="gain" />
                <AnimatedUICard row compact icon={Eye} label="Đi ngang chưa chắc là yếu" value="Phía sau giá" valueTone="accent" valueSize={52} glowTone="accent" />
              </Beats>
            }
            bottom={
              <Stage>
                <PriceVolumeChart
                  height={h}
                  bars={BARS_14_SIDEWAYS}
                  reveal={[[0, 0], [36, 18], [rally, 18], [rally + 36, 30]]}
                  marks={[
                    { kind: "arrow", bars: [17], dir: "down", label: "Bán vì chán", tone: "loss", at: cue("chán", 1.5) },
                    { kind: "zone", from: 18, to: 29, label: "Tăng gấp đôi", tone: "gain", at: cue("tăng", 4.5) },
                  ]}
                />
              </Stage>
            }
          />
        </SceneShell>
      );
    },
    scene2: ({ cue }) => {
      const right = cue("Wyckoff", 3);
      return (
        <SceneShell kicker="Hai cách nhìn giá" title={"Giá tăng\nlà [có lãi]?"} titleSize={92}>
          <Stage>
            <VersusComparison
              left={{ title: "Người mới", verdict: "Giá tăng là lãi", tone: "loss", icon: User, score: 0 }}
              right={{ title: "Wyckoff", verdict: "Nhìn phía sau", tone: "gain", icon: Eye, score: 1, notes: ["Hình thành vị thế", "Dòng thanh khoản"] }}
              leftAt={0}
              rightAt={right}
              highlightAt={right + 25}
            />
          </Stage>
        </SceneShell>
      );
    },
    scene3: ({ cue }) => (
      <SceneShell kicker="Chuỗi đầy đủ" title={"Giá đến\n[sau cùng]"} titleSize={96}>
        <Stage>
          <StepChain
            at={[cue("thanh", 2), cue("xây", 3.5), cue("tích", 5), cue("cán", 6.5), cue("biến", 8.5)]}
            steps={[
              { icon: Coins, label: "Thanh khoản và nguồn cung" },
              { icon: Layers, label: "Xây dựng vị thế" },
              { icon: Repeat, label: "Tích lũy hoặc phân phối" },
              { icon: Scale, label: "Cán cân cung cầu thay đổi" },
              { icon: ChartLine, label: "Biến động giá", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => {
      const h = useIllustrationHeight(0.42);
      const [vol, fail, supply] = [cue("khối", 3), cue("liên", 5.5), cue("nguồn", 8)];
      return (
        <SceneShell kicker="Tăng mạnh" title={"Chưa chắc\n[khỏe]"} tone="loss" titleSize={100}>
          <SplitStage
            ratio={0.42}
            top={
              <Stage>
                <RowList
                  compact
                  gap={12}
                  items={[
                    { icon: ChartColumnBig, tone: "loss", label: "Khối lượng lớn ở vùng cao" },
                    { icon: Ban, tone: "loss", label: "Liên tục thất bại khi vượt kháng cự" },
                    { icon: TriangleAlert, tone: "loss", label: "Nguồn cung có thể đang tăng" },
                  ]}
                  at={[vol, fail, supply]}
                />
              </Stage>
            }
            bottom={
              <Stage>
                <PriceVolumeChart
                  height={h}
                  bars={BARS_14_TOP}
                  reveal={[[0, 0], [vol, 26]]}
                  lines={[{ price: 72.5, label: "Kháng cự", tone: "loss", at: fail }]}
                  marks={[
                    { kind: "volume", bars: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25], label: "KL lớn ở vùng cao", tone: "accent", at: vol },
                    { kind: "arrow", bars: [18, 21, 24], dir: "down", label: "Vượt thất bại", tone: "loss", at: fail + 8 },
                    { kind: "zone", from: 14, to: 25, label: "Cung có thể tăng", tone: "loss", at: supply, labelAt: "bottom" },
                  ]}
                />
              </Stage>
            }
          />
        </SceneShell>
      );
    },
    scene5: ({ cue }) => {
      const h = useIllustrationHeight(0.42);
      const [test, hold, absorb] = [cue("kiểm", 3), cue("giá", 5.5), cue("cung", 7.5)];
      return (
        <SceneShell kicker="Đi ngang lâu" title={"Chưa chắc\n[yếu]"} tone="gain" titleSize={100}>
          <SplitStage
            ratio={0.42}
            top={
              <Stage>
                <RowList
                  compact
                  gap={12}
                  items={[
                    { icon: Layers, tone: "gain", label: "Kiểm tra hỗ trợ, khối lượng thấp" },
                    { icon: ShieldCheck, tone: "gain", label: "Giá giữ được cấu trúc" },
                    { icon: RefreshCw, tone: "gain", label: "Cung có thể đang được hấp thụ" },
                  ]}
                  at={[test, hold, absorb]}
                />
              </Stage>
            }
            bottom={
              <Stage>
                <PriceVolumeChart
                  height={h}
                  bars={BARS_14_RANGE}
                  reveal={[[0, 0], [test, 26]]}
                  lines={[{ price: 40.5, label: "Hỗ trợ", tone: "gain", at: test }]}
                  marks={[
                    { kind: "arrow", bars: [4, 13, 21], dir: "up", tone: "gain", at: test + 6 },
                    { kind: "volume", bars: [4, 13, 21], label: "KL thấp khi kiểm tra", tone: "gain", at: test + 6 },
                    { kind: "zone", from: 0, to: 25, label: "Giữ cấu trúc, cung được hấp thụ", tone: "gain", at: hold },
                  ]}
                />
              </Stage>
            }
          />
        </SceneShell>
      );
    },
    scene6: ({ frames, cue }) => (
      <SceneShell kicker="Ai đứng sau" title={"Dòng vốn\n[lớn]"} titleSize={110}>
        <Beats starts={[0, cue("Mỗi", 7)]} frames={frames}>
          <TermGrid
            terms={["Quỹ đầu tư", "Bảo hiểm", "Quỹ hoán đổi", "Tự doanh", "Ngân hàng", "Tổ chức khác"]}
            at={[cue("Quỹ", 2.5), cue("công", 3.5), cue("quỹ", 4.5, 1), cue("tự", 5.5), cue("ngân", 6), cue("ngân", 6.3)]}
          />
          <AnimatedUICard icon={Landmark} label="Mỗi bên một" value="Mục tiêu, quy mô vốn" valueTone="accent" valueSize={66} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Wyckoff gộp họ lại" title={"Composite\n[Man]"} titleSize={100}>
        <Beats starts={[0, cue("Đây", 4.5)]} frames={frames}>
          <AnimatedUICard icon={Brain} label="Một mô hình tư duy" value="Composite Man" valueTone="accent" valueSize={80} glowTone="accent" />
          <Row>
            <AnimatedUICard icon={Ban} iconTone="loss" label="Không phải" value="Thế lực thao túng" valueTone="loss" valueSize={46} strikeAt={25} style={{ padding: "32px 18px" }} />
            <AnimatedUICard icon={CircleHelp} iconTone="gain" label="Mà là" value="Cách đặt câu hỏi" valueTone="gain" valueSize={46} delay={cue("mà", 7) - cue("Đây", 4.5)} glowTone="gain" style={{ padding: "32px 18px" }} />
          </Row>
        </Beats>
      </SceneShell>
    ),
    scene8: ({ cue }) => (
      <SceneShell kicker="Đặt đúng câu hỏi" title={"Dòng vốn\n[đang làm gì]?"} titleSize={88}>
        <Stage>
          <RowList
            items={[
              { icon: CircleHelp, label: "Dòng vốn lớn có đang tích lũy?" },
              { icon: CircleHelp, label: "Cung đang được hấp thụ hay tăng lên?" },
              { icon: CircleHelp, label: "Dấu hiệu phân phối ở vùng giá cao?" },
            ]}
            at={[cue("dòng", 1.5), cue("Nguồn", 4), cue("Có", 6.5, 1)]}
          />
        </Stage>
      </SceneShell>
    ),
    scene9: Q14,
    scene10: A14,
  },
  COURSE,
  true,
);

// ===================== Bài 1.5: Tư duy theo bằng chứng và xác suất =====================

const [Q15, A15] = quizScenes({
  question: "Cấp độ cao nhất\nhỏi [gì]?",
  options: [
    { key: "A", text: "Bằng chứng nào sẽ chứng minh mình sai" },
    { key: "B", text: "Đây có phải Spring không" },
    { key: "C", text: "Giá sẽ tăng bao nhiêu" },
  ],
  answer: "A",
  answerTitle: "[A]: tìm\nbằng chứng bác bỏ",
  titleSize: 76,
  task: { value: "Hỏi Agent", caption: "Phân tích cổ phiếu › tab Phương pháp Wyckoff › \"Bằng chứng nào có thể bác bỏ giai đoạn hiện tại?\"" },
  taskCue: "Giờ hãy",
});

export const Bai15 = lessonComponent(
  "1.5",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Bạn có chắc" title={"Chắc chắn\n[sẽ tăng]?"} titleSize={96}>
        <Beats starts={[0, cue("Người", 2.5), cue("Họ", 5)]} frames={frames}>
          <AnimatedUICard icon={TrendingUp} label="Nhận định" value="Chắc chắn tăng" valueTone="accent" valueSize={76} />
          <AnimatedUICard icon={Ban} iconTone="loss" label="Người chuyên nghiệp" value="Hiếm khi nói chắc" valueTone="loss" valueSize={68} />
          <AnimatedUICard icon={Percent} iconTone="gain" label="Họ nói theo" value="Xác suất" valueTone="gain" valueSize={92} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ frames, cue }) => (
      <SceneShell kicker="Khi giá giảm mạnh" title={"Mới là\n[giả thuyết]"} titleSize={100}>
        <Beats starts={[0, cue("Tất", 7)]} frames={frames}>
          <TermGrid terms={["Bị phân phối", "Tổ chức đang bán", "Chỉ là điều chỉnh", "Nhận định khác"]} at={[cue("phân", 3.5), cue("tổ", 4.8), cue("chỉ", 6), cue("chỉ", 6.3)]} />
          <AnimatedUICard icon={Lightbulb} iconTone="gain" label="Tất cả" value="Chưa phải kết luận" valueTone="gain" valueSize={70} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene3: ({ cue }) => (
      <SceneShell kicker="Mỗi quan sát" title={"Ba\n[câu hỏi]"} titleSize={110}>
        <Stage>
          <StepChain
            at={[cue("Điều", 2), cue("Tại", 4), cue("dựa", 6)]}
            steps={[
              { icon: FileSearch, label: "Điều gì đã xảy ra?" },
              { icon: Lightbulb, label: "Tại sao có thể xảy ra?" },
              { icon: Gavel, label: "Mình làm gì?", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => {
      const [price, vol, close] = [cue("giá", 2), cue("khối", 3.5), cue("đóng", 5.5)];
      return (
        <SceneShell kicker="Bước một" title={"Chỉ ghi\n[dữ kiện]"} titleSize={100}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: TrendingDown, tone: "loss", label: "Giá giảm 5% trong phiên" },
                  { icon: ChartColumnBig, label: "Khối lượng gấp đôi TB 20 phiên" },
                  { icon: Target, tone: "loss", label: "Đóng cửa gần mức thấp nhất" },
                ]}
                at={[price, vol, close]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_15_DROP}
                reveal={[[0, 0], [price - 6, 20], [price, 21]]}
                marks={[
                  { kind: "arrow", bars: [20], dir: "down", label: "−5%", tone: "loss", at: price },
                  { kind: "volume", bars: [20], label: "KL ×2 TB 20 phiên", tone: "accent", at: vol },
                  { kind: "arrow", bars: [20], dir: "up", label: "Đóng cửa gần đáy", tone: "loss", at: close },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene5: ({ cue }) => (
      <SceneShell kicker="Thị trường là xác suất" title={"Sau\n[Breakout]"} titleSize={100}>
        <Stage>
          <Column gap={18}>
            <Tag text="Số minh họa, không phải dự báo" />
            <Row>
              <BigStat value="65%" label="A: tiếp tục tăng" tone="gain" delay={cue("tiếp", 3.5)} size={72} />
              <BigStat value="25%" label="B: về Trading Range" delay={cue("quay", 5.5)} size={72} />
              <BigStat value="10%" label="C: thất bại" tone="loss" delay={cue("thất", 7.5)} size={72} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene6: ({ frames, cue }) => {
      const [back, b, keep] = [cue("quay", 1.5), cue("giả", 4), cue("Không", 6)];
      return (
        <SceneShell kicker="Dữ liệu mới đến" title={"Thì\n[cập nhật]"} titleSize={110}>
          <Illustrated
            top={
              <Beats starts={[0, keep]} frames={frames}>
                <AnimatedUICard row compact icon={RefreshCw} iconTone="gain" label="Về vùng Breakout, khối lượng giảm" value="Giả thuyết B mạnh lên" valueTone="gain" valueSize={48} glowTone="gain" />
                <AnimatedUICard row compact icon={ShieldX} iconTone="loss" label="Không ai" value="Bảo vệ dự đoán cũ" valueTone="loss" valueSize={48} strikeAt={30} />
              </Beats>
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_15_RETEST}
                reveal={[[0, 0], [24, 14], [back, 14], [back + 40, 20]]}
                lines={[{ price: 49.9, label: "Vùng Breakout", tone: "accent", at: 10 }]}
                marks={[
                  { kind: "zone", from: 10, to: 13, label: "Breakout", tone: "gain", at: 16 },
                  { kind: "volume", bars: [14, 15, 16, 17, 18], label: "Khối lượng giảm", tone: "accent", at: back + 30 },
                  { kind: "arrow", bars: [18], dir: "up", label: "Về vùng Breakout", tone: "gain", at: b },
                ]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene7: ({ cue }) => (
      <SceneShell kicker="Câu hỏi lên cấp" title={"Ba\n[cấp độ]"} titleSize={110}>
        <Stage>
          <StepChain
            at={[cue("Cấp", 2), cue("Cấp", 4.5, 1), cue("Cấp", 7.5, 2)]}
            steps={[
              { icon: Search, label: "Đây có phải Spring?" },
              { icon: FileSearch, label: "Bằng chứng nào ủng hộ?" },
              { icon: ShieldX, label: "Bằng chứng nào chứng minh mình sai?", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene8: ({ frames, cue }) => (
      <SceneShell kicker="Thay đổi quan trọng nhất" title={"Tìm bằng chứng\n[bác bỏ]"} titleSize={80}>
        <Beats starts={[0, cue("Điều", 4.5)]} frames={frames}>
          <AnimatedUICard icon={Search} iconTone="gain" label="Chủ động tìm" value="Bằng chứng bác bỏ mình" valueTone="gain" valueSize={64} glowTone="gain" />
          <AnimatedUICard icon={Target} label="Quan trọng không phải luôn đúng" value="Sớm nhận ra khi sai" valueTone="accent" valueSize={68} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene9: Q15,
    scene10: A15,
  },
  COURSE,
  true,
);

// ===================== Bài 1.6: Khung ra quyết định đầu tư =====================

const [Q16, A16] = quizScenes({
  question: "Độ tin cậy cao\nnghĩa là [gì]?",
  options: [
    { key: "A", text: "Kịch bản chắc chắn xảy ra" },
    { key: "B", text: "Nên dồn hết vốn vào" },
    { key: "C", text: "Bằng chứng ủng hộ mạnh, chưa phải xác suất chính xác" },
  ],
  answer: "C",
  answerTitle: "[C]: cần\nkiểm định",
  titleSize: 80,
  task: { value: "Đặt Quy tắc bán", caption: "Đầu tư giả lập › tab Đặt lệnh › Quy tắc bán cho mã đang giữ" },
  taskCue: "Giờ hãy",
});

export const Bai16 = lessonComponent(
  "1.6",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Thua lỗ đến từ đâu" title={"Mua trước,\n[nghĩ sau]"} tone="loss" titleSize={92}>
        <Beats starts={[0, cue("Khung", 3.5)]} frames={frames}>
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Phần lớn thua lỗ" value="Mua trước, nghĩ sau" valueTone="loss" valueSize={68} glowTone="loss" />
          <AnimatedUICard icon={Repeat} iconTone="gain" label="Khung ra quyết định" value="Đảo ngược thứ tự" valueTone="gain" valueSize={72} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ cue }) => {
      const [data, sr, ev] = [cue("Một,", 2.5), cue("hỗ", 4.5), cue("Hai,", 6)];
      return (
        <SceneShell kicker="Khung tám bước" title={"Dữ liệu và\n[bằng chứng]"} titleSize={84}>
          <Illustrated
            top={
              <RowList
                compact
                gap={12}
                items={[
                  { icon: Database, label: "1. Dữ liệu thị trường", caption: "Giá, khối lượng, hỗ trợ, kháng cự" },
                  { icon: FileSearch, label: "2. Trích xuất bằng chứng", caption: "Tách điều quan sát với điều suy ra" },
                ]}
                at={[data, ev]}
              />
            }
            chart={(h) => (
              <PriceVolumeChart
                height={h}
                bars={BARS_13_PRICE}
                reveal={[[0, 0], [data, 2], [data + 50, 18]]}
                lines={[
                  { price: 48.7, label: "Kháng cự", tone: "loss", at: sr },
                  { price: 40.1, label: "Hỗ trợ", tone: "gain", at: sr },
                ]}
                marks={[{ kind: "arrow", bars: [6, 13], dir: "up", label: "Quan sát: giữ hỗ trợ", tone: "gain", at: ev + 10 }]}
              />
            )}
          />
        </SceneShell>
      );
    },
    scene3: ({ cue }) => (
      <SceneShell kicker="Khung tám bước" title={"Giả thuyết và\n[độ tin cậy]"} titleSize={80}>
        <Stage>
          <StepChain
            start={3}
            at={[cue("Ba,", 0.5), cue("Bốn,", 4.5)]}
            steps={[
              { icon: Lightbulb, label: "Cập nhật giả thuyết" },
              { icon: Percent, label: "Đánh giá độ tin cậy" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => (
      <SceneShell kicker="Khung tám bước" title={"Phân bổ và\n[rủi ro]"} titleSize={92}>
        <Stage>
          <StepChain
            start={5}
            at={[cue("Năm,", 0.5), cue("Sáu,", 4)]}
            steps={[
              { icon: Wallet, label: "Phân bổ danh mục" },
              { icon: ShieldCheck, label: "Quản trị rủi ro" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene5: ({ cue }) => (
      <SceneShell kicker="Khung tám bước" title={"Quyết định,\n[đánh giá lại]"} titleSize={80}>
        <Stage>
          <StepChain
            start={7}
            at={[cue("Bảy,", 0.5), cue("Tám,", 6)]}
            steps={[
              { icon: Gavel, label: "Quyết định đầu tư" },
              { icon: RefreshCw, label: "Đánh giá lại", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene6: ({ frames, cue }) => (
      <SceneShell kicker="Lưu ý bước bốn" title={"Tin cậy ≠\n[xác suất]"} titleSize={96}>
        <Beats starts={[0, cue("Muốn", 3.5)]} frames={frames}>
          <AnimatedUICard icon={Percent} iconTone="loss" label="Độ tin cậy" value="Chưa phải xác suất chính xác" valueTone="loss" valueSize={56} />
          <AnimatedUICard icon={Database} iconTone="gain" label="Muốn có con số thật" value="Kiểm định dữ liệu lịch sử" valueTone="gain" valueSize={56} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Không phải lúc nào" title={"Cũng phải\n[giao dịch]"} titleSize={96}>
        <Beats starts={[0, cue("Nhiều", 3)]} frames={frames}>
          <AnimatedUICard icon={Gavel} label="Phân tích xong" value="Chưa chắc phải vào lệnh" valueTone="accent" valueSize={58} />
          <AnimatedUICard icon={Hand} iconTone="gain" label="Nhiều khi quyết định tốt nhất" value="Đứng ngoài, chờ bằng chứng" valueTone="gain" valueSize={56} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene8: ({ cue }) => (
      <SceneShell kicker="Không có điểm cuối" title={"Một\n[vòng lặp]"} tone="gain" titleSize={110}>
        <Stage>
          <Row>
            <AnimatedUICard icon={RefreshCw} iconTone="gain" label="Bước 8" value="Đánh giá lại" valueTone="gain" valueSize={52} delay={cue("Sau", 2)} style={{ padding: "32px 18px" }} />
            <AnimatedUICard icon={Database} label="Quay về bước 1" value="Dữ liệu mới" valueTone="accent" valueSize={52} delay={cue("quay", 3.5)} style={{ padding: "32px 18px" }} />
          </Row>
        </Stage>
      </SceneShell>
    ),
    scene9: Q16,
    scene10: A16,
  },
  COURSE,
  true,
);

// ===================== Bài 1.7: Phạm vi và lộ trình khóa học =====================

// Bài phạm vi và lộ trình: không đặt câu hỏi cuối, chỉ ghi nhớ ý chính và việc nhỏ trên app
const Outro17 = outroScene({
  title: "Dạy\n[cách nghĩ]",
  titleSize: 100,
  summary: { icon: Brain, label: "Không phát tín hiệu mua bán", value: "Dạy cách nghĩ" },
  task: {
    value: "Xem lộ trình",
    caption: "Trang Khóa học › Phương pháp Wyckoff › 9 chương",
    path: [
      { text: "Trang Khóa học", cue: "trang", fallback: 6.5 },
      { text: "Phương pháp Wyckoff", cue: "chọn", fallback: 8 },
      { text: "9 chương", cue: "lộ trình", fallback: 10 },
    ],
  },
  taskCue: "Giờ hãy",
});

export const Bai17 = lessonComponent(
  "1.7",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Cẩn thận" title={"Hứa lãi\n[chắc chắn]?"} tone="loss" titleSize={96}>
        <Beats starts={[0, cue("Khóa", 3, 1)]} frames={frames}>
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Khóa học hứa" value="Lãi chắc chắn" valueTone="loss" valueSize={80} glowTone="loss" />
          <AnimatedUICard icon={BookOpen} iconTone="gain" label="Khóa học này" value="Nói rõ điều không làm" valueTone="gain" valueSize={64} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ cue }) => (
      <SceneShell kicker="Khóa học này" title={"Không\n[làm gì]"} tone="loss" titleSize={110}>
        <Stage>
          <RowList
            gap={16}
            items={[
              { icon: Ban, tone: "loss", label: "Tín hiệu mua bán tự động" },
              { icon: Ban, tone: "loss", label: "Khuyến nghị cổ phiếu" },
              { icon: Ban, tone: "loss", label: "Đảm bảo lợi nhuận" },
              { icon: Ban, tone: "loss", label: "Dự đoán chính xác giá" },
            ]}
            at={[cue("tạo", 1.5), cue("khuyến", 3.5), cue("đảm", 5), cue("dự", 6.5)]}
          />
        </Stage>
      </SceneShell>
    ),
    scene3: () => (
      <SceneShell kicker="Cũng không phải" title={"Học thuộc\n[máy móc]"} tone="loss" titleSize={96}>
        <Stage>
          <AnimatedUICard icon={ListOrdered} iconTone="loss" label="Một bộ mô hình" value="Học thuộc, áp máy móc" valueTone="loss" valueSize={64} strikeAt={40} />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => (
      <SceneShell kicker="Thay vào đó" title={"Ba\n[khung]"} tone="gain" titleSize={110}>
        <Stage>
          <StepChain
            at={[cue("tư", 3), cue("ra", 5.5), cue("suy", 7.5)]}
            steps={[
              { icon: Brain, label: "Tư duy phân tích thị trường" },
              { icon: Gavel, label: "Ra quyết định đầu tư" },
              { icon: Scale, label: "Suy luận theo cung cầu", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene5: ({ cue }) => (
      <SceneShell kicker="Nền tảng để kiểm chứng" title={"Hệ thống\n[phân tích Wyckoff]"} titleSize={80}>
        <Stage>
          <Column gap={18}>
            <Tag text="Trong trang Phân tích cổ phiếu" />
            <Row>
              <AnimatedUICard icon={Eye} label="Đọc" value="Hệ thống trình bày gì" valueTone="accent" valueSize={44} delay={cue("đọc", 1.5)} style={{ padding: "28px 16px" }} />
              <AnimatedUICard icon={ShieldCheck} iconTone="gain" label="Kiểm chứng" value="Bằng kiến thức khóa học" valueTone="gain" valueSize={44} delay={cue("kiểm", 2.5)} style={{ padding: "28px 16px" }} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene6: ({ cue }) => (
      <SceneShell kicker="Lộ trình 9 chương" title={"Chương\n[1 đến 4]"} titleSize={96}>
        <Stage>
          <StepChain
            at={[cue("giới", 2), cue("Composite", 3.5), cue("ba", 5), cue("chu", 6.5)]}
            steps={[
              { icon: BookOpen, label: "Giới thiệu" },
              { icon: Brain, label: "Composite Man" },
              { icon: Scale, label: "Ba quy luật Wyckoff" },
              { icon: Repeat, label: "Chu kỳ thị trường" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene7: ({ cue }) => (
      <SceneShell kicker="Lộ trình 9 chương" title={"Chương\n[5 đến 9]"} titleSize={96}>
        <Stage>
          <StepChain
            start={5}
            at={[cue("tích", 1.5), cue("phân", 2.5), cue("giá", 3.5), cue("tâm", 5), cue("khung", 7)]}
            steps={[
              { icon: Layers, label: "Tích lũy" },
              { icon: TrendingDown, label: "Phân phối" },
              { icon: ChartColumnBig, label: "Giá và khối lượng" },
              { icon: Brain, label: "Tâm lý thị trường" },
              { icon: Gavel, label: "Khung ra quyết định", tone: "gain" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene8: () => (
      <SceneShell kicker="Cách học" title={"Theo\n[trình tự]"} tone="gain" titleSize={110}>
        <Stage>
          <AnimatedUICard icon={Route} iconTone="gain" label="Đừng bỏ qua" value="Phần nền tảng" valueTone="gain" valueSize={80} caption="Trước khi sang nội dung nâng cao" glowTone="gain" />
        </Stage>
      </SceneShell>
    ),
    scene9: Outro17,
  },
  COURSE,
  true,
);
