"use client";

// Khung trang Phương pháp Wyckoff (`app/co-phieu/layout.tsx`). App Router gắn key segment `[symbol]` theo mã: mọi thứ
// trong page.tsx dựng lại khi đổi mã, còn layout thì không. Vì vậy cả lưới `TripleWorkspace`, Watchlist và Dashboard
// (thanh mã, biểu đồ, Chẩn đoán, các tab) đều vẽ ở đây; page.tsx chỉ gửi phân tích lên bằng `WorkspaceData` (hoặc vẽ
// bảng lỗi, hạn mức). Đổi mã thì các nút, công cụ, tab đang chọn, lớp biểu đồ giữ nguyên, chỉ số liệu thay; trong lúc
// server phân tích mã mới, dữ liệu cũ mờ đi kèm thanh tiến trình (không có khung chờ thay cả trang). Khung chờ chỉ hiện
// ở lần vào trang đầu tiên. Trang con khác (`/co-phieu/<mã>/co-ban`: Phân tích cơ bản) có bố cục riêng nên đi thẳng.
import { Component, createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useParams, usePathname, useSearchParams, useSelectedLayoutSegments } from "next/navigation";
import { SetStatus } from "@/components/layout/StatusContext";
import { normalizeSymbol, parseTimeframe } from "@/lib/market";
import { reportError } from "@/lib/telemetry";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import { WS_HEAD } from "@/lib/workspaceGrid";
import { beginWorkspaceNav, endWorkspaceNav, useWorkspaceNavTarget } from "@/lib/workspaceNav";
import type { Analysis, Timeframe } from "@/lib/types";
import { ChartFocusProvider, TripleWorkspace } from "./ChartFocus";
import { Dashboard } from "./Dashboard";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { ErrorPanel } from "./ErrorPanel";
import { WorkspaceWatchlist } from "./WorkspaceWatchlist";

/** Trang mã đã gửi gì lên: phân tích, hoặc `null` khi trang đang hiện bảng lỗi / chỉ DEMO / hết lượt xem. */
type Report = { data: Analysis | null };
const ReportCtx = createContext<((r: Report | undefined) => void) | null>(null);

const keyOf = (symbol: string, tf: Timeframe) => `${symbol}-${tf}`;

/** page.tsx gửi phân tích (hoặc `null` khi có lỗi) lên khung ở layout. */
export function WorkspaceData({ data }: { data: Analysis | null }) {
  const report = useContext(ReportCtx);
  useEffect(() => {
    report?.({ data });
    return () => report?.(undefined);
  }, [report, data]);
  return null;
}

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  // /co-phieu/HPG -> ["HPG"]; /co-phieu/HPG/co-ban -> ["HPG", "co-ban"]
  const segments = useSelectedLayoutSegments();
  if (segments.length !== 1) return children;
  return <WorkspaceFrame>{children}</WorkspaceFrame>;
}

function WorkspaceFrame({ children }: { children: ReactNode }) {
  const params = useParams<{ symbol?: string }>();
  const pathname = usePathname();
  const search = useSearchParams();
  const symbol = normalizeSymbol(params.symbol ?? "");
  const tf = parseTimeframe(search.get("tf") ?? undefined);
  const key = keyOf(symbol, tf);
  const [report, setReport] = useState<Report | undefined>(undefined);
  const target = useWorkspaceNavTarget();

  // Bấm link sang mã / khung khác trong trang (Watchlist, nút khung, Chi tiết sự kiện...): ghi mã đích ngay
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.origin !== location.origin) return;
      if (a.pathname + a.search === location.pathname + location.search) return;
      beginWorkspaceNav(a.pathname + a.search);
    };
    // Pha capture: Link của Next gọi preventDefault trong handler của nó nên không đợi tới pha bubble
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  // URL đổi (điều hướng xong, kể cả nút Back) hoặc rời trang: hết chờ
  const url = `${pathname}?${search.toString()}`;
  useEffect(() => {
    endWorkspaceNav();
  }, [url]);
  useEffect(() => () => endWorkspaceNav(), []);

  const data = report?.data ?? null;
  const dataKey = data ? keyOf(data.symbol, data.timeframe) : null;
  const pending = target !== null && target !== dataKey;
  // Dòng Watchlist chuyển theo mã vừa bấm; phiên của biểu đồ chỉ dùng khi đúng mã, khung đang hiện
  const [watchSymbol, watchTf] = pending && target ? splitKey(target) : [symbol, tf];
  const asOf = data && dataKey === keyOf(watchSymbol, watchTf) ? data.as_of : null;

  return (
    <ReportCtx.Provider value={setReport}>
      <ChartFocusProvider resetKey={dataKey ?? key}>
        {/* `data-ws-error`: trang đang hiện bảng lỗi / chỉ DEMO / hết lượt xem, không có thanh mã -> globals.css hiện lại
            hàng tiêu đề chung (ô mã, Mua / Bán) */}
        <div className={`wy-terminal ${WORKSPACE_FONT_CLASS} pb-16`} data-ws-error={report && !report.data ? "" : undefined}>
          <TripleWorkspace measureKey={dataKey ?? undefined} left={<WorkspaceWatchlist symbol={watchSymbol} tf={watchTf} asOf={asOf} />}>
            {children}
            {data ? (
              <DashboardBoundary resetKey={dataKey ?? ""}>
                <Dashboard data={data} pending={pending} />
              </DashboardBoundary>
            ) : report === undefined ? (
              <DashboardSkeleton />
            ) : null}
          </TripleWorkspace>
        </div>
      </ChartFocusProvider>
      {(pending || report === undefined) && <SetStatus kind="loading" text="Đang phân tích…" />}
    </ReportCtx.Provider>
  );
}

function splitKey(k: string): [string, Timeframe] {
  const i = k.lastIndexOf("-");
  return [k.slice(0, i), parseTimeframe(k.slice(i + 1))];
}

/** Lỗi khi vẽ Dashboard (trước ở `[symbol]/error.tsx`, nay Dashboard nằm ở layout): báo trong ô, Watchlist vẫn dùng được. */
class DashboardBoundary extends Component<{ resetKey: string; children: ReactNode }, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { error: Error | null; key: string }) {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null;
  }
  componentDidCatch(error: Error) {
    reportError(error, "/co-phieu/[symbol]");
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={WS_HEAD}>
        <ErrorPanel title="Đã có lỗi khi hiển thị dashboard" message={this.state.error.message} onRetry={() => this.setState({ error: null })} />
      </div>
    );
  }
}
