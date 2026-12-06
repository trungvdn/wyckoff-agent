import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamView } from "@/components/certificates/ExamView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getCertificates } from "@/lib/api";
import { CERT_FONT_CLASS } from "@/lib/certFonts";

export const metadata: Metadata = { title: "Bài thi tổng hợp" };

type Props = { params: Promise<{ cap: string }>; searchParams: Promise<{ "xem-truoc"?: string }> };

/** /hanh-trinh/chung-nhan/thi/<cấp>: bài thi tổng hợp của một cấp chứng nhận (#104). `?xem-truoc=1`: thi thử của admin. */
export default async function CertExamPage({ params, searchParams }: Props) {
  const level = Number((await params).cap);
  if (![1, 2, 3].includes(level)) notFound();
  const data = await getCertificates().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được bài thi" message={data.message} />;
  const tier = data.tiers.find((t) => t.level === level);
  if (!tier) notFound();
  const preview = data.can_preview && (await searchParams)["xem-truoc"] === "1";
  return <div className={CERT_FONT_CLASS}><ExamView tier={tier} preview={preview} /></div>;
}
