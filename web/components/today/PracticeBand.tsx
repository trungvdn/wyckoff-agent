// Học và luyện: nhiệm vụ kế tiếp của Hành trình, Dự đoán phiên mai, giải đấu. Ba cột ngăn bằng đường kẻ, mỗi cột một việc.
import type { ReactNode } from "react";
import { fmtChangePct, fmtDateShort, fmtInt } from "@/lib/format";
import { contestHref, CONTESTS_HREF, JOURNEY_HREF, PULSE_GAME_HREF } from "@/lib/market";
import type { TodayData } from "@/lib/today";
import { MoreLink, PartError } from "./parts";

function Col({ label, title, children, href, action }: { label: string; title: ReactNode; children: ReactNode; href?: string; action?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 border-line py-5 max-wide:border-b max-wide:last:border-b-0 wide:border-r wide:px-7 wide:first:pl-0 wide:last:border-r-0 wide:last:pr-0">
      <h3 className="m-0 text-[13px] font-medium text-muted">{label}</h3>
      <p className="m-0 text-[17px] leading-snug font-semibold text-pretty text-fg tabular-nums">{title}</p>
      <div className="flex flex-1 flex-col gap-3 text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">{children}</div>
      {href && action && <MoreLink href={href} className="-mb-2 self-start">{action}</MoreLink>}
    </div>
  );
}

export function PracticeBand({ learn, pulse, contest, onRetry }: Pick<TodayData, "learn" | "pulse" | "contest"> & { onRetry: () => void }) {
  const l = learn.ok ? learn.data : null;
  const p = pulse.ok ? pulse.data : null;
  const c = contest.ok ? contest.data : null;
  return (
    <section aria-labelledby="hoc-va-luyen" className="flex min-w-0 flex-col">
      <h2 id="hoc-va-luyen" className="m-0 border-b border-line pb-3 text-xl font-semibold tracking-tight text-fg sm:text-[22px]">Học và luyện</h2>
      <div className="grid grid-cols-1 border-b border-line wide:grid-cols-3">
        {l ? (
          <Col label="Hành trình đầu tư" title={l.mission?.title ?? (l.stage ? `Đã xong chặng ${l.stage.title}` : "Đã xong mọi chặng")}
            href={l.mission?.href ?? JOURNEY_HREF} action={l.mission?.action ?? "Mở Hành trình"}>
            <div className="flex flex-col gap-2 pt-1">
              <div role="progressbar" aria-label="Nhiệm vụ đã xong" aria-valuemin={0} aria-valuemax={l.total} aria-valuenow={l.done} className="h-1.5 overflow-hidden rounded-full bg-raised">
                <span className="block h-full rounded-full bg-pos" style={{ width: `${l.total ? (l.done / l.total) * 100 : 0}%` }} />
              </div>
              <span>{l.done}/{l.total} nhiệm vụ{l.stage && `, đang ở chặng ${l.stage.number}: ${l.stage.title}`}{l.streak > 1 && `, ${l.streak} ngày học liên tiếp`}.</span>
            </div>
          </Col>
        ) : !learn.ok && <Col label="Hành trình đầu tư" title="Chưa tải được"><PartError {...learn} onRetry={onRetry} /></Col>}
        {p ? (
          <Col label="Dự đoán phiên mai" title={p.voted ? `Đã gieo hạt cho phiên ${fmtDateShort(p.day)}` : p.status === "open" ? `VN-Index phiên ${fmtDateShort(p.day)} đi về đâu?` : `Mở gieo hạt lúc ${p.opens_at.slice(11, 16)}`}
            href={PULSE_GAME_HREF} action={p.voted ? "Xem phiếu" : p.status === "open" ? "Gieo hạt" : "Xem luật chơi"}>
            <span>
              {p.status === "open" ? `Chốt sổ lúc ${p.lock_at.slice(11, 16)} ngày ${fmtDateShort(p.lock_at)}.` : `Dành cho phiên ${fmtDateShort(p.day)}.`}
              {p.last?.status === "resolved" && p.last.seeds != null && ` Phiếu phiên ${fmtDateShort(p.last.day)} được ${fmtInt(p.last.seeds)} Hạt Mầm.`}
            </span>
          </Col>
        ) : !pulse.ok && <Col label="Dự đoán phiên mai" title="Chưa tải được"><PartError {...pulse} onRetry={onRetry} /></Col>}
        {contest.ok ? c ? (
          <Col label="Đấu trí bảng điện" title={c.joined && c.rank != null ? `Bạn đang hạng ${fmtInt(c.rank)}/${fmtInt(c.entrants)}` : c.name}
            href={contestHref(c.code)} action={c.joined ? "Xem bảng xếp hạng" : c.registration_open ? "Đăng ký tham gia" : "Xem giải"}>
            <span>
              {c.joined && c.rank != null && `${c.name}${c.roi_pct != null ? `, lợi suất ${fmtChangePct(c.roi_pct)}` : ""}. `}
              {c.status === "running" ? `Đã qua ${c.sessions_done}/${c.sessions} phiên, kết thúc ${fmtDateShort(c.end_day)}.` : `Bắt đầu ${fmtDateShort(c.start_day)}.`}
              {!(c.joined && c.rank != null) && ` ${fmtInt(c.entrants)} người tham gia.`}
            </span>
          </Col>
        ) : (
          <Col label="Đấu trí bảng điện" title="Chưa có giải nào đang mở" href={CONTESTS_HREF} action="Xem các giải">
            <span>Bạn có thể tự lập giải nhóm để thi cùng bạn bè.</span>
          </Col>
        ) : <Col label="Đấu trí bảng điện" title="Chưa tải được"><PartError {...contest} onRetry={onRetry} /></Col>}
      </div>
    </section>
  );
}
