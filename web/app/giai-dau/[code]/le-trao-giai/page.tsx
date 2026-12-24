import type { Metadata } from "next";
import { CeremonyView } from "@/components/contests/CeremonyView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getContestCeremony, getSession } from "@/lib/api";

export const metadata: Metadata = { title: "Lễ trao giải" };

type Props = { params: Promise<{ code: string }> };

/** /giai-dau/[code]/le-trao-giai: lịch, đếm ngược, Nhắc tôi (#86 bước 7c, docs/contests.md#lịch-lễ). */
export default async function CeremonyPage({ params }: Props) {
  const { code } = await params;
  const [data, session] = await Promise.all([
    getContestCeremony(code).catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err;
    }),
    getSession().catch(() => null),
  ]);
  if (data instanceof ApiError) {
    const message = data.status === 404 ? "Không có giải này." : data.message;
    return <ErrorPanel title="Không tải được lễ trao giải" message={message} />;
  }
  return (
    <CeremonyView code={data.contest.code} name={data.contest.name} avatar={data.avatar} gown={data.gown === true} profile={data.profile}
      state={{ ceremony: data.ceremony, show: data.show, hall: data.hall }} seed={session?.username ?? ""} isAdmin={data.is_admin}
      speech={data.speech} />
  );
}
