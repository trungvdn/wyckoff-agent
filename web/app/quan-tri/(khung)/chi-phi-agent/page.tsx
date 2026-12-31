import type { Metadata } from "next";
import { AgentPage } from "@/components/admin/AgentPage";

export const metadata: Metadata = { title: "Chi phí Agent" };

export default function Page() {
  return <AgentPage />;
}
