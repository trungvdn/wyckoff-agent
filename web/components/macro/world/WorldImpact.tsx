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
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate } from "@/lib/format";
import { macroValue } from "@/lib/macro";
import {
  EFFECT_TONE, LEVEL_LABEL, worldPeriod, worldValue, type ImpactEffect, type WorldImpact,
} from "@/lib/macroWorld";
import type { MacroIndicator } from "@/lib/types";
import { Drawer, type DrawerNav } from "./Drawer";
import { FilterGroup, FilterSheet, FilterTrigger } from "./FilterSheet";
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
function LevelBars({ level, bare }: { level: 1 | 2 | 3; bare?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", LEVEL_TONE[level])}>
      <span aria-hidden="true" className="flex items-end gap-0.5">
        {[1, 2, 3].map((i) => <span key={i} className={cx("w-1 rounded-sm", i === 1 ? "h-1.5" : i === 2 ? "h-2.5" : "h-3.5", i <= level ? (level === 3 ? "bg-notice-warn" : "bg-fg-2") : "bg-line-strong")} />)}
      </span>
      {!bare && LEVEL_LABEL[level]}
    </span>
  );
}
/** Biến động số học trong bảng: chuỗi server viết sẵn có dấu (+2,49% trong 1 tháng), không thêm mũi tên để khỏi lặp
 *  chiều, không tô màu (màu dành cho tác động dự kiến). */
export function Move({ r }: { r: WorldImpact }) {
  return <span className="font-mono text-[13px] whitespace-nowrap text-fg tabular-nums">{r.move}</span>;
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
/** Nút chính, phụ ở chân ngăn: Xem biểu đồ là nút phụ, So sánh với Việt Nam là hành động chính (màu nhấn thương hiệu). */
const FOOT_BTN = "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro";
const FOOT_SECONDARY = "border-line bg-raised/50 text-fg-2 hover:bg-raised hover:text-fg";
const FOOT_PRIMARY = "border-brand/40 bg-brand/15 text-brand-light hover:bg-brand/25";

export function ImpactDrawer({ item: r, byKey, onClose, onPick, items }: {
  item: WorldImpact | null; byKey: Map<string, MacroIndicator>; onClose: () => void; onPick: Pick;
  /** danh sách đang hiện (theo bộ lọc) và cách mở một mục: có thì ngăn có ↑ ↓ chuyển mục */
  items?: { list: WorldImpact[]; open: (r: WorldImpact) => void };
}) {
  const at = r && items ? items.list.findIndex((x) => x.key === r.key) : -1;
  const nav: DrawerNav | undefined = items && at >= 0 ? {
    index: at + 1, count: items.list.length,
    onPrev: at > 0 ? () => items.open(items.list[at - 1]) : null,
    onNext: at < items.list.length - 1 ? () => items.open(items.list[at + 1]) : null,
  } : undefined;
  const card = r ? byKey.get(r.lead) : undefined;
  const sync = r?.vn?.sync;
  return (
    <Drawer open={!!r} onClose={onClose} title={r?.factor ?? ""} subtitle={r && <>{r.channel}</>} nav={nav}
      head={r && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-2xl font-semibold text-fg tabular-nums">{worldValue(r.value, r.unit, r.lead)}</span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums"><Move r={r} /><span>· quan sát {worldPeriod(r.period, r.freq)}</span></span>
          </div>
          <span className="flex flex-col items-end gap-1"><EffectBadge effect={r.effect} label={r.effect_label} /><LevelBars level={r.level} /></span>
        </div>
      )}
      footer={r && (
        <>
          <button type="button" onClick={() => { onClose(); onPick(r.lead); }} className={cx(FOOT_BTN, FOOT_SECONDARY)}>
            Xem biểu đồ
          </button>
          {r.vn && (
            <button type="button" onClick={() => { onClose(); onPick(r.lead, r.vn!.key); }} className={cx(FOOT_BTN, FOOT_PRIMARY)}>
              So sánh với Việt Nam<ArrowRight className="size-4" aria-hidden="true" />
            </button>
          )}
        </>
      )}>
      {r && (
        <>
          {card?.world?.spark && card.world.spark.length > 1 && (
            <section className="flex flex-col gap-1">
              <WorldSpark points={card.world.spark} label={`Diễn biến ${card.world.spark_basis} của ${card.name}`} freq={card.freq} unit={card.unit} ckey={card.key} className="h-24 w-full" />
              <span className="text-xs text-muted">{card.name} · {card.world.spark_basis}</span>
            </section>
          )}
          {r.flow.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-muted">Chuỗi truyền dẫn</h3>
              <ol className="m-0 flex list-none flex-col p-0 text-sm text-fg">
                {r.flow.map((x, i) => (
                  <li key={x} className="relative flex gap-3 pb-3 last:pb-0">
                    {/* nối dọc mảnh giữa các bước, theo đúng thứ tự server gửi */}
                    {i < r.flow.length - 1 && <span aria-hidden="true" className="absolute top-3.5 bottom-0 left-[4.5px] w-px bg-line-strong" />}
                    <span aria-hidden="true" className={cx("relative mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-surface", i === 0 ? "bg-macro" : "bg-fg-2")} />
                    <span className="leading-normal">{x}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {r.sector_list.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-muted">Nhóm ngành liên quan</h3>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {r.sector_list.map((x) => <li key={x} className="rounded-md border border-line px-2 py-0.5 text-[13px] text-fg-2">{x}</li>)}
              </ul>
            </section>
          )}
          <section className="@container">
            <div className="grid grid-cols-1 gap-3 @[30rem]:grid-cols-2">
              <div className="flex flex-col gap-1.5 rounded-md border border-line border-l-2 border-l-pos/70 px-3.5 py-3">
                <span className="text-xs font-semibold text-pos">Có thể hưởng lợi</span><span className="text-sm leading-[1.6] text-fg-2">{r.benefit}</span>
              </div>
              <div className="flex flex-col gap-1.5 rounded-md border border-line border-l-2 border-l-neg/70 px-3.5 py-3">
                <span className="text-xs font-semibold text-neg">Có thể chịu áp lực</span><span className="text-sm leading-[1.6] text-fg-2">{r.pressure}</span>
              </div>
            </div>
          </section>
          {r.vn && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-muted">Đối chiếu Việt Nam</h3>
              <div className="flex items-baseline justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                <span className="text-[13px] text-fg-2">{r.vn.name}</span>
                <span className="text-right">
                  <span className="block font-mono text-sm font-semibold text-fg tabular-nums">{macroValue(r.vn.value, r.vn.unit)}</span>
                  <span className="text-xs text-muted tabular-nums">{worldPeriod(r.vn.period, r.vn.freq)}</span>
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
  const [sheet, setSheet] = useState(false);
  const channels = useMemo(() => [...new Set(items.map((r) => r.short))], [items]);
  const sectors = useMemo(() => [...new Set(items.flatMap((r) => r.sector_list))].sort((a, b) => a.localeCompare(b, "vi")), [items]);
  const rows = items.filter((r) => (channel === "all" || r.short === channel) && (!level || r.level === level)
    && (sector === "all" || r.sector_list.includes(sector))
    && (!q.trim() || `${r.factor} ${r.channel} ${r.sectors}`.toLowerCase().includes(q.trim().toLowerCase())));
  const filtered = channel !== "all" || level !== 0 || sector !== "all" || q.trim() !== "";
  const reset = () => { setQ(""); setChannel("all"); setLevel(0); setSector("all"); };
  const n = (f: (r: WorldImpact) => boolean) => items.filter(f).length;
  // điện thoại: Kênh và Ngành vào ngăn bộ lọc; ô tìm và mức theo dõi nằm ngoài
  const sheetCount = (channel !== "all" ? 1 : 0) + (sector !== "all" ? 1 : 0);
  const channelSelect = (
    <label className="flex items-center gap-1.5 text-xs text-muted"><span className="max-md:sr-only">Kênh</span>
      <select value={channel} onChange={(e) => setChannel(e.target.value)} className={cx(SEL, "max-md:max-w-none max-md:min-w-48")} aria-label="Kênh tác động">
        <option value="all">Tất cả</option>{channels.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
  const sectorSelect = (
    <label className="flex items-center gap-1.5 text-xs text-muted"><span className="max-md:sr-only">Ngành</span>
      <select value={sector} onChange={(e) => setSector(e.target.value)} className={cx(SEL, "max-md:max-w-none max-md:min-w-48")} aria-label="Nhóm ngành">
        <option value="all">Tất cả</option>{sectors.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
  const desc = "Kênh tác động thường gặp của yếu tố quốc tế, không phải quan hệ nhân quả chắc chắn hay khuyến nghị mua bán.";
  return (
    <div className="flex min-w-0 flex-col gap-4 max-md:gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 flex items-center gap-1.5 text-lg font-semibold text-fg">
          Tác động tới Việt Nam
          <span className="md:hidden"><HelpTip term="Tác động tới Việt Nam" icon align="left">{desc}</HelpTip></span>
        </h2>
        <p className="m-0 text-[13px] text-muted max-md:hidden">{desc}</p>
      </div>
      {/* Hai chiều phân loại khác nhau, đặt hai nhóm có vạch ngăn: mức theo dõi (độ lớn biến động) và tác động dự kiến
          (chiều tác động); mỗi nhóm tự cộng đủ {items.length} yếu tố nên không đọc gộp thành một tổng. */}
      <div className="flex flex-wrap items-stretch gap-x-6 gap-y-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-[13px] tabular-nums max-md:gap-y-1.5 max-md:px-3 max-md:py-2 max-md:text-xs">
        <div role="group" aria-label="Số yếu tố theo mức theo dõi" className="flex flex-wrap items-center gap-x-3 gap-y-1 max-md:w-full max-md:flex-nowrap max-md:gap-x-1">
          <span className="text-xs font-medium text-fg-2 max-md:w-16 max-md:shrink-0"><span className="max-md:hidden">Mức theo dõi</span><span className="md:hidden">Theo dõi</span></span>
          {([3, 2, 1] as const).map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(level === l ? 0 : l)} title={`Lọc yếu tố có mức theo dõi ${LEVEL_LABEL[l]}`}
              className={cx("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro max-md:h-7 max-md:px-1.5", level === l && "bg-raised ring-1 ring-line-strong")}>
              <LevelBars level={l} bare />
              <span className="text-fg-2">{LEVEL_LABEL[l]}</span>
              <span className="font-mono font-semibold text-fg">{n((r) => r.level === l)}</span>
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="w-px self-stretch bg-line max-md:hidden" />
        <div role="group" aria-label="Số yếu tố theo tác động dự kiến" className="flex flex-wrap items-center gap-x-4 gap-y-1 max-md:w-full max-md:gap-x-2.5 max-md:border-t max-md:border-line max-md:pt-1.5 max-md:pl-16">
          <span className="text-xs font-medium text-fg-2 max-md:-ml-16 max-md:w-16"><span className="max-md:hidden">Tác động dự kiến</span><span className="md:hidden">Tác động</span></span>
          {([["pressure", "Gây áp lực"], ["support", "Hỗ trợ"], ["mixed", "Phân hóa"], ["neutral", "Trung tính"]] as const).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cx("size-2 rounded-full", EFFECT_TONE[k].dot)} />
              <span className="text-fg-2">{l}</span>
              <span className="font-mono font-semibold text-fg">{n((r) => r.effect === k)}</span>
            </span>
          ))}
        </div>
        <span className="ml-auto self-center text-xs text-muted max-md:hidden">{items.length} yếu tố</span>
      </div>

      {/* Màn rộng: tìm, Kênh, Ngành, Mức theo dõi trên một hàng. Điện thoại: ô tìm + Bộ lọc (Kênh, Ngành), mức theo dõi
          hàng riêng; cùng state nên đóng mở ngăn hay đổi cỡ màn hình không mất lựa chọn. */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-48 flex-1 items-center sm:max-w-72 max-md:min-w-0">
          <span className="sr-only">Tìm yếu tố</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm yếu tố, kênh, ngành"
            className="h-9 w-full rounded-md border border-line bg-sunken pr-2 pl-8 text-[13px] text-fg placeholder:text-faint focus-visible:outline-2 focus-visible:outline-macro" />
        </label>
        <FilterTrigger count={sheetCount} onOpen={() => setSheet(true)} />
        <span className="contents max-md:hidden">{channelSelect}{sectorSelect}</span>
        <span role="group" aria-label="Mức theo dõi" className="flex gap-0.5 rounded-md border border-line p-0.5 max-md:w-full">
          {([0, 3, 2, 1] as const).map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
              className={cx("h-8 cursor-pointer rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro max-md:flex-1", level === l ? "bg-raised text-fg" : "text-muted hover:text-fg")}>
              {l ? LEVEL_LABEL[l] : "Mọi mức"}
            </button>
          ))}
        </span>
        {filtered && (
          <button type="button" onClick={reset} className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro max-md:hidden">
            <X aria-hidden="true" className="size-3.5" />Bỏ lọc
          </button>
        )}
      </div>
      <FilterSheet open={sheet} onClose={() => setSheet(false)} count={sheetCount} result={`${rows.length} yếu tố`} onReset={filtered ? reset : null}>
        <FilterGroup label="Kênh tác động">{channelSelect}</FilterGroup>
        <FilterGroup label="Nhóm ngành">{sectorSelect}</FilterGroup>
      </FilterSheet>

      {rows.length === 0 ? (
        <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-center">
          <p className="m-0 text-sm text-fg-2">Không có yếu tố nào khớp bộ lọc.</p>
          <button type="button" onClick={reset} className="cursor-pointer text-[13px] font-medium text-macro hover:underline">Bỏ lọc</button>
        </div>
      ) : (
        <div className="scroll-thin overflow-x-auto rounded-lg border border-line bg-surface">
          {/* Điện thoại: danh sách hàng gọn (tên, mức theo dõi; giá trị, biến động có kỳ; kênh, tác động dự kiến), nhóm ngành
              và phần còn lại trong ngăn chi tiết. Từ md: bảng đủ cột như cũ. */}
          <ul aria-label="Yếu tố quốc tế và tác động tới Việt Nam" className="m-0 flex list-none flex-col p-0 md:hidden">
            {rows.map((r) => (
              <li key={r.key} data-impact-row className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => setOpen(r)} aria-label={`${r.factor}: ${r.move}. ${r.effect_label}, mức theo dõi ${LEVEL_LABEL[r.level]}. Xem chi tiết`}
                  className="flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium text-fg">{r.factor}</span>
                    <LevelBars level={r.level} />
                  </span>
                  <span className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-mono text-[13px] text-fg-2">{worldValue(r.value, r.unit, r.lead)} <span className="text-xs text-muted">· {worldPeriod(r.period, r.freq)}</span></span>
                    <Move r={r} />
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs text-fg-2">{r.short}{r.stale && <span className="text-notice-warn"> · chậm cập nhật</span>}</span>
                    <EffectBadge effect={r.effect} label={r.effect_label} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <table aria-labelledby={`${rid}-imp-tab`} className="w-full min-w-[880px] border-collapse text-left text-[13px] tabular-nums max-md:hidden">
            <caption id={`${rid}-imp-tab`} className="sr-only">Yếu tố quốc tế và tác động tới Việt Nam</caption>
            <thead className="bg-sunken text-xs text-fg-2">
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
                      <span className="mt-0.5 block font-mono text-xs font-normal text-muted">{worldValue(r.value, r.unit, r.lead)} · {worldPeriod(r.period, r.freq)}</span>
                    </th>
                    <td className="px-3 py-3"><Move r={r} />{r.stale && <span className="block text-xs text-notice-warn">chậm cập nhật</span>}</td>
                    <td className="px-3 py-3 text-fg-2">{r.short}</td>
                    <td className="px-3 py-3"><EffectBadge effect={r.effect} label={r.effect_label} /></td>
                    <td className="px-3 py-3 text-fg-2" title={r.sector_list.join(", ")}>
                      {shown.join(" · ")}{more > 0 && <span className="ml-1 rounded bg-sunken px-1.5 py-0.5 text-xs text-muted">+{more}</span>}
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
        Biến động là thay đổi số học của chỉ số; dấu + − chỉ chiều số học, không nói tốt hay xấu. Tác động dự kiến: hỗ trợ, gây áp lực, phân hóa (ngành hưởng lợi và chịu áp lực cùng lúc) hoặc trung tính khi chưa vượt ngưỡng.
      </p>
      <ImpactDrawer item={open} byKey={byKey} onClose={() => setOpen(null)} onPick={onPick} items={{ list: rows, open: setOpen }} />
    </div>
  );
}
