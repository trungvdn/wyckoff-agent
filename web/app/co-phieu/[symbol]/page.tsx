import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { WorkspaceData } from "@/components/dashboard/WorkspaceLayout";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { AnalysisQuota, VIEW_LIMIT, ViewLimitPanel } from "@/components/billing/AnalysisQuota";
import { ApiError, getAnalysis, getSubscription } from "@/lib/api";
import { DEMO_SYMBOL, SYMBOL_RE, normalizeSymbol, parseTimeframe, symbolHref } from "@/lib/market";
import { WS_HEAD } from "@/lib/workspaceGrid";

type Props = {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<{ tf?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const symbol = normalizeSymbol((await params).symbol);
  return SYMBOL_RE.test(symbol) ? { title: symbol } : {};
}

/** /co-phieu/HPG (khung ngày) và /co-phieu/HPG?tf=1W (khung tuần). Phân tích chạy trên server (FastAPI). Trang nằm
 *  trong lưới của layout (WorkspaceLayout, cạnh Watchlist): Dashboard do layout vẽ từ phân tích trang gửi lên
 *  (`WorkspaceData`); bảng báo lỗi, hạn mức là một ô rộng hết lưới (`WS_HEAD`). */
export default async function StockPage({ params, searchParams }: Props) {
  const raw = (await params).symbol;
  const symbol = normalizeSymbol(raw);
  const { tf: tfRaw } = await searchParams;
  const tf = parseTimeframe(tfRaw);

  if (!SYMBOL_RE.test(symbol)) notFound();
  // Một URL chuẩn cho mỗi mã / khung: chữ hoa, bỏ ?tf=1D và tf không hợp lệ
  if (raw !== symbol || (tfRaw !== undefined && tfRaw !== "1W")) redirect(symbolHref(symbol, tf));

  const result = await getAnalysis(symbol, tf).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    // Chỉ mở mã DEMO (chờ hợp đồng nguồn dữ liệu): câu báo và nút sang DEMO
    if (result.status === 403 && result.code === DEMO_ONLY) return <><WorkspaceData data={null} /><div className={WS_HEAD}><DemoOnlyPanel symbol={symbol} demoHref={symbolHref(DEMO_SYMBOL, tf)} /></div></>;
    // Bản miễn phí đã xem đủ số mã hôm nay (`analysis_max`): lý do và các mã mở lại được
    if (result.status === 403 && result.code === VIEW_LIMIT) {
      const sub = await getSubscription().catch(() => null);
      return <><WorkspaceData data={null} /><div className={WS_HEAD}><ViewLimitPanel symbol={symbol} message={result.message} viewed={sub?.access.analysis_today ?? []} /></div></>;
    }
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : `Không phân tích được ${symbol}`;
    return <><WorkspaceData data={null} /><div className={WS_HEAD}><ErrorPanel title={title} message={result.message} /></div></>;
  }
  // Gọi sau phân tích để số mã đã xem gồm cả mã này; hạng không giới hạn thì `analysis_max` là null
  const access = (await getSubscription().catch(() => null))?.access;
  const viewed = access?.analysis_max != null ? access.analysis_today : null;
  // Dashboard do layout vẽ (WorkspaceLayout) để đổi mã không dựng lại các nút, công cụ; trang chỉ gửi phân tích lên
  return (
    <>
      {access?.analysis_max != null && viewed && <div className={WS_HEAD}><AnalysisQuota used={viewed.length} limit={access.analysis_max} /></div>}
      <WorkspaceData data={result} />
    </>
  );
}
