"use client";

// Thẻ chính của giải Sắp mở / Đang diễn ra ở trang Giải đấu (#86): thông số giải, đếm ngược tới phiên đầu, dòng của mình,
// rồi ngay bên dưới là danh sách ghi danh (Sắp mở) hoặc Top 3 và bảng xếp hạng rút gọn (Đang diễn ra). Mọi con số do
// server tính; bảng theo cùng quy tắc đóng băng với trang chi tiết.
import { MotionConfig } from "framer-motion";
import { ArrowRight, CalendarDays, Clock, ScrollText, Trophy, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { CardHeader, cx } from "@/components/ui/Card";
import { fmtCountdown, fmtDate, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { CONTEST_RULES_HREF, PAPER_HREF, contestHref, paperHref } from "@/lib/market";
import type { ContestBoardPreview, ContestOverviewItem, ContestRosterItem, ContestsOverview } from "@/lib/types";
import { ArenaPodium, BigStat, ConditionBadges, SeasonProgress, arenaPanel } from "./arena";
import { AvatarBadge } from "./AvatarBadge";
import { useCountdown } from "./CeremonyBanner";
import { BoardHead, BoardRow, SessionWarning, StatusPill, ghostLink, prizeText, primaryLink, roiTone } from "./contestUi";
import { JoinContestButton } from "./JoinContest";

/** Ô thông số giải trên banner: nhãn nhỏ, số `tabular-nums`, icon mảnh; `children` là phần phụ (thanh tiến độ) */
function Stat({ icon: Icon, label, value, tone, accent, children }: {
  icon: LucideIcon; label: string; value: string; tone?: string; accent?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className={cx("relative min-w-0 rounded-xl border px-3 py-2.5 sm:px-4 sm:py-3",
      accent ? "border-pos/35 bg-game-elev-2 shadow-[inset_0_0_0_999px_color-mix(in_srgb,var(--color-pos)_8%,transparent)]" : "border-fg/10 bg-game-elev-2")}>
      <p className="m-0 flex items-center gap-1.5 text-xs text-muted">
        <Icon className={cx("size-3.5 shrink-0", accent ? "text-pos" : "text-faint")} strokeWidth={1.75} aria-hidden="true" />
        {label}
      </p>
      <p className={cx("m-0 mt-0.5 font-mono text-[15px] font-semibold break-words tabular-nums sm:text-lg", tone)}>{value}</p>
      {children}
    </div>
  );
}

/** Ô đếm ngược tới 09:00 phiên đầu (giờ VN); trước khi trang hiện ở trình duyệt thì "—". */
function Countdown({ startDay }: { startDay: string }) {
  const left = useCountdown(`${startDay}T09:00:00+07:00`);
  return <Stat icon={Clock} accent label="Mở phiên đầu sau" value={fmtCountdown(left)} tone="text-pos" />;
}

function RulesSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{title}</h3>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-fg-2">{children}</ul>
    </section>
  );
}

/** Tóm tắt thể lệ: cách tính ROI, lệnh hợp lệ, điều kiện nhận giải. Số lấy từ API (vốn, số phiên tối thiểu, giải
 *  thưởng); bản đầy đủ có hiệu lực là trang Thể lệ (config/legal/the-le-giai-dau.md). */
function RulesDialog({ c, data, onClose }: { c: ContestOverviewItem; data: ContestsOverview; onClose: () => void }) {
  const min = fmtInt(data.min_active_sessions);
  return (
    <Modal label={`Thể lệ tóm tắt · ${c.name}`} onClose={onClose}>
      <div className="flex max-h-[min(65vh,560px)] flex-col gap-4 overflow-y-auto pr-1">
        <RulesSection title="Cách tính ROI">
          <li>Mỗi người nhận {fmtMoney(c.capital)} tiền ảo, cấp một lần, không nạp thêm hay đặt lại.</li>
          <li>ROI = (tổng tài sản − vốn ban đầu) / vốn ban đầu. Tổng tài sản gồm tiền và cổ phiếu tính theo giá đóng cửa của phiên.</li>
          <li>Xếp hạng sau mỗi phiên. Bằng ROI thì người có mức sụt giảm lớn nhất thấp hơn đứng trên, vẫn bằng thì người vào giải trước.</li>
        </RulesSection>
        <RulesSection title="Lệnh hợp lệ">
          <li>Đặt lệnh ở Đầu tư giả lập với tài khoản của giải, cùng quy tắc lô 100, bước giá, trần sàn, phí, thuế và T+2.</li>
          <li>Lệnh khớp sau phiên theo giá thật từng phút, chỉ tính giá từ lúc đặt lệnh và trong giới hạn thanh khoản.</li>
          <li>Một phiên có lệnh là phiên có ít nhất một lệnh khớp; lệnh chỉ đặt rồi hủy không tính.</li>
        </RulesSection>
        <RulesSection title="Điều kiện nhận giải và Quán quân">
          <li>Có lệnh khớp trong ít nhất {min} phiên của giải, email đã xác minh, mỗi người một tài khoản, tài khoản không bị khóa.</li>
          <li>Quán quân là người đủ điều kiện có ROI cao nhất ở phiên cuối. Người chưa đủ vẫn có hạng (nhãn Chưa đủ ĐK) nhưng giải chuyển cho người kế tiếp.</li>
          <li>Người vận hành xem lịch sử lệnh trước khi trao; nghi dùng nhiều tài khoản hay lợi dụng lỗi khớp lệnh thì bị loại.</li>
        </RulesSection>
        <RulesSection title="Giải thưởng">
          {data.prizes.map((p) => <li key={p.label}>{p.label}: {prizeText(p)}</li>)}
          <li>Thời hạn dùng gói dịch vụ, không quy đổi ra tiền.</li>
        </RulesSection>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <Link href={CONTEST_RULES_HREF} className="text-sm font-medium text-pos hover:text-pos-hover">Đọc đủ thể lệ →</Link>
        <Button variant="ghost" onClick={onClose}>Đóng</Button>
      </div>
    </Modal>
  );
}

/** Số thẻ ghi danh hiện trước khi bấm Xem tất cả */
const ROSTER_PREVIEW = 9;

function Roster({ c }: { c: ContestOverviewItem & { roster: ContestRosterItem[] } }) {
  const [all, setAll] = useState(false);
  const shown = all ? c.roster : c.roster.slice(0, ROSTER_PREVIEW);
  // Server gửi tối đa `ROSTER_MAX` người; phần còn lại chỉ đếm
  const more = all ? c.entrants - c.roster.length : 0;
  const listId = `roster-list-${c.code}`;
  return (
    <section aria-labelledby={`roster-${c.code}`} className={arenaPanel}>
      <CardHeader>
        <h2 id={`roster-${c.code}`} className="m-0 text-base font-semibold">Danh sách ghi danh</h2>
        <span className="text-xs text-muted">Bảng ROI có sau phiên {fmtDate(c.start_day)}</span>
      </CardHeader>
      {c.roster.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa ai ghi danh. Người tham gia đầu tiên sẽ hiện ở đây.</p>
      ) : (
        <ul id={listId} className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((r, i) => (
            <li key={`${r.nickname}-${i}`} className={cx("flex min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2", r.you ? "border-pos/50 bg-pos/10 shadow-[0_0_18px_-8px_var(--color-pos)]" : "border-fg/10 bg-game-elev-2")}>
              <AvatarBadge avatar={r.avatar} seed={r.nickname} size={34} />
              <div className="min-w-0">
                <p className="m-0 truncate text-sm font-medium">{r.nickname}{r.you && <span className="text-muted"> (bạn)</span>}</p>
                <p className="m-0 flex items-center gap-1 text-xs text-pos"><span className="size-1.5 rounded-full bg-pos" aria-hidden="true" />Sẵn sàng</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="m-0 text-xs text-muted">và {fmtInt(more)} người khác.</p>}
      {c.roster.length > ROSTER_PREVIEW && (
        <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((x) => !x)}
          className="self-start text-sm font-medium text-pos hover:text-pos-hover">
          {all ? "Thu gọn" : `Xem tất cả (${fmtInt(c.entrants)} người)`}
        </button>
      )}
    </section>
  );
}

function Board({ c, board, required }: { c: ContestOverviewItem; board: ContestBoardPreview; required: number }) {
  const rest = board.rows.slice(3);
  const meInTop = board.me != null && !board.me.rank_frozen && board.rows.some((r) => r.rank === board.me?.rank && r.nickname === board.me?.nickname);
  const meOnPodium = meInTop && board.me != null && board.me.rank != null && board.me.rank <= 3;
  return (
    <section aria-labelledby={`board-${c.code}`} className={arenaPanel}>
      <CardHeader>
        <h2 id={`board-${c.code}`} className="m-0 flex items-center gap-2 text-base font-semibold">
          <Trophy className="size-4.5 text-medal-gold" strokeWidth={1.75} aria-hidden="true" />Bục vinh quang
        </h2>
        <span className="text-xs text-muted">{board.as_of ? `Tính tới phiên ${fmtDate(board.as_of)}` : "Chưa có phiên được xếp hạng"}</span>
      </CardHeader>
      {board.frozen && (
        <p role="note" className="m-0 rounded-lg bg-event-soft px-3 py-2 text-sm text-event">
          Đóng băng từ phiên {fmtDate(board.frozen.from_day)} tới lễ trao giải{board.frozen.as_of ? `: bảng dừng ở phiên ${fmtDate(board.frozen.as_of)}` : ""}. Hạng mới công bố ở lễ.
        </p>
      )}
      {board.rows.length === 0 && !board.me ? (
        <p className="m-0 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
          {board.frozen ? "Bảng xếp hạng công bố ở lễ trao giải." : "Bục vinh quang có sau phiên đầu tiên của giải. Đặt lệnh khớp để có tên trên bảng."}
        </p>
      ) : (
        <>
          {/* Sân khấu: nền tối dần, vạch sàn sáng mờ dưới chân bục */}
          <div className="relative -mx-1 rounded-xl bg-linear-to-b from-transparent via-medal-gold/5 to-pos/5 px-1 pb-0">
            <ArenaPodium rows={board.rows} />
            <span className="block h-px bg-linear-to-r from-transparent via-medal-gold/50 to-transparent" aria-hidden="true" />
          </div>
          {(rest.length > 0 || (board.me && !meInTop) || meOnPodium) && (
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-sm">
                <BoardHead />
                <tbody>
                  {rest.map((r) => <BoardRow key={r.rank} row={r} me={meInTop && r.rank === board.me?.rank} required={required} />)}
                  {board.me && !meInTop && <BoardRow row={board.me} me required={required} />}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Link href={contestHref(c.code)} className="self-start text-sm font-medium text-pos hover:text-pos-hover">Xem đủ bảng xếp hạng</Link>
    </section>
  );
}

/** Khối hiệu suất của mình trên banner: hạng, ROI tạm tính, huy hiệu điều kiện nhận giải */
function MyStanding({ c, min }: { c: ContestOverviewItem; min: number }) {
  const me = c.me;
  if (!me) {
    return <p className="m-0 text-sm text-muted">Hạng và ROI của bạn có sau phiên đầu tiên được xếp hạng.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-[auto_auto_minmax(0,1fr)] md:items-end md:gap-x-10">
      <BigStat label={me.rank_frozen ? "Hạng (trước đóng băng)" : "Hạng hiện tại"}
        value={me.rank == null ? "—" : fmtInt(me.rank)} sub={me.rank == null ? undefined : `/${fmtInt(me.entrants)}`} />
      <BigStat label="ROI tạm tính" value={fmtPct2(me.roi_pct)} tone={roiTone(me.roi_pct)} />
      <div className="col-span-2 md:col-span-1">
        <ConditionBadges done={me.active_sessions} required={min} />
      </div>
    </div>
  );
}

export function ContestHero({ c, data }: { c: ContestOverviewItem; data: ContestsOverview }) {
  const min = data.min_active_sessions;
  const missing = c.me ? Math.max(0, min - c.me.active_sessions) : null;
  const upcoming = c.status === "upcoming";
  const topPrize = data.prizes[0];
  const [rules, setRules] = useState(false);
  return (
    <MotionConfig reducedMotion="user">
    <div className="flex flex-col gap-4 sm:gap-5">
      <section aria-labelledby={`contest-${c.code}`}
        className={cx("relative isolate flex min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border bg-game-elev-1 p-4 sm:p-6",
          upcoming ? "border-event/40" : "border-pos/45 shadow-[0_24px_60px_-34px_var(--color-pos)]")}>
        {/* Nền banner: quầng ngọc lục bảo góc trái, ánh kim góc phải, lưới sàn đấu mờ, vạch ánh kim mép trên */}
        <span className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true"
          style={{
            backgroundImage: [
              `radial-gradient(70% 90% at 0% 0%, color-mix(in srgb, var(--color-${upcoming ? "event" : "pos"}) 22%, transparent), transparent 70%)`,
              "radial-gradient(50% 80% at 100% 0%, color-mix(in srgb, var(--color-medal-gold) 16%, transparent), transparent 70%)",
              "linear-gradient(color-mix(in srgb, var(--color-fg) 5%, transparent) 1px, transparent 1px)",
              "linear-gradient(90deg, color-mix(in srgb, var(--color-fg) 5%, transparent) 1px, transparent 1px)",
            ].join(","),
            backgroundSize: "auto, auto, 28px 28px, 28px 28px",
            maskImage: "linear-gradient(180deg, black 55%, transparent)",
          }} />
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-medal-gold/70 to-transparent" aria-hidden="true" />
        <Trophy className="pointer-events-none absolute -top-4 -right-6 -z-10 size-40 text-medal-gold opacity-[0.07] sm:size-56" strokeWidth={1.25} aria-hidden="true" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <StatusPill status={c.status} label={c.status_label} />
            <h2 id={`contest-${c.code}`} className="m-0 mt-2.5 font-brand text-2xl font-extrabold tracking-tight sm:text-[32px] sm:leading-tight">{c.name}</h2>
            <p className="m-0 mt-1 text-sm text-muted">
              <span className="tabular-nums">{fmtDate(c.start_day)} – {fmtDate(c.end_day)}</span>
              {upcoming && <>, mở đăng ký <span className="tabular-nums">{fmtDate(c.open_day)}</span></>}
              {topPrize && <>. Thưởng tới <span className="font-medium text-medal-gold-fg">{prizeText(topPrize)}</span></>}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat icon={Wallet} label="Vốn khởi điểm" value={fmtMoney(c.capital)} />
          <Stat icon={CalendarDays} label="Thời gian" value={`${fmtInt(c.sessions)} phiên`} />
          <Stat icon={Users} label="Người tham gia" value={`${fmtInt(c.entrants)} người`} />
          {upcoming
            ? <Countdown startDay={c.start_day} />
            : (
              <Stat icon={Clock} accent label="Tiến độ mùa giải" value={`${fmtInt(c.sessions_done)}/${fmtInt(c.sessions)} phiên`}>
                <SeasonProgress done={c.sessions_done} total={c.sessions} />
              </Stat>
            )}
        </div>
        {c.joined && !upcoming && (
          <div className="rounded-xl border border-fg/10 bg-sunken/70 p-4 sm:p-5">
            <MyStanding c={c} min={min} />
          </div>
        )}
        <SessionWarning w={c.warning} />
        {/* Chân banner: điều kiện hoặc thưởng bên trái, Thể lệ và nút hành động chính bên phải */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fg/10 pt-4">
          <p className="m-0 max-w-[62ch] text-sm text-muted">
            {/* Thiếu phiên lúc giải sắp hết đã có thanh nhắc ở trên; đủ phiên thì không nhắc gì */}
            {c.joined
              ? upcoming
                ? `Bạn đã tham gia. Lệnh trong giải nhận từ phiên ${fmtDate(c.start_day)}.`
                : c.me == null
                  ? "Bảng xếp hạng có sau phiên đầu tiên của giải."
                  : missing && !c.warning
                    ? `Cần có lệnh khớp trong ${fmtInt(min)} phiên để đủ điều kiện nhận giải.`
                    : null
              : c.registration_open
                ? `Thưởng: ${data.prizes.map((p) => `${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}: ${prizeText(p)}`).join("; ")}.`
                : "Đã hết thời gian đăng ký."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ghostLink} aria-haspopup="dialog" onClick={() => setRules(true)}>
              <ScrollText className="mr-1.5 size-4" strokeWidth={1.75} aria-hidden="true" />Thể lệ
            </button>
            {c.joined
              ? (
                <Link href={paperHref(PAPER_HREF, c.code)}
                  className={cx(primaryLink, "group gap-1.5 shadow-[0_10px_24px_-12px_var(--color-pos)]")}>
                  Giao dịch trong giải
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} aria-hidden="true" />
                </Link>
              )
              : c.registration_open && <JoinContestButton contest={c} profile={data.profile} rulesVersion={data.rules_version} />}
          </div>
        </div>
      </section>
      {c.roster && <Roster c={{ ...c, roster: c.roster }} />}
      {c.board && <Board c={c} board={c.board} required={min} />}
      {rules && <RulesDialog c={c} data={data} onClose={() => setRules(false)} />}
    </div>
    </MotionConfig>
  );
}
