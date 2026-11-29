"use client";

// Trang Theo dõi (#43): mã quan tâm, không có số lượng hay giá vốn. Mỗi dòng: giá, giai đoạn, pha, mức gần nhất,
// thay đổi trong phiên. Mọi con số lấy từ API; giao diện chỉ định dạng.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { LockIcon } from "@/components/billing/PlanRequired";
import { Banner } from "@/components/dashboard/Banner";
import { StatusPill } from "@/components/layout/Header";
import { SetStatus } from "@/components/layout/StatusContext";
import { LevelCell } from "@/components/portfolio/PortfolioView";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, addWatch, removeWatch } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import { SYMBOL_RE, symbolHref } from "@/lib/market";
import { changeText } from "@/lib/today";
import type { WatchOk, WatchRow, Watchlist } from "@/lib/types";
import { WatchNotice, type WatchNoticeValue } from "./WatchButton";

const signColor = (x: number) => (x === 0 ? "text-muted" : x < 0 ? "text-neg" : "text-pos");
const isOk = (r: WatchRow): r is WatchOk => r.error === null;
const TH = "border-y border-line px-3 py-2 font-medium whitespace-nowrap";
const TD = "border-b border-line px-3 py-2.5 align-top";

function HeldBadge() {
  return <span className="rounded bg-raised px-1.5 py-0.5 text-2xs whitespace-nowrap text-fg-2">Đang giữ</span>;
}

/** Mã chưa nằm trong số mã xem phân tích hôm nay của bản miễn phí: mở trang cổ phiếu là dùng một lượt. */
function LockedAnalysis({ symbol }: { symbol: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-faint">
      <LockIcon size={12} />
      <span>Chưa xem phân tích hôm nay</span>
      <Link href={symbolHref(symbol)} prefetch={false} className="text-pos hover:text-pos-hover">Xem (tính 1 mã)</Link>
    </span>
  );
}

function Changes({ row }: { row: WatchRow }) {
  if (row.changes == null) return <span className="text-muted">—</span>;
  if (!row.changes.length) return <span className="text-faint">Không đổi</span>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-fg">
      {row.changes.map((c, i) => <li key={i}>{changeText(c)}</li>)}
    </ul>
  );
}

function RemoveButton({ symbol, busy, onClick }: { symbol: string; busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={`Bỏ ${symbol} khỏi danh sách theo dõi`}
      title="Bỏ khỏi danh sách"
      className="inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-neg disabled:cursor-wait disabled:opacity-60"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />
      </svg>
    </button>
  );
}

function WatchTable({ rows, busy, onRemove }: { rows: WatchRow[]; busy: string | null; onRemove: (s: string) => void }) {
  return (
    <div className="relative overflow-x-auto max-sm:hidden">
      <table className="w-full min-w-[1000px] border-collapse text-[13px]">
        <thead>
          <tr className="text-left text-muted">
            <th scope="col" className={cx(TH, "pl-5")}>Mã</th>
            <th scope="col" className={cx(TH, "text-right")}>Giá · Trong phiên</th>
            <th scope="col" className={TH}>Giai đoạn · Pha</th>
            <th scope="col" className={TH}>Mức dưới giá</th>
            <th scope="col" className={TH}>Mức trên giá</th>
            <th scope="col" className={TH}>Thay đổi trong phiên</th>
            <th scope="col" className={cx(TH, "pr-5")}><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className={r.changes?.length ? "bg-raised/40" : undefined}>
              <th scope="row" className={cx(TD, "pl-5 text-left font-normal")}>
                <span className="flex items-center gap-1.5">
                  <Link href={symbolHref(r.symbol)} className="font-mono text-sm font-semibold hover:text-pos-hover">{r.symbol}</Link>
                  {r.held && <HeldBadge />}
                </span>
                <div className="text-xs whitespace-nowrap text-faint">thêm {fmtDate(r.added)}</div>
              </th>
              {isOk(r) && r.locked ? (
                <>
                  <td className={cx(TD, "text-right font-mono whitespace-nowrap tabular-nums")}>
                    <div>{fmtPrice(r.price)}</div>
                    <div className={signColor(r.day_pct)}>{fmtPct2(r.day_pct)}</div>
                  </td>
                  <td colSpan={4} className={TD}><LockedAnalysis symbol={r.symbol} /></td>
                </>
              ) : isOk(r) ? (
                <>
                  <td className={cx(TD, "text-right font-mono whitespace-nowrap tabular-nums")}>
                    <div>{fmtPrice(r.price)}</div>
                    <div className={signColor(r.day_pct)}>{fmtPct2(r.day_pct)}</div>
                  </td>
                  <td className={TD}>
                    <div>{r.stage}</div>
                    <div className="text-muted">{r.phase}</div>
                  </td>
                  <td className={TD}><LevelCell level={r.below} side="below" /></td>
                  <td className={TD}><LevelCell level={r.above} side="above" /></td>
                  <td className={cx(TD, "max-w-[320px]")}><Changes row={r} /></td>
                </>
              ) : (
                <td colSpan={5} className={cx(TD, "text-event")}>Không tải được dữ liệu: {r.error}</td>
              )}
              <td className="border-b border-line py-1 pr-3 pl-1 text-right align-middle">
                <RemoveButton symbol={r.symbol} busy={busy === r.symbol} onClick={() => onRemove(r.symbol)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WatchCards({ rows, busy, onRemove }: { rows: WatchRow[]; busy: string | null; onRemove: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-3 sm:hidden">
      {rows.map((r) => (
        <article key={r.symbol} className={cx("flex flex-col gap-1.5 rounded-xl border border-line py-2 pr-1.5 pl-3.5", r.changes?.length ? "bg-raised/40" : "bg-surface")}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Link href={symbolHref(r.symbol)} className="flex min-h-11 items-center font-mono text-base font-semibold">{r.symbol}</Link>
              {r.held && <HeldBadge />}
            </span>
            <div className="flex items-center gap-1">
              {isOk(r) && <span className="font-mono text-[13px] tabular-nums">{fmtPrice(r.price)} <span className={signColor(r.day_pct)}>{fmtPct2(r.day_pct)}</span></span>}
              <RemoveButton symbol={r.symbol} busy={busy === r.symbol} onClick={() => onRemove(r.symbol)} />
            </div>
          </div>
          {isOk(r) && r.locked ? (
            <div className="pr-2 text-[13px]"><LockedAnalysis symbol={r.symbol} /></div>
          ) : isOk(r) ? (
            <>
              <div className="pr-2 text-fg-2">{r.stage} · {r.phase}</div>
              <div className="grid grid-cols-2 gap-2 pr-2 text-[13px]">
                <div><LevelCell level={r.below} side="below" /></div>
                <div><LevelCell level={r.above} side="above" /></div>
              </div>
              {r.changes && r.changes.length > 0 && <div className="pr-2 text-[13px]"><Changes row={r} /></div>}
            </>
          ) : (
            <div className="pr-2 text-event">Không tải được dữ liệu: {r.error}</div>
          )}
          <div className="pr-2 pb-1 text-xs text-faint">thêm {fmtDate(r.added)}</div>
        </article>
      ))}
    </div>
  );
}

function AddForm({ full, onAdded }: { full: boolean; onAdded: () => void }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<WatchNoticeValue | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const s = value.trim().toUpperCase();
    if (!SYMBOL_RE.test(s)) return setNotice({ text: "Mã gồm 3–10 ký tự chữ hoặc số.", upgrade: false });
    setSaving(true);
    setNotice(null);
    try {
      await addWatch(s);
      setValue("");
      onAdded();
    } catch (err) {
      setNotice({ text: err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.", upgrade: err instanceof ApiError && err.code === "watchlist_full" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 max-sm:w-full">
      <form onSubmit={submit} autoComplete="off" className="flex gap-2">
        <label htmlFor="watch-symbol" className="sr-only">Mã cần theo dõi</label>
        <input
          id="watch-symbol"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          maxLength={10}
          spellCheck={false}
          autoCapitalize="characters"
          placeholder="Thêm mã, VD: HPG"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 font-mono text-[15px] font-semibold uppercase outline-none placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:text-faint focus:border-pos sm:w-48 sm:flex-none"
        />
        <Button type="submit" disabled={saving} title={full ? "Danh sách đã đủ số mã của gói" : undefined}>
          {saving ? "Đang thêm…" : "Thêm"}
        </Button>
      </form>
      <WatchNotice notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}

function PageBar({ showStatus, children }: { showStatus: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="m-0 w-full text-lg font-semibold sm:w-auto">Danh sách theo dõi</h1>
      {showStatus && <StatusPill />}
      {children}
    </div>
  );
}

export function WatchlistBarLoading() {
  return <PageBar showStatus />;
}

export function WatchlistView({ data }: { data: Watchlist }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => startTransition(() => router.refresh());
  const full = data.limit != null && data.count >= data.limit;
  const quota = data.limit == null ? `${fmtInt(data.count)} mã` : `${fmtInt(data.count)}/${fmtInt(data.limit)} mã`;

  async function remove(symbol: string) {
    setBusy(symbol);
    setError(null);
    try {
      await removeWatch(symbol);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) setError(err instanceof ApiError ? err.message : "Không xóa được. Thử lại sau.");
    } finally {
      setBusy(null);
      refresh();
    }
  }

  const changed = data.rows.filter((r) => r.changes?.length).length;
  return (
    <>
      <SetStatus kind="ok" text={data.rows.length === 0 ? "Chưa có mã" : data.as_of ? `Dữ liệu đến ${fmtDate(data.as_of)}` : "Không tải được dữ liệu"} />
      <PageBar showStatus={data.rows.length > 0}>
        <span className={cx("text-[13px]", full ? "text-event" : "text-muted")}>{quota}</span>
        <div className="max-sm:w-full sm:ml-auto"><AddForm full={full} onAdded={refresh} /></div>
      </PageBar>
      <Banner notices={data.notices} warnings={[]} />
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      {data.rows.length === 0 ? (
        <Card className="items-center gap-3 py-16 text-center">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true" className="text-faint">
            <polygon points="12 3 14.8 8.9 21 9.6 16.4 13.9 17.6 20.1 12 17 6.4 20.1 7.6 13.9 3 9.6 9.2 8.9" />
          </svg>
          <h2 className="m-0 text-lg font-semibold">Chưa theo dõi mã nào</h2>
          <p className="m-0 max-w-[480px] text-fg-2">
            Nhập mã ở ô phía trên, hoặc bấm Theo dõi ở trang cổ phiếu và trang Lọc cổ phiếu. Mỗi mã hiện giá, giai đoạn, pha,
            mức gần nhất và thay đổi ở phiên cuối; không cần số lượng hay giá vốn.
          </p>
        </Card>
      ) : (
        <main className="flex flex-col gap-4 sm:gap-5">
          <section aria-labelledby="watch-h" className="flex flex-col gap-3 overflow-hidden sm:gap-0 sm:rounded-xl sm:border sm:border-line sm:bg-surface">
            <h2 id="watch-h" className="m-0 text-sm font-semibold sm:px-5 sm:pt-4 sm:pb-3">
              Các mã theo dõi
              {changed > 0 && <span className="ml-2 font-normal text-muted">{changed} mã có thay đổi ở phiên cuối, xếp trước</span>}
            </h2>
            <WatchTable rows={data.rows} busy={busy} onRemove={remove} />
            <WatchCards rows={data.rows} busy={busy} onRemove={remove} />
            <p className="m-0 text-xs text-faint sm:px-5 sm:pt-3 sm:pb-3.5">Danh sách chỉ mô tả trạng thái theo phân tích Wyckoff, không xếp hạng và không phải khuyến nghị mua bán.</p>
          </section>
        </main>
      )}
    </>
  );
}
