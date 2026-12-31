import type { Metadata } from "next";
import { PaperPage } from "@/components/admin/PaperPage";

export const metadata: Metadata = { title: "Đầu tư giả lập, quản trị" };

export default function Page() {
  return <PaperPage />;
}
