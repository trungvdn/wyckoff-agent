"use client";

// Mục Trang trí ruộng ngay dưới khung ruộng (#103): các món nằm trên một hàng cuộn ngang, hai nút mũi tên ở mép trái, mép phải của hàng cuộn từng cụm thẻ.
// Số thẻ một lượt theo bề rộng của chính mục này (menu trái mở hay thu gọn): 5, 4, 3 thẻ, màn hẹp một thẻ và mép thẻ kế tiếp.
// docs/games.md#trang-trí-ruộng.
import { Check, ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { StoreItem } from "@/lib/games/arcade";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { GiftArt } from "./art/GiftArt";
import { DECOR_IDS, isOwned, type DecorId } from "./giftInfo";
import { DewPrice } from "./RewardIcons";
import { HEADING, TRY, TRY_OFF, TRY_ON } from "./styles";

export type DecorItem = StoreItem & { id: DecorId };
const CARD = "w-[248px] shrink-0 snap-start @min-[640px]:w-[calc((100%-40px)/3)] @min-[860px]:w-[calc((100%-60px)/4)] @min-[1080px]:w-[calc((100%-80px)/5)]";

export function DecorShelf({ items, look, busy, flat, worn, onLook, onWear }: {
  /** null: đang tải */
  items: DecorItem[] | null; look: DecorId | null; busy: boolean;
  /** Máy không hiện được 3D: mở món chỉ để đọc, không gọi là đang thử */
  flat: boolean; worn: (id: DecorId) => boolean;
  /** Bấm lại món đang xem là tắt */
  onLook: (id: DecorId) => void; onWear: (it: DecorItem, on: boolean) => void;
}) {
  const row = useRef<HTMLUListElement>(null);
  const edges = useScrollEdges(row, items?.length);
  // Mở xem thử từ tab Đổi quà: đưa thẻ của món đó vào khung nhìn của hàng, không cuộn trang
  useEffect(() => {
    const ul = row.current, card = look && document.getElementById(`decor-${look}`)?.closest("li");
    if (!ul || !card) return;
    const box = ul.getBoundingClientRect(), at = card.getBoundingClientRect();
    if (at.left < box.left || at.right > box.right) ul.scrollBy({ left: at.left - box.left });
  }, [look]);

  /** Cuộn một cụm: số thẻ đang thấy trọn, tối đa 3 */
  const move = (dir: -1 | 1) => {
    const ul = row.current, [a, b] = ul?.children ?? [];
    if (!ul || !a || !b) return;
    const step = b.getBoundingClientRect().left - a.getBoundingClientRect().left;
    ul.scrollBy({ left: dir * step * Math.min(3, Math.max(1, Math.floor((ul.clientWidth + 4) / step))) });
  };
  const arrow = (dir: -1 | 1) => {
    const on = dir < 0 ? edges.l : edges.r, Icon = dir < 0 ? ChevronLeft : ChevronRight;
    return (
      <button type="button" aria-controls="arcade-decor-row" aria-label={dir < 0 ? "Xem các món phía trước" : "Xem các món tiếp theo"} aria-disabled={!on} onClick={() => { if (on) move(dir); }}
        className={cx("group/arrow pointer-events-auto absolute top-1/2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-pos/30 bg-surface/80 text-pos shadow-field-mark backdrop-blur transition",
          dir < 0 ? "left-0 -translate-x-3 sm:-translate-x-1/2" : "right-0 translate-x-3 sm:translate-x-1/2", !on && "pointer-events-none opacity-30")}>
        {/* Lớp màu khi rê nằm trên nền mờ: nút không trong suốt trên tranh */}
        <span aria-hidden className="absolute inset-0 transition-colors group-hover/arrow:bg-pos/20" />
        <Icon aria-hidden className="relative size-5" strokeWidth={2.25} />
      </button>
    );
  };
  return (
    <section aria-labelledby="arcade-decor" className="@container mx-auto w-full max-w-[1392px] pt-7">
      <h2 id="arcade-decor" className={HEADING}>Trang trí ruộng</h2>
      <p className="m-0 mt-1 max-w-[100ch] text-[15px] text-pretty text-fg-2">Xem thử món nào cũng được, ngay trên ruộng của bạn, trước khi đổi. Món đã đổi thì bày hoặc cất tùy thích.</p>
      <div className="relative mt-2">
      {/* Lớp phủ cao đúng bằng tranh của thẻ (khung ẩn cùng cỡ) nên hai nút luôn ngang giữa tranh ở mọi bề rộng */}
      <div className="pointer-events-none absolute inset-x-0 top-2 z-1"><div className={cx(CARD, "aspect-video")} />{arrow(-1)}{arrow(1)}</div>
      {/* Lề âm và đệm: viền của thẻ đang xem không bị khung cuộn cắt */}
      <ul ref={row} id="arcade-decor-row" className="no-scrollbar -mx-2 my-0 flex snap-x snap-mandatory scroll-px-2 list-none flex-nowrap gap-5 overflow-x-auto overscroll-x-contain px-2 py-2 motion-safe:scroll-smooth">
        {items ? items.map((it) => <DecorCard key={it.id} it={it} on={worn(it.id)} active={look === it.id} busy={busy} flat={flat} onLook={() => onLook(it.id)} onWear={(on) => onWear(it, on)} />)
          : DECOR_IDS.map((id) => <li key={id} aria-hidden className={CARD}><Skeleton className="aspect-video rounded-[14px]" /><Skeleton className="mt-3 h-[126px] rounded-lg" /></li>)}
      </ul>
      </div>
    </section>
  );
}

function DecorCard({ it, on, active, busy, flat, onLook, onWear }: { it: DecorItem; on: boolean; active: boolean; busy: boolean; flat: boolean; onLook: () => void; onWear: (on: boolean) => void }) {
  const own = isOwned(it), see = active ? (own || flat ? "Đang xem" : "Đang thử") : own ? "Xem gần" : "Xem thử";
  return (
    <li className={cx("art-card flex flex-col text-sm", CARD)}>
      <GiftArt id={it.id} className={cx("aspect-video rounded-[14px]", active && "outline-3 outline-offset-3 outline-pos")} />
      <h3 className="m-0 mt-3 text-[17px] leading-tight font-bold tracking-[-0.01em] text-fg">{it.title}</h3>
      <p className="m-0 mt-0.5 line-clamp-2 min-h-[2lh] text-fg-2">{it.body}</p>
      {/* Cao bằng nhau dù bên trái là giá hay công tắc 44px: hàng nút của mọi thẻ thẳng nhau, đổi xong món không xô thẻ */}
      <div className="mt-auto flex min-h-14 items-center justify-between gap-2 pt-3">
        {own ? (
          <button type="button" role="switch" aria-checked={on} aria-label={`Bày ${it.title}`} aria-disabled={busy} onClick={() => { if (!busy) onWear(!on); }} className="inline-flex min-h-11 cursor-pointer aria-disabled:cursor-progress aria-disabled:opacity-60 items-center gap-2 font-semibold whitespace-nowrap text-fg">
            <span aria-hidden className={cx("relative h-6 w-10.5 shrink-0 rounded-full transition-colors", on ? "bg-pos" : "bg-toggle-off")}>
              <span className={cx("absolute top-[3px] left-[3px] size-4.5 rounded-full bg-toggle-thumb shadow-sm transition-transform motion-reduce:transition-none", on && "translate-x-4.5")} />
            </span>
            {on ? "Đang bày" : "Đang cất"}
          </button>
        ) : <DewPrice amount={it.price} />}
        <button id={`decor-${it.id}`} type="button" onClick={onLook} aria-label={`${see}: ${it.title}${active ? ", bấm để tắt" : ""}`} className={cx(TRY, active ? TRY_ON : TRY_OFF)}>
          {active ? <><Check aria-hidden size={13} strokeWidth={2.75} className="group-hover/try:hidden" /><EyeOff aria-hidden size={13} className="hidden group-hover/try:block" /></> : <Eye aria-hidden size={13} />}
          {see}
        </button>
      </div>
    </li>
  );
}
