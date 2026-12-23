"use client";

// Trang một giải nhóm (#102, docs/private-league.md#luồng). Sảnh chờ trước phiên đầu: đồng hồ đếm ngược kỹ thuật số tới
// 09:00 phiên đầu, khối Mời bạn bè đặt ưu tiên (chép mã, chép link), thành viên kèm nhân vật và vương miện Chủ phòng, luật.
// Phòng thi đấu: header (thể thức, Thách đấu 1v1, Giao dịch), rồi `LeagueArena`: Đường đua phát lại được điều khiển vị trí
// của mình, bảng xếp hạng, so găng; bảng tin, thành viên, luật bên cạnh. Bảng chỉ có biệt danh, hạng, điểm, ROI, sụt giảm, huy hiệu: không mã, lệnh
// hay tổng tài sản của ai. Thao tác của chủ giải với người khác (mời ra, hủy, kết thúc sớm) và Rời giải cần xác nhận.
import { MotionConfig, motion } from "framer-motion";
import { CalendarClock, Crown, Link2, LogOut, RefreshCw, Swords, TriangleAlert, UserMinus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarBadge } from "@/components/contests/AvatarBadge";
import { useCountdown } from "@/components/contests/CeremonyBanner";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { acceptLeagueRules, cancelLeague, endLeague, kickLeagueMember, leaveLeague, newLeagueCode } from "@/lib/api";
import { fmtInt, fmtWeekdayDate } from "@/lib/format";
import { LEAGUES_HREF, NARROW_FRAME, PAPER_HREF, duelLeagueHref, leagueInviteHref, paperHref } from "@/lib/market";
import type { LeagueDetail, LeagueFeed, LeagueOptions, LeagueRace, LeagueSummary } from "@/lib/types";
import { LeagueFeedCard } from "./LeagueFeedCard";
import { LeagueForm } from "./LeagueForm";
import { InviteCardButton } from "./LeagueInviteCard";
import { LeagueSummaryMain, LeagueSummarySide } from "./LeagueSummaryView";
import { LeagueArena } from "./race/LeagueArena";
import { CopyIcon, FORMAT_LABEL, LeagueCrest, LeagueRules, LeagueStatusPill, VIRTUAL_NOTE, progressText, useCopy } from "./leagueUi";

const panel = "game-card relative flex min-w-0 flex-col gap-4 rounded-2xl p-4 sm:p-5";
const btn = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap transition-[background-color,box-shadow,border-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";

function PanelTitle({ id, children, aside }: { id: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 id={id} className="m-0 flex items-center gap-1.5 text-base font-bold text-fg">{children}</h2>
      {aside}
    </div>
  );
}

type Pending = { title: string; body: string; action: string; danger?: boolean; run: () => Promise<void> };

/** Hộp xác nhận an toàn cho thao tác không hoàn tác được: biểu tượng cảnh báo, câu nói rõ hậu quả, nút nguy hiểm màu đỏ */
function ConfirmDialog({ p, onClose }: { p: Pending; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    try {
      await p.run();
      onClose();
    } catch (err) {
      setError(errMessage(err, "Không thực hiện được.").message);
      setBusy(false);
    }
  }
  return (
    <Modal label={p.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", p.danger ? "bg-neg/15 text-neg" : "bg-pos/15 text-pos")}>
            <TriangleAlert className="size-5" aria-hidden />
          </span>
          <p className="m-0 text-[15px] leading-relaxed text-fg-2">{p.body}</p>
        </div>
        <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} autoFocus>Quay lại</Button>
          <Button variant={p.danger ? "danger" : "primary"} disabled={busy} onClick={go}>{busy ? "Đang thực hiện…" : p.action}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Một khối số của đồng hồ: số lớn chữ số đều cột trong ô nổi, nhãn nhỏ dưới */
function Digit({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="relative grid h-[72px] min-w-[68px] place-items-center overflow-hidden rounded-2xl border border-fg/12 bg-linear-to-b from-game-elev-3 to-game-elev-1 px-2 font-mono text-[40px] leading-none font-bold text-fg tabular-nums shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_14px_28px_-16px_var(--color-game-shadow)] sm:h-24 sm:min-w-[92px] sm:text-[56px]">
        {/* vạch giữa như đồng hồ lật */}
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-fg/10" />
        {value}
      </span>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
  );
}

/** Đồng hồ đếm ngược kỹ thuật số tới 09:00 phiên đầu (giờ Việt Nam); hết giờ thì trang tải lại. Trước khi trang hiện ở
 *  trình duyệt thì giữ chỗ "--" cùng kích thước. */
function CountdownHud({ day }: { day: string }) {
  const left = useCountdown(`${day}T09:00:00+07:00`);
  const s = left == null ? null : Math.max(0, Math.floor(left / 1000));
  const pad = (x: number) => String(x).padStart(2, "0");
  const days = s == null ? 0 : Math.floor(s / 86400);
  const parts = s == null ? ["--", "--", "--"] : [pad(Math.floor((s % 86400) / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)];
  return (
    <section aria-labelledby="league-hud-h" className={cx(panel, "items-center overflow-hidden text-center")}>
      <span aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-event/15 blur-3xl" />
      <h2 id="league-hud-h" className="relative m-0 flex items-center gap-1.5 text-sm font-semibold text-event"><CalendarClock className="size-4" aria-hidden />Khai mạc sau</h2>
      <div className="relative flex items-start justify-center gap-1.5 sm:gap-3" role="timer" aria-live="off"
        aria-label={s == null ? "Đang tính thời gian" : `${days > 0 ? `${days} ngày ` : ""}${parts[0]} giờ ${parts[1]} phút ${parts[2]} giây`}>
        {days > 0 && <><Digit value={pad(days)} label="ngày" /><span aria-hidden className="pt-4 font-mono text-3xl text-faint sm:pt-6 sm:text-4xl">:</span></>}
        <Digit value={parts[0]} label="giờ" />
        <span aria-hidden className="pt-4 font-mono text-3xl text-faint sm:pt-6 sm:text-4xl">:</span>
        <Digit value={parts[1]} label="phút" />
        <span aria-hidden className="pt-4 font-mono text-3xl text-faint sm:pt-6 sm:text-4xl">:</span>
        <Digit value={parts[2]} label="giây" />
      </div>
      <p className="relative m-0 text-sm text-fg-2 tabular-nums">
        Phiên đầu <b className="text-fg">09:00, {fmtWeekdayDate(day)}</b>. Lệnh đặt trước giờ này chưa được nhận.
      </p>
    </section>
  );
}

/** Khối Mời bạn bè: mã lớn dạng ô ký tự, chép mã, chép link mời (đổi sang "Đã chép" 2 giây), thẻ mời PNG, tạo mã mới */
function InviteBox({ lg, onCode, hero }: { lg: LeagueDetail; onCode: (code: string) => void; hero?: boolean }) {
  const { copied, copy } = useCopy<"code" | "link">();
  const [busy, setBusy] = useState(false);
  const code = lg.invite_code ?? "";
  const tail = code.replace(/^MML-/, "");
  async function regenerate() {
    setBusy(true);
    try { onCode((await newLeagueCode(lg.code)).invite_code); } catch { /* giữ mã cũ */ } finally { setBusy(false); }
  }
  return (
    <section aria-labelledby="league-invite-h" className={cx(panel, hero && "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-pos)_35%,transparent),0_22px_48px_-26px_var(--color-pos)]")}>
      <PanelTitle id="league-invite-h" aside={
        <HelpTip term="Mã mời">Gửi mã hoặc link cho bạn bè. Người nhận cần đăng nhập, đặt biệt danh và đồng ý luật giải. Tạo mã mới thì mã cũ hết hiệu lực.</HelpTip>
      }>
        <Users className="size-4.5 text-pos" aria-hidden />Mời bạn bè
      </PanelTitle>
      {hero && <p className="m-0 -mt-2 text-[13px] text-muted">Rủ đủ thành viên trước giờ khai mạc. Còn trống <b className="font-mono text-fg tabular-nums">{fmtInt(Math.max(0, lg.max_members - lg.members))}</b> chỗ.</p>}
      <p className="m-0 flex flex-wrap items-center gap-1" aria-label={`Mã mời ${code}`}>
        <span className="mr-1 font-mono text-lg font-bold text-muted" aria-hidden>MML-</span>
        {tail.split("").map((ch, i) => (
          <span key={i} aria-hidden className="grid h-11 w-9 place-items-center rounded-lg border border-pos/35 bg-sunken font-mono text-xl font-bold text-fg shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--color-pos)_35%,transparent)]">{ch}</span>
        ))}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => copy("code", code)}
          className={cx(btn, copied === "code" ? "border border-pos bg-pos/15 text-pos" : "bg-pos text-on-pos hover:bg-pos-hover")}>
          <CopyIcon done={copied === "code"} />{copied === "code" ? "Đã chép" : "Chép mã"}
        </button>
        <button type="button" onClick={() => copy("link", `${window.location.origin}${leagueInviteHref(code)}`)}
          className={cx(btn, "border", copied === "link" ? "border-pos bg-pos/15 text-pos" : "border-fg/15 bg-game-elev-3 text-fg hover:border-pos/50")}>
          {copied === "link" ? <CopyIcon done /> : <Link2 className="size-4" aria-hidden />}{copied === "link" ? "Đã chép" : "Chép link mời"}
        </button>
      </div>
      <span role="status" className="sr-only">{copied ? "Đã chép vào bộ nhớ tạm" : ""}</span>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fg/8 pt-3">
        <InviteCardButton lg={lg} />
        <button type="button" onClick={regenerate} disabled={busy}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 bg-transparent text-[13px] text-muted hover:text-fg disabled:cursor-progress">
          <RefreshCw className={cx("size-3.5", busy && "motion-safe:animate-spin")} aria-hidden="true" />Tạo mã mới
        </button>
      </div>
    </section>
  );
}

function Members({ lg, ask, onChange }: { lg: LeagueDetail; ask: (p: Pending) => void; onChange: (lg: LeagueDetail) => void }) {
  const canKick = lg.is_owner && (lg.status === "upcoming" || lg.status === "running");
  const ready = lg.member_list.filter((m) => m.agreed).length;
  return (
    <section aria-labelledby="league-members-h" className={panel}>
      <PanelTitle id="league-members-h" aside={
        <span className="font-mono text-xs text-muted tabular-nums">{fmtInt(ready)} sẵn sàng · {fmtInt(lg.members)}/{fmtInt(lg.max_members)}</span>
      }>Thành viên đã gia nhập</PanelTitle>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {lg.member_list.map((m, i) => (
          <motion.li key={m.nickname} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.04 * Math.min(i, 8) }}
            className={cx("flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2",
              m.you ? "border-pos/45 bg-pos/10" : m.owner ? "border-medal-gold/35 bg-medal-gold/5" : "border-fg/8 bg-game-elev-2")}>
            <span className="relative shrink-0">
              <AvatarBadge avatar={null} seed={m.nickname} size={38} />
              {m.owner && <Crown className="absolute -top-2 -right-1.5 size-4 rotate-12 text-medal-gold drop-shadow-[0_0_6px_var(--color-medal-gold)]" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-fg">{m.nickname}</span>
                {m.you && <span className="rounded-full bg-pos px-1.5 py-px text-[10px] font-bold text-on-pos">Bạn</span>}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 text-xs">
                {m.owner && <span className="font-semibold text-medal-gold-fg">Chủ phòng</span>}
                <span className={cx("inline-flex items-center gap-1", m.agreed ? "text-pos" : "text-ref")}>
                  <span className={cx("size-1.5 rounded-full", m.agreed ? "bg-pos" : "bg-ref")} aria-hidden />{m.agreed ? "Sẵn sàng" : "Chờ đồng ý luật"}
                </span>
              </span>
            </span>
            {canKick && !m.owner && (
              <button type="button" aria-label={`Mời ${m.nickname} ra khỏi giải`}
                onClick={() => ask({
                  title: `Mời ${m.nickname} ra khỏi giải`, action: "Mời ra", danger: true,
                  body: `${m.nickname} sẽ không còn trên bảng, lệnh chờ trong tài khoản giải hết hạn và không vào lại được bằng mã mời.`,
                  run: async () => onChange(await kickLeagueMember(lg.code, m.nickname)),
                })}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-transparent text-muted hover:bg-neg/10 hover:text-neg">
                <UserMinus className="size-4" aria-hidden="true" />
              </button>
            )}
          </motion.li>
        ))}
        {Array.from({ length: Math.min(3, Math.max(0, lg.max_members - lg.members)) }, (_, i) => (
          <li key={`empty-${i}`} aria-hidden className="flex min-h-14 items-center gap-2.5 rounded-xl border border-dashed border-fg/12 px-2.5 text-xs text-faint">
            <span className="grid size-[38px] place-items-center rounded-full border border-dashed border-fg/15">+</span>Chỗ trống
          </li>
        ))}
      </ul>
    </section>
  );
}

type Panel = "bang" | "tin" | "thong-tin";

export function LeagueView({ data, race, feed, summary, options, nickname }: {
  data: LeagueDetail; race: LeagueRace | null; feed: LeagueFeed | null;
  /** Tổng kết (chỉ khi giải đã kết thúc) */
  summary: LeagueSummary | null;
  options: LeagueOptions; nickname: string | null;
}) {
  const router = useRouter();
  const [lg, setLg] = useState(data);
  const [pending, setPending] = useState<Pending | null>(null);
  const [editing, setEditing] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  // Trang tải lại dữ liệu mới (router.refresh) thì dùng bản mới
  const [prev, setPrev] = useState(data);
  if (prev !== data) { setPrev(data); setLg(data); }
  const active = lg.status === "upcoming" || lg.status === "running";
  const lobby = lg.status === "upcoming";
  // Dưới 1024px một cột, ba phần thành tab; từ 1024px hiện cả hai cột
  const [tab, setTab] = useState<Panel>("bang");
  const show = (p: Panel) => (tab === p ? "flex" : "hidden lg:flex");
  const canInvite = lg.is_owner && !!lg.invite_code && active;

  async function accept() {
    setRulesError(null);
    try { setLg(await acceptLeagueRules(lg.code, lg.rules_version)); } catch (err) { setRulesError(errMessage(err, "Chưa đồng ý được.").message); }
  }

  const rulesCard = (
    <section aria-labelledby="league-rules-h" className={panel}>
      <PanelTitle id="league-rules-h" aside={lg.is_owner && lobby ? (
        <button type="button" onClick={() => setEditing(true)} className="min-h-9 cursor-pointer bg-transparent text-[13px] font-semibold text-pos hover:underline">Sửa luật</button>
      ) : undefined}>Luật giải</PanelTitle>
      <LeagueRules lg={lg} />
    </section>
  );

  const dangerZone = active && (
    <div className="flex flex-wrap gap-2">
      {!lg.is_owner && <Button variant="ghost" className="inline-flex items-center gap-1.5" onClick={() => setPending({
        title: "Rời giải", action: "Rời giải", danger: true,
        body: "Lệnh chờ trong tài khoản giải hết hạn, tài khoản chỉ còn xem và bạn không còn trên bảng xếp hạng. Bạn vào lại được bằng mã mời nếu giải còn nhận người.",
        run: async () => { await leaveLeague(lg.code); router.push(LEAGUES_HREF); },
      })}><LogOut className="size-4" aria-hidden />Rời giải</Button>}
      {lg.is_owner && lobby && <Button variant="ghost" onClick={() => setPending({
        title: "Hủy giải?", action: "Hủy giải", danger: true,
        body: "Giải bị hủy với mọi thành viên, tài khoản giải đóng và mã mời hết hiệu lực. Không hoàn tác được.",
        run: async () => { await cancelLeague(lg.code); router.push(LEAGUES_HREF); },
      })}>Hủy giải</Button>}
      {lg.is_owner && lg.status === "running" && <Button variant="ghost" onClick={() => setPending({
        title: "Kết thúc giải sớm?", action: "Kết thúc sớm", danger: true,
        body: `Phiên cuối của giải thành phiên gần nhất đã đóng cửa; bảng phiên đó là kết quả chung cuộc cho cả ${fmtInt(lg.members)} thành viên. Không hoàn tác được.`,
        run: async () => { setLg(await endLeague(lg.code)); router.refresh(); },
      })}>Kết thúc sớm</Button>}
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
        <ContestTabs />

        {/* Header phòng đấu: huy hiệu CLB, tên, thể thức, tiến độ; Thách đấu 1v1 viền ánh kim, Giao dịch */}
        <header className="game-card relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl p-4 sm:p-6">
          <span aria-hidden className={cx("pointer-events-none absolute -top-28 -left-16 -z-10 size-80 rounded-full blur-3xl", lobby ? "bg-event/12" : "bg-pos/14")} />
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <LeagueCrest name={lg.name} status={lg.status} size="lg" />
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h1 className="m-0 truncate font-brand text-2xl font-extrabold tracking-tight text-fg sm:text-[28px]">{lg.name}</h1>
                  <LeagueStatusPill status={lg.status} />
                </div>
                <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted tabular-nums">
                  <span className="rounded-md border border-fg/12 bg-game-elev-2 px-2 py-0.5 font-semibold text-fg-2">{FORMAT_LABEL[lg.format]}</span>
                  <span>{progressText(lg)}</span>
                  <span className="inline-flex items-center gap-1"><Crown className="size-3.5 text-medal-gold" aria-hidden />{lg.owner}</span>
                </p>
                {lg.description && <p className="m-0 max-w-2xl text-sm text-fg-2">{lg.description}</p>}
              </div>
            </div>
            {active && (
              <div className="flex shrink-0 flex-wrap gap-2">
                {/* Đấu Trường Nến Mù (#103): đấu một trận với bot rồi gửi lời thách đấu tới thành viên giải */}
                <Link href={duelLeagueHref(lg.code)}
                  className={cx(btn, "relative border border-transparent text-fg [background:linear-gradient(var(--color-game-elev-2),var(--color-game-elev-2))_padding-box,linear-gradient(120deg,var(--color-medal-gold),var(--color-medal-silver),var(--color-medal-bronze),var(--color-medal-gold))_border-box] hover:shadow-[0_0_24px_-6px_var(--color-medal-gold)]")}>
                  <Swords className="size-4 text-medal-gold" aria-hidden />Thách đấu 1v1
                </Link>
                <Link href={paperHref(PAPER_HREF, lg.code)} className={cx(btn, "bg-pos px-5 text-on-pos shadow-[0_10px_28px_-10px_var(--color-pos)] hover:bg-pos-hover")}>Giao dịch</Link>
              </div>
            )}
          </div>
        </header>

        {!lg.agreed && active && (
          <div role="status" className="flex flex-col gap-2 rounded-xl border border-ref/40 bg-ref/15 px-4 py-3 text-sm text-ref sm:flex-row sm:items-center sm:justify-between">
            <span>Chủ giải vừa đổi luật (bản {fmtInt(lg.rules_version)}). Đọc luật rồi đồng ý để sẵn sàng.</span>
            <span className="flex items-center gap-3">
              <span role={rulesError ? "alert" : undefined} className={cx("text-neg", !rulesError && "invisible")}>{rulesError ?? "—"}</span>
              <Button onClick={accept}>Đồng ý luật mới</Button>
            </span>
          </div>
        )}

        {editing ? (
          <LeagueForm options={options} nickname={nickname} league={lg} onSaved={(x) => { setLg(x); setEditing(false); router.refresh(); }} />
        ) : lobby ? (
          // Sảnh chờ: đồng hồ và Mời bạn bè ở hàng đầu, rồi thành viên, luật, bảng tin
          <div className="flex flex-col gap-4 sm:gap-5">
            <div className={cx("grid gap-4 sm:gap-5", canInvite && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
              <CountdownHud day={lg.start_day} />
              {canInvite ? <InviteBox lg={lg} hero onCode={(code) => setLg({ ...lg, invite_code: code })} /> : null}
            </div>
            <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
                <Members lg={lg} ask={setPending} onChange={setLg} />
                {!canInvite && (
                  <p className="m-0 rounded-xl border border-fg/10 bg-game-elev-2 px-4 py-3 text-sm text-fg-2">
                    Muốn rủ thêm bạn? Nhờ chủ phòng <b className="text-fg">{lg.owner}</b> gửi mã mời của giải.
                  </p>
                )}
                {rulesCard}
                {dangerZone}
              </div>
              <LeagueFeedCard code={lg.code} initial={feed} />
            </div>
          </div>
        ) : (
          <LeagueArena race={race} ended={lg.status === "ended"} canceled={lg.status === "canceled"} slots={{
            tabs: <UnderlineTabs label="Phần của trang giải" className="lg:hidden" tabs={([
              ["bang", "Đường đua"], ["tin", "Bản tin"], ["thong-tin", "Luật, thành viên"],
            ] as [Panel, string][]).map(([key, label]) => ({
              key, label, active: tab === key, id: `league-tab-${key}`, controls: `league-panel-${key}`, onClick: () => setTab(key),
            }))} />,
            boardCls: show("bang"),
            summaryMain: summary && <LeagueSummaryMain s={summary} />,
            summarySide: summary && <LeagueSummarySide s={summary} />,
            members: <div className={cx("flex-col gap-4 sm:gap-5", show("thong-tin"))}><Members lg={lg} ask={setPending} onChange={setLg} /></div>,
            aside: (
              <>
                <div id="league-panel-tin" role="tabpanel" aria-labelledby="league-tab-tin" className={cx("flex-col", show("tin"))}>
                  <LeagueFeedCard code={lg.code} initial={feed} />
                </div>
                <div id="league-panel-thong-tin" role="tabpanel" aria-labelledby="league-tab-thong-tin" className={cx("flex-col gap-4 sm:gap-5", show("thong-tin"))}>
                  {canInvite && <InviteBox lg={lg} onCode={(code) => setLg({ ...lg, invite_code: code })} />}
                  {rulesCard}
                  {dangerZone}
                </div>
              </>
            ),
          }} />
        )}
        <p className="m-0 text-xs text-muted">{VIRTUAL_NOTE}</p>
        {pending && <ConfirmDialog p={pending} onClose={() => setPending(null)} />}
      </main>
    </MotionConfig>
  );
}
