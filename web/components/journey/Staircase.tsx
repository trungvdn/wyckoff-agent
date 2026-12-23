// Bậc thang của Hành trình: mỗi chặng một bậc, mỗi ô trong bậc là một nhiệm vụ. Mặt bậc cao theo XP cộng dồn khi xong
// chặng; ô dâng theo tiến độ của nhiệm vụ, kể cả nhiệm vụ làm trước ở chặng chưa tới. Bấm một bậc để xem chặng đó.
import { Check, Gift } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { JourneyStage } from "@/lib/types";
import { STAIR_H, STAIR_TOP } from "./layout";

function status(s: JourneyStage): { text: string; tone: string } | null {
  if (s.claimable) return { text: "Chờ nhận thưởng", tone: "text-medal-gold-fg" };
  if (s.status === "done") return { text: "Đã xong", tone: "text-pos" };
  if (s.status === "current") return { text: `Đang làm, ${fmtInt(s.done_count)}/${fmtInt(s.missions.length)}`, tone: "text-pos" };
  return null;
}

export function Staircase({ stages, selected, onSelect }: { stages: JourneyStage[]; selected: string; onSelect: (id: string) => void }) {
  const total = stages.reduce((n, s) => n + s.xp, 0);
  const nextMission = stages.find((s) => s.status === "current")?.missions.find((m) => !m.done)?.id;
  const reach = stages.map((_, i) => stages.slice(0, i + 1).reduce((n, s) => n + s.xp, 0));
  return (
    <div className="min-w-0 self-end">
      <div role="group" aria-label="Các chặng của hành trình" className={cx("grid border-b border-line-strong", STAIR_H)}
        style={{ gridTemplateColumns: stages.map((s) => `minmax(0,${s.missions.length}fr)`).join(" ") }}>
        {stages.map((s, i) => {
          const label = status(s);
          const locked = s.status === "locked";
          return (
            <button key={s.id} type="button" aria-pressed={s.id === selected} onClick={() => onSelect(s.id)}
              aria-label={`Chặng ${s.number}: ${s.title}, ${label?.text ?? "chưa tới"}, ${fmtInt(s.done_count)} trong ${fmtInt(s.missions.length)} nhiệm vụ, tới ${fmtInt(reach[i])} XP`}
              className="group relative flex h-full min-w-0 cursor-pointer flex-col justify-end rounded-t-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
              <span className="block px-1 pb-2 sm:px-2.5 sm:pb-3">
                <span className={cx("block text-[15px] leading-tight font-semibold text-balance", locked ? "text-muted group-hover:text-fg" : "text-fg")}>
                  <span className="flex items-center gap-1 sm:hidden">{fmtInt(s.number)}{s.claimable && <Gift className="size-3.5 text-medal-gold-fg" />}</span><span className="max-sm:hidden">{s.title}</span>
                </span>
                {label && <span className={cx("mt-1 block text-[13px] font-medium max-sm:hidden", label.tone)}>{label.text}</span>}
                <span className="mt-0.5 block text-[13px] text-muted tabular-nums">{fmtInt(reach[i])} XP</span>
              </span>
              <span className={cx("flex gap-0.5 border-t-[3px] pr-0.5", s.claimable ? "border-medal-gold-fg" : locked ? "border-line-strong" : "border-pos")}
                style={{ height: `${(reach[i] / total) * STAIR_TOP * 100}%` }}>
                {s.missions.map((m) => {
                  const done = m.done || s.claimed;
                  return (
                    <span key={m.id} className="relative flex-1 overflow-hidden bg-raised transition-colors group-hover:bg-line-strong">
                      <span className={cx("absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out", done ? "bg-pos" : "bg-journey-part")}
                        style={{ height: `${done ? 100 : (m.count / m.target) * 100}%` }} />
                      {done && <Check strokeWidth={3} className="absolute top-1.5 left-1/2 size-3 -translate-x-1/2 text-on-pos sm:top-2 sm:size-4" />}
                      {m.id === nextMission && <span className="absolute inset-0 border-2 border-t-0 border-pos" />}
                    </span>
                  );
                })}
              </span>
              {s.id === selected && <span className="absolute right-0.5 -bottom-[5px] left-0 h-1 rounded-b-sm bg-fg" />}
            </button>
          );
        })}
      </div>
      <p className="mt-3.5 mb-0 text-[13px] text-muted">Mỗi ô là một nhiệm vụ. Bậc cao theo số XP cộng dồn khi xong chặng.</p>
    </div>
  );
}
