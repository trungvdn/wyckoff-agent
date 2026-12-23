import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeagueMissing } from "@/components/leagues/LeagueInviteView";
import { LeagueView } from "@/components/leagues/LeagueView";
import { ApiError, getLeague, getLeagueFeed, getLeagueRace, getLeagueSummary, getLeagues } from "@/lib/api";

export const metadata: Metadata = { title: "Giải nhóm" };

type Props = { params: Promise<{ code: string }> };

/** /giai-dau/nhom/[code]: sảnh chờ, Đường đua, bảng xếp hạng, bảng tin, thành viên, luật, mời bạn, tổng kết khi đã kết thúc (#102).
 *  Người ngoài giải nhận 404. */
export default async function LeaguePage({ params }: Props) {
  const { code } = await params;
  const got = await Promise.all([getLeague(code), getLeagueRace(code), getLeagueFeed(code), getLeagues()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (got instanceof ApiError) {
    if (got.status === 404) return <LeagueMissing title="Không tìm thấy giải nhóm" message="Giải không có, hoặc bạn không còn ở giải này." />;
    return <ErrorPanel title="Không tải được giải" message={got.message} />;
  }
  const [data, race, feed, overview] = got;
  // Tổng kết có sau khi giải đóng; chưa có (409) thì trang vẫn hiện bảng chung cuộc
  const summary = data.status === "ended" ? await getLeagueSummary(code).catch(() => null) : null;
  return <LeagueView data={data} race={race} feed={feed} summary={summary} options={overview.options} nickname={overview.nickname} />;
}
