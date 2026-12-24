"use client";

// Hàng tab của Sảnh Gieo Hạt (#103): 5 tab gạch chân, vạch của tab đang chọn trượt theo bằng `layoutId` của framer-motion, bên phải là ví
// (Hạt Mầm là điểm đến của hạt bay khi nhận thưởng, Giọt Sương, chuỗi ngày). Đúng mẫu tablist: `role="tab"`, `aria-selected`, `aria-controls`;
// mũi tên trái phải, Home, End chuyển tab. Hàng cuộn ngang ở màn hẹp, ví xuống dòng dưới; từ 1280px ghim dưới menu (104px) khi cuộn.
import { motion } from "framer-motion";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import type { SeedWallet } from "@/lib/games/arcade";
import { useCountTo } from "@/lib/games/useCountUp";
import { WALLET_TARGET_ID } from "./CoinFlight";
import { DEW_HINT, SEED_HINT } from "./DewIcon";

/** `badge`: số quà chưa nhận hoặc số món đang có; `badgeLabel` cho trình đọc màn hình */
export type SubNavTab<K extends string> = { key: K; label: string; badge?: number; badgeTone?: "gift" | "count"; badgeLabel?: string };

export function GameSubNav<K extends string>({ tabs, active, onChange, idPrefix, label, wallet, failed }: {
  tabs: SubNavTab<K>[];
  active: K;
  onChange: (key: K) => void;
  /** Tiền tố `id` của tab và panel: tab `${idPrefix}-tab-${key}`, panel `${idPrefix}-panel-${key}` */
  idPrefix: string;
  label: string;
  wallet: SeedWallet | null;
  /** Tải lỗi: ví hiện — thay cho khung chờ */
  failed: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);

  // Màn hẹp: cuộn ngang để thấy tab đang chọn (mở thẳng `?muc=tui-do`), không cuộn dọc trang
  useEffect(() => {
    const row = list.current, tab = row?.querySelector<HTMLElement>("[aria-selected=true]");
    if (row && tab) row.scrollLeft += tab.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - tab.offsetWidth) / 2;
  }, [active]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.key === active);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    onChange(t.key);
    list.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${t.key}`)?.focus();
  };

  return (
    <div className="z-20 -mx-4 -mt-5 border-b border-line bg-surface sm:-mx-6 sm:-mt-6 xl:sticky xl:top-26">
      <div className="mx-auto flex max-w-[1440px] flex-col justify-between lg:flex-row lg:gap-6 lg:px-6">
        <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey} className="flex min-w-0 gap-5.5 overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 lg:gap-6.5 lg:px-0">
          {tabs.map((t) => {
            const on = t.key === active;
            return (
              <button key={t.key} type="button" role="tab" id={`${idPrefix}-tab-${t.key}`} aria-controls={`${idPrefix}-panel-${t.key}`}
                aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.key)}
                className={cx("relative inline-flex h-13 shrink-0 cursor-pointer items-center gap-1.5 text-[15px] whitespace-nowrap transition-colors focus-visible:-outline-offset-2",
                  on ? "font-semibold text-fg" : "font-medium text-muted hover:text-fg")}>
                {t.label}
                {!!t.badge && (
                  <span aria-label={t.badgeLabel ?? `${fmtInt(t.badge)} quà chưa nhận`}
                    className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums", t.badgeTone === "count" ? "bg-raised text-fg-2" : "bg-pos text-on-pos")}>{fmtInt(t.badge)}</span>
                )}
                {on && <motion.span layoutId={`${idPrefix}-line`} aria-hidden transition={{ type: "spring", stiffness: 520, damping: 42 }} className="absolute inset-x-0 bottom-0 h-0.5 bg-pos" />}
              </button>
            );
          })}
        </div>
        <WalletBar wallet={wallet} failed={failed} />
      </div>
    </div>
  );
}

function WalletBar({ wallet, failed }: { wallet: SeedWallet | null; failed: boolean }) {
  const cells = [
    { label: "Hạt Mầm", hint: SEED_HINT, tone: "text-pos", value: wallet?.balance, id: WALLET_TARGET_ID },
    { label: "Giọt Sương", hint: DEW_HINT, tone: "text-dew", value: wallet?.dew },
    { label: "Chuỗi ngày", hint: "Số ngày liên tiếp có chơi hoặc gieo phiếu dự đoán.", tone: "text-fg", value: wallet?.streak },
  ];
  return (
    <dl className="m-0 flex shrink-0 items-center justify-between gap-5 border-line px-4 py-2 text-[13px] text-muted tabular-nums max-lg:border-t sm:px-6 lg:gap-6 lg:p-0">
      {cells.map((c) => (
        <div key={c.label} id={c.id} title={c.hint} className="flex items-baseline gap-1.5">
          <dt>{c.label}</dt>
          <dd className={cx("m-0 text-base font-bold", c.tone)}>{c.value == null ? failed ? "—" : <Skeleton className="inline-block h-4 w-8 align-middle" /> : <Counted value={c.value} />}</dd>
        </div>
      ))}
    </dl>
  );
}

function Counted({ value }: { value: number }) {
  return <>{fmtInt(Math.round(useCountTo(value, 900)))}</>;
}
