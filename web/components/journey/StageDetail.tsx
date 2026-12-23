// Chi tiết chặng đang chọn: mục tiêu, phần thưởng và từng nhiệm vụ kèm tiến độ, link tới tính năng để làm.
import { ArrowRight, Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Ref } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { JourneyMission, JourneyStage } from "@/lib/types";
import { SPLIT } from "./layout";
import { ClaimButton, MissionMeter, Reward } from "./NextStep";

const stepBtn = "grid size-11 cursor-pointer place-items-center rounded-lg border border-line-strong text-fg transition-colors hover:border-pos/60 hover:text-pos-hover aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:border-line-strong aria-disabled:hover:text-fg";

function MissionRow({ mission, done }: { mission: JourneyMission; done: boolean }) {
  return (
    <li className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line py-4 first:border-t sm:grid-cols-[24px_minmax(0,1fr)_auto]">
      <span className={cx("grid size-6 place-items-center rounded-full", done ? "bg-pos text-on-pos" : "border-2 border-field-line")}>
        {done && <Check aria-hidden="true" className="size-4" strokeWidth={3} />}
        <span className="sr-only">{done ? "Đã xong" : "Chưa xong"}</span>
      </span>
      <div className="min-w-0">
        <h3 className={cx("m-0 text-base leading-snug font-medium", done ? "text-muted" : "text-fg")}>{mission.title}</h3>
        {!done && <p className="mt-0.5 mb-0 text-sm leading-relaxed text-muted">{mission.why}</p>}
        {!done && mission.target > 1 && <MissionMeter mission={mission} className="mt-2 max-w-64" />}
      </div>
      {!done && (
        <Link href={mission.href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-pos underline-offset-4 hover:underline max-sm:col-start-2 max-sm:w-fit">
          {mission.action}<ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </li>
  );
}

export function StageDetail({ stages, selected, busy, error, sectionRef, headingRef, onClaim, onSelect }: {
  stages: JourneyStage[];
  selected: string;
  busy: boolean;
  error: string | null;
  sectionRef: Ref<HTMLElement>;
  headingRef: Ref<HTMLHeadingElement>;
  onClaim: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const i = Math.max(0, stages.findIndex((s) => s.id === selected));
  const s = stages[i];
  const state = s.claimable ? "chờ nhận thưởng" : s.status === "done" ? "đã xong" : s.status === "current" ? "đang làm" : `mở khi xong chặng ${fmtInt(i)}`;
  return (
    // Nền thẻ tràn hết bề ngang màn hình bằng bóng đổ cắt theo chiều dọc, nội dung vẫn thẳng lưới trang
    <section ref={sectionRef} aria-labelledby="chang-h"
      className="scroll-mt-28 bg-surface py-9 shadow-[0_0_0_100vmax_var(--color-surface)] [clip-path:inset(0_-100vmax)] sm:py-10">
      <div className={SPLIT}>
        <div className="flex min-w-0 flex-col items-start gap-3">
          {/* Nút chuyển chặng nằm trên phần nội dung dài ngắn khác nhau nên đứng yên khi bấm liên tiếp. `aria-disabled` thay
              `disabled` để nút đang focus không mất focus khi tới chặng đầu, chặng cuối */}
          <div className="flex w-full items-center justify-between gap-4">
            <p aria-live="polite" className="m-0 text-sm text-muted">Chặng {fmtInt(s.number)} trong {fmtInt(stages.length)}, {state}<span className="sr-only">: {s.title}</span></p>
            <div className="flex flex-none gap-2">
              <button type="button" aria-label="Chặng trước" aria-disabled={i === 0} onClick={() => i > 0 && onSelect(stages[i - 1].id)}
                className={stepBtn}><ChevronLeft size={18} aria-hidden="true" /></button>
              <button type="button" aria-label="Chặng sau" aria-disabled={i === stages.length - 1} onClick={() => i < stages.length - 1 && onSelect(stages[i + 1].id)}
                className={stepBtn}><ChevronRight size={18} aria-hidden="true" /></button>
            </div>
          </div>
          <h2 id="chang-h" ref={headingRef} tabIndex={-1} className="m-0 outline-none text-2xl leading-tight font-semibold tracking-tight text-fg">{s.title}</h2>
          <p className="m-0 max-w-[52ch] text-[15px] leading-relaxed text-fg-2">{s.goal}</p>
          <Reward xp={s.xp} gems={s.gems} note={s.claimed ? "đã nhận" : undefined} />
          {s.status === "locked" && <p className="m-0 text-sm text-muted">Bạn có thể làm trước, tiến độ vẫn được tính.</p>}
          {s.claimable && <ClaimButton busy={busy} error={error} onClaim={() => onClaim(s.id)} />}
        </div>
        <ul className="m-0 list-none self-start p-0">
          {s.missions.map((m) => <MissionRow key={m.id} mission={m} done={m.done || s.claimed} />)}
        </ul>
      </div>
    </section>
  );
}
