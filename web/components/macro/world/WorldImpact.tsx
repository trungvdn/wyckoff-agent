"use client";

// Tab Tác động Việt Nam của Vĩ mô Thế giới V1.1: bảng yếu tố quốc tế với bộ lọc kênh, mức theo dõi, nhóm ngành, tìm kiếm;
// ngăn chi tiết (giá trị, biến động, chuỗi truyền dẫn, nhóm ngành, đối chiếu Việt Nam có kiểm tra lệch ngày). Biến động
// số học giữ màu trung tính kèm mũi tên; màu chỉ dành cho tác động kinh tế dự kiến (hỗ trợ, gây áp lực, phân hóa, trung
// tính). Đây là kênh tác động thường gặp, không phải quan hệ nhân quả chắc chắn hay khuyến nghị (wyckoff/macro_world.py
// `IMPACT`, `IMPACT_EFFECT`, `sync_check`).
import { AlertTriangle, ArrowRight, ChevronDown, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroValue } from "@/lib/macro";
import {
  ARROW, EFFECT_TONE, dirOf, LEVEL_LABEL, worldPeriod, worldValue, type ImpactEffect, type WorldImpact,
} from "@/lib/macroWorld";
import type { MacroIndicator } from "@/lib/types";
import { Drawer } from "./Drawer";
import { WorldSpark } from "./WorldSpark";

type Pick = (k: string, withKey?: string) => void;
const LEVEL_TONE = { 1: "text-muted", 2: "text-fg-2", 3: "text-notice-warn" } as const;

export function EffectBadge({ effect, label }: { effect: ImpactEffect; label: string }) {
  const t = EFFECT_TONE[effect];
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-semibold whitespace-nowrap", t.bg, t.text)}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", t.dot)} />{label}
    </span>
  );
}
function LevelBars({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", LEVEL_TONE[level])}>
      <span aria-hidden="true" className="flex items-end gap-0.5">
        {[1, 2, 3].map((i) => <span key={i} className={cx("w-1 rounded-sm", i === 1 ? "h-1.5" : i === 2 ? "h-2.5" : "h-3.5", i <= level ? (level === 3 ? "bg-notice-warn" : "bg-fg-2") : "bg-line-strong")} />)}
      </span>
      {LEVEL_LABEL[level]}
    </span>
  );
}
/** Biến động số học: mũi tên theo dấu thay đổi, không tô màu (màu dành cho tác động dự kiến). */
export function Move({ r }: { r: WorldImpact }) {
  const d = dirOf(r.change);
  return (
    <span className="font-mono text-[13px] whitespace-nowrap text-fg-2 tabular-nums">
      {d && d !== "flat" && <span aria-hidden="true" className="mr-1 text-[9px]">{ARROW[d]}</span>}{r.move}
    </span>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-fg [&::-webkit-details-marker]:hidden">
        {title}<ChevronDown aria-hidden="true" className="size-4 text-muted transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="pb-3 text-[13px] text-fg-2">{children}</div>
    </details>
  );
}

/** Ngăn chi tiết một yếu tố quốc tế. */
export function ImpactDrawer({ item: r, byKey, onClose, onPick }: { item: WorldImpact | null; byKey: Map<string, MacroIndicator>; onClose: () => void; onPick: Pick }) {
  const card = r ? byKey.get(r.lead) : undefined;
  const sync = r?.vn?.sync;
  return (
    <Drawer open={!!r} onClose={onClose} title={r?.factor ?? ""} subtitle={r && <>{r.channel}</>}
      head={r && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-2xl font-semibold text-fg tabular-nums">{worldValue(r.value, r.unit, r.lead)}</span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums"><Move r={r} /><span>· {worldPeriod(r.period, r.freq)}</span></span>
          </div>
          <span className="flex flex-col items-end gap-1"><EffectBadge effect={r.effect} label={r.effect_label} /><LevelBars level={r.level} /></span>
        </div>
      )}
      footer={r && (
        <>
          <button type="button" onClick={() => { onClose(); onPick(r.lead); }}
            className="inline-flex h-9 cursor-pointer items-center rounded-md border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors duration-150 hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            Xem biểu đồ
          </button>
          {r.vn && (
            <button type="button" onClick={() => { onClose(); onPick(r.lead, r.vn!.key); }}
              className="inline-flex h-9 cursor-pointer items-center rounded-md border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors duration-150 hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
              So sánh với Việt Nam
            </button>
          )}
        </>
      )}>
      {r && (
        <>
          {card?.world?.spark && card.world.spark.length > 1 && (
            <section className="flex flex-col gap-1">
              <WorldSpark points={card.world.spark} label={`Diễn biến ${card.world.spark_basis} của ${card.name}`} freq={card.freq} unit={card.unit} ckey={card.key} className="h-24 w-full" />
              <span className="text-[11px] text-faint">{card.name} · {card.world.spark_basis}</span>
            </section>
          )}
          {r.flow.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-muted">Chuỗi truyền dẫn</h3>
              <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-[13px] text-fg">
                {r.flow.map((x, i) => (
                  <li key={x} className="flex items-center gap-1.5">
                    <span className="rounded-md bg-sunken px-2 py-1">{x}</span>
                    {i < r.flow.length - 1 && <ArrowRight aria-hidden="true" className="size-3.5 text-muted" />}
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-lg bg-sunken px-3 py-2.5">
              <span className="text-xs font-semibold text-pos">Có thể hưởng lợi</span><span className="text-[13px]">{r.benefit}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-lg bg-sunken px-3 py-2.5">
              <span className="text-xs font-semibold text-neg">Có thể chịu áp lực</span><span className="text-[13px]">{r.pressure}</span>
            </div>
          </section>
          {r.vn && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-muted">Đối chiếu Việt Nam</h3>
              <div className="flex items-baseline justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                <span className="text-[13px] text-fg-2">{r.vn.name}</span>
                <span className="text-right">
                  <span className="block font-mono text-sm font-semibold text-fg tabular-nums">{macroValue(r.vn.value, r.vn.unit)}</span>
                  <span className="text-[11px] text-muted tabular-nums">{worldPeriod(r.vn.period, r.vn.freq)}</span>
                </span>
              </div>
              {sync && sync.warn && (
                <p role="note" className="m-0 flex gap-2 rounded-md bg-notice-warn/10 px-3 py-2 text-xs text-notice-warn">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    {r.factor}: {worldPeriod(r.period, r.freq)}; {r.vn.name}: {worldPeriod(r.vn.period, r.vn.freq)}. {sync.note}
                    {r.vn.world_at_vn && <> Cùng ngày {fmtDate(r.vn.world_at_vn.period)}, {r.factor} là <span className="font-mono tabular-nums">{worldValue(r.vn.world_at_vn.value, r.unit, r.lead)}</span>.</>}
                  </span>
                </p>
              )}
              {sync && !sync.warn && sync.note && <p className="m-0 text-xs text-muted">{sync.note}</p>}
            </section>
          )}
          <div className="flex flex-col">
            <Fold title="Điều kiện làm thay đổi nhận định">{r.change_if}</Fold>
            <Fold title="Phương pháp">
              {r.mechanism} Mức theo dõi Cao khi biến động từ 2 lần ngưỡng của Bức tranh vĩ mô, Vừa khi từ 1 lần, còn lại Thấp
              {r.horizon !== "level" ? "" : " (VIX theo mức 25 và 15)"}. Tác động dự kiến theo chiều biến động khi vượt ngưỡng; dưới ngưỡng là trung tính.
            </Fold>
            <Fold title="Nguồn">
              {card?.name} · {r.source ?? "FRED"}, quan sát {worldPeriod(r.period, r.freq)}.
              {r.links.length > 0 && (
                <span className="mt-2 flex flex-wrap gap-2">
                  {r.links.map((l) => <Link key={l.href} href={l.href} className="text-macro no-underline hover:underline">{l.label} →</Link>)}
                </span>
              )}
            </Fold>
          </div>
        </>
      )}
    </Drawer>
  );
}

const SEL = "h-9 max-w-52 cursor-pointer rounded-md border border-line bg-sunken px-2 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-macro";

export function WorldImpactTab({ items, byKey, onPick, rid }: { items: WorldImpact[]; byKey: Map<string, MacroIndicator>; onPick: Pick; rid: string }) {
  const [q, setQ] = useState("");
  const [channel, setChannel] = useState("all");
  const [level, setLevel] = useState<0 | 1 | 2 | 3>(0);
  const [sector, setSector] = useState("all");
  const [open, setOpen] = useState<WorldImpact | null>(null);
  const channels = useMemo(() => [...new Set(items.map((r) => r.short))], [items]);
  const sectors = useMemo(() => [...new Set(items.flatMap((r) => r.sector_list))].sort((a, b) => a.localeCompare(b, "vi")), [items]);
  const rows = items.filter((r) => (channel === "all" || r.short === channel) && (!level || r.level === level)
    && (sector === "all" || r.sector_list.includes(sector))
    && (!q.trim() || `${r.factor} ${r.channel} ${r.sectors}`.toLowerCase().includes(q.trim().toLowerCase())));
  const filtered = channel !== "all" || level !== 0 || sector !== "all" || q.trim() !== "";
  const reset = () => { setQ(""); setChannel("all"); setLevel(0); setSector("all"); };
  const n = (f: (r: WorldImpact) => boolean) => items.filter(f).length;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold text-fg">Tác động tới Việt Nam</h2>
        <p className="m-0 text-[13px] text-muted">Kênh tác động thường gặp của yếu tố quốc tế, không phải quan hệ nhân quả chắc chắn hay khuyến nghị mua bán.</p>
      </div>
      <dl className="m-0 grid grid-cols-3 gap-3 tabular-nums">
        {[["Mức theo dõi cao", n((r) => r.level === 3), "text-notice-warn"], ["Đang gây áp lực", n((r) => r.effect === "pressure"), "text-neg"], ["Đang hỗ trợ", n((r) => r.effect === "support"), "text-pos"]].map(([l, v, c]) => (
          <div key={l as string} className="flex flex-col gap-0.5 rounded-lg border border-line bg-surface px-4 py-3">
            <dt className="text-xs text-muted">{l}</dt>
            <dd className={cx("m-0 font-mono text-2xl font-semibold", c as string)}>{v as number}<span className="ml-1 text-sm font-normal text-muted">/ {items.length}</span></dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-48 flex-1 items-center sm:max-w-72">
          <span className="sr-only">Tìm yếu tố</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm yếu tố, kênh, ngành"
            className="h-9 w-full rounded-md border border-line bg-sunken pr-2 pl-8 text-[13px] text-fg placeholder:text-faint focus-visible:outline-2 focus-visible:outline-macro" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">Kênh
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className={SEL}>
            <option value="all">Tất cả</option>{channels.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">Ngành
          <select value={sector} onChange={(e) => setSector(e.target.value)} className={SEL}>
            <option value="all">Tất cả</option>{sectors.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <span role="group" aria-label="Mức theo dõi" className="flex gap-0.5 rounded-md border border-line p-0.5">
          {([0, 3, 2, 1] as const).map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
              className={cx("h-8 cursor-pointer rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro", level === l ? "bg-raised text-fg" : "text-muted hover:text-fg")}>
              {l ? LEVEL_LABEL[l] : "Mọi mức"}
            </button>
          ))}
        </span>
        {filtered && (
          <button type="button" onClick={reset} className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <X aria-hidden="true" className="size-3.5" />Bỏ lọc
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-center">
          <p className="m-0 text-sm text-fg-2">Không có yếu tố nào khớp bộ lọc.</p>
          <button type="button" onClick={reset} className="cursor-pointer text-[13px] font-medium text-macro hover:underline">Bỏ lọc</button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table aria-labelledby={`${rid}-imp-tab`} className="w-full min-w-[880px] border-collapse text-left text-[13px] tabular-nums">
            <caption id={`${rid}-imp-tab`} className="sr-only">Yếu tố quốc tế và tác động tới Việt Nam</caption>
            <thead className="bg-sunken text-xs text-muted">
              <tr>
                <th scope="col" className="w-[19%] px-4 py-2.5 font-medium">Yếu tố</th>
                <th scope="col" className="w-[16%] px-3 py-2.5 font-medium">Biến động</th>
                <th scope="col" className="w-[17%] px-3 py-2.5 font-medium">Kênh tác động</th>
                <th scope="col" className="w-[14%] px-3 py-2.5 font-medium">Tác động dự kiến</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Nhóm ngành</th>
                <th scope="col" className="w-[11%] px-4 py-2.5 font-medium">Mức theo dõi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const shown = r.sector_list.slice(0, 2);
                const more = r.sector_list.length - shown.length;
                return (
                  <tr key={r.key} tabIndex={0} onClick={() => setOpen(r)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(r); } }}
                    aria-label={`${r.factor}: ${r.move}. Xem chi tiết`}
                    className="cursor-pointer border-t border-line align-middle transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                    <th scope="row" className="px-4 py-3 font-medium text-fg">
                      {r.factor}
                      <span className="block font-mono text-xs font-normal text-muted">{worldValue(r.value, r.unit, r.lead)} · {worldPeriod(r.period, r.freq)}</span>
                    </th>
                    <td className="px-3 py-3"><Move r={r} />{r.stale && <span className="block text-[11px] text-notice-warn">chậm cập nhật</span>}</td>
                    <td className="px-3 py-3 text-fg-2">{r.short}</td>
                    <td className="px-3 py-3"><EffectBadge effect={r.effect} label={r.effect_label} /></td>
                    <td className="px-3 py-3 text-fg-2" title={r.sector_list.join(", ")}>
                      {shown.join(" · ")}{more > 0 && <span className="ml-1 rounded bg-sunken px-1.5 py-0.5 text-[11px] text-muted">+{more}</span>}
                    </td>
                    <td className="px-4 py-3"><LevelBars level={r.level} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 text-xs text-muted">
        Biến động là thay đổi số học của chỉ số, không tô màu. Tác động dự kiến: hỗ trợ, gây áp lực, phân hóa (ngành hưởng lợi và chịu áp lực cùng lúc) hoặc trung tính khi chưa vượt ngưỡng.
      </p>
      <ImpactDrawer item={open} byKey={byKey} onClose={() => setOpen(null)} onPick={onPick} />
    </div>
  );
}
