"use client";

// Phiếu đã gieo của Dự Đoán Phiên Mai (#103): con dấu ĐÃ GIEO HẠT, 3 lựa chọn, đồng hồ tới giờ chốt sổ (đổi được) hoặc
// tới giờ có kết quả (đã khóa), nút Thay đổi lựa chọn; bên dưới là phiếu gần nhất đã khóa (chờ kết quả hoặc đã chấm).
import { Clock3, Hourglass, Lock, Pencil, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { fmtCountdown, fmtDate, fmtDateShort, fmtHourMinute, fmtInt, fmtWeekdayDate } from "@/lib/format";
import { MAX_SEEDS, optionLabel, outcomeOf, QUESTION_IDS, type PulseOutcome, type PulseView } from "@/lib/games/pulse";

const SHORT = ["VN-Index", "Dòng tiền", "Thanh khoản HOSE"];

export function PulseTicket({ data, remain, onEdit }: { data: PulseView; remain: number | null; onEdit: () => void }) {
  const s = data.session;
  const mine = data.mine!;
  const open = s.status === "open";
  return (
    <section aria-labelledby="pulse-ticket" className="relative flex animate-game-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-28 -right-20 size-72 rounded-full bg-pos/10 blur-3xl" />
      <span aria-hidden className="absolute top-5 right-4 rotate-[-8deg] rounded-md border-2 border-pos/70 px-2.5 py-1 font-mono text-xs font-black tracking-widest text-pos/80 uppercase sm:right-6 sm:text-sm">
        Đã gieo hạt
      </span>
      <div className="relative flex flex-col gap-1 px-4 pt-6 pb-4 pr-36 sm:px-7 sm:pr-48">
        <p className="m-0 font-mono text-xs font-semibold tracking-wider text-pos">PHIẾU DỰ ĐOÁN</p>
        <h1 id="pulse-ticket" className="m-0 text-[22px] leading-tight font-bold text-fg sm:text-[26px]">Phiên {fmtWeekdayDate(s.day)}</h1>
        <p className="m-0 text-sm text-fg-2">
          Quay lại vào {fmtHourMinute(s.results_at)} {fmtWeekdayDate(s.day)} để nhận tới +{MAX_SEEDS} Hạt Mầm.
        </p>
      </div>

      <ol className="relative m-0 grid list-none grid-cols-1 gap-2 px-4 p-0 sm:grid-cols-3 sm:px-7">
        {QUESTION_IDS.map((q, i) => (
          <li key={q} className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised px-3 py-2.5">
            <span className="text-xs text-muted">{i + 1}. {SHORT[i]}</span>
            <span className="text-[15px] font-semibold text-fg">{optionLabel(data.questions, q, mine[q])}</span>
          </li>
        ))}
      </ol>

      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className={cx("grid size-9 place-items-center rounded-full", open ? "bg-pos/15 text-pos" : "bg-raised text-muted")}>
            {open ? <Hourglass className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
          </span>
          <div className="leading-tight">
            <p className="m-0 font-mono text-lg font-bold text-fg tabular-nums" role="timer">{fmtCountdown(remain)}</p>
            <p className="m-0 text-xs text-muted">
              {open ? `Đổi được tới ${fmtHourMinute(s.lock_at)} ${fmtDateShort(s.lock_at)}` : "Đã chốt sổ, chờ kết quả"}
            </p>
          </div>
        </div>
        {open && (
          <Button variant="ghost" onClick={onEdit} className="inline-flex items-center gap-2"><Pencil className="size-4" aria-hidden />Thay đổi lựa chọn</Button>
        )}
      </div>
    </section>
  );
}

/** Phiếu gần nhất đã khóa (phiên trước): chờ kết quả hoặc đã chấm, mở lại màn đối chiếu. */
export function LastBallot({ data, onOpen }: { data: PulseView; onOpen: (o: PulseOutcome) => void }) {
  const last = data.last!;
  const out = outcomeOf(last);
  return (
    <Card labelledBy="pulse-last" className="gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pulse-last" className="m-0 text-sm font-semibold text-fg">Phiếu phiên {fmtDate(last.day)}</h2>
        {out
          ? <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-medal-gold tabular-nums"><Sprout className="size-4" aria-hidden />Đúng {out.correct}/3 · +{fmtInt(out.seeds)}</span>
          : <span className="inline-flex items-center gap-1 text-xs text-muted"><Clock3 className="size-3.5" aria-hidden />Có kết quả sau {fmtHourMinute(last.results_at)} {fmtDateShort(last.results_at)}</span>}
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-1 p-0 text-sm sm:grid-cols-3">
        {QUESTION_IDS.map((q, i) => (
          <li key={q} className="truncate text-fg-2">
            <span className="text-muted">{SHORT[i]}: </span>
            <span className={cx(out ? (out.hits[q] ? "text-pos" : "text-neg") : "text-fg")}>{optionLabel(data.questions, q, last.picks[q])}</span>
          </li>
        ))}
      </ul>
      {out && <Button variant="ghost" onClick={() => onOpen(out)} className="w-fit">Xem đối chiếu kết quả</Button>}
    </Card>
  );
}
