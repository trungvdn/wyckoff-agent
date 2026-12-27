"use client";

// Tab Tác động, dùng chung hai trang Vĩ mô (docs/macro.md#tác-động): chuỗi nguyên nhân, tác động, nhóm ngành ở trên (các
// bước nối nhau bằng mũi tên), bảng yếu tố và nhóm ngành ở dưới. Trạng thái yếu tố, chiều tác động và lời giải thích do API chọn từ bảng cố định (wyckoff/macro_impact.py).
// Màn hẹp thay bảng bằng danh sách ngành, bấm một ngành mở ngay tại chỗ,
// khối chuỗi tác động phía trên giữ nguyên để danh sách không nhảy.
import { ArrowRight, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroImpact } from "@/lib/api";
import { useOnce, type ImpactData, type ImpactFactor, type ImpactSector } from "@/lib/macroLab";
import type { MacroRegion } from "@/lib/types";
import { EFFECT_TEXT, EffectMark, LIVE_EFFECTS } from "./effects";

/** `focus`: yếu tố (và ngành) mở sẵn khi tới từ Tổng quan hoặc từ một chỉ số; `n` tăng mỗi lần bấm. */
type Focus = { key: string; sector?: string; n: number } | null;
export function ImpactMatrix({ region, stamp, rid, focus }: { region: MacroRegion; stamp: string; rid: string; focus: Focus }) {
  const { data, error, retry } = useOnce(`impact:${stamp}`, getMacroImpact);
  if (error) {
    return (
      <div role="alert" className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg bg-sunken px-6 text-center">
        <p className="m-0 text-fg-2">Không tải được bảng tác động. {error}</p><Button onClick={retry}>Thử lại</Button>
      </div>
    );
  }
  if (!data) return <div role="status" aria-label="Đang tải bảng tác động" className="flex flex-col gap-8"><Skeleton className="h-[420px]" /><Skeleton className="h-[600px]" /></div>;
  if (data.factors.every((f) => f.state === "empty")) return <p className="m-0 grid min-h-[320px] place-items-center rounded-lg bg-sunken px-6 text-center text-sm text-muted">Chưa có số liệu để nêu yếu tố nào đang tác động. Bảng hiện khi có số đầu tiên.</p>;
  return <Matrix d={data} region={region} rid={rid} focus={focus} />;
}

function Matrix({ d, region, rid, focus }: { d: ImpactData; region: MacroRegion; rid: string; focus: Focus }) {
  const valid = (k?: string | null) => (k && d.factors.some((f) => f.key === k) ? k : null);
  const [factor, setFactor] = useState<string | null>(() => valid(focus?.key) ?? (region === "vn" ? "growth" : "usd"));
  const [sector, setSector] = useState<string | null>(focus?.sector ?? null);
  const [row, setRow] = useState<string | null>(null);      // ngành đang mở trong danh sách màn hẹp
  const [seen, setSeen] = useState(focus?.n ?? 0);
  if (focus && focus.n !== seen) { setSeen(focus.n); setFactor(valid(focus.key) ?? factor); setSector(focus.sector ?? null); }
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
      {/* cao bằng chuỗi dài nhất của từng khoảng bề ngang: đổi cột thì bảng bên dưới không nhảy khỏi con trỏ */}
      <section aria-label="Chuỗi tác động" aria-live="polite" className="flex flex-col rounded-xl bg-surface p-5 max-sm:p-4 wide:min-h-[420px] wide:max-xl:min-h-[462px]">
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
            <h2 id={`${rid}-mx-h`} className="m-0 text-2xl leading-tight font-semibold tracking-tight text-fg max-sm:text-xl">Yếu tố nào chạm tới ngành nào</h2>
            <p className="m-0 mt-1.5 text-sm text-muted"><span className="max-wide:hidden">Bấm tên cột để xem chuỗi tác động, bấm tên ngành để xem mọi yếu tố của ngành đó.</span><span className="wide:hidden">Bấm một ngành để xem lý do.</span></p>
          </div>
          <ul className="m-0 flex list-none flex-wrap items-center gap-x-5 gap-y-2 p-0 text-[13px] text-fg-2 max-wide:hidden">
            {(["support", "pressure", "mixed", "watch", "unknown"] as const).map((e) => <li key={e} className="flex items-center gap-2"><EffectMark effect={e} />{d.labels[e]}</li>)}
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
                    className="flex h-16 w-full cursor-pointer flex-col justify-end gap-0.5 px-1 pb-2.5 text-center text-[13px] leading-tight font-semibold transition-colors duration-150 hover:text-macro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                    <span className={x.state === "active" || factor === x.key ? "text-fg" : "text-muted"}>{x.name}</span><span className={cx("text-[13px] font-normal tabular-nums", x.state === "active" ? "text-fg-2" : "text-muted")}>{x.move}</span>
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
                    className={cx("flex h-10 w-full cursor-pointer items-center text-left text-sm font-medium text-fg transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro", (sector !== r.key || factor) && "hover:text-macro")}>{r.name}</button>
                </th>
                {d.factors.map((x, i) => {
                  const c = r.cells[x.key];
                  return (
                    <td key={x.key} className={cx("border-b border-line p-0 text-center transition-colors duration-150", i === split && "border-l border-l-line-strong", factor === x.key && "bg-macro/15")}>
                      {c && (
                        <button type="button" onClick={() => pickFactor(x.key, r.key)} title={c.why} aria-label={`${r.name}, ${x.name}: ${d.labels[c.effect]}`}
                          className="flex h-10 w-full cursor-pointer items-center justify-center transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro"><EffectMark effect={c.effect} /></button>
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
            const live = d.factors.filter((x) => r.cells[x.key] && LIVE_EFFECTS.has(r.cells[x.key].effect));
            return (
              <li key={r.key} className="border-t border-line">
                <button type="button" aria-expanded={open} onClick={(e) => toggle(e.currentTarget, open ? null : r.key)}
                  className="flex w-full cursor-pointer items-start justify-between gap-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-macro">
                  <span>
                    <span className="block text-[15px] font-semibold text-fg">{r.name}</span>
                    <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-fg-2">
                      {live.length ? live.map((x) => <span key={x.key} className="inline-flex items-center gap-1.5"><EffectMark effect={r.cells[x.key].effect} small />{x.name} <span className={EFFECT_TEXT[r.cells[x.key].effect]}>{d.labels[r.cells[x.key].effect]}</span></span>)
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

/** Một chặng của chuỗi: tên chặng, đường kẻ dẫn sang chặng sau, và các ô nằm trong chặng. */
function Stage({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <p className="m-0 flex items-center gap-3 text-[13px] font-semibold text-macro after:h-px after:flex-1 after:bg-line-strong">{name}</p>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-8 wide:auto-cols-fr wide:grid-flow-col">{children}</div>
    </div>
  );
}

/** Một ô của chuỗi, mũi tên nằm giữa khe dẫn sang ô kế tiếp (màn hẹp: mũi tên chỉ xuống). */
function Step({ label, big, note, lead }: { label: string; big: string; note?: string; lead?: boolean }) {
  return (
    <div className={cx("relative flex min-w-0 flex-col rounded-lg border p-4 wide:justify-center", lead ? "border-macro/50 bg-macro/10" : "border-line bg-sunken")}>
      <h3 className="m-0 mb-1.5 text-[13px] font-medium text-muted">{label}</h3>
      <p className={cx("m-0 leading-snug font-semibold text-balance text-fg tabular-nums", lead ? "text-[22px]" : "text-lg")}>{big}</p>
      {note && <p className="m-0 mt-1.5 text-[13px] text-fg-2 tabular-nums">{note}</p>}
      <span aria-hidden="true" className="absolute grid size-8 place-items-center text-macro max-wide:-bottom-8 max-wide:left-1/2 max-wide:-translate-x-1/2 max-wide:rotate-90 wide:top-1/2 wide:-right-8 wide:-translate-y-1/2"><ArrowRight strokeWidth={2.25} className="size-5" /></span>
    </div>
  );
}

function Chain({ f, d, on }: { f: ImpactFactor; d: ImpactData; on: string | null }) {
  const hit = d.sectors.filter((x) => x.cells[f.key]), live = f.state === "active";
  return (
    <>
      <h2 className="m-0 mb-4 text-xl leading-tight font-semibold text-fg max-sm:text-lg">Chuỗi tác động của {f.name}</h2>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-8 wide:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2.1fr)]">
        <Stage name="Nguyên nhân"><Step label="Điều đã xảy ra" big={f.happened} note={f.note} lead={live} /></Stage>
        <Stage name="Tác động"><Step label="Truyền qua" big={f.flow[0]} /><Step label="Dẫn tới" big={f.flow[1]} /></Stage>
        <Stage name="Nhóm ngành">
          <div className="flex min-w-0 flex-col">
            <h3 className="sr-only">Chạm tới ngành</h3>
            {hit.length ? (
              <ul className="m-0 grid min-w-0 flex-1 list-none grid-cols-1 gap-2.5 p-0 sm:auto-rows-fr sm:grid-cols-2">
                {hit.map((x) => {
                  const c = x.cells[f.key];
                  return (
                    <li key={x.key} className={cx("flex min-w-0 gap-3 rounded-lg border p-3", x.key === on ? "border-macro ring-1 ring-macro" : "border-line", "sm:last:odd:col-span-2")}>
                      <span className="grid h-6 w-7.5 shrink-0 place-items-center"><EffectMark effect={c.effect} /></span>
                      <span className="min-w-0 text-sm leading-snug">
                        <span className="block text-[15px] font-semibold text-fg">{x.name}</span>
                        <span className={cx("font-medium", EFFECT_TEXT[c.effect])}>{d.labels[c.effect]}</span>
                        {LIVE_EFFECTS.has(c.effect) && <span className="mt-1 block text-[13px] text-fg-2">{c.why}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="m-0 grid flex-1 place-items-center rounded-lg bg-sunken p-4 text-center text-sm text-muted">Chưa có nhóm ngành nào trong bảng liên quan tới yếu tố này.</p>}
          </div>
        </Stage>
      </div>
      <p className="m-0 mt-4 border-t border-line pt-3.5 text-sm leading-normal text-fg"><span className="text-muted">Đánh giá đổi khi:</span> {f.change_if}</p>
    </>
  );
}

function WhyList({ s, d, onFactor }: { s: ImpactSector; d: ImpactData; onFactor?: (k: string) => void }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 wide:grid-cols-2">
      {d.factors.filter((x) => s.cells[x.key]).map((x) => {
        const c = s.cells[x.key];
        const body = (
          <>
            <span className="grid h-6 w-7.5 shrink-0 place-items-center"><EffectMark effect={c.effect} /></span>
            <span className="min-w-0 text-sm leading-snug">
              <span className="block text-[15px] font-semibold text-fg tabular-nums">{x.name} <span className="text-sm font-normal text-fg-2">{x.move}</span></span>
              <span className={cx("font-medium", EFFECT_TEXT[c.effect])}>{d.labels[c.effect]}</span>
              <span className="mt-1 block text-[13px] text-fg-2">{c.why}</span>
            </span>
          </>
        );
        const cls = "flex w-full min-w-0 gap-3 rounded-lg border border-line p-3 text-left";
        return (
          <li key={x.key} className="flex min-w-0">
            {onFactor ? <button type="button" title={`Xem chuỗi tác động của ${x.name}`} onClick={() => onFactor(x.key)} className={cx(cls, "cursor-pointer transition-colors duration-150 hover:border-line-strong hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro")}>{body}</button>
              : <div className={cls}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

function SectorWhy({ s, d, onFactor }: { s: ImpactSector; d: ImpactData; onFactor: (k: string) => void }) {
  return (
    <>
      <h2 className="m-0 mb-4 text-xl leading-tight font-semibold text-fg max-sm:text-lg">{s.name}: các yếu tố đang liên quan</h2>
      <WhyList s={s} d={d} onFactor={onFactor} />
    </>
  );
}
