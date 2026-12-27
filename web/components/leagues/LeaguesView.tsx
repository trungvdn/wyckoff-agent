"use client";

// Trang Giải nhóm (#102, docs/private-league.md#giao-diện): banner CLB (Tạo giải nhóm, ô mã mời dạng 6 ô ký tự), thẻ các
// giải mình đang ở (huy hiệu CLB, trạng thái, lưới 2x2 Vốn / Thời gian / Tiến độ / Thành viên, hạng của mình, nút Mời
// bạn cho chủ giải), giải đã kết thúc kèm huy hiệu thứ hạng lưu niệm, và "Cách hoạt động". Bề mặt theo bộ Đấu trường của
// Giải tháng (`game-card`, token `game-*`, `medal-*`). Dữ liệu từ `/api/leagues`; hạng do server tính (`my_rank`).
import { MotionConfig, motion } from "framer-motion";
import { CalendarDays, ChevronRight, Crown, KeyRound, Medal, Plus, Swords, Timer, Trophy, UserPlus, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ContestBar } from "@/components/contests/ContestBar";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDate, fmtInt } from "@/lib/format";
import { LEAGUE_NEW_HREF, MONTH_FRAME, leagueHref, leagueInviteHref } from "@/lib/market";
import type { LeagueItem, LeaguesOverview } from "@/lib/types";
import { CopyIcon, FORMAT_HINT, FORMAT_LABEL, LeagueCrest, LeagueStatusPill, VIRTUAL_NOTE, daysUntil, useCopy } from "./leagueUi";

/** Nút chính phát sáng ngọc lục bảo (dùng chung với form tạo giải) */
export const GLOW_CTA = "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-pos px-6 text-[15px] font-bold whitespace-nowrap text-on-pos shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-pos)_60%,transparent),0_10px_30px_-8px_var(--color-pos)] transition-[transform,background-color,box-shadow] hover:bg-pos-hover hover:shadow-[0_0_0_1px_var(--color-pos),0_12px_38px_-6px_var(--color-pos)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";
const GHOST = "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-fg/12 bg-game-elev-3 px-3 text-[13px] font-semibold text-fg transition-colors hover:border-pos/50 hover:text-pos focus-visible:outline-2 focus-visible:outline-pos";

const SLOTS = 6;

/** Ô nhập mã mời kiểu 6 ô ký tự: tiền tố MML- cố định, một ô nhập thật phủ lên 6 ô vẽ (dán được cả "MML-7KQ2XD").
 *  Server chuẩn hóa và kiểm tra ở trang mời. */
function CodeSlotInput() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [focus, setFocus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  function change(raw: string) {
    const clean = raw.toUpperCase().replace(/^MML-?/, "").replace(/[^A-Z0-9]/g, "").slice(0, SLOTS);
    setCode(clean);
    setError(null);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== SLOTS) { setError("Mã mời có 6 ký tự sau MML-."); ref.current?.focus(); return; }
    setGoing(true);
    router.push(leagueInviteHref(`MML-${code}`));
  }
  const full = code.length === SLOTS;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label htmlFor="league-invite" className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
        <KeyRound className="size-4 text-pos" aria-hidden />Có mã mời? Nhập để vào giải
      </label>
      <div className="flex flex-wrap items-stretch gap-2">
        <div className="relative flex min-w-0 items-center gap-1 sm:gap-2" onClick={() => ref.current?.focus()}>
          <span className="font-mono text-base font-bold text-muted sm:text-lg" aria-hidden>MML</span>
          <span className="font-mono text-lg text-faint" aria-hidden>-</span>
          <div className="flex gap-[3px] sm:gap-1.5" aria-hidden>
            {Array.from({ length: SLOTS }, (_, i) => {
              const ch = code[i];
              const active = focus && (i === code.length || (full && i === SLOTS - 1));
              return (
                <span key={i} className={cx("relative grid h-11 w-[30px] place-items-center rounded-lg border bg-sunken font-mono text-lg sm:h-12 sm:w-10 sm:text-xl font-bold text-fg transition-[border-color,box-shadow]",
                  active ? "border-pos shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-pos)_22%,transparent)]" : ch ? "border-fg/25" : "border-fg/10",
                  error && "border-neg/60")}>
                  {ch ? (
                    <motion.span key={ch + i} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.14 }}>{ch}</motion.span>
                  ) : active ? <span className="h-5 w-0.5 bg-pos motion-safe:animate-[blink_1s_steps(1)_infinite]" /> : null}
                </span>
              );
            })}
          </div>
          <input ref={ref} id="league-invite" value={code} onChange={(e) => change(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
            maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
            aria-describedby="league-invite-err" aria-invalid={error ? true : undefined}
            className="absolute inset-0 size-full cursor-text opacity-0" />
        </div>
        <button type="submit" disabled={going}
          className={cx("inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-5 text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-progress",
            full ? "border-pos bg-pos/15 text-pos shadow-[0_0_22px_-8px_var(--color-pos)] hover:bg-pos/25" : "border-fg/15 bg-game-elev-3 text-fg-2 hover:text-fg")}>
          {going ? "Đang mở…" : "Vào giải"}<ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <p id="league-invite-err" role={error ? "alert" : undefined} className={cx("m-0 h-4 text-xs", error ? "text-neg" : "text-muted")}>
        {error ?? "Dán được cả mã dạng MML-XXXXXX."}
      </p>
    </form>
  );
}

/** Một ô của lưới 2x2 trên thẻ giải */
function Spec({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-fg/8 bg-game-elev-2 px-3 py-2.5">
      <p className="m-0 flex items-center gap-1.5 text-[11px] text-muted"><Icon className="size-3.5 shrink-0 text-faint" strokeWidth={1.75} aria-hidden />{label}</p>
      <div className="min-w-0 font-mono text-sm font-semibold text-fg tabular-nums">{children}</div>
    </div>
  );
}

function Meter({ pct, tone }: { pct: number; tone: string }) {
  return (
    <span className="mt-1 block h-1 overflow-hidden rounded-full bg-fg/10" aria-hidden>
      <span className={cx("block h-full rounded-full", tone)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** Badge hạng của mình: đang diễn ra "Hạng 2/5"; đã kết thúc là huy hiệu lưu niệm (Quán quân, Á quân, Hạng ba, Hạng N) */
function RankBadge({ lg }: { lg: LeagueItem }) {
  const r = lg.my_rank;
  if (r == null) return null;
  const of = lg.ranked ? `/${fmtInt(lg.ranked)}` : "";
  if (lg.status === "ended") {
    const title = r === 1 ? "Quán quân" : r === 2 ? "Á quân" : r === 3 ? "Hạng ba" : `Hạng ${fmtInt(r)}${of}`;
    const tone = r === 1 ? "border-medal-gold/60 from-medal-gold/25 text-medal-gold-fg" : r === 2 ? "border-medal-silver/60 from-medal-silver/20 text-medal-silver"
      : r === 3 ? "border-medal-bronze/60 from-medal-bronze/20 text-medal-bronze" : "border-fg/15 from-fg/5 text-fg-2";
    const Icon = r === 1 ? Trophy : Medal;
    return (
      <span className={cx("inline-flex items-center gap-1.5 rounded-full border bg-linear-to-r to-transparent py-1 pr-3 pl-1.5 text-xs font-bold tabular-nums", tone)}>
        <span className="grid size-5 place-items-center rounded-full bg-bg/50"><Icon className="size-3.5" strokeWidth={2} aria-hidden /></span>
        {title}{r <= 3 && of && <span className="font-mono font-medium opacity-70">{fmtInt(r)}{of}</span>}
      </span>
    );
  }
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums",
      r === 1 ? "border-medal-gold/50 bg-medal-gold/10 text-medal-gold-fg" : "border-pos/35 bg-pos/10 text-pos")}>
      {r === 1 && <Crown className="size-3.5" aria-hidden />}Hạng của bạn <span className="font-mono">{fmtInt(r)}{of}</span>
    </span>
  );
}

function LeagueCard({ lg, index }: { lg: LeagueItem; index: number }) {
  const { copied, copy } = useCopy<"code">();
  const [now] = useState(() => Date.now());
  const live = lg.status === "running" || lg.status === "upcoming";
  const wait = lg.status === "upcoming" ? daysUntil(lg.start_day, now) : null;
  const rim = lg.status === "running" ? "before:bg-pos" : lg.status === "upcoming" ? "before:bg-event" : "before:bg-fg/15";
  return (
    <motion.li initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.05 * index, ease: "easeOut" }}
      className={cx("game-card group relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-2xl p-4 sm:p-5",
        "before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:content-['']", rim,
        lg.status === "running" && "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-pos)_35%,transparent),0_18px_40px_-24px_var(--color-pos)]",
        lg.status === "upcoming" && "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-event)_30%,transparent),0_18px_40px_-26px_var(--color-event)]")}>
      <div className="flex items-start gap-3">
        <LeagueCrest name={lg.name} status={lg.status} crest={lg.crest} />
        <div className="min-w-0 flex-1">
          <Link href={leagueHref(lg.code)} className="block truncate text-base font-bold text-fg after:absolute after:inset-0 after:content-[''] group-hover:text-pos focus-visible:outline-none">
            {lg.name}
          </Link>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>{FORMAT_LABEL[lg.format]}</span>
            {lg.is_owner && <span className="inline-flex items-center gap-1 text-medal-gold-fg"><Crown className="size-3" aria-hidden />Chủ giải</span>}
          </p>
        </div>
        <LeagueStatusPill status={lg.status} wait={wait} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Spec icon={Wallet} label="Vốn mỗi người">{fmtCompactVnd(lg.capital)}</Spec>
        <Spec icon={CalendarDays} label="Thời gian"><span className="text-[13px]">{fmtDate(lg.start_day).slice(0, 5)} – {fmtDate(lg.end_day).slice(0, 5)}</span></Spec>
        <Spec icon={Timer} label="Tiến độ phiên">
          {lg.status === "running" ? <>{fmtInt(lg.session_no)}<span className="text-muted">/{fmtInt(lg.sessions)}</span><Meter pct={(lg.session_no / Math.max(1, lg.sessions)) * 100} tone="bg-pos" /></>
            : lg.status === "upcoming" ? <span className="text-event">0<span className="opacity-70">/{fmtInt(lg.sessions)}</span></span>
              : <>{fmtInt(lg.sessions)} phiên</>}
        </Spec>
        <Spec icon={Users} label="Thành viên">
          {fmtInt(lg.members)}<span className="text-muted">/{fmtInt(lg.max_members)}</span>
          {live && <Meter pct={(lg.members / Math.max(1, lg.max_members)) * 100} tone="bg-game-accent" />}
        </Spec>
      </div>

      <div className="relative z-10 mt-auto flex min-h-9 flex-wrap items-center justify-between gap-2">
        <RankBadge lg={lg} />
        {lg.my_rank == null && (
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-pos">
            {lg.status === "upcoming" ? "Vào sảnh chờ" : lg.status === "running" ? "Vào phòng thi đấu" : "Xem tổng kết"}<ChevronRight className="size-4" aria-hidden />
          </span>
        )}
        {live && lg.invite_code && (
          <button type="button" onClick={() => copy("code", lg.invite_code ?? "")} aria-label={`Chép mã mời ${lg.invite_code} của giải ${lg.name}`}
            className={cx(GHOST, "ml-auto", copied && "border-pos/60 text-pos")}>
            {copied ? <><CopyIcon done />Đã chép</> : <><UserPlus className="size-3.5" aria-hidden />Mời bạn</>}
          </button>
        )}
      </div>
    </motion.li>
  );
}

const STEPS: { icon: LucideIcon; title: string; body: string; tone: string }[] = [
  { icon: Plus, title: "Tạo giải", body: "Đặt tên, thể thức, thời gian và vốn tiền ảo cho mỗi người.", tone: "from-pos/50 to-pos/10 text-pos" },
  { icon: UserPlus, title: "Mời bạn bè", body: "Gửi mã MML-… để cả nhóm vào sảnh chờ trước phiên đầu.", tone: "from-game-accent/50 to-game-accent/10 text-game-accent" },
  { icon: Swords, title: "Thi đấu", body: "Mỗi người một tài khoản Đầu tư giả lập, bảng xếp hạng cập nhật sau mỗi phiên.", tone: "from-medal-gold/50 to-medal-gold/10 text-medal-gold" },
];

/** Icon khối nổi nhẹ: nền chuyển sắc, viền sáng mép trên, bóng dưới */
function Tile({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) {
  return (
    <span className={cx("relative grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-b shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_10px_18px_-10px_var(--color-game-shadow)]", tone)}>
      <Icon className="size-5.5 drop-shadow-[0_2px_3px_var(--color-game-shadow)]" strokeWidth={2.2} aria-hidden />
    </span>
  );
}

export function LeaguesView({ data }: { data: LeaguesOverview }) {
  const live = data.leagues.filter((l) => l.status === "running" || l.status === "upcoming");
  const done = data.leagues.filter((l) => l.status === "ended" || l.status === "canceled");
  const owned = data.leagues.filter((l) => l.is_owner && (l.status === "running" || l.status === "upcoming")).length;
  const canCreate = owned < data.options.max_owned;
  return (
    <MotionConfig reducedMotion="user">
      <main className={cx("flex flex-col gap-6 sm:gap-8", MONTH_FRAME)}>
        <h1 className="sr-only">Giải nhóm</h1>
        <ContestBar active="league" />

        {/* Banner CLB: lời mời tạo giải, ô mã mời */}
        <section aria-labelledby="league-hero" className="game-card relative isolate overflow-hidden rounded-3xl p-5 sm:p-8">
          <span aria-hidden className="pointer-events-none absolute -top-24 -left-20 -z-10 size-80 rounded-full bg-pos/18 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -right-24 -bottom-28 -z-10 size-80 rounded-full bg-medal-gold/10 blur-3xl" />
          {/* Vân khiên chìm ở góc phải: dấu hiệu CLB */}
          <span aria-hidden className="pointer-events-none absolute top-6 right-6 -z-10 hidden h-44 w-40 bg-linear-to-b from-fg/6 to-transparent [clip-path:polygon(50%_0,100%_14%,100%_62%,50%_100%,0_62%,0_14%)] lg:block" />
          <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
            <div className="flex flex-col gap-4">
              <h2 id="league-hero" className="m-0 max-w-xl font-brand text-[28px] leading-[1.1] font-extrabold tracking-tight text-fg sm:text-[40px]">
                Lập câu lạc bộ đầu tư của riêng nhóm bạn
              </h2>
              <p className="m-0 max-w-lg text-[15px] leading-relaxed text-fg-2">
                Giải riêng, vào bằng mã mời. Mỗi người một tài khoản tiền ảo; bảng xếp hạng chỉ có biệt danh và kết quả, không lộ mã hay lệnh của ai.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {canCreate
                  ? <Link href={LEAGUE_NEW_HREF} className={GLOW_CTA}><Plus className="size-5" strokeWidth={2.5} aria-hidden />Tạo giải nhóm</Link>
                  : <p className="m-0 flex h-12 items-center rounded-xl border border-fg/10 px-4 text-sm text-muted">Bạn đã có {fmtInt(data.options.max_owned)} giải tự tạo chưa kết thúc.</p>}
                <p className="m-0 text-sm text-muted tabular-nums">
                  <b className="font-mono text-fg">{fmtInt(live.length)}</b> giải đang chơi · <b className="font-mono text-fg">{fmtInt(done.length)}</b> đã xong
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-fg/10 bg-game-elev-2/80 p-4 backdrop-blur-sm sm:p-5"><CodeSlotInput /></div>
          </div>
        </section>

        <section aria-labelledby="league-mine-h" className="flex flex-col gap-3">
          <h2 id="league-mine-h" className="m-0 flex items-baseline gap-2 text-lg font-bold text-fg">
            Giải của bạn{live.length > 0 && <span className="font-mono text-sm font-medium text-muted tabular-nums">{fmtInt(live.length)}</span>}
          </h2>
          {live.length === 0 ? (
            <div className="game-card flex flex-col items-center gap-3 rounded-2xl border-dashed px-6 py-10 text-center">
              <LeagueCrest name="+" status="upcoming" />
              <p className="m-0 text-base font-semibold text-fg">Bạn chưa ở giải nhóm nào</p>
              <p className="m-0 max-w-sm text-sm text-muted">Tạo giải rồi gửi mã mời cho bạn bè, hoặc nhập mã mời bạn nhận được ở banner phía trên.</p>
            </div>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{live.map((lg, i) => <LeagueCard key={lg.code} lg={lg} index={i} />)}</ul>
          )}
        </section>

        {done.length > 0 && (
          <section aria-labelledby="league-done-h" className="flex flex-col gap-3">
            <h2 id="league-done-h" className="m-0 flex items-baseline gap-2 text-lg font-bold text-fg">
              Đã kết thúc<span className="font-mono text-sm font-medium text-muted tabular-nums">{fmtInt(done.length)}</span>
            </h2>
            <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{done.map((lg, i) => <LeagueCard key={lg.code} lg={lg} index={i} />)}</ul>
          </section>
        )}

        <section aria-labelledby="league-how" className="flex flex-col gap-3">
          <h2 id="league-how" className="m-0 text-lg font-bold text-fg">Cách hoạt động</h2>
          <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="game-card flex items-start gap-3.5 rounded-2xl p-4">
                <Tile icon={s.icon} tone={s.tone} />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-fg"><span className="mr-1.5 font-mono text-muted tabular-nums">{i + 1}.</span>{s.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["score", "roi"] as const).map((f) => (
              <div key={f} className="rounded-2xl border border-fg/8 bg-game-elev-2 p-4">
                <p className="m-0 text-sm font-semibold text-fg">{FORMAT_LABEL[f]}</p>
                <p className="m-0 mt-1 text-[13px] leading-snug text-muted">{FORMAT_HINT[f]}</p>
              </div>
            ))}
          </div>
          <p className="m-0 text-xs text-muted">{VIRTUAL_NOTE}</p>
        </section>
      </main>
    </MotionConfig>
  );
}
