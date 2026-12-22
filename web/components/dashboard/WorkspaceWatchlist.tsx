"use client";

// Cột trái của Wyckoff Workspace (10/12/2026): danh sách theo dõi của người dùng (`/api/watchlist`, #43) hoặc 30 mã VN30
// (`/api/watchlist/vn30`, lấy từ lượt quét mới nhất), chuyển bằng Segmented Control "Theo dõi | VN30" ở hàng tiêu đề. Cả
// hai dùng chung bộ lọc theo pha trên một hàng cuộn ngang (Tất cả, Pha C, Pha D, Phân phối, kèm số mã). Mỗi dòng: mã,
// badge pha, sự kiện gần nhất ("Spring · 2 phiên trước"), giá, % trong phiên. Mã đang xem có viền trái xanh ngọc; mã
// "Cấu trúc vô hiệu" mờ đi và xếp cuối. Bấm dòng thì mở trang của mã đó cùng khung. Chỉ đọc view model do server tính, không tự phân tích.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import { TIMEFRAMES, symbolHref } from "@/lib/market";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { loadList, rememberSource, selectedSource, useListCache } from "@/lib/watchlistCache";
import { CollapseButton } from "./ChartFocus";
import type { ListItem, Timeframe } from "@/lib/types";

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

// Tooltip của dòng: chữ bị cắt (badge pha, sự kiện gần nhất) và nguồn của giá, pha (khung 1D, phiên nào) để đối chiếu
// với thanh mã, biểu đồ đang xem khung khác hoặc giá trực tiếp
function rowTitle(r: ListItem): string {
  if (!isOk(r)) return `${r.symbol}: ${r.error ?? "chưa phân tích được"}`;
  const parts = [r.symbol, r.phase, r.stage, subline(r)].filter((x): x is string => !!x);
  const when = r.as_of ? `Giá đóng cửa, pha khung Ngày · phiên ${fmtDate(r.as_of)}` : "Giá đóng cửa, pha khung Ngày";
  return `${[...new Set(parts)].join(" · ")}\n${when}`;
}

function Row({ r, current, tf }: { r: ListItem; current: boolean; tf: Timeframe }) {
  const ok = isOk(r) ? r : null;
  const pctTone = !ok ? "text-muted" : ok.day_pct > 0 ? "text-pos" : ok.day_pct < 0 ? "text-neg" : "text-ref";
  const dim = isInvalid(r) && !current;
  return (
    <li>
      {/* Dòng gọn hai tầng (21/12/2026): mã, pha | giá; sự kiện gần nhất | % trong phiên */}
      <Link
        href={symbolHref(r.symbol, tf)}
        scroll={false}
        aria-current={current ? "page" : undefined}
        title={rowTitle(r)}
        className={cx(
          "grid h-14 grid-cols-[minmax(0,1fr)_auto] content-center gap-x-2 gap-y-0.5 border-b border-line px-3 transition-colors last:border-b-0 wide:h-12",
          current ? "bg-row-active/10 shadow-[inset_2px_0_0_var(--color-row-active)]" : "hover:bg-raised",
          dim && "opacity-55 hover:opacity-100",
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-[13px] leading-4 font-semibold text-fg">{r.symbol}</span>
          {ok?.phase && (
            <span title={ok.phase} className={cx("truncate rounded px-1 text-[10px] leading-4 font-medium", badgeTone(r))}>{ok.phase}</span>
          )}
        </div>
        <span className={cx("text-right font-mono text-[13px] leading-4 font-semibold tabular-nums", pctTone)}>{ok ? fmtPrice(ok.price) : ""}</span>
        <span className="truncate text-[11px] leading-4 text-muted tabular-nums">{subline(r)}</span>
        <span className={cx("text-right font-mono text-[11px] leading-4 tabular-nums", pctTone)}>{ok ? fmtPct2(ok.day_pct) : ""}</span>
      </Link>
    </li>
  );
}

/** Tải trước "Theo dõi" ở nền sau khi VN30 đã về (hoặc tối đa chừng này), lúc trình duyệt rảnh. */
const PRELOAD_FALLBACK_MS = 4_000;

/** `asOf`: phiên cuối của phân tích đang xem (biểu đồ, cột Chẩn đoán), để báo khi dòng của mã này khác thời điểm; null
 *  khi phân tích của mã vừa chọn chưa về. Nằm ở layout (WorkspaceLayout) nên tab, bộ lọc, vị trí cuộn giữ khi đổi mã.
 *  Tab mặc định VN30 (đọc lượt quét đã lưu, nhanh); "Theo dõi" (phân tích từng mã ở server) tải trước ở nền với ưu tiên
 *  thấp, không tự chuyển tab. Dữ liệu cả hai qua cache stale-while-revalidate của lib/watchlistCache.ts. */
export function WorkspaceWatchlist({ symbol, tf, asOf }: { symbol: string; tf: Timeframe; asOf: string | null }) {
  // Tab người dùng đã chọn trong phiên giữ nguyên khi đổi mã; chưa chọn thì VN30, trừ khi chưa có lượt quét nào (máy
  // chủ mới) thì mở "Theo dõi"
  const [choice, setChoice] = useState<Source | null>(() => selectedSource());
  const vn30 = useListCache("vn30", true);
  const noScan = vn30.data !== null && vn30.data.as_of === null;
  const source: Source = choice ?? (noScan ? "watch" : "vn30");
  const watch = useListCache("watch", source === "watch");
  const [filter, setFilter] = useState<Filter>("all");
  // Hàng lọc cuộn ngang: mép còn pill bị che thì hiện dải mờ và nút mũi tên (ScrollEdges)
  const pillsRef = useRef<HTMLDivElement>(null);
  const data = watch.data;

  const vn30Settled = vn30.data !== null || vn30.error !== null;
  // Tải trước "Theo dõi": sau khi VN30 xong (không tranh với VN30, biểu đồ đã có từ server), khi trình duyệt rảnh
  useEffect(() => {
    if (source === "watch") return;   // đang xem thì useListCache đã tải
    let cancelled = false;
    let idle: number | null = null;
    const start = () => {
      if (cancelled) return;
      const run = () => { if (!cancelled) void loadList("watch", { background: true }); };
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, { timeout: 2_000 });
      else run();
    };
    const timer = window.setTimeout(start, vn30Settled ? 0 : PRELOAD_FALLBACK_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idle !== null && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
    };
  }, [source, vn30Settled]);

  const pick = (s: Source) => { rememberSource(s); setChoice(s); };
  const isVn30 = source === "vn30";
  const current = isVn30 ? vn30 : watch;
  const shown = current.data;
  const shownError = current.error;
  const retry = current.retry;
  const items: ListItem[] = shown?.rows ?? [];
  // Mã "Cấu trúc vô hiệu" xuống cuối, thứ tự còn lại giữ như server trả (sort ổn định)
  const rows = items
    .filter((r) => matches(r, filter))
    .sort((a, b) => Number(isInvalid(a)) - Number(isInvalid(b)));
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, items.filter((r) => matches(r, f.id)).length])) as Record<Filter, number>;
  const noScanYet = isVn30 && noScan;
  // Đối chiếu với biểu đồ: danh sách luôn là khung Ngày; khung khác hoặc phiên khác (lượt quét VN30 cũ hơn) thì ghi rõ
  const tfLabel = TIMEFRAMES.find((t) => t.id === tf)?.label ?? tf;
  const mine = items.find((r) => r.symbol === symbol && isOk(r));
  const mismatch = tf !== "1D"
    ? `Biểu đồ đang ở khung ${tfLabel}: pha, giá ở đây theo khung Ngày nên có thể khác.`
    : asOf && mine?.as_of && mine.as_of !== asOf
      ? `${symbol} ở danh sách tính tới phiên ${fmtDate(mine.as_of)}, biểu đồ tới phiên ${fmtDate(asOf)}.`
      : null;
  // Số đếm trong pill đổi độ rộng nội dung (ResizeObserver chỉ thấy khung đổi): đo lại khi dữ liệu về
  const pillEdges = useScrollEdges(pillsRef, shown);

  return (
    <section aria-labelledby="ws-watch-h" className="flex flex-col overflow-hidden rounded-[10px] border border-line bg-surface wide:h-[calc(var(--chart-h,620px)_+_var(--chart-chrome,150px))]">
      <div className="flex items-center gap-1.5 py-1.5 pr-1.5 pl-3">
        <h2 id="ws-watch-h" className="m-0 flex-none text-[13px] font-semibold text-fg">Watchlist</h2>
        <span className={cx("hidden flex-none text-[11px] text-faint tabular-nums min-[1600px]:inline max-wide:inline", !shown && "invisible")}>
          {shown ? `${fmtInt(shown.count)} mã` : "0 mã"}
        </span>
        <div role="group" aria-label="Chọn danh sách" className="ml-auto flex flex-none rounded-md border border-line bg-sunken p-0.5">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={source === s.id}
              onClick={() => pick(s.id)}
              className={cx(
                "h-9 cursor-pointer rounded-[5px] px-3 text-[12px] font-semibold transition-colors wide:h-6 wide:px-2 wide:text-[11px]",
                source === s.id ? "bg-pos text-on-pos shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <CollapseButton side="left" label="Watchlist" />
      </div>
      {/* Hàng lọc trên nền chìm, có viền trên: tách khỏi hàng chọn danh sách ở trên */}
      <div className="relative border-t border-line bg-sunken">
      <div
        ref={pillsRef}
        role="group"
        aria-label="Lọc theo pha"
        className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto px-3 py-1.5"
      >
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            title={f.title}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cx(
              "h-9 flex-none cursor-pointer whitespace-nowrap rounded-full border px-3 text-[12px] font-semibold transition-colors wide:h-6 wide:px-2 wide:text-[11px]",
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
        <ScrollEdges target={pillsRef} edges={pillEdges} bg="sunken" label="bộ lọc pha" />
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
              <li key={i} className="flex h-14 items-center gap-2.5 border-b border-line px-3 last:border-b-0 wide:h-12">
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
            Chưa theo dõi mã nào. Bấm ngôi sao cạnh <span className="text-fg-2">{symbol}</span> ở thanh mã để thêm vào danh sách.
          </p>
        ) : rows.length === 0 ? (
          <p className="m-0 px-3.5 py-4 text-xs text-muted">Không có mã nào ở nhóm này. Chọn Tất cả để xem cả danh sách.</p>
        ) : (
          <ul className="m-0 max-h-[420px] min-h-0 list-none overflow-y-auto overscroll-contain p-0 wide:max-h-none">
            {rows.map((r) => <Row key={r.symbol} r={r} current={r.symbol === symbol} tf={tf} />)}
          </ul>
        )}
      </div>
      {/* Chân: nguồn và thời điểm của giá, pha trong danh sách; khác biểu đồ thì thêm một dòng cảnh báo */}
      <div className="mt-auto flex flex-none flex-col gap-0.5 border-t border-line bg-surface px-3 py-1.5 text-[11px] leading-4">
        <div className="flex items-center gap-2">
          {/* Theo dõi: mỗi mã một phiên (mã DEMO, mã ngừng giao dịch có thể cũ hơn), chân ghi phiên mới nhất, phiên từng mã ở
              tooltip của dòng */}
          <span className="min-w-0 flex-1 truncate text-faint tabular-nums" title={isVn30 ? undefined : "Giá đóng cửa và pha theo khung Ngày; rê chuột vào từng mã để xem phiên của mã đó"}>
            {isVn30
              ? vn30.data?.as_of ? `Pha theo lượt quét ngày ${fmtDate(vn30.data.as_of)}` : "Pha lấy từ lượt quét gần nhất"
              : data?.as_of ? `Giá đóng cửa · khung Ngày · mới nhất ${fmtDate(data.as_of)}` : "Giá đóng cửa · khung Ngày"}
          </span>
          {!isVn30 && (
            <Link href="/danh-muc/theo-doi" className="flex min-h-8 flex-none items-center text-muted hover:text-fg wide:min-h-5">
              Quản lý
            </Link>
          )}
        </div>
        {mismatch && <p role="note" className="m-0 text-notice-warn">{mismatch}</p>}
        {/* Làm mới ở nền không được: vẫn hiện bản đã tải nhưng ghi rõ, kèm Thử lại */}
        {current.staleError && shown && (
          <p role="status" className="m-0 flex items-center gap-2 text-notice-warn">
            <span className="min-w-0 flex-1 truncate" title={current.staleError}>Chưa làm mới được, đang hiện bản đã tải trước đó.</span>
            <button type="button" onClick={retry} className="flex-none cursor-pointer text-fg-2 underline underline-offset-2 hover:text-fg">Thử lại</button>
          </p>
        )}
      </div>
    </section>
  );
}
