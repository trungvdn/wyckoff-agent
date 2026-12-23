// Cột trái đầu trang Hành trình: một việc duy nhất nên làm lúc này (nhận thưởng, nhiệm vụ kế tiếp, hoặc sang chứng nhận).
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { ghostBtn, primaryBtn } from "@/components/course/parts";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { CERT_HREF } from "@/lib/market";
import type { Journey, JourneyMission, JourneyStage } from "@/lib/types";

/** Thanh tiến độ kèm số "1/3" của nhiệm vụ cần làm nhiều lần. */
export function MissionMeter({ mission, className }: { mission: JourneyMission; className?: string }) {
  return (
    <div className={cx("flex w-full items-center gap-3.5 text-sm tabular-nums", className)}>
      <span role="progressbar" aria-label={mission.title} aria-valuemin={0} aria-valuemax={mission.target} aria-valuenow={mission.count}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
        <span className="block h-full rounded-full bg-pos transition-[width] duration-500" style={{ width: `${(mission.count / mission.target) * 100}%` }} />
      </span>
      <span aria-hidden="true" className="font-semibold text-fg">{fmtInt(mission.count)}/{fmtInt(mission.target)}</span>
    </div>
  );
}

export function Reward({ xp, gems, note, className }: { xp: number; gems: number; note?: string; className?: string }) {
  return (
    <p className={cx("m-0 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-medal-gold-fg tabular-nums", className)}>
      {xp > 0 && <span>+{fmtInt(xp)} XP</span>}
      {gems > 0 && <span>+{fmtInt(gems)} Ngọc</span>}
      {note && <span className="font-normal text-muted">{note}</span>}
    </p>
  );
}

/** Nút Nhận thưởng kèm lỗi ngay bên dưới nếu lần nhận gần nhất không thành công. */
export function ClaimButton({ busy, error, onClaim }: { busy: boolean; error: string | null; onClaim: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 max-sm:w-full">
      <button type="button" disabled={busy} onClick={onClaim} className={cx(primaryBtn, "min-w-36 px-5 max-sm:w-full")}>
        {busy ? "Đang nhận…" : "Nhận thưởng"}
      </button>
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </div>
  );
}

function Frame({ kicker, title, why, headingRef, children }: { kicker: string; title: string; why: string; headingRef: Ref<HTMLHeadingElement>; children: ReactNode }) {
  return (
    <section aria-labelledby="viec-tiep" className="flex min-w-0 flex-col items-start gap-4">
      <p className="m-0 text-sm text-muted">{kicker}</p>
      <h2 id="viec-tiep" ref={headingRef} tabIndex={-1} className="m-0 text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-fg outline-none sm:text-4xl xl:text-[44px]">{title}</h2>
      <p className="m-0 max-w-[56ch] text-[15px] leading-relaxed text-fg-2">{why}</p>
      {children}
    </section>
  );
}

export function NextStep({ data, busy, error, headingRef, onClaim, onShow }: {
  data: Journey;
  busy: boolean;
  error: string | null;
  headingRef: Ref<HTMLHeadingElement>;
  onClaim: (id: string) => void;
  /** Mở chi tiết một chặng ở phần dưới */
  onShow: (stage: JourneyStage) => void;
}) {
  const waiting = data.stages.find((s) => s.claimable);
  if (waiting) {
    const next = data.stages[waiting.number];
    return (
      <Frame headingRef={headingRef} kicker={`Chặng ${fmtInt(waiting.number)} đã xong`} title={`Bạn đã hoàn thành ${waiting.title}`}
        why={`Đủ ${fmtInt(waiting.missions.length)} nhiệm vụ. ${next ? `Nhận thưởng rồi sang chặng ${fmtInt(next.number)}: ${next.title}.` : "Đây là chặng cuối của hành trình."}`}>
        <Reward xp={waiting.xp} gems={waiting.gems} note={waiting.bonus_gems > 0 ? `gồm ${fmtInt(waiting.bonus_gems)} Ngọc thưởng giữa đường` : undefined} />
        <div className="flex w-full flex-wrap items-start gap-2.5">
          <ClaimButton busy={busy} error={error} onClaim={() => onClaim(waiting.id)} />
          {next && <button type="button" onClick={() => onShow(next)} className={cx(ghostBtn, "max-sm:w-full")}>Xem chặng {fmtInt(next.number)}</button>}
        </div>
      </Frame>
    );
  }
  // Chặng đã nhận thưởng từ trước mà phần thưởng giữa đường còn sót (docs/journey.md#phần-thưởng)
  const chest = data.chests.find((c) => c.claimable);
  if (chest) {
    return (
      <Frame headingRef={headingRef} kicker={chest.title} title="Bạn còn một phần thưởng chưa nhận" why="Phần thưởng này dành cho chặng bạn đã hoàn thành trước đó.">
        <Reward xp={chest.xp} gems={chest.gems} />
        <ClaimButton busy={busy} error={error} onClaim={() => onClaim(chest.id)} />
      </Frame>
    );
  }
  const stage = data.stages.find((s) => s.status === "current");
  const mission = stage?.missions.find((m) => !m.done);
  if (!stage || !mission) {
    return (
      <Frame headingRef={headingRef} kicker={`Đủ ${fmtInt(data.stages.length)} chặng`} title="Bạn đã đi hết hành trình"
        why="Bước tiếp theo là Chứng nhận năng lực: ba cấp, mỗi cấp có tiêu chí luyện tập và một bài thi riêng.">
        <div className="flex w-full flex-wrap gap-2.5">
          <Link href={CERT_HREF} className={cx(primaryBtn, "px-5 max-sm:w-full")}>Xem chứng nhận<ArrowRight size={16} aria-hidden="true" /></Link>
          <button type="button" onClick={() => onShow(data.stages[0])} className={cx(ghostBtn, "max-sm:w-full")}>Xem lại các chặng</button>
        </div>
      </Frame>
    );
  }
  const fresh = data.xp === 0 && data.stages.every((s) => s.missions.every((m) => m.count === 0));
  const after = data.stages.slice(stage.number - 1)
    .flatMap((s) => (s.claimed ? [] : s.missions.filter((m) => !m.done && m.id !== mission.id).map((m) => ({ stage: s.number, mission: m }))))
    .slice(0, 2);
  return (
    <Frame headingRef={headingRef} kicker={`${fresh ? "Bắt đầu từ đây" : "Việc tiếp theo"}, chặng ${fmtInt(stage.number)}: ${stage.title}`} title={mission.title} why={mission.why}>
      {mission.target > 1 && <MissionMeter mission={mission} className="max-w-sm" />}
      <div className="flex w-full flex-wrap gap-2.5">
        <Link href={mission.href} className={cx(primaryBtn, "px-5 max-sm:w-full")}>{mission.action}<ArrowRight size={16} aria-hidden="true" /></Link>
        <button type="button" onClick={() => onShow(stage)} className={cx(ghostBtn, "max-sm:w-full")}>Cả chặng {fmtInt(stage.number)}</button>
      </div>
      {after.length > 0 && (
        <div className="w-full border-t border-line pt-3">
          <p className="m-0 text-[13px] text-muted">Sau việc này</p>
          <ul className="m-0 list-none p-0">
            {after.map((x) => (
              <li key={x.mission.id} className="flex gap-3 py-2 text-sm">
                <span className="w-16 flex-none text-muted">Chặng {fmtInt(x.stage)}</span>
                <span className="min-w-0 text-fg">{x.mission.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Frame>
  );
}
