"use client";

// Kết quả lọc: bảng từ 640px trở lên với 4 bộ cột, danh sách hai dòng trên điện thoại. Chỉ mô tả trạng thái, không xếp hạng.
// Hàng tiêu đề ghim, cột Mã ghim khi cuộn ngang, tooltip giải thích chỉ số ở tiêu đề cột. Cột sắp xếp có vạch dưới tiêu đề.
import Link from "next/link";
import type { ReactNode } from "react";
import { shortName } from "@/components/paper/board/boardModel";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { dayTone } from "@/lib/dayTone";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPct, fmtPrice, fmtRatio, fmtVolume, fmtWeight } from "@/lib/format";
import { patternHref, symbolHref } from "@/lib/market";
import { FIELDS, type Sort, type SortKey } from "@/lib/screener";
import { eventLabel, smaText, type TextContext } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";
import { STAGE_DOT } from "./stageDot";

const NONE = <span className="text-faint">—</span>;
export const tone = (x: number | null) => (x == null ? "text-faint" : x >= 0.05 ? "text-pos" : x <= -0.05 ? "text-neg" : "text-ref");
/** Màu % trong phiên: trần, sàn theo bảng điện, còn lại như `tone` (dưới 0,05% coi là đứng giá vì hiện một chữ số). */
export const sessionTone = (r: ScanRow) => (r.day_state === "ceiling" || r.day_state === "floor" ? dayTone(r.day_pct, r.day_state) : tone(r.day_pct));
const Pct = ({ x }: { x: number | null }) => <span className={tone(x)}>{fmtPct(x)}</span>;

/** % tô nền đậm dần theo độ lớn (tới `cap` là đậm nhất); chữ giữ màu thường để đọc được trên mọi nền. `hue`: phiên trần, sàn dùng
 *  màu riêng của bảng điện. */
function Heat({ x, cap, hue }: { x: number | null; cap: number; hue?: "ceiling" | "floor" | null }) {
  if (x == null) return NONE;
  const mix = Math.min(34, (Math.abs(x) / cap) * 34).toFixed(0);
  return (
    <span className="inline-block min-w-[62px] rounded-[5px] px-1.5 py-1 text-right" style={{ background: `color-mix(in srgb, var(--color-${hue ?? (x >= 0 ? "pos" : "neg")}) ${mix}%, transparent)` }}>
      {fmtPct(x)}
    </span>
  );
}

function Spark({ r, className }: { r: ScanRow; className?: string }) {
  const n = r.spark.length;
  if (n < 2) return NONE;
  const W = 92, HT = 26;
  const pts = r.spark.map((v, i) => [(i / (n - 1)) * (W - 6) + 2, 3 + (1 - v / 100) * (HT - 6)] as const);
  const [x, y] = pts[n - 1];
  return (
    <svg width={W} height={HT} viewBox={`0 0 ${W} ${HT}`} aria-hidden="true" className={cx("inline-block align-middle", (r.ret60 ?? 0) >= 0 ? "text-pos" : "text-neg", className)}>
      <path d={`M${pts.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L")}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={x} cy={y} r="2.3" fill="currentColor" />
    </svg>
  );
}

/** Chấm trên thanh: vị trí giá giữa hai mốc. `marks`: vạch mốc (hỗ trợ, kháng cự), tính bằng % bề rộng. */
function Track({ at, marks = [], label }: { at: number; marks?: number[]; label: string }) {
  return (
    <span role="img" aria-label={label} title={label} className="relative inline-block h-[18px] w-24 align-middle wide:max-[1479px]:w-16">
      <span className="absolute inset-x-0 top-2 h-[3px] rounded-full bg-line-strong" />
      {marks.map((m) => <span key={m} className="absolute top-1 h-[11px] w-[1.5px] bg-muted" style={{ left: `${m}%` }} />)}
      <span className="absolute top-[5px] -ml-[4.5px] size-[9px] rounded-full bg-fg ring-2 ring-surface group-hover:ring-raised" style={{ left: `${Math.min(97, Math.max(3, at))}%` }} />
    </span>
  );
}

function YearRange({ r }: { r: ScanRow }) {
  if (r.low52 == null || r.high52 == null || r.high52 <= r.low52) return NONE;
  return <Track at={((r.close - r.low52) / (r.high52 - r.low52)) * 100} label={`${fmtPrice(r.close)} giữa đáy ${fmtPrice(r.low52)} và đỉnh ${fmtPrice(r.high52)}, cách đỉnh ${fmtPct(r.high52_pct)}`} />;
}
function RangePos({ r }: { r: ScanRow }) {
  if (r.range_pos == null) return NONE;
  return <Track at={25 + r.range_pos / 2} marks={[25, 75]} label={`Ở ${fmtInt(r.range_pos)}% từ hỗ trợ (vạch trái) tới kháng cự (vạch phải)`} />;
}

function Phases({ r }: { r: ScanRow }) {
  return (
    <span className="inline-flex gap-[3px]" role="img" aria-label={phaseLine(r)} title={phaseLine(r)}>
      {["A", "B", "C", "D", "E"].map((p) => (
        <span key={p} className={cx("grid h-[18px] w-4 place-items-center rounded text-2xs", r.phase === p ? "bg-fg font-bold text-surface" : "bg-sunken text-faint")}>{p}</span>
      ))}
    </span>
  );
}

function Bar({ share, max, children }: { share: number; max: number; children: ReactNode }) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span aria-hidden="true" className="block h-[5px] rounded-full bg-attn/70" style={{ width: Math.max(2, Math.min(1, share) * max) }} />
      {children}
    </span>
  );
}

const TWO = "leading-[1.32]";
const SUB = "block text-xs text-muted";

export function phaseLine(r: ScanRow) {
  return r.phase_since && r.phase && "ABCDE".includes(r.phase) ? `${r.phase_title}, từ ${fmtDateShort(r.phase_since)}` : r.phase_title;
}
/** Mã khớp ở phiên này, không khớp ở phiên trước */
export const FreshTag = () => <span className="rounded border border-attn/35 bg-attn-soft px-1 text-2xs leading-[14px] font-medium text-attn">mới</span>;

interface OpenProps {
  /** Mã mới khớp so với phiên trước */
  fresh: ReadonlySet<string>;
  /** Mã đang mở khung xem nhanh */
  selected: string | null;
  /** `keyboard`: mở bằng bàn phím thì khung nhận focus */
  onOpen: (symbol: string, keyboard: boolean) => void;
}
/** Bấm thường mở khung xem nhanh; Ctrl, Shift hay nút giữa vẫn mở trang của mã như liên kết. */
function OpenLink({ symbol, selected, onOpen, className, children }: { symbol: string; selected: boolean; onOpen: OpenProps["onOpen"]; className: string; children: ReactNode }) {
  return (
    <Link href={symbolHref(symbol)} aria-expanded={selected} aria-controls="quick-view" className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onOpen(symbol, e.detail === 0);
      }}>
      {children}
    </Link>
  );
}

function StageName({ r }: { r: ScanRow }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span aria-hidden="true" className={cx("size-[7px] flex-none rounded-full", STAGE_DOT[r.stage_group] ?? STAGE_DOT.unclear)} />
      <span className="truncate">{r.stage}</span>
    </span>
  );
}
function LastEvent({ r }: { r: ScanRow }) {
  const e = r.events[0];
  if (!e) return NONE;
  return (
    <div className={TWO}>
      <b className="font-semibold">{eventLabel(e.kind)}</b>
      <span className={SUB}>{e.ago ? `${e.ago} phiên trước` : "phiên này"}{e.status === "confirmed" ? "" : ", chưa xác nhận"}</span>
    </div>
  );
}

const LTSR_LABEL = new Map(FIELDS.ltsr_state.options.map((o) => [o.id, o.label]));
/** Trạng thái mẫu hình LTSR, mở thẳng trang Phương pháp Wyckoff có chú thích trên biểu đồ. */
function PatternState({ r }: { r: ScanRow }) {
  if (!r.ltsr_state) return NONE;
  return (
    <div className={TWO}>
      <Link href={patternHref(r.symbol)} title="Xem trên biểu đồ" className="font-semibold text-fg underline decoration-line-strong underline-offset-2 hover:decoration-attn">{LTSR_LABEL.get(r.ltsr_state) ?? "Hết hạn"}</Link>
      {r.ltsr?.cause && <span className={SUB}>{r.ltsr.cause}</span>}
    </div>
  );
}

type Col = { key: SortKey | null; label: string; right?: boolean; tip?: string; cell: (r: ScanRow, t: TextContext) => ReactNode };
const pctCol = (key: "day_pct" | "ret20" | "ret60" | "sma_fast_pct" | "sma_slow_pct" | "rs20" | "rs60", label: string, cap: number, tip?: string): Col =>
  ({ key, label, right: true, tip, cell: (r) => <Heat x={r[key]} cap={cap} hue={key === "day_pct" && (r.day_state === "ceiling" || r.day_state === "floor") ? r.day_state : null} /> });
const RS_TIP = (n: number) => `Sức mạnh tương đối: thay đổi % trong ${n} phiên của đường giá mã chia VN-Index. Dương là mã đi mạnh hơn VN-Index.`;
const PRICE: Col = { key: "close", label: "Giá", right: true, tip: "Giá đóng cửa đã điều chỉnh, nghìn đồng.", cell: (r) => fmtPrice(r.close) };
const DAY: Col = { key: "day_pct", label: "Phiên", right: true, tip: "Thay đổi so với đóng cửa phiên trước.", cell: (r) => <span className={sessionTone(r)}>{fmtPct(r.day_pct)}</span> };
const CAP: Col = { key: "cap", label: "Vốn hóa, tỷ", right: true, tip: "Cổ phiếu lưu hành nhân giá đóng cửa. Hiện có cho phần lớn mã HOSE.", cell: (r) => (r.cap == null ? NONE : fmtInt(r.cap)) };

export type ColumnSet = "overview" | "wyckoff" | "trend" | "liquidity" | "pattern";
export const COLUMN_SETS: { id: ColumnSet; label: string; cols: Col[] }[] = [
  {
    id: "overview", label: "Tổng quan",
    cols: [
      PRICE, DAY,
      { key: "ret60", label: "60 phiên", tip: "Đường giá đóng cửa 60 phiên. Sắp xếp theo mức thay đổi 60 phiên.", cell: (r) => <Spark r={r} /> },
      { key: "phase_age", label: "Giai đoạn, pha", tip: "Giai đoạn Wyckoff engine nhận ra tại phiên cuối (chấm vàng là tích lũy, xanh là tăng giá, tím là phân phối, đỏ là giảm giá), dòng dưới là pha và ngày vào pha. Sắp xếp theo số phiên từ khi đổi pha.",
        cell: (r) => <div className={cx("max-w-[230px]", TWO)} title={`${r.stage}. ${phaseLine(r)}`}><StageName r={r} /><span className={cx(SUB, "truncate")}>{phaseLine(r)}</span></div> },
      { key: "rs60", label: "RS 60", right: true, tip: RS_TIP(60), cell: (r) => <Pct x={r.rs60} /> },
      { key: "high52_pct", label: "Đáy, đỉnh 52 tuần", tip: "Chấm là giá hiện tại, giữa đáy (trái) và đỉnh (phải) 250 phiên. Sắp xếp theo khoảng cách tới đỉnh.", cell: (r) => <YearRange r={r} /> },
      { key: "value20", label: "GTGD, tỷ", right: true, tip: "Giá trị giao dịch trung bình 20 phiên, tỷ đồng.", cell: (r) => fmtDec1(r.value20) },
      CAP,
    ],
  },
  {
    id: "wyckoff", label: "Wyckoff",
    cols: [
      PRICE,
      { key: "stage_group", label: "Giai đoạn", tip: "Giai đoạn Wyckoff và mức tin cậy của nhận định. Tin cậy tính từ các bằng chứng engine thấy, không phải xác suất giá tăng.",
        cell: (r) => <div className={cx("max-w-[230px]", TWO)} title={r.stage}><StageName r={r} /><span className={SUB}>{r.confidence_rank && r.confidence ? `tin cậy ${r.confidence}` : "không chấm tin cậy"}</span></div> },
      { key: "phase_age", label: "Pha", tip: "Pha A tới E trong vùng giá hiện tại. Sắp xếp theo số phiên từ khi vào pha.", cell: (r) => <Phases r={r} /> },
      { key: null, label: "Sự kiện gần nhất", tip: "Sự kiện Wyckoff mới nhất trong 60 phiên, đã bỏ sự kiện bị bác bỏ.", cell: (r) => <LastEvent r={r} /> },
      { key: "range_pos", label: "Trong vùng giá", tip: "Hai vạch là hỗ trợ và kháng cự của vùng giá, chấm là giá hiện tại.", cell: (r) => <RangePos r={r} /> },
      { key: "confirm_pct", label: "Cách xác nhận", right: true, tip: "Giá cần đi thêm bao nhiêu % để chạm mức xác nhận gần nhất của cấu trúc.", cell: (r) => (r.confirm_pct == null ? NONE : fmtPct(r.confirm_pct)) },
      { key: "invalidate_gap", label: "Cách vô hiệu", right: true, tip: "Mức vô hiệu của cấu trúc nằm dưới giá bao nhiêu %. “Đã thủng” là giá đã xuống dưới mức này.",
        cell: (r) => (r.invalidate_pct == null ? NONE : r.invalidate_breached ? <span className="text-event">đã thủng</span> : `${fmtDec1(-r.invalidate_pct)}%`) },
    ],
  },
  {
    id: "pattern", label: "Mẫu hình",
    cols: [
      { key: null, label: "LTSR", tip: "Kiểm tra cung – Rũ bỏ – Đảo chiều, mẫu hình nghiên cứu của Paper2Pro. Bấm để xem trên biểu đồ.", cell: (r) => <PatternState r={r} /> },
      { key: "ltsr_score", label: "Điểm", right: true, tip: "Mức khớp với mô tả mẫu hình, thang 100. Không phải xác suất giá tăng.", cell: (r) => (r.ltsr_score == null ? NONE : fmtInt(r.ltsr_score)) },
      { key: null, label: "Ngày Test", right: true, tip: "Phiên kiểm tra cung khối lượng thấp.", cell: (r) => (r.ltsr?.t0 ? fmtDate(r.ltsr.t0) : NONE) },
      { key: null, label: "Ngày bán mạnh", right: true, tip: "Phiên bán mạnh sau phiên Test.", cell: (r) => (r.ltsr?.t1 ? fmtDate(r.ltsr.t1) : NONE) },
      { key: null, label: "KL so Test", right: true, tip: "Khối lượng phiên bán mạnh gấp bao nhiêu lần phiên Test.", cell: (r) => (r.ltsr?.vol == null ? NONE : `${fmtRatio(r.ltsr.vol)}×`) },
      { key: null, label: "Hồi phục", right: true, tip: "Giá đóng cửa nằm ở bao nhiêu % biên độ phiên bán mạnh: 0 là đáy phiên đó, 100 là đỉnh.", cell: (r) => (r.ltsr?.recovery == null ? NONE : r.ltsr.recovery < 0 ? "dưới đáy" : r.ltsr.recovery > 100 ? "vượt đỉnh" : `${fmtInt(r.ltsr.recovery)}%`) },
      { key: "ltsr_ago", label: "Số phiên", right: true, tip: "Số phiên từ lần đổi trạng thái gần nhất.", cell: (r) => (r.ltsr_ago == null ? NONE : fmtInt(r.ltsr_ago)) },
      { key: null, label: "Xác nhận", tip: "Ngày đủ điều kiện xác nhận.", cell: (r) => (r.ltsr?.confirmed ? <div className={TWO}>{fmtDate(r.ltsr.confirmed)}<span className={SUB}>{r.ltsr.confirmation}</span></div> : NONE) },
    ],
  },
  {
    id: "trend", label: "Xu hướng",
    cols: [
      PRICE, pctCol("day_pct", "1 phiên", 7), pctCol("ret20", "20 phiên", 25), pctCol("ret60", "60 phiên", 45),
      pctCol("sma_fast_pct", "So SMA50", 25, "Giá đóng cửa cao hơn (+) hay thấp hơn (-) đường SMA50 bao nhiêu %."),
      pctCol("sma_slow_pct", "So SMA200", 45, "Giá đóng cửa cao hơn (+) hay thấp hơn (-) đường SMA200 bao nhiêu %."),
      pctCol("rs20", "RS 20", 25, RS_TIP(20)), pctCol("rs60", "RS 60", 45, RS_TIP(60)),
      { key: "high52_pct", label: "Cách đỉnh", right: true, tip: "Giá thấp hơn đỉnh 250 phiên bao nhiêu %.", cell: (r) => fmtPct(r.high52_pct) },
    ],
  },
  {
    id: "liquidity", label: "Thanh khoản",
    cols: [
      PRICE, DAY,
      { key: "value20", label: "GTGD, tỷ", right: true, tip: "Giá trị giao dịch trung bình 20 phiên, tỷ đồng. Thanh vẽ theo thang log.", cell: (r) => <Bar share={Math.log10(Math.max(1, r.value20)) / 3} max={70}>{fmtDec1(r.value20)}</Bar> },
      { key: "vol_ratio", label: "KL so ngày thường", right: true, tip: "Khối lượng phiên cuối gấp bao nhiêu lần trung bình 20 phiên.", cell: (r) => (r.vol_ratio == null ? NONE : <Bar share={r.vol_ratio / 4} max={60}>{fmtRatio(r.vol_ratio)}×</Bar>) },
      { key: "vol20", label: "KL trung bình", right: true, tip: "Khối lượng trung bình 20 phiên, cổ phiếu.", cell: (r) => fmtVolume(r.vol20) },
      { key: "turnover_pct", label: "GTGD trên vốn hóa", right: true, tip: "Mỗi phiên trao tay bao nhiêu phần trăm vốn hóa.", cell: (r) => (r.turnover_pct == null ? NONE : fmtWeight(r.turnover_pct)) },
      CAP,
      { key: "sector", label: "Ngành", cell: (r, t) => <span className="text-fg-2">{t.sectors.get(r.sector) ?? "Khác"}</span> },
    ],
  },
];

/** Tiêu đề cột có tooltip: rê chuột hoặc focus nút sắp xếp để mở. Cột sát mép phải mở về bên trái. */
function HeadTip({ label, tip, end }: { label: string; tip: string; end: boolean }) {
  return (
    <span role="tooltip"
      className={cx("pointer-events-none absolute top-full z-20 mt-1 w-72 rounded-lg border border-line-strong bg-raised px-3 py-2.5 text-left text-xs leading-relaxed font-normal whitespace-normal text-fg-2 opacity-0 shadow-lg transition-opacity duration-100",
        // Bàn phím (focus-visible) mới mở theo focus: bấm chuột để sắp xếp thì nút giữ focus nhưng tooltip không che bảng
        "group-hover/th:opacity-100 group-hover/th:delay-300 group-has-[:focus-visible]/th:opacity-100", end ? "right-0" : "left-0")}>
      <span className="mb-1 block font-semibold text-fg">{label}</span>{tip}
    </span>
  );
}

/** `star`: nút Theo dõi (#43) của một mã. `className`: kích thước khung cuộn (bảng tự cuộn trong khung). */
export function ResultsTable({ rows, asOf, set, sort, onSort, text, star, fresh, selected, onOpen, className }: OpenProps & {
  rows: ScanRow[];
  asOf: string;
  set: ColumnSet;
  sort: Sort;
  onSort: (key: SortKey) => void;
  text: TextContext;
  star: (symbol: string, dense?: boolean) => ReactNode;
  className?: string;
}) {
  const cols: Col[] = [{ key: "symbol", label: "Mã", cell: () => null }, ...(COLUMN_SETS.find((s) => s.id === set) ?? COLUMN_SETS[0]).cols];
  const TD = "h-[46px] border-b border-line px-[9px] align-middle whitespace-nowrap wide:max-[1479px]:px-[7px]";
  // Ô ghim trái cần nền riêng (cùng màu hàng) để chữ cột khác không lộ qua khi cuộn ngang
  const STICKY = "sticky left-0 z-[1]";
  return (
    <div id="screener-table" data-results className={cx("relative overflow-auto overscroll-contain scroll-thin max-sm:hidden", className)}>
      <table className="w-full border-separate border-spacing-0 text-[13px] tabular-nums">
        <thead className="sticky top-0 z-[2]">
          <tr className="text-left">
            {cols.map((c, i) => {
              const active = c.key != null && c.key === sort.key;
              const label = smaText(c.label, text.sma);
              const last = i === cols.length - 1;
              return (
                <th key={c.label} scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={cx("group/th h-9 border-b border-line-strong bg-sunken px-[9px] py-0 text-[12.5px] wide:max-[1479px]:px-[7px] font-medium whitespace-nowrap",
                    i === 0 ? "sticky left-0 z-[3] pl-4!" : "relative", c.right && "text-right", last && "pr-4!", active ? "text-fg" : "text-muted")}>
                  {active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-attn" />}
                  {c.key ? (
                    <button type="button" onClick={() => onSort(c.key as SortKey)}
                      className={cx("relative inline-flex h-9 cursor-pointer items-center bg-transparent font-[inherit] hover:text-fg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn", active && "font-semibold")}>
                      {label}
                      {/* Mũi tên nằm trong lề ô (không chiếm chỗ của cột): đổi cột sắp xếp không làm cột nhảy */}
                      <span aria-hidden="true" className={cx("absolute w-2.5 text-center", c.right ? "right-full" : "left-full", active ? "text-attn" : "invisible text-faint group-hover/th:visible")}>
                        {active ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
                      </span>
                    </button>
                  ) : <span className="inline-flex h-9 items-center">{label}</span>}
                  {c.tip && <HeadTip label={label} tip={smaText(c.tip, text.sma)} end={i >= cols.length - 3} />}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            // Bấm chỗ nào trên hàng cũng mở xem nhanh; bàn phím dùng liên kết ở cột Mã
            <tr key={r.symbol} data-symbol={r.symbol} onClick={(e) => { if (!(e.target as Element).closest("a, button")) onOpen(r.symbol, false); }}
              className={cx("group scroll-mt-9 cursor-pointer transition-colors", r.symbol === selected ? "bg-attn-row" : "hover:bg-raised")}>
              <th scope="row" className={cx(TD, STICKY, r.symbol === selected ? "bg-attn-row" : "bg-surface group-hover:bg-raised", "pl-2! text-left font-normal")}>
                {r.symbol === selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-attn" />}
                <div className="flex items-center gap-1">
                  {star(r.symbol, true)}
                  <OpenLink symbol={r.symbol} selected={r.symbol === selected} onOpen={onOpen} className={cx("group/s block min-w-0 rounded focus-visible:outline-2 focus-visible:outline-attn", TWO)}>
                    <span className="flex items-center gap-1.5">
                      <b className="text-sm font-semibold text-fg group-hover/s:underline group-hover/s:underline-offset-[3px]">{r.symbol}</b>
                      {fresh.has(r.symbol) && <FreshTag />}
                      {r.held && <span className="rounded bg-raised px-1 text-2xs leading-4 text-fg-2 group-hover:bg-surface">đang giữ</span>}
                      {r.as_of < asOf && <span className="text-2xs text-event" title={`Giá của mã này mới có tới phiên ${fmtDate(r.as_of)}`}>đến {fmtDateShort(r.as_of)}</span>}
                    </span>
                    <span className="block w-[142px] truncate text-xs text-muted wide:max-[1479px]:w-[128px] wide:max-[1359px]:w-[112px]" title={r.name ?? undefined}>{shortName(r.name) || "Chưa có tên công ty"}</span>
                  </OpenLink>
                </div>
              </th>
              {cols.slice(1).map((c, i) => <td key={c.label} className={cx(TD, c.right && "text-right", i === cols.length - 2 && "pr-4!")}>{c.cell(r, text)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Khung giữ chỗ cùng kích thước bảng khi đang tải: hàng tiêu đề cột, hàng skeleton cao bằng hàng thật. */
export function ResultsTableSkeleton({ rows = 12 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="max-sm:hidden">
      <div className="flex h-9 items-center gap-6 border-b border-line-strong bg-sunken px-4">{COLUMN_SETS[0].cols.map((c) => <Skeleton key={c.label} className="h-3 flex-1" />)}</div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[46px] items-center gap-6 border-b border-line px-4">{COLUMN_SETS[0].cols.map((c) => <Skeleton key={c.label} className="h-3.5 flex-1" />)}</div>
      ))}
    </div>
  );
}

/** Điện thoại: mỗi mã hai dòng, bấm cả dòng để xem nhanh; nút Theo dõi là vùng chạm riêng. */
export function ResultList({ rows, asOf, star, fresh, selected, onOpen }: OpenProps & { rows: ScanRow[]; asOf: string; star: (symbol: string) => ReactNode }) {
  return (
    <ul className="m-0 list-none p-0 sm:hidden">
      {rows.map((r) => (
        <li key={r.symbol} data-symbol={r.symbol} className="flex items-center border-b border-line last:border-b-0">
          <OpenLink symbol={r.symbol} selected={r.symbol === selected} onOpen={onOpen} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_84px_70px] items-center gap-x-2.5 gap-y-1 py-2.5 pl-3.5 text-[13px] text-fg tabular-nums">
            <span className={cx("min-w-0", TWO)}>
              <span className="flex items-center gap-1.5">
                <b className="text-[15px] font-semibold">{r.symbol}</b>
                {fresh.has(r.symbol) && <FreshTag />}
                {r.held && <span className="rounded bg-raised px-1 text-2xs leading-4 text-fg-2">đang giữ</span>}
                {r.as_of < asOf && <span className="text-2xs whitespace-nowrap text-event">đến {fmtDateShort(r.as_of)}</span>}
              </span>
              <span className="block truncate text-xs text-muted">{shortName(r.name) || "Chưa có tên công ty"}</span>
            </span>
            <Spark r={r} className="w-[84px]" />
            <span className={cx("text-right", TWO)}><span className="text-sm">{fmtPrice(r.close)}</span><span className={cx("block text-xs", sessionTone(r))}>{fmtPct(r.day_pct)}</span></span>
            <span className="col-span-full flex items-center justify-between gap-2.5 text-[12.5px] text-muted">
              <span className="min-w-0"><StageName r={r} /></span>
              <span className="flex-none">GTGD {fmtDec1(r.value20)} tỷ</span>
            </span>
          </OpenLink>
          {star(r.symbol)}
        </li>
      ))}
    </ul>
  );
}
