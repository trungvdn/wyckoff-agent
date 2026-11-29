"use client";

// Nút Danh mục trên thanh Bảng giá (#85, docs/paper-trading.md#danh-mục-bảng-giá): bấm để mở danh sách danh mục của người
// dùng, Nắm giữ (hệ thống tạo từ vị thế của tài khoản đang xem, khóa: không đổi tên, xóa, thêm bớt mã) luôn đứng đầu.
// Người dùng tạo danh mục bằng nút + (nhập tên), bấm bút chì để đổi tên và thêm, bớt mã. Chọn một danh mục thì bảng lọc
// theo các mã trong đó. Mọi con số (giới hạn, số mã) do API trả; giao diện chỉ hiển thị.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Folder, ListPlus, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { cx } from "@/components/ui/Card";
import {
  addPaperListSymbol, createPaperList, deletePaperList, getPaperLists, getSymbols, removePaperListSymbol, renamePaperList,
} from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { searchSymbols } from "@/lib/symbolSearch";
import type { PaperBoardList, PaperBoardLists, SymbolItem } from "@/lib/types";

const INPUT = "h-9 w-full rounded-md border border-line-strong bg-sunken px-2.5 text-sm text-fg placeholder:text-faint focus:border-pos focus:outline-none";
// Cụm nút sửa, xóa của dòng: ẩn tới khi rê chuột hoặc focus vào dòng; màn cảm ứng không có hover nên luôn hiện.
const ROW_ACTIONS = "absolute top-1/2 right-0.5 flex -translate-y-1/2 items-center rounded-md bg-sunken opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100";
const ICON_BTN = "inline-flex size-8 pointer-coarse:size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-fg focus-visible:outline-2 focus-visible:outline-pos";

type Props = {
  account: string | null;
  /** Mã danh mục đang lọc bảng (`held` hoặc số), null khi bảng đang ở nhóm khác. */
  activeId: string | null;
  onSelect: (list: { id: string; name: string }) => void;
  /** Danh mục đang xem vừa đổi tên, thêm bớt mã hoặc bị xóa (`list` null): bảng tải lại. */
  onChanged: (id: string, list: PaperBoardList | null) => void;
  /** Nút "Thêm cổ phiếu" ở bảng trống: mở hộp ở màn thêm mã của danh mục `id` (`n` đổi mỗi lần bấm). */
  openFor?: { id: string; n: number } | null;
};

export function BoardLists({ account, activeId, onSelect, onChanged, openFor = null }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PaperBoardLists | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [rename, setRename] = useState("");
  const [adding, setAdding] = useState(false);       // đang mở ô tìm để thêm mã
  const [renaming, setRenaming] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [rowRenameId, setRowRenameId] = useState<string | null>(null);   // đang sửa tên ngay trên dòng danh sách
  const [rowName, setRowName] = useState("");
  const [symbols, setSymbols] = useState<SymbolItem[]>([]);
  const [query, setQuery] = useState("");

  const lists = data?.lists ?? [];
  const limits = data?.limits;
  const active = lists.find((l) => l.id === activeId);
  const editing = lists.find((l) => l.id === editId && !l.locked) ?? null;

  // Bảng trống bấm "Thêm cổ phiếu": mở hộp ở màn thêm mã (điều chỉnh state ngay lúc vẽ, không qua effect)
  const [seenOpenN, setSeenOpenN] = useState(openFor?.n ?? 0);
  if (openFor && openFor.n !== seenOpenN) {
    setSeenOpenN(openFor.n);
    setOpen(true);
    setEditId(openFor.id);
    setAdding(true);
    setConfirmId(null);
  }

  useEffect(() => {
    const ctl = new AbortController();
    getPaperLists(account, ctl.signal)
      .then((d) => { setData(d); setError(null); })
      .catch((err: unknown) => { if (!ctl.signal.aborted) setError(err instanceof Error ? err.message : "Không tải được danh mục."); });
    return () => ctl.abort();
  }, [open, account]);

  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setConfirmId(null); setRowRenameId(null); setCreating(false); setName(""); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  // Đang hỏi "Xóa?": bấm ra ngoài dòng đó thì hủy
  useEffect(() => {
    if (!confirmId) return;
    const onDown = (e: PointerEvent) => { if (!(e.target as Element).closest("[data-confirm]")) setConfirmId(null); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [confirmId]);

  useEffect(() => {
    if (!editId || symbols.length) return;
    const ctl = new AbortController();
    getSymbols(ctl.signal).then((r) => setSymbols(r.symbols)).catch(() => { /* ô tìm không có gợi ý */ });
    return () => ctl.abort();
  }, [editId, symbols.length]);

  const hits = useMemo(() => {
    const taken = new Set(editing?.symbols ?? []);
    return searchSymbols(symbols, query, 12).filter((s) => !taken.has(s.symbol)).slice(0, 6);
  }, [symbols, query, editing]);

  const replace = (l: PaperBoardList) =>
    setData((d) => (d ? { ...d, lists: d.lists.map((x) => (x.id === l.id ? l : x)) } : d));

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await task(); } catch (err) { setError(err instanceof Error ? err.message : "Không thực hiện được."); } finally { setBusy(false); }
  }

  const create = () => run(async () => {
    const l = await createPaperList(name);
    setData((d) => (d ? { ...d, lists: [...d.lists, l] } : d));
    setName("");
    setCreating(false);
    setEditId(l.id);       // mở luôn ô tìm mã cho danh mục vừa tạo
    setAdding(true);
  });
  const saveName = () => editing && rename.trim() && rename.trim() !== editing.name && run(async () => {
    const l = await renamePaperList(editing.id, rename);
    replace(l);
    setRename(l.name);
    if (l.id === activeId) onChanged(l.id, l);
  });
  const saveRowName = (l: PaperBoardList) => {
    const next = rowName.trim();
    if (!next || next === l.name) { setRowRenameId(null); return; }
    run(async () => {
      const u = await renamePaperList(l.id, next);
      replace(u);
      setRowRenameId(null);
      if (u.id === activeId) onChanged(u.id, u);
    });
  };
  const addSymbol =(symbol: string) => editing && run(async () => {
    const l = await addPaperListSymbol(editing.id, symbol);
    replace(l);
    setQuery("");
    if (l.id === activeId) onChanged(l.id, l);
  });
  const removeSymbol = (symbol: string) => editing && run(async () => {
    const l = await removePaperListSymbol(editing.id, symbol);
    replace(l);
    if (l.id === activeId) onChanged(l.id, l);
  });
  const remove = (id: string) => run(async () => {
    await deletePaperList(id);
    setData((d) => (d ? { ...d, lists: d.lists.filter((x) => x.id !== id) } : d));
    setConfirmId(null);
    if (id === activeId) onChanged(id, null);
  });

  const full = limits ? lists.filter((l) => !l.locked).length >= limits.lists : false;

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-pressed={activeId != null} onClick={() => setOpen((o) => !o)}
        className={cx("inline-flex h-10 max-w-[14rem] cursor-pointer items-center gap-1.5 rounded-md border px-3 text-[13px] transition-colors sm:h-8",
          activeId != null ? "border-pos bg-pos-soft font-semibold text-pos-hover" : "border-line-strong text-fg-2 hover:border-muted")}>
        <span className="truncate">{active?.name ?? "Danh mục"}</span>
        {active && <span className="shrink-0 font-mono text-xs opacity-80">({fmtInt(active.count)})</span>}
        <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="dialog" aria-label="Danh mục" className="absolute top-full left-0 z-40 mt-1.5 w-56 max-w-[85vw] max-sm:fixed max-sm:inset-x-3 max-sm:top-auto max-sm:w-auto max-sm:max-w-none rounded-lg border border-line-strong bg-raised p-1.5 shadow-lg">
          <p role="alert" className={cx("m-0 mb-1 min-h-4 px-1 text-xs text-neg", !error && "invisible")}>{error ?? " "}</p>
          {editing ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Quay lại danh sách" onClick={() => { setEditId(null); setAdding(false); setRenaming(false); setQuery(""); }} className={ICON_BTN}>
                  <ArrowLeft aria-hidden="true" className="size-4" />
                </button>
                {renaming ? (
                  <input aria-label="Tên danh mục" autoFocus value={rename} maxLength={limits?.name} onChange={(e) => setRename(e.target.value)}
                    onBlur={() => { saveName(); setRenaming(false); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={INPUT} />
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg" title={editing.name}>{editing.name}</span>
                    <button type="button" aria-label="Đổi tên danh mục" onClick={() => { setRename(editing.name); setRenaming(true); }} className={ICON_BTN}>
                      <Pencil aria-hidden="true" className="size-4" />
                    </button>
                  </>
                )}
              </div>
              <button type="button" aria-expanded={adding} disabled={editing.count >= (limits?.symbols ?? Infinity)} onClick={() => setAdding((a) => !a)}
                className={cx("flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  adding ? "border-pos bg-pos-soft text-pos-hover" : "border-line-strong text-fg hover:border-muted")}>
                <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
                Thêm cổ phiếu
              </button>
              {adding && (
                <div className="flex flex-col gap-1">
                  <input aria-label="Tìm cổ phiếu để thêm" autoFocus placeholder="Gõ mã hoặc tên công ty" value={query} onChange={(e) => setQuery(e.target.value)} className={INPUT} />
                  <ul className="m-0 flex min-h-[6.5rem] list-none flex-col gap-0.5 p-0">
                    {hits.map((s) => (
                      <li key={s.symbol}>
                        <button type="button" disabled={busy} onClick={() => addSymbol(s.symbol)}
                          className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-sunken">
                          <span className="font-semibold text-fg">{s.symbol}</span>
                          <span className="min-w-0 flex-1 truncate text-xs text-muted">{s.alias ?? s.name}</span>
                          <Plus aria-hidden="true" className="size-4 shrink-0 text-pos" />
                        </button>
                      </li>
                    ))}
                    {hits.length === 0 && <li className="px-2 py-1 text-xs text-muted">{query.trim() ? "Không thấy mã nào (chỉ mã có trong bảng giá)." : "Bấm một mã trong kết quả để thêm vào danh mục."}</li>}
                  </ul>
                </div>
              )}
              <p className="m-0 px-1 text-xs text-muted">
                {fmtInt(editing.count)}{limits ? `/${fmtInt(limits.symbols)}` : ""} mã trong danh mục
              </p>
              <ul className="m-0 flex max-h-40 list-none flex-wrap gap-1.5 overflow-auto p-0">
                {editing.symbols.length === 0 && <li className="text-xs text-muted">Chưa có mã nào.</li>}
                {editing.symbols.map((s) => (
                  <li key={s} className="inline-flex items-center gap-0.5 rounded-md border border-line-strong bg-sunken py-0.5 pr-0.5 pl-2 text-xs font-semibold text-fg">
                    {s}
                    <button type="button" aria-label={`Bỏ ${s} khỏi danh mục`} disabled={busy} onClick={() => removeSymbol(s)}
                      className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted hover:text-neg">
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <ul className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-auto p-0">
                {lists.map((l) => {
                  const isActive = l.id === activeId;
                  return (
                    <li key={l.id} data-confirm={confirmId === l.id ? "" : undefined} className="group relative flex items-center rounded-md hover:bg-sunken">
                      {rowRenameId === l.id ? (
                        <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={(e) => { e.preventDefault(); saveRowName(l); }}>
                          <input aria-label={`Tên danh mục ${l.name}`} autoFocus value={rowName} maxLength={limits?.name} onChange={(e) => setRowName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setRowRenameId(null); } }} className={INPUT} />
                          <button type="submit" aria-label="Lưu tên" disabled={busy || !rowName.trim()} className={cx(ICON_BTN, "text-pos hover:text-pos-hover disabled:opacity-50")}>
                            <Check aria-hidden="true" className="size-4" />
                          </button>
                          <button type="button" aria-label="Hủy sửa tên" onClick={() => setRowRenameId(null)} className={ICON_BTN}><X aria-hidden="true" className="size-4" /></button>
                        </form>
                      ) : (
                        <>
                          <button type="button" aria-pressed={isActive} onClick={() => { onSelect({ id: l.id, name: l.name }); setOpen(false); }}
                            className={cx("flex h-9 pointer-coarse:h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-sm",
                              isActive ? "bg-pos-soft font-semibold text-pos-hover" : "text-fg")}>
                            <span className="flex size-4 shrink-0 items-center justify-center">{isActive ? <Check aria-hidden="true" className="size-4" strokeWidth={2.5} /> : <Folder aria-hidden="true" className="size-4 text-faint" />}</span>
                            <span className="truncate">{l.name}</span>
                            {l.locked && <Lock aria-label="Danh mục hệ thống, không sửa được" className="size-3.5 shrink-0 text-faint" />}
                            <span className="shrink-0 rounded-md bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-muted">{fmtInt(l.count)}</span>
                          </button>
                          {!l.locked && (confirmId === l.id ? (
                            <button type="button" disabled={busy} onClick={() => remove(l.id)} className="absolute top-1/2 right-0.5 h-8 -translate-y-1/2 pointer-coarse:h-10 shrink-0 cursor-pointer rounded-md bg-neg px-2.5 text-xs font-semibold text-on-pos hover:opacity-90 disabled:opacity-50">Xóa?</button>
                          ) : (
                            <div className={ROW_ACTIONS}>
                              <button type="button" aria-label={`Đổi tên danh mục ${l.name}`} onClick={() => { setRowRenameId(l.id); setRowName(l.name); setConfirmId(null); setError(null); }} className={ICON_BTN}>
                                <Pencil aria-hidden="true" className="size-4" />
                              </button>
                              <button type="button" aria-label={`Thêm, bớt mã của danh mục ${l.name}`} onClick={() => { setEditId(l.id); setAdding(false); setError(null); }} className={ICON_BTN}>
                                <ListPlus aria-hidden="true" className="size-4" />
                              </button>
                              <button type="button" aria-label={`Xóa danh mục ${l.name}`} onClick={() => setConfirmId(l.id)} className={ICON_BTN}>
                                <Trash2 aria-hidden="true" className="size-4" />
                              </button>
                            </div>
                          ))}
                        </>
                      )}
                    </li>
                  );
                })}
                {!data && !error && <li className="px-2 py-2 text-xs text-muted">Đang tải…</li>}
              </ul>
              <div className="border-t border-line pt-1.5">
                {creating ? (
                  <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create(); }}>
                    <input aria-label="Tên danh mục mới" autoFocus placeholder="Tên danh mục (VD: Ngân hàng, Thép)..." value={name} maxLength={limits?.name}
                      onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setCreating(false); setName(""); } }} className={INPUT} />
                    <button type="submit" aria-label="Tạo danh mục" disabled={busy || !name.trim()} className={cx(ICON_BTN, "bg-pos-soft text-pos-hover disabled:opacity-50")}>
                      <Check aria-hidden="true" className="size-4" strokeWidth={2.5} />
                    </button>
                  </form>
                ) : (
                  <button type="button" disabled={!data || full} onClick={() => { setCreating(true); setError(null); }}
                    className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm text-fg-2 transition-colors hover:bg-sunken hover:text-fg disabled:cursor-not-allowed disabled:opacity-50">
                    <Plus aria-hidden="true" className="size-4" />
                    {full ? `Đã đủ ${fmtInt(limits?.lists ?? 0)} danh mục` : "Tạo danh mục mới"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
