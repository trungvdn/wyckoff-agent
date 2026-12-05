"use client";

// Tổng kết giải nhóm sau khi giải đóng (#102 bước 5, docs/private-league.md#tổng-kết-giải): bục Top 3, thương vụ tốt nhất,
// bài học của nhóm (không nêu tên), danh mục cuối giải của người tự bật (mã và tỷ trọng %, không khối lượng, giá vốn),
// thẻ chia sẻ, mời lại nhóm vào giải mới. Mọi con số do server tính; không xếp hạng mã, không gợi ý mua bán.
import { Lightbulb, Repeat, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { MEDAL_TONE, MedalIcon, ghostLink, roiTone } from "@/components/contests/contestUi";
import { ShareCards } from "@/components/contests/ShareCards";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { createLeagueShareCard, setLeagueShowPortfolio } from "@/lib/api";
import { fmtDate, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { LEAGUE_NEW_HREF } from "@/lib/market";
import type { LeagueSummary, MedalKind } from "@/lib/types";

const PODIUM: MedalKind[] = ["cup", "silver", "bronze"];

/** Bục Top 3: hạng 1 ở giữa từ sm, điện thoại xếp dọc. */
function Podium({ s }: { s: LeagueSummary }) {
  const top = s.rows.slice(0, 3);
  if (top.length === 0) return null;
  const order = ["sm:order-2", "sm:order-1", "sm:order-3"];
  return (
    <ol aria-label="Top 3" className="m-0 grid list-none grid-cols-1 items-end gap-3 p-0 sm:grid-cols-3">
      {top.map((r, i) => {
        const tone = MEDAL_TONE[PODIUM[i]];
        return (
          <li key={r.rank} className={cx("flex min-w-0 items-center gap-3 rounded-xl border bg-linear-to-r to-surface px-3 py-3 sm:flex-col sm:gap-1 sm:bg-linear-to-b sm:text-center",
            tone.border, tone.from, order[i], i === 0 && "sm:pt-5 sm:pb-4")}>
            <MedalIcon medal={PODIUM[i]} className={i === 0 ? "size-7" : "size-5"} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:items-center">
              <p className="m-0 text-xs text-muted">Hạng {fmtInt(r.rank)}</p>
              <p className="m-0 w-full truncate text-sm font-semibold">{r.nickname}{r.you && <span className="ml-1 text-xs font-normal text-muted">(bạn)</span>}</p>
              {r.score != null && <p className="m-0 font-mono text-xs text-fg-2 tabular-nums">{fmtDec2(r.score)} điểm</p>}
            </div>
            <p className={cx("m-0 font-mono font-semibold tabular-nums", i === 0 ? "text-xl" : "text-lg", roiTone(r.roi_pct))}>{fmtPct2(r.roi_pct)}</p>
          </li>
        );
      })}
    </ol>
  );
}

function BestTrade({ s }: { s: LeagueSummary }) {
  const b = s.best_trade;
  return (
    <Card labelledBy="league-best-h">
      <span className="flex items-center gap-1">
        <Eyebrow id="league-best-h">Thương vụ tốt nhất</Eyebrow>
        <HelpTip term="Thương vụ tốt nhất">
          Lệnh mua đã bán có % lãi cao nhất giải, tính theo thứ tự mua trước bán trước, đã trừ phí và thuế. Mã chỉ hiện khi người đó cho nhóm xem danh mục.
        </HelpTip>
      </span>
      {b ? (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-full bg-pos/12 text-pos">
            <TrendingUp className="size-5" strokeWidth={2} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-sm">
              <span className="font-semibold">{b.nickname}</span>{b.you && <span className="ml-1 text-xs text-muted">(bạn)</span>}
              {b.symbol && <span className="ml-2 font-mono text-fg-2">{b.symbol}</span>}
            </p>
            <p className="m-0 text-[13px] text-muted">Giữ {fmtInt(b.sessions_held)} phiên · {b.reason}</p>
          </div>
          <p className={cx("m-0 ml-auto font-mono text-xl font-semibold tabular-nums", roiTone(b.pct))}>{fmtPct2(b.pct)}</p>
        </div>
      ) : (
        <p className="m-0 text-sm text-muted">Chưa có lệnh bán nào có lãi trong giải.</p>
      )}
    </Card>
  );
}

function Lessons({ s }: { s: LeagueSummary }) {
  return (
    <Card labelledBy="league-lessons-h">
      <span className="flex items-center gap-1">
        <Eyebrow id="league-lessons-h">Bài học của nhóm</Eyebrow>
        <HelpTip term="Bài học của nhóm">So sánh tính từ lệnh và kết quả của cả nhóm, không nêu tên ai. Chỉ mô tả, không phải khuyến nghị.</HelpTip>
      </span>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {s.lessons.map((x) => (
          <li key={x.key} className="flex gap-2.5 text-sm">
            <Lightbulb className={cx("mt-0.5 size-4 flex-none", x.enough ? "text-event" : "text-muted")} aria-hidden="true" />
            <span className={x.enough ? "text-fg" : "text-muted"}>{x.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Portfolios({ s }: { s: LeagueSummary }) {
  const router = useRouter();
  const [on, setOn] = useState(s.show_portfolio);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Trang tải lại thì theo bản mới
  const [prev, setPrev] = useState(s.show_portfolio);
  if (prev !== s.show_portfolio) { setPrev(s.show_portfolio); setOn(s.show_portfolio); }

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      setOn((await setLeagueShowPortfolio(s.code, next)).show_portfolio);
      router.refresh();
    } catch (err) {
      setError(errMessage(err, "Chưa đổi được.").message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card labelledBy="league-portfolios-h">
      <CardHeader>
        <Eyebrow id="league-portfolios-h">Danh mục cuối giải</Eyebrow>
        <span role={error ? "alert" : undefined} className={cx("text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</span>
      </CardHeader>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)} className="size-4 accent-pos" />
        Cho nhóm xem danh mục cuối giải của tôi (mã và tỷ trọng, không có khối lượng hay giá vốn)
      </label>
      {s.portfolios.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa ai bật cho nhóm xem danh mục.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {s.portfolios.map((p) => (
            <li key={p.nickname} className="flex flex-col gap-1.5 border-t border-line py-3 first:border-t-0">
              <p className="m-0 text-sm">
                <span className="font-semibold">{p.nickname}</span>{p.you && <span className="ml-1 text-xs text-muted">(bạn)</span>}
                <span className="ml-2 text-xs text-muted">hạng {fmtInt(p.rank)}</span>
              </p>
              <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-fg-2">
                {p.items.map((i) => (
                  <span key={i.symbol}><span className="font-mono text-fg">{i.symbol}</span> <span className="font-mono tabular-nums">{fmtDec2(i.weight_pct)}%</span></span>
                ))}
                <span>Tiền <span className="font-mono tabular-nums">{fmtDec2(p.cash_pct)}%</span></span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Phần chính (cột trái): bục Top 3, thương vụ tốt nhất, bài học, danh mục. */
export function LeagueSummaryMain({ s }: { s: LeagueSummary }) {
  return (
    <>
      <Card labelledBy="league-summary-h">
        <Eyebrow id="league-summary-h">Tổng kết giải</Eyebrow>
        <p className="m-0 text-[13px] text-muted">
          {fmtInt(s.sessions)} phiên, {fmtDate(s.start_day)} – {fmtDate(s.day)} · VN-Index cùng kỳ{" "}
          <span className={cx("font-mono tabular-nums", roiTone(s.index_roi_pct))}>{fmtPct2(s.index_roi_pct)}</span>
        </p>
        <Podium s={s} />
      </Card>
      <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
        <BestTrade s={s} />
        <Lessons s={s} />
      </div>
      <Portfolios s={s} />
    </>
  );
}

/** Cột phải: thẻ chia sẻ, mời lại nhóm vào giải mới. */
export function LeagueSummarySide({ s }: { s: LeagueSummary }) {
  return (
    <>
      <ShareCards code={s.code} asOf={s.day} cards={s.shares} onCreate={() => createLeagueShareCard(s.code)} />
      <Card labelledBy="league-rematch-h">
        <Eyebrow id="league-rematch-h">Giải tiếp theo</Eyebrow>
        <p className="m-0 text-sm text-fg-2">Tạo giải mới với luật như giải này; thành viên hiện tại nhận thông báo kèm link mời.</p>
        <Link href={`${LEAGUE_NEW_HREF}?tu=${encodeURIComponent(s.code)}`} className={cx(ghostLink, "justify-center gap-1.5")}>
          <Repeat className="size-4" aria-hidden="true" />Tạo giải mới với nhóm này
        </Link>
      </Card>
    </>
  );
}
