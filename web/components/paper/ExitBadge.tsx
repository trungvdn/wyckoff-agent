"use client";

// Nhãn Chốt lãi / Chốt lỗ (và Gần chốt) cạnh mã ở bảng Danh mục của Đầu tư giả lập (#85, docs/paper-trading.md#quy-tắc-bán).
// Rê chuột hoặc focus: tooltip liệt kê quy tắc đang đạt (gần đạt) kèm mức kích hoạt. Bấm: chọn mã, chuyển form lệnh sang
// chiều Bán và mở khối Quy tắc bán. Chỉ mô tả trạng thái quy tắc người dùng tự đặt, không khuyên bán (mục Nguyên tắc).
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice } from "@/lib/format";
import { ruleThresholdText } from "@/lib/today";
import type { PaperExit, PaperExitRule, RuleItem } from "@/lib/types";

const SIDE_TITLE = { profit: "Chốt lãi", loss: "Chốt lỗ" } as const;

export function ExitBadge({ symbol, exit, rules, onOpen }: {
  symbol: string;
  exit: PaperExit;
  rules: PaperExitRule[];
  onOpen: () => void;
}) {
  // Tooltip vẽ ở body theo toạ độ của nút: bảng Danh mục cuộn ngang (overflow) sẽ cắt mất tooltip nằm bên trong
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const open = at != null;
  const show = (el: HTMLElement) => { const r = el.getBoundingClientRect(); setAt({ left: r.left, top: r.bottom + 6 }); };
  const hide = () => setAt(null);
  const id = useId();
  const any = exit.profit.ready || exit.loss.ready || exit.profit.near || exit.loss.near;
  if (!any) return null;

  // Bên đã đủ điều kiện: liệt kê quy tắc đã đạt; bên chỉ gần: liệt kê quy tắc gần đạt
  const groups = (["loss", "profit"] as const)
    .map((side) => {
      const ready = exit[side].ready;
      const items = rules.filter((r) => r.side === side && (ready ? r.met : r.near));
      return { side, ready, near: exit[side].near, items };
    })
    .filter((g) => (g.ready || g.near) && g.items.length > 0);

  return (
    <span className="inline-flex" onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={hide}>
      <button type="button" aria-describedby={open ? id : undefined}
        aria-label={`${[exit.loss.ready && "Chốt lỗ", exit.profit.ready && "Chốt lãi", exit.loss.near && "Gần chốt lỗ", exit.profit.near && "Gần chốt lãi"].filter(Boolean).join(", ")}: xem quy tắc bán của ${symbol}`}
        onFocus={(e) => show(e.currentTarget)} onBlur={hide}
        onClick={(e) => { e.stopPropagation(); hide(); onOpen(); }}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full focus-visible:outline-2 focus-visible:outline-pos">
        <RuleBadges row={{ exit }} />
      </button>
      {at && groups.length > 0 && createPortal(
        <span id={id} role="tooltip" style={{ left: at.left, top: at.top }}
          className="pointer-events-none fixed z-50 flex w-max max-w-[min(320px,80vw)] flex-col gap-1.5 rounded-lg border border-line-strong bg-raised px-3 py-2 text-left text-xs font-normal whitespace-normal text-fg-2 shadow-lg">
          {groups.map((g) => (
            <span key={g.side} className="flex flex-col gap-0.5">
              <span className={cx("font-semibold", g.ready ? (g.side === "loss" ? "text-neg" : "text-pos") : "text-event")}>
                {g.ready ? `${SIDE_TITLE[g.side]}: quy tắc đã đạt` : `Gần ${SIDE_TITLE[g.side].toLowerCase()}: quy tắc gần đạt`}
              </span>
              {g.items.map((r, i) => (
                <span key={i} className="flex gap-1.5">
                  <span aria-hidden="true" className="text-muted">•</span>
                  <span>
                    <span className="text-fg">{r.label}</span>
                    <span className="font-mono text-muted tabular-nums"> · Mức kích hoạt: {ruleThresholdText(r as RuleItem, fmtBoardPrice)}</span>
                  </span>
                </span>
              ))}
            </span>
          ))}
          <span className="text-faint">Bấm để mở chiều Bán và xem quy tắc.</span>
        </span>,
        document.body,
      )}
    </span>
  );
}
