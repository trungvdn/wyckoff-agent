import type { Metadata } from "next";
import { LogPage } from "@/components/admin/LogPage";

export const metadata: Metadata = { title: "Nhật ký quản trị" };

export default function Page() {
  return <LogPage />;
}
