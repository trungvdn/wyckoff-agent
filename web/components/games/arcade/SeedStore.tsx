"use client";

// Cửa hàng đổi Hạt Mầm (#103, Sảnh Gieo Hạt): vật phẩm chỉ có tác dụng trong trò chơi, không đổi ra gói hay tiền
// (docs/journey.md). Bấm Đổi lần đầu chỉ hỏi lại, lần hai mới gửi `{confirm: true}`. Món "Sắp có" chưa đổi được.
import { Check, Clock, Gift, Loader2, Lock, Sparkles, Sprout, Store } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { buyStoreItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type StoreItem } from "@/lib/games/arcade";
import { STORE_ART } from "./StoreArt";

// Độ hiếm vật phẩm (Item Rarity): Common (tiện ích, xanh ngọc), Epic (tím, xanh lơ), Legendary (vàng). Class viết đủ để Tailwind quét.
type Rarity = { label: string; wash: string; glow: string; ink: string; border: string; hover: string; bar: string };
const RARITY: Record<string, Rarity> = {
  magnifier: { label: "Tiện ích", wash: "from-pos/25 via-pos/8 to-surface", glow: "bg-pos/45", ink: "text-pos", border: "border-pos/30", hover: "hover:border-pos hover:shadow-[0_0_28px_-6px_var(--color-pos)]", bar: "bg-pos" },
  vip_ticket: { label: "Epic", wash: "from-ceiling/30 via-ceiling/10 to-surface", glow: "bg-ceiling/45", ink: "text-ceiling", border: "border-ceiling/35", hover: "hover:border-ceiling hover:shadow-[0_0_28px_-6px_var(--color-ceiling)]", bar: "bg-ceiling" },
  case_study: { label: "Epic", wash: "from-floor/30 via-ceiling/10 to-surface", glow: "bg-floor/45", ink: "text-floor", border: "border-floor/35", hover: "hover:border-floor hover:shadow-[0_0_28px_-6px_var(--color-floor)]", bar: "bg-floor" },
  founder_badge: { label: "Huyền thoại", wash: "from-medal-gold/35 via-medal-gold/10 to-surface", glow: "bg-medal-gold/50", ink: "text-medal-gold", border: "border-medal-gold/40", hover: "hover:border-medal-gold hover:shadow-[0_0_32px_-6px_var(--color-medal-gold)]", bar: "bg-medal-gold" },
};
const DEFAULT_RARITY = RARITY.magnifier;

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
    <section aria-labelledby="arcade-store" className="mx-auto flex w-full max-w-[1040px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div className="flex flex-col gap-1">
          <h2 id="arcade-store" className="m-0 inline-flex items-center gap-2 text-xl font-bold text-fg sm:text-2xl"><Store className="size-5 text-medal-gold" aria-hidden />Đổi quà Hạt Mầm</h2>
          <p className="m-0 text-sm text-muted">Vật phẩm chỉ dùng trong mục Trò chơi.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pr-4 pl-2">
          <span className="grid size-7 place-items-center rounded-full bg-pos/15 text-pos"><Sprout className="size-4" aria-hidden /></span>
          <span className="flex flex-col leading-tight">
            <span className="text-[11px] text-muted">Số dư</span>
            <span className="font-mono text-sm font-bold text-pos tabular-nums">{fmtInt(balance)} Hạt Mầm</span>
          </span>
        </div>
      </header>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => {
          const Art = STORE_ART[it.id];
          const th = RARITY[it.id] ?? DEFAULT_RARITY;
          const owned = it.once && it.owned > 0;
          const short = balance < it.price;
          const disabled = it.soon || owned || short || busy;
          const canBuy = !disabled;
          const label = it.soon ? "Sắp có" : owned ? "Đã có" : asking === it.id ? "Xác nhận đổi" : short ? `Thiếu ${fmtInt(Math.ceil(it.price - balance))}` : "Đổi quà";
          const pct = Math.min(100, Math.round((Math.max(0, balance) / it.price) * 100));
          return (
            <li key={it.id} className={cx("group relative flex flex-col overflow-hidden rounded-2xl border bg-surface transition-all duration-300 hover:-translate-y-1",
              asking === it.id ? "border-pos shadow-[0_0_24px_-6px_var(--color-pos)]" : th.border, !it.soon && th.hover)}>
              <div className={cx("relative isolate grid h-44 place-items-center overflow-hidden bg-gradient-to-br", th.wash, th.ink)}>
                {/* họa tiết chấm, vầng sáng và tia lấp lánh: chỉ trang trí */}
                <span aria-hidden className="absolute inset-0 -z-10 opacity-25 [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:16px_16px] [mask-image:radial-gradient(circle_at_center,black,transparent_75%)]" />
                <span aria-hidden className={cx("absolute -z-10 size-32 rounded-full blur-2xl transition-opacity duration-300 group-hover:opacity-100", th.glow, "opacity-80")} />
                <Sparkles aria-hidden className="absolute top-4 right-5 size-4 opacity-80" />
                <Sparkles aria-hidden className="absolute bottom-5 left-6 size-3 opacity-60" />
                <div className="motion-safe:animate-store-float">
                  <div className="transition-transform duration-300 [transform-style:preserve-3d] group-hover:[transform:perspective(600px)_rotateX(6deg)_rotateY(-9deg)_scale(1.08)]">
                    {Art ? <Art className="size-28 drop-shadow-[0_10px_16px_rgba(0,0,0,0.45)]" /> : <Gift className="size-16" aria-hidden />}
                  </div>
                </div>
                <span className={cx("absolute top-2.5 left-2.5 z-10 rounded-full border bg-surface/80 px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm", th.border, th.ink)}>{th.label}</span>
                {owned && <span className="absolute top-2.5 right-2.5 rounded-full bg-pos-soft px-2 py-0.5 text-[11px] font-semibold text-pos">Đã sở hữu</span>}
                {!it.once && it.owned > 0 && <span className="absolute top-2.5 right-2.5 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] text-fg-2">Trong kho: <b className="font-mono tabular-nums">{fmtInt(it.owned)}</b></span>}
                {it.soon && (
                  <div className="absolute inset-0 grid place-items-center bg-surface/20 backdrop-blur-[1.5px]">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/85 px-3 py-1 text-xs font-semibold text-fg-2 shadow-lg">
                      <Sparkles className="size-3.5 text-medal-gold" aria-hidden />Sắp có
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex flex-col gap-1">
                  <h3 className="m-0 text-[15px] leading-snug font-bold text-fg">{it.title}</h3>
                  <p className="m-0 text-[13px] leading-snug text-muted">{it.body}</p>
                </div>
                <div className="mt-auto flex flex-col gap-2.5 border-t border-line pt-3">
                  <p className="m-0 inline-flex items-center gap-1 font-mono text-base font-bold text-pos tabular-nums">
                    <Sprout className="size-4" aria-hidden />{fmtInt(it.price)}
                    {it.qty > 1 && <span className="font-sans text-xs font-normal text-muted">/ {fmtInt(it.qty)} món</span>}
                  </p>
                  {/* Thanh tiến độ: chỉ khi chưa đủ Hạt Mầm; giữ chỗ (invisible) để các nút thẳng hàng */}
                  <div className={cx("flex flex-col gap-1", !(short && !it.soon && !owned) && "invisible")} aria-hidden={!(short && !it.soon && !owned)}>
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted tabular-nums">
                      <span>{fmtInt(balance)} / {fmtInt(it.price)}</span><span>{fmtInt(pct)}%</span>
                    </div>
                    <div role="progressbar" aria-label={`Tiến độ Hạt Mầm cho ${it.title}`} aria-valuemin={0} aria-valuemax={it.price} aria-valuenow={Math.min(balance, it.price)} className="h-1.5 overflow-hidden rounded-full bg-sunken">
                      <div className={cx("h-full rounded-full transition-[width] duration-500", th.bar)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <Button variant={disabled && !(busy && asking === it.id) ? "ghost" : "primary"} onClick={() => buy(it)} disabled={disabled}
                    title={short && !it.soon && !owned ? `Cần ${fmtInt(it.price)} Hạt Mầm` : undefined}
                    className={cx("relative inline-flex h-10 w-full items-center justify-center gap-2 overflow-hidden px-3 text-sm font-semibold",
                      asking === it.id && "ring-2 ring-pos/40 ring-offset-2 ring-offset-surface")}>
                    {canBuy && asking !== it.id && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent motion-safe:animate-store-sheen" />}
                    {busy && asking === it.id ? <Loader2 className="size-4 animate-spin" aria-hidden />
                      : it.soon ? <Clock className="size-4" aria-hidden />
                      : owned ? <Check className="size-4" aria-hidden />
                      : short ? <Lock className="size-4" aria-hidden />
                      : asking === it.id ? <Check className="size-4" aria-hidden /> : <Gift className="size-4" aria-hidden />}
                    {label}
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p role="status" className={cx("m-0 min-h-4 text-center text-xs", msg?.tone === "err" ? "text-neg" : msg ? "text-pos" : "text-muted")}>
        {msg?.text ?? "Hạt Mầm không đổi ra tiền hay gói dịch vụ."}
      </p>
    </section>
  );
}
