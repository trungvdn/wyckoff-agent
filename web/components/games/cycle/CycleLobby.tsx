"use client";

// Sảnh chờ của Vòng Quay Khủng Hoảng (#103): tên, ba con số của ván, 4 lớp tài sản, danh hiệu và Hạt Mầm, lượt thưởng
// còn trong ngày; có ván đang dở thì cho chơi tiếp.
import { ArrowRight, BadgeCheck, CalendarRange, Play, RotateCcw, Sprout, Wallet } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { ASSET_IDS, ASSET_META, type CycleHome } from "@/lib/games/cycle";

const STEPS = [
  "Đọc bản tin vĩ mô của quý: lãi suất, lạm phát, tâm lý thị trường.",
  "Chia 100% vốn vào 4 lớp tài sản bằng thanh trượt, rồi chốt danh mục.",
  "Xem lợi suất thật của quý, nhận xét của Cố vấn Paper2Pro và đi tiếp tới hết 8 quý.",
];

export function CycleLobby({ home, busy, onStart, onResume }: {
  home: CycleHome | null; busy: boolean; onStart: () => void; onResume: () => void;
}) {
  const active = home?.active;
  // Có ván dở: bấm Ván mới lần đầu chỉ hỏi lại, lần hai mới bỏ ván dở
  const [confirmNew, setConfirmNew] = useState(false);
  const capital = home?.rules.capital ?? 1_000_000_000;
  return (
    <section aria-labelledby="cycle-title" className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-accent/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-game-accent/40 bg-game-accent/10 px-2.5 py-0.5 text-xs font-semibold text-game-accent">Market Cycle Survivor</span>
            <h1 id="cycle-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Vòng Quay Khủng Hoảng</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">
              Bạn là giám đốc quỹ với <b className="font-mono text-fg tabular-nums">{fmtMoney(capital)}</b>. Phục hồi, bùng nổ, lạm phát, khủng hoảng, tạo đáy:
              phân bổ tài sản thế nào để sống sót qua cả chu kỳ?
            </p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={CalendarRange} value="8 quý" label="một chu kỳ" />
            <Fact icon={Wallet} value="4 lớp" label="tài sản" />
            <Fact icon={Sprout} value="+25" label="Hạt Mầm tối đa" />
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            {active ? (
              <>
                <Button autoFocus onClick={onResume} disabled={busy} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
                  <Play className="size-4" aria-hidden />Chơi tiếp quý {active.quarter + 1}/{active.quarters}
                </Button>
                <Button variant="ghost" onClick={() => (confirmNew ? onStart() : setConfirmNew(true))} disabled={busy} className="inline-flex h-12 items-center gap-2 px-4">
                  <RotateCcw className="size-4" aria-hidden />{confirmNew ? "Bỏ ván dở, chơi ván mới" : "Ván mới"}
                </Button>
              </>
            ) : (
              <Button autoFocus onClick={onStart} disabled={busy || !home} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
                Bắt đầu chu kỳ <ArrowRight className="size-4" aria-hidden />
              </Button>
            )}
          </div>
          <p className="m-0 text-sm text-muted">
            Kỷ lục: <b className="font-mono text-fg tabular-nums">{home?.best_pct == null ? "—" : fmtPct2(home.best_pct)}</b>
            <span aria-hidden> · </span>
            Lượt có thưởng hôm nay: <b className="font-mono text-fg tabular-nums">{home ? `${fmtInt(home.rewards_left)}/${fmtInt(home.daily_rewards)}` : "—"}</b>
            <span aria-hidden> · </span>
            Hạt Mầm: <b className="font-mono text-fg tabular-nums">{home ? fmtInt(home.seeds) : "—"}</b>
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cách chơi</h2>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map((s, i) => (
                <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-game-accent">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">4 lớp tài sản</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
              {ASSET_IDS.map((k) => {
                const m = ASSET_META[k];
                const Icon = m.icon;
                return (
                  <li key={k} className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised px-2.5 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg"><Icon className="size-3.5" style={{ color: m.color }} aria-hidden />{m.short}</span>
                    <span className="text-[11px] leading-snug text-muted">{m.note}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Danh hiệu cuối chu kỳ</h2>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {(home?.rules.titles ?? []).map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-xs text-fg-2">
                  <BadgeCheck className="size-3.5 shrink-0 text-game-accent" aria-hidden />
                  <span className="min-w-0 flex-1"><b className="text-fg">{t.label}</b> · {t.rule}</span>
                  <span className="font-mono text-medal-gold tabular-nums">+{fmtInt(t.seeds)}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Sự kiện và lợi suất là mô phỏng hư cấu, không phải dự báo hay khuyến nghị mua bán. Hạt Mầm cộng vào sổ chung của
            mục Trò chơi, tối đa {fmtInt(home?.daily_rewards ?? 3)} ván có thưởng mỗi ngày.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Wallet; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-game-accent" aria-hidden />
      <span className="text-base font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
