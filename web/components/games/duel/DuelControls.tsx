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
import { round2, type DuelFill, type DuelRules } from "@/lib/games/duel";

export type DuelNotice = { key: number; text: string; tone: "pos" | "neg" | "muted" };

export function DuelControls({ rules, entry, holdPct, cash, buys, sells, canBuy, canSell, onBuy, onSell, buyPreview, sellPreview, locked, notice }: {
  rules: DuelRules;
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
        "sm:static sm:mx-0 sm:gap-3 sm:rounded-xl sm:border sm:bg-surface sm:p-4 sm:backdrop-blur-none",
      )}
    >
      <div>
        <h2 id="duel-orders" className="m-0 text-sm font-black tracking-wide text-fg uppercase max-sm:sr-only">Ra lệnh: mua hay bán?</h2>
        <p className="m-0 mt-0.5 hidden text-xs text-muted sm:block">Khớp ở giá đóng cửa nến đang hiện · phí {fmtWeight(rules.feePct)} mỗi chiều, thuế bán {fmtWeight(rules.sellTaxPct)}</p>
      </div>

      {/* Slot cố định: đổi trạng thái vị thế không đẩy hai nút */}
      <div className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line bg-raised px-3 py-2">
        <span className={cx("grid size-7 shrink-0 place-items-center rounded-md", entry ? "bg-pos/15 text-pos" : "bg-sunken text-muted")}>
          <Wallet className="size-4" aria-hidden />
        </span>
        {entry ? (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="m-0 truncate text-[13px] text-fg-2">Đang giữ <b className="text-fg tabular-nums">{fmtInt(entry.qty)}</b> cp, giá mua <b className="text-fg tabular-nums">{fmtBoardPrice(entry.price)}</b></p>
            <p className="m-0 truncate text-xs text-muted">Lãi lỗ tạm tính <b className={cx("font-mono tabular-nums", pnlTone(p))}>{fmtPct2(p)}</b> · chưa trừ phí, thuế bán</p>
          </div>
        ) : (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="m-0 text-[13px] font-semibold text-fg">100% tiền mặt</p>
            <p className="m-0 text-xs text-muted tabular-nums">{fmtMoney(cash)}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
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
          : <span className="truncate font-normal text-faint">Phím tắt: B mua, S bán, P tạm dừng</span>}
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
        "group flex h-16 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left transition-[background-color,opacity,transform] duration-150 sm:gap-3",
        "enabled:hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:cursor-not-allowed disabled:opacity-45",
        buy ? "bg-pos text-on-pos enabled:hover:bg-pos-hover" : "bg-neg text-on-neg enabled:hover:opacity-90",
      )}
    >
      <span className="hidden size-8 shrink-0 place-items-center rounded-md bg-bg/20 font-mono text-sm font-bold sm:grid" aria-hidden>{hotkey}</span>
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
        <span className="text-[11px] whitespace-nowrap opacity-90 tabular-nums">còn {left}/{max}</span>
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
    <section aria-labelledby="duel-log" className="hidden min-h-0 flex-1 flex-col rounded-xl border border-line bg-surface lg:flex">
      <h2 id="duel-log" className="m-0 border-b border-line px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase">Nhật ký trận</h2>
      {rows.length === 0 ? (
        <p className="m-0 px-4 py-3 text-[13px] text-muted">Chưa bên nào ra lệnh.</p>
      ) : (
        <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto p-2">
          {rows.map(({ f, who, me }) => {
            const buy = f.side === "BUY";
            return (
              <li key={`${who}-${f.i}-${f.side}`} className="flex animate-game-rise flex-col gap-0.5 rounded-lg bg-sunken px-2.5 py-1.5 text-[13px]">
                <span className="flex items-center gap-2">
                  {me
                    ? <span className={cx("size-2 shrink-0 rounded-full", buy ? "bg-pos" : "bg-neg")} aria-hidden />
                    : <Zap className="size-3.5 shrink-0 text-game-accent" aria-hidden />}
                  <span className={cx("font-semibold", me ? "text-fg" : "text-game-accent")}>{who}</span>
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
