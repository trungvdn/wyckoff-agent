"use client";

// Kết quả lọc: bảng từ 640px trở lên, thẻ trên điện thoại. Chỉ mô tả trạng thái, không xếp hạng.
// Bảng kiểu screener: hàng tiêu đề ghim, cột Mã ghim khi cuộn ngang, cột đang sắp xếp tô nền nhẹ, tooltip giải thích chỉ số
// ở tiêu đề cột, badge màu nhẹ cho giai đoạn, sự kiện và độ tin cậy.
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtDateShort, fmtPct, fmtPrice, fmtRatio } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { SortKey } from "@/lib/screener";
import type { ScanRow, StageGroup } from "@/lib/types";

const vn1 = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmtValue = (x: number) => `${vn1.format(x)} tỷ`;
const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-muted");

/** Màu theo nhóm giai đoạn (chấm nhỏ cạnh tên): tích lũy vàng sự kiện (như thẻ Giai đoạn), tăng xanh, phân phối tím,
 *  giảm đỏ. Chỉ chấm mang màu, chữ giữ màu thường để cột lặp nhiều dòng không quá nổi. */
const STAGE_DOT: Record<StageGroup, string> = {
  Accumulation: "bg-event",
  "Re-accumulation": "bg-event",
  Markup: "bg-pos",
  Distribution: "bg-stage-dist",
  "Re-distribution": "bg-stage-dist",
  Markdown: "bg-neg",
  unclear: "bg-faint",
};
/** Độ tin cậy 1 thấp, 2 trung bình, 3 cao: chỉ tô màu chữ */
const CONF_TONE: Record<number, string> = { 1: "text-muted", 2: "text-event", 3: "text-pos" };

// Màn tablet (đến 1080px) và màn cảm ứng không rê chuột để xem tooltip: tên giai đoạn, dòng pha xuống dòng thay vì cắt bằng …
const WRAP = "max-wide:whitespace-normal pointer-coarse:whitespace-normal";

function StageBadge({ r }: { r: ScanRow }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 text-[13px] text-fg max-wide:items-start pointer-coarse:items-start" title={r.stage}>
      <span aria-hidden="true" className={cx("size-1.5 flex-none rounded-full max-wide:mt-[7px] pointer-coarse:mt-[7px]", STAGE_DOT[r.stage_group] ?? STAGE_DOT.unclear)} />
      <span className={cx("truncate", WRAP)}>{r.stage}</span>
    </span>
  );
}

function ConfidenceBadge({ r }: { r: ScanRow }) {
  if (!r.confidence_rank || !r.confidence) return <span className="text-faint">—</span>;
  return <span className={cx("text-[13px]", CONF_TONE[r.confidence_rank] ?? CONF_TONE[1], r.confidence_rank === 3 && "font-medium")}>{r.confidence}</span>;
}

/** Sự kiện gần nhất: tên sự kiện đậm, ngày mờ; sự kiện tiềm năng (chưa xác nhận) chữ nhạt hơn và dấu ?. */
/** `wrap`: ô hẹp (thẻ điện thoại) cho ngày xuống dòng dưới tên sự kiện thay vì tràn sang ô bên cạnh */
function EventBadge({ r, wrap }: { r: ScanRow; wrap?: boolean }) {
  const e = r.events[0];
  if (!e) return <span className="text-faint">—</span>;
  const confirmed = e.status === "confirmed";
  return (
    <span className={cx("inline-flex items-baseline gap-x-1.5", wrap ? "max-w-full flex-wrap" : "whitespace-nowrap")} title={confirmed ? undefined : "Sự kiện tiềm năng, chưa xác nhận"}>
      <span className={cx("font-mono text-[13px] font-semibold", confirmed ? "text-fg" : "text-fg-2")}>
        {e.kind}{!confirmed && <span className="text-event">?</span>}
      </span>
      <span className="font-mono text-xs text-muted">{fmtDateShort(e.date)}</span>
    </span>
  );
}

function invalidateText(r: ScanRow) {
  if (r.invalidate_pct == null) return <span className="text-faint">—</span>;
  if (r.invalidate_breached) return <span className="text-event">đã thủng</span>;
  return <span className="text-fg-2">{fmtPct(r.invalidate_pct)}</span>;
}

function phaseLine(r: ScanRow) {
  return r.phase_since && r.phase && "ABCDE".includes(r.phase) ? `${r.phase_title} · từ ${fmtDateShort(r.phase_since)}` : r.phase_title;
}

function Stale({ r, asOf }: { r: ScanRow; asOf: string }) {
  return r.as_of < asOf ? <div className="text-2xs whitespace-nowrap text-event" title={`Dữ liệu cũ: chỉ đến phiên ${fmtDate(r.as_of)}`}>đến {fmtDateShort(r.as_of)}</div> : null;
}

type Col = { key: SortKey | null; label: string; right?: boolean; tip?: string; width?: string };
const COLS: Col[] = [
  { key: "symbol", label: "Mã", width: "w-[136px]" },
  { key: "phase_age", label: "Giai đoạn · Pha", tip: "Giai đoạn Wyckoff engine nhận ra tại phiên cuối (chấm màu: vàng tích lũy, xanh tăng giá, tím phân phối, đỏ giảm giá), dòng dưới là pha A–E bên trong và ngày vào pha. Sắp xếp theo số phiên kể từ khi đổi pha." },
  { key: "confidence_rank", label: "Tin cậy", tip: "Mức tin cậy của nhận định giai đoạn (thấp, trung bình, cao), tính từ các bằng chứng engine thấy. Không phải xác suất giá tăng." },
  { key: null, label: "Sự kiện gần nhất", tip: "Sự kiện Wyckoff mới nhất (SC, Spring, SOS, LPS…). Dấu ? là sự kiện tiềm năng, chưa xác nhận." },
  { key: "confirm_pct", label: "Tới xác nhận", right: true, tip: "Giá cần đi thêm bao nhiêu % để chạm mức xác nhận gần nhất của cấu trúc." },
  { key: "invalidate_pct", label: "Tới vô hiệu", right: true, tip: "Khoảng cách từ giá tới mức vô hiệu của cấu trúc. Âm là mức vô hiệu nằm dưới giá; “đã thủng” là giá đã xuống dưới mức này." },
  { key: "rs60", label: "RS 60 phiên", right: true, tip: "Sức mạnh tương đối: thay đổi % trong 60 phiên của đường giá mã chia VN-Index. Dương là mã đi mạnh hơn VN-Index." },
  { key: "sma_fast_pct", label: "So SMA50", right: true, tip: "Giá đóng cửa cao hơn (+) hay thấp hơn (−) đường trung bình giản đơn bao nhiêu %." },
  { key: "value20", label: "GTGD TB20", right: true, tip: "Giá trị giao dịch trung bình 20 phiên, tỷ đồng. Dòng dưới: khối lượng phiên cuối gấp bao nhiêu lần trung bình 20 phiên." },
];

/** Tiêu đề cột có tooltip: gạch chấm dưới nhãn, rê chuột hoặc focus nút sắp xếp để mở. Cột sát mép phải mở về bên trái. */
function HeadLabel({ label, tip, end }: { label: string; tip?: string; end?: boolean }) {
  if (!tip) return <>{label}</>;
  return (
    <>
      <span className="underline decoration-line-strong decoration-dotted underline-offset-[5px] group-hover/th:decoration-muted">{label}</span>
      <span
        role="tooltip"
        className={cx(
          "pointer-events-none absolute top-full z-20 mt-1 w-72 rounded-lg border border-line-strong bg-raised px-3 py-2.5 text-left text-xs leading-relaxed font-normal whitespace-normal text-fg-2 normal-case opacity-0 shadow-lg transition-opacity duration-100",
          // Bàn phím (focus-visible) mới mở theo focus: bấm chuột để sắp xếp thì nút giữ focus nhưng tooltip không che bảng
          "group-hover/th:opacity-100 group-hover/th:delay-200 group-has-[:focus-visible]/th:opacity-100",
          end ? "right-0" : "left-0",
        )}
      >
        <span className="mb-1 block font-semibold text-fg">{label}</span>
        {tip}
      </span>
    </>
  );
}

/** `star`: nút Theo dõi (#43) của một mã, đặt cạnh mã. `className`: kích thước khung cuộn (bảng tự cuộn trong khung). */
export function ResultsTable({ rows, asOf, sort, onSort, smaLabel, star, className }: {
  rows: ScanRow[];
  asOf: string;
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (key: SortKey) => void;
  smaLabel: string;
  star?: (symbol: string, dense?: boolean) => ReactNode;
  className?: string;
}) {
  const TD = "border-b border-line/60 px-2.5 py-1.5 align-middle";
  const sorted = (c: Col) => c.key != null && c.key === sort.key;
  // Cột đang sắp xếp: nền nhẹ cả cột để mắt bám theo
  const SORTED_BG = "bg-raised/35";
  // Ô ghim trái cần nền riêng (cùng màu hàng khi rê chuột) để chữ cột khác không lộ qua khi cuộn ngang
  // Rê chuột: cả hàng nền raised, vạch xanh mảnh ở mép trái ô Mã để mắt bám theo hàng khi bảng rộng
  const STICKY_LEFT = "sticky left-0 z-[1] bg-surface group-hover:bg-raised group-hover:shadow-[inset_2px_0_0_var(--color-pos)]";
  const cell = (i: number) => cx(TD, sorted(COLS[i]) && SORTED_BG);
  return (
    <div id="screener-table" className={cx("relative overflow-auto overscroll-contain scroll-thin max-sm:hidden", className)}>
      <table className="w-full min-w-[900px] border-separate border-spacing-0 text-[13px] tabular-nums">
        <thead className="sticky top-0 z-[2]">
          <tr className="text-left">
            {COLS.map((c, i) => {
              const active = sorted(c);
              const label = c.key === "sma_fast_pct" ? smaLabel : c.label;
              const tip = c.key === "sma_fast_pct" ? c.tip?.replace("đường trung bình giản đơn", `đường trung bình giản đơn ${smaLabel.replace("So ", "")}`) : c.tip;
              return (
                <th
                  key={c.label}
                  scope="col"
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={cx(
                    "group/th border-b border-line-strong bg-sunken px-2.5 py-0 text-[12.5px] font-medium whitespace-nowrap",
                    // sticky (cột Mã) cũng làm khung cho tooltip; cột khác cần relative
                    i === 0 ? "sticky left-0 z-[3] pl-5" : "relative",
                    c.right && "text-right",
                    c.width,
                    i === COLS.length - 1 && "pr-5",
                    active ? "text-fg" : "text-fg-2",
                  )}
                >
                  {/* Vạch nhấn dưới tiêu đề của cột đang sắp xếp */}
                  {active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-pos" />}
                  {c.key ? (
                    <button
                      type="button"
                      onClick={() => onSort(c.key as SortKey)}
                      title={active ? (sort.dir === 1 ? "Đang tăng dần, bấm để giảm dần" : "Đang giảm dần, bấm để tăng dần") : "Bấm để sắp xếp"}
                      className={cx("relative inline-flex h-10 cursor-pointer items-center bg-transparent font-[inherit] hover:text-fg", active && "font-semibold")}
                    >
                      <HeadLabel label={label} tip={tip} end={i >= COLS.length - 3} />
                      {/* Mũi tên nằm trong lề ô (định vị tuyệt đối, không chiếm chỗ của cột): đổi cột sắp xếp không làm cột nhảy;
                          cột số căn phải thì mũi tên bên trái nhãn. Cột chưa sắp xếp hiện ↕ mờ khi rê chuột. */}
                      <span aria-hidden="true" className={cx("absolute w-2.5 text-center", c.right ? "right-full mr-0.5" : "left-full ml-0.5", active ? "text-pos" : "invisible text-faint group-hover/th:visible")}>
                        {active ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
                      </span>
                    </button>
                  ) : (
                    <span tabIndex={c.tip ? 0 : undefined} className="inline-flex h-10 items-center outline-none focus-visible:text-fg">
                      <HeadLabel label={label} tip={tip} />
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="group transition-colors hover:bg-raised">
              <th scope="row" className={cx(TD, STICKY_LEFT, "pl-5 text-left font-normal", sorted(COLS[0]) && "bg-raised/35")}>
                <div className="-my-0.5 flex items-center gap-0.5">
                  <Link href={symbolHref(r.symbol)} className="font-mono text-sm font-semibold text-fg hover:text-pos-hover">{r.symbol}</Link>
                  {star?.(r.symbol, true)}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[12.5px] text-muted">{fmtPrice(r.close)}</span>
                  {r.held && <span className="rounded bg-raised px-1 text-2xs leading-4 text-fg-2 group-hover:bg-surface">đang giữ</span>}
                </div>
                <Stale r={r} asOf={asOf} />
              </th>
              <td className={cell(1)}>
                {/* Giới hạn trên khối trong ô (ô bảng không giữ max-width): chữ dài cắt bằng …, rê chuột xem đủ */}
                <div className="flex max-w-[200px] flex-col max-[1279px]:max-w-[176px] max-wide:min-w-[160px]">
                  <StageBadge r={r} />
                  <div className={cx("mt-0.5 truncate text-[12.5px] text-muted", WRAP)} title={phaseLine(r)}>{phaseLine(r)}</div>
                </div>
              </td>
              <td className={cx(cell(2), "whitespace-nowrap")}><ConfidenceBadge r={r} /></td>
              <td className={cell(3)}><EventBadge r={r} /></td>
              <td className={cx(cell(4), "text-right font-mono")}>{r.confirm_pct == null ? <span className="text-faint">—</span> : <span className="text-fg">{fmtPct(r.confirm_pct)}</span>}</td>
              <td className={cx(cell(5), "text-right font-mono whitespace-nowrap")}>{invalidateText(r)}</td>
              <td className={cx(cell(6), "text-right font-mono", tone(r.rs60))}>{fmtPct(r.rs60)}</td>
              <td className={cx(cell(7), "text-right font-mono", tone(r.sma_fast_pct))}>{fmtPct(r.sma_fast_pct)}</td>
              <td className={cx(cell(8), "pr-5 text-right font-mono whitespace-nowrap")}>
                <div className="text-fg">{fmtValue(r.value20)}</div>
                <div className="text-[12.5px] text-muted">KL ×{fmtRatio(r.vol_ratio)}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Khung giữ chỗ cùng kích thước bảng khi đang tải: hàng tiêu đề cột, hàng skeleton cao bằng hàng thật. */
export function ResultsTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="max-sm:hidden">
      <div className="flex h-9 items-center gap-6 border-b border-line-strong bg-sunken px-5">
        {COLS.map((c) => <Skeleton key={c.label} className="h-3 flex-1" />)}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[47px] items-center gap-6 border-b border-line/70 px-5">
          {COLS.map((c) => <Skeleton key={c.label} className="h-3.5 flex-1" />)}
        </div>
      ))}
    </div>
  );
}

export function ResultCards({ rows, asOf, star }: { rows: ScanRow[]; asOf: string; star?: (symbol: string) => ReactNode }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0 sm:hidden">
      {rows.map((r) => (
        <li key={r.symbol} className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-sm tabular-nums">
          <div className="-my-2 flex items-center gap-2">
            <Link href={symbolHref(r.symbol)} className="font-mono text-[15px] font-semibold text-fg">{r.symbol}</Link>
            <span className="font-mono text-muted">{fmtPrice(r.close)}</span>
            {r.held && <span className="rounded bg-raised px-1.5 py-0.5 text-2xs text-fg-2">đang giữ</span>}
            <span className="ml-auto font-mono">{fmtValue(r.value20)}</span>
            {star?.(r.symbol)}
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <StageBadge r={r} />
            {r.confidence_rank > 0 && <ConfidenceBadge r={r} />}
          </div>
          <div className="truncate text-xs text-muted">{phaseLine(r)}</div>
          <Stale r={r} asOf={asOf} />
          <div className="grid grid-cols-3 gap-1 text-xs">
            <div className="min-w-0"><div className="text-muted">Sự kiện</div><div className="mt-0.5"><EventBadge r={r} wrap /></div></div>
            <div><div className="text-muted">Tới xác nhận</div><div className="font-mono">{fmtPct(r.confirm_pct)}</div></div>
            <div><div className="text-muted">RS 60</div><div className={cx("font-mono", tone(r.rs60))}>{fmtPct(r.rs60)}</div></div>
          </div>
        </li>
      ))}
    </ul>
  );
}
