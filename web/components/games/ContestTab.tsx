"use client";

// Tab Thi đấu của Sảnh Gieo Hạt (#103), kiểu danh sách của trang Leagues mẫu: một cột giữa, hai nhóm.
// - Giải nhóm (#102): các giải mình đang ở (tên, số thành viên, tiến độ; chủ giải có nút Mời chép mã MML-…), hàng "Bạn có mã mời?
//   Vào" và "Muốn tạo giải? Tạo".
// - Giải công khai (#86): giải tháng và thể lệ, mỗi dòng có biểu tượng, tên, số người và mũi tên.
// Dữ liệu từ `/api/leagues`, `/api/contests`; lỗi một nguồn (ví dụ chơi thử chưa được gọi) thì chỉ nhóm đó báo lỗi.
// Thi đấu không chơi trong Sảnh, các liên kết mở trang Giải đấu và dùng tài khoản Đầu tư giả lập riêng, không dùng Hạt Mầm.
import { CalendarDays, Check, ChevronRight, ScrollText, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { progressText } from "@/components/leagues/leagueUi";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { getContests, getLeagues } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { CONTESTS_HREF, LEAGUES_HREF, LEAGUE_NEW_HREF, contestHref, leagueHref } from "@/lib/market";
import type { ContestOverviewItem, LeagueItem, LeaguesOverview } from "@/lib/types";

const ROW = "flex items-center gap-3 rounded-xl bg-surface px-4 py-3.5 transition-colors";
const BTN = "inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border border-pos/50 bg-pos/10 px-3.5 text-[13px] font-bold text-pos transition-colors hover:bg-pos/20 focus-visible:outline-2 focus-visible:outline-pos";

type Load<T> = { data: T | null; error: string | null };

export function ContestTab() {
  const [leagues, setLeagues] = useState<Load<LeaguesOverview>>({ data: null, error: null });
  const [contests, setContests] = useState<Load<ContestOverviewItem[]>>({ data: null, error: null });
  useEffect(() => {
    const ctl = new AbortController();
    const fail = (e: unknown) => (e instanceof Error ? e.message : "Không tải được dữ liệu.");
    getLeagues(ctl.signal).then((d) => setLeagues({ data: d, error: null }), (e) => { if (!ctl.signal.aborted) setLeagues({ data: null, error: fail(e) }); });
    getContests(ctl.signal).then((d) => setContests({ data: d.contests, error: null }), (e) => { if (!ctl.signal.aborted) setContests({ data: null, error: fail(e) }); });
    return () => ctl.abort();
  }, []);

  const mine = (leagues.data?.leagues ?? []).filter((l) => l.status === "running" || l.status === "upcoming");
  const canCreate = leagues.data ? mine.filter((l) => l.is_owner).length < leagues.data.options.max_owned : true;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <section aria-labelledby="contest-private" className="flex flex-col gap-3">
        <h2 id="contest-private" className="m-0 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-fg before:h-6 before:w-1 before:rounded-full before:bg-pos before:content-[''] sm:text-3xl">Giải nhóm</h2>
        {leagues.error ? <Notice text={leagues.error} /> : !leagues.data ? <Skeleton className="h-[84px] rounded-xl" /> : mine.length === 0 ? (
          <p className="m-0 flex items-center gap-2 rounded-xl border border-dashed border-line px-4 py-4 text-sm text-muted">
            <Users className="size-4 shrink-0" aria-hidden />Bạn chưa ở giải nhóm nào. Tạo giải rồi gửi mã mời cho bạn bè, hoặc nhập mã mời nhận được.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">{mine.map((lg) => <LeagueRow key={lg.code} lg={lg} />)}</ul>
        )}
        <div className="grid gap-3 rounded-xl bg-surface p-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-raised px-4 py-3">
            <span className="text-base font-bold text-fg">Bạn có mã mời?</span>
            <Link href={LEAGUES_HREF} className={BTN}>Vào</Link>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-raised px-4 py-3">
            <span className="text-base font-bold text-fg">Muốn tạo giải?</span>
            {canCreate ? <Link href={LEAGUE_NEW_HREF} className={BTN}>Tạo</Link> : <span className="text-xs text-muted">Đã đủ giải</span>}
          </div>
        </div>
      </section>

      <section aria-labelledby="contest-public" className="flex flex-col gap-3">
        <h2 id="contest-public" className="m-0 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-fg before:h-6 before:w-1 before:rounded-full before:bg-pos before:content-[''] sm:text-3xl">Giải công khai</h2>
        {contests.error ? <Notice text={contests.error} /> : !contests.data ? <Skeleton className="h-[160px] rounded-xl" /> : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {contests.data.slice(0, 4).map((c) => (
              <PublicRow key={c.code} href={contestHref(c.code)} icon={<Trophy className="size-5" aria-hidden />}
                title={c.name} sub={`${fmtInt(c.entrants)} người tham gia · ${c.status_label}${c.joined ? " · bạn đã ghi danh" : ""}`} />
            ))}
            <PublicRow href={CONTESTS_HREF} icon={<CalendarDays className="size-5" aria-hidden />} title="Tất cả giải tháng" sub="Đăng ký, bảng xếp hạng sau mỗi phiên, lịch lễ trao giải" />
            <PublicRow href={`${CONTESTS_HREF}/the-le`} icon={<ScrollText className="size-5" aria-hidden />} title="Thể lệ" sub="Cách tính hạng, điều kiện nhận giải" />
          </ul>
        )}
      </section>
      <p className="m-0 text-[13px] text-fg-2">Giải đấu dùng tài khoản Đầu tư giả lập riêng của từng giải (tiền ảo), không dùng Hạt Mầm.</p>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg-soft px-3 py-2 text-sm text-neg">{text}</p>;
}

function LeagueRow({ lg }: { lg: LeagueItem }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!lg.invite_code) return;
    try {
      await navigator.clipboard.writeText(lg.invite_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* trình duyệt chặn clipboard: mã vẫn xem được ở trang giải */ }
  }
  return (
    <li className={ROW}>
      <Link href={leagueHref(lg.code)} className="min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-pos">
        <span className="block truncate text-base font-bold text-fg">{lg.name}</span>
        <span className="block truncate text-[13px] text-fg-2 tabular-nums">{fmtInt(lg.members)} thành viên · {progressText(lg)}</span>
      </Link>
      {lg.invite_code ? (
        <button type="button" onClick={() => void copy()} aria-label={`Chép mã mời giải ${lg.name}`} className={cx(BTN, copied && "text-pos")}>
          {copied ? <><Check className="mr-1 size-3.5" aria-hidden />Đã chép</> : "Mời"}
        </button>
      ) : <ChevronRight className="size-4 shrink-0 text-fg-2" aria-hidden />}
    </li>
  );
}

function PublicRow({ href, icon, title, sub }: { href: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <li>
      <Link href={href} className={cx(ROW, "hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos")}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-medal-gold/15 text-medal-gold-fg ring-1 ring-medal-gold/30">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold text-fg">{title}</span>
          <span className="block truncate text-[13px] text-fg-2 tabular-nums">{sub}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-2" aria-hidden />
      </Link>
    </li>
  );
}
