import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VerifyView } from "@/components/certificates/VerifyView";
import { ApiError, getCertVerify } from "@/lib/api";
import { CERT_FONT_CLASS } from "@/lib/certFonts";

type Props = { params: Promise<{ code: string }> };

async function load(code: string) {
  return getCertVerify(code).catch((err: unknown) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cert = await load((await params).code).catch(() => null);
  const title = cert ? `Chứng nhận ${cert.name} · ${cert.code}` : "Không tìm thấy chứng nhận";
  const description = "Xác minh chứng nhận năng lực đầu tư của Paper2Pro Academy.";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", siteName: "Paper2Pro" },
  };
}

/** /chung-nhan/<mã>: xác minh chứng nhận công khai (#104), không cần đăng nhập, không có menu. */
export default async function CertVerifyPage({ params }: Props) {
  const cert = await load((await params).code);
  if (!cert) notFound();
  return <div className={CERT_FONT_CLASS}><VerifyView cert={cert} /></div>;
}
