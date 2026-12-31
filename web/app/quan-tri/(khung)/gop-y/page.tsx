import type { Metadata } from "next";
import { FeedbackPage } from "@/components/admin/FeedbackPage";

export const metadata: Metadata = { title: "Góp ý" };

export default function Page() {
  return <FeedbackPage />;
}
