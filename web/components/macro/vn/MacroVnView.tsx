"use client";

// Trang Vĩ mô Việt Nam (#83, bản nâng cấp 12/2026, docs/macro.md#giao-diện). Trang Thế giới vẫn dùng MacroView.tsx.
// Hàng tab ghim đầu khung (Tổng quan, Chỉ số, Lịch công bố) kèm trạng thái dữ liệu: ngày công bố mới nhất và số chỉ số
// chậm cập nhật. Link sâu: `?muc=chi-so&chi-so=vn_pmi&khoang=5y` mở thẳng biểu đồ PMI 5 năm.
// Các tab ẩn vẫn giữ trong cây (`hidden`): khoảng thời gian, so sánh, bộ lọc lịch không mất khi đổi tab.
// "Có gì mới từ lần xem trước": kỳ mới nhất của từng chỉ số lưu trong localStorage (không gửi server); lần sau mở trang,
// chỉ số có kỳ mới hơn được liệt kê kèm số sắp công bố trong 7 ngày.
import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { ApiError, saveMacroLayout } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { macroPeriodShort } from "@/lib/macro";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { smoothScrollTo } from "@/lib/scroll";
import { dataStatus } from "./parts";
import { VnCalendar } from "./VnCalendar";
import { DataStatusChip } from "./VnDataStatus";
import { HeatmapBlock } from "./VnHeatmap";
import { PRESETS, VnIndicators, type PresetId } from "./VnIndicators";
import { HighlightsBlock, ImpactBlock, MetricGrid, PillarsBlock, SourcesBlock, UpcomingBlock } from "./VnOverview";

const TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "chi-so", label: "Chỉ số" },
  { key: "lich", label: "Lịch công bố" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const WIDE = "(min-width: 1081px)";
function subscribeWide(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

const VISIT_KEY = "macro-vn-visit";
type Visit = { at: string; seen: Record<string, string> };
// Lần xem trước đọc một lần khi trang mở (trước khi ghi lần xem này), giữ nguyên tới khi tải lại trang
let previousVisit: { raw: string | null } | null = null;
function readPreviousVisit(): string | null {
  if (!previousVisit) previousVisit = { raw: localStorage.getItem(VISIT_KEY) };
  return previousVisit.raw;
}
const usePreviousVisit = (): Visit | null => {
  const raw = useSyncExternalStore(() => () => {}, readPreviousVisit, () => null);
  return useMemo(() => {
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as Visit;
      return v && typeof v.at === "string" && v.seen ? v : null;
    } catch { return null; }
  }, [raw]);
};

/** Ghi tham số lên URL tại chỗ (không thêm lịch sử): tải lại hay chia sẻ link vẫn mở đúng chỗ. */
function writeQuery(set: Record<string, string | null>) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(set)) if (v == null) q.delete(k); else q.set(k, v);
  window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
}

export function MacroVnView({ data: initial }: { data: MacroOverview }) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const params = useSearchParams();
  const wide = useWide();
  const rid = "macro-vn";

  const all = useMemo(() => [...d.indicators, ...(d.extra ?? [])], [d]);
  const byKey = useMemo(() => new Map(all.map((c) => [c.key, c])), [all]);
  const first = useMemo(() => d.indicators.find((c) => c.spark.length > 1) ?? all.find((c) => c.latest), [d, all]);
  const [key, setKey] = useState<string | undefined>(() => {
    const k = params.get("chi-so");
    return k && all.some((c) => c.key === k && c.latest) ? k : first?.key;
  });
  const selected = byKey.get(key ?? "") ?? first;
  const [tab, setTab] = useState<Tab>(() => {
    const raw = params.get("muc");
    return TABS.some((t) => t.key === raw) ? (raw as Tab) : "tong-quan";
  });
  const [preset, setPresetState] = useState<PresetId | null>(() => {
    const raw = params.get("khoang");
    return PRESETS.some((p) => p.id === raw) ? (raw as PresetId) : "5y";
  });
  const empty = all.every((c) => !c.latest);
  const late = all.filter((c) => dataStatus(c)?.tone === "warn");
  const insights = d.insights;
  const visit = usePreviousVisit();
  const [hideNews, setHideNews] = useState(false);
  const news = visit ? all.filter((c) => c.latest && visit.seen[c.key] && visit.seen[c.key] < c.latest.period) : [];
  const soon = d.calendar?.upcoming.filter((e) => (e.days ?? 99) <= 6) ?? [];

  // ghi lần xem này sau khi đã đọc lần trước (readPreviousVisit giữ bản cũ tới khi tải lại trang)
  useEffect(() => {
    readPreviousVisit();
    const seen = Object.fromEntries(all.filter((c) => c.latest).map((c) => [c.key, c.latest!.period]));
    try { localStorage.setItem(VISIT_KEY, JSON.stringify({ at: d.as_of, seen })); } catch { /* chế độ riêng tư: bỏ qua */ }
  }, [all, d.as_of]);

  function setPreset(p: PresetId | null) {
    setPresetState(p);
    writeQuery({ khoang: p && p !== "5y" ? p : null });
  }

  // vị trí cuộn của tab Lịch: rời Lịch (mở phân tích một chỉ số) rồi quay lại thì về đúng chỗ đang xem (V5.1)
  const scrolls = useRef<Partial<Record<Tab, number>>>({});
  function choose(t: Tab) {
    scrolls.current[tab] = window.scrollY;
    setTab(t);
    writeQuery({ muc: t === "tong-quan" ? null : t });
    const back = scrolls.current.lich;
    if (t === "lich" && tab !== "lich" && back != null) requestAnimationFrame(() => window.scrollTo({ top: back }));
  }

  function toTop() {
    requestAnimationFrame(() => {
      const el = document.getElementById(`${rid}-tabs-top`);
      if (el && el.getBoundingClientRect().top < 0) smoothScrollTo(el);
    });
  }

  // kỳ cần mở khi bấm ô Heatmap: khoảng biểu đồ kết thúc ở đúng kỳ đó (`n` đổi mỗi lần bấm để bấm lại cùng ô vẫn áp)
  const [focus, setFocus] = useState<{ key: string; period: string; n: number } | null>(null);

  /** Từ Tổng quan, Lịch: sang tab Chỉ số với biểu đồ của chỉ số `k`; có `period` (YYYY-MM) thì khoảng kết thúc ở kỳ đó. */
  function pick(k: string, period?: string) {
    if (period) {
      setFocus((f) => ({ key: k, period, n: (f?.n ?? 0) + 1 }));
      setPreset(null);
    }
    setKey(k);
    choose("chi-so");
    writeQuery({ "chi-so": k });
    requestAnimationFrame(() => {
      const el = document.getElementById(wide ? `${rid}-tabs-top` : `${rid}-row-${k}`);
      if (el && (!wide || el.getBoundingClientRect().top < 0)) smoothScrollTo(el);
    });
  }

  function select(k: string, row?: HTMLElement) {
    setKey(k);
    writeQuery({ "chi-so": k });
    if (wide || !row) return;
    requestAnimationFrame(() => {
      const chart = document.getElementById(`${rid}-chart`);
      if (chart && chart.getBoundingClientRect().bottom > window.innerHeight) smoothScrollTo(row);
    });
  }

  async function save(next: string[] | null) {
    if (next && !next.length) return;
    setBusy(true);
    try {
      setD(await saveMacroLayout(d.region, next));
      setSaveError(null);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Không lưu được danh sách ghim");
    } finally {
      setBusy(false);
    }
  }

  const pane = (t: Tab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-5", tab !== t && "hidden"),
  });

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô trong database.</p>
      <p className="m-0 text-sm text-muted">
        Quản trị viên chạy <code>python scripts/sync_macro.py --backfill 2015</code> để dựng lịch sử (docs/macro.md).
      </p>
    </Card>
  );

  return (
    <main className="flex flex-col gap-4 pb-6">
      <TabStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">Vĩ mô Việt Nam</h1>
      <div id={`${rid}-tabs-top`} aria-hidden="true" className="-mb-4 h-0 scroll-mt-0 menu-top:scroll-mt-26" />
      <div className="sticky top-0 z-20 -mx-1 bg-bg/95 px-1 backdrop-blur-md menu-top:top-26">
        <UnderlineTabs
          label="Mục Vĩ mô Việt Nam"
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-6"
          tabs={TABS.map((t) => ({
            key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`,
            onClick: () => choose(t.key),
          }))}
          trailing={d.updated && (
            <span className="flex shrink-0 items-center gap-3 text-xs text-muted tabular-nums">
              {d.data_status ? <DataStatusChip status={d.data_status} onPick={pick} /> : late.length > 0 && (
                <span title={late.map((c) => `${c.name}: ${dataStatus(c)!.title}`).join("\n")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-notice-warn/40 bg-notice-warn/10 px-2 py-0.5 text-notice-warn">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-notice-warn" />
                  {late.length} chỉ số chậm cập nhật
                  <span className="sr-only">: {late.map((c) => c.name).join(", ")}</span>
                </span>
              )}
            </span>
          )}
        />
      </div>

      <div {...pane("tong-quan")}>
        {empty ? emptyCard : (
          <>
            {news.length > 0 && !hideNews && (
              <div role="status" className="flex items-start gap-3 rounded-lg border border-macro/30 bg-macro/5 px-4 py-2.5 text-[13px] text-fg-2">
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-semibold text-fg">Có gì mới từ lần xem trước ({fmtDate(visit!.at)}):</span>
                  {news.map((c, i) => (
                    <button key={c.key} type="button" onClick={() => pick(c.key)} className="cursor-pointer text-fg-2 hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                      {c.name} {macroPeriodShort(c.latest!.period, c.freq)}{i < news.length - 1 ? "," : ""}
                    </button>
                  ))}
                  {soon.length > 0 && <span className="text-muted">· {soon.length} kỳ công bố trong 7 ngày tới</span>}
                </span>
                <button type="button" aria-label="Ẩn thông báo" onClick={() => setHideNews(true)}
                  className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            {insights?.pillars.length ? <PillarsBlock pillars={insights.pillars} cards={byKey} onPick={pick} rid={rid} /> : null}
            <div className="grid grid-cols-1 items-start gap-4 wide:grid-cols-[minmax(0,65fr)_minmax(320px,35fr)]">
              <HighlightsBlock items={insights?.highlights ?? []} waiting={insights?.waiting ?? []} cards={byKey} onPick={pick} rid={rid} />
              <UpcomingBlock cal={d.calendar} cards={byKey} onPick={pick} onAll={() => { choose("lich"); toTop(); }} rid={rid} />
            </div>
            <MetricGrid cards={d.indicators} busy={busy} rid={rid} onPick={pick}
              onUnpin={(k) => void save(d.layout.cards.filter((x) => x !== k))} onAll={() => { choose("chi-so"); toTop(); }} />
            {saveError && tab === "tong-quan" && <p role="alert" className="m-0 text-sm text-neg">{saveError}</p>}
            {d.heatmap?.rows.length ? <HeatmapBlock data={d.heatmap} onPick={pick} rid={rid} /> : null}
            {insights?.impact.length ? <ImpactBlock items={insights.impact} pillars={insights.pillars} cal={d.calendar} onPick={pick} rid={rid} /> : null}
            <SourcesBlock cards={all} rid={rid} />
          </>
        )}
      </div>

      <div {...pane("chi-so")}>
        {empty ? emptyCard : (
          <VnIndicators all={all} pinned={d.layout.cards} selected={selected as MacroIndicator | undefined} onSelect={select}
            onSave={(n) => void save(n)} busy={busy} saveError={saveError} asOf={d.as_of} wide={wide} preset={preset} setPreset={setPreset} rid={rid}
            focus={focus} />
        )}
      </div>

      <div {...pane("lich")}>
        {d.calendar ? <VnCalendar cal={d.calendar} cards={byKey} onPick={pick} today={d.as_of} rid={rid} /> : (
          <Card><p className="m-0 text-sm text-muted">Chưa có lịch công bố. Lịch sẽ hiện khi quản trị viên đồng bộ nguồn vĩ mô.</p></Card>
        )}
      </div>
    </main>
  );
}
