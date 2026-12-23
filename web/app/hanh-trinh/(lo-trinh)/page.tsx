import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { CertificatePath, CertificatePathSkeleton } from "@/components/journey/CertificatePath";
import { JourneyView } from "@/components/journey/JourneyView";
import { ApiError, getJourney } from "@/lib/api";

export const metadata: Metadata = { title: "Hành trình đầu tư" };

/** /hanh-trinh: việc tiếp theo, bậc thang 5 chặng, nhịp học, chứng nhận (#95, docs/journey.md). Chứng nhận tải riêng
 *  (tính nhiều hơn) nên không giữ phần đầu trang lại. Nhóm `(lo-trinh)` để loading.tsx không áp cho /chung-nhan. */
export default async function JourneyPage() {
  const data = await getJourney().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) {
    return (
      <>
        <h1 className="m-0 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">Hành trình</h1>
        <ErrorPanel title="Chưa tải được hành trình" message={`${data.status < 500 ? data.message : "Kiểm tra kết nối rồi thử lại."} Tiến độ của bạn vẫn được lưu.`} />
      </>
    );
  }
  return (
    <JourneyView initial={data} certificates={(
      <Suspense fallback={<CertificatePathSkeleton />}><CertificatePath /></Suspense>
    )} />
  );
}
