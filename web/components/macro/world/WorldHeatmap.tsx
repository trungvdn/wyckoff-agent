"use client";

// Tab Bản đồ nhiệt của Vĩ mô Thế giới V1.1: thay đổi của từng chỉ số theo 6 khoảng (1D, 1W, 1M, 3M, YTD, 1Y) và phân vị
// 5 năm. Màu 7 mức theo cường độ của chính chỉ số (thay đổi chia độ lệch chuẩn các thay đổi cùng khoảng trong 5 năm,
// ngưỡng 0,5 / 1 / 2 do server tính ở `z`), không so cường độ giữa chỉ số khác đơn vị; lãi suất viết bps, giá tài sản %.
// Bộ lọc nhanh, nhóm, tìm kiếm, sắp xếp, đầu bảng dính dưới hàng tab, cột tên dính khi cuộn ngang, sáng dòng và cột khi
// rê chuột, mũi tên lên xuống chuyển dòng. Bấm dòng mở biểu đồ ở tab Chỉ số.
import { ArrowRight, ChartNoAxesColumn, RotateCcw, Search } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate, fmtDec1 } from "@/lib/format";
import {
  DIR_WORD, FAV_KEY, HORIZON_SHORT, WORLD_GROUPS, dirOf, useStoredList, worldChange, worldPeriod, worldValue,
  type Horizon, type WorldGroup, type WorldHeatCell, type WorldHeatRow,
} from "@/lib/macroWorld";
import type { MacroOverview } from "@/lib/types";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { FilterGroup, FilterSheet, FilterTrigger } from "./FilterSheet";

type Pick = (k: string) => void;
type Quick = "all" | "strong" | "high" | "low" | "pinned";
type SortKey = "name" | Horizon | "pct";
const QUICK: { key: Quick; label: string }[] = [
  { key: "all", label: "Tất cả" }, { key: "strong", label: "Biến động mạnh" }, { key: "high", label: "P90+" },
  { key: "low", label: "P10-" }, { key: "pinned", label: "Đã ghim" },
];
const STRONG_Z = 2;

/** Mức màu −3…3 từ z (cường độ): 0,5 / 1 / 2 lần độ lệch chuẩn. */
function level(z: number | null | undefined): number {
  if (z == null) return 0;
  const a = Math.abs(z);
  const l = a >= 2 ? 3 : a >= 1 ? 2 : a >= 0.5 ? 1 : 0;
  return z < 0 ? -l : l;
}
// Sắc độ 7 mức chỉ nói chiều và cường độ biến động (tăng xanh, giảm đỏ), không nói tốt hay xấu với Việt Nam; mức 0 giữ
// nền trung tính nhạt (khác ô thiếu số "—" không nền). Bước độ đậm 18 / 32 / 50% để ba mức mỗi phía phân biệt được trên
// nền tối mà bảng không sáng chói; chữ vẫn đạt tương phản AA.
const HEAT: Record<string, string> = {
  "-3": "bg-neg/50 text-fg font-semibold", "-2": "bg-neg/32 text-fg", "-1": "bg-neg/18 text-fg",
  "0": "bg-raised/35 text-fg-2",
  "1": "bg-pos/18 text-fg", "2": "bg-pos/32 text-fg", "3": "bg-pos/50 text-fg font-semibold",
};
const LEVEL_WORD: Record<string, string> = {
  "-3": "giảm rất mạnh", "-2": "giảm mạnh", "-1": "giảm nhẹ", "0": "trong biên độ thường lệ",
  "1": "tăng nhẹ", "2": "tăng mạnh", "3": "tăng rất mạnh",
};
const isStrong = (r: WorldHeatRow) => Object.values(r.cells).some((c) => c?.z != null && Math.abs(c.z) >= STRONG_Z);

function tip(r: WorldHeatRow, h: Horizon, label: string, c: WorldHeatCell): string {
  const ch = worldChange(c.change, r.change_kind, r.unit, r.rate);
  const l = level(c.z);
  return `${r.name} · ${label}\n${worldPeriod(c.ref_period, r.freq)}: ${worldValue(c.ref_value, r.unit, r.key)} → ${worldPeriod(r.date, r.freq)}: ${worldValue(r.value, r.unit, r.key)}\n` +
    `Thay đổi ${ch}${r.rate ? " (bps)" : ""}` + (c.z != null ? ` · ${fmtDec1(Math.abs(c.z))} lần độ lệch chuẩn thường lệ, ${LEVEL_WORD[String(l)]}` : "");
}

export function WorldHeatmap({ d, onPick, onIndicators, rid }: {
  d: MacroOverview; onPick: Pick; rid: string;
  /** sang tab Chỉ số (danh sách đầy đủ, kể cả chỉ số chưa đủ số để vào bản đồ nhiệt) */
  onIndicators: () => void;
}) {
  const hm = d.world!.heatmap;
  const [fav] = useStoredList(FAV_KEY, 12);
  const [quick, setQuick] = useState<Quick>("all");
  const [group, setGroup] = useState<WorldGroup | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const [byGroup, setByGroup] = useState(true);
  const [col, setCol] = useState<string | null>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState(false);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    let r = hm.rows.filter((x) => (group === "all" || x.group === group) && (!term || x.name.toLowerCase().includes(term))
      && (quick === "all" || (quick === "strong" && isStrong(x)) || (quick === "high" && (x.pct5y?.pct ?? -1) >= 90)
        || (quick === "low" && x.pct5y != null && x.pct5y.pct <= 10) || (quick === "pinned" && fav.includes(x.key))));
    if (sort) {
      const val = (x: WorldHeatRow): number | null => sort.key === "pct" ? x.pct5y?.pct ?? null : sort.key === "name" ? null : x.cells[sort.key]?.z ?? null;
      r = [...r].sort((a, b) => {
        if (sort.key === "name") return a.name.localeCompare(b.name, "vi") * (sort.desc ? -1 : 1);
        const va = val(a), vb = val(b);
        if (va == null) return vb == null ? 0 : 1;
        if (vb == null) return -1;
        return (va - vb) * (sort.desc ? -1 : 1);
      });
    }
    return r;
  }, [hm.rows, group, q, quick, sort, fav]);
  const filtered = quick !== "all" || group !== "all" || q.trim() !== "" || sort != null;
  const reset = () => { setQuick("all"); setGroup("all"); setQ(""); setSort(null); };
  // số bộ lọc trong ngăn của điện thoại (nhóm, cách xếp, sắp xếp); ô tìm và lọc nhanh nằm ngoài ngăn
  const sheetCount = (group !== "all" ? 1 : 0) + (byGroup ? 0 : 1) + (sort ? 1 : 0);
  const grouped = byGroup && !sort;
  const list: (WorldHeatRow | { head: WorldGroup })[] = grouped
    ? WORLD_GROUPS.flatMap((g) => { const xs = rows.filter((x) => x.group === g.key); return xs.length ? [{ head: g.key }, ...xs] : []; })
    : rows;

  const high = hm.rows.filter((x) => (x.pct5y?.pct ?? -1) >= 90);
  const low = hm.rows.filter((x) => x.pct5y != null && x.pct5y.pct <= 10);
  const strong = hm.rows.filter(isStrong);
  const edges = useScrollEdges(frame, rows.length > 0);

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, k: string) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(k); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...(body.current?.querySelectorAll<HTMLElement>("tr[data-row]") ?? [])];
    const i = all.indexOf(e.currentTarget);
    all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };
  // đầu bảng dính ngay dưới hàng tab của trang (h-11 + viền), hàng menu trên cùng thêm 6,5rem
  // Tiêu đề dính dưới thanh tab của trang chỉ khi bảng không tự cuộn ngang (lg trở lên); dưới lg khung bảng là vùng cuộn
  // nên sticky tính theo khung, giữ top-0 để không hở một khoảng trên đầu bảng.
  const stick = "sticky top-0 z-10 bg-sunken lg:top-[45px] menu-top:top-[149px]";
  const hi = (k: string) => col === k && "bg-raised/40";
  const th = (k: SortKey, label: string, title?: string) => {
    const on = sort?.key === k;
    return (
      <th key={k} scope="col" aria-sort={on ? (sort!.desc ? "descending" : "ascending") : "none"} onMouseEnter={() => setCol(k)} onMouseLeave={() => setCol(null)}
        className={cx("px-2 py-2.5 font-medium", stick, k === "name" ? "left-0 z-20 pl-3 text-left md:pl-4" : "text-right", k !== "name" && hi(k))}>
        <button type="button" title={title} onClick={() => setSort(on && sort!.desc ? { key: k, desc: false } : on ? null : { key: k, desc: k !== "name" })}
          className={cx("group/th inline-flex cursor-pointer items-center gap-1 rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-macro", on && "text-fg")}>
          {label}<span aria-hidden="true" className={cx("w-2 text-[10px]", on ? "text-fg" : "text-faint opacity-0 group-hover/th:opacity-100")}>{on ? (sort!.desc ? "▼" : "▲") : "↕"}</span>
        </button>
      </th>
    );
  };
  const chip = (on: boolean) => cx("inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
    on ? "bg-raised text-fg ring-1 ring-line-strong" : "text-fg-2 hover:bg-raised hover:text-fg");

  const groupSelect: ReactNode = (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      <span className="sr-only">Nhóm chỉ số</span>
      <select value={group} onChange={(e) => setGroup(e.target.value as WorldGroup | "all")}
        className="h-9 cursor-pointer rounded-md border border-line bg-sunken px-2 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-macro">
        <option value="all">Tất cả nhóm</option>
        {WORLD_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
      </select>
    </label>
  );
  const arrange: ReactNode = (
    <span role="group" aria-label="Cách xếp" className="flex gap-0.5 rounded-md border border-line p-0.5">
      {[[true, "Theo nhóm"], [false, "Danh sách"]].map(([v, l]) => (
        <button key={String(v)} type="button" aria-pressed={byGroup === v} onClick={() => setByGroup(v as boolean)}
          className={cx("h-8 cursor-pointer rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro", byGroup === v ? "bg-raised text-fg" : "text-muted hover:text-fg")}>{l as string}</button>
      ))}
    </span>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4 max-md:gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 flex items-center gap-1.5 text-lg font-semibold text-fg">
          Bản đồ nhiệt
          {/* điện thoại: câu mô tả vào ⓘ để bảng lên sớm */}
          <span className="md:hidden"><HelpTip term="Bản đồ nhiệt" icon align="left">Thay đổi theo từng khoảng của mỗi chỉ số. Bấm dòng để mở biểu đồ.</HelpTip></span>
        </h2>
        <p className="m-0 text-[13px] text-muted max-md:hidden">Thay đổi theo từng khoảng của mỗi chỉ số. Bấm dòng để mở biểu đồ.</p>
      </div>

      {/* Điện thoại: một hàng cuộn ngang, nhãn ngắn (nhãn đầy đủ đọc cho trình đọc màn hình) */}
      <ul aria-label="Điểm đáng chú ý" className="m-0 flex list-none gap-2 p-0 text-[13px] max-md:-mx-1 max-md:overflow-x-auto max-md:px-1 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap">
        {[
          { k: "high" as Quick, label: "Phân vị 5 năm ≥ P90", short: "≥ P90", xs: high },
          { k: "low" as Quick, label: "Phân vị 5 năm ≤ P10", short: "≤ P10", xs: low },
          { k: "strong" as Quick, label: "Biến động bất thường (từ 2 lần độ lệch chuẩn)", short: "bất thường", xs: strong },
        ].map((x) => (
          <li key={x.k} className="shrink-0">
            <button type="button" onClick={() => setQuick(x.k)} disabled={!x.xs.length} aria-label={`${x.xs.length} ${x.label}`}
              title={x.xs.map((r) => r.name).join(", ") || "Không có chỉ số nào"}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-surface px-3 whitespace-nowrap text-fg-2 ring-1 ring-line transition-colors duration-150 hover:ring-line-strong focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-default disabled:opacity-60">
              <span className="font-mono font-semibold text-fg tabular-nums">{x.xs.length}</span>
              <span className="max-md:hidden">{x.label}</span><span className="md:hidden">{x.short}</span>
              {x.xs.length > 0 && <span className="max-w-48 truncate text-xs text-muted max-md:hidden">· {x.xs.slice(0, 2).map((r) => r.name).join(", ")}{x.xs.length > 2 ? "…" : ""}</span>}
            </button>
          </li>
        ))}
      </ul>

      {/* Màn rộng: lọc nhanh, tìm, nhóm, cách xếp, đặt lại trên một hàng. Điện thoại: ô tìm + nút Bộ lọc, lọc nhanh cuộn
          ngang; nhóm và cách xếp vào ngăn bộ lọc (cùng state nên đổi cỡ màn hình không mất lựa chọn). */}
      <div className="flex flex-wrap items-center gap-2 max-md:flex-col max-md:items-stretch">
        <span role="group" aria-label="Lọc nhanh" className="flex gap-0.5 max-md:order-2 max-md:-mx-1 max-md:overflow-x-auto max-md:px-1 max-md:[scrollbar-width:none] md:flex-wrap">
          {QUICK.map((x) => <button key={x.key} type="button" aria-pressed={quick === x.key} className={chip(quick === x.key)} onClick={() => setQuick(x.key)}>{x.label}</button>)}
        </span>
        <span className="flex flex-1 flex-wrap items-center gap-2 max-md:order-1 max-md:flex-nowrap sm:justify-end">
          <label className="relative flex items-center max-md:min-w-0 max-md:flex-1">
            <span className="sr-only">Tìm chỉ số</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-muted" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm chỉ số"
              className="h-9 w-full rounded-md border border-line bg-sunken pr-2 pl-8 md:w-48 text-[13px] text-fg placeholder:text-faint focus-visible:outline-2 focus-visible:outline-macro" />
          </label>
          <FilterTrigger count={sheetCount} onOpen={() => setSheet(true)} />
          <span className="contents max-md:hidden">{groupSelect}{arrange}</span>
          <button type="button" onClick={reset} disabled={!filtered}
            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-default disabled:opacity-40 max-md:hidden">
            <RotateCcw aria-hidden="true" className="size-3.5" />Đặt lại
          </button>
        </span>
      </div>
      <FilterSheet open={sheet} onClose={() => setSheet(false)} count={sheetCount} result={`${rows.length} chỉ số`}
        onReset={filtered ? reset : null}>
        <FilterGroup label="Nhóm chỉ số">{groupSelect}</FilterGroup>
        <FilterGroup label="Cách xếp">{arrange}</FilterGroup>
        {sort && (
          <FilterGroup label="Sắp xếp">
            <span className="text-[13px] text-fg-2">Theo cột {sort.key === "name" ? "Chỉ số" : sort.key === "pct" ? "Phân vị 5N" : HORIZON_SHORT[sort.key]} ({sort.desc ? "giảm dần" : "tăng dần"})</span>
            <button type="button" onClick={() => setSort(null)} className="h-8 cursor-pointer rounded-md px-2 text-xs text-muted underline-offset-2 hover:text-fg hover:underline">Bỏ sắp xếp</button>
          </FilterGroup>
        )}
      </FilterSheet>

      <div id={`${rid}-heat-legend`} hidden={rows.length === 0} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs max-md:flex-nowrap">
        <span className="flex items-center gap-1.5 whitespace-nowrap max-md:gap-1" aria-label="Chú giải màu: 7 mức từ giảm mạnh tới tăng mạnh, giữa là trong biên độ thường lệ">
          <span className="text-fg-2">Giảm<span className="max-md:hidden"> mạnh</span></span>
          {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
            <span key={t} aria-hidden="true" title={LEVEL_WORD[String(t)]} className={cx("h-3.5 w-6 rounded-sm ring-1 ring-line ring-inset max-md:w-4", HEAT[String(t)])} />
          ))}
          <span className="text-fg-2">Tăng<span className="max-md:hidden"> mạnh</span></span>
          <span className="ml-2 text-fg-2 max-sm:hidden"><span className="font-mono text-muted">—</span> chưa có số</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-fg-2">
          Cách đọc
          <HelpTip term="Cách đọc bản đồ nhiệt" icon align="right">
            Màu theo cường độ so với biến động thường lệ của chính chỉ số: thay đổi chia độ lệch chuẩn các thay đổi cùng khoảng
            trong 5 năm, ngưỡng 0,5 / 1 / 2 lần cho ba mức mỗi phía. Màu chỉ nói chiều biến động (tăng xanh, giảm đỏ), không nói
            tốt hay xấu với Việt Nam. Lãi suất, lợi suất đổi bằng bps; giá, chỉ số đổi bằng %. Ô “—”: chưa đủ số để so, hoặc chỉ
            số theo tháng, quý không có kỳ 1D, 1W. Phân vị 5N: vị trí của số mới nhất trong các quan sát 5 năm (P0 thấp nhất, P100 cao nhất).
          </HelpTip>
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyHeat
          title={quick === "pinned" && !fav.length ? "Chưa ghim chỉ số nào"
            : q.trim() ? `Không có chỉ số khớp “${q.trim()}”`
            : group !== "all" ? `Nhóm ${WORLD_GROUPS.find((g) => g.key === group)?.label ?? ""} chưa có chỉ số trên bản đồ nhiệt`
            : "Không có chỉ số nào khớp bộ lọc"}
          desc={quick === "pinned" && !fav.length ? "Ghim chỉ số bằng ngôi sao ở thẻ Chỉ số chính của Tổng quan hoặc ở tab Chỉ số."
            : "Bản đồ nhiệt chỉ gồm chỉ số đủ số liệu để tính thay đổi theo khoảng. Danh sách đầy đủ ở tab Chỉ số."}
          onIndicators={onIndicators} onReset={filtered ? reset : null} />
      ) : (
        <div className="relative">
        <div ref={frame} className="scroll-thin relative overflow-x-auto rounded-lg border border-line bg-surface lg:overflow-x-visible">
          {/* Điện thoại: cột tên dính hẹp (132px), cột Hiện tại 80px để thấy ngay ít nhất một kỳ biến động; màn rộng giữ tỷ lệ cũ */}
          <table className="w-full min-w-[680px] table-fixed border-collapse text-[13px] tabular-nums md:min-w-[920px]" aria-describedby={`${rid}-heat-legend`}>
            <colgroup>
              <col className="w-[132px] md:w-[22%]" /><col className="w-[80px] md:w-[13%]" />
              {hm.horizons.map((h) => <col key={h} />)}
              <col className="w-[96px] md:w-[17%]" />
            </colgroup>
            <thead className="text-xs text-fg-2">
              <tr>
                {th("name", "Chỉ số")}
                <th scope="col" className={cx("px-2 py-2.5 text-right font-medium", stick)}>Hiện tại</th>
                {hm.horizons.map((h) => th(h, HORIZON_SHORT[h], hm.labels[h]))}
                {th("pct", "Phân vị 5N", "Vị trí của số mới nhất trong các quan sát 5 năm gần nhất")}
              </tr>
            </thead>
            <tbody ref={body}>
              {list.map((r) => "head" in r ? (
                <tr key={`h-${r.head}`} className="border-t border-line">
                  <th colSpan={hm.horizons.length + 3} scope="colgroup" className="sticky left-0 bg-sunken/70 px-4 py-1.5 text-left text-xs font-semibold text-fg-2">
                    {hm.groups[r.head]}
                  </th>
                </tr>
              ) : (
                <tr key={r.key} data-row tabIndex={0} onClick={() => onPick(r.key)} onKeyDown={(e) => onKey(e, r.key)}
                  aria-label={`${r.name}, ${worldValue(r.value, r.unit, r.key)}. Mở biểu đồ`}
                  className="group cursor-pointer border-t border-line transition-colors duration-150 hover:bg-raised/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro">
                  <th scope="row" className="sticky left-0 z-[5] bg-surface py-2 pr-2 pl-3 text-left font-medium group-hover:bg-raised md:pl-4 max-md:shadow-[1px_0_0_var(--color-line)]">
                    <span className="block truncate text-fg" title={r.name}>{r.name}</span>
                    <span className="block text-xs font-normal text-muted tabular-nums">{worldPeriod(r.date, r.freq)}{r.stale ? " · chậm cập nhật" : ""}</span>
                  </th>
                  <td className="px-2 py-2 text-right font-mono font-semibold whitespace-nowrap text-fg">{worldValue(r.value, r.unit, r.key)}</td>
                  {hm.horizons.map((h) => {
                    const c = r.cells[h];
                    if (!c) {
                      return (
                        <td key={h} onMouseEnter={() => setCol(h)} onMouseLeave={() => setCol(null)}
                          className={cx("px-2 py-2 text-right text-faint", hi(h))}
                          title={r.freq !== "D" && (h === "1d" || h === "1w") ? "Chỉ số theo tháng, quý: không có biến động ngày, tuần" : "Không đủ số liệu để so"}>—</td>
                      );
                    }
                    const d2 = dirOf(c.change);
                    return (
                      <td key={h} title={tip(r, h, hm.labels[h], c)} onMouseEnter={() => setCol(h)} onMouseLeave={() => setCol(null)}
                        className={cx("px-2 py-2 text-right font-mono text-xs whitespace-nowrap", HEAT[String(level(c.z))], col === h && "ring-1 ring-line-strong ring-inset group-hover:ring-2 group-hover:ring-fg-2/70")}>
                        <span className="sr-only">{d2 ? DIR_WORD[d2] : ""} </span>{worldChange(c.change, r.change_kind, r.unit, r.rate)}
                      </td>
                    );
                  })}
                  <td className={cx("px-3 py-2", hi("pct"))} onMouseEnter={() => setCol("pct")} onMouseLeave={() => setCol(null)}
                    title={r.pct5y ? `P${Math.round(r.pct5y.pct)}: ${fmtDate(r.pct5y.first)} – ${fmtDate(r.pct5y.last)}, ${r.pct5y.n} quan sát, thấp nhất ${worldValue(r.pct5y.min, r.unit, r.key)}, cao nhất ${worldValue(r.pct5y.max, r.unit, r.key)}` : "Chưa đủ 5 năm số liệu"}>
                    {r.pct5y ? (
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className="relative h-1.5 min-w-0 flex-1 rounded-full bg-sunken">
                          <span className="absolute inset-y-0 left-[10%] w-[80%] border-x border-line-strong" />
                          <span className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-macro ring-2 ring-surface" style={{ left: `${r.pct5y.pct}%` }} />
                        </span>
                        <span className="w-8 text-right font-mono text-xs text-fg-2">P{Math.round(r.pct5y.pct)}</span>
                      </span>
                    ) : <span className="text-faint">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          {/* dải mờ báo còn cột bên phải, bên trái khi bảng cuộn ngang */}
          <span aria-hidden="true" className={cx("pointer-events-none absolute inset-y-px right-px w-6 rounded-r-lg bg-gradient-to-l from-surface to-transparent transition-opacity duration-150", edges.r ? "opacity-100" : "opacity-0")} />
          <span aria-hidden="true" className={cx("pointer-events-none absolute inset-y-px left-[132px] w-4 bg-gradient-to-r from-bg/40 to-transparent transition-opacity duration-150 md:hidden", edges.l ? "opacity-100" : "opacity-0")} />
        </div>
      )}
    </div>
  );
}

/** Trạng thái trống của bảng: biểu tượng biểu đồ, một dòng nói rõ vì sao trống, nút sang tab Chỉ số và đặt lại bộ lọc. */
function EmptyHeat({ title, desc, onIndicators, onReset }: { title: string; desc: string; onIndicators: () => void; onReset: (() => void) | null }) {
  const pill = "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro";
  return (
    <div role="status" className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface px-6 py-10 text-center">
      <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-raised/60 text-muted ring-1 ring-line">
        <ChartNoAxesColumn className="size-5" />
      </span>
      <div className="flex max-w-md flex-col gap-1">
        <p className="m-0 text-sm font-semibold text-fg">{title}</p>
        <p className="m-0 text-[13px] leading-relaxed text-muted">{desc}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={onIndicators} className={cx(pill, "bg-raised/60 text-fg hover:bg-raised")}>
          Chuyển sang tab Chỉ số<ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
        {onReset && (
          <button type="button" onClick={onReset} className={cx(pill, "text-muted hover:text-fg")}>
            <RotateCcw className="size-3.5" aria-hidden="true" />Đặt lại bộ lọc
          </button>
        )}
      </div>
    </div>
  );
}
