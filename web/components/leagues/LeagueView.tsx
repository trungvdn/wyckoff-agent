"use client";

// Trang một giải nhóm (#102, docs/private-league.md#luồng). Sảnh chờ trước phiên đầu: đồng hồ đếm ngược kỹ thuật số tới
// 09:00 phiên đầu, khối Mời bạn bè đặt ưu tiên (chép mã, chép link), thành viên kèm nhân vật và vương miện Chủ phòng, luật.
// Phòng thi đấu: `LeagueHeader` (thể thức, Thách đấu 1v1, Giao dịch), rồi `LeagueArena`: Đường đua phát lại được điều khiển
// bảng xếp hạng; bảng tin, luật bên cạnh, thành viên trong hộp thoại. Bảng chỉ có biệt danh, hạng, điểm, ROI, sụt giảm, huy hiệu: không mã, lệnh
// hay tổng tài sản của ai. Thao tác của chủ giải với người khác (mời ra, hủy, kết thúc sớm) và Rời giải cần xác nhận.
import { MotionConfig } from "framer-motion";
import { CalendarClock, Flag, Link2, LogOut, RefreshCw, TriangleAlert, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCountdown } from "@/components/contests/CeremonyBanner";
import { ContestBar } from "@/components/contests/ContestBar";
import { monthPanel } from "@/components/contests/contestUi";
import { Modal as Dialog } from "@/components/paper/portfolio/parts";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { acceptLeagueRules, cancelLeague, endLeague, kickLeagueMember, leaveLeague, newLeagueCode } from "@/lib/api";
import { fmtInt, fmtWeekdayDate } from "@/lib/format";
import { LEAGUES_HREF, MONTH_FRAME, leagueInviteHref } from "@/lib/market";
import type { LeagueDetail, LeagueFeed, LeagueOptions, LeagueRace, LeagueSummary } from "@/lib/types";
import { LeagueFeedCard } from "./LeagueFeedCard";
import { LeagueForm } from "./LeagueForm";
import { LeagueHeader } from "./LeagueHeader";
import { InviteCardButton } from "./LeagueInviteCard";
import { LeagueMembers, MemberList } from "./LeagueMembers";
import { LeagueRulesCard } from "./LeagueRulesCard";
import { LeagueSummaryMain, LeagueSummarySide } from "./LeagueSummaryView";
import { LeagueArena } from "./race/LeagueArena";
import { crestsOf } from "./race/parts";
import { CopyIcon, VIRTUAL_NOTE, useCopy } from "./leagueUi";

const panel = cx(monthPanel, "relative flex min-w-0 flex-col gap-4 p-4 sm:p-5");
const quiet = "inline-flex min-h-11 cursor-pointer items-center gap-2 text-[13px] text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-pos";
const btn = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap transition-[background-color,box-shadow,border-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";

function PanelTitle({ id, children, aside }: { id: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 id={id} className="m-0 flex items-center gap-1.5 text-base font-bold text-fg">{children}</h2>
      {aside}
    </div>
  );
}

/** Hai cột của trang: nội dung chính và cột Bản tin, Luật; cột phải thành hai cột nhỏ từ 768px tới 1023px */
const COLS = "lg:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)] xl:grid-cols-[minmax(0,2fr)_minmax(330px,0.95fr)]";
const STACK = "flex min-w-0 flex-col gap-3 sm:gap-[17px]";
const ASIDE = "grid min-w-0 items-start gap-3 sm:gap-[17px] md:max-lg:grid-cols-2";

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
function InviteBox({ lg, onCode }: { lg: LeagueDetail; onCode: (code: string) => void }) {
  const { copied, copy } = useCopy<"code" | "link">();
  const [busy, setBusy] = useState(false);
  const code = lg.invite_code ?? "";
  const tail = code.replace(/^MML-/, "");
  async function regenerate() {
    setBusy(true);
    try { onCode((await newLeagueCode(lg.code)).invite_code); } catch { /* giữ mã cũ */ } finally { setBusy(false); }
  }
  return (
    <section aria-labelledby="league-invite-h" className={panel}>
      <PanelTitle id="league-invite-h" aside={
        <HelpTip term="Mã mời">Gửi mã hoặc link cho bạn bè. Người nhận cần đăng nhập, đặt biệt danh và đồng ý luật giải. Tạo mã mới thì mã cũ hết hiệu lực.</HelpTip>
      }>
        <Users className="size-4.5 text-pos" aria-hidden />Mời bạn bè
      </PanelTitle>
      {lg.status === "upcoming" && <p className="m-0 -mt-2 text-[13px] text-muted">Rủ đủ thành viên trước giờ khai mạc. Còn trống <b className="text-fg tabular-nums">{fmtInt(Math.max(0, lg.max_members - lg.members))}</b> chỗ.</p>}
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
  const [people, setPeople] = useState(false);
  const crest = useMemo(() => crestsOf(race), [race]);
  const canInvite = lg.is_owner && !!lg.invite_code && active;

  async function accept() {
    setRulesError(null);
    try { setLg(await acceptLeagueRules(lg.code, lg.rules_version)); } catch (err) { setRulesError(errMessage(err, "Chưa đồng ý được.").message); }
  }

  const kick = (nickname: string) => {
    setPeople(false);
    setPending({
      title: `Mời ${nickname} ra khỏi giải`, action: "Mời ra", danger: true,
      body: `${nickname} sẽ không còn trên bảng, lệnh chờ trong tài khoản giải hết hạn và không vào lại được bằng mã mời.`,
      run: async () => setLg(await kickLeagueMember(lg.code, nickname)),
    });
  };
  const rulesCard = <LeagueRulesCard lg={lg} race={race} onEdit={lg.is_owner && lobby ? () => setEditing(true) : undefined} />;
  const invite = canInvite && <InviteBox lg={lg} onCode={(code) => setLg({ ...lg, invite_code: code })} />;
  const members = <LeagueMembers lg={lg} crest={crest} onKick={kick} />;

  const leave = !active ? null : !lg.is_owner ? (
    <button type="button" className={quiet} onClick={() => setPending({
      title: "Rời giải", action: "Rời giải", danger: true,
      body: "Lệnh chờ trong tài khoản giải hết hạn, tài khoản chỉ còn xem và bạn không còn trên bảng xếp hạng. Bạn vào lại được bằng mã mời nếu giải còn nhận người.",
      run: async () => { await leaveLeague(lg.code); router.push(LEAGUES_HREF); },
    })}><LogOut className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Rời giải</button>
  ) : lobby ? (
    <button type="button" className={quiet} onClick={() => setPending({
      title: "Hủy giải?", action: "Hủy giải", danger: true,
      body: "Giải bị hủy với mọi thành viên, tài khoản giải đóng và mã mời hết hiệu lực. Không hoàn tác được.",
      run: async () => { await cancelLeague(lg.code); router.push(LEAGUES_HREF); },
    })}><LogOut className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Hủy giải</button>
  ) : (
    <button type="button" className={quiet} onClick={() => setPending({
      title: "Kết thúc giải sớm?", action: "Kết thúc sớm", danger: true,
      body: `Phiên cuối của giải thành phiên gần nhất đã đóng cửa; bảng phiên đó là kết quả chung cuộc cho cả ${fmtInt(lg.members)} thành viên. Lệnh đang chờ của phiên sau đó hết hạn, lệnh đã khớp sau đó không tính vào kết quả. Không hoàn tác được.`,
      run: async () => { setLg(await endLeague(lg.code)); router.refresh(); },
    })}><Flag className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Kết thúc sớm</button>
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className={cx("flex flex-col gap-3 sm:gap-[17px]", MONTH_FRAME)}>
        <ContestBar active="league" />

        <LeagueHeader lg={lg} canInvite={canInvite && !lobby} onMembers={() => setPeople(true)} />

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
          <>
            <div className={cx("grid gap-3 sm:gap-[17px]", canInvite && COLS)}>
              <CountdownHud day={lg.start_day} />
              {invite}
            </div>
            <div className={cx("grid items-start gap-3 sm:gap-[17px]", COLS)}>
              <div className={STACK}>
                {members}
                {!canInvite && <p className={cx(monthPanel, "m-0 px-4 py-3 text-sm text-fg-2 sm:px-5")}>Muốn rủ thêm bạn? Nhờ chủ phòng <b className="text-fg">{lg.owner}</b> gửi mã mời của giải.</p>}
              </div>
              <div className={ASIDE}><LeagueFeedCard code={lg.code} initial={feed} crest={crest} />{rulesCard}</div>
            </div>
          </>
        ) : (
          <div className={cx("grid items-start gap-3 sm:gap-[17px]", COLS)}>
            <div className={STACK}>
              <LeagueArena race={race} lg={lg} crest={crest} members={members} />
              {summary && <LeagueSummaryMain s={summary} />}
            </div>
            <div className={ASIDE}>
              <LeagueFeedCard code={lg.code} initial={feed} crest={crest} />
              {rulesCard}
              {summary && <LeagueSummarySide s={summary} />}
            </div>
          </div>
        )}
        <div className="flex min-h-11 items-center justify-between gap-4 text-xs text-muted"><p className="m-0">{VIRTUAL_NOTE}</p><span className="flex-none">{leave}</span></div>
        {people && (
          <Dialog title={`Thành viên ${fmtInt(lg.members)}/${fmtInt(lg.max_members)}`} onClose={() => setPeople(false)}>
            {!lobby && invite}
            <MemberList lg={lg} crest={crest} onKick={kick} dense />
          </Dialog>
        )}
        {pending && <ConfirmDialog p={pending} onClose={() => setPending(null)} />}
      </main>
    </MotionConfig>
  );
}
