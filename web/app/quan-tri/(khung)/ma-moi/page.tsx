import type { Metadata } from "next";
import { InvitesPage } from "@/components/admin/InvitesPage";

export const metadata: Metadata = { title: "Mã mời" };

export default function Page() {
  return <InvitesPage />;
}
