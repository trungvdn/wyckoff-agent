import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { MarketChildTab } from "@/components/market/MarketTabShell";
import { MacroView } from "@/components/macro/MacroView";
import { ApiError, getMacro } from "@/lib/api";

export const metadata: Metadata = { title: "Thế giới" };

/** /thi-truong/the-gioi (#83): thẻ chỉ số và biểu đồ. Mọi số liệu tính ở server, chỉ gồm số đã công bố. */
export default async function MacroPage() {
  const result = await getMacro("world").catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) return <MarketChildTab tab="world"><ErrorPanel title="Không tải được số liệu vĩ mô" message={result.message} /></MarketChildTab>;
  return <MarketChildTab tab="world"><MacroView data={result} /></MarketChildTab>;
}
