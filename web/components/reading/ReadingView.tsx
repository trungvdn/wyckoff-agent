"use client";

// Hồ sơ Wyckoff `/co-phieu/<mã>/ho-so` (docs/wyckoff-reading.md): đọc một mã theo sáu bước, biểu đồ đổi lớp theo bước,
// rồi hai giả thuyết, mốc giá và hai khung kế hoạch. Số liệu từ `/api/analysis/{mã}/reading`.
import { ChartCandlestick } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { StatusPill, TickerForm } from "@/components/layout/Header";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { fmtDate, fmtPct2, fmtPrice } from "@/lib/format";
import { readingHref, symbolHref } from "@/lib/market";
import type { ChartMode, WyckoffReading } from "@/lib/reading";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import { Evidence, PriceRuler } from "./Evidence";
import { HistoryChart } from "./HistoryChart";
import { Plans } from "./Plans";
import { ReadingChart } from "./ReadingChart";
import { LEAN_TONE } from "./readingText";
import { StepPanel, type PanelState } from "./StepPanel";

function initialState(data: WyckoffReading): PanelState {
  const events = data.structure.events;
  const signal = events.findLastIndex((e) => e.i != null && e.status === "confirmed");
  const notable = data.notable?.findLast((i) => (data.sessions?.[i].effort ?? 0) >= 1.5) ?? data.notable?.at(-1);
  return { chapter: null, step: 0, sub: "main", eventKey: Math.max(0, signal), bar: notable ?? data.bars.length - 1, role: "buying", option: "wait", practice: false, votes: {} };
}

export function ReadingView({ data }: { data: WyckoffReading }) {
  const [state, setState] = useState(() => initialState(data));
  const set = (patch: Partial<PanelState>) => setState((s) => ({ ...s, ...patch }));
  const items = data.plans?.items ?? [];
  // Lựa chọn Spring, LPS của bước Quyết định và thẻ kế hoạch của hệ thống đi cùng nhau
  const [planIndex, setPlanIndex] = useState(0);
  const plan = items.find((p) => p.id === state.option) ?? null;
  const chart = useRef<HTMLElement>(null);

  const step = data.steps[state.step];
  const hidden = (i: number) => state.practice && i < 5 && state.votes[i] == null;
  const reading = state.practice && [0, 1, 2, 3, 4].some(hidden);
  const mode: ChartMode = step.answer == null || hidden(state.step) ? (step.id === "context" ? "index" : "wait")
    : step.id === "context" ? (state.sub === "alt" ? "rs" : state.sub === "history" && data.context.history ? "history" : "index")
    : step.id === "structure" ? (state.sub === "alt" && data.structure.cause ? "cause" : "events")
    : step.id === "decision" ? (plan ? "plan" : "wait") : step.id;
  const b = data.bars[data.bars.length - 1], change = data.change_pct;

  function pick(i: number) {
    if (mode === "effort") return set({ bar: Math.max(1, i) });
    const near = data.structure.events.map((e, k) => ({ k, d: e.i == null ? 99 : Math.abs(e.i - i) })).sort((x, y) => x.d - y.d)[0];
    if (near && near.d < 5) set({ eventKey: near.k });
  }
  function change2(patch: Partial<PanelState>) {
    set(patch);
    if (patch.option) { const k = items.findIndex((x) => x.id === patch.option); if (k >= 0) setPlanIndex(k); }
    if (patch.step != null) showChart();
  }
  const scrollTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  // Màn hẹp: biểu đồ nằm dưới sáu nút bước, đổi bước thì đưa biểu đồ vào tầm nhìn
  const showChart = () => { if (matchMedia("(max-width: 1080px)").matches) scrollTo(chart.current); };
  const toPlans = () => scrollTo(document.getElementById("ke-hoach"));
  const event = data.structure.events[state.eventKey];
  const company = [data.name ?? (data.symbol === "DEMO" ? "Mã mẫu, dữ liệu tổng hợp" : null), data.exchange].filter(Boolean).join(", ");

  return (
    <div className={cx("wy-terminal flex flex-col gap-4 pb-16", WORKSPACE_FONT_CLASS)}>
      <SetStatus kind="ok" text={`Dữ liệu tới ${fmtDate(data.as_of)}`} />
      {/* Đầu trang: mã và giá cùng hàng với nhóm nút, tên công ty ở dưới, rồi câu nhận định. Mọi dòng thẳng lề trái với
          khung sáu bước; ở màn rộng các nút cao bằng nhau (32px) */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-sm:w-full">
            <div className="flex flex-wrap items-center gap-x-3 leading-8 tabular-nums">
              <b className="text-[22px] font-bold tracking-tight">{data.symbol}</b>
              <WatchToggle symbol={data.symbol} compact className="-mx-2 -my-1" />
              <b className="text-[22px] font-semibold tracking-tight">{fmtPrice(b.c)}</b>
              <span className={cx("text-sm font-semibold", change > 0 ? "text-pos" : change < 0 ? "text-neg" : "text-ref")}>{fmtPct2(change)}</span>
            </div>
            <p className="m-0 flex flex-wrap gap-x-3 text-[13px] text-muted tabular-nums">
              {company && <span className="min-w-0 truncate">{company}</span>}
              <span className="whitespace-nowrap text-faint">Đóng cửa {fmtDate(data.as_of)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-wide:w-full">
            <StatusPill inline quietOk />
            <div className="min-w-0 flex-1 max-sm:flex-none max-sm:basis-full wide:flex-none"><TickerForm current={data.symbol} tf={data.timeframe} reading terminal inputId="ticker-reading" /></div>
            <nav aria-label="Khung thời gian" className="flex h-10 rounded-lg border border-line-strong bg-sunken p-0.5 wide:h-8">
              {([["1D", "Ngày"], ["1W", "Tuần"]] as const).map(([id, label]) => (
                <Link key={id} href={readingHref(data.symbol, id)} aria-current={id === data.timeframe ? "page" : undefined}
                  className={cx("relative inline-flex items-center rounded-md px-3 text-[13px] max-wide:after:absolute max-wide:after:inset-x-0 max-wide:after:-inset-y-[3px]", id === data.timeframe ? "bg-raised font-semibold" : "text-fg-2 hover:text-fg")}>{label}</Link>
              ))}
            </nav>
            <SupportEntry className="h-10 rounded-lg wide:h-8" />
            <Link href={symbolHref(data.symbol, data.timeframe)} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:bg-raised wide:h-8"><ChartCandlestick aria-hidden="true" className="size-4" />Biểu đồ đầy đủ</Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="m-0 text-lg leading-snug font-semibold tracking-tight text-pretty sm:text-xl">
              {reading ? `Bạn đọc ${data.symbol} trước, đáp án hiện sau từng bước.` : data.headline}
            </h1>
            {!reading && data.notices.map((x) => <p key={x} className="mt-1 mb-0 max-w-[78ch] text-[13px] text-event">{x}</p>)}
          </div>
          {!data.locked && (
            <Toggle label="Tự đọc trước, xem đáp án sau" checked={state.practice} onChange={(practice) => set({ practice, votes: {}, step: 0, sub: "main" })} className="text-[13px] text-fg-2 max-sm:w-full" />
          )}
        </div>
      </header>

      <div role="group" aria-label="Sáu bước đọc một mã" className="grid overflow-hidden rounded-[10px] border border-line bg-surface wide:grid-cols-6">
        {data.steps.map((s, i) => {
          const on = i === state.step, hide = hidden(i) || (i === 5 && reading);
          return (
            <button key={s.id} type="button" aria-pressed={on} onClick={() => change2({ step: i, sub: "main" })}
              className={cx("relative cursor-pointer focus-visible:-outline-offset-2 border-line px-4 py-2.5 text-left wide:flex wide:flex-col wide:items-start wide:justify-start transition-colors not-first:border-t max-wide:grid max-wide:min-h-12 max-wide:grid-cols-[1fr_auto] max-wide:items-center max-wide:gap-3 wide:py-3.5 wide:not-first:border-t-0 wide:not-first:border-l",
                on ? "bg-attn-soft wide:after:absolute wide:after:inset-x-0 wide:after:bottom-0 wide:after:h-0.5 wide:after:bg-attn" : "hover:bg-sunken")}>
              <span className="block text-[12.5px] text-muted">{i + 1}. {s.title}</span>
              <span className={cx("block text-[15px] font-semibold wide:mt-0.5", s.answer == null || hide ? "text-muted" : s.id === "decision" ? "text-fg" : LEAN_TONE[s.lean])}>{s.answer == null ? "Cần gói" : hide ? "Chờ bạn đọc" : s.answer}</span>
              <span className="block text-[12.5px] text-fg-2 tabular-nums max-wide:hidden">{hide ? "" : s.note}</span>
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-4 wide:grid-cols-[minmax(0,1fr)_minmax(0,448px)]">
        <section ref={chart} aria-label="Biểu đồ của bước đang đọc" className="min-w-0 scroll-mt-3 rounded-[10px] border border-line bg-surface px-4 pt-3.5 pb-2 xl:[@media(min-height:780px)]:sticky xl:top-[116px]">
          {mode === "history" && data.context.history
            ? <HistoryChart symbol={data.symbol} history={data.context.history} active={state.chapter} onPick={(chapter) => set({ chapter })} />
            : <ReadingChart data={data} mode={mode} bar={state.bar} eventBar={event?.i ?? null} role={state.role} plan={plan} hidePhases={hidden(1)} hideLevels={reading} onPick={pick} />}
        </section>
        <StepPanel data={data} state={state} set={change2} onPlan={toPlans} />
      </div>

      {!reading && (
        <>
          {!data.locked && <div className="mt-4"><Evidence data={data} /></div>}
          <PriceRuler data={data} />
          <div id="ke-hoach" className="scroll-mt-28"><Plans data={data} planIndex={planIndex} onPlanIndex={(k) => { setPlanIndex(k); set({ option: items[k].id }); }} /></div>
        </>
      )}
      <p className="m-0 text-xs text-faint">Các mức giá tính bằng quy tắc Wyckoff cố định, không phải tư vấn cho riêng bạn. Bạn tự quyết định và chịu trách nhiệm. Giá tính bằng nghìn đồng, đã điều chỉnh.</p>
    </div>
  );
}
