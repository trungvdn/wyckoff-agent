import type { Metadata } from "next";
import { ContestDetailView } from "@/components/contests/ContestDetailView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getContest, getContestRace } from "@/lib/api";

export const metadata: Metadata = { title: "Bảng xếp hạng giải" };

type Props = { params: Promise<{ code: string }> };

/** /giai-dau/[code]: bảng xếp hạng, ROI theo phiên của mình, giải thưởng (#86). */
export default async function ContestPage({ params }: Props) {
  const { code } = await params;
  const data = await getContest(code).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) {
    const message = data.status === 404 ? "Không có giải này." : data.message;
    return <ErrorPanel title="Không tải được giải" message={message} />;
  }
  const race = data.status === "upcoming" ? undefined : await getContestRace(code);
  return <ContestDetailView data={data} race={race} />;
}
