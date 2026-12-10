"use client";

// Cửa hàng đổi quà bằng Giọt Sương (#103, Sảnh Gieo Hạt): vật phẩm chỉ có tác dụng trong trò chơi, không đổi ra gói hay
// tiền (docs/journey.md). Giá bằng Giọt Sương, số dư khả dụng nổi bật ở đầu tab; đổi quà không trừ Hạt Mầm. Bấm Đổi lần
// đầu chỉ hỏi lại, lần hai mới gửi `{confirm: true}`. Món "Sắp có" chưa đổi được.
// Thanh lọc theo nhóm (Tất cả, Có thể đổi ngay, Tiện ích, Epic & Huyền thoại) trên lưới 4x2 cố định; món đã đổi nằm ở
// tab Túi đồ (`InventoryTab`).
import { Check, Clock, Gift, Loader2, Lock, Sparkles, Store } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { buyStoreItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type StoreItem } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";
import { DEW_HINT, DewIcon } from "./DewIcon";
import { STORE_ART } from "./StoreArt";
import { DEFAULT_RARITY, RARITY } from "./storeTheme";


type Filter = "all" | "ready" | "utility" | "rare";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "ready", label: "Có thể đổi ngay" }, { id: "utility", label: "Tiện ích" }, { id: "rare", label: "Epic & Huyền thoại" },
];
const EMPTY_FILTER: Record<Filter, string> = {
  all: "Cửa hàng chưa có vật phẩm.",
  ready: "Chưa có món nào đổi được ngay. Vượt Thử thách Thực chiến để nhận thêm Giọt Sương.",
  utility: "Chưa có món Tiện ích.",
  rare: "Chưa có món Epic hay Huyền thoại.",
};

const canRedeem = (it: StoreItem, dew: number) => !it.soon && !(it.once && it.owned > 0) && dew >= it.price;
const tierOf = (it: StoreItem) => (RARITY[it.id] ?? DEFAULT_RARITY).tier;
function matches(f: Filter, it: StoreItem, dew: number) {
  if (f === "ready") return canRedeem(it, dew);
  if (f === "utility") return tierOf(it) === "utility";
  if (f === "rare") return tierOf(it) !== "utility";
  return true;
}

export function SeedStore({ items, dew, dewTotal, onChanged }: { items: StoreItem[]; dew: number; dewTotal: number; onChanged: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const shown = useMemo(() => items.filter((it) => matches(filter, it, dew)), [items, filter, dew]);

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
      setMsg({ tone: "ok", text: `Đã đổi ${it.title}, vật phẩm đã vào tab Túi đồ. Còn ${fmtInt(r.wallet.dew)} Giọt Sương.` });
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
      <header className="flex flex-wrap items-stretch justify-between gap-4 border-b border-line pb-4">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <h2 id="arcade-store" className="m-0 inline-flex items-center gap-2 text-xl font-bold text-fg sm:text-2xl"><Store className="size-5 text-dew" aria-hidden />Đổi quà bằng Giọt Sương</h2>
          <p className="m-0 max-w-xl text-sm text-muted">{DEW_HINT} Vật phẩm chỉ dùng trong mục Trò chơi; đổi quà không trừ Hạt Mầm nên cấp bậc của bạn giữ nguyên.</p>
        </div>
        {/* Số dư khả dụng nổi bật: khung sang, giọt pha lê lớn, vệt sáng lướt chéo */}
        <div className="dew-frame relative flex min-w-56 items-center gap-3 overflow-hidden rounded-2xl py-3 pr-6 pl-4" role="group" aria-label={`Giọt Sương khả dụng: ${fmtInt(dew)}`}>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-linear-to-r from-transparent via-white/30 to-transparent motion-safe:animate-dew-glint" />
          <span aria-hidden className="grid size-12 place-items-center rounded-xl bg-dew-soft"><DewIcon className="size-9 drop-shadow-[0_0_8px_var(--color-dew)]" /></span>
          <span className="relative flex flex-col leading-tight">
            <span className="text-xs font-semibold tracking-wide text-muted uppercase">Giọt Sương khả dụng</span>
            <span className="font-mono text-[28px] font-black text-dew tabular-nums drop-shadow-[0_0_10px_color-mix(in_srgb,var(--color-dew)_50%,transparent)]">{fmtInt(dew)}</span>
            <span className="text-[11px] text-muted tabular-nums">Đã nhận tổng cộng {fmtInt(dewTotal)}</span>
          </span>
        </div>
      </header>
      {/* Chưa có Giọt Sương: nói rõ cách kiếm, không để tab chỉ toàn nút khóa */}
      {dewTotal === 0 && (
        <p role="note" className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dew/30 bg-dew-soft px-4 py-3 text-sm text-fg-2">
          <DewIcon className="size-4" />
          Bạn chưa có Giọt Sương. Vượt một Thử thách Thực chiến (Bản Lĩnh Vào Lệnh, Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng) để nhận 1 đến 3 Giọt Sương mỗi ván.
          <Link href={GAMES_HREF} className="font-semibold text-dew underline decoration-dotted underline-offset-[3px]">Tới Sảnh chơi</Link>
        </p>
      )}
      {/* Lọc nhanh theo nhóm; số trong ngoặc tính từ số dư hiện tại */}
      <div role="group" aria-label="Lọc vật phẩm" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((f) => {
          const on = filter === f.id;
          const n = items.filter((it) => matches(f.id, it, dew)).length;
          return (
            <button key={f.id} type="button" aria-pressed={on} onClick={() => setFilter(f.id)}
              className={cx("inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
                on ? "border-dew bg-dew-soft text-fg shadow-[0_0_16px_-6px_var(--color-dew)]" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg")}>
              {f.label}<span className={cx("font-mono text-xs tabular-nums", on ? "text-dew" : "text-muted")}>({fmtInt(n)})</span>
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="m-0 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{EMPTY_FILTER[filter]}</p>}
      <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((it) => {
          const Art = STORE_ART[it.id];
          const th = RARITY[it.id] ?? DEFAULT_RARITY;
          const owned = it.once && it.owned > 0;
          const short = dew < it.price;
          const disabled = it.soon || owned || short || busy;
          const canBuy = !disabled;
          const label = it.soon ? "Sắp có" : owned ? "Đã có" : asking === it.id ? "Xác nhận đổi" : short ? `Thiếu ${fmtInt(Math.ceil(it.price - dew))} Giọt Sương` : "Đổi quà";
          const pct = Math.min(100, Math.round((Math.max(0, dew) / it.price) * 100));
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
                  <p className="m-0 inline-flex items-center gap-1.5 font-mono text-lg font-black text-dew tabular-nums" aria-label={`Giá ${fmtInt(it.price)} Giọt Sương`}>
                    <DewIcon className="size-[18px] drop-shadow-[0_0_5px_var(--color-dew)]" />{fmtInt(it.price)}
                    {it.qty > 1 && <span className="font-sans text-xs font-normal text-muted">/ {fmtInt(it.qty)} món</span>}
                  </p>
                  {/* Thanh tiến độ: chỉ khi chưa đủ Giọt Sương; giữ chỗ (invisible) để các nút thẳng hàng */}
                  <div className={cx("flex flex-col gap-1", !(short && !it.soon && !owned) && "invisible")} aria-hidden={!(short && !it.soon && !owned)}>
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted tabular-nums">
                      <span>{fmtInt(dew)} / {fmtInt(it.price)}</span><span>{fmtInt(pct)}%</span>
                    </div>
                    <div role="progressbar" aria-label={`Tiến độ Giọt Sương cho ${it.title}`} aria-valuemin={0} aria-valuemax={it.price} aria-valuenow={Math.min(dew, it.price)} className="h-1.5 overflow-hidden rounded-full bg-sunken">
                      <div className={cx("h-full rounded-full transition-[width] duration-500", th.bar)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <Button variant={disabled && !(busy && asking === it.id) ? "ghost" : "primary"} onClick={() => buy(it)} disabled={disabled}
                    title={short && !it.soon && !owned ? `Cần ${fmtInt(it.price)} Giọt Sương` : undefined}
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
        {msg?.text ?? "Giọt Sương không đổi ra tiền hay gói dịch vụ."}
      </p>
    </section>
  );
}
