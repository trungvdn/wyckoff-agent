import { redirect } from "next/navigation";
import { DEFAULT_SYMBOL, fundamentalHref } from "@/lib/market";

// "/co-phieu" (thiếu mã, mục menu Phân tích cổ phiếu) -> Phân tích cơ bản của mã mặc định
export default function StocksIndex() {
  redirect(fundamentalHref(DEFAULT_SYMBOL));
}
