import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AnalysisQuota, VIEW_LIMIT, ViewLimitPanel } from "@/components/billing/AnalysisQuota";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ReadingView } from "@/components/reading/ReadingView";
import { ApiError, getReading, getSubscription } from "@/lib/api";
import { DEMO_SYMBOL, SYMBOL_RE, normalizeSymbol, parseTimeframe, readingHref } from "@/lib/market";

type Props = { params: Promise<{ symbol: string }>; searchParams: Promise<{ tf?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const symbol = normalizeSymbol((await params).symbol);
  return SYMBOL_RE.test(symbol) ? { title: `${symbol} · Hồ sơ Wyckoff` } : {};
}

/** /co-phieu/HPG/ho-so[?tf=1W]: đọc một mã theo sáu bước Wyckoff (docs/wyckoff-reading.md). Tính lượt xem như trang biểu
 *  đồ; hạng miễn phí nhận hai bước đầu, API cắt phần còn lại. */
export default async function ReadingPage({ params, searchParams }: Props) {
  const raw = (await params).symbol, symbol = normalizeSymbol(raw);
  const { tf: tfRaw } = await searchParams, tf = parseTimeframe(tfRaw);
  if (!SYMBOL_RE.test(symbol)) notFound();
  if (raw !== symbol || (tfRaw !== undefined && tfRaw !== "1W")) redirect(readingHref(symbol, tf));
  const result = await getReading(symbol, tf).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  const access = (await getSubscription().catch(() => null))?.access;
  if (result instanceof ApiError) {
    if (result.status === 403 && result.code === DEMO_ONLY) return <DemoOnlyPanel symbol={symbol} demoHref={readingHref(DEMO_SYMBOL, tf)} />;
    if (result.status === 403 && result.code === VIEW_LIMIT) return <ViewLimitPanel symbol={symbol} message={result.message} viewed={access?.analysis_today ?? []} />;
    return <ErrorPanel title={result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : `Không phân tích được ${symbol}`} message={result.message} />;
  }
  return (
    <>
      {access?.analysis_max != null && <div className="mb-3"><AnalysisQuota used={access.analysis_today?.length ?? 0} limit={access.analysis_max} /></div>}
      {/* key theo mã, khung và ngày dữ liệu: đổi mã thì bước đang đọc, lựa chọn, kế hoạch bắt đầu lại */}
      <ReadingView key={`${symbol}-${tf}-${result.as_of}`} data={result} />
    </>
  );
}
