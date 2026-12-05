"use client";

// Trang Giải nhóm (#102, docs/private-league.md#giao-diện): tạo giải, nhập mã mời, các giải mình đang ở (đang diễn ra,
// sảnh chờ, đã kết thúc). Bảng xếp hạng, bảng tin ở trang từng giải.
import { ChevronRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputCls } from "@/components/portfolio/OrderTicket";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { primaryLink } from "@/components/contests/contestUi";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtInt } from "@/lib/format";
import { LEAGUE_NEW_HREF, NARROW_FRAME, leagueHref, leagueInviteHref } from "@/lib/market";
import type { LeagueItem, LeaguesOverview } from "@/lib/types";
import { FORMAT_LABEL, LeagueStatusPill, VIRTUAL_NOTE, progressText } from "./leagueUi";

/** Ô nhập mã mời: nhận "MML-7KQ2XD", "7kq2xd"; server chuẩn hóa và kiểm tra. */
function InviteForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase().replace(/\s/g, "");
    if (!/^(MML-?)?[A-Z0-9]{6}$/.test(clean)) { setError("Mã mời có dạng MML-XXXXXX."); return; }
    router.push(leagueInviteHref(clean.startsWith("MML") ? clean : `MML-${clean}`));
  }
  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-1" noValidate>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Mã mời</span>
          <input value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} placeholder="Nhập mã mời: MML-XXXXXX"
            maxLength={12} autoComplete="off" spellCheck={false} className={cx(inputCls, "font-mono uppercase placeholder:font-sans placeholder:normal-case")} />
        </label>
        <Button type="submit" variant="ghost">Vào</Button>
      </div>
      <p role={error ? "alert" : undefined} className={cx("m-0 h-5 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>
    </form>
  );
}

function LeagueRow({ lg }: { lg: LeagueItem }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={leagueHref(lg.code)} className="group flex items-center gap-3 py-3 transition-colors hover:bg-raised sm:px-2">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-fg group-hover:text-pos">{lg.name}</span>
            <LeagueStatusPill status={lg.status} />
          </span>
          <span className="text-[13px] text-muted">
            {FORMAT_LABEL[lg.format]} · {fmtInt(lg.members)} người · {progressText(lg)}
            {lg.is_owner && " · bạn là chủ giải"}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function LeaguesView({ data }: { data: LeaguesOverview }) {
  const live = data.leagues.filter((l) => l.status === "running" || l.status === "upcoming");
  const done = data.leagues.filter((l) => l.status === "ended" || l.status === "canceled");
  const owned = data.leagues.filter((l) => l.is_owner && (l.status === "running" || l.status === "upcoming")).length;
  const canCreate = owned < data.options.max_owned;
  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <h1 className="sr-only">Giải nhóm</h1>
      <ContestTabs />
      <Card labelledBy="league-start-h">
        <span className="flex items-center gap-1">
          <Eyebrow id="league-start-h">Giải nhóm</Eyebrow>
          <HelpTip term="Giải nhóm">
            Giải riêng cho nhóm bạn, vào bằng mã mời. Mỗi người một tài khoản tiền ảo, đặt lệnh ở Đầu tư giả lập. Bảng xếp hạng chỉ có biệt danh và kết quả, không hiện mã, lệnh hay danh mục của ai.
          </HelpTip>
        </span>
        <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
          {canCreate
            ? <Link href={LEAGUE_NEW_HREF} className={cx(primaryLink, "gap-1.5 justify-center")}><Plus className="size-4" aria-hidden="true" />Tạo giải nhóm</Link>
            : <p className="m-0 flex h-11 items-center text-sm text-muted">Bạn đã có {fmtInt(data.options.max_owned)} giải tự tạo chưa kết thúc.</p>}
          <InviteForm />
        </div>
      </Card>
      <Card labelledBy="league-mine-h">
        <Eyebrow id="league-mine-h">Giải của bạn{live.length > 0 && ` (${fmtInt(live.length)})`}</Eyebrow>
        {live.length === 0 ? (
          <p className="m-0 flex items-center gap-2 text-sm text-muted">
            <Users className="size-4 shrink-0" aria-hidden="true" />
            Bạn chưa ở giải nhóm nào. Tạo giải rồi gửi mã mời cho bạn bè, hoặc nhập mã mời nhận được.
          </p>
        ) : (
          <ul className="m-0 list-none p-0">{live.map((lg) => <LeagueRow key={lg.code} lg={lg} />)}</ul>
        )}
      </Card>
      {done.length > 0 && (
        <Card labelledBy="league-done-h">
          <Eyebrow id="league-done-h">Đã kết thúc ({fmtInt(done.length)})</Eyebrow>
          <ul className="m-0 list-none p-0">{done.map((lg) => <LeagueRow key={lg.code} lg={lg} />)}</ul>
        </Card>
      )}
      <p className="m-0 text-xs text-muted">{VIRTUAL_NOTE}</p>
    </main>
  );
}
