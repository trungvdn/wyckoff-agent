import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { MacroHeader } from "@/components/macro/story/MacroHeader";
import { MarketChildTab } from "@/components/market/MarketTabShell";
import { MacroWorldView } from "@/components/macro/world/MacroWorldView";
import { ApiError, getMacro } from "@/lib/api";

export const metadata: Metadata = { title: "Thế giới" };

/** /thi-truong/the-gioi (#83): Vĩ mô Thế giới V1.0 (Tổng quan, Chỉ số, Lịch công bố). Mọi số liệu tính ở server, chỉ gồm số đã công bố. */
export default async function MacroPage() {
  const result = await getMacro("world").catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) return <MarketChildTab tab="world"><div className="flex flex-col gap-4"><MacroHeader region="world" /><ErrorPanel title="Không tải được số liệu vĩ mô" message={result.message} /></div></MarketChildTab>;
  return <MarketChildTab tab="world"><MacroWorldView data={result} /></MarketChildTab>;
}
