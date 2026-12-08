// Hình minh họa tĩnh của trang giới thiệu: mỗi chặng một khung giống giao diện thật. Số liệu là ví dụ cố định (mã DEMO,
// dữ liệu tổng hợp), đi qua lib/format.ts như mọi con số khác; không gọi API và không phải khuyến nghị.
import { Paper2ProMark } from "./Paper2ProMark";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPnl, fmtPrice } from "@/lib/format";

const CARD = "rounded-2xl border border-line bg-surface p-6 shadow-2xl shadow-black/25";

function Title({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h4 className="text-base font-semibold text-fg">{title}</h4>
      <p className="text-[13px] text-faint">{sub}</p>
    </div>
  );
}

const LESSONS = [
  { title: "Cổ phiếu là gì", min: 4, state: "done" },
  { title: "Sàn giao dịch và giờ giao dịch", min: 5, state: "done" },
  { title: "Đọc bảng giá", min: 6, state: "now" },
  { title: "Các loại lệnh", min: 5, state: "todo" },
] as const;

/** Chặng 1: danh sách bài khóa Nhập môn và một câu quiz. */
export function FoundationVisual() {
  return (
    <div className={CARD}>
      <Title title="Khóa Nhập môn chứng khoán" sub="Bài ngắn · video · quiz" />
      <ol className="mt-3.5 grid gap-2">
        {LESSONS.map((l, i) => (
          <li key={l.title}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14.5px] ${l.state === "now" ? "bg-path-1-soft outline-2 outline-path-1" : "bg-sunken"}`}>
            <span className={`grid size-6 flex-none place-items-center rounded-full font-mono text-[11px] font-bold ${
              l.state === "done" ? "bg-path-1 text-on-path" : l.state === "now" ? "border-2 border-path-1 text-path-1" : "border-2 border-line-strong text-faint"}`}>
              {l.state === "done" ? "✓" : i + 1}
            </span>
            <span className={l.state === "now" ? "font-semibold text-fg" : "text-fg-2"}>{l.title}</span>
            <span className="ml-auto font-mono text-xs text-muted tabular-nums">{fmtInt(l.min)} phút</span>
          </li>
        ))}
      </ol>
      <div className="mt-3.5 rounded-xl border border-line p-3.5">
        <p className="mb-2 text-[14.5px] font-semibold text-fg">Giá trần trên bảng giá thường hiện màu gì?</p>
        {["Xanh lá", "Tím", "Vàng"].map((a) => (
          <span key={a} className={`mt-1.5 block rounded-lg border px-3 py-2 text-sm ${a === "Tím" ? "border-path-1 bg-path-1-soft font-semibold text-path-1" : "border-line text-fg-2"}`}>{a}</span>
        ))}
      </div>
    </div>
  );
}

/** Chặng 2: biểu đồ DEMO có SC, AR, Spring, SOS, thanh pha và một câu Agent giải thích. */
export function WyckoffVisual() {
  const phases = [["Pha A", "Dừng giảm"], ["Pha B", "Tích lũy"], ["Pha C", "Spring"], ["Pha D", "SOS"]];
  return (
    <div className={CARD}>
      <Title title="DEMO · khung ngày" sub="Dữ liệu tổng hợp" />
      <svg viewBox="0 0 480 190" className="mt-2.5 h-auto w-full" role="img" aria-label="Biểu đồ minh họa vùng tích lũy với SC, AR, Spring, SOS">
        <rect x="60" y="66" width="280" height="76" rx="4" className="fill-path-2-soft" />
        <polyline fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-fg-2"
          points="8,28 30,50 50,78 70,154 95,74 120,106 150,126 180,96 210,114 240,136 262,162 290,124 320,94 345,70 372,48 400,56 430,32 470,16" />
        <g className="font-mono text-xs font-semibold">
          <circle cx="70" cy="154" r="5" className="fill-neg" /><text x="58" y="176" className="fill-neg">SC</text>
          <circle cx="95" cy="74" r="5" className="fill-floor" /><text x="86" y="62" className="fill-floor">AR</text>
          <circle cx="262" cy="162" r="6" className="fill-path-2" /><text x="244" y="184" className="fill-path-2">Spring</text>
          <circle cx="372" cy="48" r="6" className="fill-pos" /><text x="360" y="36" className="fill-pos">SOS</text>
        </g>
      </svg>
      <div className="mt-3 flex gap-1.5">
        {phases.map(([p, name], i) => (
          <div key={p} className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${i === 3 ? "border-path-2 bg-path-2-soft" : "border-line bg-sunken text-faint"}`}>
            <span className={i === 3 ? "text-path-2" : ""}>{p}</span>
            <b className={`block text-[12.5px] font-semibold ${i === 3 ? "text-path-2" : "text-fg"}`}>{name}</b>
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex items-start gap-2.5 rounded-xl bg-sunken px-3.5 py-3 text-sm text-fg-2">
        <Paper2ProMark className="mt-0.5 size-5 flex-none" />
        <span>
          <b className="text-fg">Agent:</b> Giá xuyên hỗ trợ <span className="font-mono tabular-nums">{fmtPrice(24.1)}</span> phiên{" "}
          <span className="font-mono tabular-nums">{fmtDate("2026-10-14")}</span> rồi đóng cửa lại trong vùng giá, nên engine ghi nhận Spring.
        </span>
      </div>
    </div>
  );
}

const GAMES = [
  { name: "Bắt Nhịp Sóng Wyckoff", note: "Đoán nhịp tiếp theo trên biểu đồ thật", tag: "Wyckoff" },
  { name: "Đấu Trường Nến Mù", note: "Đấu 1v1 với bot, nến chạy từng giây", tag: "Phản xạ" },
  { name: "Thám Tử Báo Cáo Tài Chính", note: "Khoanh vùng điểm mù 4 quý", tag: "Cơ bản" },
  { name: "Cân Định Giá", note: "Đắt hay rẻ trong 60 giây", tag: "Định giá" },
  { name: "Thống Đốc Ngân Hàng", note: "Điều hành lãi suất qua 6 quý", tag: "Vĩ mô" },
  { name: "Vòng Quay Khủng Hoảng", note: "Phân bổ tài sản qua một chu kỳ", tag: "Phân bổ" },
];

/** Chặng 3: sáu trò chơi đang mở ở Sảnh Gieo Hạt. */
export function GamesVisual() {
  return (
    <div className={CARD}>
      <Title title="Sảnh Gieo Hạt" sub="Mỗi ván vài phút" />
      <ul className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {GAMES.map((g) => (
          <li key={g.name} className="rounded-xl border border-line bg-gradient-to-b from-surface to-sunken p-3.5">
            <b className="block text-sm font-bold text-fg">{g.name}</b>
            <span className="mt-0.5 block text-[12.5px] text-muted">{g.note}</span>
            <span className="mt-2 inline-block rounded-full bg-path-3-soft px-2 py-0.5 text-[11.5px] font-semibold text-path-3">{g.tag}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-faint">Hạt Mầm thắng được chỉ để ghi nhận tiến bộ, không đổi ra tiền hay gói dịch vụ.</p>
    </div>
  );
}

/** Chặng 4: tài khoản Tập luyện, một lệnh có lý do và nhãn quy tắc Chốt lỗ đã đạt. */
export function PracticeVisual() {
  const rows: [string, string, boolean][] = [
    ["Lệnh mua HPG · LO", `${fmtInt(1000)} × ${fmtBoardPrice(28.45)}`, true],
    ["Phí dự kiến (0,15%)", fmtMoney(42675), true],
    ["Lý do vào lệnh", "Sau SOS", false],
  ];
  return (
    <div className={CARD}>
      <Title title="Tài khoản Tập luyện" sub="Vốn ảo · HOSE, HNX, UPCoM" />
      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
        <div>
          <span className="text-[13px] text-faint">Tổng tài sản</span>
          <div className="font-mono text-2xl font-semibold text-fg tabular-nums">{fmtMoney(512_340_000)}</div>
        </div>
        <span className="font-mono text-sm font-semibold text-pos tabular-nums">{fmtPnl(12_340_000, 2.47)}</span>
      </div>
      <dl className="mt-3.5 grid gap-2 text-sm">
        {rows.map(([k, v, num]) => (
          <div key={k} className="flex justify-between gap-3 rounded-lg bg-sunken px-3.5 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className={`font-semibold text-fg ${num ? "font-mono tabular-nums" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-notice-warn bg-event-soft px-3.5 py-3 text-sm text-fg-2">
        <svg viewBox="0 0 24 24" className="size-5 flex-none text-notice-warn" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        </svg>
        <span>Quy tắc <b className="text-fg">Chốt lỗ -7%</b> của FPT đã đạt. Bạn tự quyết bán hay giữ.</span>
      </div>
    </div>
  );
}
