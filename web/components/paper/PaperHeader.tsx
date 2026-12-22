"use client";

// Khung chung của Đầu tư giả lập (#85): tiêu đề cho trình đọc màn hình, cờ chơi thử, lời mời mở tài khoản thật. Trang Đặt lệnh
// giao tên giải đang xem qua `usePaperHeader`; ô chọn tài khoản của các tab khác nằm ở thanh tab (PaperTabs).
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PaperRealAccountBanner } from "@/components/referral/RealAccountEntry";
import type { PartnersInfo } from "@/lib/types";
import { PaperAccountPicker } from "./PaperAccount";
import { paperTabOf } from "./PaperTabShell";

const SetTitle = createContext<((title: string | null) => void) | null>(null);
const Trial = createContext(false);

/** Đang chơi thử (#88): lệnh khớp sau phiên, không khớp trong phiên. */
export function usePaperTrial(): boolean {
  return useContext(Trial);
}

/** Trang Đặt lệnh giao tiêu đề (tên giải khi xem tài khoản giải); null là "Đầu tư giả lập". */
export function usePaperHeader(title: string | null) {
  const set = useContext(SetTitle);
  useEffect(() => { set?.(title); }, [set, title]);
}

/** `partners`: đối tác mở tài khoản thật (#87) server đã tải; null khi chơi thử, đã kết nối DNSE hoặc lỗi. */
export function PaperHeader({ trial, partners, children }: { trial: boolean; partners: PartnersInfo | null; children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  // Trang Đặt lệnh dành trọn màn hình cho bàn giao dịch: lời mời vẫn có ở chân trang và các tab khác
  const desk = paperTabOf(usePathname()) === "overview";
  return (
    <SetTitle.Provider value={setTitle}>
      <Trial.Provider value={trial}>
        <h1 className="sr-only">{title ?? "Đầu tư giả lập"}</h1>
        {!trial && !desk && <PaperRealAccountBanner initial={partners} />}
        {children}
      </Trial.Provider>
    </SetTitle.Provider>
  );
}

/** Ô chọn tài khoản ở thanh tab (khi đã tham gia giải). Chơi thử không có ô chọn. */
export function PaperHeaderControls() {
  return usePaperTrial() ? null : <PaperAccountPicker />;
}
