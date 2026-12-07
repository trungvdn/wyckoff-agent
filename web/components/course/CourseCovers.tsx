// Ảnh bìa thẻ khóa học ở /khoa-hoc: hình vẽ minh họa, không phải dữ liệu giá. Ẩn với trình đọc màn hình.

// [mở, đóng, cao, thấp] theo tọa độ y của SVG (y nhỏ là giá cao)
const CANDLES: [number, number, number, number][] = [
  [196, 178, 170, 204], [178, 186, 172, 194], [186, 162, 156, 190], [162, 150, 142, 170], [150, 158, 144, 168],
  [158, 132, 124, 162], [132, 140, 122, 148], [140, 112, 104, 144], [112, 94, 84, 118],
];
const VOLUMES = [20, 13, 25, 28, 12, 30, 15, 34, 40];

// Bảng giá thu nhỏ: mã và màu bảng điện Việt Nam (trần, tăng, đứng giá, giảm, sàn)
const BOARD: { code: string; tone: string }[] = [
  { code: "HPG", tone: "fill-pos" }, { code: "FPT", tone: "fill-ceiling" }, { code: "VNM", tone: "fill-neg" },
  { code: "MWG", tone: "fill-ref" }, { code: "VCB", tone: "fill-floor" },
];

/** Nhập môn chứng khoán: bảng điện thu nhỏ bên cạnh biểu đồ nến và khối lượng. Rê vào thẻ thì nến cuối sáng lên. */
function IntroCover() {
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      <rect x={14} y={20} width={164} height={222} rx={12} className="fill-surface stroke-line-strong" />
      <text x={30} y={48} className="fill-muted text-[13px] font-semibold">Bảng giá</text>
      <line x1={14} y1={62} x2={178} y2={62} className="stroke-line" />
      {BOARD.map((r, i) => {
        const y = 92 + i * 33;
        return (
          <g key={r.code}>
            <text x={30} y={y} className="fill-fg-2 font-mono text-[15px] font-semibold">{r.code}</text>
            <rect x={96} y={y - 12} width={38} height={14} rx={3} className={r.tone} />
            <rect x={140} y={y - 12} width={24} height={14} rx={3} className={r.tone} opacity={0.35} />
          </g>
        );
      })}
      {[70, 120, 170].map((y) => <line key={y} x1={198} y1={y} x2={506} y2={y} className="stroke-grid" />)}
      {CANDLES.map(([o, c, h, l], i) => {
        const x = 214 + i * 34;
        const tone = c < o ? "fill-pos stroke-pos" : "fill-neg stroke-neg";
        const last = i === CANDLES.length - 1;
        return (
          <g key={i} className={tone}>
            {last && <rect x={x - 15} y={h - 8} width={30} height={l - h + 16} rx={8} stroke="none" opacity={0.14} className="transition-opacity duration-300 group-hover:opacity-35" />}
            <line x1={x} y1={h} x2={x} y2={l} strokeWidth={2} />
            <rect x={x - 9} y={Math.min(o, c)} width={18} height={Math.max(4, Math.abs(o - c))} rx={2} />
            <rect x={x - 9} y={250 - VOLUMES[i]} width={18} height={VOLUMES[i]} rx={2} opacity={0.3} stroke="none" />
          </g>
        );
      })}
    </svg>
  );
}

const BARS = [56, 74, 68, 96, 110, 126, 148];

/** Phân tích cơ bản doanh nghiệp: cột doanh thu và lợi nhuận, đường biên lợi nhuận. */
function FundamentalCover() {
  const margin = BARS.map((h, i) => [64 + i * 66, 168 - h * 0.78] as const);
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {[80, 134, 188].map((y) => <line key={y} x1={24} y1={y} x2={496} y2={y} className="stroke-grid" />)}
      {BARS.map((h, i) => (
        <g key={i}>
          <rect x={44 + i * 66} y={232 - h} width={22} height={h} rx={4} className="fill-fin-revenue" opacity={0.35 + i * 0.09} />
          <rect x={69 + i * 66} y={232 - h * 0.42} width={14} height={h * 0.42} rx={3} className="fill-fin-profit" opacity={0.85} />
        </g>
      ))}
      <polyline points={margin.map((p) => p.join(",")).join(" ")} fill="none" className="stroke-event" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {margin.map(([x, y]) => <circle key={x} cx={x} cy={y} r={4.5} className="fill-surface stroke-event" strokeWidth={2.5} />)}
      <line x1={24} y1={232} x2={496} y2={232} className="stroke-line-strong" />
      <text x={28} y={34} className="fill-muted text-[13px] font-semibold">Doanh thu, lợi nhuận, biên</text>
    </svg>
  );
}

// Một chu kỳ: đáy đi ngang, dốc lên, đỉnh đi ngang, dốc xuống
const CYCLE = "M16 196 C34 214 50 176 68 194 C84 212 100 178 118 192 C136 206 142 178 156 170 C184 154 188 150 204 124 C222 94 232 104 248 76 C260 56 268 62 284 52 C300 40 310 74 326 58 C342 42 356 76 372 60 C386 46 398 66 408 86 C428 124 436 112 452 148 C466 180 482 172 504 206";
const PHASES = [
  { label: "Tích lũy", x: 76, from: 16, to: 146 },
  { label: "Tăng giá", x: 205, from: 146, to: 266 },
  { label: "Phân phối", x: 338, from: 266, to: 402 },
  { label: "Giảm giá", x: 456, from: 402, to: 504 },
];

/** Phương pháp Wyckoff: đường chu kỳ 4 pha phát sáng. Rê vào thẻ thì quầng sáng quanh đường đậm lên. */
function CycleCover() {
  return (
    <svg viewBox="0 0 520 262" aria-hidden="true" className="h-auto w-full">
      {PHASES.map((p, i) => (
        <g key={p.label}>
          <rect x={p.from} y={22} width={p.to - p.from - 3} height={204} rx={8} className={i % 2 ? "fill-pos" : "fill-event"} opacity={0.06} />
          <text x={p.x} y={248} textAnchor="middle" className="fill-fg-2 text-[14px] font-semibold">{p.label}</text>
        </g>
      ))}
      <path d={CYCLE} fill="none" className="stroke-pos opacity-20 transition-opacity duration-300 group-hover:opacity-40" strokeWidth={16} strokeLinecap="round" />
      <path d={CYCLE} fill="none" className="stroke-pos" opacity={0.45} strokeWidth={7} strokeLinecap="round" />
      <path d={CYCLE} fill="none" className="stroke-pos-hover" strokeWidth={2.5} strokeLinecap="round" />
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

/** Ảnh bìa theo khóa; khóa chưa có hình riêng dùng đường chu kỳ Wyckoff. */
export function CourseCover({ kind }: { kind: CoverKind | string }) {
  if (kind === "nhap-mon") return <IntroCover />;
  if (kind === "co-ban") return <FundamentalCover />;
  if (kind === "ky-thuat") return <TechnicalCover />;
  if (kind === "rui-ro") return <RiskCover />;
  if (kind === "dong-tien") return <FlowCover />;
  return <CycleCover />;
}
