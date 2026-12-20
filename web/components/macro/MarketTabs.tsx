"use client";

// Đầu trang Thị trường: tiêu đề là tên trang con đang mở (VN-Index, Vĩ mô Việt Nam, Thế giới, #83), pill trạng thái bên phải
// cùng hàng. Không còn hàng tab riêng và không lặp tên mục: chuyển trang con bằng menu xổ Thị trường trên thanh menu
// (navItems.ts), cùng kiểu Đầu tư giả lập (PaperTabs). Trang Vĩ mô: tiêu đề "Vĩ mô" kèm công tắc Việt Nam | Thế giới.
// Trang VN-Index không dùng hàng này: đầu trang của nó nằm trong components/market/MarketView.tsx.
import { usePathname } from "next/navigation";
import { StatusPill } from "@/components/layout/Header";
import { MACRO_VN_HREF, MACRO_WORLD_HREF, MARKET_HREF } from "@/lib/market";
import { onMarketTabClick } from "@/lib/marketTabNav";
import { setWorldStatusSlot } from "@/lib/macroWorldSlot";
import { Segmented } from "./Segmented";

const TABS = [
  { href: MARKET_HREF, label: "VN-Index" },
  { href: MACRO_VN_HREF, label: "Vĩ mô Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

/** Hai vùng của trang Vĩ mô; vùng nào chưa có số liệu thì thêm `badge: "Sắp ra mắt"` vào mục đó. */
const REGIONS = [
  { href: MACRO_VN_HREF, label: "Việt Nam" },
  { href: MACRO_WORLD_HREF, label: "Thế giới" },
];

export function MarketTabs() {
  const pathname = usePathname();
  const current = TABS.find((t) => t.href === pathname) ?? TABS[0];
  const macro = REGIONS.some((r) => r.href === pathname);
  // Tab VN-Index tự có đầu trang gọn (tên, trạng thái phiên, giờ cập nhật) trong MarketView: không lặp tiêu đề ở đây
  if (current.href === MARKET_HREF) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-2">
      {macro ? (
        // Trang Vĩ mô: tiêu đề chung, vùng chọn bằng công tắc ngay cạnh (đổi tại chỗ như menu, không tải lại trang)
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <p className="m-0 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">Vĩ mô</p>
          <Segmented id="macro-region" label="Khu vực" value={pathname}
            items={REGIONS.map((r) => ({ key: r.href, label: r.label, href: r.href, onClick: (e) => onMarketTabClick(e, r.href) }))} />
        </div>
      ) : (
        <p className="m-0 min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{current.label}</p>
      )}
      {/* Thế giới (V1.1): một chip trạng thái dữ liệu duy nhất do trang đưa vào (world/WorldStatus.tsx), không lặp pill chung */}
      {current.href === MACRO_WORLD_HREF ? <div ref={setWorldStatusSlot} className="flex min-h-8 items-center max-sm:w-full" /> : <StatusPill />}
    </div>
  );
}
