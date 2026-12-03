import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { FundamentalView } from "@/components/dashboard/FundamentalView";
import { getSession } from "@/lib/api";
import { DEMO_SYMBOL, SYMBOL_RE, fundamentalHref, normalizeSymbol } from "@/lib/market";

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const symbol = normalizeSymbol((await params).symbol);
  return SYMBOL_RE.test(symbol) ? { title: `${symbol} · Phân tích cơ bản` } : {};
}

/** /co-phieu/HPG/co-ban[?muc=ket-qua-kinh-doanh]: mục con Phân tích cơ bản của Phân tích cổ phiếu. Số liệu lấy ở trình duyệt
 *  từ `/api/stocks/{mã}/summary` (tab Tổng quan) và `/api/stocks/{mã}/financials` (bốn tab báo cáo tài chính,
 *  docs/financials.md); không chạy phân tích Wyckoff nên không tính vào số mã xem mỗi ngày. */
export default async function FundamentalPage({ params }: Props) {
  const raw = (await params).symbol;
  const symbol = normalizeSymbol(raw);
  if (!SYMBOL_RE.test(symbol)) notFound();
  if (raw !== symbol) redirect(fundamentalHref(symbol));
  // Chỉ mở mã DEMO (WYCKOFF_ANALYSIS_DEMO_ONLY): API cũng trả 403 `demo_only`, ở đây báo luôn thay vì vẽ trang rỗng
  if (symbol !== DEMO_SYMBOL) {
    const session = await getSession().catch(() => null);
    if (session?.analysis_demo_only) return <DemoOnlyPanel symbol={symbol} demoHref={fundamentalHref(DEMO_SYMBOL)} />;
  }
  // useSearchParams (?muc=) trong FundamentalView cần khung Suspense
  return <Suspense><FundamentalView symbol={symbol} /></Suspense>;
}
