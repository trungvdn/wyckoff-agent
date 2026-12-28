// Phiếu đã gieo của Dự Đoán Phiên Mai (#103): hai luống ngủ chờ trời sáng (kèm tỷ lệ hạt của cả vườn khi đủ phiếu), nút dời hạt tới
// giờ chốt sổ. Sau giờ chốt sổ thì hiện cách gieo của hệ thống. Thêm thẻ phiếu phiên trước ở sảnh.
import { Clock3, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fmtDate, fmtDateShort, fmtHourMinute, fmtInt } from "@/lib/format";
import type { PulseBed, PulseCrowd, PulseLast, PulseRound } from "@/lib/games/pulse";
import { GardenBed } from "./GardenBed";
import { GHOST, PRIMARY } from "./styles";

export function SleepingGarden({ beds, yields, round, crowd, resultsAt, lockAt, onEdit, onPractice, onHome }: {
  beds: PulseBed[];
  yields: number[];
  round: PulseRound;
  crowd?: PulseCrowd | null;
  resultsAt: string;
  /** Có giờ chốt sổ: phiếu còn dời được */
  lockAt?: string;
  onEdit?: () => void;
  onPractice?: () => void;
  onHome?: () => void;
}) {
  return (
    <>
      <div className="grid gap-2 lg:grid-cols-2 lg:gap-3">
        {beds.map((b, i) => (
          <GardenBed key={b.id} bed={b} index={i as 0 | 1} yields={yields} strip={round.strip}
            state={{ plots: round.plots[i], machine: round.machine?.plots[i], crowd: crowd?.pct?.[i] }} />
        ))}
      </div>
      <section aria-label="Phiếu đã gieo" className="game-card flex flex-col gap-3 rounded-2xl p-3.5 lg:min-h-32 lg:flex-row lg:items-center lg:gap-5 lg:px-5">
        <div className="flex flex-1 flex-col gap-1 text-[15px] leading-snug text-fg-2">
          <h2 className="m-0 text-[22px] leading-tight font-bold text-fg">Vườn đang ngủ</h2>
          <p className="m-0 tabular-nums">Sau {fmtHourMinute(resultsAt)} ngày {fmtDateShort(resultsAt)} quay lại xem bướm đậu ô nào.{lockAt && ` Trước ${fmtHourMinute(lockAt)} vẫn dời hạt được.`}</p>
          <p className="m-0">{lockAt ? "Cách gieo của hệ thống chỉ mở sau khi chốt sổ." : round.machine ? "Đã chốt sổ nên hệ thống cho xem cách gieo của nó (máy)." : "Đã chốt sổ, chờ kết quả phiên."}</p>
          {crowd?.pct && <p className="m-0 text-sm text-muted">Cả vườn: tỷ lệ hạt của {crowd.sample ? "mọi người (số liệu mẫu, máy phát triển)" : `${fmtInt(crowd.total)} phiếu`} ở từng ô.</p>}
        </div>
        <div className="flex flex-col gap-2 max-lg:pr-support">
          {onEdit && <button type="button" onClick={onEdit} className={PRIMARY}>Dời hạt</button>}
          {onHome && <button type="button" onClick={onHome} className={PRIMARY}>Về vườn</button>}
          {onPractice && <button type="button" onClick={onPractice} className={GHOST}>Dạo vườn tập</button>}
        </div>
      </section>
    </>
  );
}

/** Phiếu gần nhất đã khóa: chờ trời sáng hoặc đã hái. */
export function LastBallot({ last, onOpen }: { last: PulseLast; onOpen: () => void }) {
  const done = last.status === "resolved";
  return (
    <section aria-label={`Phiếu phiên ${fmtDate(last.day)}`} className="game-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-game-pulse/18 text-game-pulse">{done ? <Sprout className="size-5" aria-hidden /> : <Clock3 className="size-5" aria-hidden />}</span>
      <p className="m-0 min-w-0 flex-1 text-[15px] leading-snug text-fg-2 tabular-nums">
        <b className="block text-fg">Phiên {fmtDate(last.day)}</b>
        {done ? <>{last.legacy && `Phiếu ba câu, đúng ${fmtInt(last.correct)}/3. `}Hái được <b className="text-pos">+{fmtInt(last.seeds)}</b> Hạt Mầm</> : `Có kết quả sau ${fmtHourMinute(last.results_at)} ${fmtDateShort(last.results_at)}`}
      </p>
      {last.round && <Button variant="ghost" onClick={onOpen}>{done ? "Xem lại" : "Xem vườn"}</Button>}
    </section>
  );
}
