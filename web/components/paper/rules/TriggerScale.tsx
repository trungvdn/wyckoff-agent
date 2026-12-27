"use client";

// Thanh "Các mức kích hoạt" của tab Quy tắc bán: giá đóng cửa, giá vốn và mức kích hoạt của từng quy tắc trên một trục giá.
// Vẽ theo px thật của khung (ResizeObserver) nên chữ không bị co giãn; nhãn giá quá sát nhãn trước thì bỏ, chấm vẫn còn.
import { useCallback, useState } from "react";
import { fmtBoardPrice } from "@/lib/format";
import type { RuleRow } from "./ruleView";

const H = 90;
const PAD = 26;
/** Nửa bề rộng nhãn "Đóng cửa 23.60" */
const TAG = 57;
const LABEL_GAP = 50;

function pinColor(r: RuleRow): string {
  return r.rule.near && !r.rule.met ? "var(--color-event)" : r.rule.side === "profit" ? "var(--color-pos)" : "var(--color-neg)";
}

export function TriggerScale({ close, cost, rows }: { close: number; cost: number | null; rows: RuleRow[] }) {
  const [w, setW] = useState(0);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Mỗi mức một chấm; nhiều quy tắc cùng mức thì gộp tên vào chú thích
  const pins = [...new Set(rows.flatMap((r) => (r.trigger == null ? [] : [r.trigger])))].sort((a, b) => a - b)
    .map((t): [number, RuleRow[]] => [t, rows.filter((r) => r.trigger === t)]);
  const levels = [close, ...(cost == null ? [] : [cost]), ...pins.map(([t]) => t)];
  const min = Math.min(...levels);
  const span = Math.max(...levels) - min || close * 0.1;
  const x = (v: number) => PAD + ((v - min + span * 0.08) / (span * 1.16)) * (w - PAD * 2);
  const px = x(close);
  const cx = cost == null ? null : x(cost);
  const tag = Math.max(TAG + 1, Math.min(w - TAG - 1, px));
  const labeled = pins.reduce<number[]>((out, [t]) => (out.length && x(t) - x(out[out.length - 1]) <= LABEL_GAP ? out : [...out, t]), []);
  const text = `Đóng cửa ${fmtBoardPrice(close)}${cost == null ? "" : `, giá vốn ${fmtBoardPrice(cost)}`}; mức kích hoạt: ${pins.map(([t, rs]) => `${rs.map((r) => r.name).join(", ")} ${fmtBoardPrice(t)}`).join("; ")}`;
  return (
    <div ref={ref} className="h-[90px] w-full">
      {w > 0 && (
        <svg role="img" aria-label={text} width={w} height={H} viewBox={`0 0 ${w} ${H}`} textAnchor="middle" className="block text-xs font-semibold tabular-nums">
          <path d={`M10 50H${w - 10}`} stroke="var(--color-line-strong)" strokeWidth="5" strokeLinecap="round" />
          {cx != null && <path d={`M${px} 50H${cx}`} stroke="var(--color-muted)" strokeWidth="3" strokeDasharray="3 4" />}
          {cx != null && <path d={`M${cx} 38v24`} stroke="var(--color-muted)" strokeWidth="2" />}
          {pins.map(([t, rs]) => (
            <g key={t} fill={pinColor(rs[0])}>
              <title>{`${rs.map((r) => r.name).join(", ")} · ${fmtBoardPrice(t)}`}</title>
              <circle cx={x(t)} cy="50" r="5.5" stroke="var(--color-sunken)" strokeWidth="2" />
              {labeled.includes(t) && <text x={x(t)} y="77">{fmtBoardPrice(t)}</text>}
            </g>
          ))}
          <path d={`M${tag} 26L${px} 45`} stroke="var(--color-fg)" />
          <rect x={tag - TAG} y="1" width={TAG * 2} height="25" rx="6" fill="var(--color-fg)" />
          <text x={tag} y="18" fill="var(--color-bg)">Đóng cửa {fmtBoardPrice(close)}</text>
          <circle cx={px} cy="50" r="6" fill="var(--color-bg)" stroke="var(--color-fg)" strokeWidth="3" />
        </svg>
      )}
    </div>
  );
}
