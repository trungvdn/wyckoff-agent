import { PaperTabs } from "@/components/paper/PaperTabs";

/** Đầu tư giả lập (#85): ba tab Tổng quan, Sổ lệnh, Lịch sử; hàng tab nằm trên cả ba. */
export default function PaperLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PaperTabs />
      {children}
    </>
  );
}
