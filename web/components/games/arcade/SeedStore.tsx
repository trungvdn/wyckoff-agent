"use client";

// Cửa hàng đổi Hạt Mầm (#103, Sảnh Gieo Hạt): vật phẩm chỉ có tác dụng trong trò chơi, không đổi ra gói hay tiền
// (docs/journey.md). Bấm Đổi lần đầu chỉ hỏi lại, lần hai mới gửi `{confirm: true}`. Món "Sắp có" chưa đổi được.
import { BadgeCheck, BookOpen, Loader2, Search, Sprout, Store, Ticket, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { buyStoreItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type StoreItem } from "@/lib/games/arcade";

const ICON: Record<string, LucideIcon> = { magnifier: Search, vip_ticket: Ticket, founder_badge: BadgeCheck, case_study: BookOpen };

export function SeedStore({ items, balance, onChanged }: { items: StoreItem[]; balance: number; onChanged: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const buy = async (it: StoreItem) => {
    if (asking !== it.id) {
      setAsking(it.id);
      setMsg(null);
      return;
    }
    setBusy(true);
    try {
      const r = await buyStoreItem(it.id);
      setSeedWallet(r.wallet);
      setMsg({ tone: "ok", text: `Đã đổi ${it.title}. Còn ${fmtInt(r.wallet.balance)} Hạt Mầm.` });
      onChanged();
    } catch (e) {
      setMsg({ tone: "err", text: e instanceof Error ? e.message : "Chưa đổi được, thử lại sau." });
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <section aria-labelledby="arcade-store" className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 id="arcade-store" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg"><Store className="size-4 text-medal-gold" aria-hidden />Đổi quà Hạt Mầm</h2>
        <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-pos tabular-nums"><Sprout className="size-4" aria-hidden />{fmtInt(balance)}</span>
      </header>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 lg:grid lg:grid-cols-2">
        {items.map((it) => {
          const Icon = ICON[it.id] ?? Sprout;
          const owned = it.once && it.owned > 0;
          const short = balance < it.price;
          const disabled = it.soon || owned || short || busy;
          const label = it.soon ? "Sắp có" : owned ? "Đã có" : asking === it.id ? "Chắc chắn?" : short ? `Thiếu ${fmtInt(Math.ceil(it.price - balance))}` : `Đổi ${fmtInt(it.price)}`;
          return (
            <li key={it.id} className={cx("flex items-center gap-3 rounded-xl border border-line bg-raised px-3 py-2.5", it.soon && "opacity-70")}>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-medal-gold/15 text-medal-gold"><Icon className="size-4" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[13px] leading-snug font-semibold text-fg">{it.title}</p>
                <p className="m-0 text-xs leading-snug text-muted">
                  {it.body}
                  {!it.once && it.owned > 0 && <> · Trong kho: <b className="font-mono text-fg-2 tabular-nums">{fmtInt(it.owned)}</b></>}
                </p>
              </div>
              <Button variant={asking === it.id ? "primary" : "ghost"} onClick={() => buy(it)} disabled={disabled}
                title={short && !it.soon && !owned ? `Cần ${fmtInt(it.price)} Hạt Mầm` : undefined}
                className="inline-flex h-10 w-[7.5rem] shrink-0 items-center justify-center gap-1 px-3 text-[13px]">
                {busy && asking === it.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : !it.soon && !owned && <Sprout className="size-3.5" aria-hidden />}
                {label}
              </Button>
            </li>
          );
        })}
      </ul>
      <p role="status" className={cx("m-0 min-h-4 text-xs", msg?.tone === "err" ? "text-neg" : msg ? "text-pos" : "text-muted")}>
        {msg?.text ?? "Vật phẩm chỉ dùng trong mục Trò chơi; Hạt Mầm không đổi ra tiền hay gói dịch vụ."}
      </p>
    </section>
  );
}
