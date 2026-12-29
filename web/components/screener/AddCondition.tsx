"use client";

// Hộp Thêm điều kiện: tìm theo tên (không cần dấu) hoặc chọn theo nhóm. Điều kiện chỉ có số ở một phần các mã thì ghi rõ,
// để biết trước là đặt khoảng sẽ loại những mã còn lại.
import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { fmtInt } from "@/lib/format";
import { FIELDS, FIELD_IDS, GROUP_LABELS, numValue, type CondId, type GroupId, type RangeId } from "@/lib/screener";
import { fieldLabel, smaText, type TextContext } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
/** Từ ngữ người dùng hay gõ mà nhãn không có */
const ALIASES: Partial<Record<CondId, string>> = {
  value20: "thanh khoan", cap: "von hoa quy mo", vol_ratio: "volume dot bien", sector: "nganh nghe linh vuc", exchange: "san giao dich hose hnx upcom",
  rs20: "suc manh tuong doi", rs60: "suc manh tuong doi", sma_fast_pct: "ma duong trung binh", sma_slow_pct: "ma duong trung binh", watched: "watchlist yeu thich",
  ltsr_state: "mau hinh ru bo dao chieu low volume test sell off",
};
/** Dưới tỷ lệ này thì ghi số mã có dữ liệu */
const FULL = 0.95;

export function AddCondition({ rows, used, text, onPick, onClose }: {
  rows: ScanRow[];
  used: ReadonlySet<CondId>;
  text: TextContext;
  onPick: (id: CondId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    // Máy cảm ứng: không focus ô tìm, để bàn phím ảo không che danh sách
    d.querySelector<HTMLElement>(window.matchMedia("(pointer: coarse)").matches ? "[data-close]" : "input")?.focus();
  }, []);

  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = FIELD_IDS.filter((id) => {
    const f = FIELDS[id];
    const hay = plain(`${fieldLabel(id, text)} ${f.short ?? ""} ${f.hint} ${GROUP_LABELS[f.group]} ${ALIASES[id] ?? ""}`);
    return words.every((w) => hay.includes(w));
  });
  const groups = (Object.keys(GROUP_LABELS) as GroupId[]).map((g) => ({ g, ids: found.filter((id) => FIELDS[id].group === g) })).filter((x) => x.ids.length);
  const free = found.filter((id) => !used.has(id));
  const pick = (id: CondId) => {
    onPick(id);
    ref.current?.close();
  };
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-auto h-[min(620px,calc(100dvh-32px))] w-[580px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-line-strong bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-black/50">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 pt-3 pr-3 pb-2 pl-4">
          <h2 id={titleId} className="m-0 mr-auto text-base font-semibold">Thêm điều kiện</h2>
          <button type="button" data-close aria-label="Đóng" onClick={() => ref.current?.close()} className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (words.length && free.length) pick(free[0]); }} className="relative border-b border-line px-4 pb-3">
          <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-7 size-4 text-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm điều kiện" placeholder="Ví dụ: ngành, SMA, khối lượng"
            className="h-10 w-full rounded-lg border border-field-line bg-sunken pr-3 pl-10 text-sm text-fg outline-none placeholder:text-faint focus:border-attn max-sm:text-base" />
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 scroll-thin">
          {groups.map(({ g, ids }) => (
            <section key={g}>
              <h3 className="mx-1.5 mt-3 mb-1 text-[12.5px] font-semibold text-muted">{GROUP_LABELS[g]}</h3>
              <div className="grid grid-cols-2 gap-0.5 max-sm:grid-cols-1">
                {ids.map((id) => {
                  const f = FIELDS[id];
                  const on = used.has(id);
                  const have = f.type === "range" ? rows.filter((r) => numValue(r, id as RangeId) != null).length : null;
                  return (
                    <button key={id} type="button" disabled={on} onClick={() => pick(id)}
                      className="cursor-pointer self-start rounded-lg px-2 py-1.5 text-left hover:enabled:bg-raised focus-visible:outline-2 focus-visible:outline-attn disabled:cursor-default disabled:opacity-50">
                      <span className="flex justify-between gap-2 text-[13px] font-medium text-fg">
                        {fieldLabel(id, text)}
                        <span className="flex-none text-xs font-normal text-faint tabular-nums">{on ? "đang dùng" : have != null && have < rows.length * FULL ? `${fmtInt(have)} mã có số` : ""}</span>
                      </span>
                      <span className="block text-xs leading-snug text-muted">{smaText(f.hint, text.sma)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {!groups.length && <p className="m-0 px-2 py-6 text-[13px] text-muted">Không có điều kiện nào khớp “{query.trim()}”. Thử tên khác, ví dụ “giá” hoặc “pha”.</p>}
        </div>
      </div>
    </dialog>
  );
}
