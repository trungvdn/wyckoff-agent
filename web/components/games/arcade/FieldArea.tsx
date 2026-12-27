"use client";

// Ruộng của bạn ở Sảnh chơi (#103): khung cảnh 3D và mục Trang trí ruộng ngay dưới. Bấm một món thì máy quay tới sát chỗ đặt món đó trên ruộng,
// chưa có vẫn xem thử được; đổi xong bày luôn. Món đang bày lấy từ `inventory` của server, đổi và bày qua cùng API với Đổi quà, Túi đồ.
// docs/games.md#trang-trí-ruộng.
import { Eye } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { buyStoreItem, equipItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type ArcadeLobby, type SeedWallet } from "@/lib/games/arcade";
import { DecorShelf, type DecorItem } from "./DecorShelf";
import { FieldHero } from "./FieldHero";
import { DECOR_IDS, isOwned, type DecorId } from "./giftInfo";
import { ACTION, ACTION_MAIN } from "./styles";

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

  const items = DECOR_IDS.map((id) => data?.store.find((s) => s.id === id)).filter((s): s is DecorItem => s != null);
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
  const wear = (it: DecorItem, on: boolean) => void run(it.id, on, async () => {
    await equipItem(it.id, on);
    return on ? `Đã bày ${it.title}.` : `Đã cất ${it.title}.`;
  });
  const buy = (it: DecorItem) => void run(it.id, true, async () => {
    const r = await buyStoreItem(it.id);
    setSeedWallet(r.wallet);
    try {
      await equipItem(it.id, true);
    } catch {
      return `Đã đổi ${it.title}. Chưa bày được, bấm Bày lên ruộng để thử lại.`;
    }
    return `Đã đổi ${it.title}, món đang bày trên ruộng.`;
  });

  const near = item && wallet && (
    <Near key={item.id} ref={panel} item={item} dew={wallet.dew} on={worn(item.id)} buying={pending?.id === item.id && !isOwned(item)} busy={pending != null} flat={flat}
      onWear={wear} onBuy={buy} onEarn={onEarn} onBack={back} />
  );
  return (
    <>
      <div className="-mx-4 sm:-mx-6"><FieldHero wallet={wallet} failed={failed} shown={shown} look={item ? look : null} near={near} onFailed={() => setFlat(true)} /></div>
      {!(failed && !data) && <DecorShelf items={data && items} look={look} busy={pending != null} flat={flat} worn={worn} onLook={(id) => (id === look ? back() : onLook(id))} onWear={wear} />}
      <Toast toast={toast} />
    </>
  );
}

const BIG = "h-12! px-5! text-base!";
/** Nút trên cảnh: chữ và viền theo màu chữ của cảnh */
const ON_FIELD = "border-current! text-field-ink! hover:bg-field-ink/10";

/** Khối chữ thay cho số cây khi xem gần một món. Món chưa đổi thì góc khung có nhãn Đang xem thử kèm nút Tắt xem thử */
function Near({ ref, item, dew, on, buying, busy, flat, onWear, onBuy, onEarn, onBack }: {
  ref: React.Ref<HTMLHeadingElement>; item: DecorItem; dew: number; on: boolean; buying: boolean; busy: boolean; flat: boolean;
  onWear: (it: DecorItem, on: boolean) => void; onBuy: (it: DecorItem) => void; onEarn: () => void; onBack: () => void;
}) {
  const own = isOwned(item), trying = !own && !flat, need = item.price - dew, latest = useRef(onBack);
  useEffect(() => { latest.current = onBack; }, [onBack]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) latest.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
    <div className="field-say field-near absolute top-6 left-4 z-3 w-[calc(100%-32px)] max-w-95 text-field-ink motion-safe:animate-game-tab-in sm:top-10 sm:left-[max(24px,calc(50%-696px))]">
      <h2 ref={ref} tabIndex={-1} className="m-0 text-[30px] leading-[1.08] font-bold tracking-[-0.025em] text-balance focus:outline-none sm:text-[40px]">{item.title}</h2>
      <p className="m-0 mt-2 text-[15px] leading-normal text-pretty sm:mt-3 sm:text-[17px]">{item.body}</p>
      <p role="status" className="m-0 mt-2 text-[15px] font-semibold tabular-nums sm:mt-3">
        {flat && "Máy này không hiện được cảnh 3D để xem thử. "}
        {buying ? "Đang đổi" : own ? (on ? "Đang bày trên ruộng của bạn." : "Bạn đã có món này, đang cất.")
          : `${need > 0 ? `Bạn có ${fmtInt(dew)} giọt, còn thiếu ${fmtInt(need)}.` : `Đổi xong còn ${fmtInt(-need)} giọt, không hoàn lại.`}`}
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2.5 sm:mt-5.5">
        {own ? <button key="main" type="button" aria-disabled={busy} onClick={() => { if (busy) return; onWear(item, !on); if (on) onBack(); }} className={cx(ACTION, ACTION_MAIN, BIG, "aria-disabled:cursor-progress aria-disabled:opacity-70")}>{on ? "Cất đi" : "Bày lên ruộng"}</button>
          : need > 0 ? <button key="main" type="button" onClick={onEarn} className={cx(ACTION, ACTION_MAIN, BIG)}>Kiếm thêm giọt</button>
            : <button key="main" type="button" onClick={() => onBuy(item)} aria-disabled={busy} className={cx(ACTION, ACTION_MAIN, BIG, "tabular-nums aria-disabled:cursor-progress aria-disabled:opacity-70")}>{buying ? "Đang đổi" : `Đổi ${fmtInt(item.price)} giọt`}</button>}
        {!trying && <button type="button" onClick={onBack} className={cx(ACTION, ON_FIELD, BIG)}>Về toàn cảnh</button>}
      </div>
    </div>
    {trying && (
      <div className="absolute bottom-4 left-1/2 z-3 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-full border border-pos/30 bg-surface/80 py-1 pr-1 pl-3.5 text-sm text-fg shadow-field-mark backdrop-blur motion-safe:animate-game-tab-in sm:top-10 sm:right-[max(24px,calc(50%-696px))] sm:bottom-auto sm:left-auto sm:translate-x-0 sm:gap-3 sm:pl-4">
        <Eye aria-hidden className="size-4 shrink-0 text-pos max-sm:hidden" />
        <p className="m-0 leading-tight">Đang xem thử: <b className="font-semibold">{item.title}</b></p>
        <button type="button" onClick={onBack} className="h-11 shrink-0 cursor-pointer rounded-full border border-pos/30 px-3.5 font-semibold whitespace-nowrap text-pos transition-colors hover:bg-pos/20">Tắt xem thử</button>
      </div>
    )}
    </>
  );
}
