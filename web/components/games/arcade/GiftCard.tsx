// Một món ở tab Đổi quà (#103). `wide`: nhóm chỉ có hai món, tranh nằm bên trái. Bấm vào bất kỳ đâu trên món thì mở hộp đổi; riêng nút Đặt mục
// tiêu, Mở Túi đồ có việc riêng. Màn hẹp mỗi món một hàng.
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { SeedWallet, StoreItem } from "@/lib/games/arcade";
import { GiftArt } from "./art/GiftArt";
import { DewPips } from "./DewPips";
import { earliest, giftInfo, isOwned } from "./giftInfo";
import { ACTION } from "./styles";

export function GiftCard({ it, wallet, goal, busy, wide, onOpen, onGoal, onBag }: {
  it: StoreItem; wallet: SeedWallet; goal: boolean; busy: boolean; wide: boolean; onOpen: () => void; onGoal: () => void; onBag: () => void;
}) {
  const need = it.price - wallet.dew;
  const own = isOwned(it);
  return (
    <li className={cx("art-card group relative grid grid-cols-[104px_minmax(0,1fr)] content-start gap-x-3.5 border-t border-line py-4 first:border-t-0 sm:border-t-0 sm:py-0",
      wide ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:grid-rows-[auto_auto_1fr_auto] sm:gap-x-5" : "sm:flex sm:flex-col")}>
      <GiftArt id={it.id} className={cx("row-span-3 aspect-square self-start rounded-xl sm:rounded-[14px]", wide ? "sm:row-span-4 sm:aspect-[1.25]" : "sm:aspect-[5/3] sm:self-auto")} />
      <h3 className={cx("m-0 text-[17px] leading-tight font-bold tracking-[-0.01em] text-balance text-fg sm:text-lg sm:leading-tight", !wide && "sm:mt-3.5")}>
        <button type="button" onClick={onOpen} className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-pos">{it.title}</button>
      </h3>
      <p className="m-0 mt-0.5 text-sm text-fg-2 sm:text-[15px]">{it.body}</p>
      <div className="mt-1.5 flex min-h-6 flex-wrap items-center gap-x-3 self-start gap-y-1 sm:mt-2.5">
        <b className="text-[17px] whitespace-nowrap text-dew">{fmtInt(it.price)} giọt</b>
        {!own && <DewPips total={it.price} have={wallet.dew} />}
      </div>
      <div className={cx("col-span-2 flex min-h-14 items-center justify-between gap-3 pt-2 text-sm leading-snug text-muted sm:mt-auto sm:pt-3", wide && "sm:col-span-1 sm:col-start-2")}>
        {own ? <><span>Đã có trong Túi đồ</span><button type="button" onClick={onBag} className={cx(ACTION, "relative")}>Mở Túi đồ</button></>
          : need <= 0 ? <><span>{it.owned > 0 ? `Đang có ${fmtInt(it.owned)} ${giftInfo(it).unit}` : "Đủ giọt để đổi"}</span>
            <button type="button" onClick={onOpen} aria-label={`Đổi quà: ${it.title}`} className={cx(ACTION, "relative group-hover:border-pos group-hover:bg-pos group-hover:text-on-pos")}>Đổi quà</button></>
            : <><span><b className="font-semibold text-fg">Còn {fmtInt(need)} giọt</b><br />sớm nhất là {earliest(it.price, wallet)}</span>
              <button type="button" onClick={onGoal} disabled={busy} aria-pressed={goal} aria-label={`${goal ? "Đang là mục tiêu" : "Đặt mục tiêu"}: ${it.title}`}
                className={cx(ACTION, "relative", goal && "border-dew! text-dew!")}>{goal ? "Đang là mục tiêu" : "Đặt mục tiêu"}</button></>}
      </div>
    </li>
  );
}

/** Món sắp mở: hàng gọn, tranh nhạt màu, chưa bấm được */
export function SoonGift({ it }: { it: StoreItem }) {
  return (
    <li className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-4 border-t border-line py-4">
      <GiftArt id={it.id} className="aspect-[1.2] rounded-[10px] opacity-65 saturate-[0.4]" />
      <div>
        <h3 className="m-0 text-base leading-snug font-semibold text-fg">{it.title}</h3>
        <p className="m-0 text-sm leading-snug text-fg-2">{it.body}</p>
        <p className="m-0 mt-1 text-sm text-muted"><b className="font-semibold text-dew">{fmtInt(it.price)} giọt</b>, chưa mở đổi</p>
      </div>
    </li>
  );
}
