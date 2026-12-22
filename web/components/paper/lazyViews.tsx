"use client";

// Năm tab của Đầu tư giả lập, mỗi tab một gói JS riêng: page.tsx của tab trên URL import thẳng view của nó (server dựng), tab
// còn lại (PaperTabShell, loading.tsx) lấy ở đây nên không nằm trong lần tải đầu. `paperTabJobs` tải trước lúc rảnh để
// đổi tab vẫn hiện ngay.
import dynamic from "next/dynamic";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { PaperTab } from "@/lib/paperTabCache";

/** Khung giữ chỗ khi tab chưa có số liệu hoặc gói JS chưa về; cao gần bằng nội dung thật để chân trang không nhảy. */
export function TabSkeleton() {
  return (
    <main aria-busy="true" className="flex min-h-[60vh] flex-col gap-4 sm:gap-5">
      <Card className="min-h-[60vh]"><Skeleton /><Skeleton /><Skeleton /></Card>
    </main>
  );
}

const load = {
  board: () => import("./PaperBoardView").then((m) => m.PaperBoardView),
  overview: () => import("./PaperOverviewView").then((m) => m.PaperOverviewView),
  orders: () => import("./PaperOrdersView").then((m) => m.PaperOrdersView),
  assets: () => import("./PaperAssetsView").then((m) => m.PaperAssetsView),
  history: () => import("./PaperHistoryView").then((m) => m.PaperHistoryView),
};

export const PaperBoardView = dynamic(load.board, { loading: TabSkeleton });
export const PaperOverviewView = dynamic(load.overview, { loading: TabSkeleton });
export const PaperOrdersView = dynamic(load.orders, { loading: TabSkeleton });
export const PaperAssetsView = dynamic(load.assets, { loading: TabSkeleton });
export const PaperHistoryView = dynamic(load.history, { loading: TabSkeleton });

/** Tải gói JS của một tab (song song với số liệu của tab đó). */
export function preloadPaperTab(tab: PaperTab): Promise<unknown> {
  return load[tab]();
}

/** Tải trước gói JS của mọi tab, thư viện biểu đồ và tab Quy tắc bán của Đặt lệnh, lần lượt từng gói. */
export const paperTabJobs = (): (() => Promise<unknown>)[] => [
  ...(["overview", "board", "orders", "assets", "history"] as const).map((t) => load[t]),
  () => import("./PaperChart"),
  () => import("./PaperRulesTab"),
];
