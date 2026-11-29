import React from "react";
import {
  Building2,
  ChartCandlestick,
  ChartLine,
  ChartPie,
  CircleHelp,
  Cog,
  Factory,
  FlaskConical,
  Gauge,
  GraduationCap,
  Landmark,
  Layers,
  Megaphone,
  Ruler,
  Store,
  UserRound,
  Users,
  Wallet,
  Waves,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { VersusComparison } from "../../components/VersusComparison";
import { Beats, BigStat, Column, Flow, Row, RowList, SceneShell, Stage, Tag, Wiggle, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { BandBars, DotGrid } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 1 khóa Nhập môn (docs/intro/chapter-01-thi-truong.md), bài 1.2 đến 1.4. Bài 1.1 ở ../NhapMon11.tsx.
 * Kịch bản ở scripts/nhap-mon/<bài>/sceneN.txt; nhịp hình đặt theo cụm từ của lời đọc (`cue`).
 */

// ===================== Bài 1.2: Vì sao công ty phát hành cổ phiếu =====================

const [Q12, A12] = quizScenes({
  question: "Tiền của bạn\n[đi vào đâu]?",
  options: [
    { key: "A", text: "Vào tài khoản công ty" },
    { key: "B", text: "Vào tay nhà đầu tư bán" },
    { key: "C", text: "Vào quỹ của sàn giao dịch" },
  ],
  answer: "B",
  answerTitle: "[B]: vào tay\nngười bán",
  task: { value: "Xem mã thuộc sàn nào", caption: "Mở trang một mã bất kỳ trên app" },
  taskCue: "Giờ hãy",
});

export const Bai12 = lessonComponent("1.2", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Mua cổ phiếu trên sàn" title={"Tiền của bạn\n[đi đâu]?"}>
      <Beats starts={[0, cue("Câu trả lời", 4.5)]} frames={frames}>
        <Flow left={{ icon: Users, label: "Bạn" }} right={{ icon: Building2, label: "Công ty?" }} top={{ label: "Tiền mua cổ phiếu" }} />
        <AnimatedUICard icon={CircleHelp} label="Câu trả lời" value="Không hẳn!" valueTone="accent" valueSize={110} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Muốn lớn lên" title={"Công ty\ncần [vốn]"}>
      <Stage>
        <RowList
          at={[cue("xây", 1), cue("mở", 2), cue("mua", 3), cue("nghiên cứu", 4)]}
          items={[
            { icon: Factory, label: "Xây nhà máy" },
            { icon: Store, label: "Mở cửa hàng" },
            { icon: Cog, label: "Mua máy móc" },
            { icon: FlaskConical, label: "Nghiên cứu sản phẩm mới" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Lấy vốn ở đâu" title={"Ba nguồn\n[vốn chính]"}>
      <Stage>
        <RowList
          at={[cue("Thứ nhất", 0.5), cue("Thứ hai", 4), cue("Thứ ba", 10)]}
          items={[
            { icon: Wallet, label: "1. Tiền của chủ sở hữu", caption: "Đã có sẵn" },
            { icon: Landmark, tone: "loss", label: "2. Đi vay, phát hành trái phiếu", caption: "Trả lãi và hoàn gốc đúng hạn" },
            { icon: ChartCandlestick, tone: "gain", label: "3. Phát hành cổ phiếu", caption: "Huy động tiền từ nhiều nhà đầu tư" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ frames, cue }) => {
    const trade = cue("Đổi lại", 6);
    return (
      <SceneShell kicker="Khác biệt lớn nhất" title={"Không phải\n[hoàn trả]"} tone="gain">
        <Beats starts={[0, trade]} frames={frames}>
          <VersusComparison
            left={{ title: "Đi vay", verdict: "Trả gốc và lãi", tone: "loss", icon: Landmark, score: 0 }}
            right={{ title: "Cổ phiếu", verdict: "Không hoàn trả", tone: "gain", icon: ChartCandlestick, score: 0 }}
            rightAt={cue("cổ phiếu", 1.5)}
          />
          <AnimatedUICard icon={ChartPie} label="Đổi lại" value="Chia quyền sở hữu" valueTone="accent" valueSize={76} caption="Chủ cũ nắm tỷ lệ nhỏ hơn" glowTone="accent" />
        </Beats>
      </SceneShell>
    );
  },
  scene5: ({ frames, cue }) => (
    <SceneShell kicker="Lần đầu ra công chúng" title={"[IPO]\nlà gì?"} titleSize={110}>
      <Beats starts={[0, cue("Sau IPO", 6)]} frames={frames}>
        <AnimatedUICard icon={Megaphone} label="Initial Public Offering" value="IPO" valueTone="accent" valueSize={130} caption="Chào bán cổ phiếu lần đầu ra công chúng" />
        <AnimatedUICard icon={Landmark} iconTone="gain" label="Sau IPO" value="Niêm yết trên sàn" valueTone="gain" valueSize={80} caption="Cổ phiếu được mua bán hằng ngày" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Hai thị trường" title={"Sơ cấp và\n[thứ cấp]"}>
      <Beats starts={[0, cue("Còn khi", 5)]} frames={frames}>
        <Column>
          <Tag text="Thị trường sơ cấp" />
          <Flow left={{ icon: Users, label: "Nhà đầu tư" }} right={{ icon: Building2, label: "Công ty" }} top={{ label: "Tiền mua cổ phiếu mới" }} />
          <div style={{ fontSize: 32, fontWeight: 700, color: COLORS.gain, textAlign: "center" }}>Công ty có thêm vốn</div>
        </Column>
        <Column>
          <Tag text="Thị trường thứ cấp" tone="gain" />
          <Flow
            left={{ icon: Users, label: "Người mua" }}
            right={{ icon: UserRound, label: "Người bán" }}
            top={{ label: "Tiền" }}
            bottom={{ label: "Cổ phiếu", at: 24 }}
          />
          <div style={{ fontSize: 32, fontWeight: 700, color: COLORS.textMuted, textAlign: "center" }}>Công ty không nhận thêm tiền</div>
        </Column>
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ Việt Nam" title={"Mua HPG\n[trên sàn]"} tone="gain">
      <Beats starts={[0, cue("Phần lớn", 9)]} frames={frames}>
        <Column>
          <Flow left={{ icon: Users, label: "Bạn" }} right={{ icon: UserRound, label: "Cổ đông bán" }} top={{ label: "Tiền của bạn", at: 20 }} />
          <div style={{ fontSize: 34, fontWeight: 800, color: COLORS.accent, textAlign: "center" }}>Tiền vào tay người bán, không vào công ty</div>
        </Column>
        <AnimatedUICard icon={ChartCandlestick} label="Giao dịch hằng ngày trên bảng giá" value="Phần lớn là thứ cấp" valueTone="gain" valueSize={72} glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene8: Q12,
  scene9: A12,
});

// ===================== Bài 1.3: HOSE, HNX và UPCoM =====================

const BANDS = [
  { name: "HOSE", pct: 7, color: COLORS.gain },
  { name: "HNX", pct: 10, color: COLORS.accent },
  { name: "UPCoM", pct: 15, color: COLORS.loss },
];

const [Q13, A13] = quizScenes({
  question: "Biên độ ngày\n[rộng nhất]?",
  options: [
    { key: "A", text: "HOSE" },
    { key: "B", text: "HNX" },
    { key: "C", text: "UPCoM" },
  ],
  answer: "C",
  answerTitle: "[C]: UPCoM\n±15%",
  task: { value: "Ghi lại sàn của một mã", caption: "Nhớ biên độ tương ứng của sàn" },
  taskCue: "Giờ hãy",
});

export const Bai13 = lessonComponent("1.3", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Cùng là cổ phiếu" title={"[7%] hay\n[15%]\nmỗi ngày?"} titleSize={100}>
      <Beats starts={[0, cue("Bí mật", 5)]} frames={frames}>
        <Row>
          <BigStat value="±7%" label="Mã này" tone="gain" size={110} />
          <BigStat value="±15%" label="Mã kia" tone="loss" size={110} delay={cue("mười lăm", 3)} />
        </Row>
        <AnimatedUICard icon={Landmark} label="Bí mật nằm ở" value="Sàn niêm yết" valueTone="accent" valueSize={96} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Ba nơi giao dịch" title={"[HOSE]\nsàn lớn nhất"}>
      <Stage>
        <AnimatedUICard icon={Building2} iconTone="gain" label="Sở Giao dịch Chứng khoán TP.HCM" value="HOSE" valueTone="gain" valueSize={130} caption="Phần lớn doanh nghiệp lớn, vốn hóa cao" glowTone="gain" />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Hai nơi còn lại" title={"[HNX] và\n[UPCoM]"}>
      <Stage>
        <RowList
          at={[0, cue("Còn UPCoM", 5)]}
          items={[
            { icon: Building2, label: "HNX: Sở Giao dịch Chứng khoán Hà Nội", caption: "Doanh nghiệp quy mô vừa và nhỏ hơn" },
            { icon: Store, tone: "loss", label: "UPCoM: do HNX tổ chức", caption: "Điều kiện nhẹ nhất, biến động mạnh hơn, ít người giao dịch hơn" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Hình dung đơn giản" title={"Ba khu\n[mua sắm]"}>
      <Stage>
        <RowList
          at={[cue("HOSE", 1.5), cue("HNX", 5), cue("còn UPCoM", 7)]}
          items={[
            { icon: Building2, tone: "gain", label: "HOSE: khu thương mại lớn", caption: "Tiêu chuẩn khắt khe" },
            { icon: Store, label: "HNX: khu vừa tầm" },
            { icon: Layers, tone: "loss", label: "UPCoM: khu chợ mới mở", caption: "Doanh nghiệp bước đầu ra công chúng" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Thứ nhất" title={"[Biên độ]\nmỗi ngày"}>
      <Stage>
        <BandBars bands={BANDS} at={[cue("HOSE", 3), cue("HNX", 5), cue("UPCoM", 6.5)]} caption="So với giá tham chiếu" />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Thứ hai" title={"[Thanh khoản]\nkhác nhau"} titleSize={84}>
      <Stage>
        <RowList
          at={[0, cue("Và mỗi", 4)]}
          items={[
            { icon: Waves, label: "Sàn nhỏ có thể khó mua bán nhanh", caption: "ở mức giá mong muốn" },
            { icon: Landmark, tone: "gain", label: "Mỗi mã chỉ thuộc một sàn", caption: "tại một thời điểm" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ Việt Nam" title={"Cùng HOSE,\ncùng [±7%]"} tone="gain">
      <Beats starts={[0, cue("Một cổ phiếu", 6)]} frames={frames}>
        <AnimatedUICard icon={Building2} iconTone="gain" label="Niêm yết trên HOSE" value="VCB · FPT · HPG · VNM" valueTone="gain" valueSize={68} caption="Biên độ ngày giống nhau: ±7%" />
        <BigStat value="±15%" label="Một cổ phiếu ở UPCoM, trong một phiên" tone="loss" size={140} />
      </Beats>
    </SceneShell>
  ),
  scene8: Q13,
  scene9: A13,
});

// ===================== Bài 1.4: VN-Index và VN30 =====================

const [Q14, A14] = quizScenes({
  question: "VN-Index tăng:\nđiều gì [chắc]?",
  options: [
    { key: "A", text: "Mọi cổ phiếu đều tăng" },
    { key: "B", text: "Mã bạn nắm chắc chắn tăng" },
    { key: "C", text: "Nhìn chung giá trên HOSE đi lên" },
  ],
  answer: "C",
  answerTitle: "[C]: nhìn\nchung đi lên",
  task: { value: "Xem VN-Index", caption: "Vào mục Thị trường trên app" },
  taskCue: "Giờ hãy",
});

export const Bai14 = lessonComponent("1.4", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Bản tin chứng khoán" title={"Chỉ số tăng,\nmã bạn [giảm]?"} tone="loss" titleSize={88}>
      <Beats starts={[0, cue("nhưng", 2.5)]} frames={frames}>
        <BigStat value="+10 điểm" label="VN-Index" tone="gain" size={110} />
        <Row>
          <BigStat value="+10 điểm" label="VN-Index" tone="gain" size={70} />
          <BigStat value="Giảm" label="Cổ phiếu của bạn" tone="loss" size={70} />
        </Row>
      </Beats>
    </SceneShell>
  ),
  scene2: () => (
    <SceneShell kicker="Chỉ số là gì" title={"Điểm trung\nbình [cả lớp]"}>
      <Stage>
        <AnimatedUICard icon={GraduationCap} label="Con số tổng hợp" value="Chỉ số" valueTone="accent" valueSize={120} caption="Thị trường nói chung đi lên hay đi xuống">
          <Wiggle width={420} height={100} />
        </AnimatedUICard>
      </Stage>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Sàn HOSE" title={"[VN-Index]"} titleSize={110}>
      <Stage>
        <RowList
          at={[0, cue("Cổ phiếu có", 4.5)]}
          items={[
            { icon: ChartLine, label: "Biến động giá cổ phiếu trên HOSE", caption: "Phản ánh chung cả sàn" },
            { icon: Gauge, tone: "gain", label: "Vốn hóa lớn ảnh hưởng nhiều hơn", caption: "Cổ phiếu nhỏ ảnh hưởng ít" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Rổ cổ phiếu lớn" title={"[VN30]"} titleSize={120}>
      <Stage>
        <DotGrid count={30} cols={10} label="30 cổ phiếu trên HOSE" caption={"Vốn hóa lớn, thanh khoản tốt · rà soát định kỳ"} at={cue("rổ", 0.5)} />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Hiểu đúng thứ nhất" title={"Chỉ số tăng\n[chưa chắc]\nmã tăng"} tone="loss" titleSize={88}>
      <Stage>
        <Row>
          <BigStat value="Vài mã lớn" label="tăng mạnh" tone="gain" size={62} delay={cue("Có ngày", 4)} />
          <BigStat value="Nhiều mã nhỏ" label="giảm" tone="loss" size={62} delay={cue("trong khi", 6)} />
        </Row>
      </Stage>
    </SceneShell>
  ),
  scene6: () => (
    <SceneShell kicker="Hiểu đúng thứ hai" title={"Điểm không\nphải [giá tiền]"} titleSize={88}>
      <Stage>
        <AnimatedUICard icon={Ruler} label="Điểm chỉ số" value="Chỉ để so sánh" valueTone="accent" valueSize={88} caption="với chính nó ở các thời điểm khác" />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => (
    <SceneShell kicker="Ví dụ Việt Nam" title={"Ngân hàng\n[kéo] chỉ số"} tone="gain">
      <Beats starts={[0, cue("Vì vậy", 7)]} frames={frames}>
        <Flow left={{ icon: Landmark, label: "Ngân hàng VN30" }} right={{ icon: ChartLine, label: "VN-Index" }} top={{ label: "Tăng mạnh, kéo lên", tone: "gain" }} />
        <RowList
          at={[0, cue("còn VN30", 11) - cue("Vì vậy", 7)]}
          items={[
            { icon: ChartLine, label: "VN-Index: bối cảnh chung" },
            { icon: Layers, tone: "gain", label: "VN30: nhóm cổ phiếu lớn nhất" },
          ]}
        />
      </Beats>
    </SceneShell>
  ),
  scene8: Q14,
  scene9: A14,
});

