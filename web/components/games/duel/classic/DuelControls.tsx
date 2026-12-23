"use client";

// Bàn lệnh của Đấu Trường Nến Mù (#103), cùng kiểu bảng quyết định với Thám Tử Báo Cáo Tài Chính: tiêu đề in hoa, ô vị thế
// (tiền mặt hoặc đang giữ, lãi lỗ tạm tính), hai nút lớn có ô phím B / S, chấm và số lượt còn lại, dòng hậu quả của lệnh
// nếu bấm ngay (khối lượng, tiền trả / nhận sau phí thuế, cùng công thức `buyAll` / `sellAll`), dòng phản hồi lệnh vừa
// khớp hoặc vì sao không đặt được. Mọi dòng động nằm trong slot cố định chiều cao để hai nút không nhảy. Điện thoại: dính
// ở đáy màn. Nhật ký trận (`DuelLog`) nằm dưới bàn lệnh ở màn rộng.
import { ArrowDownRight, ArrowUpRight, Wallet, Zap } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import { round2 } from "@/lib/games/duel";
import type { ClassicRules, DuelFill } from "@/lib/games/duelClassic";

export type DuelNotice = { key: number; text: string; tone: "pos" | "neg" | "muted" };

export function DuelControls({ rules, entry, holdPct, cash, buys, sells, canBuy, canSell, onBuy, onSell, buyPreview, sellPreview, locked, notice }: {
  rules: ClassicRules;
  /** Lệnh Mua của vị thế đang giữ; null khi toàn tiền mặt */
  entry: DuelFill | null;
  /** Lãi lỗ tạm tính của vị thế đang giữ, % so với tiền bỏ ra */
  holdPct: number | null;
  cash: number;
  buys: number;
  sells: number;
  canBuy: boolean;
  canSell: boolean;
  onBuy: () => void;
  onSell: () => void;
  /** Mua ngay ở giá đóng cửa nến đang hiện: khối lượng và tiền trả (gồm phí); null khi không mua được */
  buyPreview: { qty: number; cost: number } | null;
  /** Bán ngay: khối lượng và tiền nhận (đã trừ phí, thuế) */
  sellPreview: { qty: number; receive: number } | null;
  /** Lý do cả hai nút đang khóa (đếm ngược, tạm dừng, hết giờ); null khi đang giao dịch được */
  locked: string | null;
  notice: DuelNotice | null;
}) {
  const p = holdPct == null ? null : round2(holdPct);
  const buysLeft = rules.maxBuys - buys;
  const sellsLeft = rules.maxSells - sells;
  const buyHint = locked ?? (entry ? "Đang giữ cổ phiếu: bán trước rồi mới mua lại"
    : buysLeft <= 0 ? `Đã dùng hết ${rules.maxBuys} lượt Mua`
      : buyPreview ? `${buysLeft === 1 ? "Lượt cuối · " : ""}≈ ${fmtInt(buyPreview.qty)} cp, trả ${fmtMoney(buyPreview.cost)}`
        : "Không đủ tiền cho một lô 100 cp");
  const sellHint = locked ?? (!entry ? "Chưa có cổ phiếu để bán"
    : sellsLeft <= 0 ? `Hết ${rules.maxSells} lượt Bán: giữ tới khi tự tất toán`
      : sellPreview ? `${sellsLeft === 1 ? "Lượt cuối · " : ""}${fmtInt(sellPreview.qty)} cp, nhận ≈ ${fmtMoney(sellPreview.receive)}`
        : "Bán toàn bộ vị thế");
  return (
    <section
      aria-labelledby="duel-orders"
      className={cx(
        "sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-line bg-bg/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur",
        "sm:game-card sm:static sm:mx-0 sm:gap-3 sm:overflow-hidden sm:rounded-xl sm:border sm:border-transparent sm:p-4 sm:backdrop-blur-none",
      )}
    >
      {/* Ánh sáng chớp khi lệnh khớp (xanh) hoặc bị từ chối (đỏ); mỗi lệnh một lần nhờ key */}
      {notice && notice.tone !== "muted" && (
        <span key={notice.key} aria-hidden className={cx("pointer-events-none absolute inset-0 z-0 motion-reduce:hidden", notice.tone === "pos" ? "animate-game-flash-pos" : "animate-game-flash-neg")} />
      )}
      <div>
        <h2 id="duel-orders" className="m-0 text-sm font-black tracking-wide text-fg uppercase max-sm:sr-only">Buồng lái ra lệnh</h2>
        <p className="m-0 mt-0.5 hidden text-xs text-muted sm:block">Phím tắt B/1 mua, S/2 bán · khớp ở giá đóng cửa nến đang hiện · phí {fmtWeight(rules.feePct)} mỗi chiều, thuế bán {fmtWeight(rules.sellTaxPct)}</p>
      </div>

      {/* Slot cố định: đổi trạng thái vị thế không đẩy hai nút */}
      <div className="relative flex min-h-16 items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2">
        <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", entry ? "bg-pos/15 text-pos" : "bg-sunken text-muted")}>
          <Wallet className="size-5" aria-hidden />
        </span>
        {entry ? (
          <>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="m-0 truncate text-[13px] font-semibold text-fg">Đang giữ</p>
              <p className="m-0 truncate text-xs text-muted tabular-nums">{fmtInt(entry.qty)} cp · giá mua {fmtBoardPrice(entry.price)}</p>
            </div>
            <div className="shrink-0 text-right leading-tight">
              <p className={cx("m-0 font-mono text-2xl font-black tabular-nums", pnlTone(p))}>{fmtPct2(p)}</p>
              <p className="m-0 text-[11px] text-muted">lãi lỗ tạm tính</p>
            </div>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="m-0 text-[13px] font-semibold whitespace-nowrap text-fg">100% tiền mặt</p>
            </div>
            <p className="m-0 shrink-0 font-mono text-base font-black text-fg tabular-nums sm:text-lg">{fmtMoney(cash)}</p>
          </>
        )}
      </div>

      <div className="relative grid grid-cols-2 gap-3 pb-1 sm:grid-cols-1">
        <OrderButton side="buy" label="MUA ALL-IN" hotkey="B" left={buysLeft} max={rules.maxBuys} enabled={canBuy} onClick={onBuy} hint={buyHint} />
        <OrderButton side="sell" label="BÁN HẾT" hotkey="S" left={sellsLeft} max={rules.maxSells} enabled={canSell} onClick={onSell} hint={sellHint} />
      </div>

      <p
        role="status" aria-live="polite"
        className={cx("m-0 flex min-h-5 items-center text-xs font-semibold",
          notice?.tone === "pos" ? "text-pos" : notice?.tone === "neg" ? "text-neg" : "text-muted")}
      >
        {notice
          ? <span key={notice.key} className="animate-game-rise truncate">{notice.text}</span>
          : <span className="truncate font-normal text-faint">Phím tắt: B hoặc 1 mua, S hoặc 2 bán, P tạm dừng</span>}
      </p>
    </section>
  );
}

function OrderButton({ side, label, hotkey, left, max, enabled, hint, onClick }: {
  side: "buy" | "sell"; label: string; hotkey: string; left: number; max: number; enabled: boolean; hint: string; onClick: () => void;
}) {
  const buy = side === "buy";
  const Icon = buy ? ArrowUpRight : ArrowDownRight;
  return (
    <button
      type="button" onClick={onClick} disabled={!enabled} aria-keyshortcuts={hotkey}
      aria-label={`${label} (phím ${hotkey}), còn ${left} trên ${max} lượt. ${hint}`}
      className={cx(
        "group relative flex h-[68px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left transition-[background-color,opacity,transform,box-shadow] duration-100 sm:gap-3",
        "border-t border-white/25 shadow-[0_5px_0_var(--color-game-shadow)] enabled:hover:-translate-y-px enabled:active:translate-y-[4px] enabled:active:shadow-[0_1px_0_var(--color-game-shadow)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none motion-reduce:transition-none",
        buy ? "bg-pos text-on-pos enabled:hover:bg-pos-hover" : "bg-neg text-on-neg enabled:hover:opacity-90",
      )}
    >
      <span className="hidden size-9 shrink-0 place-items-center rounded-md border-b-2 border-black/30 bg-bg/25 font-mono text-sm font-black sm:grid" aria-hidden>{hotkey}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[15px] font-black tracking-wide"><Icon className="size-4.5 shrink-0" aria-hidden />{label}</span>
        <span className="block truncate text-[11px] opacity-90 sm:text-xs">{hint}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1" aria-hidden>
        <span className="flex gap-1">
          {Array.from({ length: max }, (_, i) => (
            <span key={i} className={cx("size-2 rounded-full bg-current", i >= left && "opacity-25")} />
          ))}
        </span>
        <span className="text-[11px] font-semibold whitespace-nowrap tabular-nums">Còn {left}/{max} lượt</span>
      </span>
    </button>
  );
}

/** Nhật ký trận: lệnh của hai bên theo thứ tự nến, mới nhất ở trên; lệnh của bot kèm lý do. */
export function DuelLog({ foeName, mine, foe }: { foeName: string; mine: DuelFill[]; foe: DuelFill[] }) {
  const rows = [
    ...mine.map((f) => ({ f, who: "Bạn", me: true })),
    ...foe.map((f) => ({ f, who: foeName, me: false })),
  ].sort((a, b) => b.f.i - a.f.i || Number(a.me) - Number(b.me));
  return (
    <section aria-labelledby="duel-log" className="game-card hidden min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-transparent lg:flex">
      <h2 id="duel-log" className="m-0 border-b border-line px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase">Nhật ký trận <span className="ml-1 font-normal normal-case"><span className="text-pos">● Bạn</span> · <span className="text-game-duel">● {foeName}</span></span></h2>
      {rows.length === 0 ? (
        <p className="m-0 px-4 py-3 text-[13px] text-muted">Chưa bên nào ra lệnh.</p>
      ) : (
        <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto p-2">
          {rows.map(({ f, who, me }) => {
            const buy = f.side === "BUY";
            return (
              <li key={`${who}-${f.i}-${f.side}`} className={cx("flex animate-game-rise flex-col gap-0.5 rounded-lg border-l-4 bg-sunken px-2.5 py-1.5 text-[13px]", me ? "border-pos" : "border-game-duel")}>
                <span className="flex items-center gap-2">
                  {me
                    ? <span className={cx("size-2 shrink-0 rounded-full", buy ? "bg-pos" : "bg-neg")} aria-hidden />
                    : <Zap className="size-3.5 shrink-0 text-game-duel" aria-hidden />}
                  <span className={cx("font-semibold", me ? "text-fg" : "text-game-duel")}>{who}</span>
                  <span className={buy ? "text-pos" : "text-neg"}>{buy ? "mua" : f.side === "SETTLE" ? "tất toán" : "bán"}</span>
                  <span className="font-mono text-fg tabular-nums">@ {fmtBoardPrice(f.price)}</span>
                  <span className="ml-auto text-xs whitespace-nowrap text-muted tabular-nums">Nến {f.i + 1}</span>
                </span>
                {!me && f.reason && <span className="pl-5.5 text-xs text-muted">{f.reason}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
