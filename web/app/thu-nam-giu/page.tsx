import type { Metadata } from "next";
import { DEMO_ONLY, DemoOnlyPanel } from "@/components/dashboard/DemoOnlyPanel";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { HoldingView } from "@/components/holding/HoldingView";
import { ApiError, getHolding } from "@/lib/api";
import { DEFAULT_SYMBOL, DEMO_SYMBOL, HOLDING_HREF, holdingTarget, readingHref } from "@/lib/market";

export const metadata: Metadata = { title: "Thử nắm giữ" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** /thu-nam-giu?ma=HPG&phien=120: mua một mã rồi giữ thì trước đây phải chịu những gì (docs/holding-test.md). */
export default async function HoldingPage({ searchParams }: { searchParams: Promise<{ ma?: string | string[]; phien?: string | string[] }> }) {
  const q = await searchParams;
  const { symbol, sessions } = holdingTarget(one(q.ma), one(q.phien));
  const result = await getHolding(symbol, sessions).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) {
    if (result.code === DEMO_ONLY) return <DemoOnlyPanel symbol="Thử nắm giữ" demoHref={readingHref(DEMO_SYMBOL)} />;
    return (
      <ErrorPanel title={result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : `Không tải được giá của ${symbol}`} message={result.message}
        link={{ href: HOLDING_HREF, label: `Thử nắm giữ ${DEFAULT_SYMBOL}` }} />
    );
  }
  return <HoldingView initial={result} />;
}
