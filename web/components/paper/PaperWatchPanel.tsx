"use client";

// Cột Danh mục bên trái tab Đặt lệnh (05/12/2026): lưới 2 cột nút nhóm như thanh lọc của Bảng giá (VN30, HNX30, Theo dõi, Nắm
// giữ, rồi các danh mục tự tạo ở Bảng giá), mỗi nhóm một màu nhận diện (token `list-*` trong globals.css) ở chấm màu, nút
// đang chọn và vạch đầu danh sách. Bấm một nhóm thì xổ ra bảng gọn Mã, Giá, +/- %, KL lấy từ /api/paper/board (cùng số
// với Bảng giá, giá bảng điện `25.45`, màu theo `price_state` của API); bấm lại nhóm đang mở thì thu gọn. Bấm một mã thì
// chọn mã đó cho biểu đồ và khung Mua / Bán. Nhóm đang mở tự tải lại 30 giây một lần khi trang đang hiện. Cột chỉ có từ 1360px
// (PaperTradeCard) nên màn hẹp hơn không gọi API; tab Đặt lệnh đang ẩn (`active` false) thì tạm dừng, quay lại mà số chưa quá
// 30 giây thì dùng tiếp.
import { Check, ChevronDown, ChevronUp, Star } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { getPaperBoard, getPaperLists, getWatchedSymbols } from "@/lib/api";
import { fmtBoardPrice, fmtBoardVolume, fmtInt, fmtPct2 } from "@/lib/format";
import type { PaperBoardRow } from "@/lib/types";
import { PRICE_STATE_CLS } from "./labels";

const REFRESH_MS = 30_000;

type Tone = "vn30" | "hnx30" | "watch" | "held" | "own";
/** Class tĩnh theo màu nhóm (Tailwind cần tên class đầy đủ): chấm màu, nút đang chọn, vạch đầu danh sách */
const TONE: Record<Tone, { dot: string; on: string; bar: string; line: string }> = {
  vn30: { dot: "bg-list-vn30", on: "bg-list-vn30/15 text-list-vn30 ring-list-vn30/50", bar: "border-l-list-vn30", line: "border-b-list-vn30" },
  hnx30: { dot: "bg-list-hnx30", on: "bg-list-hnx30/15 text-list-hnx30 ring-list-hnx30/50", bar: "border-l-list-hnx30", line: "border-b-list-hnx30" },
  watch: { dot: "bg-list-watch", on: "bg-list-watch/15 text-list-watch ring-list-watch/50", bar: "border-l-list-watch", line: "border-b-list-watch" },
  held: { dot: "bg-list-held", on: "bg-list-held/15 text-list-held ring-list-held/50", bar: "border-l-list-held", line: "border-b-list-held" },
  own: { dot: "bg-list-own", on: "bg-list-own/15 text-list-own ring-list-own/50", bar: "border-l-list-own", line: "border-b-list-own" },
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

type SortKey = "symbol" | "price" | "change_pct" | "volume";

function GroupMark({ g, on }: { g: Group; on: boolean }) {
  return g.key === "watch"
    ? <Star aria-hidden="true" className={cx("size-3.5 shrink-0 text-list-watch", on && "fill-current")} />
    : <span aria-hidden="true" className={cx("size-2 shrink-0 rounded-full", TONE[g.tone].dot)} />;
}

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");

/** Cùng mốc với `min-[1360px]:block` của cột ở PaperTradeCard. */
const WIDE = "(min-width: 1360px)";
function subscribeWide(f: () => void) {
  const q = window.matchMedia(WIDE);
  q.addEventListener("change", f);
  return () => q.removeEventListener("change", f);
}
const wideSnapshot = () => window.matchMedia(WIDE).matches;

export const PaperWatchPanel = memo(function PaperWatchPanel({ account, symbol, onPick, active = true }: {
  account: string | null; symbol: string; onPick: (s: string) => void; active?: boolean;
}) {
  const wide = useSyncExternalStore(subscribeWide, wideSnapshot, () => false);
  const [groups, setGroups] = useState<Group[]>(FIXED);
  useEffect(() => {
    if (!wide) return;
    const ctl = new AbortController();
    // Danh mục tự tạo ở Bảng giá (Nắm giữ là danh mục khóa của hệ thống, đã có nút riêng)
    getPaperLists(account, ctl.signal).then((r) => {
      setGroups([...FIXED, ...r.lists.filter((l) => !l.locked).map((l) => ({ key: `list:${l.id}`, label: l.name, tone: "own" as const }))]);
    }).catch(() => { /* chơi thử hoặc lỗi mạng: chỉ còn các nhóm cố định */ });
    return () => ctl.abort();
  }, [account, wide]);

  const [open, setOpen] = useState<string | null>("vn30");
  const [rows, setRows] = useState<{ key: string; rows: PaperBoardRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadedAt = useRef({ key: "", at: 0 });
  const live = wide && active;
  useEffect(() => {
    if (!open || !live) return;
    const ctl = new AbortController();
    const key = `${account ?? ""}|${open}`;
    const load = () => loadRows(open, account, ctl.signal)
      .then((r) => { loadedAt.current = { key, at: Date.now() }; setRows({ key: open, rows: r }); setError(null); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Không tải được danh mục."); });
    // Số của đúng nhóm này còn mới (vừa sang tab khác rồi quay lại): đợi hết 30 giây rồi mới tải, không gọi lại ngay
    const age = loadedAt.current.key === key ? Date.now() - loadedAt.current.at : Infinity;
    if (age >= REFRESH_MS) load();
    let id = 0;
    const next = (ms: number) => {
      id = window.setTimeout(() => { if (document.visibilityState === "visible") load(); next(REFRESH_MS); }, ms);
    };
    next(age >= REFRESH_MS ? REFRESH_MS : REFRESH_MS - age);
    return () => { ctl.abort(); window.clearTimeout(id); };
  }, [open, account, live]);

  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    const onDown = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [menu]);

  const current = groups.find((g) => g.key === open) ?? null;
  const shown = current && rows?.key === current.key ? rows.rows : null;
  // Sắp xếp ở trình duyệt, chỉ đổi thứ tự hiển thị; chưa chọn cột thì giữ thứ tự của API
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const sorted = useMemo(() => {
    if (!shown || !sort) return shown;
    const dir = sort.desc ? -1 : 1;
    return [...shown].sort((a, b) => {
      if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
      const x = a[sort.key] ?? -Infinity;
      const y = b[sort.key] ?? -Infinity;
      return (x === y ? a.symbol.localeCompare(b.symbol) : x < y ? -1 : 1) * dir;
    });
  }, [shown, sort]);
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, desc: key !== "symbol" } : s.desc === (key !== "symbol") ? { key, desc: !s.desc } : null));
  const th = (key: SortKey, label: string, cls: string) => (
    <th scope="col" aria-sort={sort?.key === key ? (sort.desc ? "descending" : "ascending") : "none"} className={cx("py-2 font-medium", cls)}>
      <button type="button" onClick={() => toggleSort(key)}
        className={cx("relative inline-flex cursor-pointer items-center uppercase tracking-wide before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", sort?.key === key && "text-fg")}>
        {label}
        {/* Mũi tên nằm ngoài dòng chữ để mép tiêu đề khớp mép số bên dưới */}
        <span aria-hidden="true" className={cx("absolute left-full ml-0.5 flex", sort?.key !== key && "invisible")}>
          {sort?.desc ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />}
        </span>
      </button>
    </th>
  );
  return (
    <section aria-labelledby="paper-watch-h" className="flex min-w-0 flex-col rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <h2 id="paper-watch-h" className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Danh mục</h2>
        <span className="font-mono text-xs text-muted tabular-nums">{sorted ? `${fmtInt(sorted.length)} mã` : ""}</span>
      </div>
      {/* Ô chọn danh mục dạng thanh sổ: mọi nhóm (kể cả Nắm giữ và danh mục tự tạo) đều thấy trong danh sách */}
      <div ref={menuRef} className="relative border-b border-line px-3 pb-3">
        <button type="button" aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu((m) => !m)}
          className={cx("flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border bg-sunken px-2.5 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-pos",
            menu ? "border-line-strong" : "border-line hover:border-line-strong")}>
          {current ? <GroupMark g={current} on /> : <span className="size-1.5 shrink-0 rounded-full bg-faint" />}
          <span className="min-w-0 flex-1 truncate font-semibold text-fg">{current?.label ?? "Chọn danh mục"}</span>
          <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-muted transition-transform", menu && "rotate-180")} />
        </button>
        {menu && (
          <ul role="listbox" aria-label="Danh sách danh mục" className="absolute inset-x-3 top-full z-30 m-0 mt-1 max-h-64 list-none overflow-y-auto rounded-lg border border-line-strong bg-raised p-1 shadow-lg [scrollbar-width:thin]">
            {groups.map((g) => {
              const on = open === g.key;
              return (
                <li key={g.key} role="option" aria-selected={on}>
                  <button type="button" onClick={() => { setOpen(g.key); setMenu(false); }}
                    className={cx("flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-sunken",
                      on ? "font-semibold text-fg" : "text-fg-2")}>
                    <GroupMark g={g} on={on} />
                    <span className="min-w-0 flex-1 truncate">{g.label}</span>
                    {on && <Check aria-hidden="true" className="size-4 shrink-0 text-pos" strokeWidth={2.5} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {current && (
        <div className="flex min-h-0 flex-col">
          <div className="max-h-[calc(100dvh-20rem)] min-h-40 overflow-y-auto [scrollbar-width:thin]">
            {error && !sorted ? <p role="alert" className="m-0 px-3 py-3 text-xs text-neg">{error}</p>
              : !sorted ? <p className="m-0 px-3 py-3 text-xs text-muted">Đang tải…</p>
                : sorted.length === 0 ? <p className="m-0 px-3 py-3 text-xs text-muted">{current.key === "watch" ? "Chưa theo dõi mã nào. Bấm ngôi sao ở Bảng giá để thêm." : "Chưa có mã nào."}</p>
                  : (
                    <table className="w-full border-collapse font-mono text-xs tabular-nums">
                      <thead className="sticky top-0 z-10 bg-surface font-sans text-xs text-muted shadow-[0_1px_0_var(--color-line)]">
                        <tr>
                          {th("symbol", "Mã", "pl-3 text-left")}
                          {th("price", "Giá", "px-1 text-right")}
                          {th("change_pct", "+/-%", "px-1 text-right")}
                          {th("volume", "KL", "pr-4 text-right")}
                        </tr>
                      </thead>
                      <tbody>
                        {sorted.map((r) => {
                          const cls = r.price_state ? PRICE_STATE_CLS[r.price_state] : "text-fg";
                          const sel = r.symbol === symbol;
                          return (
                            <tr key={r.symbol} onClick={() => onPick(r.symbol)} aria-selected={sel}
                              className={cx("cursor-pointer border-b border-line/50 transition-colors last:border-b-0 hover:bg-raised",
                                sel && "bg-pos-soft shadow-[inset_3px_0_0_var(--color-pos)] hover:bg-pos-soft")}>
                              <td className="py-[7px] pl-3">
                                {/* Nút thật cho bàn phím; cả dòng bấm được bằng chuột */}
                                <button type="button" onClick={(e) => { e.stopPropagation(); onPick(r.symbol); }}
                                  title={r.name ?? undefined}
                                  className={cx("cursor-pointer font-sans text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-pos", sel ? "text-pos" : cls)}>
                                  {r.symbol}
                                </button>
                              </td>
                              <td className={cx("px-1 py-[7px] text-right font-medium", cls)}>{fmtBoardPrice(r.price)}</td>
                              <td className="px-1 py-[7px] text-right">
                                <span className={cx("inline-block min-w-[3.9rem] rounded px-1 py-0.5 text-right bg-current/10", tone(r.change_pct))}>
                                  {r.change_pct == null ? "—" : fmtPct2(r.change_pct)}
                                </span>
                              </td>
                              <td className="py-[7px] pr-4 text-right text-fg-2">{fmtBoardVolume(r.volume)}</td>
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
});
