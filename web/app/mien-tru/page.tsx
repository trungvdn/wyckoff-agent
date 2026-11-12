import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Miễn trừ trách nhiệm" };

export default function DisclaimerPage() {
  return <LegalPage slug="mien-tru" />;
}
