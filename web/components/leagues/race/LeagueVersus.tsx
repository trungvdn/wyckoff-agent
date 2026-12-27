// Khung hai người đối đầu của giải nhóm: huy hiệu, số lớn, hạng của từng bên và khoảng cách ở giữa.
import type { ReactNode } from "react";
import { Crest } from "@/components/contests/month/Crest";
import { cx } from "@/components/ui/Card";
import type { CrestLook } from "@/lib/leagueRace";

export interface VersusSide { nickname: string; badge: string | null; crest: CrestLook; value: string; note: ReactNode }

const RAYS = Array.from({ length: 26 }, (_, m) => ({ d: `M0 ${m * 8 - 12}Q190 ${m * 4 + 40} 391 79`, bold: m % 7 === 0 }));

function Rays() {
  return (
    <svg viewBox="0 0 850 160" preserveAspectRatio="none" aria-hidden="true" fill="none" className="absolute inset-0 -z-10 size-full">
      {["stroke-pos", "stroke-medal-gold"].map((cls, side) => (
        <g key={cls} className={cls} transform={side ? "translate(850 0) scale(-1 1)" : undefined}>
          {RAYS.map((r) => <path key={r.d} d={r.d} strokeWidth={r.bold ? 1.4 : 0.55} opacity={r.bold ? 0.2 : 0.09} />)}
        </g>
      ))}
      <g className="stroke-muted" strokeOpacity={0.26}>
        <circle cx="425" cy="80" r="66" strokeDasharray="2 5" /><path d="M400 22A63 63 0 0 0 400 138M450 22A63 63 0 0 1 450 138" />
      </g>
    </svg>
  );
}

function Side({ x, right }: { x: VersusSide; right?: boolean }) {
  const tone = right ? "text-medal-gold-fg" : "text-pos";
  return (
    <div className={cx("flex min-w-0 flex-col items-center gap-1.5 text-center md:gap-4 lg:gap-2.5 xl:gap-4", right ? "md:flex-row-reverse md:text-right" : "md:flex-row md:text-left")}>
      <Crest {...x.crest} className="size-[52px] drop-shadow-lg md:size-[78px] lg:size-16 xl:size-[90px]" />
      <div className="w-full min-w-0">
        <p className={cx("m-0 flex items-center justify-center gap-1.5", right ? "md:justify-end" : "md:justify-start")}>
          <span className="truncate text-[13px] font-semibold sm:text-[17px] lg:max-xl:text-[15px]">{x.nickname}</span>
          {x.badge && <span className={cx("flex-none rounded bg-fg/6 px-1.5 py-0.5 text-[11px] font-semibold max-sm:hidden", tone)}>{x.badge}</span>}
        </p>
        <p className={cx("m-0 text-[25px] leading-tight font-semibold tracking-tight tabular-nums sm:text-4xl lg:max-xl:text-[30px]", tone)}>{x.value}</p>
        <p className="m-0 text-[11px] text-fg-2 tabular-nums sm:text-xs">{x.note}</p>
      </div>
    </div>
  );
}

export function LeagueVersus({ left, right, children, live = false }: { left: VersusSide; right: VersusSide; children: ReactNode; live?: boolean }) {
  return (
    <div role="group" aria-label={`${left.nickname} đối đầu ${right.nickname}`} aria-live={live ? "polite" : "off"}
      className="lg-versus relative isolate grid grid-cols-[minmax(0,1fr)_78px_minmax(0,1fr)] items-center border-b border-line px-[3%] py-4 sm:grid-cols-[minmax(0,1fr)_112px_minmax(0,1fr)] md:min-h-[141px] xl:px-[4%] xl:py-6">
      <Rays />
      <Side x={left} />
      <div className="min-w-0 text-center">
        <p className="m-0 text-[27px] leading-tight font-bold tracking-[-2px] text-fg italic sm:text-[32px]" aria-hidden="true">VS</p>
        {children}
      </div>
      <Side x={right} right />
    </div>
  );
}
