import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationsView } from "@/components/notifications/NotificationsView";

export const metadata: Metadata = { title: "Thông báo" };

/** /thong-bao: mọi thông báo theo nhóm, chi tiết từng tin (docs/notifications.md). Dữ liệu tải ở trình duyệt. */
export default function NotificationsPage() {
  return (
    <Suspense>
      <NotificationsView />
    </Suspense>
  );
}
