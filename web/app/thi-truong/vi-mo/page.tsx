import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { MacroHeader } from "@/components/macro/story/MacroHeader";
import { MarketChildTab } from "@/components/market/MarketTabShell";
import { MacroVnView } from "@/components/macro/vn/MacroVnView";
import { ApiError, getMacro } from "@/lib/api";

export const metadata: Metadata = { title: "Vĩ mô Việt Nam" };

/** /thi-truong/vi-mo (#83): thẻ chỉ số và biểu đồ. Mọi số liệu tính ở server, chỉ gồm số đã công bố. */
export default async function MacroPage() {
  const result = await getMacro("vn").catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err; // lỗi không lường trước -> error.tsx
  });
  if (result instanceof ApiError) return <MarketChildTab tab="vn"><div className="flex flex-col gap-4"><MacroHeader region="vn" /><ErrorPanel title="Không tải được số liệu vĩ mô" message={result.message} /></div></MarketChildTab>;
  return <MarketChildTab tab="vn"><MacroVnView data={result} /></MarketChildTab>;
}
