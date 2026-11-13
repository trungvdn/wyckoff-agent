import { PortfolioTabs } from "@/components/portfolio/PortfolioTabs";

/** Danh mục gồm hai trang con: Nắm giữ và Theo dõi (#43); hàng tab nằm trên cả hai. */
export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PortfolioTabs />
      {children}
    </>
  );
}
