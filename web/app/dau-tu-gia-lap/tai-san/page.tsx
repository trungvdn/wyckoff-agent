import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperAssetsView } from "@/components/paper/PaperAssetsView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaperAssets } from "@/lib/api";
import { PAPER_ASSETS_DEFAULT_PERIOD } from "@/lib/paperTabCache";

export const metadata: Metadata = { title: "Tài sản giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string }> };

/** /dau-tu-gia-lap/tai-san: biến động tổng tài sản, cơ cấu, nguồn gốc lãi lỗ của tài khoản ảo hiện tại (#85). */
export default async function PaperAssetsPage({ searchParams }: Props) {
  const account = (await searchParams)["tai-khoan"] || null;
  const data = await getPaperAssets(PAPER_ASSETS_DEFAULT_PERIOD, account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được tài sản giả lập" message={data.message} />;
  return <PaperChildTab tab="assets"><PaperAssetsView initial={data} /></PaperChildTab>;
}
