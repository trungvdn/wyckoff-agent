"use client";

// Trang Hôm nay (docs/handoff-dashboard.md#trang-hôm-nay): câu kết luận của phiên, bạn so với VN-Index, việc cần xem và lịch sắp tới, dải thị
// trường, mã của bạn, toàn cảnh Wyckoff, học và luyện. Mọi số từ một lần gọi `/api/today`; trang tự hỏi lại khi đang mở.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { getToday } from "@/lib/api";
import { fmtWeekdayDate } from "@/lib/format";
import { PAPER_BOARD_HREF, PAPER_HREF } from "@/lib/market";
import type { TodayData, TodayPhrase } from "@/lib/today";
import { CycleZone } from "./CycleZone";
import { MarketStrip } from "./MarketStrip";
import { NavCompare } from "./NavCompare";
import { BUTTON_LINK, PartError, Zone } from "./parts";
import { PracticeBand } from "./PracticeBand";
import { SymbolTable } from "./SymbolTable";
import { TodoPanel } from "./TodoPanel";
import { Upcoming } from "./Upcoming";

const LIVE_MS = 60_000;
const IDLE_MS = 5 * 60_000;
const PHRASE: Record<NonNullable<TodayPhrase["tone"]>, string> = { pos: "text-pos", neg: "text-neg", flat: "text-ref" };

/** Tên không tách dòng giữa chừng: "VN-Index" (dấu gạch nối), "Danh mục giả lập". */
const keepNames = (s: string) => s.split(/(VN-Index|Danh mục giả lập)/).map((x, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{x}</span> : x));

/** Giữ số liệu mới: trong phiên một phút một lần, ngoài phiên 5 phút, chỉ khi thẻ đang hiện; quay lại thẻ thì hỏi ngay nếu đã cũ. */
function useToday(initial: TodayData) {
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const at = useRef(0);
  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    at.current = Date.now();      // tính từ lúc gọi: máy chủ chậm không làm lỡ nhịp kế tiếp
    try {
      setData(await getToday());
      setFailed(false);
    } catch {
      setFailed(true);     // giữ số cũ và báo giờ của số đó
    } finally {
      busy.current = false;
    }
  }, []);
  const every = data.session.live ? LIVE_MS : IDLE_MS;
  useEffect(() => {
    at.current ||= Date.now();
    const tick = () => { if (document.visibilityState === "visible" && Date.now() - at.current >= every - 500) void load(); };
    const id = setInterval(tick, Math.min(every, LIVE_MS));
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [every, load]);
  return { data, failed, reload: () => void load() };
}

export function TodayView({ initial }: { initial: TodayData }) {
  const { data, failed, reload } = useToday(initial);
  const { session, headline, account, market } = data;
  const day = data.as_of.slice(0, 10);
  return (
    <div className="flex w-full flex-col">
      <SetStatus kind={failed ? "error" : "ok"} text={`Cập nhật ${data.as_of.slice(11, 16)}`} />
      <header className="flex flex-col gap-4 sm:gap-3">
        <div className="flex flex-wrap items-center gap-x-2.5 text-sm text-fg-2 tabular-nums">
          <span>{fmtWeekdayDate(day)}</span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className={cx("size-2 rounded-full", session.phase === "open" ? "bg-pos" : session.phase === "lunch" ? "bg-ref" : "bg-faint")} />
            {session.label}, {session.detail}
          </span>
          {/* Báo mất kết nối thay chỗ giờ cập nhật, hàng cao cố định nên trang không bị đẩy xuống */}
          <span role={failed ? "alert" : undefined} className={cx("inline-flex min-h-11 items-center gap-x-2 sm:ml-auto", failed ? "text-notice-warn" : "text-muted")}>
            {failed ? <>Mất kết nối, số liệu lúc {data.as_of.slice(11, 16)}<button type="button" onClick={reload} className="min-h-11 cursor-pointer font-semibold underline underline-offset-4">Tải lại</button></>
              : <>Cập nhật {data.as_of.slice(11, 16)}</>}
          </span>
        </div>
        <h1 className="m-0 max-w-[24em] text-[30px] leading-[1.14] font-semibold tracking-[-0.03em] text-balance text-fg tabular-nums sm:max-wide:text-[38px] wide:text-[46px]">
          <span className="sr-only">Hôm nay. </span>
          {headline.title.map((p, i) => <span key={i} className={p.tone ? cx("whitespace-nowrap", PHRASE[p.tone]) : undefined}>{keepNames(p.text)}</span>)}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-pretty text-fg-2 tabular-nums sm:text-[17px]">{headline.sub}</p>
          <div className="flex gap-3">
            <Link href={PAPER_HREF} className={BUTTON_LINK.primary}>Đặt lệnh</Link>
            <Link href={PAPER_BOARD_HREF} className={BUTTON_LINK.ghost}>Bảng giá</Link>
          </div>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-10 sm:mt-10 wide:grid-cols-[minmax(0,1fr)_380px] wide:grid-rows-[auto_1fr] wide:gap-x-14 wide:gap-y-12">
        <section aria-label="Bạn so với VN-Index" className="min-w-0">
          {account.ok ? <NavCompare account={account.data} asOf={data.as_of} /> : <Zone id="tai-san" title="Tài sản giả lập"><PartError {...account} onRetry={reload} /></Zone>}
        </section>
        <div className="flex min-w-0 flex-col gap-8 wide:col-start-2 wide:row-span-2 wide:row-start-1">
          <TodoPanel todos={data.todos} />
          <Upcoming upcoming={data.upcoming} most={Math.max(4, 8 - data.todos.items.length)} />
        </div>
        <div className="min-w-0 max-wide:mt-4">
          {market.ok ? <MarketStrip m={market.data} today={day} live={session.live} /> : <Zone id="thi-truong" title="Thị trường"><PartError {...market} onRetry={reload} /></Zone>}
        </div>
      </div>
      <div className="mt-14 sm:mt-16"><SymbolTable symbols={data.symbols} onRetry={reload} /></div>
      <div className="mt-14 sm:mt-16"><CycleZone cycle={data.cycle} onRetry={reload} /></div>
      <div className="mt-14 mb-6 sm:mt-16"><PracticeBand learn={data.learn} pulse={data.pulse} contest={data.contest} onRetry={reload} /></div>
    </div>
  );
}
