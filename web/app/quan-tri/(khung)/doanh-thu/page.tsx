import type { Metadata } from "next";
import { RevenuePage } from "@/components/admin/RevenuePage";

export const metadata: Metadata = { title: "Doanh thu" };

export default function Page() {
  return <RevenuePage />;
}
