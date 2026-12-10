"use client";

// Cột trái của Wyckoff Workspace (10/12/2026): danh sách theo dõi của người dùng (`/api/watchlist`, #43) với bộ lọc theo
// pha (Tất cả, Pha C, Pha D, Phân phối). Mỗi dòng: mã, giai đoạn, pha, giá, % trong phiên; mã đang xem được tô. Bấm dòng
// thì mở trang của mã đó cùng khung. Chỉ đọc view model do server tính, không tự phân tích.
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getWatchlist } from "@/lib/api";
import { fmtPct2, fmtPrice } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { Timeframe, Watchlist, WatchOk, WatchRow } from "@/lib/types";

type Filter = "all" | "C" | "D" | "dist";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "C", label: "Pha C (Spring)" },
  { id: "D", label: "Pha D (SOS/LPS)" },
  { id: "dist", label: "Phân phối" },
];

const isOk = (r: WatchRow): r is WatchOk => r.error === null;
const isDist = (r: WatchRow) => isOk(r) && /distribution|markdown/i.test(r.stage ?? "");

function matches(r: WatchRow, f: Filter): boolean {
  if (f === "all") return true;
  if (!isOk(r)) return false;
  if (f === "dist") return isDist(r);
  return !isDist(r) && r.phase === `Pha ${f}`;
}

function badgeTone(r: WatchRow): string {
  if (!isOk(r) || !r.phase) return "bg-raised text-muted";
  if (isDist(r)) return "bg-raised text-stage-dist";
  if (r.phase === "Pha C") return "bg-event-soft text-event";
  if (r.phase === "Pha D" || r.phase === "Pha E") return "bg-pos-soft text-pos";
  return "bg-raised text-fg-2";
}

function Row({ r, current, tf }: { r: WatchRow; current: boolean; tf: Timeframe }) {
  const ok = isOk(r) ? r : null;
  const pctTone = !ok ? "text-muted" : ok.day_pct > 0 ? "text-pos" : ok.day_pct < 0 ? "text-neg" : "text-ref";
  return (
    <li>
      <Link
        href={symbolHref(r.symbol, tf)}
        aria-current={current ? "page" : undefined}
        className={cx(
          "flex h-16 items-center gap-2.5 border-b border-line px-3.5 transition-colors last:border-b-0 hover:bg-raised",
          current && "bg-pos-soft shadow-[inset_3px_0_0_var(--color-pos)]",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-fg">{r.symbol}</span>
            {ok?.phase && <span className={cx("truncate rounded px-1.5 py-px text-[10px] font-semibold", badgeTone(r))}>{ok.phase}</span>}
          </div>
          <span className="truncate text-[11px] text-muted">
            {!ok ? "Chưa phân tích được" : ok.locked ? "Đã hết lượt xem phân tích hôm nay" : ok.stage}
          </span>
        </div>
        {ok && (
          <div className="flex w-[78px] flex-none flex-col items-end gap-1 font-mono tabular-nums">
            <span className={cx("text-[13px] font-semibold", pctTone)}>{fmtPrice(ok.price)}</span>
            <span className={cx("text-[11px]", pctTone)}>{fmtPct2(ok.day_pct)}</span>
          </div>
        )}
      </Link>
    </li>
  );
}

export function WorkspaceWatchlist({ symbol, tf }: { symbol: string; tf: Timeframe }) {
  const [data, setData] = useState<Watchlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [seq, setSeq] = useState(0);

  useEffect(() => {
    let alive = true;
    getWatchlist()
      .then((d) => { if (alive) { setData(d); setError(null); } })
      .catch((err: unknown) => { if (alive) setError(err instanceof ApiError ? err.message : "Không tải được danh sách theo dõi."); });
    return () => { alive = false; };
  }, [seq]);

  const rows = data?.rows.filter((r) => matches(r, filter)) ?? [];

  return (
    <section aria-labelledby="ws-watch-h" className="flex flex-col overflow-hidden rounded-[10px] border border-line bg-surface min-[1360px]:h-[calc(var(--chart-h,620px)_+_var(--chart-chrome,126px))]">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
        <h2 id="ws-watch-h" className="m-0 text-[13px] font-semibold text-fg">Wyckoff Watchlist</h2>
        <span className="text-[11px] text-faint tabular-nums">{data ? `${data.count} mã` : ""}</span>
      </div>
      <div role="group" aria-label="Lọc theo pha" className="flex flex-wrap gap-1.5 px-3.5 pb-3">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cx(
              "h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-semibold transition-colors wide:h-7",
              filter === f.id ? "border-pos/50 bg-pos-soft text-pos" : "border-line text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col border-t border-line">
        {error ? (
          <div className="flex flex-col items-start gap-2 px-3.5 py-4 text-xs text-neg">
            <span>{error}</span>
            <button type="button" onClick={() => setSeq((n) => n + 1)} className="cursor-pointer text-fg-2 underline underline-offset-2 hover:text-fg">Thử lại</button>
          </div>
        ) : !data ? (
          <ul aria-label="Đang tải danh sách theo dõi" className="m-0 list-none p-0">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex h-16 items-center gap-2.5 border-b border-line px-3.5 last:border-b-0">
                <div className="flex flex-1 flex-col gap-1.5"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3 w-32" /></div>
                <Skeleton className="h-3.5 w-14" />
              </li>
            ))}
          </ul>
        ) : data.rows.length === 0 ? (
          <p className="m-0 px-3.5 py-4 text-xs leading-relaxed text-muted">
            Chưa theo dõi mã nào. Bấm <span className="text-fg-2">Theo dõi</span> ở thanh trên cùng để thêm {symbol} vào danh sách.
          </p>
        ) : rows.length === 0 ? (
          <p className="m-0 px-3.5 py-4 text-xs text-muted">Không có mã nào ở nhóm này.</p>
        ) : (
          <ul className="m-0 max-h-[640px] min-h-0 list-none overflow-y-auto p-0 min-[1360px]:max-h-none">
            {rows.map((r) => <Row key={r.symbol} r={r} current={r.symbol === symbol} tf={tf} />)}
          </ul>
        )}
      </div>
      <Link href="/danh-muc/theo-doi" className="border-t border-line px-3.5 py-2.5 text-[11px] text-muted hover:text-fg">
        Quản lý danh sách theo dõi
      </Link>
    </section>
  );
}
