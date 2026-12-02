import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FundamentalView } from "@/components/dashboard/FundamentalView";
import { SYMBOL_RE, fundamentalHref, normalizeSymbol } from "@/lib/market";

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
  // useSearchParams (?muc=) trong FundamentalView cần khung Suspense
  return <Suspense><FundamentalView symbol={symbol} /></Suspense>;
}
