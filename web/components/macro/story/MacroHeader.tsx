"use client";

// Đầu trang chung của Vĩ mô Việt Nam và Thế giới (docs/macro.md#vĩ-mô-20), hai hàng, mỗi hàng một việc:
// - Hàng tên: đang xem nền kinh tế nào, số mới tới ngày nào, kỳ công bố kế tiếp, tình trạng dữ liệu. Cuộn đi.
// - Hàng điều hướng: năm tab bên trái, công tắc Việt Nam / Thế giới bên phải. Ghim đầu khung nên đổi mục, đổi khu vực được
//   ở bất kỳ chỗ nào của trang, và công tắc không xê dịch khi tên trang dài ngắn khác nhau. Màn hẹp: công tắc nằm dưới tên;
//   điện thoại bỏ dòng ngày cập nhật, kỳ kế tiếp (đã có ở cuối Tổng quan và tab Lịch) để nội dung lên sớm.
// Trang đang tải hoặc lỗi vẫn hiện đầu trang này để còn chuyển được khu vực: đang tải thì hàng tab chỉ là chữ giữ chỗ
// (`pending`, không bấm được, không trùng id với hàng tab thật lúc thay khung), lỗi thì không có hàng tab.
import type { ReactNode } from "react";
import { UnderlineTabs, type UnderlineTab } from "@/components/ui/UnderlineTabs";
import { MACRO_VN_HREF, MACRO_WORLD_HREF } from "@/lib/market";
import { fmtDate } from "@/lib/format";
import { onMarketTabClick } from "@/lib/marketTabNav";
import type { MacroRegion } from "@/lib/types";
import { useWide } from "@/lib/useWide";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Segmented } from "../Segmented";
import type { RailItem } from "./Brief";

const REGIONS = [
  { key: "vn", href: MACRO_VN_HREF, label: "Việt Nam" },
  { key: "world", href: MACRO_WORLD_HREF, label: "Thế giới" },
] as const;

/** Năm mục, cùng tên và thứ tự ở cả hai trang. */
export const MACRO_TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "chi-so", label: "Chỉ số" },
  { key: "ban-do-nhiet", label: "Bản đồ nhiệt" },
  { key: "tac-dong", label: "Tác động" },
  { key: "lich", label: "Lịch" },
] as const;
export type MacroTab = (typeof MACRO_TABS)[number]["key"];
const isMacroTab = (x: string | null): x is MacroTab => MACRO_TABS.some((t) => t.key === x);
/** Tab đang mở theo URL. Link cũ `?muc=chi-so&xem=ban-do-nhiet` (lúc bản đồ nhiệt còn nằm trong tab Chỉ số) vẫn mở bản đồ. */
export function macroTabOf(q: { get: (k: string) => string | null }): MacroTab {
  const muc = q.get("muc");
  return muc === "chi-so" && q.get("xem") === "ban-do-nhiet" ? "ban-do-nhiet" : isMacroTab(muc) ? muc : "tong-quan";
}

const TITLE = { vn: "Vĩ mô Việt Nam", world: "Vĩ mô Thế giới" } as const;

export function MacroHeader({ region, tab, onTab, pending, status, extra, updated, next, onNext }: {
  region: MacroRegion; tab?: MacroTab; onTab?: (t: MacroTab) => void; pending?: boolean; status?: ReactNode;
  /** nút nhỏ (góp ý): cạnh tình trạng dữ liệu, màn hẹp thì cạnh công tắc khu vực, để hàng tab đủ chỗ cho năm mục */
  extra?: ReactNode;
  /** ngày số liệu mới nhất; kỳ công bố kế tiếp, bấm để mở lịch */
  updated?: string | null; next?: RailItem; onNext?: () => void;
}) {
  const rid = `macro-${region}`;
  const wide = useWide();
  const tabs: UnderlineTab[] = MACRO_TABS.map((t) => ({
    key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`, onClick: () => onTab?.(t.key),
  }));
  // hai trang cùng sống trên một cây: mỗi trang một `id` để nền trượt không nhảy từ trang này sang trang kia
  const regions = (
    <Segmented id={pending ? `${rid}-region-cho` : `${rid}-region`} label="Khu vực" value={region} className="shrink-0 max-wide:min-w-0 max-wide:flex-1 max-wide:[&>*]:flex-1"
      items={REGIONS.map((r) => ({ key: r.key, label: r.label, href: r.href, onClick: (e) => onMarketTabClick(e, r.href) }))} />
  );
  const bar = "sticky top-0 z-20 -mx-1 bg-bg px-1 menu-top:top-26";
  return (
    <>
      <div className="flex flex-col gap-4 wide:mt-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <h1 className="m-0 min-w-0 text-[30px] leading-tight font-semibold tracking-tight text-fg max-sm:text-[22px]">{TITLE[region]}</h1>
            {(status || (wide && extra)) && <div className="flex shrink-0 items-center gap-2">{status}{wide && extra}</div>}
          </div>
          {pending ? <Skeleton className="h-5 w-72 max-w-full max-sm:hidden" /> : (updated || next) && (
            <p className="m-0 flex min-h-5 min-w-0 items-baseline gap-x-4 text-sm text-muted tabular-nums max-sm:hidden">
              {updated && <span className="shrink-0">Cập nhật {fmtDate(updated)}</span>}
              {next && (
                <button type="button" onClick={onNext} aria-label={`Sắp công bố: ${next.name}, ${next.when}. Mở lịch`} title={next.name}
                  className="flex min-w-0 cursor-pointer gap-1.5 rounded text-left transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro">
                  <span className="shrink-0">Sắp công bố</span><span className="truncate font-medium text-fg-2">{next.name}</span><span className="shrink-0 text-macro">{next.when}</span>
                </button>
              )}
            </p>
          )}
        </div>
        {(!wide || (!tab && !pending)) && <div className="flex items-center gap-2">{regions}{!wide && extra}</div>}
      </div>
      <div id={pending ? undefined : `${rid}-tabs-top`} aria-hidden="true" className="-mb-4 h-0 scroll-mt-0 menu-top:scroll-mt-26" />
      {pending && (
        <div className={cx(bar, "flex")}>
          <div aria-hidden="true" className="flex h-[45px] flex-1 items-center gap-3.5 border-b border-line text-sm font-medium text-muted sm:gap-6">
            {MACRO_TABS.map((t) => <span key={t.key}>{t.label}</span>)}
          </div>
          {wide && <div className="flex items-center border-b border-line pb-1">{regions}</div>}
        </div>
      )}
      {tab && (
        <div className={bar}>
          <UnderlineTabs label={`Mục ${TITLE[region]}`} tabsClassName="gap-3.5 overflow-x-auto [scrollbar-width:none] sm:gap-7" tabs={tabs} trailing={wide ? <div className="mb-1 flex shrink-0">{regions}</div> : undefined} />
        </div>
      )}
    </>
  );
}
