"use client";

// Thanh trạng thái của Dự Đoán Phiên Mai (#103), cùng kiểu thanh trạng thái Thám Tử Báo Cáo Tài Chính: tên trò, Câu N/3,
// chuỗi điểm danh, Hạt Mầm, đồng hồ đếm tới giờ chốt sổ (đỏ ở 10 phút cuối) và tiến độ 3 câu (bấm để quay lại câu đó).
import { Check, Flame, Hourglass, Sprout, TrendingUp } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtCountdown, fmtDateShort, fmtHourMinute, fmtInt } from "@/lib/format";
import { optionLabel, QUESTION_IDS, type PulsePicks, type PulseQuestion } from "@/lib/games/pulse";

const WARN_MS = 10 * 60 * 1000;
const SHORT = ["VN-Index", "Dòng tiền", "Thanh khoản"];

export function PulseHud({ step, picks, questions, streak, seeds, remain, lockAt, onStep }: {
  /** Bước đang mở: 0–2 là câu hỏi, 3 là xem lại phiếu */
  step: number;
  picks: Partial<PulsePicks>;
  questions: PulseQuestion[];
  streak: number;
  seeds: number;
  remain: number | null;
  lockAt: string;
  onStep: (i: number) => void;
}) {
  const warn = remain != null && remain <= WARN_MS;
  return (
    <section aria-label="Trạng thái phiếu dự đoán" className="relative overflow-hidden rounded-xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-pos/8 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-pos/40 bg-pos/10 text-pos sm:grid">
            <TrendingUp className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Dự Đoán Phiên Mai</h1>
            <p className="m-0 text-[13px] text-fg-2">
              {step < 3
                ? <>Câu <span className="font-semibold text-fg tabular-nums">{step + 1}/3</span></>
                : <span className="font-semibold text-fg">Xem lại phiếu</span>}
            </p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0">
          <Stat icon={<Flame className="size-4" aria-hidden />} tone="bg-neg/15 text-neg" value={`${fmtInt(streak)} ngày`} label="Chuỗi" />
          <Stat icon={<Sprout className="size-4" aria-hidden />} tone="bg-medal-gold/15 text-medal-gold" value={fmtInt(seeds)} label="Hạt Mầm" mono />
          <div className="col-span-2 flex min-w-0 items-center gap-1.5 border-t border-line/60 pt-2 sm:col-span-1 sm:gap-2 sm:border-0 sm:pt-0" role="timer" aria-label={`Chốt sổ sau ${fmtCountdown(remain)}`}>
            <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", warn ? "bg-neg/15 text-neg" : "bg-pos/15 text-pos")}>
              <Hourglass className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 items-baseline gap-2 leading-tight sm:block">
              <p className={cx("m-0 font-mono text-[15px] whitespace-nowrap font-bold tabular-nums sm:text-lg", warn ? "text-neg" : "text-fg")}>{fmtCountdown(remain)}</p>
              <p className="m-0 text-xs whitespace-nowrap text-muted">Chốt {fmtHourMinute(lockAt)} {fmtDateShort(lockAt)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-line px-3 pt-2.5 pb-3 sm:px-5">
        <div className="mb-2 flex items-center justify-between text-xs text-muted">
          <span className="hidden sm:inline">Tiến độ phiếu</span>
          <span className="tabular-nums">Đã chọn {QUESTION_IDS.filter((q) => picks[q]).length}/3 câu</span>
        </div>
        <ol className="m-0 grid list-none grid-cols-3 gap-1.5 p-0" aria-label="Các câu hỏi">
          {QUESTION_IDS.map((q, i) => {
            const done = !!picks[q];
            const current = i === step;
            return (
              <li key={q}>
                <button type="button" onClick={() => onStep(i)} aria-current={current ? "step" : undefined}
                  aria-label={`Câu ${i + 1}, ${SHORT[i]}: ${done ? optionLabel(questions, q, picks[q]) : "chưa chọn"}`}
                  className="flex min-h-10 w-full cursor-pointer flex-col justify-center gap-1 rounded py-1.5 text-left focus-visible:outline-2 focus-visible:outline-pos">
                  <span className={cx("h-1.5 w-full rounded-full transition-colors duration-300", done ? "bg-pos" : current ? "bg-pos/50" : "bg-line")} />
                  <span className={cx("flex min-w-0 items-center gap-1 text-xs", current ? "font-semibold text-fg" : "text-muted")}>
                    {done && <Check className="size-3 shrink-0 text-pos" aria-hidden />}
                    <span className="truncate">{i + 1}. {SHORT[i]}{done ? <span className="hidden text-fg-2 sm:inline">: {optionLabel(questions, q, picks[q])}</span> : null}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Stat({ icon, tone, value, label, mono }: { icon: React.ReactNode; tone: string; value: string; label: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", tone)}>{icon}</span>
      <div className="leading-tight">
        <p className={cx("m-0 text-[15px] font-bold whitespace-nowrap text-fg tabular-nums sm:text-lg", mono && "font-mono")}>{value}</p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">{label}</p>
      </div>
    </div>
  );
}
