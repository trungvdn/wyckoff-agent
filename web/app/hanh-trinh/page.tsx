import type { Metadata } from "next";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { JourneyView } from "@/components/journey/JourneyView";
import { ApiError, getJourney } from "@/lib/api";

export const metadata: Metadata = { title: "Hành trình đầu tư" };

/** /hanh-trinh: bản đồ 5 chặng học, thực hành, phân tích, quản trị rủi ro, kỷ luật (#95, docs/journey.md). */
export default async function JourneyPage() {
  const data = await getJourney().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được hành trình" message={data.message} />;
  return <JourneyView initial={data} />;
}
