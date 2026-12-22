"use client";

// Bản đồ chu kỳ của Toàn cảnh Wyckoff: đường cong là sơ đồ minh họa, không phải giá của mã nào. Mỗi vùng là một nút chọn;
// tên mã (hoặc chấm khi xem tất cả) chỉ để nhìn, danh sách bên dưới có đủ và mở được bằng bàn phím. Dưới 1024px
// chuyển thành danh sách vùng. Hạng có giới hạn (`locked`) chỉ thấy chấm đếm số mã, không có tên. Độ rộng đo bằng ResizeObserver, trước khi đo hiện khung giữ chỗ.
import { useWidth } from "@/components/reading/ReadingChart";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import type { CycleZone, OverviewRow, Scope } from "@/lib/overview";

/** [mã vùng, mép trái, mép phải, xếp mã phía trên (-1) hay dưới (1) đường cong] theo tỷ lệ chiều ngang */
const PLACE: [string, number, number, -1 | 1][] = [
  ["acc", 0, 0.076, -1], ["acc_b", 0.076, 0.152, -1], ["acc_c", 0.152, 0.236, -1], ["acc_d", 0.236, 0.312, -1], ["acc_e", 0.312, 0.385, -1],
  ["reacc", 0.385, 0.495, 1], ["markup", 0.495, 0.605, 1], ["dist", 0.605, 0.7, 1], ["markdown", 0.7, 0.832, 1], ["redist", 0.832, 0.924, -1], ["markdown_ok", 0.924, 1, -1],
];
const CURVE: [number, number][] = [
  [0, 0.8], [0.02, 0.755], [0.045, 0.86], [0.075, 0.775], [0.1, 0.84], [0.13, 0.78], [0.16, 0.845], [0.195, 0.885], [0.225, 0.8], [0.255, 0.835], [0.29, 0.76], [0.312, 0.785],
  [0.35, 0.66], [0.385, 0.5], [0.405, 0.46], [0.425, 0.515], [0.45, 0.465], [0.475, 0.51], [0.5, 0.46], [0.55, 0.3], [0.605, 0.155], [0.625, 0.12], [0.645, 0.19], [0.665, 0.125],
  [0.685, 0.2], [0.7, 0.165], [0.76, 0.33], [0.832, 0.56], [0.853, 0.5], [0.876, 0.565], [0.899, 0.51], [0.924, 0.58], [0.962, 0.75], [1, 0.86],
];
const HEIGHT = 516, PLOT = 436;

function curveY(x: number): number {
  const i = CURVE.findIndex((p) => p[0] >= x);
  if (i < 1) return CURVE[0][1];
  const [a, b] = [CURVE[i - 1], CURVE[i]], t = (x - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * (t * t * (3 - 2 * t));
}

// Chữ 11px trên nền nhạt: pha thêm màu chữ chính để đủ tương phản 4,5:1 ở cả hai giao diện
const CHIP = {
  "-1": "bg-neg-soft text-[color-mix(in_oklab,var(--color-neg)_78%,var(--color-fg))]", 0: "bg-sunken text-fg-2",
  1: "bg-pos-soft text-[color-mix(in_oklab,var(--color-pos)_78%,var(--color-fg))]",
} as const;
const DOT = { "-1": "bg-neg", 0: "bg-faint", 1: "bg-pos" } as const;

interface Props { zones: CycleZone[]; rows: OverviewRow[]; scope: Scope; locked: boolean; selected: string; onSelect: (id: string) => void }

export function CycleMap({ zones, rows, scope, locked, selected, onSelect }: Props) {
  const { ref, width: w } = useWidth();
  // Tên các mã trong từng vùng; bản khóa thì chuỗi rỗng theo số mã
  const by = new Map(zones.map((z) => [z.id, locked ? Array<string>(z.count[scope]).fill("") : rows.filter((r) => r.zone === z.id).map((r) => r.symbol)]));
  const dots = locked || scope === "all";
  const unclear = zones.find((z) => z.id === "unclear");
  return (
    <div role="group" aria-label="Các vùng của chu kỳ Wyckoff. Chọn một vùng để xem danh sách mã">
      <div ref={ref} className="relative max-lg:hidden" style={{ height: HEIGHT }}>
        {w === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
          <>
            {PLACE.map(([id, x0, x1]) => {
              const z = zones.find((q) => q.id === id);
              return z && (
                <button key={id} type="button" aria-pressed={id === selected} onClick={() => onSelect(id)} style={{ left: x0 * w, width: (x1 - x0) * w, paddingTop: PLOT + 2 }}
                  className={cx("absolute inset-y-0 flex cursor-pointer flex-col justify-start rounded-lg px-0.5 text-center text-xs leading-snug text-muted transition-colors focus-visible:-outline-offset-2", id === selected ? "bg-attn-soft" : "hover:bg-sunken")}>
                  <b className="text-lg font-semibold text-fg tabular-nums">{fmtInt(z.count[scope])}</b>
                  <span className={cx("text-fg-2", z.name.length >= 12 && "text-[11px] xl:text-xs")}>{z.name}</span><span>{z.hint}</span>
                </button>
              );
            })}
            <Plot {...{ zones, by, dots, w }} />
          </>
        )}
      </div>
      <ul className="m-0 list-none border-t border-line p-0 lg:hidden">
        {zones.filter((z) => z.id !== "unclear").map((z) => (
          <li key={z.id} className="border-b border-line"><ZoneButton zone={z} names={by.get(z.id) ?? []} dots={dots} scope={scope} on={z.id === selected} onSelect={onSelect} /></li>
        ))}
      </ul>
      {unclear && <div className="lg:mt-2 lg:rounded-lg lg:border lg:border-line"><ZoneButton zone={unclear} names={by.get("unclear") ?? []} dots={dots} scope={scope} on={selected === "unclear"} onSelect={onSelect} /></div>}
    </div>
  );
}

/** Đường cong và mã của từng vùng; không nhận bấm, nút vùng nằm bên dưới */
function Plot({ zones, by, dots, w }: { zones: CycleZone[]; by: Map<string, string[]>; dots: boolean; w: number }) {
  const cw = dots ? 8 : 38, ch = dots ? 8 : 19, gap = dots ? 2 : 3;
  const points = Array.from({ length: 261 }, (_, i) => `${((i / 260) * w).toFixed(1)},${(curveY(i / 260) * PLOT).toFixed(1)}`).join(" ");
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <svg width={w} height={HEIGHT} className="absolute inset-0"><polyline points={points} fill="none" stroke="var(--color-fg-2)" strokeWidth={2} strokeLinejoin="round" /></svg>
      {PLACE.map(([id, x0, x1, dir]) => {
        const list = by.get(id) ?? [], side = zones.find((z) => z.id === id)?.side ?? 0;
        const zw = (x1 - x0) * w, cols = Math.max(1, Math.floor((zw - 6) / (cw + gap))), pad = (zw - cols * (cw + gap) + gap) / 2;
        // Mỗi cột bắt đầu sát đường cong rồi xếp ra xa; hết chỗ thì xếp tiếp phía bên kia, vẫn thiếu thì ô cuối ghi số mã còn lại
        const spots: { x: number; y: number }[] = [];
        for (const way of [dir, -dir]) {
          const starts = Array.from({ length: cols }, (_, c) => {
            const ys = [0, 0.25, 0.5, 0.75, 1].map((q) => curveY(x0 + (pad + c * (cw + gap) + cw * q) / w) * PLOT);
            return way < 0 ? Math.min(...ys) - 9 - ch : Math.max(...ys) + 9;
          });
          for (let row = 0; row * (ch + gap) < PLOT && spots.length < list.length; row++) {
            starts.forEach((y0, c) => {
              const y = y0 + way * row * (ch + gap);
              if (y >= 0 && y + ch <= PLOT - 2) spots.push({ x: x0 * w + pad + c * (cw + gap), y });
            });
          }
        }
        const rest = list.length - spots.length;
        return spots.slice(0, list.length).map((s, i) => {
          const more = rest > 0 && i === spots.length - 1;
          return (
            <span key={i} style={{ left: s.x, top: s.y, width: cw, height: ch }}
              className={cx("absolute rounded text-center text-[11px] leading-[19px] font-semibold", dots ? DOT[side] : more ? "text-muted tabular-nums" : CHIP[side])}>
              {dots ? "" : more ? `+${fmtInt(rest + 1)}` : list[i]}
            </span>
          );
        });
      })}
    </div>
  );
}

function ZoneButton({ zone, names, dots, scope, on, onSelect }: { zone: CycleZone; names: string[]; dots: boolean; scope: Scope; on: boolean; onSelect: (id: string) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onSelect(zone.id)}
      className={cx("w-full cursor-pointer rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:-outline-offset-2 lg:flex lg:items-start lg:gap-4", on ? "bg-attn-soft" : "hover:bg-sunken")}>
      <span className="flex items-baseline gap-2.5 lg:w-[250px] lg:shrink-0">
        <b className="min-w-7 text-lg leading-tight font-semibold tabular-nums">{fmtInt(zone.count[scope])}</b>
        <span className="text-[13px]"><span className="block">{zone.name}</span><span className="block text-xs text-muted">{zone.hint}</span></span>
      </span>
      {names.length > 0 && (
        <span aria-hidden="true" className={cx("mt-2 flex flex-wrap lg:mt-0.5", dots ? "gap-0.5" : "gap-1")}>
          {names.map((name, i) => dots
            ? <span key={i} className={cx("size-2 rounded", DOT[zone.side])} />
            : <span key={i} className={cx("w-[38px] rounded text-center text-[11px] leading-[19px] font-semibold", CHIP[zone.side])}>{name}</span>)}
        </span>
      )}
    </button>
  );
}
