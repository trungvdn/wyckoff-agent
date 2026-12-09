import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestsPreview } from "@/components/games/arcade/QuestsPreview";

export const metadata: Metadata = { title: "Xem thử Nhiệm vụ hằng ngày" };

/** /tro-choi/xem-thu-nhiem-vu: xem thử thẻ Nhiệm vụ hằng ngày với thanh chuyển trạng thái từng nhiệm vụ, không gọi server.
 *  Chỉ có ở bản dev; bản production trả 404. */
export default function QuestsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <QuestsPreview />;
}
