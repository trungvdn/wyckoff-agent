"use client";

// Danh sách thành viên giải nhóm: sảnh chờ, lúc chưa có hạng và hộp thoại mở từ đầu trang. Chủ phòng mời ra được từ đây.
import { UserMinus } from "lucide-react";
import { monthHead, monthPanel, monthTitle } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { CrestFor } from "@/lib/leagueRace";
import type { LeagueDetail } from "@/lib/types";

export function MemberList({ lg, crest, onKick, dense }: { lg: LeagueDetail; crest: CrestFor; onKick: (nickname: string) => void; dense?: boolean }) {
  const canKick = lg.is_owner && (lg.status === "upcoming" || lg.status === "running");
  return (
    <ul className={cx("m-0 max-h-[560px] list-none overflow-y-auto overscroll-contain p-0", dense && "max-h-[46dvh]")}>
      {lg.member_list.map((m) => (
        <li key={m.nickname} className={cx("flex items-center gap-2.5 border-t border-line", dense ? "min-h-14 py-2 first:border-t-0" : "min-h-16 px-4 py-3 sm:px-[22px] sm:py-[18px]")}>
          <Crest {...crest(m.nickname, m.you)} className={dense ? "size-8" : "size-10"} />
          <span className="min-w-0 truncate text-sm font-medium sm:text-base">{m.nickname}</span>
          {(m.owner || m.you) && <span className="flex-none text-[13px] text-muted">{[m.you && "Bạn", m.owner && "Chủ phòng"].filter(Boolean).join(" · ")}</span>}
          <span className={cx("ml-auto flex-none text-[13px] sm:text-sm", m.agreed ? "text-pos" : "text-ref")}>{m.agreed ? "Sẵn sàng" : "Chờ đồng ý luật"}</span>
          {canKick && !m.owner && (
            <button type="button" aria-label={`Mời ${m.nickname} ra khỏi giải`} onClick={() => onKick(m.nickname)}
              className="grid size-10 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-neg/10 hover:text-neg focus-visible:outline-2 focus-visible:outline-pos">
              <UserMinus className="size-4" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function LeagueMembers(props: { lg: LeagueDetail; crest: CrestFor; onKick: (nickname: string) => void }) {
  const { lg } = props;
  return (
    <section aria-labelledby="league-members-h" className={cx(monthPanel, "min-w-0 overflow-hidden")}>
      <div className={monthHead}>
        <h2 id="league-members-h" className={monthTitle}>Thành viên đã gia nhập</h2>
        <span className="text-xs text-muted tabular-nums sm:text-[13px]">{fmtInt(lg.members)}/{fmtInt(lg.max_members)} thành viên</span>
      </div>
      <MemberList {...props} />
    </section>
  );
}
