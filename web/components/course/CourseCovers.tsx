// Ảnh bìa thẻ khóa học ở /khoa-hoc: hình vẽ minh họa, không phải dữ liệu giá. Ẩn với trình đọc màn hình.
import { WyckoffSchematic } from "./WyckoffSchematic";

// [mở, đóng, cao, thấp] theo tọa độ y của SVG (y nhỏ là giá cao)
const CANDLES: [number, number, number, number][] = [
  [178, 160, 150, 186], [160, 168, 152, 176], [168, 146, 140, 172], [146, 132, 124, 152], [132, 140, 126, 148],
  [140, 120, 112, 144], [120, 126, 108, 134], [126, 104, 96, 130], [104, 112, 98, 118], [112, 90, 82, 116],
  [90, 98, 84, 106], [98, 76, 68, 102],
];
const VOLUMES = [22, 14, 26, 30, 12, 28, 16, 34, 14, 30, 12, 36];

// Bảng giá thu nhỏ: mã, màu theo tăng / giảm / đứng giá
const BOARD: { code: string; tone: "pos" | "neg" | "ref" }[] = [
  { code: "HPG", tone: "pos" }, { code: "FPT", tone: "pos" }, { code: "VNM", tone: "neg" },
  { code: "MWG", tone: "ref" }, { code: "VCB", tone: "pos" },
];
const TONE = { pos: "fill-pos", neg: "fill-neg", ref: "fill-ref" } as const;

/** Nhập môn chứng khoán: biểu đồ nến cơ bản kèm khối lượng và một bảng giá thu nhỏ. */
function IntroCover() {
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[60, 110, 160, 210].map((y) => <line key={y} x1={20} y1={y} x2={330} y2={y} className="stroke-grid" />)}
      {CANDLES.map(([o, c, h, l], i) => {
        const x = 34 + i * 25;
        const up = c < o;
        return (
          <g key={i} className={up ? "fill-pos stroke-pos" : "fill-neg stroke-neg"}>
            <line x1={x} y1={h} x2={x} y2={l} strokeWidth={1.5} />
            <rect x={x - 7} y={Math.min(o, c)} width={14} height={Math.max(3, Math.abs(o - c))} rx={1.5} />
            <rect x={x - 7} y={244 - VOLUMES[i]} width={14} height={VOLUMES[i]} rx={1.5} opacity={0.35} stroke="none" />
          </g>
        );
      })}
      <g>
        <rect x={352} y={28} width={148} height={206} rx={10} className="fill-sunken stroke-line" />
        <text x={368} y={54} className="fill-muted text-[12px] font-semibold">Bảng giá</text>
        {BOARD.map((r, i) => {
          const y = 82 + i * 32;
          return (
            <g key={r.code}>
              <text x={368} y={y} className="fill-fg-2 font-mono text-[13px]">{r.code}</text>
              <rect x={424} y={y - 10} width={30} height={10} rx={3} className={TONE[r.tone]} opacity={0.85} />
              <rect x={460} y={y - 10} width={24} height={10} rx={3} className={TONE[r.tone]} opacity={0.4} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

const BARS = [70, 92, 84, 118, 132, 150, 176];

/** Phân tích cơ bản doanh nghiệp: cột doanh thu theo năm, đường biên lợi nhuận. */
function FundamentalCover() {
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[70, 130, 190].map((y) => <line key={y} x1={30} y1={y} x2={490} y2={y} className="stroke-grid" />)}
      {BARS.map((h, i) => (
        <rect key={i} x={50 + i * 64} y={226 - h} width={36} height={h} rx={4} className="fill-macro" opacity={0.25 + i * 0.1} />
      ))}
      <polyline
        points={BARS.map((h, i) => `${68 + i * 64},${200 - h * 0.9}`).join(" ")}
        fill="none"
        className="stroke-event"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <line x1={30} y1={226} x2={490} y2={226} className="stroke-line-strong" />
    </svg>
  );
}

const LINE = [180, 166, 172, 150, 158, 132, 140, 118, 126, 104, 112, 90, 98, 76];

/** Phân tích kỹ thuật: đường giá, đường trung bình và chỉ báo dao động bên dưới. */
function TechnicalCover() {
  const pts = (ys: number[], dx: number) => ys.map((y, i) => `${30 + i * dx},${y}`).join(" ");
  const ma = LINE.map((_, i) => {
    const w = LINE.slice(Math.max(0, i - 3), i + 1);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
  const osc = [226, 214, 220, 204, 212, 198, 208, 196, 206, 194, 204, 190, 202, 192];
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[60, 120].map((y) => <line key={y} x1={20} y1={y} x2={500} y2={y} className="stroke-grid" />)}
      <polyline points={pts(LINE, 35)} fill="none" className="stroke-fg-2" strokeWidth={2} strokeLinejoin="round" />
      <polyline points={pts(ma, 35)} fill="none" className="stroke-ema-fast" strokeWidth={2} strokeLinejoin="round" />
      <line x1={20} y1={186} x2={500} y2={186} className="stroke-line" strokeDasharray="4 4" />
      <line x1={20} y1={230} x2={500} y2={230} className="stroke-line" strokeDasharray="4 4" />
      <polyline points={pts(osc, 35)} fill="none" className="stroke-ema-slow" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}

const EQUITY = [
  [30, 200], [90, 200], [90, 176], [160, 176], [160, 152], [230, 150], [230, 124], [300, 122], [300, 96], [370, 94], [370, 70], [440, 68],
];

/** Quản trị rủi ro: đường vốn dạng bậc thang, ngưỡng sụt giảm tối đa (nét đứt) và vùng Risk:Reward 1:3. */
function RiskCover() {
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[60, 110, 160].map((y) => <line key={y} x1={20} y1={y} x2={500} y2={y} className="stroke-grid" />)}
      <polyline points={EQUITY.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" className="stroke-fg-2" strokeWidth={2.5} strokeLinejoin="round" />
      <line x1={20} y1={226} x2={500} y2={226} className="stroke-neg" strokeWidth={1.5} strokeDasharray="6 5" />
      <text x={24} y={244} className="fill-muted text-[12px]">Max Drawdown</text>
      <rect x={450} y={146} width={36} height={24} rx={3} className="fill-neg" opacity={0.35} />
      <rect x={450} y={74} width={36} height={72} rx={3} className="fill-pos" opacity={0.35} />
      <text x={434} y={64} className="fill-fg-2 font-mono text-[12px]">R:R 1:3</text>
    </svg>
  );
}

const FLOW_SERIES = [
  { cls: "stroke-macro", ys: [170, 150, 160, 130, 140, 110, 120] },
  { cls: "stroke-event", ys: [190, 184, 170, 176, 160, 150, 154] },
  { cls: "stroke-ema-slow", ys: [200, 196, 202, 190, 196, 184, 190] },
];
const FLOW_BARS = [22, 30, 18, 36, 26, 40, 32];

/** Dòng tiền lớn và vĩ mô: cột thanh khoản, các đường dòng tiền theo nhóm nhà đầu tư, đường xu hướng VN-Index. */
function FlowCover() {
  const pts = (ys: number[]) => ys.map((y, i) => `${50 + i * 70},${y}`).join(" ");
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[70, 130, 190].map((y) => <line key={y} x1={30} y1={y} x2={490} y2={y} className="stroke-grid" />)}
      {FLOW_BARS.map((h, i) => (
        <rect key={i} x={36 + i * 70} y={240 - h} width={28} height={h} rx={3} className="fill-macro" opacity={0.3} />
      ))}
      {FLOW_SERIES.map((s) => (
        <polyline key={s.cls} points={pts(s.ys)} fill="none" className={s.cls} strokeWidth={2} strokeLinejoin="round" />
      ))}
      <polyline points={pts([150, 138, 120, 126, 100, 86, 70])} fill="none" className="stroke-fg-2" strokeWidth={2.5} strokeDasharray="6 5" strokeLinejoin="round" />
      <line x1={30} y1={240} x2={490} y2={240} className="stroke-line-strong" />
    </svg>
  );
}

export type CoverKind = "nhap-mon" | "wyckoff" | "co-ban" | "ky-thuat" | "rui-ro" | "dong-tien";

/** Ảnh bìa theo khóa; khóa chưa có hình riêng dùng sơ đồ Wyckoff. */
export function CourseCover({ kind }: { kind: CoverKind | string }) {
  if (kind === "nhap-mon") return <IntroCover />;
  if (kind === "co-ban") return <FundamentalCover />;
  if (kind === "ky-thuat") return <TechnicalCover />;
  if (kind === "rui-ro") return <RiskCover />;
  if (kind === "dong-tien") return <FlowCover />;
  return <WyckoffSchematic diagram="accumulation" highlight="" decorative />;
}
