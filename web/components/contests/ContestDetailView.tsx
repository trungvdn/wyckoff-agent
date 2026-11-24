"use client";

// Chi tiết giải (#86): bảng xếp hạng top 100 và dòng của mình, ROI theo phiên của mình, giải thưởng. Bảng chỉ có hạng,
// biệt danh, ROI, số phiên có lệnh: không mã, lệnh, danh mục hay tổng tài sản (docs/contests.md#xếp-hạng).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { leaveContest } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2 } from "@/lib/format";
import { CONTESTS_HREF, CONTEST_RULES_HREF, PAPER_HREF, paperHref } from "@/lib/market";
import type { ContestDetail, ContestRow } from "@/lib/types";

type BoardLine = Omit<ContestRow, "rank"> & { rank: number | null; rank_frozen?: boolean };
import { StatusPill, ghostLink, prizeText, primaryLink, roiTone } from "./ContestsView";
import { CeremonyBanner } from "./CeremonyBanner";
import { JoinContestButton } from "./JoinContest";
import { ShareCards } from "./ShareCards";

function BoardRow({ row, me }: { row: BoardLine; me?: boolean }) {
  return (
    <tr className={cx("border-t border-line", me && "bg-raised")} aria-current={me ? "true" : undefined}>
      <td className="py-2 pr-3 font-mono tabular-nums">{fmtInt(row.rank)}</td>
      <td className="py-2 pr-3 font-medium break-all">
        {row.nickname}
        {me && <span className="text-muted"> (bạn{row.top_pct != null ? ` · top ${fmtInt(row.top_pct)}%` : ""}{row.rank_frozen ? " · ROI mới nhất" : ""})</span>}
      </td>
      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", roiTone(row.roi_pct))}>{fmtPct2(row.roi_pct)}</td>
      <td className="py-2 text-right">
        <span className="font-mono tabular-nums">{fmtInt(row.active_sessions)}</span>
        {!row.eligible_sessions && <span className="ml-1.5 rounded-md bg-event-soft px-1.5 py-0.5 text-[11px] whitespace-nowrap text-event max-sm:block max-sm:mt-0.5 max-sm:w-fit max-sm:ml-auto">Chưa đủ ĐK</span>}
      </td>
    </tr>
  );
}

/** Đường ROI theo phiên của chính mình; trục ngang là phiên, đường 0% nét đứt. */
function RoiLine({ points }: { points: ContestDetail["history"] }) {
  if (points.length === 0) return <p className="m-0 text-sm text-muted">Có sau phiên đầu tiên được xếp hạng.</p>;
  const W = 600, H = 120, PAD = 10;
  const vals = points.map((p) => p.roi_pct);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const span = hi - lo || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (points.length - 1));
  const y = (v: number) => PAD + ((hi - v) * (H - 2 * PAD)) / span;
  const last = points[points.length - 1];
  return (
    <figure className="m-0 flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[120px] w-full" role="img" aria-label={`ROI theo phiên, phiên ${fmtDate(last.day)} là ${fmtPct2(last.roi_pct)}`} preserveAspectRatio="none">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-line-strong" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <polyline fill="none" className={last.roi_pct >= 0 ? "stroke-pos" : "stroke-neg"} strokeWidth={2} vectorEffect="non-scaling-stroke"
          points={points.map((p, i) => `${x(i)},${y(p.roi_pct)}`).join(" ")} />
      </svg>
      <figcaption className="flex justify-between text-xs text-muted">
        <span>{fmtDateShort(points[0].day)}</span>
        <span>{fmtDateShort(last.day)} · <span className={roiTone(last.roi_pct)}>{fmtPct2(last.roi_pct)}</span></span>
      </figcaption>
    </figure>
  );
}

export function ContestDetailView({ data: d }: { data: ContestDetail }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Đóng băng: dòng của mình luôn tách riêng (ROI mới nhất, khác phiên của bảng)
  const meInTop = d.me != null && !d.me.rank_frozen && d.rows.some((r) => r.rank === d.me?.rank && r.nickname === d.me?.nickname);
  const active = d.status === "running" || d.status === "upcoming";

  async function leave() {
    setError(null);
    try {
      await leaveContest(d.code);
      setLeaving(false);
      router.refresh();
    } catch (err) {
      setLeaving(false);
      setError(errMessage(err, "Không rời giải được.").message);
    }
  }

  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <nav aria-label="Đường dẫn" className="text-[13px]"><Link href={CONTESTS_HREF} className="text-muted hover:text-fg">← Giải đấu</Link></nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 flex flex-wrap items-center gap-2 text-lg font-semibold">{d.name} <StatusPill status={d.status} label={d.status_label} /></h1>
          <p className="m-0 text-sm text-muted">
            {d.as_of ? `Tính tới phiên ${fmtDate(d.as_of)}` : d.frozen ? "Bảng xếp hạng đang đóng băng" : `Bắt đầu ${fmtDate(d.start_day)}`} · {fmtInt(d.entrants)} người tham gia
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={CONTEST_RULES_HREF} className={ghostLink}>Thể lệ</Link>
          {d.joined && active && <Link href={paperHref(PAPER_HREF, d.code)} className={primaryLink}>Giao dịch trong giải</Link>}
          {!d.joined && d.registration_open && <JoinContestButton contest={d} profile={d.profile} rulesVersion={d.rules_version} />}
        </div>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      {d.ceremony && (d.ceremony.status === "scheduled" || d.ceremony.status === "live") && <CeremonyBanner c={d.ceremony} />}
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_340px]">
        <Card labelledBy="contest-board-h">
          <Eyebrow id="contest-board-h">Bảng xếp hạng</Eyebrow>
          {d.frozen && (
            <p role="note" className="m-0 rounded-lg bg-event-soft px-3 py-2 text-sm text-event">
              Đóng băng từ phiên {fmtDate(d.frozen.from_day)} tới lễ trao giải
              {d.frozen.as_of ? `: bảng dừng ở phiên ${fmtDate(d.frozen.as_of)}` : ""}. ROI của bạn vẫn cập nhật mỗi phiên; hạng mới công bố ở lễ.
            </p>
          )}
          {d.rows.length === 0 && !d.me ? (
            <p className="m-0 text-sm text-muted">{d.frozen ? "Bảng xếp hạng công bố ở lễ trao giải." : "Bảng xếp hạng có sau phiên đầu tiên của giải."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup><col className="w-[13%]" /><col className="w-[41%]" /><col className="w-[21%]" /><col className="w-[25%]" /></colgroup>
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Hạng</th>
                    <th className="py-2 pr-3 font-medium">Biệt danh</th>
                    <th className="py-2 pr-3 text-right font-medium">ROI</th>
                    <th className="py-2 text-right font-medium"><span className="sm:hidden">Phiên</span><span className="max-sm:hidden">Phiên có lệnh</span></th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r) => <BoardRow key={r.rank} row={r} me={meInTop && r.rank === d.me?.rank} />)}
                  {d.me && !meInTop && (
                    <>
                      {d.rows.length > 0 && <tr className="border-t border-line"><td colSpan={4} className="py-1 text-muted">…</td></tr>}
                      <BoardRow row={d.me} me />
                    </>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <p className="m-0 text-xs text-muted">
            Bằng ROI thì mức sụt giảm lớn nhất thấp hơn đứng trên. Chưa đủ ĐK: chưa có lệnh khớp trong {fmtInt(d.min_active_sessions)} phiên, vẫn có hạng nhưng chưa nhận giải.
          </p>
        </Card>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {d.joined && (
            <Card labelledBy="contest-mine-h">
              <CardHeader>
                <Eyebrow id="contest-mine-h">ROI của bạn theo phiên</Eyebrow>
                {d.me && <span className="text-xs text-muted">Sụt giảm lớn nhất {fmtPct2(-d.me.max_drawdown_pct)}</span>}
              </CardHeader>
              <RoiLine points={d.history} />
              {active && <button type="button" className="self-start text-xs text-muted underline-offset-2 hover:text-fg hover:underline" onClick={() => setLeaving(true)}>Rời giải</button>}
            </Card>
          )}
          {d.joined && d.me && d.me.rank != null && d.as_of && <ShareCards code={d.code} asOf={d.as_of} cards={d.shares} />}
          <Card labelledBy="contest-prizes-h">
            <Eyebrow id="contest-prizes-h">Giải thưởng</Eyebrow>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
              {d.prizes.map((p) => (
                <li key={p.label} className="flex justify-between gap-3"><span>{p.label}</span><span className="text-fg-2">{prizeText(p)}</span></li>
              ))}
            </ul>
            <p className="m-0 text-xs text-muted">Thời hạn dùng gói dịch vụ, không quy đổi ra tiền. Người vận hành kiểm tra lịch sử lệnh trước khi trao.</p>
          </Card>
        </div>
      </div>
      <p className="m-0 text-xs text-muted">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p>
      {leaving && (
        <Modal label={`Rời ${d.name}`} onClose={() => setLeaving(false)}>
          <p className="m-0">Bạn không còn trên bảng xếp hạng từ phiên sau. Lệnh và tài khoản giải vẫn được giữ; tham gia lại trong thời gian đăng ký thì dùng lại tài khoản cũ, không cấp vốn mới.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLeaving(false)}>Quay lại</Button>
            <Button onClick={leave}>Rời giải</Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
