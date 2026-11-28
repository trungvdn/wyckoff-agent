import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperOverviewView } from "@/components/paper/PaperOverviewView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaper } from "@/lib/api";
import { PAPER_RULE_PARAM } from "@/lib/market";

export const metadata: Metadata = { title: "Đặt lệnh giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string; ma?: string; gia?: string; "quy-tac"?: string }> };

/** /dau-tu-gia-lap: tài khoản tiền ảo, danh mục, đặt lệnh (#85, docs/paper-trading.md). Mọi số liệu tính ở server. */
export default async function PaperPage({ searchParams }: Props) {
  const params = await searchParams;
  const account = params["tai-khoan"] || null;
  // `?ma=HPG`: mở từ Bảng giá; chỉ nhận mã hợp lệ
  const symbol = params.ma && /^[A-Z0-9]{3,10}$/.test(params.ma.toUpperCase()) ? params.ma.toUpperCase() : null;
  // `&gia=28.85`: giá bấm ở bên mua / bán, chỉ nhận số dương kèm mã
  const price = symbol && params.gia && /^\d{1,4}(\.\d{1,2})?$/.test(params.gia) ? Number(params.gia) : null;
  // `&quy-tac=1`: mở từ nút + Thiết lập ở trang Hôm nay, mở sẵn hộp thêm quy tắc bán của mã
  const openRule = symbol != null && params[PAPER_RULE_PARAM] === "1";
  const data = await getPaper(undefined, account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được tài khoản giả lập" message={data.message} />;
  // Không gắn key theo tài khoản: đổi tài khoản giữ trang và biểu đồ, PaperOverviewView tự tải (cache, tải trước)
  return <PaperChildTab tab="overview"><PaperOverviewView initial={data} initialSymbol={symbol} initialPrice={price} initialRule={openRule} /></PaperChildTab>;
}
