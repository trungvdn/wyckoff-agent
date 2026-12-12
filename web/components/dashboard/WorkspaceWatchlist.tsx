"use client";

// Cột trái của Wyckoff Workspace (10/12/2026): danh sách theo dõi của người dùng (`/api/watchlist`, #43) hoặc 30 mã VN30
// (`/api/watchlist/vn30`, lấy từ lượt quét mới nhất), chuyển bằng Segmented Control "Theo dõi | VN30" ở hàng tiêu đề. Cả
// hai dùng chung bộ lọc theo pha trên một hàng cuộn ngang (Tất cả, Pha C, Pha D, Phân phối, kèm số mã). Mỗi dòng: mã,
// badge pha, sự kiện gần nhất ("Spring · 2 phiên trước"), giá, % trong phiên và thanh 2px vị trí giá trong range (Hỗ trợ
// tới Kháng cự). Mã đang xem có viền trái xanh ngọc; mã "Cấu trúc vô hiệu" mờ đi và xếp cuối. Bấm dòng thì mở trang của
// mã đó cùng khung. Chỉ đọc view model do server tính, không tự phân tích.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getVn30, getWatchlist } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { ListItem, Timeframe, Vn30, Watchlist } from "@/lib/types";

type Filter = "all" | "C" | "D" | "dist";
type Source = "watch" | "vn30";

const SOURCES: { id: Source; label: string }[] = [
  { id: "watch", label: "Theo dõi" },
  { id: "vn30", label: "VN30" },
];

const FILTERS: { id: Filter; label: string; title: string }[] = [
  { id: "all", label: "Tất cả", title: "Mọi mã trong danh sách" },
  { id: "C", label: "Pha C", title: "Pha C: kiểm tra cung (Spring)" },
  { id: "D", label: "Pha D", title: "Pha D: cầu chiếm ưu thế (SOS, LPS)" },
  { id: "dist", label: "Phân phối", title: "Giai đoạn phân phối hoặc Markdown" },
];

const INVALID = "Cấu trúc vô hiệu";

type Priced = ListItem & { price: number; day_pct: number };
const isOk = (r: ListItem): r is Priced => r.error === null && typeof r.price === "number";
const isDist = (r: ListItem) => isOk(r) && /distribution|markdown/i.test(r.stage ?? "");
const isInvalid = (r: ListItem) => isOk(r) && !r.locked && r.phase === INVALID;

function matches(r: ListItem, f: Filter): boolean {
  if (f === "all") return true;
  if (!isOk(r)) return false;
  if (f === "dist") return isDist(r);
  return !isDist(r) && r.phase === `Pha ${f}`;
}

// Badge pha nền mờ 15%: màu chủ đề nhẹ, không tô đặc
function badgeTone(r: ListItem): string {
  if (!isOk(r) || !r.phase) return "bg-fg-2/10 text-muted";
  if (r.phase === INVALID) return "bg-fg-2/10 text-muted";
  if (isDist(r)) return "bg-stage-dist/15 text-stage-dist";
  if (r.phase === "Pha C") return "bg-event/15 text-event";
  if (r.phase === "Pha D" || r.phase === "Pha E") return "bg-pos/15 text-pos";
  return "bg-fg-2/10 text-fg-2";
}

function subline(r: ListItem): string {
  if (!isOk(r)) return "Chưa phân tích được";
  if (r.locked) return "Đã hết lượt xem phân tích hôm nay";
  const e = r.last_event;
  if (e) return `${e.kind} · ${e.ago === 0 ? "phiên này" : `${fmtInt(e.ago)} phiên trước`}`;
  return r.stage ?? "Chưa có cấu trúc";
}

function rangeLabel(pos: number): string {
  if (pos > 100) return "Giá trên Kháng cự của range";
  if (pos < 0) return "Giá dưới Hỗ trợ của range";
  return `Giá ở ${fmtInt(pos)}% khoảng Hỗ trợ – Kháng cự`;
}

// Thanh 2px: phần tô từ Hỗ trợ tới vị trí giá, vạch sáng ở vị trí giá. Không có range thì giữ chỗ (invisible).
function RangeBar({ pos }: { pos: number | null | undefined }) {
  const has = typeof pos === "number";
  const clamped = has ? Math.min(100, Math.max(0, pos)) : 0;
  const label = has ? rangeLabel(pos) : undefined;
  return (
    <span
      role={has ? "img" : undefined}
      aria-label={label}
      title={label}
      aria-hidden={has ? undefined : true}
      className={cx("relative mt-0.5 block h-[2px] w-full overflow-hidden rounded-full bg-line", !has && "invisible")}
    >
      <span className="absolute inset-y-0 left-0 bg-fg-2/45" style={{ width: `${clamped}%` }} />
      <span className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-fg" style={{ left: `${clamped}%` }} />
    </span>
  );
}

function Row({ r, current, tf }: { r: ListItem; current: boolean; tf: Timeframe }) {
  const ok = isOk(r) ? r : null;
  const pctTone = !ok ? "text-muted" : ok.day_pct > 0 ? "text-pos" : ok.day_pct < 0 ? "text-neg" : "text-ref";
  const dim = isInvalid(r) && !current;
  return (
    <li>
      <Link
        href={symbolHref(r.symbol, tf)}
        aria-current={current ? "page" : undefined}
        className={cx(
          "flex h-16 items-center gap-2.5 border-b border-line px-3.5 transition-colors last:border-b-0",
          current ? "bg-row-active/10 shadow-[inset_3px_0_0_var(--color-row-active)]" : "hover:bg-raised",
          dim && "opacity-55 hover:opacity-100",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono text-sm font-semibold text-fg">{r.symbol}</span>
            {ok?.phase && (
              <span className={cx("truncate rounded px-1.5 py-px text-[10px] font-medium leading-4", badgeTone(r))}>{ok.phase}</span>
            )}
          </div>
          <span className="truncate text-[11px] text-muted tabular-nums">{subline(r)}</span>
        </div>
        {ok && (
          <div className="flex w-[84px] flex-none flex-col items-end gap-0.5 font-mono tabular-nums">
            <span className={cx("text-[13px] font-semibold leading-4", pctTone)}>{fmtPrice(ok.price)}</span>
            <span className={cx("text-[11px] leading-4", pctTone)}>{fmtPct2(ok.day_pct)}</span>
            <RangeBar pos={ok.locked ? null : ok.range_pos} />
          </div>
        )}
      </Link>
    </li>
  );
}

export function WorkspaceWatchlist({ symbol, tf }: { symbol: string; tf: Timeframe }) {
  const [source, setSource] = useState<Source>("watch");
  const [data, setData] = useState<Watchlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const [vn30, setVn30] = useState<Vn30 | null>(null);
  const [vn30Error, setVn30Error] = useState<string | null>(null);
  const [vn30Seq, setVn30Seq] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  // Hàng lọc cuộn ngang: còn pill bị che bên phải thì hiện dải mờ ở mép phải làm gợi ý cuộn
  const pillsRef = useRef<HTMLDivElement>(null);
  const [moreRight, setMoreRight] = useState(false);
  const checkPills = useCallback(() => {
    const el = pillsRef.current;
    if (el) setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);
  useEffect(() => {
    const el = pillsRef.current;
    if (!el) return;
    checkPills();
    const ro = new ResizeObserver(checkPills);
    ro.observe(el);
    return () => ro.disconnect();
  }, [checkPills]);

  useEffect(() => {
    let alive = true;
    getWatchlist()
      .then((d) => { if (alive) { setData(d); setError(null); } })
      .catch((err: unknown) => { if (alive) setError(err instanceof ApiError ? err.message : "Không tải được danh sách theo dõi."); });
    return () => { alive = false; };
  }, [seq]);

  // VN30 chỉ tải khi người dùng mở tab, tải lại khi bấm Thử lại
  useEffect(() => {
    if (source !== "vn30") return;
    let alive = true;
    getVn30()
      .then((d) => { if (alive) { setVn30(d); setVn30Error(null); } })
      .catch((err: unknown) => { if (alive) setVn30Error(err instanceof ApiError ? err.message : "Không tải được danh sách VN30."); });
    return () => { alive = false; };
  }, [source, vn30Seq]);

  const isVn30 = source === "vn30";
  const shown = isVn30 ? vn30 : data;
  const shownError = isVn30 ? vn30Error : error;
  const retry = () => {
    if (isVn30) { setVn30Error(null); setVn30Seq((n) => n + 1); } else { setError(null); setSeq((n) => n + 1); }
  };
  const items: ListItem[] = shown?.rows ?? [];
  // Mã "Cấu trúc vô hiệu" xuống cuối, thứ tự còn lại giữ như server trả (sort ổn định)
  const rows = items
    .filter((r) => matches(r, filter))
    .sort((a, b) => Number(isInvalid(a)) - Number(isInvalid(b)));
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, items.filter((r) => matches(r, f.id)).length])) as Record<Filter, number>;
  const noScanYet = isVn30 && vn30 !== null && vn30.as_of === null;
  // Số đếm trong pill đổi độ rộng nội dung (ResizeObserver chỉ thấy khung đổi): đo lại khi dữ liệu về
  useEffect(checkPills, [shown, checkPills]);

  return (
    <section aria-labelledby="ws-watch-h" className="flex flex-col overflow-hidden rounded-[10px] border border-line bg-surface min-[1360px]:h-[calc(var(--chart-h,620px)_+_var(--chart-chrome,126px))]">
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2.5">
        <h2 id="ws-watch-h" className="m-0 min-w-0 truncate text-[13px] font-semibold text-fg">Watchlist</h2>
        <span className={cx("flex-none text-[11px] text-faint tabular-nums", !shown && "invisible")}>
          {shown ? `${fmtInt(shown.count)} mã` : "0 mã"}
        </span>
        <div role="group" aria-label="Chọn danh sách" className="ml-auto flex flex-none rounded-md border border-line bg-sunken p-0.5">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={source === s.id}
              onClick={() => setSource(s.id)}
              className={cx(
                "h-10 cursor-pointer rounded-[5px] px-3 text-[12px] font-semibold transition-colors wide:h-6 wide:px-2.5 wide:text-[11px]",
                source === s.id ? "bg-pos text-on-pos shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      {/* Hàng lọc trên nền chìm, có viền trên: tách khỏi hàng chọn danh sách ở trên */}
      <div className="relative border-t border-line bg-sunken">
      <div
        ref={pillsRef}
        onScroll={checkPills}
        role="group"
        aria-label="Lọc theo pha"
        className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto px-3.5 py-2"
      >
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            title={f.title}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cx(
              "h-10 flex-none cursor-pointer whitespace-nowrap rounded-full border px-3 text-[12px] font-semibold transition-colors wide:h-7 wide:px-2.5 wide:text-[11px]",
              filter === f.id ? "border-pos/50 bg-pos-soft text-pos" : "border-line text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            {f.label}
            <span className={cx("ml-1 tabular-nums", !shown && "invisible", filter === f.id ? "text-pos/80" : "text-faint")}>
              ({shown ? fmtInt(counts[f.id]) : "0"})
            </span>
          </button>
        ))}
      </div>
        <span
          aria-hidden
          className={cx(
            "pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-sunken to-transparent transition-opacity",
            moreRight ? "opacity-100" : "opacity-0",
          )}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col border-t border-line">
        {shownError ? (
          <div className="flex flex-col items-start gap-2 px-3.5 py-4 text-xs text-neg">
            <span>{shownError}</span>
            <button type="button" onClick={retry} className="cursor-pointer text-fg-2 underline underline-offset-2 hover:text-fg">Thử lại</button>
          </div>
        ) : !shown ? (
          <ul aria-label={isVn30 ? "Đang tải rổ VN30" : "Đang tải danh sách theo dõi"} className="m-0 list-none p-0">
            {Array.from({ length: isVn30 ? 10 : 4 }, (_, i) => i).map((i) => (
              <li key={i} className="flex h-16 items-center gap-2.5 border-b border-line px-3.5 last:border-b-0">
                <div className="flex flex-1 flex-col gap-1.5"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3 w-32" /></div>
                <div className="flex w-[84px] flex-none flex-col items-end gap-1"><Skeleton className="h-3.5 w-14" /><Skeleton className="h-3 w-10" /></div>
              </li>
            ))}
          </ul>
        ) : noScanYet ? (
          <p className="m-0 px-3.5 py-4 text-xs leading-relaxed text-muted">
            Chưa có lượt quét nào nên chưa có pha của rổ VN30. Thử lại sau khi lượt quét mới hoàn tất.
          </p>
        ) : !isVn30 && data && data.rows.length === 0 ? (
          <p className="m-0 px-3.5 py-4 text-xs leading-relaxed text-muted">
            Chưa theo dõi mã nào. Bấm <span className="text-fg-2">Theo dõi</span> ở thanh trên cùng để thêm {symbol} vào danh sách.
          </p>
        ) : rows.length === 0 ? (
          <p className="m-0 px-3.5 py-4 text-xs text-muted">Không có mã nào ở nhóm này. Chọn Tất cả để xem cả danh sách.</p>
        ) : (
          <ul className="m-0 max-h-[640px] min-h-0 list-none overflow-y-auto p-0 min-[1360px]:max-h-none">
            {rows.map((r) => <Row key={r.symbol} r={r} current={r.symbol === symbol} tf={tf} />)}
          </ul>
        )}
      </div>
      {isVn30 ? (
        <p className="sticky bottom-0 z-10 m-0 border-t border-line bg-surface px-3.5 py-2.5 text-[11px] text-muted">
          {vn30?.as_of ? `Pha theo lượt quét ngày ${fmtDate(vn30.as_of)}` : "Pha lấy từ lượt quét gần nhất"}
        </p>
      ) : (
        <Link href="/danh-muc/theo-doi" className="sticky bottom-0 z-10 border-t border-line bg-surface px-3.5 py-2.5 text-[11px] text-muted hover:text-fg">
          Quản lý danh sách theo dõi
        </Link>
      )}
    </section>
  );
}
