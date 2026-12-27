"use client";

// Banner của một giải tháng: trạng thái, tên giải, thời gian, nút hành động bên trái; bục ba hạng đầu bên phải. Giải Đang
// diễn ra thì bục, số phiên đi theo thanh phiên của Đường đua; giải Sắp mở hoặc chưa xếp hạng thì bục trống.
import { ArrowUpRight, BookOpen, CalendarDays, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt } from "@/lib/format";
import type { CrestTone, MonthRow } from "@/lib/contestMonth";
import { PAPER_HREF, paperHref } from "@/lib/market";
import type { ContestOverviewItem, ContestsOverview } from "@/lib/types";
import { JoinContestButton } from "../JoinContest";
import { ghostLink, primaryLink } from "../contestUi";
import { Arena, Podium } from "./Podium";

const Sep = () => <span className="h-3.5 w-px flex-none bg-line-strong" aria-hidden="true" />;

export function MonthBanner({ c, data, onRules, session, replay = false, top = [], crest, pick, children }: {
  c: ContestOverviewItem; data: ContestsOverview; onRules: () => void;
  /** Phiên đang xem, mặc định phiên đã qua; `replay`: đang xem lại phiên cũ */
  session?: number; replay?: boolean; top?: MonthRow[];
  crest?: (row: MonthRow) => { emblem: number; tone: CrestTone }; pick?: (row: MonthRow) => void;
  /** Dải số của mình, nằm cùng khung dưới banner */
  children?: ReactNode;
}) {
  const upcoming = c.status === "upcoming";
  const at = session ?? c.sessions_done;
  const left = Math.max(0, c.sessions - at);
  return (
    <div className="overflow-hidden rounded-[13px] border border-line-strong">
      <div className="ct-banner px-4 pt-5 md:flex md:h-[258px] md:items-center md:justify-between md:py-0 md:pr-[3%] md:pl-[2.6%]">
        <Arena />
        <div className="min-w-0 md:max-w-[47%]">
          <p className="m-0 flex items-center gap-3 text-[11px] font-semibold tracking-[.1em] uppercase sm:text-xs">
            <span className={cx("flex items-center gap-3", upcoming ? "text-event" : "text-pos")}>
              <span className="mx-1 size-[7px] flex-none rounded-full bg-current ring-4 ring-current/10" aria-hidden="true" />{c.status_label}
            </span>
            {!upcoming && at > 0 && (
              <><Sep /><span className="tracking-[.03em] text-muted tabular-nums">{replay ? "Xem lại phiên" : "Phiên"} {fmtInt(at)} / {fmtInt(c.sessions)}</span></>
            )}
          </p>
          <h2 id={`contest-${c.code}`} className="m-0 mt-1.5 mb-1 text-[27px] leading-[1.35] font-semibold tracking-[-.04em] md:text-[clamp(30px,3.1vw,43px)]">{c.name}</h2>
          <p className="m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] whitespace-nowrap text-fg-2 tabular-nums sm:text-xs lg:gap-x-3 lg:text-sm">
            <span className="flex items-center gap-1.5"><CalendarDays className="size-[17px] flex-none max-sm:size-3.5 md:max-lg:hidden" strokeWidth={1.8} aria-hidden="true" />{fmtDateShort(c.start_day)} – {fmtDate(c.end_day)}</span>
            <Sep />
            <span className="flex items-center gap-1.5"><Users className="size-[17px] flex-none max-sm:size-3.5 md:max-lg:hidden" strokeWidth={1.8} aria-hidden="true" />{fmtInt(c.entrants)} người chơi</span>
            <span className="contents max-[365px]:hidden"><Sep /></span>
            <span>{upcoming ? `${fmtInt(c.sessions)} phiên` : left > 0 ? `Còn ${fmtInt(left)} phiên` : "Đã qua phiên cuối"}</span>
          </p>
          <div className="mt-3.5 flex flex-wrap items-center gap-2.5 md:mt-6">
            {c.joined
              ? <Link href={paperHref(PAPER_HREF, c.code)} className={cx(primaryLink, "gap-2")}>Giao dịch trong giải<ArrowUpRight className="size-[17px]" strokeWidth={1.8} aria-hidden="true" /></Link>
              : c.registration_open && <JoinContestButton contest={c} profile={data.profile} rulesVersion={data.rules_version} />}
            <button type="button" className={cx(ghostLink, "cursor-pointer gap-2 bg-surface/40")} aria-haspopup="dialog" onClick={onRules}>
              <BookOpen className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Thể lệ
            </button>
          </div>
          {!c.joined && !c.registration_open && (
            <p className="m-0 mt-2.5 text-[13px] text-fg-2">{upcoming ? `Mở đăng ký từ ${fmtDate(c.open_day)}.` : "Đã hết thời gian đăng ký. Giải tháng sau mở đăng ký 7 ngày trước phiên đầu."}</p>
          )}
        </div>
        <Podium top={top} crest={crest ?? (() => ({ emblem: 0, tone: "gold" }))} pick={pick ?? (() => undefined)} />
      </div>
      {children}
    </div>
  );
}
