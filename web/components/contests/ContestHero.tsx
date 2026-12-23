"use client";

// Giải Sắp mở / Đang diễn ra ở trang Giải đấu (#86): tiêu đề, thể lệ, nút hành động; giải Đang diễn ra là Đường đua
// (components/contests/race/), giải Sắp mở là vạch xuất phát với đếm ngược và người đã ghi danh. Mọi con số do server
// tính; bảng theo cùng quy tắc đóng băng với trang chi tiết.
import { MotionConfig } from "framer-motion";
import { ArrowRight, Gift, ScrollText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { CONTEST_RULES_HREF, PAPER_HREF, paperHref } from "@/lib/market";
import type { ContestOverviewItem, ContestPrize, ContestRace, ContestRosterItem, ContestsOverview } from "@/lib/types";
import { arenaPanel } from "./arena";
import { AvatarBadge } from "./AvatarBadge";
import { useCountdown } from "./CeremonyBanner";
import { SessionWarning, StatusPill, ghostLink, prizeText, primaryLink } from "./contestUi";
import { JoinContestButton } from "./JoinContest";
import { RaceView } from "./race/RaceView";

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

/** Bốn ô đếm ngược tới 09:00 phiên đầu (giờ VN); trước khi trang hiện ở trình duyệt thì "—". */
function Countdown({ startDay }: { startDay: string }) {
  const left = useCountdown(`${startDay}T09:00:00+07:00`);
  const s = left == null ? null : Math.max(0, Math.floor(left / 1000));
  const parts: [string, number | null][] = [
    ["ngày", s == null ? null : Math.floor(s / 86400)], ["giờ", s == null ? null : Math.floor((s % 86400) / 3600)],
    ["phút", s == null ? null : Math.floor((s % 3600) / 60)], ["giây", s == null ? null : s % 60],
  ];
  return (
    <div role="timer" className="grid max-w-[400px] grid-cols-4 gap-2.5">
      {parts.map(([unit, v]) => (
        <div key={unit} className="rounded-xl border border-line bg-sunken py-2.5 text-center">
          <p className="m-0 font-mono text-[26px] leading-tight font-semibold tabular-nums sm:text-[34px]">{v == null ? "—" : String(v).padStart(2, "0")}</p>
          <p className="m-0 text-[13px] text-muted">{unit}</p>
        </div>
      ))}
    </div>
  );
}

/** Số làn hiện trước khi bấm Xem tất cả */
const LANES = 6;

/** Vạch xuất phát: mỗi người đã ghi danh một làn; chưa tham gia thì còn một làn trống cho mình */
function StartLine({ c, roster }: { c: ContestOverviewItem; roster: ContestRosterItem[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? roster : roster.slice(0, LANES);
  const listId = `lanes-${c.code}`;
  // Server gửi tối đa `ROSTER_MAX` người; phần còn lại chỉ đếm
  const more = all ? c.entrants - roster.length : 0;
  return (
    <section aria-labelledby={`start-${c.code}`} className={cx(arenaPanel, "wide:grid wide:grid-cols-[1fr_1.15fr] wide:items-center wide:gap-8")}>
      <div className="flex min-w-0 flex-col gap-3.5">
        <h3 id={`start-${c.code}`} className="m-0 text-[17px] font-semibold">Xuất phát sau</h3>
        <Countdown startDay={c.start_day} />
        <p className="m-0 max-w-[52ch] text-sm text-muted">
          Mỗi người nhận {fmtMoney(c.capital)} tiền ảo và cùng đứng ở vạch 0%.
          {c.joined ? ` Bạn đã có làn, lệnh trong giải nhận từ phiên ${fmtDate(c.start_day)}.` : ""}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <ol id={listId} aria-label="Người đã ghi danh" className="m-0 list-none overflow-hidden rounded-xl border border-line bg-sunken p-0">
          {shown.map((r, i) => (
            <li key={`${r.nickname}-${i}`} className={cx("flex h-[42px] min-w-0 items-center gap-2.5 border-t border-dashed border-line-strong px-3 text-sm font-semibold first:border-t-0", r.you && "bg-pos-soft")}>
              <AvatarBadge avatar={r.avatar} seed={r.nickname} size={28} />
              <span className="truncate">{r.you ? "Bạn" : r.nickname}</span>
              <span className="h-0 min-w-6 flex-1 border-t-2 border-dotted border-line-strong" aria-hidden="true" />
            </li>
          ))}
          {!c.joined && (c.registration_open || roster.length === 0) && (
            <li className="flex h-[42px] items-center gap-2.5 border-t border-dashed border-line-strong px-3 text-sm text-muted first:border-t-0">
              {roster.length > 0 ? "Làn trống cho bạn" : c.registration_open ? "Chưa ai ghi danh, làn đầu tiên đang chờ bạn" : "Chưa ai ghi danh"}
              <span className="h-0 min-w-6 flex-1 border-t-2 border-dotted border-line-strong" aria-hidden="true" />
            </li>
          )}
        </ol>
        {more > 0 && <p className="m-0 text-xs text-muted">và {fmtInt(more)} người khác.</p>}
        {roster.length > LANES && (
          <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((x) => !x)}
            className="h-10 self-start text-sm font-medium text-pos hover:text-pos-hover">
            {all ? "Thu gọn" : `Xem tất cả (${fmtInt(c.entrants)} người)`}
          </button>
        )}
      </div>
    </section>
  );
}

/** Bốn con số của thể lệ, chỉ ở giải Sắp mở */
function RuleNumbers({ c, data }: { c: ContestOverviewItem; data: ContestsOverview }) {
  const items: [number, string, string][] = [
    [c.sessions, "phiên tranh tài", "Xếp hạng theo ROI sau mỗi phiên"],
    [data.min_active_sessions, "phiên có lệnh khớp", "Tối thiểu để đủ điều kiện nhận giải"],
    [3, "chiếc áo danh hiệu", "Đổi chủ sau mỗi phiên, không kèm giải thưởng"],
    ...(data.freeze_sessions > 0 ? [[data.freeze_sessions, "phiên cuối đóng băng", "Hạng chung cuộc công bố ở lễ trao giải"] as [number, string, string]] : []),
  ];
  return (
    <ul aria-label="Luật chơi" className="game-card m-0 grid list-none grid-cols-2 overflow-hidden rounded-2xl p-0 wide:auto-cols-fr wide:grid-flow-col wide:grid-cols-none">
      {items.map(([n, unit, note], i) => (
        <li key={unit} className={cx("min-w-0 border-line px-4 py-3.5 sm:px-5", i % 2 === 1 && "border-l", i > 1 && "border-t wide:border-t-0", i > 0 && "wide:border-l")}>
          <p className="m-0 font-mono text-[25px] leading-snug font-semibold tabular-nums">{fmtInt(n)}</p>
          <p className="m-0 text-sm font-semibold">{unit}</p>
          <p className="m-0 text-[13px] text-muted">{note}</p>
        </li>
      ))}
    </ul>
  );
}

function PrizeStrip({ prizes }: { prizes: ContestPrize[] }) {
  return (
    <section aria-labelledby="contest-prize-strip-h" className={arenaPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="contest-prize-strip-h" className="m-0 flex items-center gap-2 text-[17px] font-semibold">
          <Gift className="size-4.5 text-medal-gold" strokeWidth={1.75} aria-hidden="true" />Giải thưởng
        </h3>
        <span className="text-[13px] text-muted">Thời hạn dùng gói dịch vụ, không quy đổi ra tiền</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 wide:grid-cols-4">
        {prizes.map((p, i) => (
          <li key={p.label} className="min-w-0 rounded-xl border border-line bg-sunken px-3.5 py-3">
            <p className={cx("m-0 font-semibold", i === 0 && "text-medal-gold-fg")}>{p.label}</p>
            <p className="m-0 text-sm text-fg-2 tabular-nums first-letter:uppercase">{prizeText(p)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ContestHero({ c, data, race }: { c: ContestOverviewItem; data: ContestsOverview; race: ContestRace | null }) {
  const upcoming = c.status === "upcoming";
  const [rules, setRules] = useState(false);
  const left = Math.max(0, c.sessions - c.sessions_done);
  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby={`contest-${c.code}`} className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
          <div className="min-w-0">
            <StatusPill status={c.status} label={c.status_label} />
            <h2 id={`contest-${c.code}`} className="m-0 mt-2 text-[27px] leading-tight font-bold tracking-tight sm:text-4xl">{c.name}</h2>
            <p className="m-0 mt-1 text-sm text-muted tabular-nums">
              {upcoming ? `${fmtDate(c.start_day)} – ${fmtDate(c.end_day)}` : left > 0 ? `Còn ${fmtInt(left)} phiên tới đích ${fmtDate(c.end_day)}` : `Phiên cuối ${fmtDate(c.end_day)}`}
              {`. Vốn ${fmtMoney(c.capital)} tiền ảo, ${fmtInt(c.entrants)} người${upcoming ? " đã ghi danh" : ""}`}
            </p>
          </div>
          <div className="flex gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center">
            <button type="button" className={ghostLink} aria-haspopup="dialog" onClick={() => setRules(true)}>
              <ScrollText className="mr-1.5 size-4" strokeWidth={1.75} aria-hidden="true" />Thể lệ
            </button>
            {c.joined
              ? (
                <Link href={paperHref(PAPER_HREF, c.code)} className={cx(primaryLink, "group gap-1.5")}>
                  Giao dịch trong giải
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} aria-hidden="true" />
                </Link>
              )
              : c.registration_open && <JoinContestButton contest={c} profile={data.profile} rulesVersion={data.rules_version} />}
          </div>
        </div>
        {!c.joined && !c.registration_open && (
          <p className="m-0 text-sm text-muted">{upcoming ? `Mở đăng ký từ ${fmtDate(c.open_day)}.` : "Đã hết thời gian đăng ký. Giải tháng sau mở đăng ký 7 ngày trước phiên đầu."}</p>
        )}
        <SessionWarning w={c.warning} />
        {c.board?.frozen && (
          <p role="note" className="m-0 rounded-lg bg-event-soft px-3.5 py-2.5 text-sm text-event">
            Bảng đóng băng từ phiên {fmtDate(c.board.frozen.from_day)}{c.board.frozen.as_of ? `, dừng ở phiên ${fmtDate(c.board.frozen.as_of)}` : ""}. ROI của bạn vẫn cập nhật sau mỗi phiên; hạng chung cuộc công bố ở lễ trao giải.
          </p>
        )}
        {upcoming ? <StartLine c={c} roster={c.roster ?? []} /> : <RaceView race={race} code={c.code} joined={c.joined} />}
        {upcoming && <RuleNumbers c={c} data={data} />}
        <PrizeStrip prizes={data.prizes} />
        {rules && <RulesDialog c={c} data={data} onClose={() => setRules(false)} />}
      </section>
    </MotionConfig>
  );
}
