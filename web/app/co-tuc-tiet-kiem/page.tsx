import type { Metadata } from "next";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { DividendView } from "@/components/dividends/DividendView";
import { ApiError, getDividendCompare } from "@/lib/api";
import { choiceFrom, choiceQuery, DEFAULT_CHOICE, DIVIDEND_YEARS, OFFLINE_TEXT } from "@/lib/dividends";
import { DEMO_SYMBOL, DIVIDEND_HREF, readingHref } from "@/lib/market";

export const metadata: Metadata = { title: "Cổ tức hay gửi tiết kiệm" };

/** /co-tuc-tiet-kiem?ma=REE&nam=10: cùng số vốn, giữ cổ phiếu nhận cổ tức hay gửi sổ 12 tháng (docs/dividend-deposit.md). */
export default async function DividendPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const choice = choiceFrom((key) => { const v = q[key]; return typeof v === "string" ? v : ""; });
  const result = await getDividendCompare(choice).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    if (result.code === DEMO_ONLY) return <DemoOnlyPanel symbol="Cổ tức hay gửi tiết kiệm" demoHref={readingHref(DEMO_SYMBOL)} />;
    if (result.code === "dividends_short") {
      const years = DIVIDEND_YEARS.filter((y) => y < choice.years).at(-1) ?? 1;
      return <ErrorPanel retry={false} status="Chưa đủ dữ liệu giá" title={`Chưa đủ ${choice.years} năm`} message={result.message} link={{ href: `${DIVIDEND_HREF}${choiceQuery({ ...choice, years })}`, label: `Xem ${choice.symbol} ${years} năm` }} />;
    }
    const other = choice.symbol === DEFAULT_CHOICE.symbol ? "REE" : DEFAULT_CHOICE.symbol;
    return (
      <ErrorPanel title={result.status === 503 ? "Máy chủ chưa sẵn sàng" : `Chưa so sánh được ${choice.symbol}`} message={result.status === 503 ? OFFLINE_TEXT : result.message}
        link={{ href: `${DIVIDEND_HREF}?ma=${other}`, label: `Xem ${other}` }} />
    );
  }
  return <DividendView initial={result} />;
}
