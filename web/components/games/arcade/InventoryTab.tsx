"use client";

// Tab Túi đồ của Sảnh Gieo Hạt (#103): món đã đổi bằng Giọt Sương (`inventory` của `/api/games/lobby`, server tính trạng
// thái ở `ArcadeStore.inventory`). Hai hàng lọc: trạng thái (Tất cả, Sẵn sàng dùng, Đang kích hoạt, Đã dùng hết) và nhóm
// công năng (Trợ giúp trò chơi, Tăng cường & Phân tích, Huy hiệu & Khung). Nút hành động theo loại món:
// - dùng trong trò chơi (Kính lúp): "Vào phá án" mở Thám Tử Báo Cáo Tài Chính;
// - có thời hạn (Thẻ Nhân Đôi): "Kích hoạt" hỏi lại một lần rồi gửi `{confirm: true}`, đang hiệu lực thì viền xanh ngọc
//   và đồng hồ đếm ngược tới `active_until`, hết giờ thì tải lại;
// - bị động (Khiên Bảo Vệ Chuỗi): tự dùng khi lỡ một ngày, chỉ có nhãn;
// - trang bị (Huy hiệu, Khung avatar): "Trang bị" / "Đang trang bị" (bấm lần nữa để tháo).
// Khung nút cao cố định nên đổi trạng thái không nhảy layout. docs/games.md#túi-đồ.
import { ArrowRight, Backpack, Check, Gift, Loader2, Shield, Timer, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { activateItem, equipItem } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type InventoryItem, type SeedWallet } from "@/lib/games/arcade";
import { REDFLAG_GAME_HREF } from "@/lib/market";
import { STORE_ART } from "./StoreArt";
import { DEFAULT_RARITY, RARITY } from "./storeTheme";

type Status = "all" | InventoryItem["status"];
type Group = "all" | InventoryItem["group"];
const STATUS: { id: Status; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "ready", label: "Sẵn sàng dùng" }, { id: "active", label: "Đang kích hoạt" }, { id: "depleted", label: "Đã dùng hết" },
];
const GROUPS: { id: Group; label: string }[] = [
  { id: "all", label: "Tất cả nhóm" }, { id: "game", label: "Trợ giúp trò chơi" }, { id: "boost", label: "Tăng cường & Phân tích" }, { id: "cosmetic", label: "Huy hiệu & Khung" },
];
const STATUS_CHIP: Record<InventoryItem["status"], { label: string; cls: string }> = {
  ready: { label: "Sẵn sàng", cls: "border-pos/40 bg-surface/85 text-pos" },
  active: { label: "Đang kích hoạt", cls: "border-pos bg-pos text-on-pos" },
  depleted: { label: "Đã dùng hết", cls: "border-line bg-surface/85 text-muted" },
};
/** Đơn vị số lượng còn lại theo món */
const UNIT: Record<string, string> = { magnifier: "lượt", streak_freeze: "khiên", double_seeds: "thẻ", whale_radar: "thẻ" };

/** Bộ lọc trạng thái: "Sẵn sàng dùng" gồm cả món đang hiệu lực mà vẫn còn hàng chờ trong túi. */
function matchStatus(s: Status, it: InventoryItem) {
  if (s === "all") return true;
  if (s === "ready") return it.status === "ready" || (it.status === "active" && it.kind === "timed" && it.owned > 0);
  return it.status === s;
}

export function InventoryTab({ items, onChanged, onShop }: { items: InventoryItem[]; onChanged: () => void; onShop: () => void }) {
  const [status, setStatus] = useState<Status>("all");
  const [group, setGroup] = useState<Group>("all");
  const [bag, setBag] = useState(items);
  const [seen, setSeen] = useState(items);
  if (items !== seen) {   // lobby tải lại: lấy danh sách mới
    setSeen(items);
    setBag(items);
  }
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const inGroup = useMemo(() => bag.filter((it) => group === "all" || it.group === group), [bag, group]);
  const shown = inGroup.filter((it) => matchStatus(status, it));
  const total = bag.reduce((n, it) => n + it.owned, 0);

  async function run(it: InventoryItem, fn: () => Promise<{ inventory: InventoryItem[]; wallet?: SeedWallet }>, ok: string) {
    setBusy(it.id);
    setMsg(null);
    try {
      const r = await fn();
      setBag(r.inventory);
      if (r.wallet) setSeedWallet(r.wallet);
      setMsg({ tone: "ok", text: ok });
    } catch (e) {
      setMsg({ tone: "err", text: e instanceof Error ? e.message : "Chưa thực hiện được, thử lại sau." });
    } finally {
      setBusy(null);
      setAsking(null);
    }
  }

  const activate = (it: InventoryItem) => {
    if (asking !== it.id) {
      setAsking(it.id);
      setMsg(null);
      return;
    }
    void run(it, () => activateItem(it.id), `Đã kích hoạt ${it.title}.`);
  };
  const equip = (it: InventoryItem) =>
    void run(it, () => equipItem(it.id, !it.equipped), it.equipped ? `Đã tháo ${it.title}.` : `Đã trang bị ${it.title}.`);

  return (
    <section aria-labelledby="arcade-bag" className="mx-auto flex w-full max-w-[1040px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="arcade-bag" className="m-0 inline-flex items-center gap-2 text-xl font-bold text-fg sm:text-2xl"><Backpack className="size-5 text-dew" aria-hidden />Túi đồ của tôi</h2>
          <p className="m-0 max-w-xl text-sm text-muted">Vật phẩm đã đổi bằng Giọt Sương. Chỉ có tác dụng trong mục Trò chơi, không đổi ra tiền hay gói dịch vụ.</p>
        </div>
        <p className="m-0 text-sm text-muted">Đang có <b className="font-mono text-lg text-fg tabular-nums">{fmtInt(total)}</b> vật phẩm</p>
      </header>

      <div className="flex flex-col gap-2">
        <Pills label="Lọc theo trạng thái" options={STATUS} value={status} onChange={setStatus} count={(s) => inGroup.filter((it) => matchStatus(s, it)).length} />
        <Pills label="Lọc theo nhóm công năng" options={GROUPS} value={group} onChange={setGroup} small />
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
          <Backpack className="size-8 text-faint" aria-hidden />
          <p className="m-0 max-w-md text-sm text-muted">
            {bag.length === 0 ? "Túi đồ còn trống. Đổi vật phẩm bằng Giọt Sương ở cửa hàng, món đổi được sẽ nằm ở đây."
              : status === "active" ? "Chưa có vật phẩm nào đang kích hoạt ở nhóm này."
              : status === "depleted" ? "Chưa có vật phẩm nào dùng hết ở nhóm này."
              : "Chưa có vật phẩm nào ở bộ lọc này."}
          </p>
          <button type="button" onClick={onShop}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos hover:bg-pos-hover">
            Sang cửa hàng Đổi quà<ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((it) => (
            <ItemCard key={it.id} it={it} asking={asking === it.id} busy={busy === it.id} disabled={busy !== null}
              onActivate={() => activate(it)} onEquip={() => equip(it)} onShop={onShop} onExpired={onChanged} />
          ))}
        </ul>
      )}
      <p role="status" className={cx("m-0 min-h-4 text-center text-xs", msg?.tone === "err" ? "text-neg" : msg ? "text-pos" : "text-muted")}>
        {msg?.text ?? "Khiên Bảo Vệ Chuỗi tự dùng khi bạn lỡ một ngày; Thẻ Nhân Đôi chỉ tính từ lúc bấm Kích hoạt."}
      </p>
    </section>
  );
}

function Pills<T extends string>({ label, options, value, onChange, count, small }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; count?: (v: T) => number; small?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
            className={cx("inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap transition-colors",
              small ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm",
              on ? "border-dew bg-dew-soft text-fg shadow-[0_0_16px_-6px_var(--color-dew)]" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg")}>
            {o.label}
            {count && <span className={cx("font-mono text-xs tabular-nums", on ? "text-dew" : "text-muted")}>({fmtInt(count(o.id))})</span>}
          </button>
        );
      })}
    </div>
  );
}

function ItemCard({ it, asking, busy, disabled, onActivate, onEquip, onShop, onExpired }: {
  it: InventoryItem; asking: boolean; busy: boolean; disabled: boolean;
  onActivate: () => void; onEquip: () => void; onShop: () => void; onExpired: () => void;
}) {
  const Art = STORE_ART[it.id];
  const th = RARITY[it.id] ?? DEFAULT_RARITY;
  const active = it.status === "active";
  const depleted = it.status === "depleted";
  const chip = STATUS_CHIP[it.status];
  const qty = it.kind === "equip" ? "Sở hữu vĩnh viễn"
    : `x${fmtInt(it.owned)} ${UNIT[it.id] ?? "món"}${it.used > 0 ? ` · đã dùng ${fmtInt(it.used)}` : ""}`;

  return (
    <li className={cx("group relative flex flex-col overflow-hidden rounded-2xl border bg-surface transition-all duration-300",
      active ? "border-pos shadow-[0_0_0_1px_var(--color-pos),0_0_28px_-6px_var(--color-pos)]" : th.border,
      depleted && "opacity-75")}>
      <div className={cx("relative isolate grid h-36 place-items-center overflow-hidden bg-gradient-to-br", th.wash, th.ink, depleted && "grayscale-[60%]")}>
        <span aria-hidden className={cx("absolute -z-10 size-28 rounded-full blur-2xl", th.glow, active ? "opacity-100 motion-safe:animate-pulse" : "opacity-70")} />
        {Art ? <Art className="size-24 drop-shadow-[0_10px_16px_rgba(0,0,0,0.45)]" /> : <Gift className="size-14" aria-hidden />}
        <span className={cx("absolute top-2.5 left-2.5 rounded-full border bg-surface/80 px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm", th.border, th.ink)}>{th.label}</span>
        <span className={cx("absolute top-2.5 right-2.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold", chip.cls)}>{chip.label}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="m-0 text-[15px] leading-snug font-bold text-fg">{it.title}</h3>
          <p className="m-0 font-mono text-xs font-semibold text-fg-2 tabular-nums">{qty}</p>
          <p className="m-0 text-[13px] leading-snug text-muted">{it.body}</p>
        </div>
        <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
          {/* dòng phụ cố định chiều cao: đồng hồ hiệu lực hoặc ghi chú */}
          <p className="m-0 flex h-5 items-center gap-1.5 text-xs text-muted">
            {it.kind === "timed" && active && it.active_until
              ? <><Timer className="size-3.5 text-pos" aria-hidden /><Countdown until={it.active_until} onDone={onExpired} /></>
              : it.kind === "timed" && it.hours ? <>Hiệu lực {fmtInt(it.hours >= 48 ? it.hours / 24 : it.hours)} {it.hours >= 48 ? "ngày" : "giờ"} mỗi lần kích hoạt</>
              : it.kind === "equip" ? (it.equipped ? "Đang hiện trên bảng xếp hạng" : "Đang ẩn khỏi bảng xếp hạng")
              : it.kind === "passive" ? "Không cần bấm"
              : it.id === "magnifier" ? "Không bị trừ điểm vụ án" : null}
          </p>
          <Action it={it} asking={asking} busy={busy} disabled={disabled} onActivate={onActivate} onEquip={onEquip} onShop={onShop} />
        </div>
      </div>
    </li>
  );
}

const BTN = "relative inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold";

function Action({ it, asking, busy, disabled, onActivate, onEquip, onShop }: {
  it: InventoryItem; asking: boolean; busy: boolean; disabled: boolean; onActivate: () => void; onEquip: () => void; onShop: () => void;
}) {
  const shop = (
    <button type="button" onClick={onShop} className={cx(BTN, "cursor-pointer border border-line-strong text-fg hover:border-muted")}>
      <Gift className="size-4" aria-hidden />Đổi thêm ở cửa hàng
    </button>
  );
  if (it.kind === "consumable") {
    if (it.owned <= 0) return shop;
    if (it.id === "magnifier") {
      return (
        <Link href={REDFLAG_GAME_HREF} className={cx(BTN, "bg-pos text-on-pos no-underline hover:bg-pos-hover")}>
          Vào phá án<ArrowRight className="size-4" aria-hidden />
        </Link>
      );
    }
    return <span className={cx(BTN, "bg-sunken text-muted")}>Dùng trong trò chơi</span>;
  }
  if (it.kind === "passive") {
    if (it.owned <= 0) return shop;
    return (
      <span className={cx(BTN, "border border-pos/40 bg-pos-soft text-pos")}>
        <Shield className="size-4" aria-hidden />Tự động kích hoạt khi lỡ ngày
      </span>
    );
  }
  if (it.kind === "equip") {
    if (it.owned <= 0) return shop;
    return (
      <button type="button" onClick={onEquip} disabled={disabled} aria-pressed={!!it.equipped}
        title={it.equipped ? "Bấm để tháo" : undefined}
        className={cx(BTN, "cursor-pointer transition-colors disabled:cursor-progress disabled:opacity-60",
          it.equipped ? "border border-pos/50 bg-pos-soft text-pos hover:border-pos" : "bg-pos text-on-pos hover:bg-pos-hover")}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : it.equipped ? <Check className="size-4" aria-hidden /> : null}
        {it.equipped ? "Đang trang bị" : "Trang bị"}
      </button>
    );
  }
  // timed
  if (it.status === "active") {
    return (
      <span className={cx(BTN, "border border-pos bg-pos-soft text-pos")}>
        <Zap className="size-4" aria-hidden />Đang hiệu lực{it.owned > 0 && <span className="font-mono text-xs font-normal tabular-nums"> · còn {fmtInt(it.owned)} thẻ chờ</span>}
      </span>
    );
  }
  if (it.owned <= 0) return shop;
  return (
    <button type="button" onClick={onActivate} disabled={disabled}
      className={cx(BTN, "cursor-pointer bg-pos text-on-pos hover:bg-pos-hover disabled:cursor-progress disabled:opacity-60",
        asking && "ring-2 ring-pos/40 ring-offset-2 ring-offset-surface")}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Zap className="size-4" aria-hidden />}
      {asking ? `Xác nhận kích hoạt ${fmtInt(it.hours ?? 0)} giờ` : "Kích hoạt"}
    </button>
  );
}

/** Đồng hồ đếm ngược tới `until` (giờ:phút:giây, quá 1 ngày thì kèm số ngày); về 0 thì gọi `onDone` một lần. */
function Countdown({ until, onDone }: { until: string; onDone: () => void }) {
  const end = useMemo(() => new Date(until).getTime(), [until]);
  const [left, setLeft] = useState<number | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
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
  }, [end]);
  if (left == null) return <span className="invisible font-mono tabular-nums">Còn 00:00:00</span>;
  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86_400);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hms = `${pad(Math.floor((s % 86_400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return <span className="font-mono font-semibold text-pos tabular-nums">Còn {d > 0 ? `${fmtInt(d)} ngày ` : ""}{hms}</span>;
}
