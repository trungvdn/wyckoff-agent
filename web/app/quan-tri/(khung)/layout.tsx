import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAdmin, getAdminContests, getSession } from "@/lib/api";
import { TODAY_HREF } from "@/lib/market";

async function load() {
  const [data, session, contests] = await Promise.all([
    getAdmin().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err; // lỗi không lường trước -> error.tsx
    }),
    getSession().catch(() => null),
    getAdminContests().then((r) => r.contests).catch(() => null), // giải đấu (#86 bước 7a): lỗi thì trang Giải đấu báo không tải được
  ]);
  return { data, session, contests, now: new Date().toISOString() };
}

/** Khung /quan-tri/* (#42), chỉ admin: tải số liệu một lần cho cả 9 trang. Nằm trong nhóm (khung) để loading.tsx, error.tsx
 *  ở /quan-tri bao được cả layout này. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { data, session, contests, now } = await load();
  if (data instanceof ApiError) {
    const denied = data.code === "admin_required";
    const title = denied ? "Trang này chỉ dành cho admin" : data.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được trang quản trị";
    return <main className="mx-auto w-full max-w-[760px] px-4 py-10"><ErrorPanel title={title} message={data.message} retry={!denied} link={{ href: TODAY_HREF, label: "Về ứng dụng" }} /></main>;
  }
  return <AdminShell data={data} self={session?.username ?? null} contests={contests} now={now}>{children}</AdminShell>;
}
