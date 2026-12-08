"use client";

// Mission Briefing của Tín Hiệu Vĩ Mô (#103): giới thiệu, 3 bước chơi, bảng hệ số Combo Streak, luật Hạt Mầm, kỷ lục ở trình
// duyệt và nút Bắt đầu. Số liệu minh họa, không khuyến nghị mua bán.
import { ArrowRight, Award, Clock3, Flame, Newspaper, Radio, Route, Sprout, Target } from "lucide-react";
import { fmtInt } from "@/lib/format";
import {
  BASE_POINTS, COMBO, MAX_SEEDS, PERFECT_BONUS, PERFECT_TITLE, ROUNDS, ROUND_SECONDS, SECOND_POINTS, SEEDS_PER_HIT, fmtCombo,
} from "@/lib/games/macroSignal";

const STEPS = [
  { icon: Newspaper, title: "Đọc bản tin khẩn", body: "Lãi suất, tỷ giá, CPI, PMI, tín dụng... chỉ số nào đang đổi chiều?" },
  { icon: Target, title: "Chọn nhóm ngành", body: "Bấm hoặc gõ phím 1, 2, 3 cho nhóm hưởng lợi trực tiếp và mạnh nhất." },
  { icon: Route, title: "Lần chuỗi truyền dẫn", body: "Xem cú hích đi qua chi phí, doanh thu thế nào để tới ngành đó." },
];

export function SignalBriefing({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="signal-title" className="game-card relative mx-auto w-full max-w-[1040px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-signal/12 blur-3xl" />
      <div className="relative grid gap-6 p-4 sm:p-7 md:grid-cols-[1.15fr_1fr] md:gap-8">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-signal/40 bg-game-signal/10 px-2.5 py-0.5 text-xs font-semibold text-game-signal">
              <Radio className="size-3.5" aria-hidden />Sóng Ngành Nào Lên?
            </span>
            <h1 id="signal-title" className="m-0 text-[28px] leading-tight font-black tracking-tight text-fg sm:text-[34px]">Tín Hiệu Vĩ Mô</h1>
            <p className="m-0 max-w-[56ch] text-[15px] leading-relaxed text-fg-2">
              Năm bản tin vĩ mô khẩn của Việt Nam và thế giới. Mỗi bản tin là một cú hích: đọc chỉ số, đoán nhóm ngành hưởng
              lợi mạnh nhất, rồi xem dòng chảy truyền dẫn từ vĩ mô tới doanh nghiệp.
            </p>
          </div>

          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.title} className="flex items-start gap-3 rounded-xl border border-line bg-raised px-3.5 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-game-signal/12 font-mono text-sm font-black text-game-signal tabular-nums">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-fg"><Icon className="size-4 text-game-signal" aria-hidden />{s.title}</span>
                    <span className="text-[13px] leading-snug text-fg-2">{s.body}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" autoFocus onClick={onStart}
              className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg bg-pos px-6 text-[15px] font-black text-on-pos shadow-[0_4px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-pos-dim)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
              Bắt đầu nhận bản tin <ArrowRight className="size-4" aria-hidden />
            </button>
            <span className="text-sm text-muted">Kỷ lục: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b> điểm</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Newspaper} value={`${ROUNDS} vòng`} label="mỗi ván" />
            <Fact icon={Clock3} value={`${ROUND_SECONDS} giây`} label="mỗi vòng" />
            <Fact icon={Sprout} value={`+${MAX_SEEDS}`} label="Hạt Mầm tối đa" />
          </ul>
          <div>
            <h2 className="m-0 mb-2 flex items-center gap-1.5 text-sm font-semibold text-fg"><Flame className="size-4 text-game-signal" aria-hidden />Combo Streak</h2>
            <ul className="m-0 grid list-none grid-cols-5 gap-1.5 p-0" aria-label="Hệ số theo số câu đúng liên tiếp">
              {COMBO.map((m, i) => (
                <li key={m} className="flex flex-col items-center gap-0.5 rounded-lg bg-sunken px-1 py-2">
                  <span className="font-mono text-[15px] font-black text-game-signal tabular-nums">{fmtCombo(m)}</span>
                  <span className="text-[11px] text-muted tabular-nums">{i + 1} liên tiếp</span>
                </li>
              ))}
            </ul>
            <p className="m-0 mt-2 text-xs leading-relaxed text-muted">
              Câu đúng được <b className="font-mono text-fg tabular-nums">{fmtInt(BASE_POINTS)}</b> điểm nhân hệ số, cộng
              <b className="font-mono text-fg tabular-nums"> {fmtInt(SECOND_POINTS)}</b> điểm cho mỗi giây còn lại. Sai hoặc hết giờ thì mất chuỗi.
            </p>
          </div>
          <div className="rounded-xl border border-medal-gold/40 bg-medal-gold/8 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0 flex items-center gap-1.5 font-bold text-fg"><Award className="size-4 text-medal-gold" aria-hidden />Danh hiệu {PERFECT_TITLE}</p>
            <p className="m-0">
              Mỗi câu đúng: <b className="font-mono text-fg tabular-nums">+{SEEDS_PER_HIT}</b> Hạt Mầm. Đúng đủ {ROUNDS}/{ROUNDS}: thêm
              <b className="font-mono text-fg tabular-nums"> +{PERFECT_BONUS}</b> và danh hiệu.
            </p>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Số liệu là minh họa, không phải số của một kỳ công bố. Trò chơi dạy cách đọc tín hiệu vĩ mô, không phải khuyến nghị
            mua bán nhóm ngành hay cổ phiếu nào.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-game-signal" aria-hidden />
      <span className="text-base leading-tight font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
