"use client";

// Trang Vĩ mô Thế giới V1.0 (#83, 18/12/2026, docs/macro.md#thế-giới). Trang Việt Nam dùng vn/MacroVnView.tsx.
// Hàng tab ghim đầu khung (Tổng quan, Chỉ số, Lịch công bố) kèm một khu trạng thái dữ liệu duy nhất và nút gọn Dự Đoán
// Phiên Mai. Link sâu: `?muc=chi-so&chi-so=us_10y` mở thẳng biểu đồ US10Y. Các tab ẩn vẫn giữ trong cây (`hidden`):
// khoảng thời gian, so sánh, bộ lọc lịch không mất khi đổi tab. Mọi con số do API tính (wyckoff/macro_world.py).
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PulseBanner } from "@/components/games/pulse/PulseBanner";
import { TabStatus } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { fmtDate } from "@/lib/format";
import { RECENT_KEY, useStoredList } from "@/lib/macroWorld";
import { smoothScrollTo } from "@/lib/scroll";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { DataStatusChip } from "../vn/VnDataStatus";
import { WorldCalendar } from "./WorldCalendar";
import { WorldIndicators } from "./WorldIndicators";
import { WorldOverview } from "./WorldOverview";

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

/** Ghi tham số lên URL tại chỗ (không thêm lịch sử): tải lại hay chia sẻ link vẫn mở đúng chỗ. */
function writeQuery(set: Record<string, string | null>) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(set)) if (v == null) q.delete(k); else q.set(k, v);
  window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
}

// "Thay đổi từ lần xem trước": ngày quan sát mới nhất của từng chỉ số lưu ở localStorage (không gửi server). Lần đầu
// mở trang chưa có bản lưu thì không hiện gì.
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

export function MacroWorldView({ data: d }: { data: MacroOverview }) {
  const params = useSearchParams();
  const wide = useWide();
  const rid = "macro-world";
  const all = useMemo(() => [...d.indicators, ...(d.extra ?? [])], [d]);
  const byKey = useMemo(() => new Map(all.map((c) => [c.key, c])), [all]);
  const first = d.indicators.find((c) => c.latest) ?? all.find((c) => c.latest);
  const [key, setKey] = useState<string | undefined>(() => {
    const k = params.get("chi-so");
    return k && all.some((c) => c.key === k && c.latest) ? k : first?.key;
  });
  const selected = byKey.get(key ?? "") ?? first;
  const [tab, setTab] = useState<Tab>(() => {
    const raw = params.get("muc");
    return TABS.some((t) => t.key === raw) ? (raw as Tab) : "tong-quan";
  });
  const [recent, setRecent] = useStoredList(RECENT_KEY, 6);
  const empty = all.every((c) => !c.latest);
  const visit = usePreviousVisit();
  const changes = useMemo(() => {
    if (!visit) return [];
    return all.filter((c) => c.latest && visit.seen[c.key] && visit.seen[c.key] < c.latest.period);
  }, [visit, all]);

  useEffect(() => {
    readPreviousVisit();
    const seen = Object.fromEntries(all.filter((c) => c.latest).map((c) => [c.key, c.latest!.period]));
    try { localStorage.setItem(VISIT_KEY, JSON.stringify({ at: d.as_of, seen })); } catch { /* chế độ riêng tư */ }
  }, [all, d.as_of]);

  // vị trí cuộn của từng tab: quay lại tab thì về đúng chỗ đang xem
  const scrolls = useRef<Partial<Record<Tab, number>>>({});
  function choose(t: Tab) {
    if (t === tab) return;
    scrolls.current[tab] = window.scrollY;
    setTab(t);
    writeQuery({ muc: t === "tong-quan" ? null : t });
    const back = scrolls.current[t];
    requestAnimationFrame(() => {
      const top = document.getElementById(`${rid}-tabs-top`);
      if (back != null) window.scrollTo({ top: back });
      else if (top && top.getBoundingClientRect().top < 0) smoothScrollTo(top);
    });
  }

  /** Chọn chỉ số (từ thẻ KPI, Heatmap, Lịch, danh sách): sang tab Chỉ số, ghi `?chi-so=`, nhớ "xem gần đây". */
  function pick(k: string) {
    setKey(k);
    setRecent([k, ...recent.filter((x) => x !== k)]);
    writeQuery({ "chi-so": k });
    if (tab !== "chi-so") {
      scrolls.current[tab] = window.scrollY;
      setTab("chi-so");
      writeQuery({ muc: "chi-so" });
      requestAnimationFrame(() => {
        const top = document.getElementById(`${rid}-tabs-top`);
        if (top && top.getBoundingClientRect().top < 0) smoothScrollTo(top);
      });
    }
  }

  const pane = (t: Tab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-5", tab !== t && "hidden"),
  });

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô thế giới trong database.</p>
      <p className="m-0 text-sm text-muted">
        Quản trị viên chạy <code>python scripts/sync_macro.py --source fred --backfill 2015</code> để dựng lịch sử (docs/macro.md).
      </p>
    </Card>
  );

  return (
    <main className="flex flex-col gap-4 pb-6">
      {/* TabStatus chỉ cho trình đọc màn hình và thanh trạng thái chung; ngày cập nhật hiện ở khu trạng thái dưới đây */}
      <TabStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">Vĩ mô Thế giới</h1>
      <div id={`${rid}-tabs-top`} aria-hidden="true" className="-mb-4 h-0 scroll-mt-0 menu-top:scroll-mt-26" />
      <div className="sticky top-0 z-20 -mx-1 bg-bg/95 px-1 backdrop-blur-md menu-top:top-26">
        <UnderlineTabs
          label="Mục Vĩ mô Thế giới"
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-6"
          tabs={TABS.map((t) => ({
            key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`,
            onClick: () => choose(t.key),
          }))}
          trailing={(
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted tabular-nums">
              <span className="hidden lg:inline-flex"><PulseBanner compact /></span>
              {d.data_status && (
                <DataStatusChip status={d.data_status} onPick={pick}
                  label={d.updated ? `Cập nhật đến ${fmtDate(d.updated)}` : undefined} />
              )}
            </span>
          )}
        />
      </div>

      <div {...pane("tong-quan")}>
        {empty ? emptyCard : (
          <WorldOverview d={d} byKey={byKey} onPick={pick} onTab={choose} changes={changes as MacroIndicator[]}
            visitAt={visit?.at ?? null} rid={rid} />
        )}
      </div>

      <div {...pane("chi-so")}>
        {empty ? emptyCard : selected && (
          <WorldIndicators all={all} selected={selected} onSelect={pick} recent={recent} wide={wide} asOf={d.as_of} rid={rid}
            calendar={d.calendar} />
        )}
      </div>

      <div {...pane("lich")}>
        {d.calendar ? <WorldCalendar cal={d.calendar} byKey={byKey} onPick={pick} today={d.as_of} rid={rid} /> : (
          <Card><p className="m-0 text-sm text-muted">Chưa có lịch công bố. Lịch sẽ hiện khi quản trị viên đồng bộ nguồn lịch (`sync_macro.py --source lich`).</p></Card>
        )}
      </div>

      <p className="m-0 text-xs text-faint">
        Số liệu từ FRED (Fed St. Louis: Fed, Bộ Tài chính Mỹ, BLS, BEA, CBOE, IMF), chỉ gồm số đã công bố. Trang chỉ mô tả
        diễn biến và kênh tác động thường gặp, không phải khuyến nghị đầu tư.
      </p>
    </main>
  );
}
