"use client";

// Hàng đầu trang Đầu tư giả lập (#85, docs/paper-trading.md#bố-cục): bên trái tiêu đề kèm (?) giải thích cách khớp
// lệnh, bên phải ô chọn tài khoản (#86) và nút Đặt lại vốn; ngay dưới là hàng tab của layout. Tab Tổng quan có số liệu
// tài khoản nên tự giao tiêu đề, lời giải thích và nút Đặt lại vốn qua `usePaperHeader`; tab khác giữ giá trị gần nhất.
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { GuideVideoButton } from "./GuideVideo";
import { PaperRealAccountBanner } from "@/components/referral/RealAccountEntry";
import type { PartnersInfo } from "@/lib/types";
import { PaperAccountPicker } from "./PaperAccount";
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
  return (
    <SetHeader.Provider value={set}>
      <HeaderState.Provider value={{ info, trial }}>
        {/* Không còn hàng tiêu đề riêng: h1 chỉ cho trình đọc màn hình; Video hướng dẫn, ô tài khoản, Đặt lại vốn nằm ở
            thanh tab (PaperHeaderControls) */}
        <h1 className="sr-only">{title}</h1>
        {!trial && <PaperRealAccountBanner initial={partners} />}
        {children}
      </HeaderState.Provider>
    </SetHeader.Provider>
  );
}

/** Cụm bên phải thanh tab: (?) cách khớp lệnh, ô chọn tài khoản, Đặt lại vốn, Video hướng dẫn (ngoài cùng bên phải). */
export function PaperHeaderControls() {
  const { info, trial } = useContext(HeaderState);
  const pathname = usePathname();
  // Ba tab cùng sống (PaperTabShell): nút chỉ dùng ở Tổng quan, tab khác vẫn giữ chỗ (invisible, inert) để thanh tab không nhảy
  const away = paperTabOf(pathname) !== "overview";
  const reset = info.onReset && (
    <span inert={away} aria-hidden={away || undefined} className={cx("contents", away && "[&>*]:invisible")}>
      <button
        type="button"
        onClick={info.onReset}
        title="Đặt lại vốn"
        // Cùng kích thước, cỡ chữ, viền với nút Video hướng dẫn (GuideVideo.tsx); dưới md chỉ hiện icon
        className="relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:border-pos hover:text-pos focus-visible:outline-2 focus-visible:outline-pos max-md:px-1"
      >
        <RotateCcw aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">Đặt lại vốn</span>
      </button>
    </span>
  );
  // Bảng giá không gắn tài khoản: ẩn ô chọn nhưng giữ chỗ (invisible, inert) để không nhảy bố cục
  const onBoard = paperTabOf(pathname) === "board";
  return (
    <div className="flex shrink-0 items-center gap-3 max-md:gap-1.5">
      {trial ? (
        reset
      ) : (
        <div inert={onBoard} aria-hidden={onBoard || undefined} className={cx("contents", onBoard && "[&>*]:invisible")}>
          <PaperAccountPicker action={reset} />
        </div>
      )}
      <GuideVideoButton />
    </div>
  );
}
