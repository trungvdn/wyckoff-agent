// Đầu trang một giải nhóm: huy hiệu nhóm (giải cũ: khiên chữ cái đầu), tên, trạng thái, thể thức, tiến độ, thành viên, chủ phòng, hai nút chính. Vạch
// ở mép dưới là số phiên đã qua.
import { ArrowUpRight, Lock, Swords, UserPlus } from "lucide-react";
import Link from "next/link";
import { monthPanel } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { PAPER_HREF, duelLeagueHref, paperHref } from "@/lib/market";
import type { LeagueDetail } from "@/lib/types";
import { FORMAT_LABEL, LEAGUE_CRESTS, LEAGUE_STATUS, progressText } from "./leagueUi";

const TONE = { running: "bg-pos-soft text-pos", upcoming: "bg-event-soft text-event", ended: "bg-raised text-muted", canceled: "bg-raised text-muted" };
const btn = "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-3.5 text-sm max-[365px]:px-2.5 max-[365px]:text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";
const link = "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded focus-visible:outline-2 focus-visible:outline-pos";

function Shield({ name, muted }: { name: string; muted: boolean }) {
  return (
    <svg viewBox="0 0 60 65" aria-hidden="true" className={cx("h-[65px] w-[60px] flex-none max-lg:h-[52px] max-lg:w-12 max-md:hidden", muted ? "text-muted" : "text-pos")}>
      <path d="M30 3 57 13v25c0 12-14 20-27 25C17 58 3 50 3 38V13Z" className="fill-sunken" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M30 8 52 16v22c0 9-11 16-22 20Z" fill="currentColor" opacity=".18" />
      <text x="30" y="41" textAnchor="middle" fill="currentColor" className="text-[27px] font-bold">{(name.trim()[0] ?? "G").toUpperCase()}</text>
    </svg>
  );
}

export function LeagueHeader({ lg, onMembers, canInvite }: { lg: LeagueDetail; onMembers: () => void; canInvite: boolean }) {
  const open = lg.status === "running" || lg.status === "upcoming";
  const progress = progressText(lg);
  const crest = lg.crest == null ? undefined : LEAGUE_CRESTS[lg.crest];
  const bar = <span className="h-3.5 w-px bg-line-strong" aria-hidden="true" />;
  return (
    <header className={cx(monthPanel, "lg-club relative flex flex-col gap-3.5 overflow-hidden p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:py-5")}>
      <div className="flex min-w-0 items-center gap-2.5 xl:gap-[17px]">
        {crest ? <Crest emblem={crest.emblem} tone={crest.tone} className="size-[65px] max-lg:size-[52px] max-md:hidden" /> : <Shield name={lg.name} muted={!open} />}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="m-0 text-[23px] leading-tight font-semibold tracking-tight break-words lg:text-[28px]">{lg.name}</h1>
            <span className={cx("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap sm:text-xs", TONE[lg.status])}>
              <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{LEAGUE_STATUS[lg.status].label}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-2 tabular-nums sm:gap-x-3 sm:text-[13px]">
            <span className="inline-flex items-center gap-1.5"><Lock className="size-[15px] text-muted" strokeWidth={1.8} aria-hidden="true" />{FORMAT_LABEL[lg.format]}</span>
            {bar}<span>{progress[0].toUpperCase() + progress.slice(1)}</span>
            {bar}<button type="button" aria-haspopup="dialog" onClick={onMembers} className={cx(link, "hover:text-pos")}>{fmtInt(lg.members)}/{fmtInt(lg.max_members)} thành viên</button>
            <span className="max-w-60 truncate max-md:hidden">· Chủ phòng {lg.owner}</span>
            {canInvite && <button type="button" aria-haspopup="dialog" onClick={onMembers} className={cx(link, "font-semibold text-pos hover:text-pos-hover")}><UserPlus className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />Mời bạn</button>}
          </div>
          {lg.description && <p className="mt-1 mb-0 max-w-2xl text-[13px] text-muted">{lg.description}</p>}
        </div>
      </div>
      {open && (
        <div className="flex flex-none gap-2 lg:gap-3">
          {/* Đấu Trường Nến Mù (#103): đấu một trận với bot rồi gửi lời thách đấu tới thành viên giải */}
          <Link href={duelLeagueHref(lg.code)} className={cx(btn, "border border-medal-gold/45 bg-medal-gold/8 text-medal-gold-fg hover:bg-medal-gold/15")}>
            <Swords className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Thách đấu 1v1
          </Link>
          <Link href={paperHref(PAPER_HREF, lg.code)} className={cx(btn, "bg-pos text-on-pos hover:bg-pos-hover")}>Giao dịch<ArrowUpRight className="size-4" aria-hidden="true" /></Link>
        </div>
      )}
      {lg.status !== "upcoming" && lg.status !== "canceled" && (
        <span aria-hidden="true" className={cx("absolute bottom-0 left-0 h-[3px]", lg.status === "running" ? "bg-pos" : "bg-line-strong")}
          style={{ width: `${lg.status === "running" ? Math.min(100, (100 * lg.session_no) / Math.max(1, lg.sessions)) : 100}%` }} />
      )}
    </header>
  );
}
