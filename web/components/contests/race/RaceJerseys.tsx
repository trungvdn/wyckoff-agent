"use client";

// Ba chiếc áo của Đường đua: danh hiệu đổi chủ sau mỗi phiên, không kèm giải thưởng (docs/contests.md#đường-đua).
import { memo, useId } from "react";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { latestAt } from "@/lib/race";
import { AsOf } from "./RaceMe";
import type { ContestRace, RaceFrame, RacePerson } from "@/lib/types";

export type JerseyKind = keyof RaceFrame["jerseys"];
export const JERSEY: Record<JerseyKind, { name: string; bg: string; text: string }> = {
  lead: { name: "Áo vàng", bg: "bg-jersey-lead", text: "text-medal-gold-fg" },
  steady: { name: "Áo lam", bg: "bg-jersey-steady", text: "text-jersey-steady" },
  climb: { name: "Áo tím", bg: "bg-jersey-climb", text: "text-jersey-climb" },
};
const FILL: Record<JerseyKind, string> = { lead: "fill-jersey-lead", steady: "fill-jersey-steady", climb: "fill-jersey-climb" };

function Shirt({ kind }: { kind: JerseyKind }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 92 92" className="size-[84px] flex-none" aria-hidden="true">
      <defs><clipPath id={id}><path d="M31 10 9 21 3 43l15 5 3-8v42h50V40l3 8 15-5-6-22-22-11c-3 8-27 8-30 0z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0h92v92H0z" className={FILL[kind]} />
        <g className="fill-jersey-trim">
          {kind === "lead" && <path d="M42 0h8v92h-8z" opacity={0.35} />}
          {kind === "steady" && <path d="M0 50h92v7H0zM0 63h92v7H0z" opacity={0.55} />}
          {kind === "climb" && <path d="m21 66 25-20 25 20v11L46 57 21 77z" opacity={0.5} />}
        </g>
        <path d="M58 0h34v92H63z" className="fill-jersey-fold" opacity={0.14} />
        <path d="M21 40v42M71 40v42" className="stroke-jersey-fold" opacity={0.25} strokeWidth={1.5} />
      </g>
      <path d="M31 10c3 8 27 8 30 0" fill="none" className="stroke-jersey-trim" opacity={0.7} strokeWidth={3} />
    </svg>
  );
}

function Jersey({ kind, who, value, rule }: { kind: JerseyKind; who: RacePerson | null; value: string; rule: string }) {
  return (
    <li className="game-card flex min-w-0 items-center gap-4 rounded-2xl py-3.5 pr-4 pl-3.5">
      <Shirt kind={kind} />
      <div className="min-w-0">
        <p className={`m-0 text-sm font-semibold ${JERSEY[kind].text}`}>{JERSEY[kind].name}</p>
        <p className="m-0 truncate text-lg leading-snug font-semibold">{who ? (who.you ? "Bạn" : who.nickname) : <span className="text-muted">Chưa có chủ</span>}</p>
        <p className="m-0 min-h-5 text-sm text-fg-2 tabular-nums">{value}</p>
        <p className="m-0 text-[13px] text-muted">{rule}</p>
      </div>
    </li>
  );
}

export const RaceJerseys = memo(function RaceJerseys({ race, session }: { race: ContestRace; session: number }) {
  const j = latestAt(race.frames, session)?.jerseys;
  if (!j) return null;
  return (
    <section aria-labelledby="race-jerseys-h" className="flex flex-col gap-2.5">
      <span className="flex items-center gap-1">
        <h2 id="race-jerseys-h" className="m-0 text-[17px] font-semibold">Ba chiếc áo</h2>
        <HelpTip term="Ba chiếc áo">
          Danh hiệu đổi chủ sau mỗi phiên, không kèm giải thưởng và không đổi hạng. Áo lam tính trong số người có lãi và đủ {fmtInt(race.min_active_sessions)} phiên
          có lệnh, kể cả người đang đứng top; Giải Ổn định cuối tháng thì chỉ xét người chưa nhận giải hạng.
        </HelpTip>
        <span className="ml-auto"><AsOf race={race} session={session} /></span>
      </span>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 wide:grid-cols-3">
        <Jersey kind="lead" who={j.lead} value={j.lead ? `ROI ${fmtPct2(j.lead.roi_pct)}` : ""} rule="ROI cao nhất đoàn" />
        <Jersey kind="steady" who={j.steady} value={j.steady ? `ROI ${fmtPct2(j.steady.roi_pct)}${j.steady.max_drawdown_pct == null ? "" : `, sụt giảm ${fmtDec2(j.steady.max_drawdown_pct)}%`}` : ""} rule="Có lãi và sụt giảm ít nhất" />
        <Jersey kind="climb" who={j.climb} value={j.climb ? `Tăng ${fmtInt(j.climb.places)} bậc` : ""} rule={`Vượt nhiều hạng nhất trong ${fmtInt(race.climb_window)} phiên`} />
      </ul>
    </section>
  );
});
