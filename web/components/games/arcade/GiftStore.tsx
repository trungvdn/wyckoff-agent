"use client";

// Tab Đổi quà của Sảnh Gieo Hạt (#103): số dư Giọt Sương và mục tiêu đang tích, 22 món xếp theo nhóm có bộ lọc, bốn Thử thách để kiếm giọt và Sổ
// Giọt Sương. Bấm vào món mở hộp xem thử (`GiftDialog`). Món chỉ dùng trong mục Trò chơi, không đổi ra tiền hay gói dịch vụ; đổi quà không trừ Hạt Mầm.
// docs/games.md#đổi-quà.
import { useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { setGiftGoal } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import type { ArcadeLobby, SeedWallet, StoreItem } from "@/lib/games/arcade";
import { useCountTo } from "@/lib/games/useCountUp";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { DewEarn, DewLedger } from "./DewEarn";
import { DewPips } from "./DewPips";
import { GiftCard, SoonGift } from "./GiftCard";
import { GiftDialog } from "./GiftDialog";
import { GROUPS, canRedeem, earliest, groupOf, isOwned, type DecorId, type GroupId } from "./giftInfo";
import { ACTION, ACTION_MAIN, HEAD, HEADING } from "./styles";

type Filter = "all" | "ready" | GroupId;
const COLS = { 2: "sm:grid-cols-1 lg:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" };

export function GiftStore({ data, wallet, onGoalChanged, onChanged, onBag, onField }: {
  data: ArcadeLobby; wallet: SeedWallet; onGoalChanged: (goal: string | null) => void; onChanged: () => void; onBag: () => void; onField: (id: DecorId) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<StoreItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const chipRow = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(chipRow);
  const dew = useCountTo(wallet.dew);
  const items = [...data.store].sort((a, b) => a.price - b.price);
  const goal = items.find((it) => it.id === data.goal && !isOwned(it)) ?? null;
  const need = goal ? goal.price - wallet.dew : 0;

  const match = (f: Filter, it: StoreItem) => f === "all" || (f === "ready" ? canRedeem(it, wallet.dew) : groupOf(it) === f);
  const groups = GROUPS.map((g) => ({ ...g, items: items.filter((it) => groupOf(it) === g.id) })).filter((g) => g.items.length > 0);
  const chips: { id: Filter; label: string }[] = [{ id: "all", label: "Tất cả" }, { id: "ready", label: "Đổi được ngay" }, ...groups.map((g) => ({ id: g.id, label: g.chip }))];
  const shown = items.filter((it) => match(filter, it));

  const say = (text: string, tone?: "error") => setToast((t) => ({ id: (t?.id ?? 0) + 1, text, tone }));

  async function changeGoal(it: StoreItem) {
    const next = data.goal === it.id ? null : it.id;
    setBusy(true);
    try {
      const r = await setGiftGoal(next);
      onGoalChanged(r.goal);
      say(next ? `Mục tiêu: ${it.title}.` : "Đã bỏ mục tiêu.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Chưa đặt được mục tiêu, thử lại sau.", "error");
    } finally {
      setBusy(false);
    }
  }

  const toEarn = () => {
    const h = document.getElementById("dew-earn");
    h?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    h?.focus({ preventScroll: true });
  };
  const grid = (list: StoreItem[]) => {
    const live = list.filter((it) => !it.soon), soon = list.filter((it) => it.soon);
    const n = live.length === 2 ? 2 : live.length <= 6 && live.length % 3 === 0 ? 3 : 4;
    return (
      <>
        {live.length > 0 && (
          <ul className={cx("m-0 mt-4 grid list-none gap-x-6 p-0 sm:gap-y-8.5", COLS[n])}>
            {live.map((it) => <GiftCard key={it.id} it={it} wallet={wallet} goal={goal?.id === it.id} busy={busy} wide={n === 2} onOpen={() => setOpen(it)} onGoal={() => void changeGoal(it)} onBag={onBag} />)}
          </ul>
        )}
        {soon.length > 0 && <ul className="m-0 mt-3.5 grid list-none gap-x-6 p-0 md:grid-cols-2 xl:grid-cols-3">{soon.map((it) => <SoonGift key={it.id} it={it} />)}</ul>}
      </>
    );
  };

  return (
    <div className="flex flex-col text-[15px] tabular-nums">
      <section aria-labelledby="gift-head" className="grid items-center gap-x-14 gap-y-5 border-b border-line pt-3 pb-6.5 xl:grid-cols-[1fr_minmax(0,580px)]">
        <div>
          <h2 id="gift-head" className="m-0 text-[25px] leading-tight font-bold tracking-[-0.02em] text-fg sm:text-[30px]">Đổi quà bằng Giọt Sương</h2>
          <p className="m-0 mt-1.5 max-w-[56ch] text-pretty text-fg-2">Nhận từ Thử thách Thực chiến, tối đa {fmtInt(wallet.dew_cap)} giọt mỗi ngày. Bấm vào món quà để xem thử trước khi đổi.</p>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4.5 sm:gap-6.5">
          <p className="m-0 text-dew">
            <span className="sr-only">{fmtInt(wallet.dew)} Giọt Sương khả dụng</span>
            <span aria-hidden className="block text-5xl leading-none font-bold tracking-[-0.03em] sm:text-6xl">{fmtInt(Math.round(dew))}</span>
            <span aria-hidden className="mt-1.5 block text-sm leading-tight font-medium text-muted max-sm:max-w-[9ch]">Giọt Sương khả dụng</span>
          </p>
          <div className="min-h-19 border-l border-line pl-4.5 text-fg-2 max-sm:text-sm sm:pl-6.5">
            {goal ? (
              <>
                <p className="m-0">Mục tiêu: <b className="text-fg">{goal.title}</b>. {need > 0 ? `Còn ${fmtInt(need)} giọt, sớm nhất là ${earliest(goal.price, wallet)}.` : "Đã đủ giọt."}</p>
                <div className="mt-1 flex min-h-11 flex-wrap items-center gap-x-4.5 gap-y-1 max-sm:mt-2">
                  <DewPips total={goal.price} have={wallet.dew} />
                  {need > 0 ? <button type="button" onClick={toEarn} className="min-h-11 cursor-pointer font-semibold text-pos hover:underline">Kiếm thêm giọt</button>
                    : <button type="button" onClick={() => setOpen(goal)} className={cx(ACTION, ACTION_MAIN)}>Đổi ngay</button>}
                </div>
              </>
            ) : <p className="m-0">Đặt một món làm mục tiêu để biết còn thiếu bao nhiêu và ngày sớm nhất đủ giọt.</p>}
          </div>
        </div>
      </section>

      <div className="relative mt-6 w-max max-w-full">
      <div ref={chipRow} role="group" aria-label="Lọc vật phẩm" className="flex w-max max-w-full gap-0.5 overflow-x-auto rounded-[9px] bg-sunken p-[3px] [scrollbar-width:none]">
        {chips.map((c) => (
          <button key={c.id} type="button" aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}
            className={cx("min-h-11 shrink-0 cursor-pointer rounded-[7px] px-3.5 text-sm whitespace-nowrap", filter === c.id ? "bg-surface font-semibold text-fg shadow-art-control" : "font-medium text-fg-2 hover:text-fg")}>
            {c.label} <span className="ml-0.5 font-medium text-muted">{fmtInt(items.filter((it) => match(c.id, it)).length)}</span>
          </button>
        ))}
      </div>
        <ScrollEdges target={chipRow} edges={edges} bg="sunken" label="bộ lọc" />
      </div>

      {filter === "all" ? groups.map((g) => {
        const have = g.items.filter(isOwned).length;
        const until = g.id === "tet" ? g.items[0].until : null;
        return (
          <section key={g.id} aria-labelledby={`gift-${g.id}`} className="mt-11.5 first-of-type:mt-6.5">
            <div className={HEAD}>
              <h2 id={`gift-${g.id}`} className={HEADING}>{g.title}</h2>
              {have > 0 && <p className="m-0 text-sm text-muted">Đã có {fmtInt(have)} trên {fmtInt(g.items.length)} món</p>}
            </div>
            <p className="m-0 mt-0.5 max-w-[70ch] text-fg-2">{until ? g.items.every((it) => it.ended) ? "Đợt đổi đã hết. Món bạn có vẫn dùng được mãi." : `Đổi được tới hết ngày ${fmtDate(until)}. Đã đổi thì giữ mãi.` : g.lead}</p>
            {grid(g.items)}
          </section>
        );
      }) : shown.length > 0 ? <div className="mt-2">{grid(shown)}</div> : (
        <p className="m-0 max-w-[52ch] py-9 text-fg-2">
          Chưa món nào đủ giọt để đổi. Vượt một thử thách để nhận 1 đến 3 giọt.{" "}
          <button type="button" onClick={toEarn} className="min-h-11 cursor-pointer font-semibold text-pos hover:underline">Kiếm thêm giọt</button>
        </p>
      )}

      <div className="mt-11.5 grid gap-x-16 gap-y-10.5 sm:mt-14 lg:grid-cols-[1fr_1.1fr]">
        <DewEarn wallet={wallet} today={data.dew_games_today} />
        <DewLedger book={data.dew_book} total={wallet.dew_total} />
      </div>
      <p className="m-0 mt-10 border-t border-line pt-4.5 text-sm text-muted">Giọt Sương không đổi ra tiền hay gói dịch vụ. Đổi quà không trừ Hạt Mầm nên cấp bậc giữ nguyên.</p>

      {open && <GiftDialog key={open.id} item={open} wallet={wallet} goal={data.goal} onClose={() => setOpen(null)} onEarn={toEarn} onBag={onBag} onField={onField}
        onGoal={() => void changeGoal(open)} onBought={onChanged} />}
      <Toast toast={toast} />
    </div>
  );
}
