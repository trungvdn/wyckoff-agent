"use client";

// Hộp Quét tín hiệu (mockup Wyckoff Pro V4): lượt quét mới nhất của trang Lọc cổ phiếu (`GET /api/scan`), lọc theo mã, pha, sự kiện,
// khối lượng. Không xếp hạng; bộ lọc đầy đủ ở trang Lọc cổ phiếu.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { useWatched } from "@/components/watchlist/WatchButton";
import { ApiError, getScan } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2, fmtPrice, fmtRatio } from "@/lib/format";
import { SCREENER_HREF, symbolHref } from "@/lib/market";
import type { ScanData, ScanRow } from "@/lib/types";
import { dayTone } from "@/lib/dayTone";
import { PHASES, isPhase } from "@/lib/wyckoffPro";
import { ProDialog } from "./ProDialog";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

const lastEvent = (r: ScanRow) => r.events.reduce<ScanRow["events"][number] | null>((a, e) => (a === null || e.ago < a.ago ? e : a), null);
const SHOWN = 150;
const SLOW_MS = 4_000;      // tải lâu hơn chừng này thì nói rõ là vẫn đang tải

export function ScannerDialog({ onClose }: { onClose: () => void }) {
  const [result, setResult] = useState<{ nonce: number; data?: ScanData; error?: { message: string; plan: boolean } } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [slow, setSlow] = useState(-1);
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState(false);
  const [phase, setPhase] = useState("");
  const [kind, setKind] = useState("");
  const [volume, setVolume] = useState(0);
  const watched = useWatched();
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => { if (alive) setSlow(nonce); }, SLOW_MS);
    getScan().then((data) => { if (alive) setResult({ nonce, data }); }).catch((err: Error) => {
      if (alive) setResult({ nonce, error: { message: err.message, plan: err instanceof ApiError && err.code === PLAN_REQUIRED } });
    });
    return () => { alive = false; window.clearTimeout(timer); };
  }, [nonce]);
  const { data, error } = result?.nonce === nonce ? result : {};

  const all = useMemo(() => (data?.rows ?? []).map((r) => ({ r, e: lastEvent(r) })), [data]);
  const kinds = useMemo(() => [...new Set(all.flatMap(({ e }) => (e ? [e.kind] : [])))].sort(), [all]);
  const q = query.trim().toUpperCase();
  const rows = all.filter(({ r, e }) => r.symbol.includes(q) && (!mine || watched.symbols?.has(r.symbol)) && (!phase || r.phase === phase)
    && (!kind || e?.kind === kind) && (!volume || (r.vol_ratio ?? 0) >= volume));

  const filtered = !!q || mine || !!phase || !!kind || !!volume;
  const reset = () => { setQuery(""); setMine(false); setPhase(""); setKind(""); setVolume(0); };

  return (
    <ProDialog title="Quét tín hiệu" variant="table" onClose={onClose} foot={!error?.plan && (
      <>
        <span role="status" className="flex-1">{data?.as_of ? `${fmtInt(rows.length)} mã phù hợp${rows.length > SHOWN ? `, đang hiện ${fmtInt(SHOWN)} mã đầu` : ""}` : ""}</span>
        <Link href={SCREENER_HREF} className={css.link}>Lọc cổ phiếu đầy đủ</Link>
      </>
    )}
      sub={data?.as_of ? `${fmtInt(data.rows.length)} cổ phiếu · Phiên ${fmtDate(data.as_of)} · Bấm ★ để chỉnh Watchlist` : "Pha và sự kiện của mọi mã ở lượt quét gần nhất"}>
      {error?.plan ? <div><PlanRequired message={error.message} compact /></div> : (
        <>
          <div className={css.controls}>
            <label className={css.search} style={{ width: 170 }}><ProIcon name="search" className="flex-none" /><input data-autofocus value={query} onChange={(e) => setQuery(e.target.value)} type="search" maxLength={12} autoComplete="off" spellCheck={false} aria-label="Tìm mã" placeholder="Tìm mã" /></label>
            <select value={mine ? "1" : ""} onChange={(e) => setMine(e.target.value === "1")} aria-label="Phạm vi"><option value="">Toàn bộ</option><option value="1">Watchlist</option></select>
            <select value={phase} onChange={(e) => setPhase(e.target.value)} aria-label="Pha"><option value="">Tất cả pha</option>{PHASES.map((p) => <option key={p} value={p}>Pha {p}</option>)}</select>
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Sự kiện gần nhất"><option value="">Mọi sự kiện gần nhất</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select>
            <select value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Khối lượng"><option value={0}>Mọi khối lượng</option><option value={1}>KL ≥ TB20</option><option value={1.5}>KL ≥ 1,5× TB20</option></select>
          </div>
          {watched.notice && <p role="alert" className="mb-3 text-[13px] text-notice-warn">{watched.notice.text}</p>}
          {error ? (
            <p role="alert" className={css.blank}><span className="text-neg">Chưa tải được lượt quét: {error.message}</span> <button type="button" onClick={() => setNonce((n) => n + 1)} className={css.link}>Thử lại</button></p>
          ) : !data ? (
            <div aria-busy="true"><p role="status" className={cx(css.small, "m-0 mb-2 min-h-[18px]")}>{slow === nonce ? "Vẫn đang tải lượt quét, có thể mất thêm vài giây." : ""}</p><Skeleton className="h-[52vh]" /></div>
          ) : !data.as_of ? (
            <p className={css.blank}>Máy chủ chưa có lượt quét nào. Lượt quét chạy sau mỗi phiên giao dịch.</p>
          ) : (
            <div className={css.scroll} tabIndex={0} role="region" aria-label="Kết quả quét">
              <table className={css.table}>
                <thead><tr><th>Mã</th><th>Giá</th><th>Thay đổi</th><th>Pha</th><th>Sự kiện cuối</th><th>KL / TB20</th><th className={css.again}><span className="sr-only">Mở</span></th></tr></thead>
                <tbody>
                  {rows.slice(0, SHOWN).map(({ r, e }) => {
                    const on = watched.symbols?.has(r.symbol) ?? false;
                    return (
                      <tr key={r.symbol}>
                        <td>
                          <button type="button" disabled={!watched.symbols || watched.busy !== null} aria-pressed={on} aria-label={on ? `Bỏ theo dõi ${r.symbol}` : `Theo dõi ${r.symbol}`} onClick={() => void watched.toggle(r.symbol)} className={cx("-my-1 mr-1.5 size-10 rounded-md text-base hover:bg-raised", on ? css.gold : "text-muted")}>{on ? "★" : "☆"}</button>
                          <Link href={symbolHref(r.symbol, "1D")} scroll={false} onClick={onClose} className="hover:text-pro">{r.symbol}</Link>
                        </td>
                        <td>{fmtPrice(r.close)}</td>
                        <td className={dayTone(r.day_pct, r.day_state)}>{fmtPct2(r.day_pct)}</td>
                        <td title={r.phase_title}>{isPhase(r.phase) ? r.phase : "—"}</td>
                        <td>{e ? `${e.kind}${e.status === "confirmed" ? "" : "?"} · ${fmtDateShort(e.date)}` : "—"}</td>
                        <td>{r.vol_ratio == null ? "—" : `${fmtRatio(r.vol_ratio)}×`}</td>
                        <td className={css.again}><Link href={symbolHref(r.symbol, "1D")} scroll={false} onClick={onClose} className={css.link}>Biểu đồ <span aria-hidden="true">→</span></Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length && <p className="my-6 text-center">Không có mã phù hợp. {filtered && <button type="button" onClick={reset} className={css.link}>Xóa bộ lọc</button>}</p>}
            </div>
          )}
        </>
      )}
    </ProDialog>
  );
}
