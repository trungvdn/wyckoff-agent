"use client";

// Tab Tác động, dùng chung hai trang Vĩ mô (docs/macro.md#tác-động): chuỗi từ số liệu tới ngành ở trên, bảng yếu tố và nhóm
// ngành ở dưới. Trạng thái yếu tố, chiều tác động và lời giải thích do API chọn từ bảng cố định (wyckoff/macro_impact.py).
// Màn hẹp thay bảng bằng danh sách ngành, bấm một ngành mở ngay tại chỗ,
// khối chuỗi tác động phía trên giữ nguyên để danh sách không nhảy.
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroImpact } from "@/lib/api";
import { useOnce, type Effect, type ImpactData, type ImpactFactor, type ImpactSector } from "@/lib/macroLab";
import type { MacroRegion } from "@/lib/types";

const TEXT: Record<Effect, string> = { support: "text-pos", pressure: "text-neg", mixed: "text-fg-2", watch: "text-muted", unknown: "text-muted" };

function Mark({ effect }: { effect: Effect }) {
  if (effect === "support" || effect === "pressure") {
    const Icon = effect === "support" ? ArrowUp : ArrowDown;
    return <span aria-hidden="true" className={cx("inline-grid h-[26px] w-[30px] shrink-0 place-items-center rounded", effect === "support" ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}><Icon className="size-3.5" strokeWidth={2.5} /></span>;
  }
  if (effect === "mixed") return <span aria-hidden="true" className="text-base leading-none text-fg-2">±</span>;
  if (effect === "watch") return <span aria-hidden="true" className="size-2 rounded-full border-[1.5px] border-muted" />;
  return <span aria-hidden="true" className="text-sm text-muted">?</span>;
}

/** `focus`: yếu tố mở sẵn khi tới từ Tổng quan hoặc từ một chỉ số; `n` tăng mỗi lần bấm. */
export function ImpactMatrix({ region, stamp, rid, focus }: { region: MacroRegion; stamp: string; rid: string; focus: { key: string; n: number } | null }) {
  const { data, error, retry } = useOnce(`impact:${stamp}`, getMacroImpact);
  if (error) {
    return (
      <div role="alert" className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg bg-sunken px-6 text-center">
        <p className="m-0 text-fg-2">Không tải được bảng tác động. {error}</p><Button onClick={retry}>Thử lại</Button>
      </div>
    );
  }
  if (!data) return <div role="status" aria-label="Đang tải bảng tác động" className="flex flex-col gap-8"><Skeleton className="h-[372px] min-[1400px]:h-[330px]" /><Skeleton className="h-[600px]" /></div>;
  if (data.factors.every((f) => f.state === "empty")) return <p className="m-0 grid min-h-[320px] place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted">Chưa có số liệu để nêu yếu tố nào đang tác động. Bảng hiện khi có số đầu tiên.</p>;
  return <Matrix d={data} region={region} rid={rid} focus={focus} />;
}

function Matrix({ d, region, rid, focus }: { d: ImpactData; region: MacroRegion; rid: string; focus: { key: string; n: number } | null }) {
  const valid = (k?: string | null) => (k && d.factors.some((f) => f.key === k) ? k : null);
  const [factor, setFactor] = useState<string | null>(() => valid(focus?.key) ?? (region === "vn" ? "growth" : "usd"));
  const [sector, setSector] = useState<string | null>(null);
  const [row, setRow] = useState<string | null>(null);      // ngành đang mở trong danh sách màn hẹp
  const [seen, setSeen] = useState(focus?.n ?? 0);
  if (focus && focus.n !== seen) { setSeen(focus.n); setFactor(valid(focus.key) ?? factor); setSector(null); }
  const pickFactor = (f: string, s: string | null = null) => { setFactor(f); setSector(s); };
  const pickSector = (s: string) => { setSector(s); setFactor(null); };
  /** Ngành đang mở ở trên đóng lại thì cuộn bù, để dòng vừa bấm đứng yên dưới ngón tay. */
  const toggle = (el: HTMLElement, k: string | null) => {
    const top = el.getBoundingClientRect().top;
    flushSync(() => setRow(k));
    window.scrollBy({ top: el.getBoundingClientRect().top - top, behavior: "instant" });
  };
  const f = d.factors.find((x) => x.key === factor), s = d.sectors.find((x) => x.key === sector);
  const split = d.factors.findIndex((x) => x.origin === "world");
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <section aria-label="Chuỗi tác động" aria-live="polite" className="rounded-lg bg-surface p-6 max-sm:p-4 wide:min-h-[372px] min-[1400px]:min-h-[330px]">
        <label className="mb-5 flex flex-col gap-1.5 text-[13px] text-muted wide:hidden">
          Yếu tố
          <select value={factor ?? ""} onChange={(e) => pickFactor(e.target.value)} className="h-11 rounded-md border border-line-strong bg-bg px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-macro">
            {!factor && <option value="">Chọn yếu tố</option>}
            {(["vn", "world"] as const).map((o) => (
              <optgroup key={o} label={o === "vn" ? "Trong nước" : "Từ thế giới"}>{d.factors.filter((x) => x.origin === o).map((x) => <option key={x.key} value={x.key}>{x.name}, {x.move}</option>)}</optgroup>
            ))}
          </select>
        </label>
        {f ? <Chain f={f} d={d} on={sector} /> : s && <SectorWhy s={s} d={d} onFactor={(k) => pickFactor(k)} />}
      </section>

      <section aria-labelledby={`${rid}-mx-h`} className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div>
            <h2 id={`${rid}-mx-h`} className="m-0 text-[22px] leading-tight font-semibold tracking-tight text-fg max-sm:text-xl">Yếu tố nào chạm tới ngành nào</h2>
            <p className="m-0 mt-1.5 text-sm text-muted"><span className="max-wide:hidden">Bấm tên cột để xem chuỗi tác động, bấm tên ngành để xem mọi yếu tố của ngành đó.</span><span className="wide:hidden">Bấm một ngành để xem lý do.</span></p>
          </div>
          <ul className="m-0 flex list-none flex-wrap items-center gap-x-5 gap-y-2 p-0 text-[13px] text-fg-2 max-wide:hidden">
            {(["support", "pressure", "mixed", "watch", "unknown"] as const).map((e) => <li key={e} className="flex items-center gap-2"><Mark effect={e} />{d.labels[e]}</li>)}
          </ul>
        </div>

        <table className="w-full table-fixed border-separate border-spacing-0 max-wide:hidden">
          <caption className="sr-only">{d.sectors.length} nhóm ngành và {d.factors.length} yếu tố vĩ mô</caption>
          <colgroup><col className="w-[16%]" /></colgroup>
          <thead>
            <tr className="text-left text-[13px] text-muted"><td /><th scope="colgroup" colSpan={split} className="px-2 pb-1 font-medium">Trong nước</th><th scope="colgroup" colSpan={d.factors.length - split} className="px-3 pb-1 font-medium">Từ thế giới</th></tr>
            <tr>
              <th scope="col" className="border-b border-line pb-2.5 text-left align-bottom text-xs font-medium text-muted">Nhóm ngành</th>
              {d.factors.map((x, i) => (
                <th key={x.key} scope="col" className={cx("border-b border-line p-0 align-bottom transition-colors duration-150", i === split && "border-l border-l-line-strong", factor === x.key && "bg-macro/15")}>
                  <button type="button" aria-pressed={factor === x.key} onClick={() => pickFactor(x.key)}
                    className="flex h-16 w-full cursor-pointer flex-col justify-end gap-0.5 px-1 pb-2.5 text-center text-[13px] leading-tight font-semibold text-fg transition-colors duration-150 hover:text-macro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                    {x.name}<span className="text-xs font-normal text-muted tabular-nums">{x.move}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.sectors.map((r) => (
              <tr key={r.key} className={cx("transition-colors duration-150", sector === r.key && !factor && "bg-macro/15")}>
                <th scope="row" className="border-b border-line p-0">
                  <button type="button" aria-pressed={sector === r.key && !factor} onClick={() => pickSector(r.key)}
                    className="flex h-10 w-full cursor-pointer items-center text-left text-sm font-medium text-fg transition-colors duration-150 hover:text-macro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">{r.name}</button>
                </th>
                {d.factors.map((x, i) => {
                  const c = r.cells[x.key];
                  return (
                    <td key={x.key} className={cx("border-b border-line p-0 text-center transition-colors duration-150", i === split && "border-l border-l-line-strong", factor === x.key && "bg-macro/15")}>
                      {c && (
                        <button type="button" onClick={() => pickFactor(x.key, r.key)} title={c.why} aria-label={`${r.name}, ${x.name}: ${d.labels[c.effect]}`}
                          className="flex h-10 w-full cursor-pointer items-center justify-center transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro"><Mark effect={c.effect} /></button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="m-0 list-none border-b border-line p-0 wide:hidden">
          {d.sectors.map((r) => {
            const open = row === r.key;
            const live = d.factors.filter((x) => r.cells[x.key] && !["watch", "unknown"].includes(r.cells[x.key].effect));
            return (
              <li key={r.key} className="border-t border-line">
                <button type="button" aria-expanded={open} onClick={(e) => toggle(e.currentTarget, open ? null : r.key)}
                  className="flex w-full cursor-pointer items-start justify-between gap-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-macro">
                  <span>
                    <span className="block text-[15px] font-semibold text-fg">{r.name}</span>
                    <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-fg-2">
                      {live.length ? live.map((x) => <span key={x.key}>{x.name} <span className={TEXT[r.cells[x.key].effect]}>{d.labels[r.cells[x.key].effect]}</span></span>)
                        : <span className="text-muted">Chưa có yếu tố vượt ngưỡng</span>}
                    </span>
                  </span>
                  <ChevronDown aria-hidden="true" className={cx("mt-1 size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
                </button>
                {open && <div className="pb-4"><WhyList s={r} d={d} /></div>}
              </li>
            );
          })}
        </ul>
      </section>
      <p className="m-0 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
        Cơ chế kinh tế thường gặp, không phải kết quả thống kê hay khuyến nghị mua bán. Thứ tự ngành cố định, không phải xếp hạng.
      </p>
    </div>
  );
}

function Step({ label, big, children, last }: { label: string; big?: string; children?: React.ReactNode; last?: boolean }) {
  return (
    <div className="relative">
      <h3 className="m-0 mb-1.5 text-[13px] font-medium text-muted">{label}</h3>
      {big && <p className="m-0 text-lg leading-snug font-semibold text-balance text-fg tabular-nums">{big}</p>}
      {children}
      {!last && <ChevronRight aria-hidden="true" className="absolute text-muted max-wide:-bottom-6 max-wide:left-0 max-wide:size-4 max-wide:rotate-90 wide:top-7 wide:-right-7 wide:size-5" />}
    </div>
  );
}

function Chain({ f, d, on }: { f: ImpactFactor; d: ImpactData; on: string | null }) {
  const hit = d.sectors.filter((x) => x.cells[f.key]);
  return (
    <>
      <div className="grid grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)] wide:gap-9">
        <Step label="Điều đã xảy ra" big={f.happened}>{f.note && <p className="m-0 mt-1.5 text-[13px] text-muted tabular-nums">{f.note}</p>}</Step>
        <Step label="Truyền qua" big={f.flow[0]} />
        <Step label="Dẫn tới" big={f.flow[1]} />
        <Step label="Chạm tới ngành" last>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {hit.map((x) => {
              const c = x.cells[f.key];
              return (
                <li key={x.key} className={cx("-mx-2 rounded px-2 py-0.5 text-sm leading-normal", x.key === on && "bg-macro/15")}>
                  <span className="font-semibold text-fg">{x.name}</span> <span className={TEXT[c.effect]}>{d.labels[c.effect]}</span>
                  {!["watch", "unknown"].includes(c.effect) && <span className="block text-muted">{c.why}</span>}
                </li>
              );
            })}
          </ul>
        </Step>
      </div>
      <p className="m-0 mt-4.5 border-t border-line pt-3.5 text-sm leading-normal text-fg-2"><span className="text-muted">Đánh giá đổi khi:</span> {f.change_if}</p>
    </>
  );
}

function WhyList({ s, d, onFactor }: { s: ImpactSector; d: ImpactData; onFactor?: (k: string) => void }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-x-10 gap-y-3 p-0 wide:grid-cols-2">
      {d.factors.filter((x) => s.cells[x.key]).map((x) => {
        const c = s.cells[x.key];
        const body = (
          <>
            <span className="font-semibold text-fg tabular-nums">{x.name} {x.move}</span> <span className={TEXT[c.effect]}>{d.labels[c.effect]}</span>
            <span className="block text-muted">{c.why}</span>
          </>
        );
        return (
          <li key={x.key} className="text-sm leading-normal">
            {onFactor ? <button type="button" onClick={() => onFactor(x.key)} className="cursor-pointer rounded text-left hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-macro">{body}</button> : body}
          </li>
        );
      })}
    </ul>
  );
}

function SectorWhy({ s, d, onFactor }: { s: ImpactSector; d: ImpactData; onFactor: (k: string) => void }) {
  return (
    <>
      <h2 className="m-0 mb-3.5 text-xl font-semibold text-fg">{s.name}: các yếu tố đang liên quan</h2>
      <WhyList s={s} d={d} onFactor={onFactor} />
    </>
  );
}
