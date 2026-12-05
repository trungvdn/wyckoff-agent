import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeaguesView } from "@/components/leagues/LeaguesView";
import { ApiError, getLeagues } from "@/lib/api";

export const metadata: Metadata = { title: "Giải nhóm" };

/** /giai-dau/nhom: tạo giải nhóm, nhập mã mời, các giải mình đang ở (#102, docs/private-league.md#giao-diện). */
export default async function LeaguesPage() {
  const data = await getLeagues().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được giải nhóm" message={data.message} />;
  return <LeaguesView data={data} />;
}
