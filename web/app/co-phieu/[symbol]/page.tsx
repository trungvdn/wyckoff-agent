import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { AnalysisQuota, VIEW_LIMIT, ViewLimitPanel } from "@/components/billing/AnalysisQuota";
import { ApiError, getAnalysis, getSubscription } from "@/lib/api";
import { DEMO_SYMBOL, SYMBOL_RE, normalizeSymbol, parseTimeframe, symbolHref } from "@/lib/market";

type Props = {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<{ tf?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const symbol = normalizeSymbol((await params).symbol);
  return SYMBOL_RE.test(symbol) ? { title: symbol } : {};
}

/** /co-phieu/HPG (khung ngày) và /co-phieu/HPG?tf=1W (khung tuần). Phân tích chạy trên server (FastAPI). */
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
    if (result.status === 403 && result.code === DEMO_ONLY) return <DemoOnlyPanel symbol={symbol} demoHref={symbolHref(DEMO_SYMBOL, tf)} />;
    // Bản miễn phí đã xem đủ số mã hôm nay (`analysis_max`): lý do và các mã mở lại được
    if (result.status === 403 && result.code === VIEW_LIMIT) {
      const sub = await getSubscription().catch(() => null);
      return <ViewLimitPanel symbol={symbol} message={result.message} viewed={sub?.access.analysis_today ?? []} />;
    }
    const title = result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : `Không phân tích được ${symbol}`;
    return <ErrorPanel title={title} message={result.message} />;
  }
  // Gọi sau phân tích để số mã đã xem gồm cả mã này; hạng không giới hạn thì `analysis_max` là null
  const access = (await getSubscription().catch(() => null))?.access;
  const viewed = access?.analysis_max != null ? access.analysis_today : null;
  // key: đổi mã / khung -> dựng lại toàn bộ (xóa lịch sử chat, diễn giải cũ)
  return (
    <>
      {access?.analysis_max != null && viewed && <AnalysisQuota used={viewed.length} limit={access.analysis_max} />}
      <Dashboard key={`${symbol}-${tf}`} data={result} />
    </>
  );
}
