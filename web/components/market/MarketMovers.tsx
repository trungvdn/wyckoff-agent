"use client";

// Động lực thị trường: bản đồ nhiệt theo ngành (60%) và cổ phiếu tác động VN-Index (40%). Số liệu của phiên đã đóng mới
// nhất trong cache/ (`/api/market/breadth`): % thay đổi, vốn hóa, giá trị, đóng góp điểm ước tính đều do server tính;
// ở đây chỉ chia ô (lib/treemap.ts) và tô màu.
//
// Bản đồ nhiệt đo khung bằng callback ref: mỗi lần khung được gắn lại (đổi bộ lọc về trạng thái trống rồi quay lại, mở
// toàn màn hình) đều gắn ResizeObserver mới, và bỏ qua kích thước 0 (khung vừa bị gỡ khỏi trang). Lỗi cũ: observer gắn
// một lần theo dữ liệu, khung bị gỡ thì báo 0×0 và giữ nguyên, quay lại bộ lọc có mã thì không vẽ ô nào.
import { ChevronRight, Grid2x2, Maximize2, Minimize2, Scale } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { fmtChange, fmtChangePct, fmtCompactVnd, fmtInt, fmtPrice, fmtRatio } from "@/lib/format";
import { squarify } from "@/lib/treemap";
import type { BreadthScope, BreadthStock, MarketBreadth } from "@/lib/types";
import type { Load } from "./useMarketData";
import { DataTag, Method, Panel, PanelEmpty, PanelError, Segmented, STATE_META, tone, type DataScope } from "./parts";
import { useQuickView } from "./QuickView";

const SCOPE_OPTIONS: { id: BreadthScope; label: string }[] = [
  { id: "HOSE", label: "HOSE" }, { id: "VN30", label: "VN30" }, { id: "HNX", label: "HNX" }, { id: "UPCOM", label: "UPCoM" },
];
type SizeBy = "cap" | "val" | "eq";
const SIZE_OPTIONS: { id: SizeBy; label: string; title: string }[] = [
  { id: "cap", label: "Vốn hóa", title: "Diện tích ô theo vốn hóa" },
  { id: "val", label: "GTGD", title: "Diện tích ô theo giá trị giao dịch" },
  { id: "eq", label: "Đồng đều", title: "Mọi mã cùng diện tích" },
];
const MAX_TILES = 160;          // ô nhiều hơn thì bỏ bớt mã nhỏ (ô quá nhỏ không đọc được)

export const inScope = (x: BreadthStock, scope: BreadthScope) => (scope === "VN30" ? x.vn30 : x.ex === scope);

/** Bậc màu theo % thay đổi (ngưỡng cố định, đối xứng): 0–1%, 1–2%, 2–4%, từ 4%. Trần, sàn, tham chiếu dùng màu riêng. */
const STEPS = [1, 2, 4];
const MIX = [30, 46, 62, 80];
function level(p: number): number {
  const a = Math.abs(p);
  return a < STEPS[0] ? 0 : a < STEPS[1] ? 1 : a < STEPS[2] ? 2 : 3;
}
function tileStyle(x: BreadthStock): CSSProperties {
  if (x.st === "ceiling") return { background: "color-mix(in oklab, var(--color-ceiling) 72%, var(--color-bg))" };
  if (x.st === "floor") return { background: "color-mix(in oklab, var(--color-floor) 72%, var(--color-bg))" };
  if (x.st === "unchanged") return { background: "color-mix(in oklab, var(--color-ref) 26%, var(--color-bg))" };
  return { background: `color-mix(in oklab, var(--color-${x.p > 0 ? "pos" : "neg"}) ${MIX[level(x.p)]}%, var(--color-bg))` };
}
const LEGEND: { label: string; style: CSSProperties }[] = [
  ...[3, 2, 1].map((i) => ({ label: `-${i === 3 ? "4" : STEPS[i - 1]}%`, style: { background: `color-mix(in oklab, var(--color-neg) ${MIX[i]}%, var(--color-bg))` } })),
  { label: "0", style: { background: "color-mix(in oklab, var(--color-ref) 26%, var(--color-bg))" } },
  ...[1, 2, 3].map((i) => ({ label: `+${i === 3 ? "4" : STEPS[i - 1]}%`, style: { background: `color-mix(in oklab, var(--color-pos) ${MIX[i]}%, var(--color-bg))` } })),
];

/** Kích thước khung (callback ref): gắn observer mới mỗi lần phần tử đổi, bỏ qua 0×0. */
function useBox() {
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const el = useRef<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    ro.current?.disconnect();
    el.current = node;
    if (!node) return;
    const measure = () => {
      const w = node.clientWidth, h = node.clientHeight;
      if (w > 0 && h > 0) setDims((d) => (d.w === w && d.h === h ? d : { w, h }));
    };
    measure();
    ro.current = new ResizeObserver(measure);
    ro.current.observe(node);
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);
  return { ref, el, dims };
}

type Tip = { x: number; y: number; s: BreadthStock } | null;

export function MarketHeatmap({ breadth, scope: dataScope, onRetry }: { breadth: Load<MarketBreadth>; scope: DataScope | null; onRetry: () => void }) {
  const b = breadth.data;
  const quick = useQuickView();
  const [scope, setScope] = useState<BreadthScope>("HOSE");
  const [sizeBy, setSizeBy] = useState<SizeBy>("cap");
  const [sector, setSector] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip>(null);
  const [hoverSec, setHoverSec] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const shell = useRef<HTMLElement | null>(null);
  const { ref: boxRef, el: boxEl, dims } = useBox();

  const labels = useMemo(() => new Map((b?.sectors ?? []).map((s) => [s.id, s.label])), [b]);
  const secChange = useMemo(() => new Map((b?.sectors ?? []).map((s) => [s.id, s.change["1d"]])), [b]);
  const size = useCallback((x: BreadthStock) => (sizeBy === "cap" ? x.cap ?? 0 : sizeBy === "val" ? x.val : 1), [sizeBy]);
  const inView = useMemo(() => (b?.stocks ?? []).filter((x) => inScope(x, scope)), [b, scope]);
  const picked = useMemo(() => {
    const rows = inView.filter((x) => (!sector || x.sec === sector) && size(x) > 0);
    return [...rows].sort((a, c) => (sizeBy === "eq" ? Math.abs(c.p) - Math.abs(a.p) : size(c) - size(a))).slice(0, MAX_TILES);
  }, [inView, sector, size, sizeBy]);
  const missingSize = sizeBy === "cap" ? inView.filter((x) => !(x.cap && x.cap > 0)).length : 0;

  const layout = useMemo(() => {
    const { w, h } = dims;
    if (!w || !h || !picked.length) return [];
    const groups = new Map<string, BreadthStock[]>();
    for (const x of picked) groups.set(x.sec, [...(groups.get(x.sec) ?? []), x]);
    const secs = [...groups.entries()].map(([id, items]) => ({ id, items, total: items.reduce((a, x) => a + size(x), 0) }));
    return squarify(secs, (g) => g.total, { x: 0, y: 0, w, h }).map((g) => {
      const head = g.w > 64 && g.h > 40 ? 18 : 0;
      return { ...g, head, tiles: squarify(g.item.items, size, { x: g.x + 1, y: g.y + head + 1, w: Math.max(0, g.w - 2), h: Math.max(0, g.h - head - 2) }) };
    });
  }, [picked, dims, size]);

  // Toàn màn hình của riêng thẻ bản đồ nhiệt
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current && shell.current != null);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shell.current?.requestFullscreen?.().catch(() => {});
  };
  const pickScope = (v: BreadthScope) => { setScope(v); setSector(null); setTip(null); };
  const scopeLabel = SCOPE_OPTIONS.find((o) => o.id === scope)!.label;
  const sizeLabel = sizeBy === "cap" ? "vốn hóa" : sizeBy === "val" ? "GTGD" : "biến động";

  return (
    <div ref={(n) => { shell.current = n; }} className={cx("flex min-w-0", full && "bg-bg p-4")}>
      <Panel id="heatmap-h" title={<>Bản đồ nhiệt{b && picked.length > 0 && <span className="text-sm font-normal text-fg-2 tabular-nums" title={`Hiện ${fmtInt(picked.length)} trên ${fmtInt(inView.length)} mã ${scopeLabel} có giá phiên này: tối đa ${MAX_TILES} mã lớn nhất theo ${sizeLabel}${missingSize ? `, bỏ ${fmtInt(missingSize)} mã chưa có số cổ phiếu lưu hành` : ""}. Không phải toàn bộ thị trường khi số mã hiện ít hơn tổng.`}> · {fmtInt(picked.length)}/{fmtInt(inView.length)} mã</span>}</>} icon={<Grid2x2 />} tag={<DataTag scope={dataScope} />} className={cx("w-full", full ? "h-full" : "min-h-[540px]")}
        method={<Method>Mỗi ô là một mã, nhóm theo ngành (phân ngành theo Paper2Pro). Diện tích theo vốn hóa (cổ phiếu lưu hành × giá), giá trị giao dịch ước tính (giá × khối lượng khớp lệnh) hoặc đồng đều; màu theo % thay đổi so với tham chiếu, bậc 1%, 2%, 4%; trần, sàn, đứng giá có màu riêng. Rổ VN30 theo danh sách thành phần Paper2Pro cập nhật theo kỳ, không phải 30 mã vốn hóa lớn nhất. Hiện tối đa {MAX_TILES} mã lớn nhất theo tiêu chí đang chọn.</Method>}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Phạm vi" value={scope} onChange={pickScope} options={SCOPE_OPTIONS} />
            <Segmented label="Kích thước ô theo" value={sizeBy} onChange={(v) => { setSizeBy(v); setTip(null); }} options={SIZE_OPTIONS} />
            <button type="button" onClick={toggleFull} aria-pressed={full} aria-label={full ? "Thoát toàn màn hình" : "Xem bản đồ nhiệt toàn màn hình"} title={full ? "Thoát toàn màn hình (Esc)" : "Toàn màn hình"}
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:text-fg max-sm:size-11">
              {full ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
            </button>
          </div>
        }
        note={b ? <>{scopeLabel}{sector ? ` · ${labels.get(sector) ?? "Khác"}` : ""}: {fmtInt(picked.length)}/{fmtInt(inView.length)} mã, sắp theo {sizeLabel}{missingSize ? `; ${fmtInt(missingSize)} mã chưa có số cổ phiếu lưu hành nên không có ô` : ""}. Bấm tên ngành để xem riêng, bấm mã để xem nhanh.</> : null}>
        <div className="flex min-h-7 flex-wrap items-center gap-x-1 gap-y-1 text-[13px]">
          <nav aria-label="Đường dẫn ngành" className="flex items-center gap-1">
            <button type="button" onClick={() => setSector(null)} disabled={!sector}
              className={cx("h-7 rounded-md px-1.5", sector ? "cursor-pointer text-pos hover:underline" : "cursor-default font-semibold text-fg")}>
              Tất cả ngành
            </button>
            {sector && (<><ChevronRight aria-hidden="true" className="size-3.5 text-muted" /><span className="font-semibold text-fg" aria-current="page">{labels.get(sector) ?? "Khác"}</span></>)}
          </nav>
          <ul aria-label="Thang màu theo % thay đổi" className="m-0 ml-auto flex list-none items-center gap-0.5 p-0 text-xs text-muted">
            {LEGEND.map((l) => (
              <li key={l.label} className="flex flex-col items-center gap-0.5">
                <span className="h-3.5 w-9 rounded-sm max-sm:w-7" style={l.style} aria-hidden="true" />
                <span className="tabular-nums">{l.label}</span>
              </li>
            ))}
          </ul>
        </div>
        {breadth.loading && !b ? <div aria-hidden="true" className={cx("w-full flex-1 animate-shimmer rounded-lg bg-[linear-gradient(90deg,var(--color-sunken),var(--color-raised),var(--color-sunken))] bg-[length:200%_100%]", full ? "h-full" : "h-[400px] sm:h-[440px]")} />
          : breadth.error && !b ? <PanelError message={breadth.error} onRetry={onRetry} />
          : !picked.length ? (
            <PanelEmpty>
              {sizeBy === "cap" && inView.length > 0
                ? <>Các mã {scopeLabel} chưa có số cổ phiếu lưu hành nên chưa vẽ được theo vốn hóa.
                    <button type="button" onClick={() => setSizeBy("val")} className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-line-strong px-3 text-[13px] text-fg-2 hover:text-fg max-sm:h-11">Xem theo GTGD</button></>
                : <>Chưa có mã nào của {scopeLabel}{sector ? ` trong ngành ${labels.get(sector) ?? "Khác"}` : ""} ở phiên gần nhất.</>}
            </PanelEmpty>
          )
          : (
            <div ref={boxRef} className={cx("relative w-full flex-1 overflow-hidden rounded-lg bg-sunken", full ? "min-h-0" : "min-h-[400px] sm:min-h-[440px]")}
              onMouseLeave={() => setTip(null)} aria-busy={!layout.length}>
              {layout.map((g) => (
                <div key={g.item.id}>
                  {g.head > 0 && (
                    <button type="button" onClick={() => setSector(sector ? null : g.item.id)}
                      onMouseEnter={() => setHoverSec(g.item.id)} onMouseLeave={() => setHoverSec(null)} onFocus={() => setHoverSec(g.item.id)} onBlur={() => setHoverSec(null)} title={`${labels.get(g.item.id) ?? "Khác"}: ${fmtInt(g.item.items.length)} mã trên bản đồ${secChange.get(g.item.id) != null ? `, ngành ${fmtChangePct(secChange.get(g.item.id)!)} phiên gần nhất` : ""}. ${sector ? "Bấm để về tất cả ngành" : "Bấm để xem riêng ngành"}`}
                      className="absolute z-10 flex cursor-pointer items-center gap-1 truncate px-1.5 text-left text-xs leading-[18px] font-semibold text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos"
                      style={{ left: g.x, top: g.y, width: g.w }}>
                      <span className="truncate">{labels.get(g.item.id) ?? "Khác"}</span>
                      {g.w > 140 && <span className="font-normal text-muted tabular-nums">{fmtInt(g.item.items.length)}</span>}
                    </button>
                  )}
                  {g.tiles.map((t) => {
                    const s = t.item;
                    const show = t.w >= 34 && t.h >= 20;
                    const big = t.w > 92 && t.h > 54;
                    return (
                      <button key={s.s} type="button" data-qv={s.s} onClick={() => quick.open(s.s)}
                        aria-label={`${s.s} ${fmtChangePct(s.p)}, xem nhanh`}
                        onMouseMove={(e) => { const r = boxEl.current!.getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, s }); }}
                        onFocus={() => setTip({ x: t.x + t.w / 2, y: t.y + t.h, s })} onBlur={() => setTip(null)}
                        className={cx("absolute flex cursor-pointer flex-col items-center justify-center overflow-hidden border border-bg/80 text-center leading-tight text-fg outline-offset-[-2px] transition-[filter,opacity] duration-150 hover:brightness-125 focus-visible:outline-2 focus-visible:outline-fg",
                          hoverSec && hoverSec !== s.sec && "opacity-35")}
                        style={{ left: t.x, top: t.y, width: t.w, height: t.h, ...tileStyle(s) }}>
                        {show && <span className={cx("font-semibold", big ? "text-base" : t.w > 52 ? "text-[13px]" : "text-xs")}>{s.s}</span>}
                        {show && t.h > 36 && <span className={cx("tabular-nums opacity-90", big ? "text-[13px]" : "text-xs")}>{fmtChangePct(s.p)}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
              {tip && (
                <div role="tooltip" className="pointer-events-none absolute z-20 w-60 rounded-lg border border-line-strong bg-raised p-3 text-[13px] shadow-xl"
                  style={{ left: Math.max(4, Math.min(tip.x + 14, dims.w - 244)), top: tip.y + 18 > dims.h - 196 ? Math.max(4, tip.y - 196) : tip.y + 18 }}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-semibold text-fg">{tip.s.s}</span>
                    <span className={cx("font-semibold tabular-nums", STATE_META[tip.s.st].text)}>{fmtChangePct(tip.s.p)}</span>
                  </div>
                  <div className="truncate text-xs text-muted">{tip.s.n ?? "—"} · {labels.get(tip.s.sec) ?? "Khác"}</div>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
                    <dt className="text-muted">Giá</dt><dd className="m-0 text-right text-fg">{fmtPrice(tip.s.c)} <span className="text-muted">/ TC {fmtPrice(tip.s.r)}</span></dd>
                    <dt className="text-muted">GTGD</dt><dd className="m-0 text-right text-fg">{fmtCompactVnd(tip.s.val)}</dd>
                    <dt className="text-muted">KL so TB20</dt><dd className={cx("m-0 text-right", tip.s.vr != null && tip.s.vr >= 2 ? "font-semibold text-notice-warn" : "text-fg")}>{tip.s.vr != null ? `×${fmtRatio(tip.s.vr)}` : "—"}</dd>
                    <dt className="text-muted">Vốn hóa</dt><dd className="m-0 text-right text-fg">{fmtCompactVnd(tip.s.cap)}</dd>
                    <dt className="text-muted">Ô theo</dt><dd className="m-0 text-right text-fg-2">{sizeLabel}{sizeBy === "eq" ? " (đều nhau)" : ""}</dd>
                    {tip.s.ctb != null && (<><dt className="text-muted">Đóng góp</dt><dd className={cx("m-0 text-right", tone(tip.s.ctb))}>{fmtChange(tip.s.ctb)} điểm</dd></>)}
                  </dl>
                </div>
              )}
            </div>
          )}
      </Panel>
    </div>
  );
}

export function IndexContribution({ breadth, scope, onRetry }: { breadth: Load<MarketBreadth>; scope: DataScope | null; onRetry: () => void }) {
  const b = breadth.data;
  const ctb = b?.contribution;
  const quick = useQuickView();
  const by = useMemo(() => new Map((b?.stocks ?? []).map((x) => [x.s, x])), [b]);
  const [count, setCount] = useState<"5" | "10">("5");
  const n = Number(count);
  const up = (ctb?.gainers ?? []).slice(0, n).map((s) => by.get(s)).filter((x): x is BreadthStock => !!x);
  const down = (ctb?.losers ?? []).slice(0, n).map((s) => by.get(s)).filter((x): x is BreadthStock => !!x);
  const max = Math.max(0.01, ...[...up, ...down].map((x) => Math.abs(x.ctb ?? 0)));
  const sum = (xs: BreadthStock[]) => xs.reduce((a, x) => a + (x.ctb ?? 0), 0);
  const top3 = [...up, ...down].sort((a, c) => Math.abs(c.ctb ?? 0) - Math.abs(a.ctb ?? 0)).slice(0, 3);
  const row = (x: BreadthStock) => {
    const v = x.ctb ?? 0;
    const w = `${Math.max(2, (Math.abs(v) / max) * 100)}%`;
    return (
      <li key={x.s}>
        <button type="button" data-qv={x.s} onClick={() => quick.open(x.s)} title={`${x.n ?? x.s}: ${fmtChangePct(x.p)}, ${fmtChange(v)} điểm (ước tính). Bấm để xem nhanh`}
          className="grid min-h-9 w-full cursor-pointer grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)_64px] items-center gap-0 rounded-md px-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos max-sm:min-h-11">
          <span className="flex flex-col leading-tight">
            <span className="font-semibold text-fg">{x.s}</span>
            <span className={cx("text-xs tabular-nums", tone(x.p))}>{fmtChangePct(x.p)}</span>
          </span>
          <span className="flex h-full items-center justify-end border-r border-line-strong pr-px">{v < 0 && <span className="h-4 rounded-l-sm bg-neg/85" style={{ width: w }} />}</span>
          <span className="flex h-full items-center justify-start pl-px">{v > 0 && <span className="h-4 rounded-r-sm bg-pos/85" style={{ width: w }} />}</span>
          <span className={cx("text-right font-semibold tabular-nums", tone(v))}>{fmtChange(v)}</span>
        </button>
      </li>
    );
  };
  return (
    <Panel id="contrib-h" title="Tác động lên VN-Index" icon={<Scale />} tag={<DataTag scope={scope} />}
      method={<Method>Điểm mỗi mã đóng góp (ước tính) = điểm tham chiếu × số cổ phiếu lưu hành × (giá − tham chiếu) / tổng vốn hóa tham chiếu của các mã HOSE có dữ liệu. Chưa điều chỉnh tỷ lệ tự do chuyển nhượng nên là số gần đúng; tổng ước tính được đặt cạnh thay đổi thật của VN-Index để đối chiếu.</Method>}
      aside={<Segmented label="Số mã mỗi chiều" value={count} onChange={setCount} options={[{ id: "5", label: "Top 5" }, { id: "10", label: "Top 10" }]} />}
      note={ctb ? <>Tổng ước tính của {fmtInt(ctb.covered)} mã HOSE: <span className={cx("font-medium tabular-nums", tone(ctb.estimated))}>{fmtChange(ctb.estimated)}</span> điểm; thay đổi thật của VN-Index: <span className={cx("font-medium tabular-nums", tone(ctb.actual))}>{fmtChange(ctb.actual)}</span> điểm.</> : null}>
      {breadth.loading && !b ? <div aria-hidden="true" className="flex flex-col gap-1.5">{Array.from({ length: 11 }, (_, i) => <span key={i} className="h-9 animate-shimmer rounded-md bg-[linear-gradient(90deg,var(--color-sunken),var(--color-raised),var(--color-sunken))] bg-[length:200%_100%]" />)}</div>
        : breadth.error && !b ? <PanelError message={breadth.error} onRetry={onRetry} />
        : !ctb ? <PanelEmpty>Chưa tính được đóng góp điểm của phiên này: thiếu số cổ phiếu lưu hành hoặc điểm VN-Index của phiên.</PanelEmpty>
        : (
          <div className="flex flex-col gap-3">
            {top3.length > 0 && (
              <p className="m-0 rounded-lg bg-sunken px-3 py-2 text-[13px] leading-relaxed text-fg-2">
                Ba mã tác động lớn nhất: {top3.map((x, i) => (
                  <span key={x.s}>{i > 0 && ", "}<span className="font-semibold text-fg">{x.s}</span> <span className={cx("tabular-nums", tone(x.ctb))}>{fmtChange(x.ctb)}</span></span>
                ))} điểm.
              </p>
            )}
            {/* Chiều cao cố định bằng Top 5 (không nhảy layout khi đổi); Top 10 cuộn bên trong, tiêu đề nhóm dính trên */}
            <div className="max-h-[436px] overflow-y-auto overscroll-contain pr-1 max-sm:max-h-[520px]" tabIndex={n > 5 ? 0 : undefined} aria-label={n > 5 ? "Danh sách tác động, cuộn để xem thêm" : undefined}>
              <Group title="Kéo tăng" total={sum(up)} rows={up} empty="Không có mã nào đóng góp dương." render={row} />
              <Group title="Kéo giảm" total={sum(down)} rows={down} empty="Không có mã nào đóng góp âm." render={row} />
              {/* Gợi ý còn mục bên dưới khi Top 10 dài hơn khung */}
              {n > 5 && <div aria-hidden="true" className="pointer-events-none sticky bottom-0 -mt-6 h-6 bg-linear-to-t from-surface to-transparent" />}
            </div>
          </div>
        )}
    </Panel>
  );
}

function Group({ title, total, rows, empty, render }: { title: string; total: number; rows: BreadthStock[]; empty: string; render: (x: BreadthStock) => React.ReactNode }) {
  return (
    <div className="pb-2">
      <div className="sticky top-0 z-10 mb-1 flex items-baseline justify-between bg-surface px-1.5 py-1 text-xs text-muted">
        <span className="font-medium">{title} · {rows.length} mã</span>
        <span>Tổng <span className={cx("font-semibold tabular-nums", tone(total))}>{fmtChange(total)}</span> điểm</span>
      </div>
      {rows.length ? <ul className="m-0 flex list-none flex-col p-0">{rows.map(render)}</ul> : <p className="m-0 px-1.5 text-sm text-muted">{empty}</p>}
    </div>
  );
}
