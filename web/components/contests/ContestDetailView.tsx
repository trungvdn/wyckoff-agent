"use client";

// Chi tiết giải (#86): bảng xếp hạng top 100 và dòng của mình, ROI theo phiên của mình, giải thưởng. Bảng chỉ có hạng,
// biệt danh, ROI, số phiên có lệnh: không mã, lệnh, danh mục hay tổng tài sản (docs/contests.md#xếp-hạng).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { leaveContest } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2 } from "@/lib/format";
import { CONTESTS_HREF, CONTEST_RULES_HREF, NARROW_FRAME, PAPER_HREF, paperHref } from "@/lib/market";
import type { ContestDetail, ContestPrize, ContestRow, MedalKind } from "@/lib/types";
import { AvatarBadge } from "./AvatarBadge";
import { CeremonyBanner } from "./CeremonyBanner";
import { ContestConfetti } from "./ContestConfetti";
import { CeremonyReplayCard } from "./CeremonyReplay";
import { BoardHead, BoardRow, MEDAL_TONE, MedalIcon, StatusPill, ghostLink, prizeText, primaryLink, roiTone } from "./contestUi";
import { JoinContestButton } from "./JoinContest";
import { ShareCards } from "./ShareCards";

const PODIUM_MEDAL: MedalKind[] = ["cup", "silver", "bronze"];

/** Nhãn trên thẻ bục vinh danh: chưa đủ điều kiện, Quán quân (giải Hạng 1 đã ghi) / Dẫn đầu (dự kiến), hoặc tên giải. */
function podiumBadge(r: ContestRow): { text: string; cls: string } | null {
  if (!r.eligible_sessions) return { text: "Chưa đủ ĐK", cls: "border-event/30 bg-event-soft text-event" };
  const p = r.prize;
  if (!p) return null;
  const cls = cx("bg-bg/60", MEDAL_TONE[p.medal].border, MEDAL_TONE[p.medal].text);
  if (p.medal === "cup") return { text: p.projected ? "Dẫn đầu" : "Quán quân", cls };
  const name = p.medal === "silver" ? "Á quân" : p.medal === "bronze" ? "Hạng ba" : p.label;
  return { text: `${name}${p.projected ? " · dự kiến" : ""}`, cls };
}

/** Bục vinh danh Top 3: Hạng 1 ở giữa, nhô cao; Hạng 2 bên trái, Hạng 3 bên phải (điện thoại: xếp dọc 1, 2, 3). */
function Podium({ rows }: { rows: ContestRow[] }) {
  const top = rows.slice(0, 3);
  if (top.length === 0) return null;
  const order = ["sm:order-2", "sm:order-1", "sm:order-3"];
  return (
    <ol id="contest-podium" aria-label="Top 3" className="m-0 grid list-none grid-cols-1 items-end gap-3 p-0 sm:grid-cols-3">
      {top.map((r, i) => {
        const tone = MEDAL_TONE[PODIUM_MEDAL[i]];
        const badge = podiumBadge(r);
        return (
          // Điện thoại: một hàng ngang (huy chương, avatar, tên, ROI); từ sm: thẻ dọc căn giữa
          <li key={r.rank} className={cx("relative flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border bg-linear-to-r to-surface px-3 py-3 sm:flex-col sm:gap-1.5 sm:bg-linear-to-b sm:text-center",
            tone.border, tone.from, order[i], i === 0 ? "shadow-lg sm:pt-5 sm:pb-4" : "sm:py-3")}>
            <MedalIcon medal={PODIUM_MEDAL[i]} className={i === 0 ? "size-6 sm:size-7" : "size-5"} />
            <AvatarBadge avatar={r.avatar} seed={r.nickname} size={i === 0 ? 56 : 44} className="max-sm:size-10" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:items-center sm:gap-1.5">
              <p className="m-0 text-xs text-muted">Hạng {fmtInt(r.rank)} · {fmtInt(r.active_sessions)} phiên<span className="max-sm:hidden"> có lệnh</span></p>
              <p className="m-0 w-full truncate text-sm font-semibold">{r.nickname}</p>
              {badge && <span className={cx("w-fit rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap sm:order-last", badge.cls)}>{badge.text}</span>}
              <p className={cx("m-0 font-mono font-semibold tabular-nums max-sm:hidden", i === 0 ? "text-2xl" : "text-xl", roiTone(r.roi_pct))}>{fmtPct2(r.roi_pct)}</p>
            </div>
            <p className={cx("m-0 font-mono text-lg font-semibold tabular-nums sm:hidden", roiTone(r.roi_pct))}>{fmtPct2(r.roi_pct)}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Thanh "Vị trí của bạn" phía trên bảng xếp hạng (chỉ khi đã tham gia): hạng, ROI, số phiên có lệnh, giải thưởng. */
function MyPosition({ d }: { d: ContestDetail }) {
  const me = d.me;
  const item = (label: string, value: React.ReactNode, tone?: string) => (
    <div className="min-w-0">
      <p className="m-0 text-xs text-muted">{label}</p>
      <p className={cx("m-0 font-mono text-base font-semibold tabular-nums sm:text-lg", tone)}>{value}</p>
    </div>
  );
  return (
    <section aria-labelledby="contest-me-h"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-pos/30 border-l-4 border-l-pos bg-pos/10 px-4 py-3">
      <h2 id="contest-me-h" className="m-0 flex items-center gap-2 text-sm font-semibold">
        <span className="rounded-full bg-pos px-1.5 py-px text-[11px] leading-4 text-on-pos">Bạn</span>
        Vị trí của bạn
      </h2>
      {me == null ? (
        <p className="m-0 text-sm text-muted">Có sau phiên đầu tiên được xếp hạng.</p>
      ) : (
        <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          {item(me.rank_frozen ? "Hạng (trước đóng băng)" : "Hạng",
            me.rank == null ? "Chờ công bố" : <>{fmtInt(me.rank)}<span className="text-sm font-normal text-muted">/{fmtInt(d.entrants)}{me.top_pct != null ? ` · top ${fmtInt(me.top_pct)}%` : ""}</span></>)}
          {item("ROI", fmtPct2(me.roi_pct), roiTone(me.roi_pct))}
          {item("Phiên có lệnh", <>{fmtInt(me.active_sessions)}<span className="text-sm font-normal text-muted">/{fmtInt(d.min_active_sessions)}</span></>,
            me.eligible_sessions ? undefined : "text-event")}
          {item("Giải thưởng", me.prize
            ? <span className="inline-flex items-center gap-1.5 font-sans text-sm"><MedalIcon medal={me.prize.medal} stable={me.prize.kind === "stable"} className="size-4" />{prizeText(me.prize)}{me.prize.projected && <span className="font-normal text-muted">· dự kiến</span>}</span>
            : <span className="font-sans text-sm font-normal text-muted">{me.eligible_sessions ? "Chưa trong nhóm nhận giải" : "Chưa đủ ĐK"}</span>)}
        </div>
      )}
    </section>
  );
}

/** Thẻ nhỏ của một hạng mục giải thưởng: huy chương vàng, bạc, đồng theo thứ tự, Giải Ổn định màu xanh ngọc */
function PrizeTile({ p, i }: { p: ContestPrize; i: number }) {
  const stable = p.label === "Giải Ổn định";
  const medal: MedalKind = stable ? "honor" : PODIUM_MEDAL[i] ?? "honor";
  return (
    <li className="flex items-center gap-3 rounded-lg border border-fg/10 bg-bg/60 px-3 py-2.5">
      <MedalIcon medal={medal} stable={stable} className="size-5" />
      <span className="min-w-0 flex-1 text-sm font-medium">{p.label}</span>
      <span className="text-right text-sm text-fg-2">{prizeText(p)}</span>
    </li>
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
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_340px]">
        <Card labelledBy="contest-board-h">
          <span className="flex items-center gap-1">
            <Eyebrow id="contest-board-h">Bảng xếp hạng</Eyebrow>
            <HelpTip term="Bảng xếp hạng">
              Bằng ROI thì mức sụt giảm lớn nhất thấp hơn đứng trên. Chưa đủ ĐK: chưa có lệnh khớp trong {fmtInt(d.min_active_sessions)} phiên,
              vẫn có hạng nhưng chưa nhận giải; giải đôn cho người kế tiếp đủ điều kiện. Giải thưởng ghi &quot;dự kiến&quot; khi giải chưa
              kết thúc, chưa xét điều kiện tài khoản và kiểm tra lịch sử lệnh của người vận hành.
            </HelpTip>
          </span>
          <Podium rows={d.rows} />
          {d.status === "awarded" && d.rows.length > 0 && <ContestConfetti targetId="contest-podium" />}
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
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {d.prizes.map((p, i) => <PrizeTile key={p.label} p={p} i={i} />)}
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
