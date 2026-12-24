import type { Metadata } from "next";
import { AvatarEditor } from "@/components/contests/AvatarEditor";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getContestAvatar, getContests, getSession } from "@/lib/api";
import { contestHref } from "@/lib/market";

export const metadata: Metadata = { title: "Nhân vật của bạn" };

/** /giai-dau/nhan-vat: tạo, sửa nhân vật dùng ở lễ trao giải (#86 bước 7b, docs/contests.md#nhân-vật). */
export default async function AvatarPage() {
  const [data, session, contests] = await Promise.all([
    getContestAvatar().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err;
    }),
    getSession().catch(() => null),
    // Chỉ để có liên kết "Xem thẻ chia sẻ ngay" sau khi lưu; lỗi thì bỏ liên kết
    getContests().catch(() => null),
  ]);
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được nhân vật" message={data.message} />;
  // Thẻ chia sẻ ở trang chi tiết giải mình tham gia: ưu tiên giải đang diễn ra, rồi giải đã qua gần nhất
  const joined = (contests?.contests ?? []).filter((c) => c.joined && c.status !== "upcoming");
  const share = joined.find((c) => c.status === "running") ?? joined[0];
  return <AvatarEditor saved={data.avatar} gown={data.gown === true} profile={data.profile} seed={session?.username ?? ""} locked={data.locked} medals={data.medals}
    nicknameLocked={data.nickname_locked} shareHref={share ? `${contestHref(share.code)}#contest-share-h` : null} />;
}
