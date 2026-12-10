import React from "react";
import { useCurrentFrame, interpolate } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, PaperPage, Sheet, Stamp, usePop, useProgress } from "../../paper/kit";
import { Kicker, Sfx, Title, WordCaption, useCue, useEnter } from "../../paper/scene";

/**
 * Cảnh 2, 3, 5 của video "Nhà đầu tư mới" (xem `NguoiMoi.tsx`). Mốc hình bám theo từ trong lời đọc (`useCue`), số
 * trong ngoặc là khung dự phòng khi chưa có giọng đọc (ảnh mẫu). Số liệu là giả định.
 */

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 2: Bạn thiếu ba thứ. Ba tờ giấy nhớ ghim lần lượt (Kiến thức, Kỹ năng, Kỷ luật), triệu chứng bị gạch mực đỏ.  */
/* ----------------------------------------------------------------------------------------------------------------- */

const Pin: React.FC<{ color?: string }> = ({ color = PAPER.red }) => (
  <div
    style={{
      position: "absolute",
      top: -18,
      left: "50%",
      marginLeft: -18,
      width: 36,
      height: 36,
      borderRadius: "50%",
      background: `radial-gradient(circle at 35% 30%, #fff8 0 18%, ${color} 22% 100%)`,
      boxShadow: "0 6px 8px -3px rgba(40,20,0,0.5)",
    }}
  />
);

const Sticky: React.FC<{
  n: number;
  title: string;
  lines: [string, string];
  color: string;
  at: number;
  strikeAt: number;
  rotate: number;
}> = ({ n, title, lines, color, at, strikeAt, rotate }) => {
  const pop = usePop(at, 12);
  const strike = useProgress(strikeAt, 12);
  const cross = useProgress(strikeAt + 12, 15);
  return (
    <div
      style={{
        position: "relative",
        width: 840,
        background: color,
        padding: "34px 44px 30px",
        transform: `translateY(${(1 - pop) * -50}px) rotate(${rotate * pop}deg) scale(${0.9 + pop * 0.1})`,
        opacity: Math.min(1, pop * 1.8),
        boxShadow: "0 16px 22px -12px rgba(60,40,10,0.45)",
        clipPath: "polygon(0 0, 100% 0, 100% 86%, 96% 100%, 0 100%)",
      }}
    >
      <Pin />
      <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 56, color: PAPER.ink, lineHeight: 1 }}>
        <span style={{ color: PAPER.red }}>{n}</span> · Thiếu {title}
      </div>
      <div style={{ position: "relative", marginTop: 14 }}>
        <Hand size={42} color={PAPER.ink}>
          {lines[0]}
          <br />
          {lines[1]}
        </Hand>
        <svg width={760} height={110} style={{ position: "absolute", left: -10, top: 0, overflow: "visible" }}>
          <InkPath d="M0 30 C 200 22, 420 40, 640 26 M 4 78 C 220 70, 460 88, 700 74" progress={strike} color={PAPER.red} width={6} />
        </svg>
      </div>
      <Sfx name="gach.wav" at={strikeAt} volume={0.4} />
      <Sfx name="gach.wav" at={strikeAt + 6} volume={0.35} />
      <Sfx name="danh-x.wav" at={strikeAt + 12} volume={0.4} />
      <svg width={90} height={90} style={{ position: "absolute", right: 30, top: 30, overflow: "visible" }}>
        <InkPath d="M10 10 L 80 80 M 80 8 L 12 82" progress={cross} color={PAPER.red} width={10} />
      </svg>
    </div>
  );
};

export const ThieuSot: React.FC = () => {
  const cue = useCue();
  const money = cue("tiền", 6);
  const effort = cue("cố gắng", 34);
  const head = cue("bạn thiếu ba", 78);
  const k1 = cue("kiến thức", 138);
  const k2 = cue("kỹ năng", 270);
  const k3 = cue("kỷ luật", 405);
  const t = [useEnter(money), useEnter(effort), useEnter(head, 12)];
  return (
    <PaperPage page="trang 2">
      <div style={{ position: "absolute", top: 170, left: 140, right: 80 }}>
        <div style={{ display: "flex", gap: 60, fontFamily: PAPER.hand, fontSize: 58, color: PAPER.blue }}>
          <span style={{ opacity: t[0] }}>
            Tiền <span style={{ color: PAPER.green }}>✓</span>
          </span>
          <span style={{ opacity: t[1] }}>
            Cố gắng <span style={{ color: PAPER.green }}>✓</span>
          </span>
        </div>
        <div style={{ height: 30 }} />
        <div style={{ opacity: t[2], transform: `translateY(${(1 - t[2]) * 24}px)` }}>
          <Title size={120}>
            Nhưng thiếu
            <br />
            <Marker progress={useProgress(head + 8, 12)}>3 thứ</Marker>
          </Title>
        </div>
      </div>

      <div style={{ position: "absolute", top: 600, left: 120, display: "flex", flexDirection: "column", gap: 34 }}>
        <Sticky n={1} title="kiến thức" lines={["mua vì nhóm chat hô,", "không biết mua doanh nghiệp nào"]} color={PAPER.sticky} at={k1} strikeAt={cue("thứ hai", 240) - 10} rotate={-1.6} />
        <Sticky n={2} title="kỹ năng" lines={["không đọc được biểu đồ,", "đặt lệnh lúc giá đã tăng nóng"]} color="#FFC9BF" at={k2} strikeAt={cue("thứ ba", 375) - 10} rotate={1.2} />
        <Sticky n={3} title="kỷ luật" lines={["lỗ thì gồng,", "lãi một chút thì chốt vội"]} color="#CDE4F2" at={k3} strikeAt={cue("chốt vội", 470) + 4} rotate={-1} />
      </div>

      <WordCaption fallback={[{ text: "Thứ ba là kỷ luật: lỗ thì gồng, lãi một chút thì chốt vội.", from: 0, to: 600 }]} />
      <Sfx name="tich.wav" at={money + 4} volume={0.55} />
      <Sfx name="tich.wav" at={effort + 4} volume={0.55} />
      <Sfx name="da-quang.wav" at={head + 8} volume={0.4} />
      {[k1, k2, k3].map((f, i) => (
        <React.Fragment key={f}>
          <Sfx name={`buoc-${i + 1}.wav`} at={f + 2} volume={0.35} />
        </React.Fragment>
      ))}
    </PaperPage>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 3: Học phí. Hóa đơn giấy in dần các khoản lỗ, cộng lại -30% vốn, mộc "ĐÃ TRẢ" bằng khoản tiết kiệm.         */
/* ----------------------------------------------------------------------------------------------------------------- */

const RECEIPT_ROWS: [string, string][] = [
  ["Mua theo nhóm chat", "−8%"],
  ["Gồng lỗ", "−15%"],
  ["Bán đáy", "−7%"],
];

export const HocPhi: React.FC = () => {
  const cue = useCue();
  const frame = useCurrentFrame();
  const title = cue("học bằng tiền thật", 66);
  const fee = cue("trả học phí", 100);
  const paid = cue("của mình", 140);
  // Hóa đơn in dần từ lúc nói "học bằng tiền thật" tới lúc nói "tiết kiệm"
  const printEnd = cue("tiết kiệm", 132);
  const printed = interpolate(frame, [title - 6, printEnd], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const head = useEnter(0, 12);
  const titleIn = useEnter(title - 4, 10);
  return (
    <PaperPage page="trang 3">
      <div style={{ position: "absolute", top: 180, left: 140, right: 80, opacity: head }}>
        <Kicker>Học phí đắt nhất</Kicker>
        <div style={{ height: 22 }} />
        <div style={{ opacity: titleIn, transform: `translateY(${(1 - titleIn) * 24}px)` }}>
          <Title size={124}>
            Học bằng
            <br />
            <Marker progress={useProgress(title + 10, 12)}>tiền thật</Marker>
          </Title>
        </div>
      </div>

      {/* Khe máy in và hóa đơn chạy ra */}
      <div style={{ position: "absolute", top: 600, left: 170, width: 740, height: 26, borderRadius: 13, background: PAPER.ink, opacity: 0.85 }} />
      <div style={{ position: "absolute", top: 612, left: 200, width: 680, height: 760 * printed, overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            top: 0,
            width: 680,
            height: 760,
            background: "#FFFEFA",
            boxShadow: "0 14px 22px -12px rgba(60,40,10,0.4)",
            clipPath: "polygon(0 0, 100% 0, 100% 97%, 95% 100%, 90% 97%, 85% 100%, 80% 97%, 75% 100%, 70% 97%, 65% 100%, 60% 97%, 55% 100%, 50% 97%, 45% 100%, 40% 97%, 35% 100%, 30% 97%, 25% 100%, 20% 97%, 15% 100%, 10% 97%, 5% 100%, 0 97%)",
            padding: "44px 50px",
            fontFamily: PAPER.body,
            color: PAPER.ink,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <div style={{ textAlign: "center", fontFamily: PAPER.serif, fontWeight: 900, fontSize: 50, letterSpacing: "0.02em" }}>HÓA ĐƠN HỌC PHÍ</div>
          <div style={{ textAlign: "center", fontSize: 28, color: PAPER.inkSoft, marginTop: 6 }}>Thị trường chứng khoán · 3 tháng</div>
          <div style={{ borderTop: `3px dashed ${PAPER.inkSoft}`, margin: "26px 0 18px", opacity: 0.6 }} />
          {RECEIPT_ROWS.map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 38, fontWeight: 500, padding: "12px 0" }}>
              <span>{k}</span>
              <span style={{ color: PAPER.red, fontWeight: 700 }}>{v}</span>
            </div>
          ))}
          <div style={{ borderTop: `3px dashed ${PAPER.inkSoft}`, margin: "18px 0", opacity: 0.6 }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 50, fontWeight: 700 }}>
            <span>TỔNG</span>
            <span style={{ color: PAPER.red }}>−30% vốn</span>
          </div>
          <Hand size={40} color={PAPER.blue} style={{ marginTop: 34 }}>
            Người trả: khoản tiết kiệm của bạn
          </Hand>
          <Hand size={26} color={PAPER.inkSoft} style={{ marginTop: 18 }}>
            * Số liệu giả định
          </Hand>
        </div>
      </div>
      <Stamp text="ĐÃ TRẢ" at={Math.max(fee, paid - 4)} size={84} rotate={-14} style={{ left: 560, top: 1250 }} />

      <WordCaption fallback={[{ text: "học bằng tiền thật, và trả học phí bằng chính khoản tiết kiệm của mình.", from: 0, to: 600 }]} />
      <Sfx name="cop.wav" at={Math.max(fee, paid - 4) + 4} volume={0.55} />
      <Sfx name="da-quang.wav" at={title + 10} volume={0.4} />
      <Sfx name="may-in.wav" at={title - 6} duration={printEnd - title + 6} volume={0.3} />
    </PaperPage>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 5: Vì sao hiệu quả. Bảng so sánh vẽ tay Học bằng tiền thật / tiền ảo, mỗi hàng hiện khi lời đọc nêu lý do.   */
/* ----------------------------------------------------------------------------------------------------------------- */

const COMPARE: { label: string; real: string; paper: string; cue: string; fallback: number }[] = [
  { label: "Khi sai", real: "mất tiền thật", paper: "không mất đồng nào", cue: "vì sai", fallback: 48 },
  { label: "Luyện tập", real: "ít, vì sợ mất", paper: "lặp lại thành phản xạ", cue: "vì luyện", fallback: 126 },
  { label: "Giá biến động", real: "làm theo cảm xúc", paper: "theo quy tắc đã thử", cue: "và vì quy tắc", fallback: 222 },
];

const COL = [200, 280, 360];
const ROW_H = 150;
const HEAD_H = 90;

export const HieuQua: React.FC = () => {
  const cue = useCue();
  const head = useEnter(0, 12);
  const grid = useProgress(6, 24);
  const rows = COMPARE.map((r) => cue(r.cue, r.fallback));
  const calm = cue("bình tĩnh", 315);
  const rowIn = [useEnter(rows[0]), useEnter(rows[1]), useEnter(rows[2])];
  const circles = [useProgress(rows[0] + 18, 14), useProgress(rows[1] + 18, 14), useProgress(rows[2] + 18, 14)];
  const W = COL[0] + COL[1] + COL[2];
  const H = HEAD_H + ROW_H * 3;
  return (
    <PaperPage page="trang 5">
      <div style={{ position: "absolute", top: 180, left: 140, right: 80, opacity: head }}>
        <Kicker color={PAPER.green}>Vì sao cách này hiệu quả?</Kicker>
        <div style={{ height: 22 }} />
        <Title size={112}>
          Sai trên giấy,
          <br />
          <Marker progress={useProgress(calm, 14)}>vững</Marker> ngoài đời
        </Title>
      </div>

      <div style={{ position: "absolute", top: 600, left: 90, width: 900 }}>
        <Sheet at={2} rotate={-0.8} style={{ padding: "26px 30px" }}>
          <div style={{ position: "relative", width: W, height: H }}>
            <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
              {/* Kẻ bảng bằng mực */}
              <InkPath d={`M0 ${HEAD_H} L ${W} ${HEAD_H + 2}`} progress={grid} width={4} />
              {[1, 2].map((r) => (
                <InkPath key={r} d={`M0 ${HEAD_H + ROW_H * r} L ${W} ${HEAD_H + ROW_H * r - 2}`} progress={grid} width={2.5} color={PAPER.inkSoft} />
              ))}
              <InkPath d={`M${COL[0]} 0 L ${COL[0] + 2} ${H}`} progress={grid} width={2.5} color={PAPER.inkSoft} />
              <InkPath d={`M${COL[0] + COL[1]} 0 L ${COL[0] + COL[1] - 2} ${H}`} progress={grid} width={2.5} color={PAPER.inkSoft} />
              {/* Khoanh xanh ô tiền ảo */}
              {circles.map((c, i) => (
                <InkPath
                  key={i}
                  d={`M${COL[0] + COL[1] + 30} ${HEAD_H + ROW_H * i + 30} C ${W - 10} ${HEAD_H + ROW_H * i + 10}, ${W + 8} ${HEAD_H + ROW_H * i + ROW_H - 20}, ${COL[0] + COL[1] + 40} ${HEAD_H + ROW_H * i + ROW_H - 22} C ${COL[0] + COL[1] + 4} ${HEAD_H + ROW_H * i + ROW_H - 30}, ${COL[0] + COL[1] + 6} ${HEAD_H + ROW_H * i + 26}, ${COL[0] + COL[1] + 60} ${HEAD_H + ROW_H * i + 20}`}
                  progress={c}
                  width={4}
                  color={PAPER.green}
                />
              ))}
            </svg>
            {/* Tiêu đề cột */}
            <div style={{ position: "absolute", left: COL[0], width: COL[1], top: 14, textAlign: "center", fontFamily: PAPER.serif, fontWeight: 800, fontSize: 40, color: PAPER.red, opacity: grid }}>
              Tiền thật
            </div>
            <div style={{ position: "absolute", left: COL[0] + COL[1], width: COL[2], top: 14, textAlign: "center", fontFamily: PAPER.serif, fontWeight: 800, fontSize: 40, color: PAPER.green, opacity: grid }}>
              Tiền ảo
            </div>
            {COMPARE.map((r, i) => (
              <div key={r.label} style={{ position: "absolute", top: HEAD_H + ROW_H * i, left: 0, width: W, height: ROW_H, display: "flex", alignItems: "center", opacity: rowIn[i] }}>
                <div style={{ width: COL[0], paddingRight: 16, fontFamily: PAPER.serif, fontWeight: 800, fontSize: 36, color: PAPER.ink, lineHeight: 1.05 }}>{r.label}</div>
                <Hand size={38} color={PAPER.inkSoft} style={{ width: COL[1], padding: "0 20px", textAlign: "center" }}>
                  <span style={{ color: PAPER.red }}>✗ </span>
                  {r.real}
                </Hand>
                <Hand size={38} color={PAPER.blue} style={{ width: COL[2], padding: "0 24px", textAlign: "center" }}>
                  <span style={{ color: PAPER.green }}>✓ </span>
                  {r.paper}
                </Hand>
              </div>
            ))}
          </div>
        </Sheet>
      </div>

      <WordCaption fallback={[{ text: "Vì sai trên tiền ảo không mất tiền thật.", from: 0, to: 600 }]} />

      {/* Bảng kẻ bằng thước, mỗi hàng một nốt, khoanh ô tiền ảo bằng bút */}
      <Sfx name="ke-thuoc.wav" at={6} volume={0.35} />
      {rows.map((r, i) => (
        <React.Fragment key={i}>
          <Sfx name={`buoc-${i + 1}.wav`} at={r} volume={0.45} />
          <Sfx name="khoanh.wav" at={r + 18} volume={0.55} />
        </React.Fragment>
      ))}
      <Sfx name="da-quang.wav" at={calm} volume={0.4} />
    </PaperPage>
  );
};
