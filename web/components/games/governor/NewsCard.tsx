// Thẻ tin của Thống Đốc Ngân Hàng (#103): tin quý này, tin đồn quý sau (chỉ có hướng, không có độ mạnh) và, sau khi chốt, kết
// quả quý kèm chuyện thật ở kịch bản lịch sử. Hai mặt cùng chiều cao tối thiểu để bàn chơi không nhảy.
import {
  ArrowDown, ArrowUp, CircleDollarSign, Coins, Construction, Fuel, House, Landmark, Package, Plane, ShoppingBag, Sprout, TimerReset, Wheat, CloudLightning, type LucideIcon,
} from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { PEOPLE, SEEDS_PER_QUARTER, lessonOf, verdictOf, type QuarterLog } from "@/lib/games/governor";
import { allCalm, angryOne, type Levels, type NewsEvent, type NewsIcon } from "@/lib/games/governorEvents";

const ICONS: Record<NewsIcon, LucideIcon> = {
  dollar: CircleDollarSign, house: House, box: Package, storm: CloudLightning, oil: Fuel, harvest: Wheat, crane: Construction, travel: Plane, shop: ShoppingBag, gold: Coins, bank: Landmark,
};
const FRAME = "game-card flex min-h-[204px] flex-col justify-center gap-3 rounded-2xl px-4 py-3 sm:px-5 lg:min-h-[186px]";

function Pushes({ shock }: { shock: Levels }) {
  return (
    <span className="flex flex-wrap gap-x-3.5 text-sm text-fg-2">
      {PEOPLE.map((p, i) => shock[i] !== 0 && (
        <span key={p.metric} className="inline-flex items-center gap-1">
          {shock[i] > 0 ? <ArrowUp className="size-4" aria-label="tăng" /> : <ArrowDown className="size-4" aria-label="giảm" />}{p.metric}
        </span>
      ))}
    </span>
  );
}

export function NewsCard({ event, next }: { event: NewsEvent; next: NewsEvent | undefined }) {
  const Icon = ICONS[event.icon];
  const NextIcon = next ? ICONS[next.icon] : TimerReset;
  return (
    <section aria-label="Tin quý này" aria-live="polite" className={FRAME}>
      <div className="flex items-center gap-3.5">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-2xl bg-game-governor/18 text-game-governor sm:size-[60px]"><Icon className="size-8" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="m-0 text-[19px] leading-tight font-bold text-balance text-fg sm:text-[22px]">{event.title}</h2>
          <p className="m-0 text-sm text-muted">{event.when && <span className="tabular-nums">{event.when} · </span>}{event.note}</p>
          <Pushes shock={event.shock} />
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-xl bg-sunken px-3 py-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-medal-gold/18 text-medal-gold"><NextIcon className="size-[22px]" aria-hidden /></span>
        {next ? <div className="min-w-0 text-[15px] leading-snug text-fg-2">Tin đồn quý sau: <b className="text-fg">{next.title}</b><Pushes shock={next.shock} /></div> : <p className="m-0 text-[15px] text-fg-2">Quý cuối nhiệm kỳ</p>}
      </div>
    </section>
  );
}

export function ResultCard({ log, event }: { log: QuarterLog; event: NewsEvent }) {
  const good = allCalm(log.levels);
  return (
    <section aria-label="Kết quả quý" aria-live="polite" className={cx(FRAME, "motion-safe:animate-game-pop")}>
      <h2 className={cx("m-0 flex items-center justify-between gap-3 text-[22px] leading-tight font-bold sm:text-[25px]", good ? "text-verdict-cheap" : "text-verdict-rich")}>
        {verdictOf(log.levels, angryOne(log.levels))}
        <span className={cx("flex shrink-0 items-center gap-1 text-xl tabular-nums", good ? "text-pos" : "text-muted")}><Sprout className="size-[22px]" aria-hidden />+{fmtInt(good ? SEEDS_PER_QUARTER : 0)}</span>
      </h2>
      <p className="m-0 text-base leading-snug text-fg">{lessonOf(log.levels, log.plan)}</p>
      {event.fact && <p className="m-0 border-l-[3px] border-medal-gold pl-2.5 text-sm leading-snug text-fg-2"><b className="text-fg">Chuyện thật {event.when}:</b> {event.fact}</p>}
    </section>
  );
}
