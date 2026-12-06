// Trang "Hôm nay": bảng điều khiển trong ngày, gom số liệu đã có từ API của các trang khác. Bốn vùng theo mức ưu tiên:
// Tổng quan (thị trường, tài sản), Vị thế và quy tắc bán, Biến động và nghiên cứu, Học tập và trò chơi. Chỉ mô tả trạng
// thái và quy tắc đạt hay chưa, không xếp hạng, không khuyến nghị mua bán. Mỗi khối tự báo lỗi riêng, khối khác vẫn hiện.
import Link from "next/link";
import { ChartNoAxesCombined } from "lucide-react";
import { PulseBanner } from "@/components/games/pulse/PulseBanner";
import { StatusPill } from "@/components/layout/Header";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtWeekdayDate } from "@/lib/format";
import { PAPER_BOARD_HREF, PAPER_HREF } from "@/lib/market";
import { greetName, greeting, vnClock, vnHour, vnToday } from "@/lib/today";
import { BUTTON_LINK, Zone, type TodayData } from "./parts";
import { AssetsCard, MarketCard } from "./TodayOverview";
import { HoldingsRulesCard, PaperPositionsCard } from "./TodayPositions";
import { ChangesCard, FiltersCard } from "./TodayResearch";
import { ContestCard, CourseCard, showContest } from "./TodayLearn";

export type { Section, TodayData } from "./parts";

function TodayHeader({ data }: { data: TodayData }) {
  const name = greetName(data.username);
  const now = new Date();
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="m-0 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">Hôm nay</h1>
        <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-fg-2">
          <span className="max-w-full truncate" title={name ?? undefined}>{greeting(vnHour(now))}{name && `, ${name}`}</span>
          <span aria-hidden="true" className="text-faint">·</span>
          <span>{fmtWeekdayDate(vnToday(now))}</span>
          <span aria-hidden="true" className="text-faint">·</span>
          <span className="font-mono tabular-nums">{vnClock(now)} <span className="font-sans text-muted">(GMT+7)</span></span>
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <StatusPill inline />
        {/* Hai nút luôn đi cùng hàng; điện thoại chia đôi bề ngang. Đặt lệnh là nút chính */}
        <nav aria-label="Lối tắt giao dịch giả lập" className="grid grid-cols-2 gap-2 sm:flex sm:gap-2">
          <Link href={PAPER_BOARD_HREF} className={BUTTON_LINK.ghost}>
            <ChartNoAxesCombined aria-hidden="true" className="size-4" />
            Bảng giá
          </Link>
          <Link href={PAPER_HREF} className={BUTTON_LINK.primary}>Đặt lệnh</Link>
        </nav>
      </div>
    </header>
  );
}

/** Phiên mới nhất trong các khối đã tải được, dùng cho pill trạng thái và cảnh báo lượt quét cũ. */
function priceSession(d: TodayData): string | null {
  const xs = [d.market.ok ? d.market.data.as_of : null, d.portfolio.ok ? d.portfolio.data.as_of : null, d.watchlist.ok ? d.watchlist.data.as_of : null].filter((x): x is string => !!x);
  return xs.length ? xs.sort().at(-1)!.slice(0, 10) : null;
}

const GRID_2 = "grid grid-cols-1 gap-4 wide:grid-cols-2 wide:gap-5";

/** Bố cục: hàng đầu trang; Tổng quan hai cột từ `wide` (thị trường rộng hơn); các vùng sau hai cột cân nhau từ `wide`.
 *  Màn hẹp một cột theo thứ tự ưu tiên. */
export function TodayView({ data }: { data: TodayData }) {
  const session = priceSession(data);
  const blocks = [data.market, data.portfolio, data.watchlist, data.scan, data.paper, data.contests, data.course];
  const failed = blocks.filter((s) => !s.ok).length;
  const contest = showContest(data.contests);
  const course = !(data.course.ok && !data.course.data);
  return (
    <div className="flex w-full flex-col gap-6 sm:gap-8">
      <SetStatus kind={failed === blocks.length ? "error" : "ok"} text={session ? `Dữ liệu đến ${fmtDate(session)}` : "Không tải được dữ liệu"} />
      <TodayHeader data={data} />
      <main className="flex w-full min-w-0 flex-col gap-8 sm:gap-10">
        <Zone id="today-zone-overview" title="Tổng quan" srOnly>
          <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] wide:gap-5">
            <MarketCard s={data.market} />
            <AssetsCard paper={data.paper} portfolio={data.portfolio} />
          </div>
        </Zone>
        <Zone id="today-zone-positions" title="Vị thế và quy tắc bán"
          hint="Quy tắc do bạn đặt; hệ thống chỉ báo đạt hay chưa, quyết định bán thuộc về bạn.">
          <div className={GRID_2}>
            <PaperPositionsCard s={data.paper} />
            <HoldingsRulesCard s={data.portfolio} />
          </div>
        </Zone>
        <Zone id="today-zone-research" title="Biến động và nghiên cứu">
          <div className={GRID_2}>
            <ChangesCard portfolio={data.portfolio} watchlist={data.watchlist} />
            <FiltersCard s={data.scan} priceAsOf={session} />
          </div>
        </Zone>
        <Zone id="today-zone-learn" title="Học tập và trò chơi">
          <PulseBanner />
          {(contest || course) && (
            <div className={cx(GRID_2, contest && course && "wide:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]")}>
              {contest && <ContestCard s={data.contests} />}
              <CourseCard s={data.course} />
            </div>
          )}
        </Zone>
      </main>
    </div>
  );
}
