import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperBoardView } from "@/components/paper/PaperBoardView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaperBoard } from "@/lib/api";
import { PAPER_BOARD_DEFAULT_GROUP } from "@/lib/paperTabCache";

export const metadata: Metadata = { title: "Bảng giá giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string }> };

/** /dau-tu-gia-lap/bang-gia: giá cuối phiên kiểu bảng điện, bấm một mã để sang Đặt lệnh (#85). */
export default async function PaperBoardPage({ searchParams }: Props) {
  const account = (await searchParams)["tai-khoan"] || null;
  const data = await getPaperBoard(PAPER_BOARD_DEFAULT_GROUP, account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được bảng giá" message={data.message} />;
  return <PaperChildTab tab="board"><PaperBoardView initial={data} /></PaperChildTab>;
}
