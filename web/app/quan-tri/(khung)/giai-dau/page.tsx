import type { Metadata } from "next";
import { ContestsPage } from "@/components/admin/ContestsPage";

export const metadata: Metadata = { title: "Giải đấu, quản trị" };

export default function Page() {
  return <ContestsPage />;
}
