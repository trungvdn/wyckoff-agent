import { shareImage } from "@/components/share/ShareImage";

/** Ảnh dọc 1080 × 1920 cho TikTok, story (#86 bước 6): tải về như file. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return shareImage(token, { width: 1080, height: 1920 }, { "Content-Disposition": `attachment; filename="the-giai-dau.png"` });
}
