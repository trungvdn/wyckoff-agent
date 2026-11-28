import React from "react";
import {
  Activity,
  Banknote,
  ChartColumn,
  GraduationCap,
  Layers,
  Moon,
  Repeat,
  Ruler,
  Scale,
  Sun,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  UserRound,
  Users,
  Waves,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { Beats, BigStat, Column, Flow, Row, RowList, SceneShell, Stage, Tag, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { BoardRow, CandleAnatomy, CandleChart, VolumeCompare, rangeBars, trendBars } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 3 khóa Nhập môn (docs/intro/chapter-03-doc-bang-gia.md), bài 3.1 đến 3.4.
 * Bảng giá, nến, khối lượng trong hình là số giả định của bài học.
 */

const Note: React.FC<{ text: string; color?: string }> = ({ text, color = COLORS.textMuted }) => (
  <div style={{ fontSize: 34, fontWeight: 800, color, textAlign: "center" }}>{text}</div>
);

// ===================== Bài 3.1: Đọc bảng giá điện tử =====================

const [Q31, A31] = quizScenes({
  question: "Giá khớp\ncho biết [gì]?",
  options: [
    { key: "A", text: "Giá của lần khớp gần nhất" },
    { key: "B", text: "Giá trần của ngày" },
    { key: "C", text: "Giá dự báo ngày mai" },
  ],
  answer: "A",
  answerTitle: "[A]: lần khớp\ngần nhất",
  task: { value: "Xem giá đóng cửa", caption: "Mở trang một mã VN30, xem mức tăng giảm" },
  taskCue: "Giờ hãy",
});

export const Bai31 = lessonComponent("3.1", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Rối như ma trận?" title={"Bảng giá:\n[4 nhóm]"}>
      <Beats starts={[0, cue("Thật ra", 4)]} frames={frames}>
        <BoardRow highlight={null} />
        <AnimatedUICard icon={Layers} label="Chỉ cần nhận ra" value="4 nhóm số" valueTone="accent" valueSize={96} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Nhóm 1" title={"Mốc giá\n[của ngày]"}>
      <Stage>
        <Column>
          <BoardRow highlight="marks" />
          <Note text="Tham chiếu, trần, sàn: cố định suốt phiên" />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene3: () => (
    <SceneShell kicker="Nhóm 2" title={"Giá\n[khớp]"}>
      <Stage>
        <Column>
          <BoardRow highlight="match" />
          <Note text="Lần khớp gần nhất, kèm tăng giảm so với tham chiếu" />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene4: () => (
    <SceneShell kicker="Nhóm 3" title={"Lệnh\n[đang chờ]"}>
      <Stage>
        <Column>
          <BoardRow highlight="orders" />
          <Note text="Mua cao nhất và bán thấp nhất: khoảng chênh lệch hai bên" />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene5: () => (
    <SceneShell kicker="Nhóm 4" title={"Tổng kết\n[trong ngày]"}>
      <Stage>
        <Column>
          <BoardRow highlight="summary" />
          <Note text="Cao nhất, thấp nhất, tổng khối lượng, nhà đầu tư nước ngoài" />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Khi đọc" title={"Ba câu\n[hỏi]"}>
      <Stage>
        <RowList
          at={[cue("giá đang", 2), cue("Hôm nay", 6), cue("Và hai", 8)]}
          items={[
            { icon: TrendingUp, label: "Tăng hay giảm so với tham chiếu?", caption: "Cách trần, sàn bao xa" },
            { icon: ChartColumn, label: "Hôm nay khớp nhiều hay ít?" },
            { icon: Users, tone: "gain", label: "Hai bên đang chờ ở giá nào?" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ, số giả định" title={"Dòng\n[VCB]"} tone="gain">
      <Beats starts={[0, cue("Giá mua", 6)]} frames={frames}>
        <Column>
          <BoardRow highlight="match" />
          <Note text="Tham chiếu 90,00, khớp 91,00: tăng 1,00" color={COLORS.gain} />
        </Column>
        <Column>
          <BoardRow highlight="orders" />
          <Note text="Người mua trả tới 90,90, người bán chào từ 91,00" color={COLORS.accent} />
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene8: Q31,
  scene9: A31,
});

// ===================== Bài 3.2: Khối lượng giao dịch =====================

const QUIET_UP = trendBars(22, 20, 0.25, 4, 0.35);
const ACTIVE = trendBars(22, 20, 0.2, 6);

const [Q32, A32] = quizScenes({
  question: "Tăng giá, khối\nlượng [một nửa]?",
  titleSize: 84,
  options: [
    { key: "A", text: "Nhiều người tham gia hơn" },
    { key: "B", text: "Ít người tham gia đợt tăng" },
    { key: "C", text: "Giá chắc chắn tăng tiếp" },
  ],
  answer: "B",
  answerTitle: "[B]: ít người\ntham gia",
  task: { value: "Tìm phiên khối lượng lớn", caption: "Mở biểu đồ, xem giá phiên đó thay đổi" },
  taskCue: "Giờ hãy",
});

export const Bai32 = lessonComponent("3.2", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Giá tăng mạnh" title={"Ít ai mua,\n[có đáng tin]?"} titleSize={84}>
      <Beats starts={[0, cue("Câu trả lời", 4)]} frames={frames}>
        <CandleChart bars={QUIET_UP} width={820} height={520} />
        <AnimatedUICard icon={ChartColumn} label="Câu trả lời nằm ở" value="Khối lượng" valueTone="accent" valueSize={120} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Định nghĩa" title={"Khối lượng\nlà [gì]?"}>
      <Stage>
        <RowList
          at={[0, cue("Giá cho", 5), cue("còn khối", 8)]}
          items={[
            { icon: ChartColumn, label: "Số cổ phiếu đã khớp", caption: "Thường tính theo phiên" },
            { icon: Banknote, label: "Giá: bao nhiêu tiền một cổ phiếu" },
            { icon: Users, tone: "gain", label: "Khối lượng: mức quan tâm" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Mỗi lần khớp" title={"Luôn có\n[hai bên]"}>
      <Beats starts={[0, cue("Nó chỉ", 6)]} frames={frames}>
        <Flow left={{ icon: Users, label: "Bên mua" }} right={{ icon: UserRound, label: "Bên bán" }} top={{ label: "Tiền" }} bottom={{ label: "Cổ phiếu", at: 24 }} />
        <AnimatedUICard icon={Activity} label="Khối lượng cho biết" value="Mức độ sôi động" valueTone="accent" valueSize={88} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Cùng là giá tăng" title={"Khối lượng\n[lớn, nhỏ]"}>
      <Stage>
        <VolumeCompare
          items={[
            { label: "Khối lượng lớn", value: 100, color: COLORS.gain, note: "Nhiều người, đáng tin hơn" },
            { label: "Khối lượng thấp", value: 22, color: COLORS.loss, note: "Vài lệnh đẩy giá" },
          ]}
          at={[0, cue("Giá tăng trên", 6)]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Lớn hay nhỏ" title={"So với\n[chính mã đó]"}>
      <Stage>
        <Row>
          <BigStat value="500.000" label="Mã ít giao dịch: rất nhiều" tone="gain" size={70} delay={cue("Năm trăm", 4)} />
          <BigStat value="500.000" label="Mã lớn: lại là ít" tone="loss" size={70} delay={cue("nhưng", 7)} />
        </Row>
      </Stage>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Liên quan" title={"[Thanh\nkhoản]"} titleSize={96}>
      <Beats starts={[0, cue("Trên biểu đồ", 8)]} frames={frames}>
        <RowList
          at={[0, cue("Mã thanh khoản", 5)]}
          items={[
            { icon: Waves, tone: "gain", label: "Khối lượng lớn: dễ mua bán nhanh", caption: "Ở giá gần giá hiện tại" },
            { icon: TriangleAlert, tone: "loss", label: "Thanh khoản thấp: khó bán khi cần" },
          ]}
        />
        <Column gap={16}>
          <CandleChart bars={ACTIVE} width={820} height={480} />
          <Note text="Cột phía dưới: khối lượng từng phiên" />
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ Việt Nam" title={"VN30 và\n[UPCoM]"} tone="gain">
      <Beats starts={[0, cue("Nên khi", 7)]} frames={frames}>
        <VolumeCompare
          items={[
            { label: "Mã VN30", value: 100, color: COLORS.gain, note: "Khớp lớn mỗi phiên" },
            { label: "Mã nhỏ UPCoM", value: 6, color: COLORS.accent, note: "Vài nghìn cổ phiếu" },
          ]}
          at={[0, cue("còn một", 3)]}
        />
        <AnimatedUICard icon={Ruler} label="Nghe khối lượng tăng mạnh, hãy hỏi" value="So với mức thường của mã đó?" valueTone="accent" valueSize={54} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q32,
  scene9: A32,
});

// ===================== Bài 3.3: Biểu đồ nến Nhật =====================

const TREND = trendBars(26, 20, 0.22, 3);

const [Q33, A33] = quizScenes({
  question: "Nến tăng\ncho biết [gì]?",
  options: [
    { key: "A", text: "Đóng cửa cao hơn mở cửa" },
    { key: "B", text: "Đóng cửa thấp hơn mở cửa" },
    { key: "C", text: "Khối lượng phiên rất lớn" },
  ],
  answer: "A",
  answerTitle: "[A]: đóng\ncao hơn mở",
  task: { value: "Đọc 4 mức giá của nến", caption: "Mở biểu đồ một mã, chọn một cây nến" },
  taskCue: "Giờ hãy",
});

export const Bai33 = lessonComponent("3.3", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Biểu đồ nến" title={"Một cây nến,\n[cả phiên]"} titleSize={84}>
      <Beats starts={[0, cue("Chỉ cần", 3)]} frames={frames}>
        <CandleChart bars={TREND} mark={17} width={820} height={520} showVolume={false} />
        <AnimatedUICard icon={ChartColumn} label="Chỉ cần biết đọc" value="4 mức giá" valueTone="accent" valueSize={120} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Mỗi phiên một cây nến" title={"[4] mức giá"} titleSize={100}>
      <Stage>
        <RowList
          at={[cue("giá mở", 5), cue("giá đóng", 6), cue("giá cao", 7), cue("giá thấp", 8)]}
          items={[
            { icon: Sun, label: "Giá mở cửa", caption: "Giá khớp đầu tiên của phiên" },
            { icon: Moon, label: "Giá đóng cửa", caption: "Giá chốt của phiên" },
            { icon: TrendingUp, tone: "gain", label: "Giá cao nhất" },
            { icon: TrendingDown, tone: "loss", label: "Giá thấp nhất" },
          ]}
          gap={16}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Hai phần" title={"Thân và\n[bóng nến]"}>
      <Stage>
        <CandleAnatomy
          o="Mép dưới của thân"
          c="Mép trên của thân"
          h="Đỉnh bóng trên"
          l="Đáy bóng dưới"
          at={[cue("Bóng nến", 6), cue("Thân nến", 2), cue("Thân nến", 2) + 10, cue("Bóng nến", 6) + 10]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Quy ước phổ biến ở Việt Nam" title={"Màu\n[nến]"} titleSize={110}>
      <Stage>
        <Column>
          <Row>
            <BigStat value="Xanh" label="Đóng cửa cao hơn mở cửa: phiên tăng" tone="gain" size={90} delay={cue("xanh", 3)} />
            <BigStat value="Đỏ" label="Đóng cửa thấp hơn mở cửa: phiên giảm" tone="loss" size={90} delay={cue("Đỏ", 6)} />
          </Row>
          <Tag text="Có phần mềm đảo màu" />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Đọc nhanh" title={"Một\n[cây nến]"}>
      <Stage>
        <RowList
          at={[cue("thân dài", 2), cue("Thân ngắn", 5), cue("Bóng dài", 7)]}
          items={[
            { icon: Ruler, tone: "gain", label: "Thân dài", caption: "Giá đi một mạch về một phía" },
            { icon: Scale, label: "Thân ngắn", caption: "Mua và bán giằng co" },
            { icon: Waves, tone: "loss", label: "Bóng dài", caption: "Đi xa rồi bị kéo ngược lại trước khi đóng cửa" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Ví dụ, giá giả định" title={"Nến\n[HPG]"} tone="gain" titleSize={110}>
      <Stage>
        <CandleAnatomy o="25.000 đ" c="25.500 đ" h="25.800 đ" l="24.900 đ" at={[cue("lên cao", 3), cue("đóng cửa", 7), cue("mở cửa", 1), cue("xuống thấp", 5)]} />
      </Stage>
    </SceneShell>
  ),
  scene7: () => (
    <SceneShell kicker="Nhiều nến liền nhau" title={"Bức tranh\n[xu hướng]"}>
      <Stage>
        <CandleChart bars={TREND} width={820} height={560} />
      </Stage>
    </SceneShell>
  ),
  scene8: Q33,
  scene9: A33,
});

// ===================== Bài 3.4: Hỗ trợ và kháng cự =====================

const RANGE = rangeBars(30, 20, 24, 1);
const BREAKOUT = [...rangeBars(18, 20, 24, 2), ...trendBars(5, 23.6, 0.55, 5, 1.6), ...trendBars(4, 26.2, -0.4, 7, 0.8), ...trendBars(4, 24.6, 0.35, 8)];
const SUPPORT = { y: 20, color: COLORS.gain, label: "Hỗ trợ" };
const RESIST = { y: 24, color: COLORS.loss, label: "Kháng cự" };

const [Q34, A34] = quizScenes({
  question: "Vùng đỡ giá\ngọi là [gì]?",
  options: [
    { key: "A", text: "Kháng cự" },
    { key: "B", text: "Giá trần" },
    { key: "C", text: "Hỗ trợ" },
  ],
  answer: "C",
  answerTitle: "[C]:\nhỗ trợ",
  task: { value: "Tìm cạnh trên, cạnh dưới", caption: "Vùng đi ngang trên trang một mã" },
  taskCue: "Giờ hãy",
});

export const Bai34 = lessonComponent("3.4", {
  scene1: ({ cue }) => (
    <SceneShell kicker="Giá cứ dội lại" title={"Sàn nhà và\n[trần nhà]"} titleSize={88}>
      <Stage>
        <CandleChart bars={RANGE} showVolume={false} lines={[{ ...SUPPORT, at: cue("hỗ trợ", 4) }, { ...RESIST, at: cue("kháng cự", 5) }]} />
      </Stage>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Người mua đỡ giá" title={"[Hỗ trợ]"} tone="gain" titleSize={110}>
      <Stage>
        <Column gap={16}>
          <CandleChart bars={RANGE} showVolume={false} height={500} lines={[{ ...SUPPORT, at: 20 }]} />
          <Note text="Giảm tới đây, giá nhiều lần dừng lại và bật lên" color={COLORS.gain} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Người bán chặn giá" title={"[Kháng cự]"} tone="loss" titleSize={110}>
      <Beats starts={[0, cue("Hình dung", 7)]} frames={frames}>
        <Column gap={16}>
          <CandleChart bars={RANGE} showVolume={false} height={500} lines={[{ ...RESIST, at: 20 }]} />
          <Note text="Tăng tới đây, giá nhiều lần chững lại và quay xuống" color={COLORS.loss} />
        </Column>
        <Column gap={16}>
          <CandleChart bars={RANGE} showVolume={false} height={500} lines={[{ ...SUPPORT, label: "Sàn nhà" }, { ...RESIST, label: "Trần nhà" }]} />
          <Note text="Như quả bóng nảy giữa sàn nhà và trần nhà" color={COLORS.accent} />
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Ba điều cần nhớ" title={"Là [vùng],\nkhông là số"}>
      <Stage>
        <RowList
          at={[cue("Một", 2), cue("Hai", 7)]}
          items={[
            { icon: Layers, label: "1. Là vùng, không phải một số", caption: "Giá có thể xuyên nhẹ rồi quay lại" },
            { icon: Repeat, tone: "gain", label: "2. Chạm nhiều lần, khối lượng lớn", caption: "Càng được nhiều người chú ý" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ frames, cue }) => (
    <SceneShell kicker="3. Không bền mãi" title={"[Đổi vai]"} titleSize={110}>
      <Beats starts={[0, cue("Khi giá", 2.5)]} frames={frames}>
        <AnimatedUICard icon={TriangleAlert} label="Điều thứ ba" value="Không có vùng nào bền mãi" valueTone="accent" valueSize={64} />
        <Column gap={16}>
          <CandleChart bars={BREAKOUT} showVolume={false} height={500} lines={[{ y: 24, color: COLORS.accent, label: "Kháng cự cũ → hỗ trợ mới", at: 10 }]} />
          <Note text="Vượt qua và giữ được: kháng cự thành hỗ trợ" color={COLORS.accent} />
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Trading range" title={"Vùng\n[đi ngang]"}>
      <Beats starts={[0, cue("Đây là", 7)]} frames={frames}>
        <CandleChart bars={RANGE} showVolume={false} lines={[{ ...SUPPORT, at: 8 }, { ...RESIST, at: 8 }]} />
        <AnimatedUICard icon={GraduationCap} label="Nền tảng để học ở khóa sau" value="Phương pháp Wyckoff" valueTone="accent" valueSize={80} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ giả định" title={"20.000 đ và\n[24.000 đ]"} titleSize={84}>
      <Beats starts={[0, cue("Nhưng nhớ", 11)]} frames={frames}>
        <CandleChart
          bars={RANGE}
          showVolume={false}
          lines={[
            { ...SUPPORT, label: "Hỗ trợ 20.000 đ", at: cue("bật lên", 6) },
            { ...RESIST, label: "Kháng cự 24.000 đ", at: cue("quay xuống", 9) },
          ]}
        />
        <AnimatedUICard icon={TriangleAlert} label="Hỗ trợ và kháng cự" value="Chỉ mô tả quá khứ" valueTone="accent" valueSize={84} caption="Không đảm bảo giá sẽ dội lại lần sau" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q34,
  scene9: A34,
});
