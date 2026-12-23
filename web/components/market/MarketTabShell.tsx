"use client";

// Giữ ba tab Thị trường (VN-Index, Vĩ mô Việt Nam, Thế giới) cùng sống trên một trang (keep-alive), cùng cơ chế với
// Đầu tư giả lập (PaperTabShell): đổi tab chỉ đổi URL bằng history.pushState (Next đồng bộ usePathname, nút Back vẫn dùng
// được) và ẩn tab không chọn bằng `hidden`, không unmount nên biểu đồ và số liệu đã tải đứng yên, không hiện Skeleton.
// - Tab của URL lúc tải trang do server dựng (`children` của layout: page.tsx bọc trong MarketChildTab).
// - Hai tab còn lại: số liệu tải trước khi trang rảnh (lib/marketTabCache.ts), dựng ở trình duyệt lần đầu bấm tới (LazyTab).
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { FadeIn } from "@/components/layout/PageTransition";
import { TabActiveContext } from "@/components/layout/TabStatus";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { MARKET_TABS, marketTabOf } from "@/lib/marketTabNav";
import { freshMarketTab, loadMarketTab, type MarketTab, type MarketTabData } from "@/lib/marketTabCache";
import { MacroVnView } from "@/components/macro/vn/MacroVnView";
import { MacroWorldView } from "@/components/macro/world/MacroWorldView";
import { MacroHeader } from "@/components/macro/story/MacroHeader";
import { MacroLoading } from "@/components/macro/story/MacroLoading";
import { MarketView } from "./MarketView";

const TABS = MARKET_TABS;
const TITLE: Record<MarketTab, string> = { index: "Thị trường", vn: "Vĩ mô Việt Nam", world: "Thế giới" };

const Ctx = createContext<{ setChildTab: (t: MarketTab) => void } | null>(null);

/** page.tsx bọc nội dung server dựng: báo cho shell biết `children` hiện là tab nào. */
export function MarketChildTab({ tab, children }: { tab: MarketTab; children: ReactNode }) {
  const set = useContext(Ctx)?.setChildTab;
  useLayoutEffect(() => { set?.(tab); }, [set, tab]);
  return <>{children}</>;
}

function TabSkeleton() {
  return (
    <main aria-busy="true" className="flex min-h-[60vh] flex-col gap-4 sm:gap-5">
      <Card className="min-h-[60vh]"><Skeleton /><Skeleton /><Skeleton /></Card>
    </main>
  );
}

/** Tab dựng ở trình duyệt: số liệu tải trước thì hiện ngay (0ms), chưa có thì Skeleton tới khi về. */
function LazyTab({ tab }: { tab: MarketTab }) {
  const [data, setData] = useState<MarketTabData[MarketTab] | null>(() => freshMarketTab(tab));
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    loadMarketTab(tab)
      .then((d) => { if (alive) setData((prev) => prev ?? d); })
      .catch((err: unknown) => { if (alive) setError(err instanceof Error ? err.message : "Không tải được dữ liệu."); });
    return () => { alive = false; };
  }, [tab, tries]);
  if (!data) {
    if (!error) return tab === "index" ? <TabSkeleton /> : <MacroLoading region={tab} />;
    return (
      <>
        {tab !== "index" && <MacroHeader region={tab} />}
        <Card className="items-start">
          <p role="alert" className="m-0 text-fg-2">{error}</p>
          <Button variant="ghost" onClick={() => { setError(null); setTries((n) => n + 1); }}>Thử lại</Button>
        </Card>
      </>
    );
  }
  return tab === "index"
    ? <MarketView data={data as MarketTabData["index"]} />
    : tab === "vn" ? <MacroVnView data={data as MarketTabData["vn"]} />
    : <MacroWorldView data={data as MarketTabData["world"]} />;
}

/** Bọc nội dung các tab trong layout của Thị trường. */
export function MarketTabShell({ children }: { children: ReactNode }) {
  const active = marketTabOf(usePathname());
  // Tab mà `children` (server dựng) đang chứa: lúc tải là tab của URL; điều hướng Next thật (link từ trang khác) thì
  // page.tsx mới báo lại qua MarketChildTab
  const [childTab, setChildTab] = useState<MarketTab>(active);
  const [visited, setVisited] = useState<ReadonlySet<MarketTab>>(() => new Set([active]));
  if (!visited.has(active)) setVisited(new Set(visited).add(active));
  useEffect(() => { document.title = `${TITLE[active]} · Paper2Pro`; }, [active]);
  // Tải trước số liệu hai tab còn lại khi trang rảnh: bấm sang là có số ngay
  useEffect(() => {
    const run = () => { for (const t of TABS) if (t !== childTab) loadMarketTab(t).catch(() => {}); };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(run, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(run, 500);
    return () => clearTimeout(id);
  }, [childTab]);
  const ctx = useMemo(() => ({ setChildTab }), []);
  return (
    <Ctx.Provider value={ctx}>
      {TABS.map((t) => {
        const content = t === childTab ? children : visited.has(t) ? <LazyTab tab={t} /> : null;
        if (!content) return null;
        return (
          // Mờ dần + trượt nhẹ 180ms mỗi lần tab hiện ra; tab ẩn vẫn sống, chỉ `hidden`
          <FadeIn key={t} trigger={t === active ? "on" : "off"} className={cx("flex min-w-0 flex-col gap-4 sm:gap-5", t !== active && "hidden")}>
            <TabActiveContext.Provider value={t === active}>{content}</TabActiveContext.Provider>
          </FadeIn>
        );
      })}
    </Ctx.Provider>
  );
}
