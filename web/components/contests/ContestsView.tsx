"use client";

// Trang Giải đấu (#86, docs/contests.md#giao-diện): giải đang diễn ra, sắp mở, đã qua. Chỉ để xem và tham gia; đặt lệnh
// ở Đầu tư giả lập với tài khoản của giải. Mọi con số do server tính.
import Link from "next/link";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct2 } from "@/lib/format";
import { AVATAR_HREF, PAPER_HREF, contestHref, paperHref } from "@/lib/market";
import type { ContestInfo, ContestMine, ContestPrize, ContestStatus, ContestsOverview } from "@/lib/types";
import { CeremonyBanner } from "./CeremonyBanner";
import { JoinContestButton } from "./JoinContest";

export const STATUS_PILL: Record<ContestStatus, string> = {
  running: "bg-pos-soft text-pos-hover",
  upcoming: "bg-event-soft text-event",
  review: "bg-raised text-muted",
  awarded: "bg-raised text-muted",
};

export const roiTone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

export const linkBtn = "inline-flex h-11 items-center rounded-lg px-[18px] text-sm font-semibold whitespace-nowrap transition-colors";
export const primaryLink = cx(linkBtn, "bg-pos text-on-pos hover:bg-pos-hover");
export const ghostLink = cx(linkBtn, "border border-line-strong text-fg hover:border-muted");

export function StatusPill({ status, label }: { status: ContestStatus; label: string }) {
  return <span className={cx("rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap", STATUS_PILL[status])}>{label}</span>;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-sunken px-3 py-2.5">
      <p className="m-0 text-xs text-muted">{label}</p>
      <p className={cx("m-0 font-mono text-base font-semibold tabular-nums sm:text-lg", tone)}>{value}</p>
    </div>
  );
}

/** "gói năm" hoặc "90 ngày gói tháng" (plan là id trong config/plans.yaml) */
export function prizeText(p: ContestPrize) {
  return p.plan === "year" && p.days === 365 ? "gói năm" : `${fmtInt(p.days)} ngày gói ${p.plan === "year" ? "năm" : "tháng"}`;
}

function rankText(me: ContestMine) {
  if (me.rank == null) return "Chờ công bố";
  return me.top_pct != null ? `${fmtInt(me.rank)}/${fmtInt(me.entrants)} · top ${fmtInt(me.top_pct)}%` : `${fmtInt(me.rank)}/${fmtInt(me.entrants)}`;
}

function ActiveCard({ c, data }: { c: ContestInfo & { me: ContestMine | null }; data: ContestsOverview }) {
  const min = data.min_active_sessions;
  const missing = c.me ? Math.max(0, min - c.me.active_sessions) : null;
  return (
    <Card labelledBy={`contest-${c.code}`} className="gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`contest-${c.code}`} className="m-0 text-base font-semibold">{c.name}</h2>
          <p className="m-0 text-sm text-muted">
            {c.status === "upcoming"
              ? `Mở đăng ký ${fmtDate(c.open_day)} · bắt đầu ${fmtDate(c.start_day)} · ${fmtInt(c.sessions)} phiên`
              : `${fmtDate(c.start_day)} – ${fmtDate(c.end_day)} · ${fmtInt(c.sessions)} phiên · đã qua ${fmtInt(c.sessions_done)} phiên`}
            {` · ${fmtInt(c.entrants)} người tham gia`}
          </p>
        </div>
        <StatusPill status={c.status} label={c.status_label} />
      </div>
      {c.joined && c.status !== "upcoming" && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Stat label={c.me?.rank_frozen ? "Hạng (trước đóng băng)" : "Hạng của bạn"} value={c.me ? rankText(c.me) : "—"} />
          <Stat label="ROI" value={fmtPct2(c.me?.roi_pct)} tone={roiTone(c.me?.roi_pct)} />
          <Stat label="Phiên có lệnh" value={c.me ? `${fmtInt(c.me.active_sessions)}/${fmtInt(min)}` : "—"} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-muted">
          {c.joined
            ? c.status === "upcoming"
              ? `Bạn đã tham gia. Lệnh trong giải nhận từ phiên ${fmtDate(c.start_day)}.`
              : c.me == null
              ? "Bảng xếp hạng có sau phiên đầu tiên của giải."
              : missing
                ? `Còn ${fmtInt(missing)} phiên có lệnh khớp để đủ điều kiện nhận giải.`
                : "Đã đủ số phiên có lệnh để nhận giải."
            : `Thưởng: ${data.prizes.map((p) => `${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}: ${prizeText(p)}`).join("; ")}.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={contestHref(c.code)} className={ghostLink}>Xem bảng xếp hạng</Link>
          {c.joined
            ? <Link href={paperHref(PAPER_HREF, c.code)} className={primaryLink}>Giao dịch trong giải</Link>
            : c.registration_open && <JoinContestButton contest={c} profile={data.profile} rulesVersion={data.rules_version} />}
        </div>
      </div>
    </Card>
  );
}

export function ContestsView({ data }: { data: ContestsOverview }) {
  const active = data.contests.filter((c) => c.status === "running" || c.status === "upcoming");
  const past = data.contests.filter((c) => c.status === "review" || c.status === "awarded");
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-lg font-semibold">Giải đấu</h1>
          <p className="m-0 text-sm text-muted">
            Giải tháng trên Đầu tư giả lập: tiền ảo, xếp hạng theo ROI sau mỗi phiên. Bảng xếp hạng không hiện mã, lệnh hay danh mục của ai.
          </p>
        </div>
        <Link href={AVATAR_HREF} className={ghostLink}>{data.avatar ? "Nhân vật của bạn" : "Tạo nhân vật"}</Link>
      </div>
      {data.ceremonies.map((cer) => <CeremonyBanner key={cer.code} c={cer} />)}
      {active.length === 0 && (
        <Card><p className="m-0 text-sm text-muted">Chưa có giải nào đang mở. Giải tháng sau mở đăng ký 7 ngày trước phiên đầu.</p></Card>
      )}
      {active.map((c) => <ActiveCard key={c.code} c={c} data={data} />)}
      {past.length > 0 && (
        <Card labelledBy="contests-past-h">
          <h2 id="contests-past-h" className="m-0 text-sm font-semibold text-muted">Đã qua</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <tbody>
                {past.map((c) => (
                  <tr key={c.code} className="border-t border-line first:border-t-0">
                    <td className="py-2 pr-3"><Link href={contestHref(c.code)} className="font-semibold text-fg hover:text-pos">{c.name}</Link></td>
                    <td className="py-2 pr-3 text-muted">{fmtInt(c.entrants)} người</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {c.me ? <>{c.me.rank == null || c.me.rank_frozen ? "Hạng chờ công bố" : `Hạng ${fmtInt(c.me.rank)}`} · <span className={roiTone(c.me.roi_pct)}>{fmtPct2(c.me.roi_pct)}</span></> : <span className="text-muted">Không tham gia</span>}
                    </td>
                    <td className="py-2 text-right"><StatusPill status={c.status} label={c.status_label} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="m-0 text-xs text-muted">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p>
    </main>
  );
}
