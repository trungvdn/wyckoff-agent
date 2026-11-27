import type { Metadata } from "next";
import { AvatarEditor } from "@/components/contests/AvatarEditor";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getContestAvatar, getSession } from "@/lib/api";

export const metadata: Metadata = { title: "Nhân vật của bạn" };

/** /giai-dau/nhan-vat: tạo, sửa nhân vật dùng ở lễ trao giải (#86 bước 7b, docs/contests.md#nhân-vật). */
export default async function AvatarPage() {
  const [data, session] = await Promise.all([
    getContestAvatar().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err;
    }),
    getSession().catch(() => null),
  ]);
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được nhân vật" message={data.message} />;
  return <AvatarEditor saved={data.avatar} profile={data.profile} seed={session?.username ?? ""} locked={data.locked} medals={data.medals}
    nicknameLocked={data.nickname_locked} />;
}
