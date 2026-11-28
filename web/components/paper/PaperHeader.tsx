"use client";

// Hàng đầu trang Đầu tư giả lập (#85, docs/paper-trading.md#bố-cục): bên trái tiêu đề kèm (?) giải thích cách khớp
// lệnh, bên phải ô chọn tài khoản (#86) và nút Đặt lại vốn; ngay dưới là hàng tab của layout. Tab Tổng quan có số liệu
// tài khoản nên tự giao tiêu đề, lời giải thích và nút Đặt lại vốn qua `usePaperHeader`; tab khác giữ giá trị gần nhất.
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { GuideVideoButton } from "./GuideVideo";
import { PaperRealAccountBanner, PaperRealAccountLink } from "@/components/referral/RealAccountEntry";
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
  const pathname = usePathname();
  // Cùng điều kiện với useReferralPartners: có đối tác để mời và chưa kết nối DNSE
  const referralShown = !!partners && !partners.connected && partners.partners.length > 0;
  return (
    <SetHeader.Provider value={set}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Nút Video hướng dẫn nằm ngoài <h1> để tên tiêu đề vẫn chỉ là tên trang */}
        <div className="flex min-w-0 items-center gap-3 max-md:gap-2">
          <h1 className="m-0 flex min-w-0 items-center gap-2 text-lg font-semibold">
            <span className="truncate">{title}</span>
            {info.help && <HelpTip term={title} icon>{info.help}</HelpTip>}
          </h1>
          <GuideVideoButton />
        </div>
        {/* Ô chọn tài khoản cố định ở mép phải; nút Đặt lại vốn hoặc nhãn giải nằm bên trái nó */}
        {(() => {
          // Ba tab cùng sống (PaperTabShell): nút chỉ dùng ở Tổng quan, tab khác vẫn giữ chỗ (invisible, inert) để hàng tiêu đề
          // và hàng tab không nhảy khi đổi tab
          const away = paperTabOf(pathname) !== "overview";
          const reset = info.onReset && (
            <span inert={away} aria-hidden={away || undefined} className={cx("contents", away && "[&>*]:invisible")}>
              <Button variant="ghost" onClick={info.onReset}>Đặt lại vốn</Button>
            </span>
          );
          if (trial) return reset;
          // Bảng giá là dữ liệu thị trường chung, không gắn tài khoản: ẩn ô chọn nhưng giữ chỗ (invisible, inert) để hàng tiêu đề
          // và hàng tab không nhảy 8px; vẫn mount nên quay về tab khác không phải tải lại danh sách
          const onBoard = paperTabOf(pathname) === "board";
          // Link Mở tài khoản thật (#87) ở mép phải cùng, hiện ở mọi tab kể cả Bảng giá. Nút Đặt lại vốn (tab Tổng quan giao
          // sau khi tải) và ô chọn tài khoản (tải danh sách giải ở client) về sau nên nằm bên trái link: chúng chỉ mọc thêm về
          // phía trái, link có sẵn từ server không bị đẩy đi (trước đây link bên trái nên bị đẩy, bấm nhầm Đặt lại vốn)
          return (
            // min-h-11: cao bằng nút Đặt lại vốn (vẽ sau ở client) để hàng tab không bị đẩy xuống khi nút về
            // Dưới 1024px (tiêu đề và cả nhóm không đủ một dòng) nhóm chiếm trọn một dòng ngay từ đầu (không chờ nút về rồi mới rớt dòng) và link có dòng riêng trên
            // cùng nhóm, nên nút Đặt lại vốn, ô chọn về sau chỉ thêm dòng bên dưới link
            <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-3 gap-y-2 max-lg:w-full">
              <div inert={onBoard} aria-hidden={onBoard || undefined} className={cx("contents", onBoard && "[&>*]:invisible")}>
                <PaperAccountPicker action={reset} />
              </div>
              {referralShown && (
                <div className="flex min-h-11 items-center justify-end max-lg:order-first max-lg:basis-full">
                  <PaperRealAccountLink initial={partners} />
                </div>
              )}
            </div>
          );
        })()}
      </div>
      {!trial && <PaperRealAccountBanner initial={partners} />}
      {children}
    </SetHeader.Provider>
  );
}
