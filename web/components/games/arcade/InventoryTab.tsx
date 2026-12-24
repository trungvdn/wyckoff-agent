"use client";

// Tab Túi đồ của Sảnh Gieo Hạt (#103): món đã đổi, mỗi món một hàng với trạng thái và một việc làm được (`inventory` của `/api/games/lobby`, server
// tính ở `ArcadeStore.inventory`): Kính lúp mở Thám Tử, Thẻ Nhân Đôi hỏi lại rồi kích hoạt và đếm ngược, Khiên tự dùng nên không có nút, món trang bị
// thì Trang bị / Tháo ra (mỗi ô một món, server tháo món cùng ô). docs/games.md#túi-đồ.
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { activateItem, equipItem } from "@/lib/api";
import { fmtCountdown, fmtInt } from "@/lib/format";
import { setSeedWallet, type InventoryItem, type SeedWallet } from "@/lib/games/arcade";
import { REDFLAG_GAME_HREF } from "@/lib/market";
import { GiftArt } from "./art/GiftArt";
import { giftInfo, wearWords } from "./giftInfo";
import { ACTION, ACTION_MAIN, HEADING } from "./styles";

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function InventoryTab({ items, onChanged, onShop }: { items: InventoryItem[]; onChanged: () => void; onShop: () => void }) {
  const [bag, setBag] = useState(items);
  const [seen, setSeen] = useState(items);
  if (items !== seen) {   // lobby tải lại: lấy danh sách mới
    setSeen(items);
    setBag(items);
  }
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: string; bad: boolean; text: string } | null>(null);

  async function run(it: InventoryItem, fn: () => Promise<{ inventory: InventoryItem[]; wallet?: SeedWallet }>, ok: string) {
    setBusy(it.id);
    setMsg(null);
    try {
      const r = await fn();
      setBag(r.inventory);
      if (r.wallet) setSeedWallet(r.wallet);
      setMsg({ id: it.id, bad: false, text: ok });
      onChanged();
    } catch (e) {
      setMsg({ id: it.id, bad: true, text: e instanceof Error ? e.message : "Chưa thực hiện được, thử lại sau." });
    } finally {
      setBusy(null);
      setAsking(null);
    }
  }
  const activate = (it: InventoryItem) => {
    if (asking === it.id) return void run(it, () => activateItem(it.id), "Đã kích hoạt.");
    setAsking(it.id);
    setMsg(null);
  };

  return (
    <section aria-labelledby="arcade-bag" className="text-[15px] tabular-nums">
      <h2 id="arcade-bag" tabIndex={-1} className={cx(HEADING, "focus:outline-none")}>Túi đồ</h2>
      <p className="m-0 mt-0.5 text-fg-2">Món đã đổi. Dùng, kích hoạt hoặc trang bị ngay tại đây.</p>
      <p role="status" className="sr-only">{msg && !msg.bad ? msg.text : ""}</p>
      {bag.length === 0 ? (
        <div className="max-w-[52ch] py-8 text-fg-2">
          <p className="m-0">Túi đồ đang trống. Đổi món đầu tiên bằng Giọt Sương nhận từ Thử thách Thực chiến.</p>
          <button type="button" onClick={onShop} className={cx(ACTION, ACTION_MAIN, "mt-3.5")}>Xem quà</button>
        </div>
      ) : (
        <ul className="m-0 mt-3 list-none p-0">
          {bag.map((it) => (
            <li key={it.id} className="art-card grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-line py-4 not-first:border-t sm:grid-cols-[132px_minmax(0,1fr)_auto]">
              <GiftArt id={it.id} className={cx("aspect-[1.45] rounded-[11px]", it.status === "depleted" && "opacity-65 saturate-[0.4]")} />
              <div>
                <h3 className="m-0 text-lg leading-tight font-bold text-fg">{it.title}</h3>
                <p className="m-0 mt-0.5 text-sm text-fg-2">{it.body}</p>
                <p className="m-0 text-sm text-muted"><Status it={it} onExpired={onChanged} /></p>
                {msg?.bad && msg.id === it.id && <p role="alert" className="m-0 text-sm text-neg">{msg.text}</p>}
              </div>
              <Action it={it} asking={asking === it.id} busy={busy === it.id} disabled={busy !== null} onActivate={() => activate(it)} onShop={onShop}
                onEquip={() => void run(it, () => equipItem(it.id, !it.equipped), it.equipped ? `${it.title}: ${wearWords(it.id).isOff.toLowerCase()}.` : `${it.title}: ${wearWords(it.id).isOn.toLowerCase()}.`)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Status({ it, onExpired }: { it: InventoryItem; onExpired: () => void }) {
  const b = (t: string) => <b className="font-semibold text-fg">{t}</b>;
  if (it.kind === "equip") return it.equipped ? b(wearWords(it.id).isOn) : wearWords(it.id).isOff;
  if (it.active_until) return <>{b("Đang hiệu lực")}, còn <Countdown until={it.active_until} onDone={onExpired} />{it.owned > 0 && `, chờ dùng ${fmtInt(it.owned)} ${giftInfo(it).unit}`}</>;
  if (it.owned <= 0) return `Đã dùng hết ${fmtInt(it.used)} ${giftInfo(it).unit ?? "món"}`;
  return <>{b(`Còn ${fmtInt(it.owned)} ${giftInfo(it).unit ?? "món"}`)}, {lower(giftInfo(it).when)}</>;
}

function Action({ it, asking, busy, disabled, onActivate, onEquip, onShop }: {
  it: InventoryItem; asking: boolean; busy: boolean; disabled: boolean; onActivate: () => void; onEquip: () => void; onShop: () => void;
}) {
  const words = wearWords(it.id);
  const cls = cx(ACTION, "gap-2 no-underline max-sm:col-span-2");
  if (it.kind !== "equip" && it.owned <= 0 && !it.active_until) return <button type="button" onClick={onShop} className={cls}>Đổi thêm</button>;
  if (it.id === "magnifier") return <Link href={REDFLAG_GAME_HREF} className={cls}>Vào phá án</Link>;
  if (it.kind === "equip" || (it.kind === "timed" && !it.active_until)) {
    const equip = it.kind === "equip";
    return (
      <button type="button" onClick={equip ? onEquip : onActivate} disabled={disabled} className={cx(cls, asking && ACTION_MAIN)}
        aria-label={equip ? `${it.equipped ? words.off : words.on}: ${it.title}` : undefined}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {equip ? (it.equipped ? words.off : words.on) : asking ? `Xác nhận, hiệu lực ${fmtInt(it.hours)} giờ` : "Kích hoạt"}
      </button>
    );
  }
  return null;
}

/** Đồng hồ đếm ngược tới `until`; về 0 thì gọi `onDone` một lần. */
function Countdown({ until, onDone }: { until: string; onDone: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const end = new Date(until).getTime();
    let fired = false;
    const tick = () => {
      const l = Math.max(0, end - Date.now());
      setLeft(l);
      if (l === 0 && !fired) {
        fired = true;
        done.current();
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [until]);
  return left == null ? <span className="invisible">00:00:00</span> : <span className="font-semibold text-pos">{fmtCountdown(left)}</span>;
}
