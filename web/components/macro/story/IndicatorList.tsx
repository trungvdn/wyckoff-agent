"use client";

// Danh sách chỉ số của tab Chỉ số, dùng chung hai trang Vĩ mô: tìm, ghim, và sửa thẻ Tổng quan ngay trong danh sách. Màn
// rộng là cột bên trái; màn hẹp là một ô chọn. Kỳ và số lấy từ thẻ API đã tính, ở đây chỉ định dạng.
import { Search, Star } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroPeriodShort } from "@/lib/macro";
import { labChange, labShort, labSide } from "@/lib/macroLab";
import { worldMatch } from "@/lib/macroWorld";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { MacroLayoutEditor } from "../MacroLayoutEditor";
import { dataStatus } from "../vn/parts";
import { LINK, linePath } from "./kit";

function Mini({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo;
  const pts = values.map((v, i): [number, number] => [1 + (i / (values.length - 1)) * 50, r ? 21 - ((v - lo) / r) * 18 : 12]);
  return <svg aria-hidden="true" width="52" height="24" className="shrink-0"><path d={linePath(pts)} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

type Props = {
  d: MacroOverview; all: MacroIndicator[]; selected: string; onSelect: (k: string) => void; wide: boolean; rid: string;
  pinned: string[]; onPin: (k: string) => void; pinBusy?: boolean;
  onLayout: (d: MacroOverview) => void; editing: boolean; onEditing: (v: boolean) => void;
};

export function IndicatorList({ d, all, selected, onSelect, wide, rid, pinned, onPin, pinBusy, onLayout, editing, onEditing }: Props) {
  const [q, setQ] = useState("");
  const lab = d.lab!;
  const by = new Map(all.map((c) => [c.key, c]));
  const rates = new Set(lab.rates);
  const name = (c: MacroIndicator) => lab.short[c.key] ?? c.name;
  const groups = lab.groups.map((g) => ({ name: g.name, items: g.keys.map((k) => by.get(k)).filter((c): c is MacroIndicator => !!c) }));
  const edit = (
    <button type="button" onClick={() => onEditing(true)} className={cx(LINK, "shrink-0 px-1")} title="Thêm, bỏ, sắp xếp chỉ số ở Tổng quan; lưu theo tài khoản">Tùy chỉnh</button>
  );
  const late = (c: MacroIndicator) => dataStatus(c)?.tone === "warn";

  if (!wide) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <MacroLayoutEditor data={d} onLayout={onLayout} editing={editing} onEditing={onEditing} hideHeader>
          <div className="flex items-end gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] text-muted">
              <span className="sr-only">Chỉ số</span>
              <select id={`${rid}-row-select`} value={selected} onChange={(e) => onSelect(e.target.value)}
                className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-macro">
                {groups.map((g) => (
                  <optgroup key={g.name} label={g.name}>
                    {g.items.map((c) => <option key={c.key} value={c.key} disabled={!c.latest}>{name(c)}{c.latest ? "" : " (chưa có số)"}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <span className="flex h-11 items-center">{edit}</span>
          </div>
        </MacroLayoutEditor>
      </div>
    );
  }

  const text = q.trim().toLocaleLowerCase("vi");
  const hit = (c: MacroIndicator) => !text || name(c).toLocaleLowerCase("vi").includes(text) || worldMatch(c, q);
  const shown = groups.map((g) => ({ ...g, items: g.items.filter(hit) })).filter((g) => g.items.length);
  return (
    <nav aria-label="Danh sách chỉ số" className="flex min-w-0 flex-col gap-4">
      <MacroLayoutEditor data={d} onLayout={onLayout} editing={editing} onEditing={onEditing} hideHeader>
        <div className="flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Tìm chỉ số</span>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm chỉ số"
              className="h-9 w-full rounded-md border border-line-strong bg-surface pr-2 pl-9 text-sm text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-macro" />
          </label>
          {edit}
        </div>
        {shown.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h3 className="m-0 mb-1 px-3 text-[13px] font-medium text-muted">{g.name}</h3>
            <ul className="m-0 list-none p-0">
              {g.items.map((c) => {
                const on = c.key === selected, pin = pinned.includes(c.key), l = c.latest, warn = late(c);
                const when = !l ? "Chưa có số" : c.step ? `Từ ${fmtDate(l.period)}` : macroPeriodShort(l.period, c.freq);
                const change = !l ? "" : c.step ? "Giữ nguyên" : warn ? "—" : labChange(c.change, { key: c.key, unit: c.unit, change_kind: c.change_kind, rate: rates.has(c.key) });
                return (
                  <li key={c.key} className={cx("group relative rounded-md transition-colors duration-150", on ? "bg-macro/15" : l && "hover:bg-raised/60")}>
                    <button type="button" data-item={c.key} aria-pressed={on} disabled={!l} onClick={() => onSelect(c.key)}
                      className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-md py-1 pr-3 pl-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro disabled:cursor-default disabled:opacity-60">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-fg" title={c.name}>{name(c)}{pin && <Star role="img" aria-label="Đã ghim" fill="currentColor" className="ml-1.5 inline size-3 align-[-1px] text-macro" />}</span>
                        <span className={cx("block truncate text-xs tabular-nums", warn ? "text-notice-warn" : "text-muted")}>{when}{warn ? ", chờ số" : l && labSide(c.unit) ? `, ${labSide(c.unit)}` : ""}</span>
                      </span>
                      <Mini values={c.spark} />
                      <span className="w-22 shrink-0 text-right tabular-nums">
                        <span className="block text-sm font-semibold text-fg">{labShort(l?.value, c.unit, c.key)}</span>
                        <span className="block text-xs text-muted">{change}</span>
                      </span>
                    </button>
                    {l && (
                      <button type="button" aria-pressed={pin} disabled={pinBusy} onClick={() => onPin(c.key)}
                        aria-label={pin ? `Bỏ ghim ${name(c)}` : `Ghim ${name(c)}`} title={pin ? "Bỏ ghim khỏi Tổng quan" : "Ghim lên Tổng quan"}
                        className={cx("absolute top-1/2 right-[122px] grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded bg-raised transition-opacity duration-150 hover:text-fg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-macro",
                          pin ? "text-macro" : "text-muted", "opacity-0 group-hover:opacity-100")}>
                        <Star aria-hidden="true" className="size-3.5" fill={pin ? "currentColor" : "none"} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!shown.length && <p className="m-0 px-3 text-sm text-muted">Không có chỉ số nào khớp. Thử tên khác, ví dụ CPI hoặc lãi suất.</p>}
      </MacroLayoutEditor>
    </nav>
  );
}
