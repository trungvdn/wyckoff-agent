import React from "react";
import {
  Banknote,
  Building2,
  Calculator,
  CalendarDays,
  ChartColumn,
  ChartLine,
  Coins,
  Divide,
  Gift,
  History,
  Landmark,
  Layers,
  Receipt,
  Ruler,
  Scale,
  Search,
  Telescope,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { Beats, BigStat, Column, Row, RowList, SceneShell, Stage, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { PriceLadder, VolumeCompare } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 4 khóa Nhập môn (docs/intro/chapter-04-doanh-nghiep.md), bài 4.1 đến 4.4.
 * Mọi con số trong hình là số giả định của bài học, không phải số liệu thật của doanh nghiệp nào.
 */

const Note: React.FC<{ text: string; color?: string }> = ({ text, color = COLORS.textMuted }) => (
  <div style={{ fontSize: 34, fontWeight: 800, color, textAlign: "center" }}>{text}</div>
);

// ===================== Bài 4.1: Lợi nhuận và EPS =====================

const [Q41, A41] = quizScenes({
  question: "EPS âm\nnghĩa là [gì]?",
  options: [
    { key: "A", text: "Giá cổ phiếu đang giảm" },
    { key: "B", text: "Doanh nghiệp đang lỗ" },
    { key: "C", text: "Không có doanh thu" },
  ],
  answer: "B",
  answerTitle: "[B]: đang\nthua lỗ",
  task: { value: "Tìm ô EPS", caption: "Đầu tư giả lập, thẻ Đặt lệnh, tab Thông tin" },
  taskCue: "Giờ hãy",
});

export const Bai41 = lessonComponent("4.1", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Lãi nghìn tỷ" title={"Mỗi cổ phiếu\nlãi [bao nhiêu]?"} titleSize={84}>
      <Beats starts={[0, cue("Câu trả lời", 5)]} frames={frames}>
        <BigStat value="1.000 tỷ" label="Lợi nhuận một năm của cả công ty" tone="gain" size={120} />
        <AnimatedUICard icon={Divide} label="Câu trả lời là" value="EPS" valueTone="accent" valueSize={140} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Từ doanh thu" title={"Tới [lợi nhuận]"}>
      <Stage>
        <RowList
          at={[0, cue("Trừ đi", 3), cue("thì còn", 7)]}
          items={[
            { icon: Banknote, label: "Doanh thu", caption: "Bán hàng thu về" },
            { icon: Receipt, tone: "loss", label: "Trừ mọi chi phí", caption: "Giá vốn, lương, lãi vay, thuế" },
            { icon: Wallet, tone: "gain", label: "Lợi nhuận sau thuế", caption: "Phần thuộc về cổ đông" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Đừng nhầm" title={"Bán nhiều,\nvẫn có thể [lỗ]"} tone="loss" titleSize={84}>
      <Beats starts={[0, cue("Một công ty", 3)]} frames={frames}>
        <Row>
          <BigStat value="Doanh thu" label="Bán rất nhiều hàng" tone="gain" size={64} />
          <BigStat value="Chi phí" label="Còn cao hơn" tone="loss" size={64} />
        </Row>
        <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Kết quả" value="Vẫn có thể lỗ" valueTone="loss" valueSize={96} glowTone="loss" />
      </Beats>
    </SceneShell>
  ),
  scene4: ({ frames, cue }) => (
    <SceneShell kicker="Lợi nhuận trên mỗi cổ phiếu" title={"EPS\nlà [gì]?"} titleSize={100}>
      <Beats starts={[0, cue("Nó cho biết", 8)]} frames={frames}>
        <AnimatedUICard icon={Divide} label="EPS bằng" value="Lợi nhuận ÷ số cổ phiếu" valueTone="accent" valueSize={62} caption="Lợi nhuận sau thuế, số cổ phiếu đang lưu hành" glowTone="accent" />
        <AnimatedUICard icon={Coins} label="Mỗi cổ phiếu làm ra" value="Bao nhiêu đồng lãi" valueTone="gain" valueSize={76} caption="Trong một năm" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Khi đọc EPS" title={"Nhớ\n[ba điều]"}>
      <Stage>
        <RowList
          at={[cue("Một", 2), cue("Hai", 5), cue("Ba", 8, 1)]}
          items={[
            { icon: CalendarDays, label: "Tính trên 4 quý gần nhất", caption: "Phản ánh cả năm" },
            { icon: TriangleAlert, tone: "loss", label: "EPS âm: doanh nghiệp đang lỗ" },
            { icon: ChartLine, tone: "gain", label: "Xem qua nhiều năm", caption: "Tăng đều hay thất thường" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Phát hành thêm" title={"Thêm cổ phiếu,\nEPS [giảm]"} tone="loss" titleSize={84}>
      <Beats starts={[0, cue("nên EPS", 4)]} frames={frames}>
        <AnimatedUICard icon={Layers} label="Cùng một khoản lợi nhuận" value="Chia cho nhiều cổ phiếu hơn" valueTone="accent" valueSize={58} />
        <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Lợi nhuận không đổi" value="EPS có thể giảm" valueTone="loss" valueSize={86} glowTone="loss" />
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => {
    const later = cue("Năm sau", 9);
    return (
    <SceneShell kicker="Ví dụ, số giả định" title={"Một công ty\n[trên HOSE]"} tone="gain">
      <Beats starts={[0, later]} frames={frames}>
        <PriceLadder
          at={[0, cue("năm trăm", 4), cue("EPS là", 6)]}
          rows={[
            { label: "Lợi nhuận 4 quý", value: "1.000 tỷ đ", color: COLORS.text },
            { label: "Cổ phiếu lưu hành", value: "500 triệu", color: COLORS.accent },
            { label: "EPS", value: "2.000 đ", color: COLORS.gain },
          ]}
        />
        <PriceLadder
          at={[0, cue("sáu trăm", 12) - later, cue("chỉ còn", 14) - later]}
          rows={[
            { label: "Lợi nhuận 4 quý", value: "1.000 tỷ đ", color: COLORS.text },
            { label: "Cổ phiếu lưu hành", value: "625 triệu", color: COLORS.accent },
            { label: "EPS", value: "1.600 đ", color: COLORS.loss },
          ]}
          caption="Lợi nhuận giữ nguyên, EPS giảm"
        />
      </Beats>
    </SceneShell>
    );
  },
  scene8: Q41,
  scene9: A41,
});

// ===================== Bài 4.2: Vốn hóa thị trường =====================

const [Q42, A42] = quizScenes({
  question: "So quy mô,\nnhìn [số nào]?",
  options: [
    { key: "A", text: "Giá một cổ phiếu" },
    { key: "B", text: "Khối lượng khớp hôm nay" },
    { key: "C", text: "Vốn hóa thị trường" },
  ],
  answer: "C",
  answerTitle: "[C]: vốn hóa\nthị trường",
  task: { value: "So ô Vốn hóa", caption: "Tab Thông tin của hai mã giá chênh nhau" },
  taskCue: "Giờ hãy",
});

export const Bai42 = lessonComponent("4.2", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Giá cao" title={"Là công ty\n[lớn hơn]?"}>
      <Beats starts={[0, cue("Chưa chắc", 5)]} frames={frames}>
        <Row>
          <BigStat value="100.000 đ" label="Cổ phiếu X" tone="gain" size={68} />
          <BigStat value="20.000 đ" label="Cổ phiếu Y" tone="accent" size={68} />
        </Row>
        <AnimatedUICard icon={Search} label="Giá một cổ phiếu" value="Chưa chắc!" valueTone="accent" valueSize={130} caption="Không cho biết quy mô doanh nghiệp" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ frames, cue }) => (
    <SceneShell kicker="Để so quy mô" title={"Vốn hóa\n[thị trường]"}>
      <Beats starts={[0, cue("Đó là", 6)]} frames={frames}>
        <AnimatedUICard icon={Calculator} label="Vốn hóa bằng" value="Giá × số cổ phiếu" valueTone="accent" valueSize={76} caption="Số cổ phiếu đang lưu hành" glowTone="accent" />
        <AnimatedUICard icon={Building2} label="Giá thị trường trả cho" value="Cả doanh nghiệp" valueTone="gain" valueSize={90} caption="Đổi theo giá mỗi phiên" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Theo vốn hóa" title={"Ba\n[nhóm]"} titleSize={100}>
      <Stage>
        <RowList
          at={[cue("Vốn hóa lớn", 2), cue("vốn hóa vừa", 6), cue("Vốn hóa nhỏ", 8)]}
          items={[
            { icon: Landmark, tone: "gain", label: "Vốn hóa lớn", caption: "Đầu ngành, thường trong rổ VN30" },
            { icon: Building2, label: "Vốn hóa vừa" },
            { icon: TriangleAlert, tone: "loss", label: "Vốn hóa nhỏ", caption: "Biến động mạnh, thanh khoản thấp" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="VN-Index" title={"Vì sao mã lớn\n[kéo chỉ số]"} titleSize={84}>
      <Stage>
        <Column gap={20}>
          <VolumeCompare
            items={[
              { label: "Mã vốn hóa lớn", value: 100, color: COLORS.gain, note: "Ảnh hưởng nhiều" },
              { label: "Mã vốn hóa nhỏ", value: 12, color: COLORS.textMuted, note: "Ảnh hưởng ít" },
            ]}
            at={[0, cue("nên mã", 4)]}
          />
          <Note text="Chỉ số tính theo vốn hóa" color={COLORS.accent} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene5: () => (
    <SceneShell kicker="Nhưng nhớ" title={"Chỉ là\n[quy mô]"}>
      <Stage>
        <AnimatedUICard icon={Ruler} label="Vốn hóa chỉ cho biết" value="Quy mô" valueTone="accent" valueSize={130} caption="Không phải an toàn hay rẻ" glowTone="accent" />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Ví dụ, số giả định" title={"Công ty\n[X và Y]"} tone="gain">
      <Stage>
        <Column gap={24}>
          <PriceLadder
            at={[0, cue("mười nghìn tỷ", 5)]}
            rows={[
              { label: "X: 100.000 đ × 100 triệu", value: "", color: COLORS.text },
              { label: "Vốn hóa X", value: "10.000 tỷ", color: COLORS.accent },
            ]}
          />
          <PriceLadder
            at={[cue("Công ty Y", 6), cue("bốn mươi", 10)]}
            rows={[
              { label: "Y: 20.000 đ × 2 tỷ", value: "", color: COLORS.text },
              { label: "Vốn hóa Y", value: "40.000 tỷ", color: COLORS.gain },
            ]}
          />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene7: ({ cue }) => (
    <SceneShell kicker="Giá thấp hơn năm lần" title={"Nhưng Y lớn\n[gấp bốn]"} tone="gain">
      <Stage>
        <VolumeCompare
          items={[
            { label: "X", value: 10, color: COLORS.accent, note: "10.000 tỷ" },
            { label: "Y", value: 40, color: COLORS.gain, note: "40.000 tỷ" },
          ]}
          at={[0, cue("nhưng", 2)]}
        />
      </Stage>
    </SceneShell>
  ),
  scene8: Q42,
  scene9: A42,
});

// ===================== Bài 4.3: Chỉ số P/E =====================

const [Q43, A43] = quizScenes({
  question: "Giá 40.000 đ,\nEPS 4.000 đ: [P/E]?",
  titleSize: 80,
  options: [
    { key: "A", text: "10" },
    { key: "B", text: "4" },
    { key: "C", text: "160" },
  ],
  answer: "A",
  answerTitle: "[A]:\nP/E bằng 10",
  task: { value: "So P/E cùng ngành", caption: "Tab Thông tin, ngành ghi ở đầu khung" },
  taskCue: "Giờ hãy",
});

export const Bai43 = lessonComponent("4.3", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Cùng giá 30.000 đ" title={"Sao lại\n[đắt gấp đôi]?"}>
      <Beats starts={[0, cue("Bí mật", 4)]} frames={frames}>
        <Row>
          <BigStat value="30.000 đ" label="Cổ phiếu A" tone="accent" size={68} />
          <BigStat value="30.000 đ" label="Cổ phiếu B" tone="accent" size={68} />
        </Row>
        <AnimatedUICard icon={Scale} label="Bí mật nằm ở" value="Chỉ số P/E" valueTone="accent" valueSize={120} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ frames, cue }) => (
    <SceneShell kicker="Định nghĩa" title={"P/E\nlà [gì]?"} titleSize={100}>
      <Beats starts={[0, cue("Nó cho biết", 4)]} frames={frames}>
        <AnimatedUICard icon={Divide} label="P/E bằng" value="Giá ÷ EPS" valueTone="accent" valueSize={110} glowTone="accent" />
        <AnimatedUICard icon={Coins} label="Thị trường đang trả" value="Bao nhiêu cho 1 đồng lãi" valueTone="gain" valueSize={62} glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Đọc đơn giản" title={"P/E bằng\n[10]"}>
      <Stage>
        <Row>
          <BigStat value="10 đồng" label="Giá cổ phiếu bạn trả" tone="accent" size={84} delay={cue("mười đồng", 3)} />
          <BigStat value="1 đồng" label="Lợi nhuận một năm" tone="gain" size={84} delay={cue("một đồng", 5)} />
        </Row>
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Dùng P/E" title={"So cho\n[đúng]"}>
      <Stage>
        <RowList
          at={[0, cue("So với chính", 6), cue("Và nếu", 9)]}
          items={[
            { icon: Layers, label: "So với mã cùng ngành", caption: "Mỗi ngành một mức P/E thường gặp" },
            { icon: History, label: "So với chính mã đó trong quá khứ" },
            { icon: TriangleAlert, tone: "loss", label: "EPS âm: không tính P/E", caption: "Trên app ô này hiện dấu gạch" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ frames, cue }) => (
    <SceneShell kicker="Cao hay thấp" title={"P/E thấp\n[chưa chắc rẻ]"} titleSize={84}>
      <Beats starts={[0, cue("Nên P/E", 8)]} frames={frames}>
        <Row>
          <AnimatedUICard icon={TrendingUp} iconTone="gain" label="P/E cao" value="Kỳ vọng lãi tăng" valueTone="gain" valueSize={50} />
          <AnimatedUICard delay={cue("P/E thấp", 4)} icon={TrendingDown} iconTone="loss" label="P/E thấp" value="Lo lãi sắp giảm" valueTone="loss" valueSize={50} />
        </Row>
        <AnimatedUICard icon={Search} label="P/E chỉ là" value="Điểm bắt đầu để hỏi" valueTone="accent" valueSize={74} caption="Không phải rẻ hay đắt" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Nhớ rằng" title={"Quá khứ và\n[kỳ vọng]"}>
      <Stage>
        <Column gap={24}>
          <Row>
            <AnimatedUICard icon={History} label="EPS" value="Quá khứ" valueTone="accent" valueSize={66} />
            <AnimatedUICard delay={cue("còn giá", 3)} icon={Telescope} iconTone="gain" label="Giá" value="Kỳ vọng" valueTone="gain" valueSize={66} />
          </Row>
          <Note text="Lợi nhuận đổi thì P/E cũng đổi" color={COLORS.accent} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ, số giả định" title={"Hai mã\n[cùng ngành]"} tone="gain">
      <Beats starts={[0, cue("Muốn hiểu", 9)]} frames={frames}>
        <PriceLadder
          at={[0, cue("Cổ phiếu B", 4)]}
          rows={[
            { label: "A: 30.000 ÷ 3.000", value: "P/E 10", color: COLORS.accent },
            { label: "B: 30.000 ÷ 1.500", value: "P/E 20", color: COLORS.loss },
          ]}
          caption="Cùng giá, B trả gấp đôi cho mỗi đồng lợi nhuận"
        />
        <AnimatedUICard icon={Search} label="Muốn hiểu vì sao" value="Xem lợi nhuận của B" valueTone="accent" valueSize={74} caption="Đang tăng hay đang giảm" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q43,
  scene9: A43,
});

// ===================== Bài 4.4: Cổ tức và giá điều chỉnh =====================

const [Q44, A44] = quizScenes({
  question: "Cổ tức 15%:\n[nhận bao nhiêu]?",
  titleSize: 84,
  options: [
    { key: "A", text: "15% giá đang giao dịch" },
    { key: "B", text: "15.000 đ" },
    { key: "C", text: "1.500 đ" },
  ],
  answer: "C",
  answerTitle: "[C]:\n1.500 đồng",
  task: { value: "Xem giá đã điều chỉnh", caption: "Biểu đồ một mã từng chia cổ tức" },
  taskCue: "Giờ hãy",
});

export const Bai44 = lessonComponent("4.4", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Nhận cổ tức" title={"Có giàu\n[thêm]?"}>
      <Beats starts={[0, cue("Vì giá", 5)]} frames={frames}>
        <BigStat value="+2.000.000 đ" label="Cổ tức vừa nhận" tone="gain" size={100} />
        <AnimatedUICard icon={Scale} label="Tổng tài sản gần như không đổi, vì" value="Tham chiếu đã điều chỉnh" valueTone="accent" valueSize={60} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Lợi nhuận chia cổ đông" title={"Hai hình thức\n[cổ tức]"} titleSize={84}>
      <Stage>
        <RowList
          at={[cue("cổ tức tiền", 5), cue("bằng cổ phiếu", 8)]}
          items={[
            { icon: Banknote, tone: "gain", label: "Cổ tức tiền mặt", caption: "Chuyển thẳng vào tài khoản" },
            { icon: Gift, label: "Cổ tức bằng cổ phiếu", caption: "Nhận thêm cổ phiếu" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Ở Việt Nam" title={"Tính theo\n[mệnh giá]"}>
      <Beats starts={[0, cue("Cổ tức tiền", 5)]} frames={frames}>
        <BigStat value="10.000 đ" label="Mệnh giá một cổ phiếu" tone="accent" size={120} />
        <AnimatedUICard icon={Calculator} label="Cổ tức tiền mặt 10%" value="1.000 đ / cổ phiếu" valueTone="gain" valueSize={80} caption="Dù giá trên sàn là bao nhiêu" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Muốn nhận cổ tức" title={"Ngày không\n[hưởng quyền]"}>
      <Stage>
        <RowList
          at={[0, cue("Vào ngày", 5)]}
          items={[
            { icon: CalendarDays, label: "Sở hữu trước ngày đó", caption: "Ngày giao dịch không hưởng quyền" },
            { icon: TrendingDown, tone: "loss", label: "Tham chiếu giảm đúng phần chia", caption: "Sàn điều chỉnh vào chính ngày đó" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ frames, cue }) => (
    <SceneShell kicker="Vì vậy" title={"Không phải\n[cho không]"}>
      <Beats starts={[0, cue("Điều làm", 6)]} frames={frames}>
        <AnimatedUICard icon={Scale} label="Cổ phiếu cộng cổ tức" value="Gần như không đổi" valueTone="accent" valueSize={84} caption="Ngay ngày không hưởng quyền" glowTone="accent" />
        <AnimatedUICard icon={ChartColumn} iconTone="gain" label="Điều làm bạn giàu lên" value="Lợi nhuận doanh nghiệp" valueTone="gain" valueSize={66} caption="Tạo ra theo thời gian" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Trên biểu đồ" title={"Giá\n[điều chỉnh]"}>
      <Stage>
        <Column gap={24}>
          <Row>
            <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Chưa điều chỉnh" value="Rơi giá giả" valueTone="loss" valueSize={48} />
            <AnimatedUICard delay={cue("các phiên", 3)} icon={History} iconTone="gain" label="Đã điều chỉnh" value="Tính lại" valueTone="gain" valueSize={48} caption="Các phiên cũ" />
          </Row>
          <Note text="Ứng dụng này dùng giá đã điều chỉnh" color={COLORS.accent} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => {
    const paid = cue("Bạn nhận", 9);
    return (
    <SceneShell kicker="Ví dụ, số giả định" title={"Cổ tức\n[20%]"} tone="gain">
      <Beats starts={[0, paid]} frames={frames}>
        <PriceLadder
          at={[0, cue("hai nghìn đồng", 6)]}
          rows={[
            { label: "Đóng cửa trước ngày", value: "50.000 đ", color: COLORS.text },
            { label: "Cổ tức mỗi cổ phiếu", value: "2.000 đ", color: COLORS.gain },
          ]}
          caption="1.000 cổ phiếu, cổ tức tiền mặt 20%"
        />
        <PriceLadder
          at={[0, cue("còn giá", 12) - paid]}
          rows={[
            { label: "Bạn nhận (trước thuế)", value: "2.000.000 đ", color: COLORS.gain },
            { label: "Tham chiếu hôm sau", value: "48.000 đ", color: COLORS.accent },
          ]}
        />
      </Beats>
    </SceneShell>
    );
  },
  scene8: Q44,
  scene9: A44,
});
