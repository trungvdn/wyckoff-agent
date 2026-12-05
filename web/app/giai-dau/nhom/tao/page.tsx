import type { Metadata } from "next";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeagueForm } from "@/components/leagues/LeagueForm";
import { cx } from "@/components/ui/Card";
import { ApiError, getLeagues } from "@/lib/api";
import { NARROW_FRAME } from "@/lib/market";

export const metadata: Metadata = { title: "Tạo giải nhóm" };

/** /giai-dau/nhom/tao: form tạo giải nhóm (#102); tạo xong chuyển tới sảnh chờ. */
export default async function NewLeaguePage() {
  const data = await getLeagues().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được form tạo giải" message={data.message} />;
  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <ContestTabs />
      <h1 className="m-0 text-xl font-semibold text-fg">Tạo giải nhóm</h1>
      <div className="w-full max-w-[760px]">
        <LeagueForm options={data.options} nickname={data.nickname} />
      </div>
    </main>
  );
}
