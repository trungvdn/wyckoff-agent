"use client";

// Ruộng của bạn ở Sảnh chơi (#103): khung cảnh 3D và mục Trang trí ruộng ngay dưới. Bấm một món thì máy quay tới sát chỗ đặt món đó trên ruộng,
// chưa có vẫn xem thử được; đổi xong bày luôn. Món đang bày lấy từ `inventory` của server, đổi và bày qua cùng API với Đổi quà, Túi đồ.
// docs/games.md#trang-trí-ruộng.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { buyStoreItem, equipItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type ArcadeLobby, type SeedWallet, type StoreItem } from "@/lib/games/arcade";
import { GiftArt } from "./art/GiftArt";
import { FieldHero } from "./FieldHero";
import { DECOR_IDS, isDecor, isOwned, type DecorId } from "./giftInfo";
import { ACTION, ACTION_MAIN, HEADING } from "./styles";

type Props = {
  data: ArcadeLobby | null; wallet: SeedWallet | null; failed: boolean;
  /** Món đang xem gần; do sảnh giữ vì hộp đổi quà cũng mở được */
  look: DecorId | null; onLook: (id: DecorId | null) => void;
  /** Tải lại sảnh sau khi đổi, bày hoặc cất */
  onChanged: () => Promise<void>;
  onEarn: () => void;
};

export function FieldArea({ data, wallet, failed, look, onLook, onChanged, onEarn }: Props) {
  // Lựa chọn vừa bấm, hiện ngay trong lúc chờ server
  const [pending, setPending] = useState<{ id: DecorId; on: boolean } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [flat, setFlat] = useState(false);   // máy không hiện được 3D
  const busy = useRef(false);
  const panel = useRef<HTMLHeadingElement>(null);

  const items = DECOR_IDS.map((id) => data?.store.find((s) => s.id === id)).filter((s) => s != null);
  const worn = (id: string) => (pending?.id === id ? pending.on : (data?.inventory ?? []).some((i) => i.id === id && i.equipped === true));
  const shown = DECOR_IDS.filter(worn);
  const item = items.find((s) => s.id === look) ?? null;
  const say = (text: string, tone?: "error") => setToast((t) => ({ id: (t?.id ?? 0) + 1, text, tone }));

  // Mở xem gần: đưa khung ruộng vào tầm mắt, con trỏ bàn phím vào tên món
  useEffect(() => {
    if (!look) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("arcade-hero")?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    panel.current?.focus({ preventScroll: true });
  }, [look]);
  const back = () => {
    if (!look) return;
    const id = look;
    onLook(null);
    setTimeout(() => document.getElementById(`decor-${id}`)?.focus({ preventScroll: true }));
  };

  async function run(id: DecorId, on: boolean, fn: () => Promise<string>) {
    if (busy.current) return;
    busy.current = true;
    setPending({ id, on });
    try {
      say(await fn());
    } catch (e) {
      say(e instanceof Error ? e.message : "Chưa thực hiện được, thử lại sau.", "error");
    }
    await onChanged();
    setPending(null);
    busy.current = false;
  }
  const wear = (it: StoreItem & { id: DecorId }, on: boolean) => void run(it.id, on, async () => {
    await equipItem(it.id, on);
    return on ? `Đã bày ${it.title}.` : `Đã cất ${it.title}.`;
  });
  const buy = (it: StoreItem & { id: DecorId }) => void run(it.id, true, async () => {
    const r = await buyStoreItem(it.id);
    setSeedWallet(r.wallet);
    try {
      await equipItem(it.id, true);
    } catch {
      return `Đã đổi ${it.title}. Chưa bày được, bấm Bày lên ruộng để thử lại.`;
    }
    return `Đã đổi ${it.title}, món đang bày trên ruộng.`;
  });

  const near = item && wallet && isDecor(item.id) && (
    <Near key={item.id} ref={panel} item={item as StoreItem & { id: DecorId }} dew={wallet.dew} on={worn(item.id)} buying={pending?.id === item.id && !isOwned(item)} busy={pending != null} flat={flat}
      onWear={wear} onBuy={buy} onEarn={onEarn} onBack={back} />
  );
  return (
    <>
      <div className="-mx-4 sm:-mx-6"><FieldHero wallet={wallet} failed={failed} shown={shown} look={item ? look : null} near={near} onFailed={() => setFlat(true)} /></div>
      {!(failed && !data) && (
        <section aria-labelledby="arcade-decor" className="mx-auto w-full max-w-[1392px] pt-7">
          <h2 id="arcade-decor" className={HEADING}>Trang trí ruộng</h2>
          <p className="m-0 mt-1 max-w-[70ch] text-[15px] text-pretty text-fg-2">Xem thử món nào cũng được, ngay trên ruộng của bạn, trước khi đổi. Món đã đổi thì bày hoặc cất tùy thích.</p>
          <ul className={cx("m-0 mt-4 grid list-none gap-x-5 gap-y-6 p-0 max-sm:gap-y-0 sm:grid-cols-3", items.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-5")}>
            {data ? items.map((it) => isDecor(it.id) && (
              <DecorCard key={it.id} it={it} on={worn(it.id)} active={look === it.id} busy={pending != null} onLook={() => onLook(it.id as DecorId)} onWear={(on) => wear(it as StoreItem & { id: DecorId }, on)} />
            )) : DECOR_IDS.map((id) => <li key={id} aria-hidden className="max-sm:border-t max-sm:border-line max-sm:py-4 max-sm:first:border-t-0"><Skeleton className="h-[116px] rounded-[14px] sm:h-[293px]" /></li>)}
          </ul>
        </section>
      )}
      <Toast toast={toast} />
    </>
  );
}

function DecorCard({ it, on, active, busy, onLook, onWear }: { it: StoreItem; on: boolean; active: boolean; busy: boolean; onLook: () => void; onWear: (on: boolean) => void }) {
  const own = isOwned(it);
  return (
    <li className="art-card grid grid-cols-[104px_minmax(0,1fr)] content-start gap-x-3.5 border-line py-4 text-sm not-first:border-t sm:flex sm:flex-col sm:border-t-0! sm:py-0">
      <GiftArt id={it.id} className={cx("row-span-3 aspect-square self-start rounded-xl sm:aspect-[8/5] sm:self-auto sm:rounded-[14px]", active && "outline-3 outline-offset-3 outline-pos")} />
      <h3 className="m-0 text-[17px] leading-tight font-bold tracking-[-0.01em] text-fg sm:mt-3">{it.title}</h3>
      <p className="m-0 mt-0.5 text-fg-2 sm:grow">{it.body}</p>
      <div className="mt-1.5 flex min-h-11 items-center justify-between gap-2 sm:mt-3">
        {own ? (
          <button type="button" role="switch" aria-checked={on} aria-label={`Bày ${it.title}`} aria-disabled={busy} onClick={() => { if (!busy) onWear(!on); }} className="inline-flex min-h-11 cursor-pointer aria-disabled:cursor-progress aria-disabled:opacity-60 items-center gap-2 font-semibold whitespace-nowrap text-fg">
            <span aria-hidden className={cx("relative h-6 w-10.5 shrink-0 rounded-full transition-colors", on ? "bg-pos" : "bg-toggle-off")}>
              <span className={cx("absolute top-[3px] left-[3px] size-4.5 rounded-full bg-toggle-thumb shadow-sm transition-transform motion-reduce:transition-none", on && "translate-x-4.5")} />
            </span>
            {on ? "Đang bày" : "Đang cất"}
          </button>
        ) : <b className="text-[17px] whitespace-nowrap text-dew tabular-nums">{fmtInt(it.price)} giọt</b>}
        <button id={`decor-${it.id}`} type="button" onClick={onLook} aria-label={`${own ? "Xem gần" : "Xem thử"}: ${it.title}`} className={cx(ACTION, "px-3.5!")}>{own ? "Xem gần" : "Xem thử"}</button>
      </div>
    </li>
  );
}

const BIG = "h-12! px-5! text-base!";
/** Nút trên cảnh: chữ và viền theo màu chữ của cảnh */
const ON_FIELD = "border-current! text-field-ink! hover:bg-field-ink/10";

/** Khối chữ thay cho số cây khi xem gần một món */
function Near({ ref, item, dew, on, buying, busy, flat, onWear, onBuy, onEarn, onBack }: {
  ref: React.Ref<HTMLHeadingElement>; item: StoreItem & { id: DecorId }; dew: number; on: boolean; buying: boolean; busy: boolean; flat: boolean;
  onWear: (it: StoreItem & { id: DecorId }, on: boolean) => void; onBuy: (it: StoreItem & { id: DecorId }) => void; onEarn: () => void; onBack: () => void;
}) {
  const own = isOwned(item), need = item.price - dew, latest = useRef(onBack);
  useEffect(() => { latest.current = onBack; }, [onBack]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) latest.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="field-say field-near absolute top-6 left-4 z-3 w-[calc(100%-32px)] max-w-95 text-field-ink motion-safe:animate-game-tab-in sm:top-10 sm:left-[max(24px,calc(50%-696px))]">
      <h2 ref={ref} tabIndex={-1} className="m-0 text-[30px] leading-[1.08] font-bold tracking-[-0.025em] text-balance focus:outline-none sm:text-[40px]">{item.title}</h2>
      <p className="m-0 mt-2 text-[15px] leading-normal text-pretty sm:mt-3 sm:text-[17px]">{item.body}</p>
      <p role="status" className="m-0 mt-2 text-[15px] font-semibold tabular-nums sm:mt-3">
        {flat && "Máy này không hiện được cảnh 3D để xem thử. "}
        {buying ? "Đang đổi" : own ? (on ? "Đang bày trên ruộng của bạn." : "Bạn đã có món này, đang cất.")
          : `${flat ? "" : "Đang xem thử, chưa đổi. "}${need > 0 ? `Bạn có ${fmtInt(dew)} giọt, còn thiếu ${fmtInt(need)}.` : `Đổi xong còn ${fmtInt(-need)} giọt, không hoàn lại.`}`}
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2.5 sm:mt-5.5">
        {own ? <button key="main" type="button" aria-disabled={busy} onClick={() => { if (busy) return; onWear(item, !on); if (on) onBack(); }} className={cx(ACTION, ACTION_MAIN, BIG, "aria-disabled:cursor-progress aria-disabled:opacity-70")}>{on ? "Cất đi" : "Bày lên ruộng"}</button>
          : need > 0 ? <button key="main" type="button" onClick={onEarn} className={cx(ACTION, ACTION_MAIN, BIG)}>Kiếm thêm giọt</button>
            : <button key="main" type="button" onClick={() => onBuy(item)} aria-disabled={busy} className={cx(ACTION, ACTION_MAIN, BIG, "tabular-nums aria-disabled:cursor-progress aria-disabled:opacity-70")}>{buying ? "Đang đổi" : `Đổi ${fmtInt(item.price)} giọt`}</button>}
        <button type="button" onClick={onBack} className={cx(ACTION, ON_FIELD, BIG)}>Về toàn cảnh</button>
      </div>
    </div>
  );
}
