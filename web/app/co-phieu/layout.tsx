import { Suspense } from "react";
import { WorkspaceLayout } from "@/components/dashboard/WorkspaceLayout";

/** Trang Phương pháp Wyckoff (`/co-phieu/<mã>`): khung Workspace, Watchlist và Dashboard ở đây để đổi mã không dựng lại
 *  chúng (components/dashboard/WorkspaceLayout.tsx). Phân tích cơ bản (`/co-phieu/<mã>/co-ban`) đi thẳng.
 *  Suspense đặt ở layout (không có `[symbol]/loading.tsx`): ranh giới này không gắn key theo mã nên đổi mã trong trang giữ
 *  nội dung cũ tới khi phân tích mới về (transition); lần vào trang đầu tiên khung Workspace hiện khung chờ ngay. */
export default function StocksLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceLayout>
      <Suspense fallback={null}>{children}</Suspense>
    </WorkspaceLayout>
  );
}
