import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ShareCardView } from "@/components/share/ShareCardView";
import { ApiError, getShareCard } from "@/lib/api";
import { shareHeadline, SHARE_DISCLAIMER } from "@/lib/share";

type Props = { params: Promise<{ token: string }> };

async function load(token: string) {
  return getShareCard(token).catch((err: unknown) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });
}

/** Gốc tuyệt đối cho ảnh xem trước: WYCKOFF_PUBLIC_URL, không có thì host của yêu cầu. */
async function origin(): Promise<URL> {
  const env = process.env.WYCKOFF_PUBLIC_URL;
  if (env) return new URL(env);
  const h = await headers();
  return new URL(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = await load((await params).token).catch(() => null);
  const title = card ? `${card.nickname}: ${shareHeadline(card)}` : "Thẻ chia sẻ không còn";
  return {
    title,
    description: SHARE_DISCLAIMER,
    metadataBase: await origin(),
    robots: { index: false, follow: false },   // trang của từng người: không cho máy tìm kiếm lập chỉ mục
    openGraph: { title, description: SHARE_DISCLAIMER, type: "website", siteName: "Wyckoff Agent" },
    twitter: { card: "summary_large_image", title, description: SHARE_DISCLAIMER },
  };
}

/** /chia-se/<token>: thẻ thành tích giải đấu công khai (#86 bước 6), không cần đăng nhập, không có menu. */
export default async function SharePage({ params }: Props) {
  const card = await load((await params).token);
  if (!card) notFound();
  return <ShareCardView card={card} />;
}
