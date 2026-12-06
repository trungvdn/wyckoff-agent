"use client";

// Trang Giải nhóm (#102, docs/private-league.md#giao-diện): hero mời tạo giải và vào bằng mã mời, các giải mình đang ở dạng
// thẻ (thể thức, vốn, tiến độ phiên hoặc đếm ngược, số thành viên, nút Mời cho chủ giải), giải đã kết thúc, và cột "Cách
// hoạt động" giải thích 3 bước, 2 thể thức xếp hạng. Bảng xếp hạng, bảng tin ở trang từng giải. Dữ liệu từ `/api/leagues`.
import { Check, ChevronRight, Crown, KeyRound, Plus, Sparkles, Swords, Timer, Trophy, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDate, fmtInt } from "@/lib/format";
import { LEAGUE_NEW_HREF, NARROW_FRAME, leagueHref, leagueInviteHref } from "@/lib/market";
import type { LeagueItem, LeaguesOverview } from "@/lib/types";
import { FORMAT_HINT, FORMAT_LABEL, LeagueStatusPill, VIRTUAL_NOTE } from "./leagueUi";

const PRIMARY = "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-pos";
const GHOST = "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-raised px-3.5 text-[13px] font-semibold text-fg transition-colors hover:border-pos-dim hover:text-pos focus-visible:outline-2 focus-visible:outline-pos";
const PANEL = "rounded-2xl border border-line bg-surface";

/** Ô nhập mã mời: nhận "MML-7KQ2XD", "7kq2xd"; server chuẩn hóa và kiểm tra ở trang mời. */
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
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <label htmlFor="league-invite" className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
        <KeyRound className="size-4 text-pos" aria-hidden />Bạn có mã mời?
      </label>
      <div className="flex gap-2">
        <input id="league-invite" value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} placeholder="MML-XXXXXX" maxLength={12}
          autoComplete="off" spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-sunken px-3.5 font-mono text-sm text-fg uppercase outline-none placeholder:text-faint focus:border-pos" />
        <button type="submit" className={cx(GHOST, "h-11 px-5")}>Vào giải</button>
      </div>
      <p role={error ? "alert" : undefined} className={cx("m-0 h-4 text-xs text-neg", !error && "invisible")}>{error ?? "—"}</p>
    </form>
  );
}

/** Số ngày tới ngày khởi tranh (giờ Việt Nam); null khi đã tới hoặc qua. */
function daysUntil(day: string, now: number): number | null {
  const d = Math.ceil((Date.parse(`${day}T00:00:00+07:00`) - now) / 86_400_000);
  return d > 0 ? d : null;
}

function Bar({ pct, label, value, tone = "bg-pos" }: { pct: number; label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs text-muted"><span>{label}</span><span className="font-mono tabular-nums text-fg-2">{value}</span></div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="h-1.5 overflow-hidden rounded-full bg-sunken">
        <div className={cx("h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}

function LeagueCard({ lg }: { lg: LeagueItem }) {
  const [copied, setCopied] = useState(false);
  const [now] = useState(() => Date.now());
  const live = lg.status === "running" || lg.status === "upcoming";
  const wait = lg.status === "upcoming" ? daysUntil(lg.start_day, now) : null;
  async function copy() {
    if (!lg.invite_code) return;
    try {
      await navigator.clipboard.writeText(lg.invite_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* trình duyệt chặn clipboard: mã vẫn xem được ở trang giải */ }
  }
  return (
    <li className={cx(PANEL, "group flex flex-col gap-4 p-4 transition-all hover:-translate-y-0.5 sm:p-5", lg.status === "running" ? "border-pos/50 shadow-[0_0_24px_-12px_var(--color-pos)]" : "hover:border-line-strong", !live && "opacity-90")}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={cx("grid size-12 shrink-0 place-items-center rounded-xl text-xl font-bold",
          live ? "bg-gradient-to-br from-pos to-pos-dim text-on-pos" : "bg-raised text-muted")}>{(lg.name.trim()[0] ?? "G").toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <Link href={leagueHref(lg.code)} className="block truncate text-base font-bold text-fg group-hover:text-pos focus-visible:outline-2 focus-visible:outline-pos">{lg.name}</Link>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>{FORMAT_LABEL[lg.format]}</span>
            {lg.is_owner && <span className="inline-flex items-center gap-1 text-medal-gold"><Crown className="size-3" aria-hidden />Chủ giải</span>}
          </p>
        </div>
        <LeagueStatusPill status={lg.status} />
      </div>

      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 text-xs">
        <li className="rounded-full border border-line bg-raised px-2.5 py-1 text-fg-2">Vốn {fmtCompactVnd(lg.capital)}</li>
        <li className="rounded-full border border-line bg-raised px-2.5 py-1 text-fg-2">{fmtInt(lg.sessions)} phiên</li>
        <li className="rounded-full border border-line bg-raised px-2.5 py-1 text-fg-2">{fmtDate(lg.start_day)} – {fmtDate(lg.end_day)}</li>
      </ul>

      <div className="flex flex-col gap-3">
        {lg.status === "running" && <Bar pct={(lg.session_no / Math.max(1, lg.sessions)) * 100} label="Tiến độ" value={`phiên ${fmtInt(lg.session_no)}/${fmtInt(lg.sessions)}`} />}
        {lg.status === "upcoming" && (
          <p className="m-0 inline-flex w-fit items-center gap-1.5 rounded-full border border-event/30 bg-event-soft px-3 py-1 text-xs font-semibold text-event">
            <Timer className="size-3.5" aria-hidden />{wait != null ? `Khởi tranh sau ${fmtInt(wait)} ngày` : `Bắt đầu ${fmtDate(lg.start_day)}`}
          </p>
        )}
        <Bar pct={(lg.members / Math.max(1, lg.max_members)) * 100} label="Thành viên" value={`${fmtInt(lg.members)}/${fmtInt(lg.max_members)}`} tone="bg-ceiling" />
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <Link href={leagueHref(lg.code)} className="inline-flex items-center gap-1 text-sm font-semibold text-pos hover:underline">
          {lg.status === "upcoming" ? "Vào sảnh chờ" : lg.status === "running" ? "Vào phòng thi đấu" : "Xem tổng kết"}<ChevronRight className="size-4" aria-hidden />
        </Link>
        {live && lg.invite_code && (
          <button type="button" onClick={() => void copy()} aria-label={`Chép mã mời giải ${lg.name}`} className={cx(GHOST, copied && "text-pos")}>
            {copied ? <><Check className="size-3.5" aria-hidden />Đã chép mã</> : <><UserPlus className="size-3.5" aria-hidden />Mời bạn bè</>}
          </button>
        )}
      </div>
    </li>
  );
}

const STEPS = [
  { icon: Plus, title: "Tạo giải", body: "Đặt tên, thể thức, thời gian và vốn tiền ảo cho mỗi người." },
  { icon: UserPlus, title: "Mời bạn bè", body: "Gửi mã MML-… để cả nhóm vào sảnh chờ trước phiên đầu." },
  { icon: Swords, title: "Thi đấu", body: "Mỗi người một tài khoản Đầu tư giả lập, bảng xếp hạng cập nhật sau mỗi phiên." },
];

export function LeaguesView({ data }: { data: LeaguesOverview }) {
  const live = data.leagues.filter((l) => l.status === "running" || l.status === "upcoming");
  const done = data.leagues.filter((l) => l.status === "ended" || l.status === "canceled");
  const owned = data.leagues.filter((l) => l.is_owner && (l.status === "running" || l.status === "upcoming")).length;
  const canCreate = owned < data.options.max_owned;
  return (
    <main className={cx("flex flex-col gap-5 sm:gap-6", NARROW_FRAME)}>
      <h1 className="sr-only">Giải nhóm</h1>
      <ContestTabs />

      {/* Hero: lời mời tạo giải, vào bằng mã mời, vài con số của bạn */}
      <section aria-labelledby="league-hero" className="relative isolate overflow-hidden rounded-2xl border border-pos/30 bg-gradient-to-br from-pos/15 via-surface to-ceiling/10 p-5 sm:p-7">
        <span aria-hidden className="pointer-events-none absolute -top-20 -right-16 -z-10 size-72 rounded-full bg-pos/15 blur-3xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
          <div className="flex flex-col gap-4">
            <p className="m-0 inline-flex w-fit items-center gap-1.5 rounded-full border border-pos/40 bg-pos-soft px-2.5 py-1 text-xs font-bold tracking-wide text-pos-hover uppercase"><Sparkles className="size-3.5" aria-hidden />Giải nhóm</p>
            <h2 id="league-hero" className="m-0 text-2xl leading-tight font-bold text-fg sm:text-3xl">Thi đấu đầu tư cùng bạn bè, hội nhóm, CLB</h2>
            <p className="m-0 max-w-xl text-sm leading-relaxed text-fg-2">
              Giải riêng, vào bằng mã mời. Mỗi người một tài khoản tiền ảo ở Đầu tư giả lập. Bảng xếp hạng chỉ có biệt danh và kết quả, không hiện mã, lệnh hay danh mục của ai.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {canCreate
                ? <Link href={LEAGUE_NEW_HREF} className={PRIMARY}><Plus className="size-4" aria-hidden />Tạo giải nhóm</Link>
                : <p className="m-0 flex h-11 items-center text-sm text-muted">Bạn đã có {fmtInt(data.options.max_owned)} giải tự tạo chưa kết thúc.</p>}
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-xs">
                <li className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-fg-2"><Users className="size-3.5 text-pos" aria-hidden /><b className="font-mono tabular-nums text-fg">{fmtInt(live.length)}</b> giải đang tham gia</li>
                <li className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-fg-2"><Trophy className="size-3.5 text-medal-gold" aria-hidden /><b className="font-mono tabular-nums text-fg">{fmtInt(done.length)}</b> giải đã kết thúc</li>
              </ul>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface/80 p-4 backdrop-blur-sm"><InviteForm /></div>
        </div>
      </section>

      <div className="flex flex-col gap-8">
        <div className="flex min-w-0 flex-col gap-8">
          <section aria-labelledby="league-mine-h" className="flex flex-col gap-3">
            <h2 id="league-mine-h" className="m-0 text-lg font-bold text-fg">Giải của bạn{live.length > 0 && <span className="ml-2 rounded-full bg-raised px-2 py-0.5 font-mono text-xs font-medium text-muted">{fmtInt(live.length)}</span>}</h2>
            {live.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-pos/10 text-pos"><Users className="size-7" aria-hidden /></span>
                <p className="m-0 text-base font-semibold text-fg">Bạn chưa ở giải nhóm nào</p>
                <p className="m-0 max-w-sm text-sm text-muted">Tạo giải rồi gửi mã mời cho bạn bè, hoặc nhập mã mời bạn nhận được ở khung phía trên.</p>
              </div>
            ) : (
              <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{live.map((lg) => <LeagueCard key={lg.code} lg={lg} />)}</ul>
            )}
          </section>
          {done.length > 0 && (
            <section aria-labelledby="league-done-h" className="flex flex-col gap-3">
              <h2 id="league-done-h" className="m-0 text-lg font-bold text-fg">Đã kết thúc<span className="ml-2 rounded-full bg-raised px-2 py-0.5 font-mono text-xs font-medium text-muted">{fmtInt(done.length)}</span></h2>
              <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{done.map((lg) => <LeagueCard key={lg.code} lg={lg} />)}</ul>
            </section>
          )}
        </div>

        <aside className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" aria-label="Cách hoạt động">
          <section aria-labelledby="league-how" className={cx(PANEL, "flex flex-col gap-4 p-5")}>
            <h2 id="league-how" className="m-0 text-base font-bold text-fg">Cách hoạt động</h2>
            <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-3">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <li key={s.title} className="flex flex-col gap-2 rounded-xl border border-line bg-raised p-3">
                    <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-pos/15 text-pos"><Icon className="size-4.5" aria-hidden />
                      <span className="absolute -top-1.5 -left-1.5 grid size-4 place-items-center rounded-full bg-surface font-mono text-[10px] font-bold text-fg-2 ring-1 ring-line-strong">{i + 1}</span>
                    </span>
                    <span className="min-w-0"><span className="block text-sm font-semibold text-fg">{s.title}</span><span className="block text-[13px] leading-snug text-muted">{s.body}</span></span>
                  </li>
                );
              })}
            </ol>
          </section>
          <section aria-labelledby="league-formats" className={cx(PANEL, "flex flex-col gap-3 p-5")}>
            <h2 id="league-formats" className="m-0 text-base font-bold text-fg">Hai thể thức xếp hạng</h2>
            {(["score", "roi"] as const).map((f) => (
              <div key={f} className="rounded-xl border border-line bg-raised p-3">
                <p className="m-0 text-sm font-semibold text-fg">{FORMAT_LABEL[f]}</p>
                <p className="m-0 mt-1 text-[13px] leading-snug text-muted">{FORMAT_HINT[f]}</p>
              </div>
            ))}
          </section>
          <p className="m-0 rounded-xl border border-event/30 bg-event-soft/60 px-4 py-3 text-xs leading-snug text-fg-2 lg:col-span-2">{VIRTUAL_NOTE}</p>
        </aside>
      </div>
    </main>
  );
}
