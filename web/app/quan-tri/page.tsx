import type { Metadata } from "next";
import { AdminView } from "@/components/admin/AdminView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getAdmin, getAdminContests, getSession } from "@/lib/api";

export const metadata: Metadata = { title: "Quản trị" };

/** /quan-tri: người dùng, gói, doanh thu, chi phí Agent, khóa và gia hạn bằng tay (roadmap #42). Chỉ admin. */
export default async function AdminPage() {
  const [result, session, contests] = await Promise.all([
    getAdmin().catch((err: unknown) => {
      if (err instanceof ApiError) return err;
      throw err; // lỗi không lường trước -> error.tsx
    }),
    getSession().catch(() => null),
    getAdminContests().then((r) => r.contests).catch(() => null), // giải đấu (#86 bước 7a): lỗi thì thẻ báo không tải được
  ]);
  if (result instanceof ApiError) {
    const title = result.code === "admin_required" ? "Trang này chỉ dành cho admin"
      : result.status === 503 ? "Máy chủ phân tích chưa sẵn sàng" : "Không tải được trang quản trị";
    return <ErrorPanel title={title} message={result.message} />;
  }
  return <AdminView data={result} self={session?.username ?? null} contests={contests} />;
}
