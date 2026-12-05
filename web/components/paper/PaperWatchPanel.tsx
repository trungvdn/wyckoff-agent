"use client";

// Cột Danh mục bên trái tab Đặt lệnh (05/12/2026): lưới 2 cột nút nhóm như thanh lọc của Bảng giá (VN30, HNX30, Theo dõi, Nắm
// giữ, rồi các danh mục tự tạo ở Bảng giá), mỗi nhóm một màu nhận diện (token `list-*` trong globals.css) ở chấm màu, nút
// đang chọn và vạch đầu danh sách. Bấm một nhóm thì xổ ra bảng gọn Mã, Giá, +/- %, KL lấy từ /api/paper/board (cùng số
// với Bảng giá, giá bảng điện `25.45`, màu theo `price_state` của API); bấm lại nhóm đang mở thì thu gọn. Bấm một mã thì
// chọn mã đó cho biểu đồ và khung Mua / Bán. Nhóm đang mở tự tải lại 30 giây một lần khi trang đang hiện.
import { Star } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getPaperBoard, getPaperLists, getWatchedSymbols } from "@/lib/api";
import { fmtBoardPrice, fmtBoardVolume, fmtInt, fmtPct2 } from "@/lib/format";
import type { PaperBoardRow } from "@/lib/types";
import { PRICE_STATE_CLS } from "./labels";

const REFRESH_MS = 30_000;

type Tone = "vn30" | "hnx30" | "watch" | "held" | "own";
/** Class tĩnh theo màu nhóm (Tailwind cần tên class đầy đủ): chấm màu, nút đang chọn, vạch đầu danh sách */
const TONE: Record<Tone, { dot: string; on: string; bar: string }> = {
  vn30: { dot: "bg-list-vn30", on: "bg-list-vn30/15 text-list-vn30 ring-list-vn30/50", bar: "border-l-list-vn30" },
  hnx30: { dot: "bg-list-hnx30", on: "bg-list-hnx30/15 text-list-hnx30 ring-list-hnx30/50", bar: "border-l-list-hnx30" },
  watch: { dot: "bg-list-watch", on: "bg-list-watch/15 text-list-watch ring-list-watch/50", bar: "border-l-list-watch" },
  held: { dot: "bg-list-held", on: "bg-list-held/15 text-list-held ring-list-held/50", bar: "border-l-list-held" },
  own: { dot: "bg-list-own", on: "bg-list-own/15 text-list-own ring-list-own/50", bar: "border-l-list-own" },
};

/** Một nhóm của cột: `vn30`, `hnx30`, `watch` (Theo dõi), `held` (Nắm giữ) hoặc danh mục tự tạo (`list:<id>`). */
interface Group { key: string; label: string; tone: Tone }

const FIXED: Group[] = [
  { key: "vn30", label: "VN30", tone: "vn30" },
  { key: "hnx30", label: "HNX30", tone: "hnx30" },
  { key: "watch", label: "Theo dõi", tone: "watch" },
  { key: "held", label: "Nắm giữ", tone: "held" },
];

function loadRows(key: string, account: string | null, signal: AbortSignal): Promise<PaperBoardRow[]> {
  if (key === "vn30" || key === "hnx30" || key === "held") return getPaperBoard(key, account, signal).then((b) => b.rows);
  if (key === "watch") {
    return Promise.all([getPaperBoard("all", account, signal), getWatchedSymbols(signal)])
      .then(([b, w]) => { const s = new Set(w.symbols); return b.rows.filter((r) => s.has(r.symbol)); });
  }
  return getPaperBoard("list", account, signal, key.slice(5)).then((b) => b.rows);
}

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

export function PaperWatchPanel({ account, symbol, onPick }: { account: string | null; symbol: string; onPick: (s: string) => void }) {
  const [groups, setGroups] = useState<Group[]>(FIXED);
  useEffect(() => {
    const ctl = new AbortController();
    // Danh mục tự tạo ở Bảng giá (Nắm giữ là danh mục khóa của hệ thống, đã có nút riêng)
    getPaperLists(account, ctl.signal).then((r) => {
      setGroups([...FIXED, ...r.lists.filter((l) => !l.locked).map((l) => ({ key: `list:${l.id}`, label: l.name, tone: "own" as const }))]);
    }).catch(() => { /* chơi thử hoặc lỗi mạng: chỉ còn các nhóm cố định */ });
    return () => ctl.abort();
  }, [account]);

  const [open, setOpen] = useState<string | null>("vn30");
  const [rows, setRows] = useState<{ key: string; rows: PaperBoardRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const ctl = new AbortController();
    const load = () => loadRows(open, account, ctl.signal)
      .then((r) => { setRows({ key: open, rows: r }); setError(null); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Không tải được danh mục."); });
    load();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
    return () => { ctl.abort(); window.clearInterval(id); };
  }, [open, account]);

  const current = groups.find((g) => g.key === open) ?? null;
  const shown = current && rows?.key === current.key ? rows.rows : null;
  return (
    <section aria-labelledby="paper-watch-h" className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <h2 id="paper-watch-h" className="m-0 px-3 pt-3 text-xs font-semibold tracking-wide text-muted uppercase">Danh mục</h2>
      <div role="group" aria-label="Chọn nhóm cổ phiếu" className="grid grid-cols-2 gap-1.5 p-3">
        {groups.map((g) => {
          const on = open === g.key;
          return (
            <button key={g.key} type="button" aria-pressed={on} onClick={() => setOpen(on ? null : g.key)}
              className={cx("inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12px] whitespace-nowrap ring-1 transition-colors ring-inset focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-pos",
                on ? cx(TONE[g.tone].on, "font-semibold") : "font-medium text-muted ring-line hover:text-fg hover:ring-line-strong")}>
              {g.key === "watch"
                ? <Star aria-hidden="true" className={cx("size-3 shrink-0", on ? "fill-current" : "text-list-watch")} />
                : <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", TONE[g.tone].dot)} />}
              <span className="truncate">{g.label}</span>
            </button>
          );
        })}
      </div>
      {current && (
        <div className="flex min-h-0 flex-col border-t border-line">
          {/* Vạch màu của nhóm đang mở: biết ngay đang xem danh sách nào */}
          <p className={cx("m-0 flex items-center justify-between gap-2 border-l-[3px] bg-sunken px-3 py-2 text-xs", TONE[current.tone].bar)}>
            <span className="truncate font-semibold text-fg">{current.label}</span>
            <span className="shrink-0 text-muted">{shown ? `${fmtInt(shown.length)} mã` : ""}</span>
          </p>
          <div className="max-h-[calc(100dvh-20rem)] min-h-40 overflow-y-auto [scrollbar-width:thin]">
            {error && !shown ? <p role="alert" className="m-0 px-3 py-3 text-xs text-neg">{error}</p>
              : !shown ? <p className="m-0 px-3 py-3 text-xs text-muted">Đang tải…</p>
                : shown.length === 0 ? <p className="m-0 px-3 py-3 text-xs text-muted">{current.key === "watch" ? "Chưa theo dõi mã nào. Bấm ngôi sao ở Bảng giá để thêm." : "Chưa có mã nào."}</p>
                  : (
                    <table className="w-full border-collapse font-mono text-xs tabular-nums">
                      <thead className="sticky top-0 bg-surface font-sans text-[11px] text-muted">
                        <tr>
                          <th scope="col" className="py-1.5 pl-3 text-left font-medium">Mã</th>
                          <th scope="col" className="px-1 py-1.5 text-right font-medium">Giá</th>
                          <th scope="col" className="px-1 py-1.5 text-right font-medium">+/- %</th>
                          <th scope="col" className="py-1.5 pr-3 text-right font-medium">KL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((r) => {
                          const cls = r.price_state ? PRICE_STATE_CLS[r.price_state] : "text-fg";
                          const sel = r.symbol === symbol;
                          return (
                            <tr key={r.symbol} onClick={() => onPick(r.symbol)} aria-selected={sel}
                              className={cx("cursor-pointer border-t border-line/60 transition-colors hover:bg-raised", sel && "bg-pos-soft")}>
                              <td className="py-1.5 pl-3">
                                {/* Nút thật cho bàn phím; cả dòng bấm được bằng chuột */}
                                <button type="button" onClick={(e) => { e.stopPropagation(); onPick(r.symbol); }}
                                  title={r.name ?? undefined}
                                  className={cx("cursor-pointer font-sans font-semibold focus-visible:outline-2 focus-visible:outline-pos", sel ? "text-pos" : cls)}>
                                  {r.symbol}
                                </button>
                              </td>
                              <td className={cx("px-1 py-1.5 text-right", cls)}>{fmtBoardPrice(r.price)}</td>
                              <td className={cx("px-1 py-1.5 text-right", tone(r.change_pct))}>{r.change_pct == null ? "—" : fmtPct2(r.change_pct)}</td>
                              <td className="py-1.5 pr-3 text-right text-fg-2">{fmtBoardVolume(r.volume)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
          </div>
        </div>
      )}
    </section>
  );
}
