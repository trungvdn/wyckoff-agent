import type { Metadata } from "next";
import { BrokerPanel } from "@/components/account/BrokerPanel";

export const metadata: Metadata = { title: "Kết nối DNSE" };

/** /tai-khoan/ket-noi: kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md). */
export default function BrokerPage() {
  return <BrokerPanel />;
}
