// Hình xem trước của từng trò chơi (#103): SVG tĩnh vẽ bằng token màu, không dữ liệu thật, không gọi API.
import type { ReactNode } from "react";

export type PreviewKind = "contest" | "replay" | "duel" | "redflag" | "pulse" | "cycle" | "valuation" | "governor" | "signal" | "order" | "detective" | "volume" | "discipline";

// Nội dung vẽ trong khung 320x150 đặt giữa khung rộng 730: điện thoại cắt hai bên (slice), desktop thấy cả nền lưới.
const W = 730;
const H = 150;
const PAD = 205;

// Nến minh họa: [mở, cao, thấp, đóng] theo toạ độ y (nhỏ hơn là giá cao hơn).
type Candle = [number, number, number, number];

function Candles({ data, x0, step, hidden = false }: { data: Candle[]; x0: number; step: number; hidden?: boolean }) {
  return (
    <g opacity={hidden ? 0.35 : 1}>
      {data.map(([o, h, l, c], i) => {
        const x = x0 + i * step;
        const up = c <= o;
        const cls = up ? "fill-pos stroke-pos" : "fill-neg stroke-neg";
        return (
          <g key={i} className={cls}>
            <line x1={x} x2={x} y1={h} y2={l} strokeWidth={1.4} />
            <rect x={x - 3.5} width={7} y={Math.min(o, c)} height={Math.max(Math.abs(o - c), 2)} rx={1} strokeWidth={0} />
          </g>
        );
      })}
    </g>
  );
}

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid slice" className="block h-full w-full">
      <defs>
        <pattern id="gp-grid" x={PAD} width="32" height="30" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V30" className="fill-none stroke-grid" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} className="fill-sunken" />
      <rect width={W} height={H} fill="url(#gp-grid)" />
      <g transform={`translate(${PAD} 0)`}>{children}</g>
    </svg>
  );
}

const ACCUM: Candle[] = [
  [40, 34, 56, 52], [52, 46, 78, 74], [74, 66, 104, 98], [98, 90, 118, 112], [112, 82, 120, 90],
  [90, 78, 108, 102], [102, 92, 116, 98], [98, 90, 112, 108], [108, 96, 128, 118], [118, 100, 124, 104],
  [104, 84, 110, 90], [90, 70, 94, 74], [74, 56, 80, 60], [60, 44, 66, 48],
];

function Contest() {
  const rows = [
    { y: 28, w: 150, rank: "1", tone: "fill-medal-gold" },
    { y: 62, w: 118, rank: "2", tone: "fill-medal-silver" },
    { y: 96, w: 92, rank: "3", tone: "fill-medal-bronze" },
  ];
  return (
    <Frame label="Bảng xếp hạng giải đấu">
      {rows.map((r) => (
        <g key={r.rank}>
          <circle cx={36} cy={r.y + 12} r={11} className={r.tone} />
          <text x={36} y={r.y + 16.5} textAnchor="middle" className="fill-on-pos text-[12px] font-bold">{r.rank}</text>
          <rect x={58} y={r.y} width={r.w} height={24} rx={6} className="fill-raised" />
          <rect x={58} y={r.y} width={r.w} height={24} rx={6} className="fill-pos/20" />
          <rect x={68} y={r.y + 9} width={r.w * 0.45} height={6} rx={3} className="fill-fg-2/70" />
        </g>
      ))}
      <path d="M232 118 L252 98 L270 106 L296 66" className="fill-none stroke-pos" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={296} cy={66} r={4.5} className="fill-pos" />
      <text x={232} y={136} className="fill-muted text-[10px]">ROI</text>
    </Frame>
  );
}

function Replay() {
  return (
    <Frame label="Biểu đồ nến bị che phần sau, ba nút Mua, Đứng ngoài, Bán">
      <Candles data={ACCUM.slice(0, 9)} x0={20} step={17} />
      <Candles data={ACCUM.slice(9)} x0={173} step={17} hidden />
      <line x1={165} x2={165} y1={10} y2={104} className="stroke-event" strokeWidth={1.5} strokeDasharray="4 4" />
      <rect x={212} y={36} width={34} height={34} rx={8} className="fill-raised stroke-line-strong" />
      <text x={229} y={59} textAnchor="middle" className="fill-event text-[20px] font-bold">?</text>
      {[
        { x: 20, t: "Mua", c: "fill-pos/25 stroke-pos text-pos" },
        { x: 112, t: "Đứng ngoài", c: "fill-raised stroke-line-strong text-fg-2" },
        { x: 236, t: "Bán", c: "fill-neg/25 stroke-neg text-neg" },
      ].map((b) => (
        <g key={b.t} className={b.c}>
          <rect x={b.x} y={114} width={b.t === "Đứng ngoài" ? 92 : 64} height={26} rx={8} strokeWidth={1} />
          <text x={b.x + (b.t === "Đứng ngoài" ? 46 : 32)} y={131} textAnchor="middle" className="fill-current stroke-none text-[11px] font-semibold">{b.t}</text>
        </g>
      ))}
    </Frame>
  );
}

function Detective() {
  const tags = [
    { x: 20, y: 120, t: "SC" },
    { x: 80, y: 28, t: "AR" },
    { x: 130, y: 112, t: "ST" },
    { x: 214, y: 134, t: "Spring" },
  ];
  const wk: Candle[] = [
    [40, 30, 60, 56], [56, 50, 96, 92], [92, 82, 124, 118], [118, 52, 124, 60], [60, 54, 96, 90],
    [90, 84, 112, 106], [106, 94, 120, 116], [114, 100, 124, 120], [120, 106, 128, 112], [112, 100, 130, 124],
    [124, 98, 130, 102], [102, 74, 108, 80], [80, 54, 86, 60],
  ];
  return (
    <Frame label="Biểu đồ có các nhãn SC, AR, ST, Spring cần đánh dấu">
      <Candles data={wk} x0={22} step={22} />
      {tags.map((t) => (
        <g key={t.t}>
          <rect x={t.x - 4} y={t.y - 13} width={t.t.length * 7 + 12} height={18} rx={9} className="fill-event-soft stroke-event" strokeWidth={1} />
          <text x={t.x + 2} y={t.y} className="fill-event text-[10px] font-bold">{t.t}</text>
        </g>
      ))}
    </Frame>
  );
}

function Volume() {
  const vols = [30, 44, 38, 62, 90, 54, 36, 28, 46, 70, 52, 34, 40, 58, 24];
  return (
    <Frame label="Chỉ có cột khối lượng, giá bị che">
      {vols.map((v, i) => (
        <rect key={i} x={16 + i * 19.5} y={130 - v} width={12} height={v} rx={2} className={i === 4 ? "fill-event" : "fill-vol"} />
      ))}
      <rect x={16} y={14} width={290} height={52} rx={8} className="fill-raised/80 stroke-line-strong" strokeDasharray="5 4" />
      <text x={161} y={46} textAnchor="middle" className="fill-muted text-[12px] font-medium">Giá bị che · Cung hay cầu?</text>
    </Frame>
  );
}

function Discipline() {
  return (
    <Frame label="Đường giá với mức chốt lãi và cắt lỗ tự đặt">
      <line x1={14} x2={306} y1={34} y2={34} className="stroke-pos" strokeWidth={1.4} strokeDasharray="6 4" />
      <line x1={14} x2={306} y1={118} y2={118} className="stroke-neg" strokeWidth={1.4} strokeDasharray="6 4" />
      <text x={16} y={28} className="fill-pos text-[10px] font-semibold">Chốt lãi</text>
      <text x={16} y={132} className="fill-neg text-[10px] font-semibold">Cắt lỗ</text>
      <path d="M20 84 L60 70 L92 92 L128 60 L158 78 L194 52 L224 70 L262 40" className="fill-none stroke-fg-2" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={262} cy={40} r={5} className="fill-pos" />
    </Frame>
  );
}

/** Thám Tử Báo Cáo Tài Chính: bảng số liệu có một dòng viền vàng, cột lợi nhuận tăng và dòng tiền cắm xuống, kính lúp. */
function RedFlag() {
  const rows = [{ y: 18, w: 96 }, { y: 40, w: 84, flag: true }, { y: 62, w: 104 }, { y: 84, w: 76 }];
  const profit = [14, 22, 34, 48];
  const cash = [-8, -20, -32, -46];
  return (
    <Frame label="Bảng số liệu có dòng bất thường, lợi nhuận tăng nhưng dòng tiền âm">
      <rect x={14} y={8} width={150} height={102} rx={8} className="fill-raised stroke-line-strong" />
      {rows.map((r) => (
        <g key={r.y}>
          {r.flag && <rect x={18} y={r.y - 4} width={142} height={18} rx={4} className="fill-medal-gold/15 stroke-medal-gold" strokeWidth={1.2} />}
          <rect x={24} y={r.y + 2} width={r.w * 0.5} height={6} rx={3} className={r.flag ? "fill-medal-gold" : "fill-fg-2/60"} />
          <rect x={112} y={r.y + 2} width={40} height={6} rx={3} className={r.flag ? "fill-neg" : "fill-muted/60"} />
        </g>
      ))}
      <line x1={184} x2={306} y1={74} y2={74} className="stroke-line-strong" strokeWidth={1} />
      {profit.map((v, i) => <rect key={`p${i}`} x={190 + i * 29} y={74 - v} width={10} height={v} rx={1.5} className="fill-pos" />)}
      {cash.map((v, i) => <rect key={`c${i}`} x={201 + i * 29} y={74} width={10} height={-v} rx={1.5} className="fill-neg" />)}
      <g className="stroke-medal-gold" strokeWidth={3} fill="none">
        <circle cx={128} cy={118} r={14} className="fill-sunken/40" />
        <line x1={138} y1={128} x2={152} y2={142} strokeLinecap="round" />
      </g>
    </Frame>
  );
}

// Góc trên phải minh họa để trống cho pill thưởng của thẻ trò chơi (GameShowcase: PerkPills)
/** Đấu Trường Nến Mù: nến chạy dần, hai đường tài sản (Bạn, đối thủ), huy hiệu VS và đồng hồ. */
function Duel() {
  return (
    <Frame label="Hai đường tài sản của bạn và đối thủ chạy theo biểu đồ nến">
      <Candles data={ACCUM.slice(0, 11)} x0={18} step={17} />
      <path d="M18 98 L60 92 L96 100 L132 76 L170 70 L206 50" className="fill-none stroke-pos" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 98 L60 102 L96 96 L132 92 L170 84 L206 80" className="fill-none stroke-game-accent" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
      <circle cx={206} cy={50} r={4.5} className="fill-pos" />
      <circle cx={206} cy={80} r={4} className="fill-game-accent" />
      <rect x={232} y={40} width={64} height={38} rx={10} className="fill-raised stroke-line-strong" />
      <text x={264} y={66} textAnchor="middle" className="fill-fg text-[18px] font-black">VS</text>
      <rect x={232} y={86} width={64} height={24} rx={8} className="fill-neg/20 stroke-neg" strokeWidth={1} />
      <text x={264} y={102} textAnchor="middle" className="fill-neg text-[12px] font-bold">42s</text>
      <text x={18} y={136} className="fill-pos text-[10px] font-semibold">Bạn</text>
      <text x={52} y={136} className="fill-game-accent text-[10px] font-semibold">Đối thủ</text>
    </Frame>
  );
}

/** Dự Đoán Phiên Mai: luống năm ô trồng số mầm khác nhau, hoa nở ở ô bướm đậu. */
function Pulse() {
  const seeds = [1, 3, 4, 2, 1];
  return (
    <Frame label="Luống đất năm ô, hoa nở ở ô bướm đậu">
      <rect x={-PAD} width={W} height={H} className="fill-garden-day" />
      <rect x={-PAD} y={72} width={W} height={42} className="fill-garden-day-mid" />
      <circle cx={282} cy={22} r={11} className="fill-garden-petal" />
      <rect x={128} width={64} height={H} className="fill-garden-moon" opacity={0.45} />
      <rect x={-PAD} y={114} width={W} height={36} className="fill-garden-soil" />
      <rect x={-PAD} y={112} width={W} height={4} className="fill-garden-ridge" />
      {seeds.map((n, z) => Array.from({ length: n }, (_, i) => {
        const x = 32 + z * 64 + (i - (n - 1) / 2) * 13;
        const top = 112 - 30 - (i % 2) * 9;
        return z === 2 ? (
          <g key={`${z}-${i}`}>
            <path d={`M${x} 118V${top}`} strokeWidth={2.4} className="stroke-garden-stem" />
            {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx={x} cy={top - 5} rx={3.2} ry={5} transform={`rotate(${a} ${x} ${top})`} className={i % 2 ? "fill-garden-petal-2" : "fill-garden-petal"} />)}
            <circle cx={x} cy={top} r={3} className="fill-garden-core" />
          </g>
        ) : (
          <g key={`${z}-${i}`}>
            <path d={`M${x} 118V104`} strokeWidth={2.2} className="stroke-garden-stem" />
            <path d={`M${x} 110c-7 1-8-4-8-6 5-1 8 2 8 6zM${x} 107c0-6 4-7 8-6 0 4-3 7-8 6z`} className="fill-garden-leaf" />
          </g>
        );
      }))}
      {[1, 2, 3, 4].map((i) => <path key={i} d={`M${i * 64} 0V150`} className="stroke-garden-soil-deep" opacity={0.25} />)}
      <g transform="translate(141 34)">
        <path d="M18 15C13 2 1 3 3 11s10 9 15 5zM18 15C23 2 35 3 33 11s-10 9-15 5z" className="fill-garden-wing" />
        <path d="M18 17c-7 0-11 7-7 11s8-4 7-11zM18 17c7 0 11 7 7 11s-8-4-7-11z" className="fill-garden-wing-2" />
        <path d="M18 12v15" strokeWidth={2.4} strokeLinecap="round" className="stroke-garden-body" />
      </g>
    </Frame>
  );
}

/** Vòng Quay Khủng Hoảng: vòng tròn cơ cấu 4 lớp tài sản, đường tài sản đi qua các pha chu kỳ. */
function Cycle() {
  const arcs = [{ len: 35, cls: "stroke-fin-cf-investing" }, { len: 25, cls: "stroke-fin-profit" }, { len: 25, cls: "stroke-medal-gold" }, { len: 15, cls: "stroke-fin-revenue" }];
  const C = 2 * Math.PI * 34;
  const starts = arcs.reduce<number[]>((acc, a, i) => [...acc, i === 0 ? 0 : acc[i - 1] + (arcs[i - 1].len / 100) * C], []);
  return (
    <Frame label="Vòng tròn cơ cấu 4 lớp tài sản và đường tài sản qua các pha chu kỳ">
      <g transform="rotate(-90 70 70)">
        {arcs.map((a, i) => {
          const len = (a.len / 100) * C - 2;
          return <circle key={a.cls} cx={70} cy={70} r={34} fill="none" strokeWidth={14} className={a.cls} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-starts[i]} />;
        })}
      </g>
      <text x={70} y={75} textAnchor="middle" className="fill-fg text-[14px] font-bold">100%</text>
      <line x1={128} x2={306} y1={96} y2={96} className="stroke-line-strong" strokeWidth={1} strokeDasharray="3 3" />
      <path d="M128 96 L150 82 L172 64 L194 52 L216 74 L238 102 L260 92 L282 76 L304 66" className="fill-none stroke-game-accent" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M128 96 L304 88" className="fill-none stroke-medal-gold" strokeWidth={1.5} strokeDasharray="5 4" />
      {["Phục hồi", "Bùng nổ", "Khủng hoảng"].map((t, i) => (
        <text key={t} x={130 + i * 62} y={128} className="fill-muted text-[9px]">{t}</text>
      ))}
      <rect x={124} y={14} width={54} height={24} rx={6} className="fill-medal-gold/15 stroke-medal-gold" strokeWidth={1} />
      <text x={151} y={30} textAnchor="middle" className="fill-medal-gold text-[11px] font-bold">Q4/8</text>
    </Frame>
  );
}

/** Cân Định Giá: chiếc cân nghiêng về đĩa Giá trị, hai dòng P/E và ROE so với ngành, ba nút Rẻ / Hợp lý / Đắt. */
function Valuation() {
  const bars = [{ y: 30, label: "P/E", me: 46, avg: 90 }, { y: 62, label: "ROE", me: 104, avg: 70 }];
  const btns = [{ x: 14, cls: "fill-verdict-cheap", t: "Rẻ" }, { x: 72, cls: "fill-verdict-fair", t: "Hợp lý" }, { x: 130, cls: "fill-verdict-rich", t: "Đắt" }];
  return (
    <Frame label="Chiếc cân định giá nghiêng về phía giá trị, chỉ số so với ngành và ba nút kết luận">
      {bars.map((b) => (
        <g key={b.label}>
          <text x={14} y={b.y + 7} className="fill-fg-2 text-[10px] font-semibold">{b.label}</text>
          <rect x={44} y={b.y} width={b.me} height={7} rx={3.5} className="fill-verdict-cheap" />
          <rect x={44} y={b.y + 10} width={b.avg} height={4} rx={2} className="fill-muted/60" />
        </g>
      ))}
      {btns.map((b) => (
        <g key={b.t}>
          <rect x={b.x} y={98} width={52} height={24} rx={6} className={b.cls} />
          <text x={b.x + 26} y={114} textAnchor="middle" className="fill-on-verdict text-[10px] font-bold">{b.t}</text>
        </g>
      ))}
      <path d="M222 132 Q244 124 266 132 Z" className="fill-raised stroke-line-strong" />
      <rect x={241} y={30} width={6} height={100} rx={2} className="fill-line-strong" />
      <line x1={191} x2={297} y1={39} y2={21} className="stroke-fg-2" strokeWidth={4} strokeLinecap="round" />
      <g transform="translate(191 39)">
        <line x1={0} y1={0} x2={-18} y2={34} className="stroke-muted" /><line x1={0} y1={0} x2={18} y2={34} className="stroke-muted" />
        <path d="M-24 34 Q0 52 24 34 Z" className="fill-verdict-cheap stroke-line-strong" />
      </g>
      <g transform="translate(297 21)">
        <line x1={0} y1={0} x2={-18} y2={34} className="stroke-muted" /><line x1={0} y1={0} x2={18} y2={34} className="stroke-muted" />
        <path d="M-24 34 Q0 52 24 34 Z" className="fill-raised stroke-line-strong" />
      </g>
      <circle cx={244} cy={30} r={6} className="fill-medal-gold" />
    </Frame>
  );
}

function Governor() {
  // 3 thanh chỉ số có vùng an toàn và kim, cột lãi suất bên phải
  const bars = [{ y: 30, label: "GDP", at: 150 }, { y: 62, label: "CPI", at: 118 }, { y: 94, label: "USD", at: 196 }];
  return (
    <Frame label="Ba thanh chỉ số GDP, CPI, tỷ giá có vùng an toàn và kim, cạnh cột lãi suất điều hành">
      {bars.map((b) => (
        <g key={b.label}>
          <text x={14} y={b.y + 13} className="fill-fg-2 text-[10px] font-semibold">{b.label}</text>
          <rect x={44} y={b.y} width={190} height={18} rx={5} className="fill-raised stroke-line" />
          <rect x={92} y={b.y} width={96} height={18} className="fill-pos-soft" />
          <rect x={b.at - 3} y={b.y - 3} width={6} height={24} rx={3} className={b.at > 188 ? "fill-neg" : "fill-game-governor"} />
        </g>
      ))}
      <rect x={250} y={30} width={44} height={84} rx={8} className="fill-raised stroke-game-governor" />
      <text x={272} y={56} textAnchor="middle" className="fill-game-governor text-[11px] font-black">4,50%</text>
      <path d="M264 74 L272 66 L280 74" className="fill-none stroke-pos" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M264 92 L272 100 L280 92" className="fill-none stroke-neg" strokeWidth={2.5} strokeLinecap="round" />
    </Frame>
  );
}

function Signal() {
  // Ba thuyền ngành trên một con sóng: một nổi, một chìm, một đứng yên, cờ đoán trên cột buồm
  const boats = [{ x: 62, y: 62, flag: "fill-pos" }, { x: 148, y: 92, flag: "fill-neg" }, { x: 234, y: 76, flag: "" }];
  return (
    <Frame label="Ba con thuyền ngành trên mặt biển, một thuyền nổi trên đỉnh sóng, một thuyền chìm dưới lòng sóng">
      <circle cx={106} cy={24} r={11} className="fill-sea-sun" />
      {boats.map((b) => (
        <g key={b.x} transform={`translate(${b.x} ${b.y})`}>
          <path d="M-1 -42h2v38h-2z" className="fill-sea-mast" />
          <path d="M2 -40c15 3 19 15 18 28H2z" className="fill-sea-sail" />
          <path d="M-2 -35c-10 4 -15 13 -16 23h16z" className="fill-sea-sail opacity-80" />
          {b.flag && <path d="M0 -44h-13l3 4 -3 4h13z" className={b.flag} />}
          <path d="M-26 -8h52l-8 14h-36z" className="fill-sea-hull" />
        </g>
      ))}
      <path d="M-40 64H8C40 60 80 60 104 78S170 104 196 88 260 74 282 80H400V200H-40z" className="fill-sea-water opacity-90" />
      <path d="M-40 64H8C40 60 80 60 104 78S170 104 196 88 260 74 282 80H400" className="fill-none stroke-sea-foam" strokeWidth={2} />
    </Frame>
  );
}

function Order() {
  // Thẻ Đặt lệnh thu nhỏ: nút Mua / Bán, 4 loại lệnh, đồng hồ đếm ngược; bên trái sổ lệnh 3 bước giá có thanh khối lượng
  const kinds = ["LO", "ATO", "ATC", "MP"];
  const bids = [52, 38, 70];
  const asks = [20, 86, 74];
  return (
    <Frame label="Thẻ đặt lệnh thu nhỏ với nút Mua Bán, bốn loại lệnh LO ATO ATC MP, đồng hồ đếm ngược và sổ lệnh ba bước giá">
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={14 + (90 - bids[i])} y={22 + i * 22} width={bids[i]} height={16} rx={3} className="fill-pos/20" />
          <rect x={108} y={22 + i * 22} width={asks[i]} height={16} rx={3} className="fill-neg/20" />
          <rect x={86} y={27 + i * 22} width={18} height={6} rx={2} className="fill-pos" />
          <rect x={112} y={27 + i * 22} width={18} height={6} rx={2} className="fill-neg" />
        </g>
      ))}
      <rect x={14} y={96} width={180} height={14} rx={4} className="fill-raised" />
      <rect x={14} y={96} width={118} height={14} rx={4} className="fill-game-order/70" />
      <text x={200} y={107} className="fill-game-order font-mono text-[11px] font-black">42s</text>
      <rect x={196} y={14} width={80} height={76} rx={8} className="fill-raised stroke-game-order/60" />
      <rect x={202} y={20} width={33} height={14} rx={3} className="fill-pos" />
      <rect x={237} y={20} width={33} height={14} rx={3} className="fill-neg/30 stroke-neg" />
      {kinds.map((k, i) => (
        <g key={k}>
          <rect x={202 + i * 17} y={40} width={15} height={12} rx={2} className={i === 0 ? "fill-game-order/25 stroke-game-order" : "fill-sunken stroke-line"} />
          <text x={209.5 + i * 17} y={49} textAnchor="middle" className={i === 0 ? "fill-game-order text-[6px] font-black" : "fill-muted text-[6px] font-bold"}>{k}</text>
        </g>
      ))}
      <rect x={202} y={58} width={68} height={10} rx={2} className="fill-sunken stroke-line" />
      <rect x={202} y={73} width={68} height={11} rx={3} className="fill-pos" />
    </Frame>
  );
}

export function GamePreview({ kind }: { kind: PreviewKind }) {
  switch (kind) {
    case "contest": return <Contest />;
    case "replay": return <Replay />;
    case "duel": return <Duel />;
    case "pulse": return <Pulse />;
    case "redflag": return <RedFlag />;
    case "cycle": return <Cycle />;
    case "valuation": return <Valuation />;
    case "governor": return <Governor />;
    case "signal": return <Signal />;
    case "order": return <Order />;
    case "detective": return <Detective />;
    case "volume": return <Volume />;
    case "discipline": return <Discipline />;
  }
}
