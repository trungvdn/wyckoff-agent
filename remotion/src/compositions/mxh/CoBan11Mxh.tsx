import React from "react";
import {
  Anchor,
  Building,
  ChartLine,
  CircleCheck,
  Coffee,
  Cpu,
  Factory,
  Fuel,
  Home,
  Landmark,
  MessageSquareText,
  Package,
  Plane,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Soup,
  Store,
  TriangleAlert,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { interpolate, useCurrentFrame } from "remotion";
import { AnimatedUICard } from "../../components/AnimatedUICard";
import { FollowButton } from "../../components/FollowButton";
import { Paper2ProLogo } from "../../components/Paper2ProLogo";
import { Beats, Column, Row, RowList, SceneShell, Stage, Tag } from "../../components/lesson/kit";
import { LessonProps, LessonVideo, SceneRenderer } from "../../lib/lesson";
import { COLORS, FONT_FAMILY } from "../../theme";

/**
 * Bài 1.1 Mô hình kinh doanh, bản đăng mạng xã hội (khổ dọc 9:16, logo Paper2Pro, kết bằng lời gọi follow thay cho câu
 * hỏi). Kịch bản ở `scripts/co-ban/1-1-mxh/`, âm thanh ở `public/co-ban/1-1-mxh/`. Số liệu hai quán cà phê là giả định.
 */

const Note: React.FC<{ text: string; at?: number }> = ({ text, at = 0 }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        textAlign: "center",
        fontFamily: FONT_FAMILY,
        fontSize: 28,
        fontWeight: 600,
        color: COLORS.textMuted,
        opacity: interpolate(frame - at, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      }}
    >
      {text}
    </div>
  );
};

const RENDERERS: Record<string, SceneRenderer> = {
  scene1: ({ frames, cue }) => (
    <SceneShell kicker="Hai quán cà phê" title={"Cùng bán\n100 triệu,\n[vì sao]?"} titleSize={96}>
      <Beats starts={[0, cue("Câu trả lời", 9)]} frames={frames}>
        <Column gap={20}>
          <Row>
            <AnimatedUICard icon={Coffee} label="Quán thứ nhất" value="Lãi 30 tr" valueTone="gain" valueSize={64} caption="Doanh thu 100 tr/tháng" glowTone="gain" delay={cue("Quán thứ nhất", 3)} />
            <AnimatedUICard icon={Coffee} iconTone="loss" label="Quán thứ hai" value="Lỗ" valueTone="loss" valueSize={64} caption="Doanh thu 100 tr/tháng" glowTone="loss" delay={cue("Quán thứ hai", 5)} />
          </Row>
          <Note text="Số liệu giả định" at={cue("Quán thứ nhất", 3)} />
        </Column>
        <AnimatedUICard icon={Building} label="Câu trả lời nằm ở" value="Mô hình kinh doanh" valueTone="accent" valueSize={84} glowTone="accent" />
      </Beats>
    </SceneShell>
  ),
  scene2: ({ frames, cue }) => {
    const b2 = cue("Với doanh nghiệp", 6.5);
    return (
    <SceneShell kicker="Hiểu cho dễ" title={"Mô hình\nkinh doanh\n[là gì]?"} titleSize={92}>
      <Beats starts={[0, b2]} frames={frames}>
        <Column gap={16}>
          <Tag text="Bảng chi tiêu của bạn" />
          <RowList
            at={[cue("tiền đến", 2.5), cue("tiền đi", 3.5), cue("còn lại", 4.5)]}
            items={[
              { icon: Wallet, tone: "gain", label: "Tiền đến từ đâu?" },
              { icon: Receipt, tone: "loss", label: "Tiền đi đâu?" },
              { icon: CircleCheck, label: "Cuối tháng còn bao nhiêu?" },
            ]}
          />
        </Column>
        <Column gap={16}>
          <Tag text="Ba câu hỏi của doanh nghiệp" tone="gain" />
          <RowList
            at={[cue("bán gì", 8) - b2, cue("bán cho", 9) - b2, cue("kiếm tiền bằng", 10) - b2]}
            items={[
              { icon: Package, label: "Bán gì?" },
              { icon: Users, label: "Bán cho ai?" },
              { icon: Wallet, tone: "gain", label: "Kiếm tiền bằng cách nào?" },
            ]}
          />
        </Column>
      </Beats>
    </SceneShell>
    );
  },
  scene3: ({ frames, cue }) => (
    <SceneShell kicker="Câu hỏi 1" title={"Tiền\n[đến từ đâu]?"} titleSize={100}>
      <Beats starts={[0, cue("Nguồn thu càng", 18)]} frames={frames}>
        <RowList
          gap={18}
          at={[cue("Bán một lần", 3), cue("Thu phí", 8), cue("Cho thuê", 12.5), cue("cho vay", 15)]}
          items={[
            { icon: ShoppingBag, label: "Bán một lần", caption: "Như tiệm bánh mì: bán xong phải bán tiếp" },
            { icon: Repeat, tone: "gain", label: "Thu phí lặp lại", caption: "Như gói cước điện thoại: tháng nào cũng trả" },
            { icon: Home, label: "Cho thuê tài sản", caption: "Như chủ nhà trọ" },
            { icon: Landmark, label: "Cho vay lấy lãi", caption: "Như ngân hàng" },
          ]}
        />
        <AnimatedUICard icon={Repeat} iconTone="gain" label="Nguồn thu càng đều đặn" value="Lợi nhuận càng dễ đoán" valueTone="gain" valueSize={72} glowTone="gain" />
      </Beats>
    </SceneShell>
  ),
  scene4: ({ frames, cue }) => (
    <SceneShell kicker="Câu hỏi 2" title={"Bán\n[cho ai]?"} titleSize={110}>
      <Beats starts={[0, cue("Doanh thu càng", 11.5)]} frames={frames}>
        <Row>
          <AnimatedUICard icon={User} iconTone="loss" label="Người làm tự do" value="1 khách" valueTone="loss" valueSize={60} caption="Khách nghỉ là thu nhập về 0" delay={cue("người làm", 1.5)} />
          <AnimatedUICard icon={Soup} iconTone="gain" label="Quán phở" value="Trăm khách" valueTone="gain" valueSize={60} caption="Vắng vài người không sao" delay={cue("quán phở", 7)} />
        </Row>
        <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Doanh thu dồn vào vài khách lớn" value="Rủi ro càng cao" valueTone="loss" valueSize={80} glowTone="loss" />
      </Beats>
    </SceneShell>
  ),
  scene5: ({ frames, cue }) => {
    const b2 = cue("Tương tự", 9);
    return (
    <SceneShell kicker="Câu hỏi 3" title={"Tiền\n[đi đâu]?"} titleSize={110}>
      <Beats starts={[0, b2]} frames={frames}>
        <AnimatedUICard icon={Fuel} iconTone="loss" label="Tài xế công nghệ: khoản chi lớn nhất" value="Xăng" valueTone="loss" valueSize={110} caption="Giá xăng tăng, chạy bao nhiêu cuốc thu nhập vẫn giảm" glowTone="loss" />
        <RowList
          at={[cue("hàng không", 10) - b2, cue("thép", 11.5) - b2, cue("vay nhiều", 13.5) - b2]}
          items={[
            { icon: Plane, label: "Hàng không", caption: "Nhạy với giá nhiên liệu" },
            { icon: Factory, label: "Thép", caption: "Nhạy với giá quặng" },
            { icon: Landmark, tone: "loss", label: "Doanh nghiệp vay nhiều", caption: "Nhạy với lãi suất" },
          ]}
        />
      </Beats>
    </SceneShell>
    );
  },
  scene6: ({ frames, cue }) => {
    const b2 = cue("Khoản chi cố định", 13);
    return (
    <SceneShell kicker="Lời giải hai quán" title={"Chi phí\n[cố định]"} titleSize={100}>
      <Beats starts={[0, b2]} frames={frames}>
        <Column gap={18}>
          <Row>
            <Column gap={14}>
              <Tag text="Quán mang đi" tone="gain" />
              <AnimatedUICard icon={Coffee} iconTone="gain" label="Tiền thuê mỗi tháng" value="10 tr" valueTone="gain" valueSize={72} caption="Doanh thu 100 tr: lãi 30 tr" delay={cue("Quán thứ nhất", 3)} />
            </Column>
            <Column gap={14}>
              <Tag text="Quán mặt phố" tone="loss" />
              <AnimatedUICard icon={Store} iconTone="loss" label="Tiền thuê mỗi tháng" value="70 tr" valueTone="loss" valueSize={72} caption="Đông hay vắng vẫn trả: lỗ" delay={cue("Quán thứ hai", 7.5)} />
            </Column>
          </Row>
          <Note text="Số liệu giả định" />
        </Column>
        <Column gap={18}>
          <AnimatedUICard icon={Building} label="Chi phí cố định lớn giống" value="Một chiếc đòn bẩy" valueTone="accent" valueSize={76} glowTone="accent" />
          <Row>
            <AnimatedUICard icon={CircleCheck} iconTone="gain" label="Bán chạy" value="Lãi vọt lên" valueTone="gain" valueSize={50} delay={cue("bán chạy", 16) - b2} />
            <AnimatedUICard icon={TriangleAlert} iconTone="loss" label="Bán chậm một chút" value="Lỗ ngay" valueTone="loss" valueSize={50} delay={cue("bán chậm", 17.5) - b2} />
          </Row>
        </Column>
      </Beats>
    </SceneShell>
    );
  },
  scene7: ({ cue }) => (
    <SceneShell kicker="Theo từng mô hình" title={"Nhìn\n[con số nào]?"} titleSize={100}>
      <Stage>
        <RowList
          at={[cue("Chuỗi bán lẻ", 3), cue("Cảng biển", 10), cue("Ngân hàng", 12)]}
          items={[
            { icon: ShoppingCart, label: "Bán lẻ, như sạp trái cây", caption: "Hàng tồn kho quay vòng nhanh hay chậm" },
            { icon: Anchor, label: "Cảng biển", caption: "Hợp đồng dài hạn" },
            { icon: Landmark, tone: "gain", label: "Ngân hàng", caption: "Lãi cho vay trừ lãi trả người gửi" },
          ]}
        />
      </Stage>
    </SceneShell>
  ),
  scene8: ({ frames, cue }) => {
    const b2 = cue("Giá dầu", 11);
    return (
    <SceneShell kicker="Với người đọc biểu đồ" title={"Biểu đồ\ncần [câu\nchuyện]"} titleSize={92}>
      <Beats starts={[0, b2]} frames={frames}>
        <Row>
          <AnimatedUICard icon={ChartLine} label="Biểu đồ, Wyckoff" value="Giá và khối lượng đang làm gì" valueTone="accent" valueSize={44} delay={cue("Biểu đồ cho", 4.5)} />
          <AnimatedUICard icon={Building} iconTone="gain" label="Mô hình kinh doanh" value="Tin nào thật sự quan trọng" valueTone="gain" valueSize={44} delay={cue("Mô hình kinh doanh", 7.5)} />
        </Row>
        <Column gap={18}>
          <Tag text="Giá dầu tăng" />
          <Row>
            <AnimatedUICard icon={Plane} iconTone="loss" label="Hãng hàng không" value="Tin lớn" valueTone="loss" valueSize={60} glowTone="loss" />
            <AnimatedUICard icon={Cpu} label="Công ty phần mềm" value="Gần như không liên quan" valueTone="text" valueSize={40} delay={cue("công ty phần mềm", 14) - b2} />
          </Row>
        </Column>
      </Beats>
    </SceneShell>
    );
  },
  scene9: ({ frames, cue }) => (
    <SceneShell kicker="Trước khi xuống tiền" title={"Phép thử\n[hai câu]"} titleSize={100}>
      <Beats starts={[0, cue("Nếu không", 9.5)]} frames={frames}>
        <Column gap={16}>
          <Tag text="Giải thích cho một người bạn" />
          <RowList
            at={[cue("bán gì", 5), cue("tiền vào", 6.5), cue("khoản chi", 7.5)]}
            items={[
              { icon: Package, label: "Bán gì, cho ai?" },
              { icon: Wallet, tone: "gain", label: "Tiền vào từ đâu?" },
              { icon: Receipt, tone: "loss", label: "Khoản chi nào lớn nhất?" },
            ]}
          />
        </Column>
        <AnimatedUICard icon={MessageSquareText} iconTone="loss" label="Không nói gọn trong hai câu" value="Chưa đủ hiểu để xuống tiền" valueTone="loss" valueSize={66} glowTone="loss" />
      </Beats>
    </SceneShell>
  ),
  scene10: ({ cue }) => (
    <SceneShell kicker="Paper2Pro" title={"Thấy dễ hiểu?\n[Follow nhé]"} titleSize={92} tone="gain">
      <Stage>
        <Column gap={44}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <Paper2ProLogo height={120} />
          </div>
          <FollowButton label="Follow Paper2Pro" delay={cue("follow", 2)} />
          <Note text="Mỗi tuần một video: doanh nghiệp, bảng giá, biểu đồ" at={cue("Mỗi tuần", 3)} />
          <Note text="Nội dung học tập, không phải khuyến nghị đầu tư" at={cue("Nội dung", 7)} />
        </Column>
      </Stage>
    </SceneShell>
  ),
};

export const CoBan11Mxh: React.FC<LessonProps> = (props) => (
  <LessonVideo {...props} badge="Phân tích cơ bản · Bài 1.1" renderers={RENDERERS} brand logo="paper2pro" />
);
