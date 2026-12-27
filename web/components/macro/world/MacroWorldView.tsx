"use client";

// Trang Vĩ mô Thế giới (#83, docs/macro.md#vĩ-mô-20), chung đầu trang và các khối của Tổng quan với trang Việt Nam (story/).
// Năm tab: Tổng quan, Chỉ số, Bản đồ nhiệt, Tác động, Lịch. Tab ghi ở `?muc=` bằng
// pushState: Back, Forward về tab trước, tải lại giữ tab; `?chi-so=` mở thẳng một chỉ số. Tab chỉ dựng khi mở lần đầu rồi giữ trong cây (`hidden`): bộ lọc, khoảng thời gian, so sánh không mất khi
// đổi tab. Mọi con số do API tính (wyckoff/macro_world.py, wyckoff/macro_story.py).
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { PulseBanner } from "@/components/games/pulse/PulseBanner";
import { TabStatus } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { FAV_KEY, useStoredList } from "@/lib/macroWorld";
import { smoothScrollTo } from "@/lib/scroll";
import { useWide } from "@/lib/useWide";
import type { MacroIndicator, MacroOverview } from "@/lib/types";
import { Agenda } from "../story/Agenda";
import { SourceNotice } from "../story/SourceNotice";
import { HeatMap } from "../story/HeatMap";
import { ImpactMatrix } from "../story/ImpactMatrix";
import { IndicatorLab } from "../story/IndicatorLab";
import { MacroHeader, macroTabOf, type MacroTab } from "../story/MacroHeader";
import { WorldOverview, railItem } from "./WorldOverview";
import { WorldStatus } from "./WorldStatus";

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
  const [tab, setTab] = useState<MacroTab>(() => macroTabOf(params));
  // tab đã mở: dựng khi mở lần đầu, sau đó giữ trong cây để giữ bộ lọc
  const [seen, setSeen] = useState<Set<MacroTab>>(() => new Set([tab]));
  // yếu tố, sự kiện mở sẵn khi tới tab Tác động, Lịch từ chỗ khác (`n` đổi mỗi lần bấm)
  const [impact, setImpact] = useState<{ key: string; n: number } | null>(null);
  const [event, setEvent] = useState<{ key: string; n: number } | null>(null);
  const stamp = d.updated ?? d.as_of;
  // sửa bố cục thẻ Tổng quan: một trình sửa duy nhất (MacroLayoutEditor) ở danh sách tab Chỉ số
  const [editLayout, setEditLayout] = useState(false);
  const [fav, setFav] = useStoredList(FAV_KEY, 20);
  const empty = all.every((c) => !c.latest);
  const visit = usePreviousVisit();
  const changes = useMemo(() => {
    if (!visit) return [];
    return all.filter((c) => c.latest && visit.seen[c.key] && visit.seen[c.key] < c.latest.period);
  }, [visit, all]);

  useEffect(() => {
    readPreviousVisit();
    const seenKeys = Object.fromEntries(all.filter((c) => c.latest).map((c) => [c.key, c.latest!.period]));
    try { localStorage.setItem(VISIT_KEY, JSON.stringify({ at: d.as_of, seen: seenKeys })); } catch { /* chế độ riêng tư */ }
  }, [all, d.as_of]);

  const scrolls = useRef<Partial<Record<MacroTab, number>>>({});
  const show = useCallback((t: MacroTab, restore: boolean) => {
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
      show(macroTabOf(q), true);
      const k = validKey(q.get("chi-so"));
      if (k) setKey(k);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show, validKey]);

  function choose(t: MacroTab) {
    if (t === tab) return;
    writeQuery({ muc: t === "tong-quan" ? null : t, xem: null }, true);
    show(t, true);
  }

  /** Chọn chỉ số: sang tab Chỉ số với biểu đồ, ghi `?chi-so=`. */
  function pick(k: string) {
    setKey(k);
    if (tab !== "chi-so") {
      writeQuery({ muc: "chi-so", "chi-so": k, xem: null }, true);
      show("chi-so", false);
    } else writeQuery({ "chi-so": k });
  }
  function toImpact(f: string) { setImpact((x) => ({ key: f, n: (x?.n ?? 0) + 1 })); choose("tac-dong"); }
  function toAgenda(k: string) { setEvent((x) => ({ key: k, n: (x?.n ?? 0) + 1 })); choose("lich"); }
  function customize() {
    setEditLayout(true);
    writeQuery({ muc: "chi-so", xem: null }, true);
    show("chi-so", false);
  }

  const pane = (t: MacroTab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-6", tab !== t && "hidden"),
  });

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô thế giới.</p>
      <p className="m-0 text-sm text-muted">
        Số liệu được cập nhật mỗi ngày. Bạn quay lại sau, hoặc xem lịch công bố ở tab Lịch.
      </p>
    </Card>
  );
  const status = d.data_status && <WorldStatus status={d.data_status} updated={d.updated ?? null} onPick={pick} />;

  return (
    <main className="flex flex-col gap-4 pb-6">
      <TabStatus kind="ok" text={d.updated ? `Cập nhật ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      {/* điểm mở góp ý nằm trên hàng tab thay nút nổi góc dưới phải, không che dữ liệu */}
      <MacroHeader region="world" tab={tab} onTab={choose} updated={d.updated} onNext={() => choose("lich")}
        next={d.calendar?.upcoming[0] && railItem(d.calendar.upcoming[0], true)}
        status={<><span className="hidden min-[1600px]:inline-flex"><PulseBanner compact /></span>{status}</>} extra={<SupportEntry className="w-8 justify-center px-0 [&>span]:hidden" />} />

      <div {...pane("tong-quan")}>
        {seen.has("tong-quan") && (empty ? emptyCard : (
          <WorldOverview d={d} byKey={byKey} onPick={pick} onTab={choose} onImpact={toImpact} onAgenda={toAgenda} changes={changes as MacroIndicator[]}
            visitAt={visit?.at ?? null} rid={rid} onCustomize={customize} />
        ))}
      </div>
      <div {...pane("chi-so")}>
        {seen.has("chi-so") && (empty ? emptyCard : selected && d.lab && (
          <IndicatorLab d={d} all={all} selected={selected} onSelect={pick} wide={wide} rid={rid} onImpact={toImpact} onAgenda={toAgenda}
            pinned={fav} onPin={(k) => setFav(fav.includes(k) ? fav.filter((x) => x !== k) : [k, ...fav])} onLayout={setD} editing={editLayout} onEditing={setEditLayout} />
        ))}
      </div>
      <div {...pane("ban-do-nhiet")}>
        {seen.has("ban-do-nhiet") && (empty ? emptyCard : <HeatMap region="world" stamp={stamp} onPick={pick} rid={rid} />)}
      </div>
      <div {...pane("tac-dong")}>
        {seen.has("tac-dong") && (empty ? emptyCard : <ImpactMatrix region="world" stamp={stamp} rid={rid} focus={impact} />)}
      </div>
      <div {...pane("lich")}>
        {seen.has("lich") && <Agenda region="world" stamp={stamp} rid={rid} focus={event} onPick={pick} />}
      </div>
      <SourceNotice blsAt={d?.bls_at} className="mt-4" />
    </main>
  );
}
