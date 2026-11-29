"use client";

// Ô tìm cổ phiếu theo mã hoặc tên công ty (#90). Danh sách tải một lần khi bấm vào ô, lọc ở trình duyệt
// (`lib/symbolSearch.ts`). Combobox ARIA: ↑/↓ chọn, Enter mở, Esc đóng.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getSymbols } from "@/lib/api";
import { searchSymbols } from "@/lib/symbolSearch";
import type { SymbolItem } from "@/lib/types";

let cached: Promise<SymbolItem[]> | null = null;
function loadSymbols(): Promise<SymbolItem[]> {
  cached ??= getSymbols().then((r) => r.symbols).catch((err: unknown) => {
    cached = null;          // lỗi mạng: lần bấm sau thử lại
    throw err;
  });
  return cached;
}

export function SymbolSearch({ onSelect, className, placeholder = "Mã hoặc tên công ty", viewed }: {
  onSelect: (symbol: string) => void;
  className?: string;
  placeholder?: string;
  /** Mã đã xem phân tích hôm nay (bản miễn phí, `analysis_today`): gắn nhãn "Đã xem" vì mở lại không tính thêm */
  viewed?: ReadonlySet<string>;
}) {
  const [items, setItems] = useState<SymbolItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  const results = useMemo(() => (items ? searchSymbols(items, query) : []), [items, query]);

  function prepare() {
    if (items) return;
    loadSymbols().then((x) => { setItems(x); setFailed(false); }).catch(() => setFailed(true));
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function choose(item: SymbolItem) {
    onSelect(item.symbol);
    setQuery("");
    setOpen(false);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (results.length) setActive((i) => (i + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = results[active] ?? results[0];
      if (item) choose(item);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const show = open && query.trim() !== "";
  return (
    <div ref={box} className={cx("relative w-full sm:max-w-xs", className)}>
      <input
        type="search"
        role="combobox"
        aria-label="Tìm cổ phiếu theo mã hoặc tên công ty"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && results[active] ? `${listId}-${results[active].symbol}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query}
        placeholder={placeholder}
        onFocus={() => { prepare(); setOpen(true); }}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onKeyDown={onKey}
        className="h-10 w-full rounded-lg border border-line-strong bg-sunken pr-3 pl-9 text-sm text-fg outline-none placeholder:text-faint focus:border-muted"
      />
      <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted">
        <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="m14 14 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {show && (
        <ul id={listId} role="listbox" aria-label="Kết quả tìm cổ phiếu"
          className="absolute top-11 right-0 left-0 z-30 sm:right-auto sm:w-[28rem] sm:max-w-[calc(100vw-2rem)] m-0 max-h-80 list-none overflow-y-auto rounded-lg border border-line-strong bg-raised p-1 shadow-lg">
          {failed ? (
            <li className="px-3 py-2 text-xs text-neg">Không tải được danh sách mã, bấm lại vào ô để thử lại.</li>
          ) : !items ? (
            <li className="px-3 py-2 text-xs text-muted">Đang tải danh sách mã…</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted">Không tìm thấy mã hoặc công ty này.</li>
          ) : results.map((item, i) => (
            <li
              key={item.symbol}
              id={`${listId}-${item.symbol}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onPointerDown={(e) => { e.preventDefault(); choose(item); }}
              className={cx("flex cursor-pointer items-baseline gap-2 rounded-md px-3 py-2 text-sm", i === active ? "bg-pos-soft" : "")}
            >
              <span className="w-12 flex-none font-mono font-semibold text-fg">{item.symbol}</span>
              <span className="w-12 flex-none text-xs text-muted">{item.exchange ?? ""}</span>
              <span className="min-w-0 text-fg-2">
                {item.name ?? "Chưa có tên công ty"}
                {item.alias && <span className="text-muted"> · {item.alias}</span>}
              </span>
              {viewed?.has(item.symbol) && <span className="ml-auto flex-none self-center rounded bg-raised px-1.5 py-0.5 text-2xs text-muted">Đã xem</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
