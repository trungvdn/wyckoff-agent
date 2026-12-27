"use client";

// Trang Vĩ mô Việt Nam (#83, docs/macro.md#vĩ-mô-20). Trang Thế giới ở world/MacroWorldView.tsx, chung đầu trang và các khối
// của Tổng quan (story/). Bốn tab: Tổng quan, Chỉ số (biểu đồ hoặc bản đồ nhiệt), Tác động, Lịch. Link sâu:
// `?muc=chi-so&chi-so=vn_pmi&khoang=5y` mở thẳng biểu đồ PMI 5 năm, `?muc=ban-do-nhiet` mở bản đồ nhiệt.
// Các tab ẩn vẫn giữ trong cây (`hidden`): khoảng thời gian, so sánh, bộ lọc lịch không mất khi đổi tab.
// "Có gì mới từ lần xem trước": kỳ mới nhất của từng chỉ số lưu trong localStorage (không gửi server); lần sau mở trang,
// chỉ số có kỳ mới hơn được liệt kê kèm số sắp công bố trong 7 ngày.
import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { TabStatus } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, saveMacroLayout } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { macroPeriodShort, macroValue } from "@/lib/macro";
import type { MacroCalendarEntry, MacroOverview } from "@/lib/types";
import { smoothScrollTo } from "@/lib/scroll";
import { useWide } from "@/lib/useWide";
import { Agenda } from "../story/Agenda";
import { SourceNotice } from "../story/SourceNotice";
import { CalendarRail, type RailItem } from "../story/Brief";
import { TradeChart } from "../story/Charts";
import { StoryLead } from "../story/Hero";
import { HeatMap } from "../story/HeatMap";
import { ImpactMatrix } from "../story/ImpactMatrix";
import { IndicatorLab } from "../story/IndicatorLab";
import { IndicatorTable } from "../story/IndicatorTable";
import { LINK } from "../story/kit";
import { MacroHeader, macroTabOf, type MacroTab } from "../story/MacroHeader";
import { vnRow } from "../story/rows";
import { CycleMap } from "./CycleMap";
import { KpiStrip } from "./KpiStrip";
import { dataStatus } from "./parts";
import { SectorPulse } from "./SectorPulse";
import { DataStatusChip } from "./VnDataStatus";
import { SourcesBlock } from "./SourcesBlock";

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

/** Ghi tham số lên URL: tải lại hay chia sẻ link vẫn mở đúng chỗ. `push`: thêm một bước để nút Back quay về tab trước. */
function writeQuery(set: Record<string, string | null>, push = false) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(set)) if (v == null) q.delete(k); else q.set(k, v);
  window.history[push ? "pushState" : "replaceState"](window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
}

/** Một kỳ trên dải lịch: vừa công bố thì ghi số, sắp tới thì ghi kỳ trước và ngày ước tính. */
function railItem(e: MacroCalendarEntry, ahead: boolean, open?: string): RailItem {
  const unit = e.unit ?? "";
  const missing = e.status === "missing";
  const when = ahead ? (e.days === 0 ? "hôm nay" : e.days === 1 ? "ngày mai" : `còn ${e.days} ngày`) : missing ? "chưa có số" : "đã công bố";
  const note = ahead ? [e.previous && `Kỳ trước ${macroValue(e.previous.value, unit)}`, e.estimated && "ngày ước tính"].filter(Boolean).join(", ")
    : e.value != null ? macroValue(e.value, unit) : missing ? "Đã qua ngày dự kiến, nguồn chưa có số" : "Trang chưa lưu số";
  return {
    key: `${e.item}-${e.date}`, day: e.date, when, note: note || e.source, open,
    name: e.period && e.freq !== "E" ? `${e.name} ${macroPeriodShort(e.period, e.freq)}` : e.name,
  };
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
  const [tab, setTab] = useState<MacroTab>(() => macroTabOf(params));
  // tab đã mở: dựng khi mở lần đầu, sau đó giữ trong cây
  const [seen, setOpened] = useState<Set<MacroTab>>(() => new Set([tab]));
  // yếu tố, sự kiện mở sẵn khi tới tab Tác động, Lịch từ chỗ khác (`n` đổi mỗi lần bấm)
  const [impact, setImpact] = useState<{ key: string; sector?: string; n: number } | null>(null);
  const [event, setEvent] = useState<{ key: string; n: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const stamp = d.updated ?? d.as_of;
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

  // vị trí cuộn của tab Lịch: rời Lịch (mở phân tích một chỉ số) rồi quay lại thì về đúng chỗ đang xem (V5.1)
  const scrolls = useRef<Partial<Record<MacroTab, number>>>({});
  const show = useCallback((t: MacroTab) => { setTab(t); setOpened((x) => (x.has(t) ? x : new Set(x).add(t))); }, []);
  // Back, Forward: đọc lại tab và chỉ số từ URL
  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search), k = q.get("chi-so");
      show(macroTabOf(q));
      if (k && byKey.get(k)?.latest) setKey(k);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show, byKey]);
  function choose(t: MacroTab) {
    if (t === tab) return;
    scrolls.current[tab] = window.scrollY;
    show(t);
    writeQuery({ muc: t === "tong-quan" ? null : t, xem: null }, true);
    const back = scrolls.current.lich;
    if (t === "lich" && tab !== "lich" && back != null) requestAnimationFrame(() => window.scrollTo({ top: back }));
  }

  function toTop() {
    requestAnimationFrame(() => {
      const el = document.getElementById(`${rid}-tabs-top`);
      if (el && el.getBoundingClientRect().top < 0) smoothScrollTo(el);
    });
  }

  /** Sang tab Chỉ số với biểu đồ của chỉ số `k`. */
  function pick(k: string) {
    setKey(k);
    const moved = tab !== "chi-so";
    if (moved) { scrolls.current[tab] = window.scrollY; show("chi-so"); }
    writeQuery({ muc: "chi-so", "chi-so": k, xem: null }, moved);
    toTop();
  }
  const open = (t: MacroTab) => { choose(t); toTop(); };
  function toImpact(f: string, sector?: string) { setImpact((x) => ({ key: f, sector, n: (x?.n ?? 0) + 1 })); open("tac-dong"); }
  function toAgenda(k: string) { setEvent((x) => ({ key: k, n: (x?.n ?? 0) + 1 })); open("lich"); }
  const pin = (k: string) => void save(d.layout.cards.includes(k) ? d.layout.cards.filter((x) => x !== k) : [...d.layout.cards, k]);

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

  const pane = (t: MacroTab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-5", tab !== t && "hidden"),
  });

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô Việt Nam.</p>
      <p className="m-0 text-sm text-muted">
        Số liệu được cập nhật mỗi ngày. Bạn quay lại sau, hoặc xem lịch công bố ở tab Lịch.
      </p>
    </Card>
  );

  const story = d.story;
  const rows = d.indicators.filter((c) => c.latest).map((c) => vnRow(c, story?.position));
  const card = (e: MacroCalendarEntry) => `${e.item}-${e.date}`;

  return (
    <main className="flex flex-col gap-4 pb-6">
      <TabStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <MacroHeader region="vn" tab={tab} onTab={choose} updated={d.updated} onNext={() => open("lich")}
        next={d.calendar?.upcoming[0] && railItem(d.calendar.upcoming[0], true)} extra={<SupportEntry className="w-8 justify-center px-0 [&>span]:hidden" />} status={d.updated && (
        d.data_status ? <DataStatusChip status={d.data_status} onPick={pick} /> : late.length > 0 && (
          <span title={late.map((c) => `${c.name}: ${dataStatus(c)!.title}`).join("\n")} className="text-xs text-notice-warn tabular-nums">{late.length} chỉ số chậm cập nhật</span>
        )
      )} />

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
            {/* đọc từ trên xuống: kết luận, bốn trụ cột, chu kỳ và nhóm ngành, rồi mới tới từng chỉ số */}
            <div className="mt-3 flex min-w-0 flex-col gap-11 max-sm:mt-1 max-sm:gap-9">
              <div className="flex min-w-0 flex-col gap-5">
                {story && <StoryLead story={story} rid={rid} />}
                <KpiStrip pillars={insights?.pillars ?? []} byKey={byKey} short={d.lab?.short} onOpen={pick} rid={rid} />
                {story && (
                  <div className="grid min-w-0 grid-cols-1 gap-5 wide:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                    <CycleMap path={story.path} rid={rid} />
                    <SectorPulse stamp={stamp} onSector={toImpact} onAll={() => open("tac-dong")} rid={rid} />
                  </div>
                )}
              </div>
              <IndicatorTable rows={rows} rid={rid} onOpen={pick} positionLabel="Vị trí trong 24 kỳ"
                positionHint="0 là mức thấp nhất, 100 là mức cao nhất của 24 kỳ gần nhất"
                action={<button type="button" onClick={() => { setEditing(true); if (selected) pick(selected.key); }} className={LINK} title="Thêm, bỏ, sắp xếp chỉ số; lưu theo tài khoản">Tùy chỉnh</button>} />
              {story?.trade && <TradeChart t={story.trade} rid={rid} />}
              {d.calendar && <CalendarRail rid={rid} onItem={toAgenda} onAll={() => open("lich")}
                past={d.calendar.recent.slice(0, 3).reverse().map((e) => railItem(e, false, card(e)))}
                next={d.calendar.upcoming.slice(0, 3).map((e) => railItem(e, true, card(e)))} />}
              <SourcesBlock cards={all} rid={rid} />
            </div>
          </>
        )}
      </div>

      <div {...pane("chi-so")}>
        {seen.has("chi-so") && (empty ? emptyCard : (
          <>
            {selected && d.lab && (
              <IndicatorLab d={d} all={all} selected={selected} onSelect={pick} wide={wide} rid={rid} onImpact={toImpact} onAgenda={toAgenda}
                pinned={d.layout.cards} onPin={pin} pinBusy={busy} onLayout={setD} editing={editing} onEditing={setEditing} />
            )}
            {saveError && <p role="alert" className="m-0 text-sm text-neg">{saveError}</p>}
          </>
        ))}
      </div>
      <div {...pane("ban-do-nhiet")}>
        {seen.has("ban-do-nhiet") && (empty ? emptyCard : <HeatMap region="vn" stamp={stamp} onPick={pick} rid={rid} />)}
      </div>
      <div {...pane("tac-dong")}>
        {seen.has("tac-dong") && (empty ? emptyCard : <ImpactMatrix region="vn" stamp={stamp} rid={rid} focus={impact} />)}
      </div>
      <div {...pane("lich")}>
        {seen.has("lich") && <Agenda region="vn" stamp={stamp} rid={rid} focus={event} onPick={pick} />}
      </div>
      <SourceNotice className="mt-4" />
    </main>
  );
}
