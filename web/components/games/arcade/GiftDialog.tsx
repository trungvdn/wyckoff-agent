"use client";

// Hộp đổi quà (#103): trái là khung xem thử (bật tắt Hiện tại / Khi dùng), phải là món, số giọt dùng và còn lại, một nút đổi. Bấm Đổi gửi
// `{confirm: true}`, các giọt rơi xuống rồi hộp chuyển sang "Đã đổi xong" với việc làm tiếp. Màn hẹp là tấm trượt sát đáy.
import { Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { activateItem, buyStoreItem, equipItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type SeedWallet, type StoreItem } from "@/lib/games/arcade";
import { REDFLAG_GAME_HREF } from "@/lib/market";
import { GiftArt } from "./art/GiftArt";
import { giftTint } from "./art/gifts";
import { DewDrops } from "./DewPips";
import { GiftPreview, hasPreview, isFullPreview } from "./GiftPreview";
import { giftInfo, isDecor, isOwned, wearWords, type DecorId } from "./giftInfo";

const FALL_MS = 620;
const MAIN = "inline-flex min-h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-pos px-4 text-[17px] font-semibold text-on-pos no-underline transition-colors hover:bg-pos-hover disabled:cursor-progress disabled:opacity-70 sm:min-h-13.5";
const QUIET = "min-h-11 cursor-pointer rounded-lg text-sm font-semibold text-fg-2 hover:underline disabled:cursor-default disabled:font-normal disabled:text-muted disabled:no-underline";

type Props = {
  item: StoreItem; wallet: SeedWallet; goal: string | null;
  onClose: () => void; onEarn: () => void; onBag: () => void; onGoal: (id: string) => void;
  /** Xem món trang trí ngay trên ruộng ở Sảnh chơi */
  onField: (id: DecorId) => void;
  /** Đổi xong: tải lại sảnh (sổ giọt, kho, mục tiêu) */
  onBought: () => void;
};

export function GiftDialog({ item, wallet, goal, onClose, onEarn, onBag, onGoal, onField, onBought }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const nextRef = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const titleId = useId();
  const [it] = useState(item);           // giữ món lúc mở: sảnh tải lại sau khi đổi không làm hộp nhảy nội dung
  const [dew] = useState(wallet.dew);
  const [on, setOn] = useState(true);
  const [step, setStep] = useState<"ask" | "paying" | "done">("ask");
  const [after, setAfter] = useState<{ dew: number; owned: number }>({ dew: 0, owned: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = giftInfo(it);
  const need = it.price - dew;
  const done = step === "done";
  const owned = isOwned(it);
  const full = isFullPreview(it.slot), compare = hasPreview(it.id);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    if (done) nextRef.current?.focus();
  }, [done]);

  const fail = (e: unknown, text: string) => setError(e instanceof Error ? e.message : text);
  const close = () => ref.current?.close();
  /** Rời hộp tới chỗ dùng món: món trang trí thì ra ruộng, còn lại vào Túi đồ */
  function leave() {
    close();
    if (isDecor(it.id)) onField(it.id); else onBag();
  }

  async function buy() {
    setStep("paying");
    setError(null);
    const wait = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : FALL_MS;
    try {
      const [r] = await Promise.all([buyStoreItem(it.id), new Promise((ok) => setTimeout(ok, wait))]);
      setAfter({ dew: r.wallet.dew, owned: r.wallet.items[it.id] ?? 0 });
      setStep("done");
      setSeedWallet(r.wallet);
      onBought();
    } catch (e) {
      setStep("ask");
      fail(e, "Chưa đổi được, thử lại sau.");
    }
  }

  /** Việc làm ngay sau khi đổi: trang bị hoặc kích hoạt, xong thì mở Túi đồ */
  async function use(fn: () => Promise<{ item: string; wallet?: SeedWallet }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r.wallet) setSeedWallet(r.wallet);
      onBought();
      leave();
    } catch (e) {
      fail(e, "Chưa thực hiện được, thử lại ở Túi đồ.");
    } finally {
      setBusy(false);
    }
  }

  const next = it.slot
    ? <button ref={nextRef} type="button" className={MAIN} disabled={busy} onClick={() => use(() => equipItem(it.id, true))}>{wearWords(it.id).now}</button>
    : it.id === "double_seeds"
      ? <button ref={nextRef} type="button" className={MAIN} disabled={busy} onClick={() => use(() => activateItem(it.id))}>Kích hoạt ngay, hiệu lực 24 giờ</button>
      : it.id === "magnifier"
        ? <Link ref={nextRef} href={REDFLAG_GAME_HREF} className={MAIN}>Vào phá án</Link>
        : <button ref={nextRef} type="button" className={MAIN} onClick={() => { close(); onBag(); }}>Xem Túi đồ</button>;

  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} onClick={(e) => { if (e.target === ref.current && step !== "paying") close(); }}
      onCancel={(e) => { if (step === "paying") e.preventDefault(); }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[min(920px,calc(100vw-32px))] max-w-none overflow-auto rounded-[18px] border-0 bg-surface p-0 text-[15px] text-fg shadow-2xl backdrop:bg-black/60 max-md:mt-auto max-md:mb-0 max-md:w-full max-md:rounded-b-none">
      <button type="button" aria-label="Đóng" onClick={close} disabled={step === "paying"}
        className="absolute top-2.5 right-2.5 z-10 grid size-11 cursor-pointer place-items-center rounded-full text-muted hover:bg-sunken hover:text-fg max-md:bg-art-blue-9/60 max-md:text-art-grey-100">
        <X className="size-5" aria-hidden />
      </button>
      <div className="grid min-h-0 md:min-h-[500px] md:grid-cols-[1.12fr_1fr]">
        <div className={cx("relative flex min-w-0 flex-col text-sm", full && "min-h-[290px]")} style={{ background: info.tint ?? giftTint(it.id) }}>
          {!full && <GiftArt id={it.id} className={cx("shrink-0", !compare ? "aspect-[1.6] md:aspect-auto md:grow" : it.once ? "aspect-[2.4] md:aspect-[2.2]" : "aspect-[2.4] md:aspect-[1.25]")} />}
          {full ? <GiftPreview id={it.id} slot={it.slot} on={on} /> : compare && <div className="mx-3.5 mt-auto mb-4 pt-2.5 md:mx-5"><GiftPreview id={it.id} slot={it.slot} on={on} /></div>}
          {it.once && compare && (
            <div className={cx("flex items-center justify-between gap-3 px-3.5 pb-3.5 md:px-5 md:pb-5", full && "absolute inset-x-0 bottom-0")}>
              <span className={cx("rounded-full px-3 py-1.5 font-semibold text-art-grey-100", full && "bg-art-blue-9/72")}>{full && "Thẻ chia sẻ của bạn"}</span>
              <div role="group" aria-label="So sánh" className="flex rounded-full bg-art-blue-9/72 p-1">
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" aria-pressed={on === v} onClick={() => setOn(v)}
                    className={cx("min-h-11 cursor-pointer rounded-full px-3.5 font-semibold whitespace-nowrap transition-colors focus-visible:outline-art-grey-100", on === v ? "bg-art-grey-100 text-art-jade-14" : "text-art-grey-100")}>
                    {v ? "Khi dùng" : "Hiện tại"}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 px-4.5 pt-5 pb-3 md:gap-3.5 md:px-8.5 md:pt-11 md:pb-6">
          <div>
            <p role="status" className={done ? "m-0 mb-1.5 font-bold text-pos" : "sr-only"}>{done && "Đã đổi xong"}</p>
            <h2 id={titleId} className="m-0 text-[25px] leading-[1.12] font-bold tracking-[-0.025em] text-balance md:pr-5 md:text-[32px]">{it.title}</h2>
            <p className="m-0 mt-2 text-pretty text-fg-2 md:text-base">{done ? (it.once ? "Món này là của bạn, giữ mãi." : `Túi đồ của bạn có ${fmtInt(after.owned)} ${info.unit}.`) : it.body}</p>
          </div>
          <p className="m-0 text-sm text-pretty text-muted">{owned && !done ? "Bạn đã có món này." : done ? `${info.when}.` : `${info.life}. ${info.when}.${info.note ? ` ${info.note}` : ""}`}</p>
          {(!owned || done) && (
            <div className="mt-auto flex items-end gap-4.5 pt-2.5 tabular-nums" data-falling={step === "paying" || undefined}>
              {done ? <Part n={after.dew} label="còn lại" main />
                : need > 0 ? <>{dew > 0 && <Part n={dew} label="đang có" main />}<Part n={need} label="còn thiếu" missing /></>
                  : <><Part n={it.price} label="dùng để đổi" main out /><Part n={dew - it.price} label="còn lại" faded /></>}
            </div>
          )}
          <div className={cx("grid gap-1", owned && !done && "mt-auto")}>
            {isDecor(it.id) && !done && <button type="button" className={cx(QUIET, "text-pos")} disabled={step === "paying"} onClick={leave}>Xem trên ruộng của bạn</button>}
            {done ? <>{next}<button type="button" className={QUIET} onClick={close}>Để sau, món này ở trong Túi đồ</button></>
              : owned ? <button type="button" className={MAIN} onClick={() => { close(); onBag(); }}>Mở Túi đồ</button>
                : need > 0 ? (
                  <>
                    <button type="button" className={MAIN} onClick={() => { close(); onEarn(); }}>Kiếm thêm giọt</button>
                    <button type="button" className={QUIET} disabled={goal === it.id} onClick={() => { onGoal(it.id); close(); }}>{goal === it.id ? "Đang là mục tiêu của bạn" : "Đặt làm mục tiêu"}</button>
                  </>
                ) : (
                  <>
                    <button type="button" className={MAIN} disabled={step === "paying"} onClick={buy}>
                      {step === "paying" && <Loader2 className="size-5 animate-spin" aria-hidden />}{step === "paying" ? "Đang đổi" : `Đổi ${fmtInt(it.price)} giọt`}
                    </button>
                    {!error && <p className="m-0 grid min-h-11 place-items-center text-center text-sm text-muted">Đã đổi thì không hoàn lại giọt</p>}
                  </>
                )}
            {error && <p role="alert" className="m-0 grid min-h-11 place-items-center text-center text-sm text-neg">{error}</p>}
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** Một phần của số giọt: các giọt ở trên, con số và nhãn ở dưới; bề rộng theo số giọt */
function Part({ n, label, main, missing, out, faded }: { n: number; label: string; main?: boolean; missing?: boolean; out?: boolean; faded?: boolean }) {
  return (
    <div className="min-w-max" style={{ flex: `${Math.max(1, Math.min(n, 12))} 1 auto` }}>
      <DewDrops count={n} className={cx("dew-drops", missing ? "fill-none stroke-line-strong" : "fill-dew stroke-dew", out && "dew-out", faded && "dew-rest")} />
      <p className={cx("m-0 mt-2 border-t-3 pt-2 text-sm whitespace-nowrap text-muted", main ? "border-dew" : "border-line-strong", missing && "border-dashed")}>
        <b className="text-[22px] tracking-[-0.02em] text-fg">{fmtInt(n)}</b> {label}
      </p>
    </div>
  );
}
