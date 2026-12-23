"use client";

// Chi tiết giải (#86): bảng xếp hạng top 100 và dòng của mình, ROI theo phiên của mình, giải thưởng. Bảng chỉ có hạng,
// biệt danh, ROI, số phiên có lệnh: không mã, lệnh, danh mục hay tổng tài sản (docs/contests.md#xếp-hạng).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Gift, Trophy } from "lucide-react";
import { useId, useState } from "react";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { CardHeader, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { leaveContest } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2 } from "@/lib/format";
import { CONTESTS_HREF, CONTEST_RULES_HREF, NARROW_FRAME, PAPER_HREF, paperHref } from "@/lib/market";
import type { ContestDetail, ContestRace } from "@/lib/types";
import { ArenaPodium, BigStat, ConditionBadges, PrizeShowcase, arenaPanel } from "./arena";
import { CeremonyBanner } from "./CeremonyBanner";
import { ContestConfetti } from "./ContestConfetti";
import { CeremonyReplayCard } from "./CeremonyReplay";
import { BoardHead, BoardRow, MedalIcon, StatusPill, ghostLink, prizeText, primaryLink, roiTone } from "./contestUi";
import { JoinContestButton } from "./JoinContest";
import { RaceTrackCard } from "./race/RaceView";
import { ShareCards } from "./ShareCards";

/** Khối "Vị trí của bạn" phía trên bảng xếp hạng (chỉ khi đã tham gia): hạng, ROI, huy hiệu điều kiện, giải dự kiến. */
function MyPosition({ d }: { d: ContestDetail }) {
  const me = d.me;
  return (
    <section aria-labelledby="contest-me-h"
      className="relative overflow-hidden rounded-2xl border border-pos/40 bg-game-elev-1 p-4 shadow-[0_20px_50px_-34px_var(--color-pos)] sm:p-5">
      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_0%_0%,color-mix(in_srgb,var(--color-pos)_16%,transparent),transparent_70%)]" aria-hidden="true" />
      <h2 id="contest-me-h" className="relative m-0 mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="rounded-full bg-pos px-1.5 py-px text-[11px] leading-4 text-on-pos">Bạn</span>
        Vị trí của bạn
      </h2>
      {me == null ? (
        <p className="relative m-0 text-sm text-muted">Có sau phiên đầu tiên được xếp hạng.</p>
      ) : (
        <div className="relative grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-[auto_auto_minmax(0,1fr)_auto] md:items-end md:gap-x-10">
          <BigStat label={me.rank_frozen ? "Hạng (trước đóng băng)" : "Hạng hiện tại"} value={me.rank == null ? "—" : fmtInt(me.rank)}
            sub={me.rank == null ? undefined : `/${fmtInt(d.entrants)}`} />
          <BigStat label="ROI tạm tính" value={fmtPct2(me.roi_pct)} tone={roiTone(me.roi_pct)} />
          <div className="col-span-2 md:col-span-1"><ConditionBadges done={me.active_sessions} required={d.min_active_sessions} /></div>
          <div className="col-span-2 min-w-0 md:col-span-1">
            <p className="m-0 text-xs text-muted">Giải thưởng</p>
            {me.prize
              ? <p className="m-0 mt-1 inline-flex items-center gap-1.5 text-sm font-semibold"><MedalIcon medal={me.prize.medal} stable={me.prize.kind === "stable"} className="size-4" />{prizeText(me.prize)}{me.prize.projected && <span className="font-normal text-muted">, dự kiến</span>}</p>
              : <p className="m-0 mt-1 text-sm text-muted">{me.eligible_sessions ? "Chưa trong nhóm nhận giải" : "Chưa đủ ĐK"}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

/** Đường ROI theo phiên của chính mình: vùng phía trên 0% tô xanh, phía dưới tô đỏ (đổi màu đúng tại đường 0%), đường 0%
 *  nét đứt, chấm ở phiên mới nhất. */
function RoiLine({ points }: { points: ContestDetail["history"] }) {
  const gid = useId().replace(/:/g, "");
  if (points.length === 0) return <p className="m-0 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">Đường ROI có sau phiên đầu tiên được xếp hạng.</p>;
  const W = 600, H = 150, PAD = 12;
  const vals = points.map((p) => p.roi_pct);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const span = hi - lo || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (points.length - 1));
  const y = (v: number) => PAD + ((hi - v) * (H - 2 * PAD)) / span;
  const last = points[points.length - 1];
  const zero = y(0);
  const z = zero / H;
  // Đường cong mượt (Catmull-Rom sang Bézier); một điểm thì vẽ đoạn ngắn
  const pts = points.length === 1 ? [[x(0) - 40, y(last.roi_pct)], [x(0) + 40, y(last.roi_pct)]] : points.map((p, i) => [x(i), y(p.roi_pct)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const area = `${d} L${pts[pts.length - 1][0]},${zero} L${pts[0][0]},${zero} Z`;
  return (
    <figure className="m-0 flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx("font-mono text-2xl font-bold tabular-nums", roiTone(last.roi_pct))}>{fmtPct2(last.roi_pct)}</span>
        <span className="text-xs text-muted tabular-nums">phiên {fmtDateShort(last.day)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[150px] w-full" role="img" aria-label={`ROI theo phiên, phiên ${fmtDate(last.day)} là ${fmtPct2(last.roi_pct)}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${gid}-fill`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
            <stop offset="0" style={{ stopColor: "var(--color-pos)", stopOpacity: 0.38 }} />
            <stop offset={z} style={{ stopColor: "var(--color-pos)", stopOpacity: 0.04 }} />
            <stop offset={z} style={{ stopColor: "var(--color-neg)", stopOpacity: 0.04 }} />
            <stop offset="1" style={{ stopColor: "var(--color-neg)", stopOpacity: 0.38 }} />
          </linearGradient>
          <linearGradient id={`${gid}-line`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
            <stop offset={z} style={{ stopColor: "var(--color-pos)" }} />
            <stop offset={z} style={{ stopColor: "var(--color-neg)" }} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gid}-fill)`} />
        <line x1={0} x2={W} y1={zero} y2={zero} className="stroke-line-strong" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke={`url(#${gid}-line)`} strokeWidth={2.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="flex justify-between text-xs text-muted tabular-nums">
        <span>{fmtDateShort(points[0].day)}</span>
        <span>0% là vốn ban đầu</span>
        <span>{fmtDateShort(last.day)}</span>
      </figcaption>
    </figure>
  );
}

/** `race`: Đường đua; undefined khi giải chưa bắt đầu, null khi tải lỗi */
export function ContestDetailView({ data: d, race }: { data: ContestDetail; race?: ContestRace | null }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Đóng băng: dòng của mình luôn tách riêng (ROI mới nhất, khác phiên của bảng)
  const meInTop = d.me != null && !d.me.rank_frozen && d.rows.some((r) => r.rank === d.me?.rank && r.nickname === d.me?.nickname);
  const active = d.status === "running" || d.status === "upcoming";
  const ended = !active;
  // Thanh ROI sau số: tỷ lệ theo |ROI| lớn nhất của bảng đang hiện (kể cả dòng của mình)
  const maxAbs = Math.max(0, ...d.rows.map((r) => Math.abs(r.roi_pct)), d.me ? Math.abs(d.me.roi_pct) : 0);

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
    <MotionConfig reducedMotion="user">
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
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
      {d.ceremony?.status === "ended" && <CeremonyReplayCard c={d.ceremony} />}
      {d.joined && <MyPosition d={d} />}
      {race !== undefined && <RaceTrackCard race={race} />}
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="contest-board-h" className={arenaPanel}>
          <span className="flex items-center gap-1">
            <h2 id="contest-board-h" className="m-0 flex items-center gap-2 text-base font-semibold">
              <Trophy className="size-4.5 text-medal-gold" strokeWidth={1.75} aria-hidden="true" />Bảng xếp hạng
            </h2>
            <HelpTip term="Bảng xếp hạng">
              Bằng ROI thì mức sụt giảm lớn nhất thấp hơn đứng trên. Chưa đủ ĐK: chưa có lệnh khớp trong {fmtInt(d.min_active_sessions)} phiên,
              vẫn có hạng nhưng chưa nhận giải; giải đôn cho người kế tiếp đủ điều kiện. Giải thưởng ghi &quot;dự kiến&quot; khi giải chưa
              kết thúc, chưa xét điều kiện tài khoản và kiểm tra lịch sử lệnh của người vận hành.
            </HelpTip>
          </span>
          {/* Bục vinh quang chỉ cho giải đã kết thúc và bảng đã công bố; lúc đang đua đã có Đường đua */}
          {ended && !d.frozen && d.rows.length > 0 && (
            <div className="relative -mx-1 rounded-xl bg-linear-to-b from-transparent via-medal-gold/5 to-pos/5 px-1">
              <ArenaPodium rows={d.rows} id="contest-podium" />
              <span className="block h-px bg-linear-to-r from-transparent via-medal-gold/50 to-transparent" aria-hidden="true" />
            </div>
          )}
          {d.status === "awarded" && !d.frozen && d.rows.length > 0 && <ContestConfetti targetId="contest-podium" />}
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
              <table className="w-full min-w-[560px] table-fixed border-collapse text-sm">
                <BoardHead withPrize />
                <tbody>
                  {d.rows.map((r) => <BoardRow key={r.rank} row={r} me={meInTop && r.rank === d.me?.rank} maxAbs={maxAbs} withPrize required={d.min_active_sessions} />)}
                  {d.me && !meInTop && (
                    <>
                      {d.rows.length > 0 && <tr className="border-t border-line"><td colSpan={5} className="py-1 text-muted">…</td></tr>}
                      <BoardRow row={d.me} me maxAbs={maxAbs} withPrize required={d.min_active_sessions} />
                    </>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {d.joined && (
            <section aria-labelledby="contest-mine-h" className={arenaPanel}>
              <CardHeader>
                <h2 id="contest-mine-h" className="m-0 text-base font-semibold">ROI của bạn theo phiên</h2>
                {d.me && <span className="text-xs text-muted tabular-nums">Sụt giảm lớn nhất {fmtPct2(-d.me.max_drawdown_pct)}</span>}
              </CardHeader>
              <RoiLine points={d.history} />
              {active && <button type="button" className="self-start text-xs text-muted underline-offset-2 hover:text-fg hover:underline" onClick={() => setLeaving(true)}>Rời giải</button>}
            </section>
          )}
          {d.joined && d.me && d.me.rank != null && d.as_of && <ShareCards code={d.code} asOf={d.as_of} cards={d.shares} avatar={d.me.avatar} />}
          <section aria-labelledby="contest-prizes-h" className={arenaPanel}>
            <h2 id="contest-prizes-h" className="m-0 flex items-center gap-2 text-base font-semibold">
              <Gift className="size-4.5 text-medal-gold" strokeWidth={1.75} aria-hidden="true" />Cơ cấu giải thưởng
            </h2>
            <PrizeShowcase prizes={d.prizes} />
            <p className="m-0 text-xs text-muted">Thời hạn dùng gói dịch vụ, không quy đổi ra tiền. Người vận hành kiểm tra lịch sử lệnh trước khi trao.</p>
          </section>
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
    </MotionConfig>
  );
}
