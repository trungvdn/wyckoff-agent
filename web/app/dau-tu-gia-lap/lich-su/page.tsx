import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { PaperHistoryView } from "@/components/paper/PaperHistoryView";
import { ApiError, getPaperHistory } from "@/lib/api";

export const metadata: Metadata = { title: "Lịch sử giả lập" };

/** /dau-tu-gia-lap/lich-su: sổ cái tiền, lệnh đã khớp, lãi lỗ đã chốt (#85). */
export default async function PaperHistoryPage() {
  const data = await getPaperHistory().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được lịch sử giả lập" message={data.message} />;
  return <PaperHistoryView data={data} />;
}
