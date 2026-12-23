import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperPortfolioView } from "@/components/paper/PaperPortfolioView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaperPortfolio } from "@/lib/api";

export const metadata: Metadata = { title: "Danh mục giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string }> };

/** /dau-tu-gia-lap/danh-muc: mã đang giữ của tài khoản ảo, khoảng cách tới mức chốt lãi, chốt lỗ tự đặt (#85). */
export default async function PaperPortfolioPage({ searchParams }: Props) {
  const account = (await searchParams)["tai-khoan"] || null;
  const data = await getPaperPortfolio(account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được danh mục giả lập" message={data.message} />;
  return <PaperChildTab tab="portfolio"><PaperPortfolioView initial={data} /></PaperChildTab>;
}
