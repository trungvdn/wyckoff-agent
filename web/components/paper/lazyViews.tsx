"use client";

// Sáu tab của Đầu tư giả lập, mỗi tab một gói JS riêng: page.tsx của tab trên URL import thẳng view của nó (server dựng), tab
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

/** Khung giữ chỗ của tab Tài sản: cùng lưới và chiều cao với nội dung thật (hàng số tổng, biểu đồ 8 | 4, bảng nắm giữ). */
export function AssetsSkeleton() {
  return (
    <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
      <div className="flex h-[184px] flex-col gap-2 sm:h-[108px]"><Skeleton className="h-5 w-28" /><Skeleton className="h-12 w-72 max-w-full" /><Skeleton className="h-5 w-96 max-w-full" /><Skeleton className="mt-auto h-11 w-full sm:hidden" /></div>
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-12">
        <Card className="min-h-[688px] wide:col-span-8"><Skeleton className="h-9 w-full" /><Skeleton className="h-[380px] w-full flex-1" /><Skeleton className="h-16 w-full" /></Card>
        <Card className="min-h-[688px] items-center wide:col-span-4"><Skeleton className="h-9 w-full" /><Skeleton className="size-[196px] rounded-full" /><Skeleton className="h-48 w-full" /></Card>
      </div>
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-12">
        <Card className="min-h-[320px] wide:col-span-7"><Skeleton className="h-6 w-56" /><Skeleton className="h-40 w-full" /></Card>
        <Card className="min-h-[320px] wide:col-span-5"><Skeleton className="h-6 w-56" /><Skeleton className="h-40 w-full" /></Card>
      </div>
    </main>
  );
}

/** Khung giữ chỗ của tab Danh mục: hàng số tổng, dải tỷ trọng, Cần xem lại, danh sách mã. */
export function PortfolioSkeleton() {
  return (
    <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
      <div className="flex h-[239px] flex-col gap-2 md:max-wide:h-[180px] wide:h-[100px]"><Skeleton className="h-5 w-28" /><Skeleton className="h-12 w-72 max-w-full" /><Skeleton className="h-5 w-64 max-w-full" /></div>
      <Skeleton className="h-14 w-full sm:h-[63px]" />
      <Skeleton className="h-11 w-72 max-w-full" />
      <Card className="min-h-[190px]"><Skeleton className="h-6 w-36" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></Card>
      <Card className="min-h-[460px]"><Skeleton className="h-6 w-40" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></Card>
    </main>
  );
}

/** Khung giữ chỗ của tab Lịch sử: hàng tổng, biểu đồ | so sánh, nhật ký, cùng lưới với nội dung thật. */
export function HistorySkeleton() {
  return (
    <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
      <div className="flex min-h-[282px] flex-col gap-2 sm:min-h-[160px]"><Skeleton className="h-9 w-full sm:w-96" /><Skeleton className="mt-3 h-5 w-32" /><Skeleton className="h-12 w-72 max-w-full" /><Skeleton className="h-5 w-96 max-w-full" /></div>
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-12">
        <Card className="min-h-[470px] wide:col-span-8"><Skeleton className="h-9 w-full" /><Skeleton className="h-[320px] w-full flex-1" /></Card>
        <Card className="min-h-[470px] wide:col-span-4"><Skeleton className="h-6 w-40" /><Skeleton className="h-[360px] w-full flex-1" /></Card>
      </div>
      <Card className="min-h-[600px]"><Skeleton className="h-9 w-72 max-w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></Card>
    </main>
  );
}

const load = {
  board: () => import("./PaperBoardView").then((m) => m.PaperBoardView),
  overview: () => import("./PaperOverviewView").then((m) => m.PaperOverviewView),
  portfolio: () => import("./PaperPortfolioView").then((m) => m.PaperPortfolioView),
  orders: () => import("./PaperOrdersView").then((m) => m.PaperOrdersView),
  assets: () => import("./PaperAssetsView").then((m) => m.PaperAssetsView),
  history: () => import("./PaperHistoryView").then((m) => m.PaperHistoryView),
};

export const PaperBoardView = dynamic(load.board, { loading: TabSkeleton });
export const PaperOverviewView = dynamic(load.overview, { loading: TabSkeleton });
export const PaperPortfolioView = dynamic(load.portfolio, { loading: PortfolioSkeleton });
export const PaperOrdersView = dynamic(load.orders, { loading: TabSkeleton });
export const PaperAssetsView = dynamic(load.assets, { loading: AssetsSkeleton });
export const PaperHistoryView = dynamic(load.history, { loading: HistorySkeleton });

/** Tải gói JS của một tab (song song với số liệu của tab đó). */
export function preloadPaperTab(tab: PaperTab): Promise<unknown> {
  return load[tab]();
}

/** Tải trước gói JS của mọi tab, thư viện biểu đồ và tab Quy tắc bán của Đặt lệnh, lần lượt từng gói. */
export const paperTabJobs = (): (() => Promise<unknown>)[] => [
  ...(["overview", "board", "portfolio", "orders", "assets", "history"] as const).map((t) => load[t]),
  () => import("./PaperChart"),
  () => import("./PaperRulesTab"),
];
