import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperOrdersView } from "@/components/paper/PaperOrdersView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaperOrders } from "@/lib/api";

export const metadata: Metadata = { title: "Sổ lệnh giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string }> };

/** /dau-tu-gia-lap/so-lenh: mọi lệnh của tài khoản ảo hiện tại (#85). */
export default async function PaperOrdersPage({ searchParams }: Props) {
  const account = (await searchParams)["tai-khoan"] || null;
  const data = await getPaperOrders("all", undefined, account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được sổ lệnh giả lập" message={data.message} />;
  return <PaperChildTab tab="orders"><PaperOrdersView initial={data.orders} /></PaperChildTab>;
}
