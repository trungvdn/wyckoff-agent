import type { Metadata } from "next";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeagueForm } from "@/components/leagues/LeagueForm";
import { cx } from "@/components/ui/Card";
import { ApiError, getLeague, getLeagues } from "@/lib/api";
import { NARROW_FRAME } from "@/lib/market";

export const metadata: Metadata = { title: "Tạo giải nhóm" };

type Props = { searchParams: Promise<{ tu?: string }> };

/** /giai-dau/nhom/tao: form tạo giải nhóm (#102); tạo xong chuyển tới sảnh chờ. `?tu=<mã giải đã kết thúc>`: mời lại
 *  nhóm cũ, điền sẵn luật (bước 5). */
export default async function NewLeaguePage({ searchParams }: Props) {
  const { tu } = await searchParams;
  const data = await getLeagues().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  // Giải cũ không còn hoặc chưa kết thúc thì bỏ qua, form trống như bình thường
  const old = tu ? await getLeague(tu).catch(() => null) : null;
  const from = old?.status === "ended" ? old : undefined;
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được form tạo giải" message={data.message} />;
  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <ContestTabs />
      <h1 className="m-0 text-xl font-semibold text-fg">{from ? "Tạo giải mới với nhóm này" : "Tạo giải nhóm"}</h1>
      <div className="w-full max-w-[760px]">
        <LeagueForm options={data.options} nickname={data.nickname} from={from} />
      </div>
    </main>
  );
}
