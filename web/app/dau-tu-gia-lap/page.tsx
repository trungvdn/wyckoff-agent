import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperOverviewView } from "@/components/paper/PaperOverviewView";
import { PaperChildTab } from "@/components/paper/PaperTabShell";
import { ApiError, getPaper } from "@/lib/api";

export const metadata: Metadata = { title: "Đầu tư giả lập" };

type Props = { searchParams: Promise<{ "tai-khoan"?: string }> };

/** /dau-tu-gia-lap: tài khoản tiền ảo, danh mục, đặt lệnh (#85, docs/paper-trading.md). Mọi số liệu tính ở server. */
export default async function PaperPage({ searchParams }: Props) {
  const account = (await searchParams)["tai-khoan"] || null;
  const data = await getPaper(undefined, account).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được tài khoản giả lập" message={data.message} />;
  // Không gắn key theo tài khoản: đổi tài khoản giữ trang và biểu đồ, PaperOverviewView tự tải (cache, tải trước)
  return <PaperChildTab tab="overview"><PaperOverviewView initial={data} /></PaperChildTab>;
}
