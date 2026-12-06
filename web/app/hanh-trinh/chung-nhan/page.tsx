import type { Metadata } from "next";
import { CertificatesView } from "@/components/certificates/CertificatesView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ApiError, getCertificates } from "@/lib/api";
import { CERT_FONT_CLASS } from "@/lib/certFonts";

export const metadata: Metadata = { title: "Chứng nhận & Lộ trình thực chiến" };

/** /hanh-trinh/chung-nhan: ba cấp Giấy chứng nhận đầu tư, tiêu chí, bài thi tổng hợp (#104, docs/certificates.md). */
export default async function CertificatesPage() {
  const data = await getCertificates().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được trang Chứng nhận" message={data.message} />;
  return <div className={CERT_FONT_CLASS}><CertificatesView initial={data} /></div>;
}
