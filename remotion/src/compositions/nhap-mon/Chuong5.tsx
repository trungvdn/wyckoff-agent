import React from "react";
import {
  Ban,
  BookOpen,
  Brain,
  Building2,
  FlaskConical,
  Globe,
  HandCoins,
  Hourglass,
  Landmark,
  Layers,
  ListChecks,
  NotebookPen,
  PiggyBank,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { Beats, BigStat, Column, Flow, Row, RowList, SceneShell, Stage, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { PriceLadder } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 5 khóa Nhập môn (docs/intro/chapter-05-rui-ro.md), bài 5.1 đến 5.3.
 * Mọi con số trong hình là số giả định của bài học, không phải khuyến nghị mua bán.
 */

const Note: React.FC<{ text: string; color?: string }> = ({ text, color = COLORS.textMuted }) => (
  <div style={{ fontSize: 34, fontWeight: 800, color, textAlign: "center" }}>{text}</div>
);

// ===================== Bài 5.1: Đừng bỏ hết trứng vào một giỏ =====================

const [Q51, A51] = quizScenes({
  question: "Đa dạng hóa\ngiảm [rủi ro nào]?",
  titleSize: 84,
  options: [
    { key: "A", text: "Rủi ro chung của thị trường" },
    { key: "B", text: "Rủi ro riêng từng doanh nghiệp" },
    { key: "C", text: "Mọi loại rủi ro" },
  ],
  answer: "B",
  answerTitle: "[B]: rủi ro\nriêng",
  task: { value: "Xem cơ cấu tài sản", caption: "Đầu tư giả lập, tab Tài sản" },
  taskCue: "Giờ hãy",
});

export const Bai51 = lessonComponent("5.1", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Dồn hết vào một mã" title={"Một tin xấu,\n[mất 30%]"} tone="loss" titleSize={84}>
      <Beats starts={[0, cue("Có cách", 7)]} frames={frames}>
        <BigStat value="−30%" label="Một mã giảm, cả tài khoản giảm theo" tone="loss" size={150} />
        <AnimatedUICard icon={ShieldAlert} label="Có cách nào" value="Bớt đau hơn?" valueTone="accent" valueSize={110} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Mỗi cổ phiếu mang" title={"Hai loại\n[rủi ro]"}>
      <Stage>
        <RowList
          at={[cue("Rủi ro riêng", 2), cue("Và rủi ro", 7)]}
          items={[
            { icon: Building2, label: "Rủi ro riêng của doanh nghiệp", caption: "Lợi nhuận sụt, sai phạm, mất hợp đồng" },
            { icon: Globe, tone: "loss", label: "Rủi ro chung của thị trường", caption: "Lãi suất tăng, kinh tế chậm lại" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: () => (
    <SceneShell kicker="Cách giảm đau" title={"Đa dạng\n[hóa]"}>
      <Stage>
        <AnimatedUICard icon={Layers} label="Chia vốn cho" value="Nhiều mã, nhiều ngành" valueTone="accent" valueSize={60} caption="Một mã gặp chuyện không kéo sập cả tài khoản" glowTone="accent" />
      </Stage>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Đa dạng hóa" title={"Giảm được gì,\n[không giảm gì]"} titleSize={84}>
      <Stage>
        <Column gap={24}>
          <Row>
            <AnimatedUICard icon={TrendingDown} iconTone="gain" label="Giảm được" value="Rủi ro riêng" valueTone="gain" valueSize={54} />
            <AnimatedUICard delay={cue("nhưng", 3)} icon={Globe} iconTone="loss" label="Không xóa được" value="Rủi ro chung" valueTone="loss" valueSize={54} />
          </Row>
          <Note text="Cả thị trường giảm, danh mục nhiều mã vẫn giảm" color={COLORS.accent} />
        </Column>
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Cho người mới" title={"Ba\n[nguyên tắc]"}>
      <Stage>
        <RowList
          at={[cue("Một", 3), cue("Hai", 6), cue("Ba", 10, 1)]}
          items={[
            { icon: Target, label: "Giới hạn mỗi mã", caption: "Quyết định trước tỷ lệ tối đa của vốn" },
            { icon: Layers, label: "Khác ngành", caption: "Năm mã ngân hàng vẫn gần như một giỏ" },
            { icon: PiggyBank, tone: "gain", label: "Giữ một phần tiền mặt" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ cue }) => (
    <SceneShell kicker="Nhưng cũng đừng" title={"Ôm [quá nhiều]\nmã một lúc"}>
      <Stage>
        <Row>
          <BigStat value="Vài mã" label="Hiểu rõ từng mã" tone="gain" size={76} delay={cue("Với người", 3)} />
          <BigStat value="20 mã" label="Không biết gì" tone="loss" size={76} delay={cue("hai mươi", 5)} />
        </Row>
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => {
    const split = cue("Chia đều", 7);
    return (
      <SceneShell kicker="Ví dụ, số giả định" title={"Vốn\n[100 triệu]"} tone="gain">
        <Beats starts={[0, split]} frames={frames}>
          <PriceLadder
            at={[0, cue("ba mươi triệu", 5)]}
            rows={[
              { label: "Dồn vào một mã", value: "100 triệu", color: COLORS.text },
              { label: "Mã đó giảm 30%", value: "−30 triệu", color: COLORS.loss },
            ]}
          />
          <PriceLadder
            at={[0, cue("sáu triệu", 12) - split]}
            rows={[
              { label: "Năm mã, năm ngành", value: "20 triệu/mã", color: COLORS.text },
              { label: "Một mã giảm 30%", value: "−6 triệu", color: COLORS.accent },
            ]}
            caption="Chỉ mất 6% tổng vốn"
          />
        </Beats>
      </SceneShell>
    );
  },
  scene8: Q51,
  scene9: A51,
});

// ===================== Bài 5.2: Viết quy tắc bán trước khi mua =====================

const [Q52, A52] = quizScenes({
  question: "Lỗ 50%: cần\nlãi [bao nhiêu]?",
  titleSize: 84,
  options: [
    { key: "A", text: "50%" },
    { key: "B", text: "75%" },
    { key: "C", text: "100%" },
  ],
  answer: "C",
  answerTitle: "[C]: lãi\n100%",
  task: { value: "Đặt Chốt lỗ, Chốt lãi", caption: "Một mã đang giữ trong Đầu tư giả lập" },
  taskCue: "Giờ hãy",
});

export const Bai52 = lessonComponent("5.2", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Lỗ một nửa" title={"Cần lãi\n[bao nhiêu]?"}>
      <Beats starts={[0, cue("Không phải", 3)]} frames={frames}>
        <BigStat value="−50%" label="Tài khoản lỗ một nửa" tone="loss" size={150} />
        <BigStat value="+100%" label="Lãi cần để hòa vốn" tone="gain" size={150} />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ cue }) => (
    <SceneShell kicker="Lỗ và lãi" title={"Không\n[đối xứng]"}>
      <Stage>
        <PriceLadder
          at={[cue("Lỗ mười", 2), cue("Lỗ hai mươi", 5), cue("Lỗ năm mươi", 8)]}
          rows={[
            { label: "Lỗ 10%", value: "cần lãi ~11%", color: COLORS.text },
            { label: "Lỗ 20%", value: "cần lãi 25%", color: COLORS.accent },
            { label: "Lỗ 50%", value: "cần lãi 100%", color: COLORS.loss },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Sai lầm đắt nhất" title={"Để lỗ nhỏ\n[phình to]"} tone="loss">
      <Beats starts={[0, cue("Cách chống", 5)]} frames={frames}>
        <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Người mới hay mắc" value="Lỗ nhỏ thành lỗ lớn" valueTone="loss" valueSize={76} glowTone="loss" />
        <AnimatedUICard icon={NotebookPen} label="Cách chống lại" value="Viết quy tắc bán" valueTone="accent" valueSize={90} caption="Ngay lúc mua, khi còn tỉnh táo" glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene4: ({ cue }) => (
    <SceneShell kicker="Hai quy tắc" title={"Chốt lỗ,\n[chốt lãi]"}>
      <Stage>
        <Row>
          <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Chốt lỗ" value="Giảm tới mức" valueTone="loss" valueSize={44} caption="Ví dụ −8% giá vốn" />
          <AnimatedUICard delay={cue("Chốt lãi", 7)} icon={TrendingUp} iconTone="gain" label="Chốt lãi" value="Tăng tới mức" valueTone="gain" valueSize={44} caption="Một phần hay hết" />
        </Row>
      </Stage>
    </SceneShell>
  ),
  scene5: ({ frames, cue }) => (
    <SceneShell kicker="Kế hoạch" title={"Thắng\n[cảm xúc]"}>
      <Beats starts={[0, cue("Quy tắc đã", 6), cue("Nhưng dời", 10)]} frames={frames}>
        <Row>
          <AnimatedUICard icon={Brain} iconTone="loss" label="Giá giảm" value="Chờ thêm..." valueTone="loss" valueSize={52} />
          <AnimatedUICard delay={cue("Khi giá tăng", 3)} icon={Brain} iconTone="gain" label="Giá tăng" value="Giữ thêm..." valueTone="gain" valueSize={52} />
        </Row>
        <AnimatedUICard icon={ListChecks} label="Quy tắc đã viết" value="Làm theo kế hoạch" valueTone="accent" valueSize={84} caption="Thay vì cảm xúc" glowTone="accent" />
        <AnimatedUICard icon={Ban} iconTone="loss" label="Dời mức chốt lỗ mỗi lần chạm" value="Là không có quy tắc" valueTone="loss" valueSize={70} glowTone="loss" />
      </Beats>
    </SceneShell>
  ),
  scene6: () => (
    <SceneShell kicker="Thói quen nhỏ" title={"Nhật ký\n[giao dịch]"}>
      <Stage>
        <AnimatedUICard icon={BookOpen} label="Mỗi lệnh ghi lại" value="Lý do mua, lý do bán" valueTone="accent" valueSize={70} caption="Sau vài chục lệnh: biết mình hay sai ở đâu" glowTone="accent" />
      </Stage>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => {
    const hold = cue("Nếu giữ", 9);
    return (
      <SceneShell kicker="Ví dụ, giá giả định" title={"Mua\n[FPT]"} tone="gain">
        <Beats starts={[0, hold]} frames={frames}>
          <PriceLadder
            at={[0, cue("chín mươi hai", 4), cue("tám triệu", 7)]}
            rows={[
              { label: "Mua 1.000 cổ phiếu", value: "100.000 đ", color: COLORS.text },
              { label: "Chốt lỗ viết trước", value: "92.000 đ", color: COLORS.accent },
              { label: "Bán ở chốt lỗ", value: "−8 triệu đ", color: COLORS.loss },
            ]}
            caption="Trước phí"
          />
          <PriceLadder
            at={[0, cue("năm mươi triệu", 12) - hold]}
            rows={[
              { label: "Không bán, giữ tới", value: "50.000 đ", color: COLORS.text },
              { label: "Khoản lỗ", value: "−50 triệu đ", color: COLORS.loss },
            ]}
            caption="Cần giá tăng gấp đôi mới hòa vốn"
          />
        </Beats>
      </SceneShell>
    );
  },
  scene8: Q52,
  scene9: A52,
});

// ===================== Bài 5.3: Margin, đòn bẩy hai chiều =====================

const [Q53, A53] = quizScenes({
  question: "Vay một nửa,\ngiá [−10%]?",
  options: [
    { key: "A", text: "Vốn giảm 5%" },
    { key: "B", text: "Vốn giảm 20%" },
    { key: "C", text: "Vốn giảm 10%" },
  ],
  answer: "B",
  answerTitle: "[B]: vốn\ngiảm 20%",
  task: { value: "Bật dùng margin", caption: "Tài khoản Tập luyện, mã VN30, xem sức mua" },
  taskCue: "Giờ hãy",
});

export const Bai53 = lessonComponent("5.3", {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Vay để mua gấp đôi" title={"Lãi gấp đôi,\n[lỗ gấp đôi]"} titleSize={84}>
      <Beats starts={[0, cue("Nghe hấp dẫn", 4), cue("Đó là", 7)]} frames={frames}>
        <BigStat value="×2" label="Số cổ phiếu mua được" tone="accent" size={170} />
        <Row>
          <BigStat value="Lãi ×2" label="Khi giá tăng" tone="gain" size={70} />
          <BigStat value="Lỗ ×2" label="Khi giá giảm" tone="loss" size={70} />
        </Row>
        <AnimatedUICard icon={HandCoins} label="Đó là" value="Margin" valueTone="accent" valueSize={140} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ frames, cue }) => (
    <SceneShell kicker="Vay ký quỹ" title={"Margin\nlà [gì]?"} titleSize={100}>
      <Beats starts={[0, cue("Theo quy định", 7)]} frames={frames}>
        <Flow
          left={{ icon: Users, label: "Bạn" }}
          right={{ icon: Landmark, label: "Công ty chứng khoán", tone: "accent" }}
          top={{ label: "Vay tiền mua thêm", at: 10, tone: "accent" }}
          bottom={{ label: "Cổ phiếu làm bảo đảm", at: 40, tone: "loss" }}
        />
        <BigStat value="≥ 50%" label="Bạn tự bỏ, trên giá trị lệnh mua" tone="accent" size={140} />
      </Beats>
    </SceneShell>
  ),
  scene3: ({ cue }) => (
    <SceneShell kicker="Đòn bẩy" title={"Phóng đại\n[hai chiều]"}>
      <Stage>
        <PriceLadder
          at={[cue("Giá tăng", 3), cue("Giá giảm", 5)]}
          rows={[
            { label: "Giá tăng", value: "Lãi trên vốn lớn hơn", color: COLORS.gain },
            { label: "Giá giảm", value: "Lỗ trên vốn lớn hơn", color: COLORS.loss },
          ]}
          caption="Cùng một mức thay đổi giá"
        />
      </Stage>
    </SceneShell>
  ),
  scene4: () => (
    <SceneShell kicker="Hay bị bỏ qua, thứ nhất" title={"Lãi\n[vay]"} tone="loss">
      <Stage>
        <AnimatedUICard icon={Hourglass} iconTone="loss" label="Lãi vay" value="Tính theo ngày" valueTone="loss" valueSize={100} caption="Kể cả khi giá đứng yên" glowTone="loss" />
      </Stage>
    </SceneShell>
  ),
  scene5: ({ cue }) => (
    <SceneShell kicker="Thứ hai và thứ ba" title={"Call margin,\n[giải chấp]"} tone="loss" titleSize={84}>
      <Stage>
        <RowList
          at={[0, cue("Thứ ba", 8)]}
          items={[
            { icon: TriangleAlert, label: "Call margin", caption: "Nộp thêm tiền hoặc bán bớt" },
            { icon: Ban, tone: "loss", label: "Bán giải chấp", caption: "Bị bán tự động, thường lúc giá thấp" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene6: ({ frames, cue }) => (
    <SceneShell kicker="Nhớ rằng" title={"Không đoán\n[đúng hơn]"}>
      <Beats starts={[0, cue("Người mới", 5)]} frames={frames}>
        <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Margin chỉ làm" value="Sai thì đau hơn" valueTone="loss" valueSize={96} glowTone="loss" />
        <AnimatedUICard icon={FlaskConical} iconTone="gain" label="Người mới" value="Thử trên giả lập" valueTone="gain" valueSize={90} caption="Tập với tiền của mình trước" glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene7: ({ frames, cue }) => {
    const drop = cue("Giá giảm", 8);
    return (
      <SceneShell kicker="Ví dụ, số giả định" title={"Giá\n[−20%]"} tone="loss">
        <Beats starts={[0, drop]} frames={frames}>
          <PriceLadder
            at={[0, cue("vay thêm", 3), cue("mua hai", 5)]}
            rows={[
              { label: "Vốn của bạn", value: "100 triệu", color: COLORS.text },
              { label: "Vay thêm", value: "100 triệu", color: COLORS.accent },
              { label: "Mua cổ phiếu VN30", value: "200 triệu", color: COLORS.gain },
            ]}
          />
          <PriceLadder
            at={[0, cue("trả nợ", 11) - drop, cue("bạn còn", 13) - drop]}
            rows={[
              { label: "Cổ phiếu còn", value: "160 triệu", color: COLORS.text },
              { label: "Trả nợ", value: "−100 triệu", color: COLORS.accent },
              { label: "Bạn còn", value: "60 triệu", color: COLORS.loss },
            ]}
            caption="Lỗ 40% vốn; không vay chỉ lỗ 20%"
          />
        </Beats>
      </SceneShell>
    );
  },
  scene8: Q53,
  scene9: A53,
});
