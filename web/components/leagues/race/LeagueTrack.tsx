"use client";

// Khối đầu của trang một giải nhóm: Cả nhóm (ba hạng đầu, đường của từng người) hoặc Đối đầu (hai người bất kỳ), cùng một biểu đồ
// và thanh phát lại. Không có mã, lệnh hay tổng tài sản của ai.
import { ChartNoAxesCombined, ChevronDown, Crown, Swords, Users } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { monthPanel } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { LineChart, RacePlayer, type ChartLine, type ChartView } from "@/components/contests/race/LineChart";
import type { RaceState } from "@/components/contests/race/useRace";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { duelGap, type CrestFor, type LeagueRow } from "@/lib/leagueRace";
import type { TrackPoint } from "@/lib/race";
import type { LeagueRace } from "@/lib/types";
import { LeagueVersus, type VersusSide } from "./LeagueVersus";

const VIEWS: [ChartView, string][] = [["score", "Điểm"], ["roi", "ROI"], ["rank", "Hạng"]];
const PLACE = ["text-medal-gold-fg", "text-fg-2", "text-medal-bronze"];

const segment = "flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9 sm:px-[13px] sm:text-sm";

/** Số chính của một người theo thể thức: Paper2Pro Score hoặc ROI */
export const mainValue = (format: LeagueRace["format"], x: LeagueRow | undefined) => (x ? (format === "score" ? fmtDec1(x.p.score) : fmtPct2(x.p.roi_pct)) : "—");

function Gap({ format, a, b }: { format: LeagueRace["format"]; a?: LeagueRow; b?: LeagueRow }) {
  if (!a || !b) return <p className="m-0 text-xs text-muted">Chưa đủ hai người có hạng</p>;
  const gap = duelGap(format, a, b);
  const unit = format === "score" ? "điểm" : "điểm %";
  if (gap === 0) return <p className="m-0 text-xs font-semibold sm:text-sm">Bằng {format === "score" ? "điểm" : "ROI"}</p>;
  const [hi, lo] = gap > 0 ? [a, b] : [b, a];
  const who = lo.r.you ? "Bạn kém" : `${hi.r.you ? "Bạn" : hi.r.nickname} hơn`;
  return (
    <>
      <p className="m-0 truncate text-[11px] text-fg-2 sm:text-xs" title={who}>{who}</p>
      <p className="m-0 text-xs font-semibold whitespace-nowrap tabular-nums sm:text-sm">{format === "score" ? fmtDec1(Math.abs(gap)) : fmtDec2(Math.abs(gap))} {unit}</p>
    </>
  );
}

export function LeagueTrack({ race, state, rows, people, lanes, pair, duel, color, crest, owner, ended, onMode, onPick, onPair }: {
  race: LeagueRace; state: RaceState; rows: LeagueRow[];
  /** Người có hạng ở phiên mới nhất, cho hai ô chọn */
  people: LeagueRow[];
  lanes: number[];
  /** null khi mới có một người có hạng */
  pair: [number, number] | null; duel: boolean; color: (i: number) => string; crest: CrestFor;
  /** Biệt danh chủ phòng */
  owner: string;
  /** Đang xem phiên cuối của giải đã kết thúc */
  ended: boolean;
  onMode: (duel: boolean) => void; onPick: (x: { i: number }) => void; onPair: (side: 0 | 1, i: number) => void;
}) {
  const { format } = race;
  const [view, setView] = useState<ChartView>(format === "score" ? "score" : "roi");
  const [glow, setGlow] = useState<number | null>(null);
  const { session, playing } = state;

  const tracks = useMemo(() => race.runners.map((r): TrackPoint[] => r.points.flatMap((p) => {
    const v = view === "score" ? p.score : view === "rank" ? p.rank : p.roi_pct;
    return v == null ? [] : [{ s: p.s, v }];
  })), [race, view]);
  // Cả nhóm: mình đứng đầu chú giải, người khác theo hạng
  const shown = useMemo(() => (duel ? pair ?? [] : [...lanes].sort((x, y) => Number(race.runners[y].you) - Number(race.runners[x].you))), [duel, pair, lanes, race]);
  const lines = useMemo<ChartLine[]>(() => shown.map((i) => {
    const r = race.runners[i];
    return { i, you: r.you, name: r.you ? "Bạn" : r.nickname, color: color(i), track: tracks[i] };
  }), [shown, race, color, tracks]);
  const pack = useMemo(() => (duel ? [] : tracks.filter((_, i) => !lanes.includes(i))), [duel, tracks, lanes]);

  const show = (v: number | null | undefined) => (v == null ? "—" : view === "rank" ? `#${fmtInt(v)}` : view === "score" ? fmtDec1(v) : fmtPct2(v));
  const at = (i: number) => rows.find((x) => x.i === i);
  const now = (i: number) => { const p = at(i)?.p; return show(view === "rank" ? p?.rank : view === "score" ? p?.score : p?.roi_pct); };

  const side = (i: number): VersusSide => {
    const r = race.runners[i], x = at(i);
    return {
      nickname: r.nickname, badge: r.you ? "Bạn" : r.nickname === owner ? "Chủ phòng" : null, crest: crest(r.nickname, r.you), value: mainValue(format, x),
      note: x ? <>Hạng {fmtInt(x.p.rank)} · {format === "score" ? fmtPct2(x.p.roi_pct) : `${fmtInt(x.p.active)} phiên có lệnh`}</> : "Chưa có hạng",
    };
  };

  return (
    <section aria-label="Đường đua" className={cx(monthPanel, "min-w-0 overflow-hidden")}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-2 py-1.5 sm:px-[19px] sm:py-[13px]">
        <div role="group" aria-label="Chế độ đường đua" className="flex gap-[3px] sm:gap-2">
          {([[false, "Cả nhóm", Users], [true, "Đối đầu", Swords]] as const).map(([v, name, Icon]) => (
            <button key={name} type="button" aria-pressed={duel === v} disabled={v && !pair} onClick={() => { setGlow(null); onMode(v); }}
              className={cx(segment, duel === v ? "bg-pos-soft text-pos" : "text-muted enabled:hover:text-pos")}>
              <Icon className="size-[17px] max-[365px]:hidden" strokeWidth={1.8} aria-hidden="true" />{name}
            </button>
          ))}
        </div>
        <span className="text-[11px] whitespace-nowrap text-muted tabular-nums sm:text-xs">Phiên {fmtInt(session)}/{fmtInt(race.sessions.length)}</span>
      </div>

      {duel && pair ? (
        <>
          <div className="flex items-center justify-center gap-2 border-b border-line bg-sunken px-2 py-2 sm:gap-4 sm:py-2.5">
            {([0, 1] as const).map((k) => (
              <div key={k} className={cx("relative w-40 max-w-[43%] min-w-0", k === 1 && "order-3")}>
                <select value={pair[k]} onChange={(e) => onPair(k, Number(e.target.value))} aria-label={k ? "Người thứ hai" : "Người thứ nhất"}
                  className={cx("h-10 w-full cursor-pointer appearance-none truncate rounded-md border border-line-strong bg-raised pr-7 pl-3.5 text-[13px] focus-visible:outline-2 focus-visible:outline-pos sm:h-[34px]", k ? "text-medal-gold-fg" : "text-pos")}>
                  {people.map((x) => <option key={x.i} value={x.i} className="bg-surface text-fg">{x.r.nickname}{x.r.you ? " (Bạn)" : ""}</option>)}
                </select>
                <ChevronDown className={cx("pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2", k ? "text-medal-gold-fg" : "text-pos")} aria-hidden="true" />
              </div>
            ))}
            <span className="order-2 text-[13px] text-muted" aria-hidden="true">VS</span>
          </div>
          <LeagueVersus left={side(pair[0])} right={side(pair[1])} live={!playing}><Gap format={format} a={at(pair[0])} b={at(pair[1])} /></LeagueVersus>
        </>
      ) : (
        <ol aria-label="Ba hạng đầu" className="lg-leaders m-0 flex list-none divide-x divide-line border-b border-line p-0 py-3.5 sm:py-[22px]">
          {rows.slice(0, 3).map((x, k) => (
            <li key={x.i} className="min-w-0 flex-1">
              <button type="button" onClick={() => onPick(x)} disabled={!pair} style={{ "--tone": color(x.i) } as CSSProperties}
                className="flex w-full min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 px-1.5 text-center transition-[filter] enabled:hover:brightness-115 focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default md:flex-row md:gap-4 md:text-left">
                <Crest {...crest(x.r.nickname, x.r.you)} className="size-11 drop-shadow-lg md:h-[67px] md:w-[62px]" />
                <span className="max-w-full min-w-0">
                  <span className={cx("flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap sm:text-xs md:justify-start", PLACE[k])}>
                    {k === 0 && <Crown className="size-[15px] flex-none max-[365px]:hidden" strokeWidth={1.8} aria-hidden="true" />}{k === 0 ? (ended ? "Hạng 1" : "Dẫn đầu") : `Hạng ${fmtInt(x.p.rank)}`}
                  </span>
                  <span className="block truncate text-[13px] font-semibold sm:text-base">{x.r.nickname}</span>
                  <span className="block text-xl leading-tight font-semibold tracking-tight text-(--tone) tabular-nums sm:text-[26px]">{mainValue(format, x)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="flex items-center justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
        <h2 className="m-0 flex items-center gap-2 text-base font-semibold tracking-tight whitespace-nowrap sm:text-[19px]">
          <ChartNoAxesCombined className="size-[17px] max-[365px]:hidden text-muted sm:size-[19px]" strokeWidth={1.8} aria-hidden="true" />Đường đua
        </h2>
        <div role="group" aria-label="Cách xem" className="flex gap-px rounded-[7px] bg-bg p-[3px]">
          {VIEWS.slice(format === "score" ? 0 : 1).map(([v, name]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cx("h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-pos max-sm:h-9 sm:px-3.5",
                view === v ? "bg-line-strong font-semibold text-fg" : "font-medium text-muted hover:text-fg")}>
              {name}
            </button>
          ))}
        </div>
      </div>

      <LineChart race={race} state={state} view={view} duel={duel} lines={lines} pack={pack} glow={glow} show={show} className="mx-2.5 mt-2.5 h-[230px] sm:mx-5 sm:h-[250px]" />

      {duel ? (
        <ul aria-label="Hai người đối đầu" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 px-3 pt-1.5 pb-3 text-xs sm:px-[21px]">
          {lines.map((l, k) => (
            <li key={l.i} className="flex min-w-0 items-center gap-1.5" style={{ "--tone": l.color } as CSSProperties}>
              <span className={cx("w-[15px] flex-none border-t-2 border-(--tone)", k === 1 && "border-dashed")} aria-hidden="true" />
              <span className="truncate">{l.name}</span><b className="ml-1 font-semibold text-(--tone) tabular-nums">{now(l.i)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <ul aria-label="Người trong đường đua" className="m-0 grid list-none grid-cols-2 gap-x-2 gap-y-[5px] px-2.5 pt-1.5 pb-3 sm:grid-cols-3 sm:gap-x-5 sm:px-5">
          {lines.map((l) => (
            <li key={l.i} className="min-w-0" style={{ "--tone": l.color } as CSSProperties}>
              <button type="button" disabled={!pair} title={pair ? `Đối đầu với ${l.you ? "người liền hạng" : l.name}` : undefined} onClick={() => { setGlow(null); onPick(l); }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setGlow(l.i)} onPointerLeave={() => setGlow(null)} onFocus={() => setGlow(l.i)} onBlur={() => setGlow(null)}
                className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-[5px] bg-raised px-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors enabled:hover:bg-line-strong focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default sm:h-7 sm:text-[13px]">
                <span className="size-2 flex-none rounded-full bg-(--tone)" aria-hidden="true" />
                <span className="truncate">{l.name}</span><b className="ml-auto font-semibold text-(--tone)">{now(l.i)}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pack.length > 0 && <p className="m-0 px-3 pb-3 text-xs text-muted tabular-nums sm:px-5">{fmtInt(pack.length)} người khác là các đường mờ, xem số ở bảng xếp hạng.</p>}
      <RacePlayer race={race} state={state} />
    </section>
  );
}
