import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeagueInviteView, LeagueMissing } from "@/components/leagues/LeagueInviteView";
import { ApiError, getLeagueInvite, getLeagues } from "@/lib/api";

export const metadata: Metadata = { title: "Lời mời giải nhóm" };

type Props = { params: Promise<{ invite: string }> };

/** /giai-dau/vao/MML-XXXXXX: trang mời giải nhóm (#102). Chưa đăng nhập thì proxy chuyển tới đăng nhập rồi quay lại. */
export default async function LeagueInvitePage({ params }: Props) {
  const { invite } = await params;
  const got = await Promise.all([getLeagueInvite(invite), getLeagues()]).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (got instanceof ApiError) {
    if (got.status === 404) return <LeagueMissing title="Không mở được lời mời" message="Mã mời không đúng, đã đổi hoặc giải đã hủy. Hỏi lại người mời mã mới." />;
    return <ErrorPanel title="Không mở được lời mời" message={got.message} />;
  }
  const [data, overview] = got;
  return <LeagueInviteView invite={invite} data={data} nickname={overview.nickname} />;
}
