"use client";

// Trang Vĩ mô Thế giới V1.1 (#83, 19/12/2026, docs/macro.md#thế-giới). Trang Việt Nam dùng vn/MacroVnView.tsx.
// Năm tab ghim đầu khung: Tổng quan, Chỉ số, Bản đồ nhiệt, Tác động Việt Nam, Lịch kinh tế. Tab ghi ở `?muc=` bằng
// pushState: Back, Forward về tab trước, tải lại giữ tab; `?chi-so=` mở thẳng một chỉ số. Tab chỉ dựng khi mở lần đầu
// rồi giữ trong cây (`hidden`): bộ lọc, khoảng thời gian, so sánh không mất khi đổi tab. Chip trạng thái dữ liệu duy nhất
// nằm trên hàng tiêu đề trang (portal vào MarketTabs). Mọi con số do API tính (wyckoff/macro_world.py).
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { SupportEntry } from "@/components/common/SupportEntry";
import { PulseBanner } from "@/components/games/pulse/PulseBanner";
import { TabStatus } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { fmtDate } from "@/lib/format";
import { RECENT_KEY, useStoredList, type ChartFocus } from "@/lib/macroWorld";
import { useWorldStatusSlot } from "@/lib/macroWorldSlot";
import { smoothScrollTo } from "@/lib/scroll";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { WorldCalendar } from "./WorldCalendar";
import { WorldHeatmap } from "./WorldHeatmap";
import { WorldImpactTab } from "./WorldImpact";
import { WorldIndicators, type CompareRequest } from "./WorldIndicators";
import { WorldOverview } from "./WorldOverview";
import { WorldStatus } from "./WorldStatus";

export const WORLD_TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "chi-so", label: "Chỉ số" },
  { key: "ban-do-nhiet", label: "Bản đồ nhiệt" },
  { key: "tac-dong", label: "Tác động Việt Nam" },
  { key: "lich", label: "Lịch kinh tế" },
] as const;
export type WorldTab = (typeof WORLD_TABS)[number]["key"];
const isTab = (x: string | null): x is WorldTab => WORLD_TABS.some((t) => t.key === x);

const WIDE = "(min-width: 1081px)";
function subscribeWide(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

/** Ghi tham số lên URL: `push` thêm một mục lịch sử (đổi tab), không thì thay tại chỗ (đổi chỉ số trong tab). */
function writeQuery(set: Record<string, string | null>, push = false) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(set)) if (v == null) q.delete(k); else q.set(k, v);
  const url = q.size ? `${window.location.pathname}?${q}` : window.location.pathname;
  if (url === `${window.location.pathname}${window.location.search}`) return;
  if (push) window.history.pushState(window.history.state, "", url);
  else window.history.replaceState(window.history.state, "", url);
}

// "Thay đổi từ lần xem trước": ngày quan sát mới nhất của từng chỉ số lưu ở localStorage (không gửi server).
const VISIT_KEY = "macro-world-visit";
type Visit = { at: string; seen: Record<string, string> };
let previousVisit: { raw: string | null } | null = null;
function readPreviousVisit(): string | null {
  if (!previousVisit) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(VISIT_KEY); } catch { /* chế độ riêng tư */ }
    previousVisit = { raw };
  }
  return previousVisit.raw;
}
function usePreviousVisit(): Visit | null {
  const raw = useSyncExternalStore(() => () => {}, readPreviousVisit, () => null);
  return useMemo(() => {
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as Visit;
      return v && typeof v.at === "string" && v.seen ? v : null;
    } catch { return null; }
  }, [raw]);
}

export function MacroWorldView({ data }: { data: MacroOverview }) {
  // bản đang hiện: lưu bố cục thẻ (Tùy chỉnh) trả lại trang theo bố cục mới; server tải lại thì theo bản mới
  const [d, setD] = useState(data);
  const [from, setFrom] = useState(data);
  if (from !== data) { setFrom(data); setD(data); }
  const params = useSearchParams();
  const wide = useWide();
  const rid = "macro-world";
  const all = useMemo(() => [...d.indicators, ...(d.extra ?? [])], [d]);
  const byKey = useMemo(() => new Map(all.map((c) => [c.key, c])), [all]);
  const first = d.indicators.find((c) => c.latest) ?? all.find((c) => c.latest);
  const validKey = useCallback((k: string | null) => (k && all.some((c) => c.key === k && c.latest) ? k : undefined), [all]);
  const [key, setKey] = useState<string | undefined>(() => validKey(params.get("chi-so")) ?? first?.key);
  const selected = byKey.get(key ?? "") ?? first;
  const [tab, setTab] = useState<WorldTab>(() => { const raw = params.get("muc"); return isTab(raw) ? raw : "tong-quan"; });
  // tab đã mở: dựng khi mở lần đầu, sau đó giữ trong cây để giữ bộ lọc
  const [seen, setSeen] = useState<Set<WorldTab>>(() => new Set([tab]));
  const compareSeq = useRef(0);
  const [compareReq, setCompareReq] = useState<CompareRequest | null>(null);
  // sửa bố cục thẻ Tổng quan: một trình sửa duy nhất (MacroLayoutEditor) ở danh sách tab Chỉ số
  const [editLayout, setEditLayout] = useState(false);
  const [recent, setRecent] = useStoredList(RECENT_KEY, 6);
  const empty = all.every((c) => !c.latest);
  const visit = usePreviousVisit();
  const changes = useMemo(() => {
    if (!visit) return [];
    return all.filter((c) => c.latest && visit.seen[c.key] && visit.seen[c.key] < c.latest.period);
  }, [visit, all]);
  const slot = useWorldStatusSlot();

  useEffect(() => {
    readPreviousVisit();
    const seenKeys = Object.fromEntries(all.filter((c) => c.latest).map((c) => [c.key, c.latest!.period]));
    try { localStorage.setItem(VISIT_KEY, JSON.stringify({ at: d.as_of, seen: seenKeys })); } catch { /* chế độ riêng tư */ }
  }, [all, d.as_of]);

  const scrolls = useRef<Partial<Record<WorldTab, number>>>({});
  const show = useCallback((t: WorldTab, restore: boolean) => {
    setTab((cur) => { if (cur !== t) scrolls.current[cur] = window.scrollY; return t; });
    setSeen((s) => (s.has(t) ? s : new Set(s).add(t)));
    requestAnimationFrame(() => {
      const back = scrolls.current[t];
      const top = document.getElementById(`${rid}-tabs-top`);
      if (restore && back != null) window.scrollTo({ top: back });
      else if (top && top.getBoundingClientRect().top < 0) smoothScrollTo(top);
    });
  }, []);

  // Back, Forward: đọc lại tab và chỉ số từ URL
  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search);
      const t = q.get("muc");
      show(isTab(t) ? t : "tong-quan", true);
      const k = validKey(q.get("chi-so"));
      if (k) setKey(k);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show, validKey]);

  function choose(t: WorldTab) {
    if (t === tab) return;
    writeQuery({ muc: t === "tong-quan" ? null : t }, true);
    show(t, true);
  }

  /** Chọn chỉ số (thẻ KPI, Bản đồ nhiệt, Lịch, Tác động): sang tab Chỉ số, ghi `?chi-so=`, nhớ "xem gần đây".
   *  `withKey`: mở kèm một chuỗi so sánh (So sánh với Việt Nam); `focus`: bật Mốc sự kiện, làm nổi mốc của sự kiện. */
  function pick(k: string, withKey?: string, focus?: ChartFocus) {
    setKey(k);
    setRecent([k, ...recent.filter((x) => x !== k)]);
    setCompareReq(withKey || focus ? { key: k, with: withKey, focus, n: ++compareSeq.current } : null);
    if (tab !== "chi-so") {
      writeQuery({ muc: "chi-so", "chi-so": k }, true);
      show("chi-so", false);
    } else writeQuery({ "chi-so": k });
  }
  const onTab = (t: WorldTab) => choose(t);

  const pane = (t: WorldTab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-6", tab !== t && "hidden"),
  });

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô thế giới trong database.</p>
      <p className="m-0 text-sm text-muted">
        Quản trị viên chạy <code>python scripts/sync_macro.py --source fred --backfill 2015</code> để dựng lịch sử (docs/macro.md).
      </p>
    </Card>
  );
  const status = d.data_status && <WorldStatus status={d.data_status} updated={d.updated ?? null} onPick={pick} />;

  return (
    <main className="flex flex-col gap-3 pb-6">
      <TabStatus kind="ok" text={d.updated ? `Cập nhật ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">Vĩ mô Thế giới</h1>
      {/* Hàng tiện ích trên tiêu đề trang: chip trạng thái và điểm mở góp ý (thay nút nổi góc dưới phải, không che dữ liệu) */}
      {slot ? createPortal(<div className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:justify-between">{status}<SupportEntry /></div>, slot) : null}
      <div id={`${rid}-tabs-top`} aria-hidden="true" className="-mb-3 h-0 scroll-mt-0 menu-top:scroll-mt-26" />
      <div id={`${rid}-tabbar`} className="sticky top-0 z-20 -mx-1 bg-bg px-1 menu-top:top-26">
        <UnderlineTabs
          label="Mục Vĩ mô Thế giới" fadeEdges
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-7"
          tabs={WORLD_TABS.map((t) => ({
            key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`,
            onClick: () => choose(t.key),
          }))}
          trailing={<span className="hidden shrink-0 xl:inline-flex"><PulseBanner compact /></span>}
        />
      </div>

      <div {...pane("tong-quan")}>
        {seen.has("tong-quan") && (empty ? emptyCard : (
          <WorldOverview d={d} byKey={byKey} onPick={pick} onTab={onTab} changes={changes as MacroIndicator[]}
            visitAt={visit?.at ?? null} rid={rid}
            onCustomize={() => { setEditLayout(true); if (tab !== "chi-so") { writeQuery({ muc: "chi-so" }, true); show("chi-so", false); } }} />
        ))}
      </div>
      <div {...pane("chi-so")}>
        {seen.has("chi-so") && (empty ? emptyCard : selected && (
          <WorldIndicators data={d} onLayout={setD} editLayout={editLayout} onEditLayout={setEditLayout} all={all} selected={selected} onSelect={pick} recent={recent} wide={wide} asOf={d.as_of} rid={rid}
            calendar={d.calendar} compareReq={compareReq} />
        ))}
      </div>
      <div {...pane("ban-do-nhiet")}>
        {seen.has("ban-do-nhiet") && (empty || !d.world?.heatmap.rows.length ? emptyCard : <WorldHeatmap d={d} onPick={pick} onIndicators={() => choose("chi-so")} rid={rid} />)}
      </div>
      <div {...pane("tac-dong")}>
        {seen.has("tac-dong") && (empty || !d.world ? emptyCard : <WorldImpactTab items={d.world.impact} byKey={byKey} onPick={pick} rid={rid} />)}
      </div>
      <div {...pane("lich")}>
        {seen.has("lich") && (d.calendar ? <WorldCalendar cal={d.calendar} byKey={byKey} onPick={pick} today={d.as_of} rid={rid} /> : (
          <Card><p className="m-0 text-sm text-muted">Chưa có lịch công bố. Lịch hiện khi quản trị viên đồng bộ nguồn lịch (<code>sync_macro.py --source lich</code>).</p></Card>
        ))}
      </div>
    </main>
  );
}
