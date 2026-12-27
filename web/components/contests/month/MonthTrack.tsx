"use client";

// Đường đua ở trang Giải tháng, hai chế độ: Cả nhóm (tám người có màu và tên, người còn lại vẽ mờ; rê vào một tên thì chỉ đường
// đó sáng) và Đối đầu (hai người bất kỳ). Cùng cách xem ROI / Thứ hạng, một câu diễn biến và thanh phát lại. Trang chi tiết
// giải vẫn dùng ../race/RaceTrack.tsx.
import { ChevronDown, Swords, Users, Zap } from "lucide-react";
import { useCallback, useMemo, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { mineAt, publicSession, rowsAt, type MonthRow } from "@/lib/contestMonth";
import { fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { TrackPoint } from "@/lib/race";
import type { ContestRace } from "@/lib/types";
import { monthPanel } from "../contestUi";
import { LineChart, RacePlayer, type ChartLine } from "../race/LineChart";
import type { RaceState } from "../race/useRace";

type View = "roi" | "rank";
const VIEWS: [View, string][] = [["roi", "ROI"], ["rank", "Thứ hạng"]];
const FROZEN = "Bảng đang đóng băng, hạng chung cuộc công bố ở lễ trao giải. ROI của bạn vẫn cập nhật sau mỗi phiên.";

const ofRow = (rows: MonthRow[], i: number | null) => rows.find((x) => x.i === i);

/** Cả nhóm: hạng của mình đổi thế nào ở phiên đang xem, ai dẫn đầu */
function groupStory(race: ContestRace, session: number, rows: MonthRow[]) {
  if (session > race.public_to) return FROZEN;
  const me = rows.find((x) => x.r.you), first = rows[0];
  if (!first) return "Chưa có bảng xếp hạng ở phiên này.";
  const lead = first.r.you ? `Bạn dẫn đầu với ROI ${fmtPct2(first.p.roi_pct)}.` : `${first.r.nickname} dẫn đầu với ROI ${fmtPct2(first.p.roi_pct)}.`;
  if (!me) return lead;
  const rank = fmtInt(me.p.rank);
  const passed = rowsAt(race, publicSession(race, me.p.s - 1)).find((x) => x.p.rank === me.p.rank);
  const move = me.moved == null ? `Phiên xếp hạng đầu tiên, bạn đứng hạng ${rank}.`
    : me.moved === 1 && passed ? `Bạn vượt ${passed.r.nickname}, lên hạng ${rank}.`
      : me.moved > 0 ? `Bạn tăng ${fmtInt(me.moved)} bậc, lên hạng ${rank}.`
        : me.moved < 0 ? `Bạn giảm ${fmtInt(-me.moved)} bậc, xuống hạng ${rank}.` : `Bạn giữ hạng ${rank}.`;
  return `${move} ${lead}`;
}

/** Đối đầu: ai hơn ai bao nhiêu ở phiên đang xem */
function duelStory(view: View, a: MonthRow | undefined, b: MonthRow | undefined) {
  if (!a || !b) return "Chưa đủ hai người có hạng ở phiên này.";
  const [hi, lo] = a.p.rank < b.p.rank ? [a, b] : [b, a];
  const name = (x: MonthRow) => (x.r.you ? "bạn" : x.r.nickname);
  if (view === "rank") return `${hi.r.you ? "Bạn" : hi.r.nickname} xếp trên ${name(lo)} ${fmtInt(lo.p.rank - hi.p.rank)} bậc.`;
  const gap = hi.p.roi_pct - lo.p.roi_pct;
  return gap < 0.005 ? `ROI của ${name(hi)} và ${name(lo)} bằng nhau.` : `ROI của ${name(hi)} cao hơn ${name(lo)} ${fmtDec2(gap)} điểm %.`;
}

const segment = "flex cursor-pointer items-center gap-1.5 rounded-[7px] px-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-pos min-h-9 sm:px-[11px] sm:text-sm";
const chip = "flex w-full min-w-0 items-center gap-1.5 rounded-[5px] bg-raised px-1.5 font-medium whitespace-nowrap tabular-nums";

export function MonthTrack({ race, state, rows, lanes, pair, duel, color, onMode, onPick, onPair }: {
  race: ContestRace; state: RaceState; rows: MonthRow[];
  /** Những người có tên ở Cả nhóm */
  lanes: number[];
  /** Hai người đối đầu; null khi giải mới có một người có hạng */
  pair: [number, number] | null; duel: boolean; color: (i: number) => string;
  onMode: (duel: boolean) => void; onPick: (x: { i: number }) => void; onPair: (side: 0 | 1, i: number) => void;
}) {
  const [view, setView] = useState<View>("roi");
  const [glow, setGlow] = useState<number | null>(null);
  const { session } = state;

  const trackOf = useCallback((i: number): TrackPoint[] => {
    const r = race.runners[i];
    if (view === "rank") return r.points.map((p) => ({ s: p.s, v: p.rank }));
    return (r.you ? race.mine : r.points).map((p) => ({ s: p.s, v: p.roi_pct }));
  }, [race, view]);
  const lines = useMemo<ChartLine[]>(() => (duel ? pair ?? [] : lanes).map((i) => {
    const r = race.runners[i];
    return { i, you: r.you, name: r.you ? "Bạn" : r.nickname, color: color(i), track: trackOf(i) };
  }), [duel, pair, lanes, race, color, trackOf]);
  /** Người ngoài nhóm có tên: đường mờ, không nhãn */
  const pack = useMemo(() => (duel ? [] : race.runners.flatMap((_, i) => (lanes.includes(i) ? [] : [trackOf(i)]))), [duel, race, lanes, trackOf]);

  const show = (v: number | null | undefined) => (v == null ? "—" : view === "rank" ? `#${fmtInt(v)}` : fmtPct2(v));
  const frozen = session > race.public_to;
  /** Số ở phiên đang xem: mình theo ROI mới nhất, người khác dừng ở phiên công khai */
  const now = (i: number) => {
    const p = ofRow(rows, i)?.p;
    return show(view === "rank" ? p?.rank : race.runners[i].you ? mineAt(race, session)?.roi_pct : p?.roi_pct);
  };

  const a = duel && pair ? ofRow(rows, pair[0]) : undefined, b = duel && pair ? ofRow(rows, pair[1]) : undefined;
  // Đóng băng: chỉ cặp có mình mới phải chờ, vì ROI của mình đã sang phiên khác với bảng công khai
  const waiting = frozen && duel && (pair ?? []).some((i) => race.runners[i].you);
  const text = useMemo(() => (duel ? (waiting ? FROZEN : duelStory(view, a, b)) : groupStory(race, session, rows)),
    [duel, waiting, view, a, b, race, session, rows]);
  // Danh sách chọn theo hạng phiên công khai mới nhất, chỉ người đã có hạng
  const people = useMemo(() => rowsAt(race, race.public_to), [race]);

  return (
    <section aria-label="Đường đua" className={cx(monthPanel, "flex min-w-0 flex-col overflow-hidden")}>
      <div className="flex min-h-14 items-center justify-between gap-2 border-b border-line px-2.5 py-2.5 sm:px-4 sm:py-3">
        <div role="group" aria-label="Chế độ đường đua" className="flex gap-[3px]">
          {([[false, "Cả nhóm", Users], [true, "Đối đầu", Swords]] as const).map(([v, name, Icon]) => (
            <button key={name} type="button" aria-pressed={duel === v} disabled={v && !pair} onClick={() => { setGlow(null); onMode(v); }}
              className={cx(segment, "disabled:cursor-not-allowed disabled:opacity-50", duel === v ? "bg-pos-soft text-pos" : "text-muted hover:text-pos")}>
              <Icon className="size-[17px] max-sm:hidden" strokeWidth={1.8} aria-hidden="true" />{name}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Cách xem" className="flex gap-px rounded-[7px] bg-bg p-[3px]">
          {VIEWS.map(([v, name]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cx("h-[30px] cursor-pointer rounded-[5px] px-3.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-pos max-sm:h-9 max-sm:px-2 max-sm:text-xs",
                view === v ? "bg-line-strong font-semibold text-fg" : "font-medium text-muted hover:text-fg")}>
              {name}
            </button>
          ))}
        </div>
      </div>
      {duel && pair && (
        <div className="mx-2.5 mt-2.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:mx-[18px] sm:gap-[15px]">
          {([0, 1] as const).map((side) => (
            <div key={side} className={cx("relative min-w-0", side === 1 && "order-3")}>
              <select value={pair[side]} onChange={(e) => onPair(side, Number(e.target.value))} aria-label={side ? "Người thứ hai" : "Người thứ nhất"}
                style={{ color: color(pair[side]) }}
                className="h-10 w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-line-strong bg-raised pr-7 pl-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-pos sm:h-9 sm:pl-3.5 sm:text-sm">
                {people.map((x) => <option key={x.i} value={x.i} className="bg-surface text-fg">{x.r.nickname}{x.r.you ? " (Bạn)" : ""}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2" style={{ color: color(pair[side]) }} aria-hidden="true" />
            </div>
          ))}
          <p className="order-2 m-0 text-center text-[11px] font-medium whitespace-nowrap tabular-nums sm:text-[13px]">
            <span className="block text-[11px] font-normal text-muted">Chênh lệch</span>
            {waiting ? "Chờ công bố" : !a || !b ? "—" : view === "rank" ? `${fmtInt(Math.abs(a.p.rank - b.p.rank))} bậc` : `${fmtDec2(Math.abs(a.p.roi_pct - b.p.roi_pct))} điểm %`}
          </p>
        </div>
      )}
      <LineChart race={race} state={state} view={view} duel={duel} lines={lines} pack={pack} glow={glow} show={show}
        className="mx-2.5 mt-2.5 min-h-[224px] flex-1 sm:mx-5 sm:min-h-[244px]" />
      <ul aria-label={duel ? "Hai người đối đầu" : "Người trong đường đua"}
        className={cx("mx-2.5 mt-2 mb-1 grid list-none grid-cols-2 gap-x-2 gap-y-[5px] p-0 sm:mx-[17px]", !duel && "max-[365px]:gap-x-1 sm:grid-cols-4 lg:max-xl:grid-cols-2")}>
        {lines.map((l, k) => (
          <li key={l.i} className="min-w-0" style={{ "--tone": l.color } as CSSProperties}>
            {duel ? (
              <span className={cx(chip, "py-1.5 text-[11px] sm:px-2.5 sm:text-sm")}>
                <span className={cx("w-3.5 flex-none border-t-2 border-(--tone)", k === 1 && "border-dashed")} aria-hidden="true" />
                <span className="truncate">{l.name}</span><b className="ml-auto font-semibold text-(--tone)">{now(l.i)}</b>
              </span>
            ) : (
              <button type="button" title={`Đối đầu với ${l.you ? "người liền hạng" : l.name}`} onClick={() => { setGlow(null); onPick(l); }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setGlow(l.i)} onPointerLeave={() => setGlow(null)} onFocus={() => setGlow(l.i)} onBlur={() => setGlow(null)}
                className={cx(chip, "h-9 cursor-pointer text-xs max-[365px]:gap-1 max-[365px]:px-1 max-[365px]:text-[11px] transition-colors hover:bg-line-strong focus-visible:outline-2 focus-visible:outline-pos sm:h-[30px]")}>
                <span className="size-2 flex-none rounded-full bg-(--tone)" aria-hidden="true" />
                <span className="truncate">{l.name}</span><b className="ml-auto font-semibold text-(--tone)">{now(l.i)}</b>
              </button>
            )}
          </li>
        ))}
      </ul>
      {pack.length > 0 && <p className="mx-2.5 my-1 text-xs text-muted tabular-nums sm:mx-[19px]">{fmtInt(pack.length)} người khác là các đường mờ, xem số ở bảng xếp hạng.</p>}
      <p className="mx-2.5 mt-1.5 mb-1 flex min-h-14 items-center gap-2.5 rounded-md bg-sunken px-3 py-2 text-xs text-fg-2 tabular-nums sm:mx-[17px] sm:min-h-[38px] sm:text-[13px]">
        <Zap className="size-[17px] flex-none text-pos" strokeWidth={1.8} aria-hidden="true" />{text}
      </p>
      <div className="mt-1.5"><RacePlayer race={race} state={state} /></div>
    </section>
  );
}
