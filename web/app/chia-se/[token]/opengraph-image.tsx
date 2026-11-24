import { shareImage } from "@/components/share/ShareImage";

// Ảnh xem trước khi dán link thẻ chia sẻ lên Facebook, Threads, Zalo (#86 bước 6)
export const alt = "Thẻ thành tích giải đấu đầu tư giả lập";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return shareImage(token, size);
}
