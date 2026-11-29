import React from "react";
import {
  Banknote,
  Building2,
  ChartCandlestick,
  CircleHelp,
  Clock,
  Gavel,
  Hash,
  Hourglass,
  IdCard,
  Landmark,
  LifeBuoy,
  ListChecks,
  Moon,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Users,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { VersusComparison } from "../../components/VersusComparison";
import { Beats, BigStat, Column, Flow, Row, RowList, SceneShell, Stage, Tag, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { BandBars, DotGrid, PriceLadder, SessionSlot, SessionTimeline, SettleTimeline, TickChecks } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 2 khóa Nhập môn (docs/intro/chapter-02-giao-dich.md), bài 2.1 đến 2.5.
 * Giá trong ví dụ là giả định của bài học, không phải giá thật.
 */

const NEVER = 1e6;

// ===================== Bài 2.1: Công ty chứng khoán và tài khoản =====================

const [Q21, A21] = quizScenes({
  question: "Việc [đầu tiên]\nlà gì?",
  options: [
    { key: "A", text: "Đến trực tiếp sàn HOSE" },
    { key: "B", text: "Mở tài khoản chứng khoán" },
    { key: "C", text: "Liên hệ công ty phát hành" },
  ],
  answer: "B",
  answerTitle: "[B]: mở\ntài khoản",
  task: { value: "Xem số vốn ảo ban đầu", caption: "Mở trang Đầu tư giả lập trên app" },
  taskCue: "Giờ hãy",
});

export const Bai21 = lessonComponent("2.1", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Muốn mua cổ phiếu" title={"Phải đi\nqua [ai]?"}>
      <Beats starts={[0, cue("Vậy muốn", 3.5)]} frames={frames}>
        <AnimatedUICard icon={Landmark} iconTone="loss" label="Tự bước vào sàn" value="Không được" valueTone="loss" />
        <AnimatedUICard icon={CircleHelp} label="Vậy muốn mua" value="Đi qua ai?" valueTone="accent" valueSize={110} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Trung gian được cấp phép" title={"Công ty\n[chứng khoán]"} titleSize={88}>
      <Stage>
        <Column>
          <Tag text="Qua công ty chứng khoán" />
          <Flow left={{ icon: Users, label: "Nhà đầu tư" }} right={{ icon: Landmark, label: "Sở giao dịch" }} top={{ label: "Mọi lệnh mua bán" }} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Để bắt đầu" title={"Ba bước\n[bắt đầu]"}>
      <Stage>
        <RowList
          at={[cue("Một mở", 2), cue("Hai nạp", 6), cue("Ba cài", 8)]}
          items={[
            { icon: IdCard, label: "1. Mở tài khoản chứng khoán", caption: "Trực tuyến bằng căn cước công dân" },
            { icon: Banknote, tone: "gain", label: "2. Nạp tiền vào tài khoản", caption: "Tiền để mua cổ phiếu" },
            { icon: Smartphone, label: "3. Cài ứng dụng giao dịch", caption: "Xem bảng giá và đặt lệnh" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: () => (
    <SceneShell kicker="Lưu ký" title={"Đứng tên\n[bạn]"} tone="gain">
      <Stage>
        <AnimatedUICard icon={ShieldCheck} iconTone="gain" label="Lưu ký tại Trung tâm Lưu ký Chứng khoán" value="Cổ phiếu của bạn" valueTone="gain" valueSize={84} caption="Tách biệt với tài sản của công ty chứng khoán" glowTone="gain" />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Khi chọn công ty" title={"So sánh\n[ba điều]"}>
      <Stage>
        <RowList
          at={[cue("phí", 3), cue("ứng dụng", 5), cue("hỗ trợ", 7)]}
          items={[
            { icon: Receipt, label: "Phí giao dịch", caption: "Mỗi lần mua hoặc bán" },
            { icon: Smartphone, label: "Ứng dụng", caption: "Dễ dùng và ổn định" },
            { icon: LifeBuoy, label: "Hỗ trợ", caption: "Khi gặp sự cố" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => {
    const advice = cue("Người mới", 8);
    return (
      <SceneShell kicker="Hai loại tài khoản" title={"Thường hay\n[ký quỹ]?"}>
        <Beats starts={[0, advice]} frames={frames}>
          <VersusComparison
            left={{ title: "Tài khoản thường", verdict: "Tiền của mình", tone: "gain", icon: Wallet, score: 0 }}
            right={{ title: "Tài khoản ký quỹ", verdict: "Vay thêm, rủi ro lớn", tone: "loss", icon: TriangleAlert, score: 0 }}
            rightAt={cue("với tài khoản", 3)}
          />
          <AnimatedUICard icon={Wallet} iconTone="gain" label="Người mới nên bắt đầu với" value="Tài khoản thường" valueTone="gain" valueSize={84} glowTone="gain" />
        </Beats>
      </SceneShell>
    );
  },
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Trước khi dùng tiền thật" title={"Tập bằng\n[tiền ảo]"}>
      <Beats starts={[0, cue("Trên app", 5)]} frames={frames}>
        <AnimatedUICard icon={Building2} label="Ở Việt Nam có" value="Rất nhiều công ty" valueSize={80} caption="Bài học không khuyên chọn đơn vị nào" />
        <AnimatedUICard icon={Sparkles} label="Mục Đầu tư giả lập" value="Đặt lệnh bằng tiền ảo" valueTone="accent" valueSize={72} caption="Tập trước khi dùng tiền thật" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q21,
  scene9: A21,
});

// ===================== Bài 2.2: Các phiên giao dịch trong ngày =====================

const SLOTS: SessionSlot[] = [
  { from: "9:00", to: "9:15", label: "Phiên ATO: giá mở cửa", kind: "auction" },
  { from: "9:15", to: "11:30", label: "Khớp lệnh liên tục", kind: "continuous" },
  { from: "11:30", to: "13:00", label: "Nghỉ trưa", kind: "break" },
  { from: "13:00", to: "14:30", label: "Khớp lệnh liên tục", kind: "continuous" },
  { from: "14:30", to: "14:45", label: "Phiên ATC: giá đóng cửa", kind: "auction" },
];

const [Q22, A22] = quizScenes({
  question: "Giá đóng cửa\nở [phiên nào]?",
  options: [
    { key: "A", text: "Phiên ATO" },
    { key: "B", text: "Khớp lệnh liên tục buổi sáng" },
    { key: "C", text: "Phiên ATC" },
  ],
  answer: "C",
  answerTitle: "[C]: phiên\nATC",
  task: { value: "Xem nến ngày gần nhất", caption: "Mở biểu đồ một mã: kết quả của cả phiên" },
  taskCue: "Giờ hãy",
});

export const Bai22 = lessonComponent("2.2", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Đặt lệnh lúc 12:00" title={"Chờ mãi\n[không khớp]?"} tone="loss">
      <Beats starts={[0, cue("mà vì", 3.5)]} frames={frames}>
        <AnimatedUICard icon={Clock} label="Đặt lệnh lúc" value="12:00" valueTone="accent" valueSize={130} caption="Chờ mãi không khớp" />
        <AnimatedUICard icon={Utensils} label="Không phải lỗi app" value="Sàn nghỉ trưa" valueTone="accent" valueSize={96} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Ví dụ sàn HOSE" title={"Một ngày,\n[nhiều phiên]"}>
      <Stage>
        <SessionTimeline slots={SLOTS} at={[12, 20, 28, 36, 44]} />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Buổi sáng" title={"ATO và\n[liên tục]"}>
      <Stage>
        <SessionTimeline slots={SLOTS} at={[cue("Từ chín", 0.3), cue("Từ chín giờ mười lăm", 6), NEVER, NEVER, NEVER]} />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Buổi chiều" title={"Nghỉ trưa\nrồi [ATC]"}>
      <Stage>
        <SessionTimeline slots={SLOTS} at={[-30, -30, cue("nghỉ trưa", 2), cue("lại khớp", 5), cue("Cuối cùng", 8)]} />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Hai cách khớp lệnh" title={"Chợ mở và\n[đấu giá]"}>
      <Stage>
        <RowList
          at={[0, cue("Còn khớp", 5)]}
          items={[
            { icon: Store, tone: "gain", label: "Liên tục: như chợ mở", caption: "Hai bên gặp giá là khớp ngay" },
            { icon: Gavel, label: "Định kỳ: như đấu giá", caption: "Gom lệnh, chọn một giá khớp được nhiều nhất" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Vì sao quan trọng" title={"Giá\n[đóng cửa]"}>
      <Stage>
        <RowList
          at={[0, cue("cơ sở", 4), cue("dữ liệu", 7)]}
          items={[
            { icon: Moon, label: "Kết quả của phiên ATC" },
            { icon: Target, label: "Cơ sở tính giá tham chiếu hôm sau" },
            { icon: ChartCandlestick, tone: "gain", label: "Dữ liệu của hầu hết biểu đồ ngày" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ cue }) => (
    <SceneShell kicker="Ví dụ Việt Nam" title={"Đặt lệnh\n[VCB]"} tone="gain">
      <Stage>
        <RowList
          at={[0, cue("Đặt lúc", 5), cue("Còn giá", 9)]}
          items={[
            { icon: Clock, tone: "gain", label: "10:00: phiên liên tục", caption: "Có thể khớp ngay" },
            { icon: Utensils, label: "12:00: chờ tới 13:00", caption: "Đang nghỉ trưa" },
            { icon: Moon, label: "Sau phiên ATC", caption: "Mới có giá đóng cửa hôm nay" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene8: Q22,
  scene9: A22,
});

// ===================== Bài 2.3: Các loại lệnh =====================

const [Q23, A23] = quizScenes({
  question: "Chỉ trả tối đa\n[giá bạn chọn]?",
  titleSize: 84,
  options: [
    { key: "A", text: "Lệnh LO" },
    { key: "B", text: "Lệnh ATC" },
    { key: "C", text: "Lệnh MP" },
  ],
  answer: "A",
  answerTitle: "[A]: lệnh\nLO",
  task: { value: "Đặt thử một lệnh LO", caption: "Đầu tư giả lập, rồi xem ở Sổ lệnh" },
  taskCue: "Giờ hãy",
});

export const Bai23 = lessonComponent("2.3", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Cùng mua một mã" title={"Khớp ngay hay\n[chờ cả ngày]?"} titleSize={80}>
      <Beats starts={[0, cue("Khác biệt", 4)]} frames={frames}>
        <Row>
          <BigStat value="Khớp ngay" label="Người này" tone="gain" size={64} />
          <BigStat value="Chờ mãi" label="Người kia" tone="loss" size={64} delay={cue("có người chờ", 2)} />
        </Row>
        <AnimatedUICard icon={ListChecks} label="Khác biệt nằm ở" value="Loại lệnh" valueTone="accent" valueSize={120} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Đặt lệnh là nói với sàn" title={"Mua bán\n[thế nào]"}>
      <Stage>
        <RowList
          at={[cue("mã này", 2.5), cue("số lượng", 3.5), cue("ở điều kiện", 4.5)]}
          items={[
            { icon: ChartCandlestick, label: "Mã này" },
            { icon: Hash, label: "Số lượng này" },
            { icon: ListChecks, tone: "gain", label: "Ở điều kiện này", caption: "Chính là loại lệnh: LO, ATO, ATC, MP" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Lệnh giới hạn" title={"Lệnh\n[LO]"} titleSize={120}>
      <Stage>
        <RowList
          at={[cue("Lệnh mua", 3), cue("lệnh bán", 7), cue("Chưa ai", 11)]}
          items={[
            { icon: TrendingDown, tone: "gain", label: "Mua LO", caption: "Khớp ở giá bạn đặt hoặc thấp hơn" },
            { icon: TrendingUp, tone: "loss", label: "Bán LO", caption: "Khớp ở giá bạn đặt hoặc cao hơn" },
            { icon: Hourglass, label: "Chưa ai khớp", caption: "Lệnh nằm chờ trong sổ lệnh" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Ba loại còn lại" title={"[ATO], [ATC]\nvà [MP]"}>
      <Stage>
        <RowList
          at={[0, cue("ATC", 4), cue("Còn MP", 8)]}
          items={[
            { icon: Sun, label: "ATO: phiên mở cửa", caption: "Khớp theo giá mở cửa" },
            { icon: Moon, label: "ATC: phiên đóng cửa", caption: "Khớp theo giá đóng cửa" },
            { icon: Zap, tone: "gain", label: "MP: lệnh thị trường", caption: "Khớp ngay ở giá tốt nhất đang có" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Điểm cần nhớ" title={"Giữ giá hay\n[chắc khớp]?"} titleSize={84}>
      <Stage>
        <VersusComparison
          left={{ title: "LO", verdict: "Kiểm soát giá", tone: "accent", icon: Target, score: 0, notes: ["Không chắc khớp"] }}
          right={{ title: "ATO, ATC, MP", verdict: "Gần như chắc khớp", tone: "gain", icon: Zap, score: 0, notes: ["Không biết trước giá"] }}
          rightAt={cue("ATO", 3)}
          highlightAt={cue("nhưng bạn", 6)}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Người mới" title={"Kiểm tra\n[trước khi gửi]"} titleSize={84}>
      <Beats starts={[0, cue("Hãy kiểm tra", 4)]} frames={frames}>
        <AnimatedUICard icon={Target} label="Người mới thường bắt đầu với" value="Lệnh LO" valueTone="accent" valueSize={110} caption="Dễ kiểm soát giá nhất" />
        <Column>
          <Row>
            <BigStat value="Mã" label="đúng chưa?" />
            <BigStat value="Số lượng" label="đúng chưa?" delay={6} />
            <BigStat value="Giá" label="đúng chưa?" delay={12} />
          </Row>
          <Tag text="Lệnh đã khớp không thể hủy" tone="loss" />
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ, giá giả định" title={"Đặt mua\n[FPT]"} tone="gain">
      <Beats starts={[0, cue("Còn đặt", 10)]} frames={frames}>
        <PriceLadder
          rows={[
            { label: "Giá đang có", value: "100.000 đ", color: COLORS.text },
            { label: "Lệnh LO mua 100 cổ phiếu", value: "99.000 đ", color: COLORS.accent },
          ]}
          at={[0, cue("Bạn đặt", 3)]}
          caption="Giá không xuống tới 99.000 đ trong ngày: lệnh không khớp"
        />
        <AnimatedUICard icon={Moon} label="Nếu đặt lệnh ATC" value="Khớp theo giá đóng cửa" valueTone="accent" valueSize={68} caption="Dù cao hay thấp hơn bạn tưởng" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q23,
  scene9: A23,
});

// ===================== Bài 2.4: Giá tham chiếu, trần, sàn =====================

const BANDS = [
  { name: "HOSE", pct: 7, color: COLORS.gain },
  { name: "HNX", pct: 10, color: COLORS.accent },
  { name: "UPCoM", pct: 15, color: COLORS.loss },
];

const [Q24, A24] = quizScenes({
  question: "TC 50.000 đ:\ngiá [trần]?",
  options: [
    { key: "A", text: "51.500 đ" },
    { key: "B", text: "53.500 đ" },
    { key: "C", text: "55.000 đ" },
  ],
  answer: "B",
  answerTitle: "[B]:\n53.500 đ",
  task: { value: "Tìm giá tham chiếu", caption: "Mở một mã VN30, xem biên độ của sàn" },
  taskCue: "Giờ hãy",
});

export const Bai24 = lessonComponent("2.4", {
  scene1: () => (
    <SceneShell kicker="Có ngày" title={"Muốn mua\n[không được]?"}>
      <Stage>
        <PriceLadder rows={[{ label: "Giá trần", value: "Đứng im", color: COLORS.ceiling }]} at={[10]} caption="Tăng hết biên độ của ngày, không mua cao hơn được" />
      </Stage>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Mỗi sáng" title={"Giá\n[tham chiếu]"}>
      <Stage>
        <AnimatedUICard icon={Target} label="Mốc của ngày" value="Giá tham chiếu" valueTone="accent" valueSize={96} caption="Thường là giá đóng cửa phiên trước" glowTone="accent" />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Biên quanh mốc" title={"Trần\nvà [sàn]"}>
      <Stage>
        <PriceLadder
          rows={[
            { label: "Giá trần", value: "Cao nhất được phép", color: COLORS.ceiling },
            { label: "Tham chiếu", value: "Mốc", color: COLORS.accent },
            { label: "Giá sàn", value: "Thấp nhất được phép", color: COLORS.floor },
          ]}
          at={[cue("Giá trần", 4), 0, cue("giá sàn", 7)]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Như lan can" title={"Biên độ\n[theo sàn]"}>
      <Stage>
        <BandBars bands={BANDS} at={[cue("HOSE", 2), cue("HNX", 3.5), cue("UPCoM", 5)]} caption="Giá không biến động quá mạnh trong một phiên" />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Trên bảng giá" title={"Đọc\n[màu giá]"}>
      <Stage>
        <PriceLadder
          rows={[
            { label: "Giá trần", value: "Tím", color: COLORS.ceiling },
            { label: "Cao hơn tham chiếu", value: "Xanh lá", color: COLORS.gain },
            { label: "Tham chiếu", value: "Vàng", color: COLORS.accent },
            { label: "Thấp hơn tham chiếu", value: "Đỏ", color: COLORS.loss },
            { label: "Giá sàn", value: "Xanh lơ", color: COLORS.floor },
          ]}
          at={[cue("tím", 1.5), cue("Xanh lá", 5), cue("vàng", 3.5), cue("đỏ", 7), cue("xanh lơ", 2.5)]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Không phải dự báo" title={"Chỉ là\n[trạng thái]"}>
      <Stage>
        <RowList
          at={[0, cue("ngược lại", 4), cue("Nhưng", 6)]}
          items={[
            { icon: TrendingUp, tone: "gain", label: "Đóng cửa ở trần, nhiều lệnh mua chờ", caption: "Phía mua đang rất mạnh" },
            { icon: TrendingDown, tone: "loss", label: "Đóng cửa ở sàn", caption: "Ngược lại" },
            { icon: TriangleAlert, label: "Không phải dự báo ngày mai" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ cue }) => (
    <SceneShell kicker="Ví dụ, giá giả định" title={"FPT trên\n[HOSE]"} tone="gain">
      <Stage>
        <PriceLadder
          rows={[
            { label: "Giá trần (+7%)", value: "107.000 đ", color: COLORS.ceiling },
            { label: "Tham chiếu", value: "100.000 đ", color: COLORS.accent },
            { label: "Giá sàn (−7%)", value: "93.000 đ", color: COLORS.floor },
          ]}
          at={[cue("giá trần", 7), cue("Hôm nay", 5), cue("giá sàn", 9)]}
          caption="Lệnh mua cao hơn 107.000 đ: sàn không nhận"
        />
      </Stage>
    </SceneShell>
  ),
  scene8: Q24,
  scene9: A24,
});

// ===================== Bài 2.5: Lô, bước giá, T+2 =====================

const [Q25, A25] = quizScenes({
  question: "Giá 60.000 đ:\nmức [hợp lệ]?",
  options: [
    { key: "A", text: "60.050 đ" },
    { key: "B", text: "60.100 đ" },
    { key: "C", text: "60.020 đ" },
  ],
  answer: "B",
  answerTitle: "[B]:\n60.100 đ",
  task: { value: "Thử đặt sai bước giá", caption: "Đầu tư giả lập: đọc thông báo từ chối" },
  taskCue: "Giờ hãy",
});

export const Bai25 = lessonComponent("2.5", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Đặt lệnh" title={"Bị [từ chối]\nngay?"} tone="loss">
      <Beats starts={[0, cue("Ba quy tắc", 6)]} frames={frames}>
        <Row>
          <BigStat value="50 cổ phiếu" label="Bị từ chối" tone="loss" size={60} />
          <BigStat value="Giá lẻ" label="Bị từ chối" tone="loss" size={60} delay={cue("Đặt giá", 3)} />
        </Row>
        <AnimatedUICard icon={ListChecks} label="Ba quy tắc nhỏ" value="Lô · Bước giá · T+2" valueTone="accent" valueSize={76} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Quy tắc 1" title={"Lô\n[100] cổ phiếu"}>
      <Stage>
        <DotGrid count={100} cols={20} size={24} label="1 lô chẵn = 100 cổ phiếu" caption="1 đến 99 cổ phiếu là lô lẻ, khó khớp hơn" />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Quy tắc 2, sàn HOSE" title={"Bước\n[giá]"}>
      <Stage>
        <PriceLadder
          rows={[
            { label: "Dưới 10.000 đ", value: "10 đ", color: COLORS.text },
            { label: "10.000 đ đến dưới 50.000 đ", value: "50 đ", color: COLORS.accent },
            { label: "Từ 50.000 đ", value: "100 đ", color: COLORS.gain },
          ]}
          at={[cue("dưới mười", 3), cue("Từ mười", 6), cue("Từ năm mươi nghìn trở", 9)]}
          caption="Giá đặt lệnh phải nằm đúng các mức cách nhau một bước"
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Cổ phiếu 60.000 đ" title={"Mức giá\n[hợp lệ]"}>
      <Stage>
        <TickChecks
          items={[
            { price: "60.000 đ", ok: true },
            { price: "60.100 đ", ok: true },
            { price: "60.050 đ", ok: false },
          ]}
          at={[cue("như", 4), cue("nghìn một trăm", 6), cue("Mức", 8)]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Quy tắc 3" title={"[T+2]"} titleSize={130}>
      <Stage>
        <SettleTimeline
          days={[
            { name: "Ngày T", note: "Mua, khớp lệnh" },
            { name: "T+1", note: "Chưa về, chưa bán được" },
            { name: "T+2", note: "Cổ phiếu về tài khoản", done: true },
          ]}
          at={[0, cue("sau hai", 3), cue("sau hai", 3) + 20]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: () => (
    <SceneShell kicker="Với lô chẵn" title={"Tiền cho\n[một lô]"}>
      <Stage>
        <AnimatedUICard icon={Banknote} label="100 cổ phiếu × 50.000 đ" value="5.000.000 đ" valueTone="accent" valueSize={110} caption="Chưa tính phí" />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ, giá giả định" title={"Mua thứ Hai,\nvề [thứ Tư]"} titleSize={84} tone="gain">
      <Beats starts={[0, cue("Bạn mua", 5)]} frames={frames}>
        <TickChecks
          items={[
            { price: "25.000 đ", ok: true },
            { price: "25.050 đ", ok: true },
            { price: "25.020 đ", ok: false },
          ]}
          at={[6, 14, 22]}
        />
        <SettleTimeline
          days={[
            { name: "Thứ Hai", note: "Mua 100 cổ phiếu" },
            { name: "Thứ Ba", note: "Chưa về" },
            { name: "Thứ Tư", note: "Về, bán được", done: true },
          ]}
          at={[0, 12, cue("thứ Tư", 9) - cue("Bạn mua", 5)]}
        />
      </Beats>
    </SceneShell>
  ),
  scene8: Q25,
  scene9: A25,
});
