import { PaperTabLoading } from "@/components/paper/PaperTabLoading";

/** Quay lại tab đã xem thì hiện ngay bản đã tải trong lúc chờ số mới (lib/paperTabCache.ts). */
export default function Loading() {
  return <PaperTabLoading tab="portfolio" />;
}
