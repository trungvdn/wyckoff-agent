import type { Metadata } from "next";
import { ContestsView } from "@/components/contests/ContestsView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getContestRace, getContests } from "@/lib/api";

export const metadata: Metadata = { title: "Đấu trí bảng điện" };

/** /giai-dau: giải đang diễn ra, sắp mở và đã qua (#86, docs/contests.md#giao-diện). */
export default async function ContestsPage() {
  const data = await getContests().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được giải đấu" message={data.message} />;
  const running = data.contests.filter((c) => c.status === "running");
  const races = Object.fromEntries(await Promise.all(running.map(async (c) => [c.code, await getContestRace(c.code)] as const)));
  return <ContestsView data={data} races={races} />;
}
