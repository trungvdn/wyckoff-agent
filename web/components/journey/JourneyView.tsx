"use client";

import { type ReactNode, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, claimJourneyStage } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import type { Journey, JourneyStage } from "@/lib/types";
import { SPLIT } from "./layout";
import { NextStep } from "./NextStep";
import { type Celebration, RewardDialog } from "./RewardDialog";
import { StageDetail } from "./StageDetail";
import { Staircase } from "./Staircase";
import { StudyRhythm } from "./StudyRhythm";

/** Chặng mở sẵn: đang chờ nhận thưởng, không có thì đang làm, xong hết thì chặng cuối. */
function focusStage(data: Journey): string {
  const s = data.stages.find((x) => x.claimable) ?? data.stages.find((x) => x.status === "current") ?? data.stages[data.stages.length - 1];
  return s.id;
}

function Fact({ label, value, total }: { label: string; value: number; total: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="m-0 text-xl leading-tight font-semibold text-fg tabular-nums">{fmtInt(value)}<span className="text-sm font-normal text-muted">/{total}</span></dd>
    </div>
  );
}

/** /hanh-trinh (#95, docs/journey.md): việc tiếp theo cạnh bậc thang 5 chặng, chi tiết chặng đang chọn, nhịp học, chứng nhận. */
export function JourneyView({ initial, certificates }: { initial: Journey; certificates: ReactNode }) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState(() => focusStage(initial));
  const [busy, setBusy] = useState(false);
  // Lỗi nhận thưởng chỉ báo cạnh đúng nút vừa bấm: đầu trang hoặc chi tiết chặng
  const [error, setError] = useState<{ at: "next" | "detail"; text: string } | null>(null);
  const [reward, setReward] = useState<Celebration | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const detail = useRef<HTMLElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);

  const missions = data.stages.reduce((n, s) => n + s.missions.length, 0);
  const done = data.stages.reduce((n, s) => n + s.done_count, 0);

  const select = (id: string) => {
    setSelected(id);
    setError(null);
  };
  const show = (stage: JourneyStage) => {
    select(stage.id);
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    detail.current?.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
    detailHeading.current?.focus({ preventScroll: true });
  };
  const claim = async (id: string, at: "next" | "detail") => {
    setBusy(true);
    setError(null);
    try {
      const next = await claimJourneyStage(id);
      const stage = data.stages.find((s) => s.id === id);
      const upcoming = stage && next.stages[stage.number];
      setReward({
        title: stage ? `Xong chặng ${fmtInt(stage.number)}: ${stage.title}` : "Đã nhận thưởng giữa đường",
        note: !stage ? "Phần thưởng đã vào hành trình của bạn." : upcoming ? `Chặng ${fmtInt(upcoming.number)}, ${upcoming.title}, đã mở.` : "Bạn đã đi hết năm chặng.",
        xp: next.xp - data.xp, gems: next.gems - data.gems,
      });
      setData(next);
      setSelected(focusStage(next));
    } catch (err) {
      setError({ at, text: err instanceof ApiError && err.status < 500 ? err.message : "Chưa nhận được thưởng. Kiểm tra kết nối rồi thử lại." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h1 className="m-0 text-2xl font-bold tracking-tight text-fg sm:text-[28px]">Hành trình</h1>
        <dl className="m-0 flex gap-7">
          <Fact label="Nhiệm vụ" value={done} total={fmtInt(missions)} />
          <Fact label="Kinh nghiệm" value={data.xp} total={`${fmtInt(data.xp_total)} XP`} />
          <Fact label="Ngọc" value={data.gems} total={fmtInt(data.gems_total)} />
        </dl>
      </div>
      <div className={cx(SPLIT, "items-center pb-2")}>
        <NextStep data={data} busy={busy} error={error?.at === "next" ? error.text : null} headingRef={heading} onClaim={(id) => claim(id, "next")} onShow={show} />
        <Staircase stages={data.stages} selected={selected} onSelect={select} />
      </div>
      <StageDetail stages={data.stages} selected={selected} busy={busy} error={error?.at === "detail" ? error.text : null} sectionRef={detail} headingRef={detailHeading} onClaim={(id) => claim(id, "detail")} onSelect={select} />
      <div className="grid gap-12 py-3 wide:grid-cols-2 wide:gap-[72px]">
        <StudyRhythm streak={data.streak} rhythm={data.rhythm} />
        {certificates}
      </div>
      <p className="m-0 border-t border-line pt-4 text-[13px] text-muted">XP và Ngọc ghi nhận quá trình học, không đổi ra tiền hay gói dịch vụ và không tính theo lãi lỗ.</p>
      {reward && <RewardDialog reward={reward} onClose={() => { setReward(null); heading.current?.focus({ preventScroll: true }); }} />}
    </main>
  );
}
