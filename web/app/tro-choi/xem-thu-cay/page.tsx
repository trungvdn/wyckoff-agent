import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TreePreview } from "@/components/games/arcade/TreePreview";

export const metadata: Metadata = { title: "Xem thử Cây Hạt Mầm" };

/** /tro-choi/xem-thu-cay: trang xem thử hiệu ứng thẻ Cây Hạt Mầm (chưa tưới, đã tưới, từng cấp), không gọi server. Chỉ có ở
 *  bản dev; bản production trả 404. */
export default function TreePreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <TreePreview />;
}
