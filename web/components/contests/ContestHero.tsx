"use client";

// Thẻ chính của giải Sắp mở / Đang diễn ra ở trang Giải đấu (#86): thông số giải, đếm ngược tới phiên đầu, dòng của mình,
// rồi ngay bên dưới là danh sách ghi danh (Sắp mở) hoặc Top 3 và bảng xếp hạng rút gọn (Đang diễn ra). Mọi con số do
// server tính; bảng theo cùng quy tắc đóng băng với trang chi tiết.
import { Activity, CalendarDays, Clock, Medal, TrendingUp, Trophy, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { fmtCountdown, fmtDate, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { CONTEST_RULES_HREF, PAPER_HREF, contestHref, paperHref } from "@/lib/market";
import type { ContestBoardPreview, ContestMine, ContestOverviewItem, ContestRosterItem, ContestsOverview, MedalKind } from "@/lib/types";
import { AvatarBadge } from "./AvatarBadge";
import { useCountdown } from "./CeremonyBanner";
import { BoardHead, BoardRow, SessionWarning, StatusPill, ghostLink, prizeText, primaryLink, roiTone } from "./contestUi";
import { JoinContestButton } from "./JoinContest";

/** Ô chỉ số trên thẻ chính: nền kính mờ tối nổi trên nền chuyển màu, icon mảnh ở góc phải; `accent` là ô nhấn (đếm ngược). */
function Stat({ icon: Icon, label, value, tone, accent }: { icon: LucideIcon; label: string; value: string; tone?: string; accent?: boolean }) {
  return (
    <div className={cx("relative min-w-0 rounded-lg border px-3 py-2.5 backdrop-blur-md",
      accent ? "border-pos/30 bg-pos/10" : "border-fg/10 bg-bg/60")}>
      <Icon className={cx("absolute top-2.5 right-2.5 size-4", accent ? "text-pos" : "text-faint")} strokeWidth={1.5} aria-hidden="true" />
      <p className="m-0 pr-6 text-xs text-muted">{label}</p>
      <p className={cx("m-0 font-mono text-[15px] font-semibold break-words tabular-nums sm:text-lg", tone)}>{value}</p>
    </div>
  );
}

/** Ô đếm ngược tới 09:00 phiên đầu (giờ VN); trước khi trang hiện ở trình duyệt thì "—". */
function Countdown({ startDay }: { startDay: string }) {
  const left = useCountdown(`${startDay}T09:00:00+07:00`);
  return <Stat icon={Clock} accent label="Mở phiên đầu sau" value={fmtCountdown(left)} tone="text-pos" />;
}

function rankText(me: ContestMine) {
  if (me.rank == null) return "Chờ công bố";
  return me.top_pct != null ? `${fmtInt(me.rank)}/${fmtInt(me.entrants)} · top ${fmtInt(me.top_pct)}%` : `${fmtInt(me.rank)}/${fmtInt(me.entrants)}`;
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
    <Card labelledBy={`roster-${c.code}`}>
      <CardHeader>
        <Eyebrow id={`roster-${c.code}`}>Danh sách ghi danh</Eyebrow>
        <span className="text-xs text-muted">Bảng ROI có sau phiên {fmtDate(c.start_day)}</span>
      </CardHeader>
      {c.roster.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa ai ghi danh. Người tham gia đầu tiên sẽ hiện ở đây.</p>
      ) : (
        <ul id={listId} className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((r, i) => (
            <li key={`${r.nickname}-${i}`} className={cx("flex min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2", r.you ? "border-pos/40 bg-pos-soft/40" : "border-line")}>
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
    </Card>
  );
}

const PODIUM: MedalKind[] = ["cup", "silver", "bronze"];
/** Viền và nền của thẻ Top 3 theo hạng (token `medal-*` nên đúng cả nền sáng, tối); Hạng 1 nổi hơn: viền đậm hơn, bóng */
const PODIUM_TONE = [
  "border-medal-gold/40 from-medal-gold/10 shadow-lg ring-1 ring-medal-gold/15",
  "border-medal-silver/30 from-medal-silver/10",
  "border-medal-bronze/30 from-medal-bronze/10",
];

function Board({ c, board }: { c: ContestOverviewItem; board: ContestBoardPreview }) {
  const top = board.rows.slice(0, 3);
  const rest = board.rows.slice(3);
  const meInTop = board.me != null && !board.me.rank_frozen && board.rows.some((r) => r.rank === board.me?.rank && r.nickname === board.me?.nickname);
  return (
    <Card labelledBy={`board-${c.code}`}>
      <CardHeader>
        <Eyebrow id={`board-${c.code}`}>Bảng xếp hạng</Eyebrow>
        <span className="text-xs text-muted">{board.as_of ? `Tính tới phiên ${fmtDate(board.as_of)}` : "Chưa có phiên được xếp hạng"}</span>
      </CardHeader>
      {board.frozen && (
        <p role="note" className="m-0 rounded-lg bg-event-soft px-3 py-2 text-sm text-event">
          Đóng băng từ phiên {fmtDate(board.frozen.from_day)} tới lễ trao giải{board.frozen.as_of ? `: bảng dừng ở phiên ${fmtDate(board.frozen.as_of)}` : ""}. Hạng mới công bố ở lễ.
        </p>
      )}
      {board.rows.length === 0 && !board.me ? (
        <p className="m-0 text-sm text-muted">{board.frozen ? "Bảng xếp hạng công bố ở lễ trao giải." : "Bảng xếp hạng có sau phiên đầu tiên của giải."}</p>
      ) : (
        <>
          {top.length > 0 && (
            <ol className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-3">
              {top.map((r, i) => {
                const medal = MEDAL_STYLE[PODIUM[i]];
                const Icon = i === 0 ? Trophy : Medal;
                return (
                  // Sắc huy chương theo hạng: vàng (Hạng 1, nổi hơn: viền đậm, bóng), bạc, đồng; nền chuyển màu nhạt dần xuống
                  <li key={r.rank} className={cx("flex min-w-0 items-center gap-3 rounded-lg border bg-linear-to-b to-transparent px-3 py-3",
                    PODIUM_TONE[i])}>
                    <Icon className={cx("shrink-0", i === 0 ? "size-8" : "size-7")} style={{ color: medal.metal }} aria-label={medal.label} />
                    <div className="min-w-0">
                      <p className={cx("m-0 text-xs", i === 0 ? "font-semibold text-medal-gold" : "text-muted")}>Hạng {fmtInt(r.rank)}</p>
                      <p className="m-0 truncate text-sm font-semibold">{r.nickname}</p>
                      <p className={cx("m-0 font-mono font-semibold tabular-nums", i === 0 ? "text-lg" : "text-base", roiTone(r.roi_pct))}>{fmtPct2(r.roi_pct)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {(rest.length > 0 || (board.me && !meInTop)) && (
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-sm">
                <BoardHead />
                <tbody>
                  {rest.map((r) => <BoardRow key={r.rank} row={r} me={meInTop && r.rank === board.me?.rank} />)}
                  {board.me && !meInTop && <BoardRow row={board.me} me />}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Link href={contestHref(c.code)} className="self-start text-sm font-medium text-pos hover:text-pos-hover">Xem đủ bảng xếp hạng →</Link>
    </Card>
  );
}

export function ContestHero({ c, data }: { c: ContestOverviewItem; data: ContestsOverview }) {
  const min = data.min_active_sessions;
  const missing = c.me ? Math.max(0, min - c.me.active_sessions) : null;
  const upcoming = c.status === "upcoming";
  const topPrize = data.prizes[0];
  const [rules, setRules] = useState(false);
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <section aria-labelledby={`contest-${c.code}`}
        className={cx("relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-xl border bg-linear-to-br to-surface p-4 shadow-lg sm:p-6",
          upcoming ? "border-event/40 from-event/15 via-pos/10" : "border-pos/50 from-pos/20 via-pos/5")}>
        <Trophy className={cx("pointer-events-none absolute -top-6 -right-6 size-44 opacity-[0.13] sm:size-56", upcoming ? "text-event" : "text-pos")} aria-hidden="true" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={cx("m-0 text-xs font-semibold tracking-[0.08em] uppercase", upcoming ? "text-event" : "text-pos")}>{upcoming ? "Giải sắp diễn ra" : "Giải đang diễn ra"}</p>
            <h2 id={`contest-${c.code}`} className="m-0 text-xl font-semibold sm:text-2xl">{c.name}</h2>
            <p className="m-0 text-sm text-muted">
              {fmtDate(c.start_day)} – {fmtDate(c.end_day)}
              {upcoming && ` · mở đăng ký ${fmtDate(c.open_day)}`}
              {topPrize && ` · thưởng tới ${prizeText(topPrize)}`}
            </p>
          </div>
          <StatusPill status={c.status} label={c.status_label} />
        </div>
        <div className="relative grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat icon={Wallet} label="Vốn cấp" value={fmtMoney(c.capital)} />
          <Stat icon={CalendarDays} label="Thời lượng" value={`${fmtInt(c.sessions)} phiên`} />
          <Stat icon={Users} label="Đã ghi danh" value={`${fmtInt(c.entrants)} người`} />
          {upcoming ? <Countdown startDay={c.start_day} /> : <Stat icon={Clock} accent label="Đã qua" value={`${fmtInt(c.sessions_done)}/${fmtInt(c.sessions)} phiên`} />}
        </div>
        {c.joined && !upcoming && (
          <div className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Stat icon={Trophy} label={c.me?.rank_frozen ? "Hạng của bạn (trước đóng băng)" : "Hạng của bạn"} value={c.me ? rankText(c.me) : "—"} />
            <Stat icon={TrendingUp} label="ROI của bạn" value={fmtPct2(c.me?.roi_pct)} tone={roiTone(c.me?.roi_pct)} />
            <Stat icon={Activity} label="Phiên có lệnh" value={c.me ? `${fmtInt(c.me.active_sessions)}/${fmtInt(min)}` : "—"} />
          </div>
        )}
        <SessionWarning w={c.warning} className="relative" />
        {/* Chân thẻ: đường kẻ mờ tách thông số phía trên với điều kiện và nút hành động */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-fg/10 pt-4">
          <p className="m-0 text-sm text-muted">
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
            <button type="button" className={ghostLink} aria-haspopup="dialog" onClick={() => setRules(true)}>Thể lệ</button>
            {c.joined
              ? <Link href={paperHref(PAPER_HREF, c.code)} className={primaryLink}>Giao dịch trong giải</Link>
              : c.registration_open && <JoinContestButton contest={c} profile={data.profile} rulesVersion={data.rules_version} />}
          </div>
        </div>
      </section>
      {c.roster && <Roster c={{ ...c, roster: c.roster }} />}
      {c.board && <Board c={c} board={c.board} />}
      {rules && <RulesDialog c={c} data={data} onClose={() => setRules(false)} />}
    </div>
  );
}
