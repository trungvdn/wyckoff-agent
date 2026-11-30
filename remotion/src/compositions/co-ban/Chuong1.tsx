import React from "react";
import {
  Activity,
  Anchor,
  Award,
  Banknote,
  BookOpen,
  Building,
  CalendarDays,
  ChartColumn,
  ChartLine,
  CircleCheck,
  CircleX,
  ClipboardList,
  Coins,
  Cpu,
  Droplets,
  Eye,
  Factory,
  FileCheck,
  FileSearch,
  FileSignature,
  FileText,
  Gauge,
  Gavel,
  HandCoins,
  Handshake,
  HelpCircle,
  Home,
  Hourglass,
  KeyRound,
  Landmark,
  Link,
  Lock,
  Megaphone,
  MessageSquareText,
  Mountain,
  Package,
  Percent,
  Pill,
  PlugZap,
  Receipt,
  Repeat,
  Scale,
  Search,
  ShieldCheck,
  ShoppingCart,
  Swords,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  User,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { Beats, Column, Row, RowList, SceneShell, Stage, Tag, lessonComponent, quizScenes } from "../../components/lesson/kit";
import { PriceLadder, VolumeCompare } from "../../components/lesson/visuals";
import { COLORS } from "../../theme";

/**
 * Chương 1 khóa Phân tích cơ bản doanh nghiệp (docs/fundamental/chapter-01-hieu-doanh-nghiep.md).
 * Công ty A, B trong ví dụ là giả định của bài học, không phải doanh nghiệp thật.
 */

const COURSE = "Phân tích cơ bản";

// ===================== Bài 1.1: Mô hình kinh doanh =====================

const [Q11, A11] = quizScenes({
  question: "Một khách\nlớn: rủi ro [gì]?",
  options: [
    { key: "A", text: "Phải trả thuế cao hơn" },
    { key: "B", text: "Mất khách đó, doanh thu sụt mạnh" },
    { key: "C", text: "Không thể niêm yết trên sàn" },
  ],
  answer: "B",
  answerTitle: "[B]: mất khách,\nmất doanh thu",
  titleSize: 84,
  task: { value: "Viết hai câu", caption: "Mở một mã, xem ngành, tả cách doanh nghiệp kiếm tiền" },
  taskCue: "Giờ hãy",
});

export const Bai11 = lessonComponent(
  "1.1",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Trước khi xuống tiền" title={"Công ty\nkiếm tiền\n[thế nào]?"} titleSize={88}>
        <Beats starts={[0, cue("Trước khi", 4)]} frames={frames}>
          <AnimatedUICard icon={HelpCircle} label="Bạn giải thích được không?" value="Nó kiếm tiền ra sao" valueTone="accent" valueSize={72} glowTone="accent" />
          <AnimatedUICard icon={Building} label="Hiểu trước, đọc số sau" value="Mô hình kinh doanh" valueTone="gain" valueSize={80} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ frames, cue }) => (
      <SceneShell kicker="Mô hình kinh doanh" title={"Ba\n[câu hỏi]"} titleSize={100}>
        <Beats starts={[0, cue("Hai doanh nghiệp", 7)]} frames={frames}>
          <RowList
            at={[cue("bán gì", 2), cue("bán cho", 3), cue("kiếm tiền bằng", 4)]}
            items={[
              { icon: Package, label: "Bán gì?" },
              { icon: Users, label: "Bán cho ai?" },
              { icon: Wallet, tone: "gain", label: "Kiếm tiền bằng cách nào?" },
            ]}
          />
          <Row>
            <AnimatedUICard icon={Building} label="Doanh nghiệp 1" value="Cùng doanh thu" valueTone="text" valueSize={44} />
            <AnimatedUICard icon={Building} label="Doanh nghiệp 2" value="Khác cách kiếm tiền" valueTone="accent" valueSize={44} delay={8} glowTone="accent" />
          </Row>
        </Beats>
      </SceneShell>
    ),
    scene3: ({ cue }) => (
      <SceneShell kicker="Điều thứ nhất" title={"Nguồn\n[thu]"} titleSize={100}>
        <Stage>
          <Column gap={18}>
            <Row>
              <AnimatedUICard icon={ShoppingCart} label="Bán hàng" value="Một lần" valueTone="accent" valueSize={48} delay={cue("bán hàng", 2)} style={{ padding: "26px 18px" }} />
              <AnimatedUICard icon={Repeat} label="Phí dịch vụ" value="Lặp lại" valueTone="gain" valueSize={48} delay={cue("thu phí", 3.5)} style={{ padding: "26px 18px" }} />
            </Row>
            <Row>
              <AnimatedUICard icon={Home} label="Cho thuê" value="Tài sản" valueTone="accent" valueSize={48} delay={cue("cho thuê", 5)} style={{ padding: "26px 18px" }} />
              <AnimatedUICard icon={Percent} label="Thu lãi" value="Cho vay" valueTone="accent" valueSize={48} delay={cue("thu lãi", 6)} style={{ padding: "26px 18px" }} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene4: ({ frames, cue }) => (
      <SceneShell kicker="Điều thứ hai" title={"Khách\n[hàng]"} titleSize={100}>
        <Beats starts={[0, cue("Phụ thuộc", 6)]} frames={frames}>
          <Row>
            <AnimatedUICard icon={Users} label="Nhiều khách nhỏ" value="Rải đều" valueTone="gain" valueSize={64} />
            <AnimatedUICard icon={UserRound} label="Vài khách lớn" value="Tập trung" valueTone="accent" valueSize={64} delay={8} />
          </Row>
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Phụ thuộc một khách hàng lớn" value="Là một rủi ro" valueTone="loss" valueSize={96} glowTone="loss" />
        </Beats>
      </SceneShell>
    ),
    scene5: ({ frames, cue }) => (
      <SceneShell kicker="Điều thứ ba" title={"Chi phí\n[chính]"} titleSize={100}>
        <Beats starts={[0, cue("Chi phí nào", 7)]} frames={frames}>
          <Column gap={18}>
            <Row>
              <AnimatedUICard icon={Factory} label="Nguyên liệu" delay={cue("nguyên liệu", 2)} style={{ padding: "26px 18px" }} />
              <AnimatedUICard icon={User} label="Nhân công" delay={cue("nhân công", 3)} style={{ padding: "26px 18px" }} />
            </Row>
            <Row>
              <AnimatedUICard icon={Landmark} label="Lãi vay" delay={cue("lãi vay", 4)} style={{ padding: "26px 18px" }} />
              <AnimatedUICard icon={Receipt} label="Chi phí bán hàng" delay={cue("chi phí bán", 5)} style={{ padding: "26px 18px" }} />
            </Row>
          </Column>
          <AnimatedUICard icon={Banknote} label="Chi phí lớn nhất quyết định" value="Lợi nhuận nhạy với gì" valueTone="accent" valueSize={70} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene6: ({ frames, cue }) => (
      <SceneShell kicker="Kiểm tra nhanh" title={"Giải thích\nbằng [hai câu]"} titleSize={84}>
        <Beats starts={[0, cue("Nếu không", 7)]} frames={frames}>
          <AnimatedUICard icon={MessageSquareText} label="Cho một người không am hiểu" value="Hai câu là đủ?" valueTone="accent" valueSize={100} glowTone="accent" />
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Nếu không" value="Chưa đủ hiểu để đọc số" valueTone="loss" valueSize={68} glowTone="loss" />
        </Beats>
      </SceneShell>
    ),
    scene7: ({ cue }) => (
      <SceneShell kicker="Mô hình quyết định" title={"Chỉ tiêu\n[cần xem]"}>
        <Stage>
          <RowList
            at={[cue("Bán lẻ", 3), cue("Hạ tầng", 6), cue("Ngân hàng", 9)]}
            items={[
              { icon: ShoppingCart, label: "Bán lẻ", caption: "Vòng quay hàng hóa" },
              { icon: FileSignature, label: "Hạ tầng", caption: "Hợp đồng dài hạn" },
              { icon: HandCoins, tone: "gain", label: "Ngân hàng", caption: "Chênh lệch lãi suất" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene8: ({ frames, cue }) => {
      const watch = cue("Với A", 18);
      return (
        <SceneShell kicker="Ví dụ, giả định" title={"Bán lẻ và\n[cảng biển]"} tone="gain" titleSize={88}>
          <Beats starts={[0, watch]} frames={frames}>
            <Row>
              <Column gap={16}>
                <Tag text="Công ty A" />
                <AnimatedUICard icon={ShoppingCart} label="Chuỗi bán lẻ trên HOSE" value="Triệu đơn nhỏ" valueTone="accent" valueSize={48} caption="Chi phí lớn: mặt bằng, nhân viên" />
              </Column>
              <Column gap={16}>
                <Tag text="Công ty B" tone="gain" />
                <AnimatedUICard
                  icon={Anchor}
                  iconTone="gain"
                  label="Khai thác cảng biển"
                  value="Hợp đồng nhiều năm"
                  valueTone="gain"
                  valueSize={48}
                  caption="Chi phí lớn: khấu hao, lãi vay"
                  delay={cue("Công ty B", 9)}
                />
              </Column>
            </Row>
            <Row>
              <AnimatedUICard icon={Package} label="A cần theo dõi" value="Tồn kho" valueTone="accent" valueSize={72} glowTone="accent" />
              <AnimatedUICard icon={FileSignature} iconTone="gain" label="B cần theo dõi" value="Hợp đồng, nợ vay" valueTone="gain" valueSize={60} glowTone="gain" delay={cue("Với B", 21) - watch} />
            </Row>
          </Beats>
        </SceneShell>
      );
    },
    scene9: Q11,
    scene10: A11,
  },
  COURSE,
);

// ===================== Bài 1.2: Ngành và chu kỳ =====================

const [Q12, A12] = quizScenes({
  question: "Ngành nào\nlà [phòng thủ]?",
  options: [
    { key: "A", text: "Thép" },
    { key: "B", text: "Bất động sản nghỉ dưỡng" },
    { key: "C", text: "Cấp nước" },
  ],
  answer: "C",
  answerTitle: "[C]: cấp nước",
  task: { value: "So hai mã", caption: "Hai mã khác ngành, đường giá hai năm gần nhất" },
  taskCue: "Giờ hãy",
});

export const Bai12 = lessonComponent(
  "1.2",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Cùng quản lý giỏi" title={"Vì sao kết quả\n[khác nhau]?"} titleSize={84}>
        <Beats starts={[0, cue("Câu trả lời", 5)]} frames={frames}>
          <Row>
            <AnimatedUICard icon={ChartLine} iconTone="gain" label="Công ty này" value="Lãi đều" valueTone="gain" valueSize={60} />
            <AnimatedUICard icon={Activity} label="Công ty kia" value="Lúc lớn, lúc mỏng" valueTone="accent" valueSize={52} delay={10} />
          </Row>
          <AnimatedUICard icon={Factory} label="Câu trả lời thường nằm ở" value="Ngành" valueTone="accent" valueSize={130} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene2: ({ cue }) => (
      <SceneShell kicker="Bối cảnh" title={"Ngành\n[quyết định]\nnhiều điều"} titleSize={84}>
        <Stage>
          <Row>
            <AnimatedUICard icon={TrendingUp} iconTone="gain" label="Ngành đang đi lên" value="Dễ hơn" valueTone="gain" valueSize={64} delay={cue("đang đi lên", 4)} />
            <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Ngành đang co lại" value="Khó hơn" valueTone="loss" valueSize={64} delay={cue("co lại", 6)} />
          </Row>
        </Stage>
      </SceneShell>
    ),
    scene3: ({ cue }) => (
      <SceneShell kicker="Nhóm thứ nhất" title={"Ngành\n[chu kỳ]"} titleSize={100}>
        <Stage>
          <Column gap={20}>
            <AnimatedUICard icon={Activity} label="Lên xuống mạnh theo" value="Kinh tế, giá hàng hóa" valueTone="accent" valueSize={56} />
            <Row>
              <AnimatedUICard icon={Factory} label="Thép" delay={cue("thép", 6)} style={{ padding: "22px 12px" }} />
              <AnimatedUICard icon={Building} label="Bất động sản" delay={cue("bất động sản", 6.5)} style={{ padding: "22px 12px" }} />
              <AnimatedUICard icon={ChartColumn} label="Chứng khoán" delay={cue("chứng khoán", 7)} style={{ padding: "22px 12px" }} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => (
      <SceneShell kicker="Nhóm thứ hai" title={"Ngành\n[phòng thủ]"} tone="gain" titleSize={100}>
        <Stage>
          <Column gap={20}>
            <AnimatedUICard icon={ShieldCheck} iconTone="gain" label="Nhu cầu khá ổn định" value="Dù kinh tế tốt hay xấu" valueTone="gain" valueSize={52} />
            <Row>
              <AnimatedUICard icon={PlugZap} iconTone="gain" label="Điện" delay={cue("điện", 6)} style={{ padding: "22px 12px" }} />
              <AnimatedUICard icon={Droplets} iconTone="gain" label="Nước" delay={cue("nước", 6.3)} style={{ padding: "22px 12px" }} />
              <AnimatedUICard icon={ShoppingCart} iconTone="gain" label="Thực phẩm" delay={cue("thực phẩm", 6.7)} style={{ padding: "22px 12px" }} />
              <AnimatedUICard icon={Pill} iconTone="gain" label="Dược" delay={cue("dược", 7.3)} style={{ padding: "22px 12px" }} />
            </Row>
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene5: ({ frames, cue }) => (
      <SceneShell kicker="Với ngành chu kỳ" title={"Xem lợi nhuận\n[nhiều năm]"} titleSize={84}>
        <Beats starts={[0, cue("Vì vậy", 7)]} frames={frames}>
          <Row>
            <AnimatedUICard icon={Mountain} iconTone="gain" label="Lãi cao ở đỉnh" value="Chưa chắc kéo dài" valueTone="accent" valueSize={44} />
            <AnimatedUICard icon={TrendingDown} iconTone="loss" label="Lãi thấp ở đáy" value="Chưa chắc mãi mãi" valueTone="accent" valueSize={44} delay={cue("lợi nhuận thấp", 3.5)} />
          </Row>
          <AnimatedUICard icon={CalendarDays} label="Không chỉ năm gần nhất" value="Nhìn nhiều năm" valueTone="gain" valueSize={96} glowTone="gain" />
        </Beats>
      </SceneShell>
    ),
    scene6: ({ cue }) => (
      <SceneShell kicker="Khi phân tích" title={"Ba câu hỏi\nvề [ngành]"} titleSize={88}>
        <Stage>
          <RowList
            at={[cue("Ngành đang", 2), cue("Nhu cầu", 4.5), cue("Và đối thủ", 10)]}
            items={[
              { icon: Hourglass, label: "Ngành đang ở giai đoạn nào?" },
              { icon: Gauge, label: "Nhu cầu phụ thuộc vào đâu?", caption: "Lãi suất, nguyên liệu, tiêu dùng, đầu tư công" },
              { icon: Swords, label: "Đối thủ cạnh tranh là ai?" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Ví dụ, giả định" title={"Thép và\n[cấp nước]"} tone="gain" titleSize={92}>
        <Beats starts={[0, cue("Nhìn lợi nhuận", 15)]} frames={frames}>
          <VolumeCompare
            items={[
              { label: "X năm cao", value: 2000, color: COLORS.accent, note: "2.000 tỷ" },
              { label: "X năm thấp", value: 200, color: COLORS.loss, note: "200 tỷ" },
              { label: "Y mỗi năm", value: 300, color: COLORS.gain, note: "300 tỷ" },
            ]}
            at={[cue("hai nghìn", 3), cue("hai trăm", 6), cue("ba trăm", 10)]}
          />
          <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Chỉ nhìn một năm của X" value="Dễ hiểu sai" valueTone="loss" valueSize={110} glowTone="loss" />
        </Beats>
      </SceneShell>
    ),
    scene8: Q12,
    scene9: A12,
  },
  COURSE,
);

// ===================== Bài 1.3: Lợi thế cạnh tranh =====================

const [Q13, A13] = quizScenes({
  question: "Dấu hiệu\nlợi thế [bền]?",
  options: [
    { key: "A", text: "Doanh thu tăng một năm" },
    { key: "B", text: "Biên lãi cao hơn ngành, ổn định nhiều năm" },
    { key: "C", text: "Giá cổ phiếu tăng nhanh" },
  ],
  answer: "B",
  answerTitle: "[B]: biên lãi\ncao, bền",
  task: { value: "Nêu một lợi thế", caption: "Tab Thông tin của một mã: ghi ngành, đoán lợi thế" },
  taskCue: "Giờ hãy",
});

export const Bai13 = lessonComponent(
  "1.3",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Ngành có lãi" title={"Hút\n[đối thủ]"} tone="loss" titleSize={100}>
        <Beats starts={[0, cue("Vậy vì sao", 3)]} frames={frames}>
          <AnimatedUICard icon={Swords} iconTone="loss" label="Ngành nào có lãi" value="Đối thủ nhảy vào" valueTone="loss" valueSize={80} glowTone="loss" />
          <AnimatedUICard icon={HelpCircle} label="Vậy vì sao có công ty" value="Vẫn lãi cao nhiều năm?" valueTone="accent" valueSize={62} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene2: () => (
      <SceneShell kicker="Câu trả lời" title={"Lợi thế\n[cạnh tranh]"} titleSize={92}>
        <Stage>
          <AnimatedUICard icon={Lock} label="Giữ lợi nhuận cao lâu dài" value="Đối thủ khó sao chép" valueTone="accent" valueSize={72} glowTone="accent" />
        </Stage>
      </SceneShell>
    ),
    scene3: ({ cue }) => (
      <SceneShell kicker="Bốn loại lợi thế" title={"Thương hiệu,\n[chi phí thấp]"} titleSize={84}>
        <Stage>
          <RowList
            at={[cue("Thương hiệu", 2), cue("Chi phí thấp", 7)]}
            items={[
              { icon: Award, label: "Thương hiệu", caption: "Khách trả giá cao hơn hoặc quay lại mua" },
              { icon: Coins, tone: "gain", label: "Chi phí thấp", caption: "Quy mô, công nghệ, vị trí: bán rẻ vẫn lãi" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => (
      <SceneShell kicker="Bốn loại lợi thế" title={"Khó đổi,\n[khó xây thêm]"} titleSize={84}>
        <Stage>
          <RowList
            at={[0, cue("Và giấy phép", 7)]}
            items={[
              { icon: Link, label: "Chi phí chuyển đổi", caption: "Khách đã quen, đã đầu tư nên ngại đổi" },
              { icon: KeyRound, tone: "gain", label: "Giấy phép, độc quyền tự nhiên", caption: "Hạ tầng điện, cảng, sân bay" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene5: ({ frames, cue }) => (
      <SceneShell kicker="Trong báo cáo" title={"Nhận ra\n[lợi thế]"}>
        <Beats starts={[0, cue("Lãi cao", 9)]} frames={frames}>
          <AnimatedUICard icon={FileSearch} iconTone="gain" label="Biên lợi nhuận và ROE" value="Cao, ổn định nhiều năm" valueTone="gain" valueSize={60} caption="Cao hơn mức trung bình của ngành" glowTone="gain" />
          <Column gap={18}>
            <AnimatedUICard icon={HelpCircle} label="Lãi cao chỉ một năm" value="Chưa đủ để kết luận" valueTone="accent" valueSize={54} caption="Có thể đến từ nhiều yếu tố" glowTone="accent" style={{ padding: "24px 28px", gap: 8 }} />
            <Row>
              <AnimatedUICard icon={Handshake} label="Chuyển nhượng" delay={cue("chuyển nhượng", 14) - cue("Lãi cao", 9)} style={{ padding: "18px 10px", gap: 8 }} />
              <AnimatedUICard icon={CalendarDays} label="Thời vụ" delay={cue("thời vụ", 16) - cue("Lãi cao", 9)} style={{ padding: "18px 10px", gap: 8 }} />
              <AnimatedUICard icon={Activity} label="Chu kỳ" delay={cue("giá bán", 17) - cue("Lãi cao", 9)} style={{ padding: "18px 10px", gap: 8 }} />
            </Row>
          </Column>
        </Beats>
      </SceneShell>
    ),
    scene6: () => (
      <SceneShell kicker="Nhớ rằng" title={"Lợi thế\n[có thể mất]"} tone="loss">
        <Stage>
          <Column gap={20}>
            <Row>
              <AnimatedUICard icon={Cpu} iconTone="loss" label="Công nghệ thay đổi" style={{ padding: "26px 18px" }} />
              <AnimatedUICard icon={UserPlus} iconTone="loss" label="Đối thủ mới" delay={10} style={{ padding: "26px 18px" }} />
            </Row>
            <AnimatedUICard icon={Eye} label="Vì vậy" value="Theo dõi liên tục" valueTone="accent" valueSize={80} delay={20} glowTone="accent" />
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => {
      const verdict = cue("M nhiều khả năng", 20);
      return (
        <SceneShell kicker="Ví dụ, giả định" title={"Công ty\n[M và N]"} tone="gain">
          <Beats starts={[0, verdict]} frames={frames}>
            <PriceLadder
              at={[0, cue("Công ty M", 5), cue("Công ty N", 13)]}
              rows={[
                { label: "Ngành, trung bình", value: "5%", color: COLORS.textMuted },
                { label: "M, bốn năm", value: "12 · 11 · 12 · 13%", color: COLORS.gain },
                { label: "N", value: "15% → 4%", color: COLORS.loss },
              ]}
              caption="Biên lợi nhuận ròng"
            />
            <Row>
              <AnimatedUICard icon={ShieldCheck} iconTone="gain" label="Công ty M" value="Lợi thế bền hơn" valueTone="gain" valueSize={54} glowTone="gain" />
              <AnimatedUICard icon={Mountain} iconTone="loss" label="Công ty N" value="Đỉnh tạm thời" valueTone="loss" valueSize={54} delay={cue("N chỉ", 23) - verdict} />
            </Row>
          </Beats>
        </SceneShell>
      );
    },
    scene8: Q13,
    scene9: A13,
  },
  COURSE,
);

// ===================== Bài 1.4: Báo cáo và công bố thông tin =====================

const [Q14, A14] = quizScenes({
  question: "Báo cáo nào\n[đáng tin] hơn?",
  options: [
    { key: "A", text: "Báo cáo quý chưa soát xét" },
    { key: "B", text: "Tin đồn trên mạng xã hội" },
    { key: "C", text: "Báo cáo năm đã kiểm toán" },
  ],
  answer: "C",
  answerTitle: "[C]: báo cáo năm\nđã kiểm toán",
  titleSize: 84,
  taskLabel: "Việc nhỏ",
  task: { value: "Đọc ý kiến kiểm toán", caption: "Website doanh nghiệp, mục Quan hệ cổ đông" },
  taskCue: "Giờ hãy",
});

export const Bai14 = lessonComponent(
  "1.4",
  {
    scene1: ({ frames, cue }) => (
      <SceneShell kicker="Lợi nhuận đẹp" title={"Có đáng\n[tin]?"} titleSize={100}>
        <Beats starts={[0, cue("Một dòng", 2.5)]} frames={frames}>
          <AnimatedUICard icon={ChartColumn} iconTone="gain" label="Lợi nhuận đẹp" value="Chưa chắc đáng tin" valueTone="accent" valueSize={70} />
          <AnimatedUICard icon={FileCheck} label="Một dòng chỉ ra chỗ cần đọc kỹ" value="Ý kiến kiểm toán" valueTone="accent" valueSize={74} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene2: () => (
      <SceneShell kicker="Doanh nghiệp niêm yết" title={"Công bố\n[thông tin]"}>
        <Stage>
          <AnimatedUICard icon={Megaphone} label="Công khai, để mọi cổ đông" value="Có cùng dữ liệu" valueTone="accent" valueSize={84} caption="Bốn loại tài liệu chính" glowTone="accent" />
        </Stage>
      </SceneShell>
    ),
    scene3: ({ cue }) => (
      <SceneShell kicker="Báo cáo tài chính" title={"Quý và\n[năm]"} titleSize={100}>
        <Stage>
          <RowList
            at={[0, cue("Báo cáo tài chính năm", 6)]}
            items={[
              { icon: FileText, label: "Báo cáo quý", caption: "Soát xét sơ bộ hoặc chưa kiểm toán" },
              { icon: FileCheck, tone: "gain", label: "Báo cáo năm", caption: "Kiểm toán độc lập, đáng tin cậy hơn" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene4: ({ cue }) => (
      <SceneShell kicker="Thêm hai loại" title={"Thường niên,\n[nghị quyết]"} titleSize={84}>
        <Stage>
          <RowList
            at={[0, cue("Nghị quyết", 5)]}
            items={[
              { icon: BookOpen, label: "Báo cáo thường niên", caption: "Chiến lược, rủi ro, kế hoạch năm tới" },
              { icon: Gavel, label: "Nghị quyết, công bố bất thường", caption: "Kế hoạch lãi, cổ tức, phát hành, lãnh đạo" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene5: ({ cue }) => (
      <SceneShell kicker="Học ở các chương sau" title={"Ba phần\ncủa [báo cáo]"} titleSize={88}>
        <Stage>
          <Column gap={18}>
            <Row>
              <AnimatedUICard icon={ChartColumn} label="Kết quả kinh doanh" delay={cue("kết quả", 4)} style={{ padding: "24px 14px" }} />
              <AnimatedUICard icon={Scale} label="Bảng cân đối" delay={cue("bảng cân đối", 5.5)} style={{ padding: "24px 14px" }} />
              <AnimatedUICard icon={Banknote} label="Lưu chuyển tiền tệ" delay={cue("lưu chuyển", 7)} style={{ padding: "24px 14px" }} />
            </Row>
            <AnimatedUICard icon={ClipboardList} iconTone="gain" label="Kèm theo" value="Thuyết minh chi tiết" valueTone="gain" valueSize={64} delay={cue("thuyết minh", 8.5)} glowTone="gain" />
          </Column>
        </Stage>
      </SceneShell>
    ),
    scene6: ({ cue }) => (
      <SceneShell kicker="Báo cáo đã kiểm toán" title={"Đọc ý kiến\n[kiểm toán]"} titleSize={88}>
        <Stage>
          <RowList
            at={[cue("Chấp nhận", 3), cue("Ngoại trừ", 5.5)]}
            items={[
              { icon: CircleCheck, tone: "gain", label: "Chấp nhận toàn phần", caption: "Bình thường" },
              { icon: CircleX, tone: "loss", label: "Ngoại trừ, từ chối, trái ngược", caption: "Đọc kỹ lý do" },
            ]}
          />
        </Stage>
      </SceneShell>
    ),
    scene7: ({ frames, cue }) => (
      <SceneShell kicker="Ví dụ, giả định" title={"Ý kiến\n[ngoại trừ]"} tone="loss">
        <Beats starts={[0, cue("Hãy mở", 11)]} frames={frames}>
          <AnimatedUICard icon={CircleX} iconTone="loss" label="Công ty trên HNX, báo cáo năm" value="Không xác nhận được" valueTone="loss" valueSize={62} caption="Một khoản phải thu lớn" glowTone="loss" />
          <AnimatedUICard icon={Search} label="Thay vì chỉ nhìn lợi nhuận" value="Mở phần thuyết minh" valueTone="accent" valueSize={70} glowTone="accent" />
        </Beats>
      </SceneShell>
    ),
    scene8: Q14,
    scene9: A14,
  },
  COURSE,
);
