"use client";

// Hàng đầu trang Đầu tư giả lập (#85, docs/paper-trading.md#bố-cục): bên trái tiêu đề kèm (?) giải thích cách khớp
// lệnh, bên phải ô chọn tài khoản (#86) và nút Đặt lại vốn; ngay dưới là hàng tab của layout. Tab Tổng quan có số liệu
// tài khoản nên tự giao tiêu đề, lời giải thích và nút Đặt lại vốn qua `usePaperHeader`; tab khác giữ giá trị gần nhất.
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { PaperRealAccountBanner } from "@/components/referral/RealAccountEntry";
import type { PartnersInfo } from "@/lib/types";
import { PaperAccountPicker, usePaperAccount } from "./PaperAccount";
import { paperTabOf } from "./PaperTabShell";

interface HeaderInfo {
  /** Tên giải khi đang xem tài khoản giải, mặc định "Đầu tư giả lập" */
  title: string | null;
  /** Cách khớp lệnh, ngày tiền và cổ phiếu về: hiện trong tooltip của (?) */
  help: string | null;
  /** Mở hộp xác nhận Đặt lại vốn; null thì không có nút (tab khác, tài khoản giải) */
  onReset: (() => void) | null;
}

const EMPTY: HeaderInfo = { title: null, help: null, onReset: null };
// Chỉ giao hàm đặt: trang con không đọc lại header nên không vẽ lại mỗi khi header đổi
const SetHeader = createContext<((patch: Partial<HeaderInfo>) => void) | null>(null);
const HeaderState = createContext<{ info: HeaderInfo; trial: boolean }>({ info: EMPTY, trial: false });

/** Đang chơi thử (#88): lệnh khớp sau phiên, không khớp trong phiên. */
export function usePaperTrial(): boolean {
  return useContext(HeaderState).trial;
}

// Hai chỗ ở phần đầu trang (PaperTabs) để tab Đặt lệnh đưa nội dung của mình lên bằng createPortal: hàng số liệu tài
// khoản cạnh tiêu đề (như Net Liquidity, Buying Power cạnh "Order Ticket" của IBKR) và hàng tab Giao dịch / Khớp lệnh /
// Thông tin dưới tiêu đề (PaperTradeCard)
interface Slots { slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void; tabs: HTMLElement | null; setTabs: (el: HTMLElement | null) => void }
const MetricsSlot = createContext<Slots>({ slot: null, setSlot: () => {}, tabs: null, setTabs: () => {} });

/** Phần tử đích của hàng số liệu cạnh tiêu đề; null khi chưa vẽ hoặc đang ở Bảng giá (không có hàng tiêu đề). */
export function usePaperMetricsSlot(): HTMLElement | null {
  return useContext(MetricsSlot).slot;
}

/** Ref callback cho phần tử đích (PaperTabs). */
export function usePaperMetricsSlotRef(): (el: HTMLElement | null) => void {
  return useContext(MetricsSlot).setSlot;
}

/** Phần tử đích của hàng tab trang Đặt lệnh (Giao dịch, Khớp lệnh, Thông tin). */
export function usePaperTabsSlot(): HTMLElement | null {
  return useContext(MetricsSlot).tabs;
}

/** Ref callback cho phần tử đích của hàng tab (PaperTabs). */
export function usePaperTabsSlotRef(): (el: HTMLElement | null) => void {
  return useContext(MetricsSlot).setTabs;
}

/** Trang con giao tiêu đề, lời giải thích, nút Đặt lại vốn cho hàng đầu trang; rời trang thì bỏ nút. */
export function usePaperHeader(title: string | null, help: string | null, onReset: (() => void) | null) {
  const set = useContext(SetHeader);
  useEffect(() => {
    set?.({ title, help, onReset });
  }, [set, title, help, onReset]);
  useEffect(() => () => set?.({ onReset: null }), [set]);
}

/** `partners`: đối tác mở tài khoản thật (#87) server đã tải; null khi chơi thử, đã kết nối DNSE hoặc lỗi. */
export function PaperHeader({ trial, partners, children }: { trial: boolean; partners: PartnersInfo | null; children: ReactNode }) {
  const [info, setInfo] = useState<HeaderInfo>(EMPTY);
  const [set] = useState(() => (patch: Partial<HeaderInfo>) => setInfo((cur) => ({ ...cur, ...patch })));
  const title = info.title ?? "Đầu tư giả lập";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [tabs, setTabs] = useState<HTMLElement | null>(null);
  const metrics = useMemo(() => ({ slot, setSlot, tabs, setTabs }), [slot, tabs]);
  return (
    <SetHeader.Provider value={set}>
      <MetricsSlot.Provider value={metrics}>
      <HeaderState.Provider value={{ info, trial }}>
        {/* Không còn hàng tiêu đề riêng: h1 chỉ cho trình đọc màn hình; Hướng dẫn, ô tài khoản, Đặt lại vốn nằm ở
            thanh tab (PaperHeaderControls) */}
        <h1 className="sr-only">{title}</h1>
        {!trial && <PaperRealAccountBanner initial={partners} />}
        {children}
      </HeaderState.Provider>
      </MetricsSlot.Provider>
    </SetHeader.Provider>
  );
}

/** Hàng điều khiển cạnh tiêu đề tab: ô chọn tài khoản (khi đã tham gia giải). Chơi thử không có ô chọn. */
export function PaperHeaderControls() {
  const { trial } = useContext(HeaderState);
  return trial ? null : <PaperAccountPicker />;
}

/** Nút Đặt lại vốn nằm ngay bên phải tiêu đề Đặt lệnh: chỉ có icon, rê chuột (hoặc focus bàn phím) mới hiện chữ.
 *  Chỉ tài khoản Tập luyện (không có khi xem giải). Chữ hiện bằng nhãn tuyệt đối nên không đẩy bố cục. */
export function PaperResetButton() {
  const { info } = useContext(HeaderState);
  const account = usePaperAccount();
  const onOrder = paperTabOf(usePathname()) === "overview";
  if (!onOrder || account || !info.onReset) return null;
  return (
    <button
      type="button"
      onClick={info.onReset}
      aria-label="Đặt lại vốn"
      className="group relative inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-fg transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:bg-raised hover:text-pos focus-visible:outline-2 focus-visible:outline-pos"
    >
      <RotateCcw aria-hidden="true" className="size-[18px]" strokeWidth={2.75} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-full z-10 ml-2 -translate-y-1/2 rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[13px] font-medium whitespace-nowrap text-fg-2 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        Đặt lại vốn
      </span>
    </button>
  );
}
