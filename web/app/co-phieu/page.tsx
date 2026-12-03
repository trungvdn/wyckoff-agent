import { redirect } from "next/navigation";
import { getSession } from "@/lib/api";
import { DEFAULT_SYMBOL, DEMO_SYMBOL, fundamentalHref } from "@/lib/market";

// "/co-phieu" (thiếu mã, mục menu Phân tích cổ phiếu) -> Phân tích cơ bản của mã mặc định; chỉ mở mã DEMO thì DEMO
export default async function StocksIndex() {
  const session = await getSession().catch(() => null);
  redirect(fundamentalHref(session?.analysis_demo_only ? DEMO_SYMBOL : DEFAULT_SYMBOL));
}
