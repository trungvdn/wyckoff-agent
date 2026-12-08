"use client";

// Mission Briefing của Thống Đốc Ngân Hàng (#103): chọn kịch bản (biến cố ngẫu nhiên, Khủng hoảng 2008, Khủng hoảng 2022),
// vùng an toàn của 3 chỉ số, luật thưởng và nút Nhậm chức. Số liệu mô phỏng, không khuyến nghị mua bán.
import { ArrowRight, Award, CalendarRange, Clock3, Landmark, Shuffle, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { MAX_SEEDS, METRICS, QUARTERS, QUARTER_SECONDS, SEEDS_PER_SAFE, TITLE, TITLE_BONUS, fmtMetric, type Mode } from "@/lib/games/governor";
import { CRISES } from "@/lib/games/governorEvents";

const MODES: { id: Mode; name: string; period: string; body: string; icon: typeof Shuffle }[] = [
  { id: "random", name: "Biến cố ngẫu nhiên", period: "6 trong 8 biến cố", body: "Fed, giá dầu, xuất khẩu, tín dụng nóng... mỗi lượt một thứ tự khác.", icon: Shuffle },
  ...CRISES.map((c) => ({ id: c.id as Mode, name: c.name, period: c.period, body: c.tagline, icon: CalendarRange })),
];

export function GovernorBriefing({ mode, onMode, best, onStart }: { mode: Mode; onMode: (m: Mode) => void; best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="governor-title" className="game-card relative mx-auto w-full max-w-[1040px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-governor/12 blur-3xl" />
      <div className="relative grid gap-6 p-4 sm:p-7 md:grid-cols-[1.15fr_1fr] md:gap-8">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-governor/40 bg-game-governor/10 px-2.5 py-0.5 text-xs font-semibold text-game-governor">
              <Landmark className="size-3.5" aria-hidden />Cân Bằng Lãi Suất
            </span>
            <h1 id="governor-title" className="m-0 text-[28px] leading-tight font-black tracking-tight text-fg sm:text-[34px]">Thống Đốc Ngân Hàng</h1>
            <p className="m-0 max-w-[56ch] text-[15px] leading-relaxed text-fg-2">
              Sáu quý, mỗi quý một biến cố. Bạn chỉ có một công cụ: lãi suất điều hành. Giữ tăng trưởng, lạm phát và tỷ giá
              cùng nằm trong vùng an toàn.
            </p>
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-sm font-semibold text-fg">Chọn kịch bản</legend>
            {MODES.map((m) => {
              const on = m.id === mode;
              const Icon = m.icon;
              return (
                <label key={m.id} className={cx("flex cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-3 transition-colors",
                  on ? "border-game-governor bg-game-governor/10" : "border-line bg-raised hover:border-line-strong")}>
                  <input type="radio" name="governor-mode" value={m.id} checked={on} onChange={() => onMode(m.id)} className="mt-1 size-4 accent-(--color-game-governor)" />
                  <Icon className={cx("mt-0.5 size-5 shrink-0", on ? "text-game-governor" : "text-muted")} aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-bold text-fg">
                      {m.name}<span className="font-mono text-xs font-medium text-muted tabular-nums">{m.period}</span>
                    </span>
                    <span className="text-[13px] leading-snug text-fg-2">{m.body}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" autoFocus onClick={onStart}
              className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg bg-pos px-6 text-[15px] font-black text-on-pos shadow-[0_4px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-pos-dim)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
              Nhậm chức Thống Đốc <ArrowRight className="size-4" aria-hidden />
            </button>
            <span className="text-sm text-muted">Kỷ lục: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b>/{fmtInt(MAX_SEEDS)} Hạt Mầm</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Landmark} value={`${QUARTERS} quý`} label="mỗi nhiệm kỳ" />
            <Fact icon={Clock3} value={`${QUARTER_SECONDS} giây`} label="mỗi quyết định" />
            <Fact icon={Sprout} value={`+${MAX_SEEDS}`} label="Hạt Mầm tối đa" />
          </ul>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Vùng an toàn</h2>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {METRICS.map((m) => (
                <li key={m.key} className="flex items-baseline justify-between gap-3 rounded-lg bg-sunken px-3 py-2 text-[13px]">
                  <span className="font-semibold text-fg">{m.name}</span>
                  <span className="font-mono text-fg-2 tabular-nums">{fmtMetric(m.key, m.safe[0])} đến {fmtMetric(m.key, m.safe[1])}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-medal-gold/40 bg-medal-gold/8 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0 flex items-center gap-1.5 font-bold text-fg"><Award className="size-4 text-medal-gold" aria-hidden />Danh hiệu {TITLE}</p>
            <p className="m-0">
              Mỗi quý kết thúc với cả 3 chỉ số an toàn: <b className="font-mono text-fg tabular-nums">+{SEEDS_PER_SAFE}</b>.
              An toàn đủ {QUARTERS} quý: thêm <b className="font-mono text-fg tabular-nums">+{TITLE_BONUS}</b> và danh hiệu.
            </p>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Mỗi lần điều chỉnh là 0,5 điểm %. Thanh chỉ số là mô phỏng thu nhỏ để học cách chính sách tác động; số liệu thật
            của 2008, 2022 nằm trong thẻ Thực tế lịch sử. Không phải khuyến nghị mua bán.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-game-governor" aria-hidden />
      <span className="text-base leading-tight font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
