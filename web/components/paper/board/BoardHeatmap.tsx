"use client";

// Bản đồ nhiệt của Bảng giá: mỗi ô là một mã, nhóm theo ngành, diện tích theo giá trị khớp trong phiên, màu theo % thay đổi
// (cùng bậc màu với bản đồ nhiệt trang Thị trường, lib/treemap.ts). Mã còn giá phiên cũ thì mờ. Bấm một ô để chọn mã.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtChangePct, fmtCompactVnd, fmtDate } from "@/lib/format";
import { HEAT_MIX, heatLevel, squarify } from "@/lib/treemap";
import type { PaperBoardRow } from "@/lib/types";
import type { Send } from "./boardModel";

const HEAD = 18;      // cao hàng tên ngành, px

/** Mã còn giá phiên cũ: chỉ nhạt nền và viền đứt, chữ giữ nguyên độ tương phản. */
function color(r: PaperBoardRow): string {
  const base = tint(r);
  return r.stale ? `color-mix(in oklab, ${base} 45%, var(--color-surface))` : base;
}

function tint(r: PaperBoardRow): string {
  if (r.price_state === "ceiling" || r.price_state === "floor") return `color-mix(in oklab, var(--color-${r.price_state}) 62%, var(--color-bg))`;
  if (r.price_state === "up" || r.price_state === "down") {
    return `color-mix(in oklab, var(--color-${r.price_state === "up" ? "pos" : "neg"}) ${HEAT_MIX[heatLevel(r.change_pct ?? 0)] - 10}%, var(--color-bg))`;
  }
  return "color-mix(in oklab, var(--color-ref) 26%, var(--color-bg))";
}

export function BoardHeatmap({ rows, selected, onSelect, onSend }: {
  rows: PaperBoardRow[]; selected: string | null; onSelect: (symbol: string) => void; onSend: Send;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!node) return;
    const measure = () => {
      const w = node.clientWidth;
      const h = node.clientHeight;
      if (w > 0 && h > 0) setBox((b) => (b.w === w && b.h === h ? b : { w, h }));   // tab ẩn báo 0×0: giữ bố cục cũ
    };
    measure();
    ro.current = new ResizeObserver(measure);
    ro.current.observe(node);
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);

  const sectors = useMemo(() => {
    const groups = new Map<string, PaperBoardRow[]>();
    for (const r of rows) if (r.value) groups.set(r.sector ?? "Khác", [...(groups.get(r.sector ?? "Khác") ?? []), r]);
    const items = [...groups].map(([name, list]) => ({ name, list, total: list.reduce((a, r) => a + (r.value ?? 0), 0) }));
    return squarify(items, (g) => g.total, { x: 0, y: 0, ...box }).map((g) => {
      const head = g.w > 44 && g.h > 46 ? HEAD : 0;
      return { ...g, head, tiles: squarify(g.item.list, (r) => r.value ?? 0, { x: g.x, y: g.y + head, w: g.w, h: g.h - head }) };
    });
  }, [rows, box]);

  return (
    <div ref={ref} role="group" aria-label="Bản đồ nhiệt theo ngành" className="relative h-full min-h-[318px] overflow-hidden">
      {sectors.length === 0 && box.w > 0 && <p className="m-0 px-4 py-14 text-center text-sm text-muted">Chưa có giao dịch để vẽ bản đồ nhiệt.</p>}
      {sectors.map((g) => (
        <div key={g.item.name}>
          {g.head > 0 && (
            <span className="absolute truncate px-1.5 text-xs leading-[18px] font-semibold text-fg-2" style={{ left: g.x, top: g.y, width: g.w }} title={g.item.name}>{g.item.name}</span>
          )}
          {g.tiles.map(({ item: r, x, y, w, h }) => (
            <button key={r.symbol} type="button" aria-pressed={selected === r.symbol} onClick={() => onSelect(r.symbol)} onDoubleClick={() => onSend(r.symbol)}
              aria-label={`${r.symbol} ${fmtChangePct(r.change_pct)}`}
              title={`${r.symbol} ${fmtBoardPrice(r.price)} (${fmtChangePct(r.change_pct)}), giá trị khớp ≈ ${fmtCompactVnd(r.value, true)}${r.stale ? `, phiên ${fmtDate(r.session)}` : ""}`}
              style={{ left: x, top: y, width: w, height: h, background: color(r) }}
              className={cx("absolute flex cursor-pointer flex-col items-center justify-center overflow-hidden border border-surface text-fg tabular-nums hover:brightness-110 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg",
                r.stale && "border-dashed border-line-strong", selected === r.symbol && "z-10 outline-2 -outline-offset-2 outline-attn")}>
              {w > 32 && h > 18 && <span className={cx("leading-tight font-semibold", w > 96 && h > 64 ? "text-lg" : "text-xs")}>{r.symbol}</span>}
              {w > 52 && h > 38 && <span className="font-mono text-xs leading-tight">{fmtChangePct(r.change_pct)}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
