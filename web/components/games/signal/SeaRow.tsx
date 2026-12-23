"use client";

// Một dải biển của Tín Hiệu Vĩ Mô (#103): mặt nước là đường cong nối độ cao các thuyền, mỗi khung hình tiến dần tới mức mới nên
// thả sóng thì cả mặt biển dâng, hạ cùng thuyền. Vẽ thẳng vào DOM bằng requestAnimationFrame, không qua state. Giảm chuyển động
// thì đặt ngay vào chỗ, không nhấp nhô.
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import type { Boat } from "@/lib/games/macroSignalCases";
import { BOAT_ICONS } from "./icons";

export function SeaRow({ boats, levels, flags, className }: { boats: Boat[]; levels: number[]; flags?: (1 | -1 | undefined)[]; className?: string }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const water = useRef<SVGPathElement>(null);
  const foam = useRef<SVGPathElement>(null);
  const hulls = useRef<(HTMLDivElement | null)[]>([]);
  const goal = useRef(levels);
  useLayoutEffect(() => {
    goal.current = levels;
  }, [levels]);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let now = [...goal.current];
    let raf = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const el = box.current;
      if (!el) return;
      const calm = still.matches;
      const w = el.clientWidth, h = el.clientHeight, n = goal.current.length;
      now = goal.current.map((g, i) => (calm || now[i] === undefined ? g : now[i] + (g - now[i]) * 0.075));
      const small = h < 150;
      const step = h * (small ? 0.078 : 0.1);
      const x = (i: number) => (w * (i + 0.5)) / n;
      const y = (i: number) => h * (small ? 0.67 : 0.68) - now[i] * step - (calm ? 0 : Math.sin(t / 900 + i * 1.7) * 2.5);
      const points = [[-w / n / 2, y(0)], ...now.map((_, i) => [x(i), y(i)]), [w + w / n / 2, y(n - 1)]];
      let d = `M${points[0][0]} ${points[0][1]}`;
      for (let i = 1; i < points.length; i += 1) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i], m = (ax + bx) / 2;
        d += `C${m} ${ay} ${m} ${by} ${bx} ${by}`;
      }
      foam.current?.setAttribute("d", d);
      water.current?.setAttribute("d", `${d}V${h}H${-w}z`);
      hulls.current.forEach((b, i) => {
        if (b && i < n) b.style.transform = `translate(${x(i)}px, ${y(i) + (small ? 16 : 24)}px) translate(-50%, -100%) rotate(${calm ? 0 : Math.sin(t / 1100 + i * 2) * 2}deg)`;
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={box} aria-hidden className={cx("relative overflow-hidden bg-linear-to-b from-sea-sky to-sea-sky-low to-75%", className)}>
      <span className="absolute top-2 left-[31%] size-8 rounded-full bg-sea-sun lg:top-3 lg:left-[49%] lg:size-12" />
      {boats.map((b, i) => {
        const Icon = BOAT_ICONS[b.id];
        const flag = flags?.[i];
        return (
          <div key={b.id} ref={(el) => { hulls.current[i] = el; }} className="absolute top-0 left-0 w-[84px] will-change-transform lg:w-28">
            <svg viewBox="0 0 120 112" className="block w-full">
              <path d="M58 6h4v76h-4z" className="fill-sea-mast" />
              <path d="M64 12c30 6 38 30 36 56H64z" className="fill-sea-sail" />
              <path d="M55 22C36 30 26 48 24 68h31z" className="fill-sea-sail opacity-80" />
              <path d="M8 76h104l-15 28q-3 5-9 5H32q-6 0-9-5z" className="fill-sea-hull" />
              <path d="M8 76h104l-4 8H12z" className="fill-sea-hull-deep" />
              {flag && (
                <>
                  <path d="M60 2H34l6 8-6 8h26z" className={flag > 0 ? "fill-verdict-cheap" : "fill-verdict-rich"} />
                  <path d={flag > 0 ? "M49 14V6m-4 4 4-4 4 4" : "M49 6v8m-4-4 4 4 4-4"} fill="none" strokeWidth={2} className="stroke-on-verdict" />
                </>
              )}
            </svg>
            <Icon className="absolute top-[26%] left-[56%] size-[23%] text-sea-sail-ink" />
          </div>
        );
      })}
      <svg className="pointer-events-none absolute inset-0 size-full">
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="var(--color-sea-water)" />
            <stop offset="1" stopColor="var(--color-sea-water-deep)" />
          </linearGradient>
        </defs>
        <path ref={water} fill={`url(#${id})`} opacity={0.93} />
        <path ref={foam} fill="none" strokeWidth={3} className="stroke-sea-foam" />
      </svg>
    </div>
  );
}
