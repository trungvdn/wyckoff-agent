import type { Metadata } from "next";
import { OverviewPage } from "@/components/admin/OverviewPage";

export const metadata: Metadata = { title: "Quản trị" };

export default function Page() {
  return <OverviewPage />;
}
