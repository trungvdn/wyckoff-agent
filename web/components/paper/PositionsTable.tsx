"use client";

// Bảng Danh mục đang nắm giữ của tab Đặt lệnh. Tài khoản tải lại 3 giây một lần trong phiên: mỗi dòng là `memo` so theo nội
// dung nên chỉ mã có giá (hoặc số lượng, quy tắc) đổi mới vẽ lại, không vẽ lại cả bảng.
import { memo, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPct2, fmtTime } from "@/lib/format";
import type { PaperPosition } from "@/lib/types";
import { ExitBadge } from "./ExitBadge";
import { Term } from "./glossary";
import { PRICE_STATE_CLS, pnlTone as tone } from "./labels";

/** Lãi lỗ hai dòng trong bảng hẹp: số tiền có dấu, dưới là % nhỏ hơn (cùng số với `fmtPnl`, chỉ xếp lại để cột hẹp). */
function PnlCell({ vnd, pct }: { vnd: number | null | undefined; pct: number | null | undefined }) {
  if (vnd == null) return <>—</>;
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span>{fmtMoney(vnd, true)}</span>
      {pct != null && <span className="text-xs opacity-80">{fmtPct2(pct)}</span>}
    </span>
  );
}

/** Vạch và bóng mờ ở mép phải ô cột ghim khi bảng đã cuộn ngang: thấy rõ cột Mã đang đứng yên, các cột khác trượt dưới nó. */
const STICKY_EDGE = "after:pointer-events-none after:absolute after:inset-y-0 after:-right-2 after:w-2 after:border-l after:border-line-strong after:bg-linear-to-r after:from-line-strong/60 after:to-transparent";

/**
 * Khung cuộn ngang của bảng có dấu hiệu dễ thấy: còn cột khuất bên phải thì có dải mờ ở mép phải kèm nút mũi tên cuộn
 * sang (không thêm dòng, không đổi chiều cao); `children` nhận `scrolled` (đã cuộn khỏi mép trái) để vẽ vạch cột ghim.
 */
function ScrollX({ label, children }: { label: string; children: (scrolled: boolean) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", sync); ro.disconnect(); };
  }, []);
  return (
    <div className="relative">
      {/* Vùng cuộn nhận focus bàn phím (mũi tên trái phải) khi bảng rộng hơn khung */}
      <div ref={ref} role="region" aria-label={label} tabIndex={edges.left || edges.right ? 0 : undefined}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-pos">
        {children(edges.left)}
      </div>
      {edges.right && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-end bg-linear-to-l from-surface to-transparent">
          <button type="button" tabIndex={-1} title="Còn cột bên phải: cuộn sang"
            onClick={() => ref.current?.scrollBy({ left: ref.current.clientWidth * 0.6, behavior: "smooth" })}
            className="pointer-events-auto inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-raised text-xs text-fg-2 shadow-sm hover:text-fg">
            →
          </button>
        </div>
      )}
    </div>
  );
}

export interface PositionActions {
  /** Bấm dòng: chọn mã lên biểu đồ và form Đặt lệnh */
  onSelect: (symbol: string) => void;
  /** Bấm nhãn Chốt lãi / Chốt lỗ */
  onSell: (symbol: string) => void;
  /** Bấm + Đặt quy tắc bán */
  onRule: (symbol: string) => void;
}

// Bấm bất kỳ đâu trên dòng: chọn mã lên biểu đồ và form Đặt lệnh (nút mã giữ cho bàn phím, trình đọc màn hình)
const PositionRow = memo(function PositionRow({ p, selected, scrolled, onSelect, onSell, onRule }: {
  p: PaperPosition; selected: boolean; scrolled: boolean;
} & PositionActions) {
  return (
    <tr onClick={() => onSelect(p.symbol)}
      className={cx("group cursor-pointer border-t border-line transition-colors hover:bg-raised", selected && "bg-raised")}>
      {/* Ô ghim cần nền đặc để chữ các cột cuộn qua không lộ phía dưới; nền theo trạng thái của dòng */}
      <td className={cx("sticky left-0 z-[1] py-2 pr-3 font-semibold transition-colors group-hover:bg-raised",
        selected ? "bg-raised shadow-[inset_2px_0_0_var(--color-pos)]" : "bg-surface", scrolled && STICKY_EDGE)}>
        <span className="flex flex-wrap items-center gap-1.5 pl-2">
          <button type="button" aria-pressed={selected} aria-label={`Chọn ${p.symbol} lên biểu đồ và form đặt lệnh`}
            className="cursor-pointer text-fg hover:text-pos">{p.symbol}</button>
          {p.exit && <ExitBadge symbol={p.symbol} exit={p.exit} rules={p.exit_rules ?? []} onOpen={() => onSell(p.symbol)} />}
        </span>
        {/* Dư nợ Margin gắn với mã (giải ngân khi lệnh mua dùng Margin khớp); bán mã này trả nợ của nó trước */}
        {p.margin_debt > 0 && (
          <span className="mt-0.5 ml-2 inline-block rounded bg-ref/15 px-1.5 py-px text-xs font-medium whitespace-nowrap text-ref">
            Vay Margin: <span className="font-mono tabular-nums">{fmtMoney(p.margin_debt)}</span>
          </span>
        )}
        {/* Đang giữ mà chưa có quy tắc bán: lối tắt mở thẳng hộp thêm quy tắc, không chọn dòng */}
        {p.quantity > 0 && p.rule_count === 0 && (
          <button type="button" onClick={(e) => { e.stopPropagation(); onRule(p.symbol); }}
            aria-label={`Đặt quy tắc bán cho ${p.symbol}`}
            className="mt-0.5 ml-2 block cursor-pointer text-xs font-normal text-muted hover:text-fg">
            + Đặt quy tắc bán
          </button>
        )}
      </td>
      {/* KL trên, khả dụng nhỏ bên dưới: cột hẹp lại để Lãi lỗ, Trong phiên vừa khung laptop */}
      <td className="py-2 pr-3 text-right font-mono tabular-nums">
        <span className="inline-flex flex-col items-end leading-tight">
          <span>{fmtInt(p.quantity)}</span>
          <span className="text-xs text-muted" title="Khả dụng để bán">{fmtInt(p.available)}</span>
        </span>
      </td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtBoardPrice(p.avg_cost)}</td>
      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", p.price_state ? PRICE_STATE_CLS[p.price_state] : undefined)}
        title={p.ref != null ? `Tham chiếu ${fmtBoardPrice(p.ref)}${p.ceiling != null ? ` · trần ${fmtBoardPrice(p.ceiling)} · sàn ${fmtBoardPrice(p.floor)}` : ""}` : undefined}>
        {p.price_source !== "close" && (
          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-live align-middle" title={`Giá khớp lúc ${fmtTime(p.price_at)}`}>
            <span className="sr-only">Giá khớp trong phiên</span>
          </span>
        )}
        {fmtBoardPrice(p.price)}
      </td>
      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.unrealized_vnd))}>
        <PnlCell vnd={p.unrealized_vnd} pct={p.unrealized_pct} />
      </td>
      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.day_pnl_vnd))}
        title={p.day_session ? `Phiên ${fmtDate(p.day_session)}` : undefined}>
        <PnlCell vnd={p.day_pnl_vnd} pct={p.day_pnl_pct} />
      </td>
      <td className="py-2 pr-2 text-right font-mono tabular-nums">{fmtMoney(p.market_value)}</td>
    </tr>
  );
}, (a, b) => a.selected === b.selected && a.scrolled === b.scrolled && a.onSelect === b.onSelect && a.onSell === b.onSell
  && a.onRule === b.onRule && JSON.stringify(a.p) === JSON.stringify(b.p));

// Cột Mã ghim bên trái khi cuộn ngang; Lãi lỗ, Trong phiên đứng ngay sau giá (Giá trị xuống cuối), số
// tiền và % xếp hai dòng cho hẹp. Còn cột khuất bên phải thì có dải mờ ở mép phải và dòng nhắc cuộn.
export function PositionsTable({ positions, symbol, onSelect, onSell, onRule }: { positions: PaperPosition[]; symbol: string } & PositionActions) {
  return (
    <ScrollX label="Danh mục đang nắm giữ">
      {(scrolled) => (
      <table className="w-full min-w-[600px] border-collapse text-sm whitespace-nowrap">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className={cx("sticky left-0 z-[1] bg-surface py-2 pr-3 pl-2 font-medium", scrolled && STICKY_EDGE)}>Mã</th>
            <th className="py-2 pr-3 text-right font-medium leading-tight">KL<span className="block text-xs font-normal">khả dụng</span></th>
            <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá vốn <Term k="avgCost" /></span></th>
            <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá thị trường <Term k="marketPrice" /></span></th>
            <th className="py-2 pr-3 text-right font-medium">Lãi lỗ</th>
            <th className="py-2 pr-3 text-right font-medium">Trong phiên</th>
            <th className="py-2 pr-2 text-right font-medium">Giá trị</th>
          </tr>
        </thead>
        <tbody>
          {positions.map((p) => (
            <PositionRow key={p.symbol} p={p} selected={p.symbol === symbol} scrolled={scrolled} onSelect={onSelect} onSell={onSell} onRule={onRule} />
          ))}
        </tbody>
      </table>
      )}
    </ScrollX>
  );
}
