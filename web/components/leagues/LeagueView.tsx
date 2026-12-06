"use client";

// Trang một giải nhóm (#102, docs/private-league.md#luồng): sảnh chờ trước phiên đầu (thành viên, đếm ngược, luật, mời
// bạn), bảng xếp hạng khi đã có phiên xếp hạng. Bảng chỉ có biệt danh, hạng, điểm, ROI, sụt giảm, huy hiệu: không mã,
// lệnh hay tổng tài sản của ai. Thao tác của chủ giải với người khác (mời ra, hủy, kết thúc sớm) và Rời giải cần xác nhận.
import { BadgeCheck, Check, Copy, Crown, RefreshCw, Swords, UserMinus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { ContestTabs } from "@/components/contests/ContestTabs";
import { ghostLink, primaryLink, roiTone } from "@/components/contests/contestUi";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { acceptLeagueRules, cancelLeague, endLeague, kickLeagueMember, leaveLeague, newLeagueCode } from "@/lib/api";
import { fmtCountdown, fmtDate, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { LEAGUES_HREF, NARROW_FRAME, PAPER_HREF, duelLeagueHref, leagueInviteHref, paperHref } from "@/lib/market";
import type { LeagueBoard, LeagueDetail, LeagueFeed, LeagueOptions, LeagueSummary } from "@/lib/types";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { LeagueFeedCard } from "./LeagueFeedCard";
import { LeagueForm } from "./LeagueForm";
import { InviteCardButton } from "./LeagueInviteCard";
import { LeagueSummaryMain, LeagueSummarySide } from "./LeagueSummaryView";
import { FORMAT_LABEL, LeagueRules, LeagueStatusPill, VIRTUAL_NOTE, progressText } from "./leagueUi";

const BADGE_LABEL: Record<string, string> = {
  composite_man: "Composite Man", steel_shield: "Lá chắn thép", analyst: "Nhà phân tích", on_plan: "Đúng kế hoạch", patient: "Kiên nhẫn",
};

type Pending = { title: string; body: string; action: string; danger?: boolean; run: () => Promise<void> };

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
        <p className="m-0 text-fg-2">{p.body}</p>
        <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Quay lại</Button>
          <Button variant={p.danger ? "danger" : "primary"} disabled={busy} onClick={go}>{p.action}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Đếm ngược tới 09:00 phiên đầu (giờ Việt Nam). */
function Countdown({ day }: { day: string }) {
  const target = new Date(`${day}T09:00:00+07:00`).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, []);
  return (
    <span className="inline-block min-w-[16ch] font-mono text-2xl font-semibold text-fg tabular-nums" aria-live="off">
      {now == null ? "—" : fmtCountdown(target - now)}
    </span>
  );
}

function InviteBox({ lg, onCode }: { lg: LeagueDetail; onCode: (code: string) => void }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [busy, setBusy] = useState(false);
  const code = lg.invite_code ?? "";
  const copy = (kind: "code" | "link") => {
    const text = kind === "code" ? code : `${window.location.origin}${leagueInviteHref(code)}`;
    void navigator.clipboard?.writeText(text).then(() => { setCopied(kind); window.setTimeout(() => setCopied(null), 2000); }).catch(() => {});
  };
  async function regenerate() {
    setBusy(true);
    try { onCode((await newLeagueCode(lg.code)).invite_code); } catch { /* giữ mã cũ */ } finally { setBusy(false); }
  }
  return (
    <Card labelledBy="league-invite-h">
      <span className="flex items-center gap-1">
        <Eyebrow id="league-invite-h">Mời bạn</Eyebrow>
        <HelpTip term="Mã mời">Gửi mã hoặc link cho bạn bè. Người nhận cần đăng nhập, đặt biệt danh và đồng ý luật giải. Tạo mã mới thì mã cũ hết hiệu lực.</HelpTip>
      </span>
      <p className="m-0 font-mono text-2xl font-semibold tracking-wider text-fg">{code}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={() => copy("code")} className="inline-flex items-center justify-center gap-1.5">
          {copied === "code" ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied === "code" ? "Đã chép" : "Chép mã"}
        </Button>
        <Button variant="ghost" onClick={() => copy("link")} className="inline-flex items-center justify-center gap-1.5">
          {copied === "link" ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied === "link" ? "Đã chép" : "Chép link"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <InviteCardButton lg={lg} />
        <button type="button" onClick={regenerate} disabled={busy}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 bg-transparent text-[13px] text-muted hover:text-fg disabled:cursor-progress">
          <RefreshCw className="size-3.5" aria-hidden="true" />Tạo mã mới
        </button>
      </div>
    </Card>
  );
}

function Members({ lg, ask, onChange }: { lg: LeagueDetail; ask: (p: Pending) => void; onChange: (lg: LeagueDetail) => void }) {
  const canKick = lg.is_owner && (lg.status === "upcoming" || lg.status === "running");
  return (
    <Card labelledBy="league-members-h">
      <CardHeader>
        <Eyebrow id="league-members-h">Thành viên</Eyebrow>
        <span className="font-mono text-xs text-muted tabular-nums">{fmtInt(lg.members)}/{fmtInt(lg.max_members)}</span>
      </CardHeader>
      <ul className="m-0 flex list-none flex-col p-0">
        {lg.member_list.map((m) => (
          <li key={m.nickname} className="flex min-h-11 items-center gap-2 border-t border-line first:border-t-0">
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className={cx("truncate", m.you ? "font-semibold text-fg" : "text-fg")}>{m.nickname}</span>
              {m.you && <span className="text-xs text-muted">(bạn)</span>}
              {m.owner && <Crown className="size-3.5 shrink-0 text-event" role="img" aria-label="Chủ giải" />}
            </span>
            <span className={cx("text-xs whitespace-nowrap", m.agreed ? "text-pos" : "text-ref")}>{m.agreed ? "Sẵn sàng" : "Chờ đồng ý luật"}</span>
            {canKick && !m.owner && (
              <button type="button" aria-label={`Mời ${m.nickname} ra khỏi giải`}
                onClick={() => ask({
                  title: `Mời ${m.nickname} ra khỏi giải`, action: "Mời ra", danger: true,
                  body: `${m.nickname} sẽ không còn trên bảng, lệnh chờ trong tài khoản giải hết hạn và không vào lại được bằng mã mời.`,
                  run: async () => onChange(await kickLeagueMember(lg.code, m.nickname)),
                })}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg bg-transparent text-muted hover:bg-raised hover:text-neg">
                <UserMinus className="size-4" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Board({ lg, board }: { lg: LeagueDetail; board: LeagueBoard | null }) {
  const score = lg.format === "score";
  if (!board || board.rows.length === 0) {
    return (
      <p className="m-0 text-sm text-muted">
        {lg.status === "upcoming"
          ? `Bảng xếp hạng có sau phiên đầu ${fmtDate(lg.start_day)}.`
          : "Bảng xếp hạng cập nhật sau mỗi phiên, khi lệnh của phiên đã khớp xong."}
      </p>
    );
  }
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="w-12 py-2 pr-3 font-medium">Hạng</th>
              <th className="py-2 pr-3 font-medium">Biệt danh</th>
              {score && <th className="py-2 pr-3 text-right font-medium">Điểm</th>}
              <th className="py-2 pr-3 text-right font-medium">ROI</th>
              <th className="py-2 pr-3 text-right font-medium">Sụt giảm</th>
              <th className="py-2 font-medium">Huy hiệu</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((r) => (
              <tr key={r.nickname} className={cx("border-t border-line", r.you && "bg-pos-soft")}>
                <td className="py-2.5 pr-3 font-mono tabular-nums">{fmtInt(r.rank)}</td>
                <td className="py-2.5 pr-3">
                  <span className={r.you ? "font-semibold" : undefined}>{r.nickname}</span>
                  {r.founder && (
                    <span title="Huy hiệu Nhà Tạo Lập (Sảnh Gieo Hạt)" className="ml-1 inline-flex translate-y-0.5 text-medal-gold">
                      <BadgeCheck className="size-4" aria-hidden /><span className="sr-only">Nhà Tạo Lập</span>
                    </span>
                  )}
                  {r.you && <span className="ml-1 text-xs text-muted">(bạn)</span>}
                </td>
                {score && <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">{fmtDec2(r.score)}</td>}
                <td className={cx("py-2.5 pr-3 text-right font-mono tabular-nums", roiTone(r.roi_pct))}>{fmtPct2(r.roi_pct)}</td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{fmtPct2(r.max_drawdown_pct === 0 ? 0 : -r.max_drawdown_pct)}</td>
                <td className="py-2.5 text-xs text-fg-2">{r.badges.map((b) => BADGE_LABEL[b] ?? b).join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-[13px] text-muted">
        VN-Index cùng kỳ: <span className={cx("font-mono tabular-nums", roiTone(board.index_roi_pct))}>{fmtPct2(board.index_roi_pct)}</span>
        {" "}· Cập nhật sau phiên {fmtDate(board.day)}
      </p>
    </>
  );
}

type Panel = "bang" | "tin" | "thong-tin";

/** Dòng "Vị trí của bạn" dưới tiêu đề: hạng, điểm và ba phần của Mamola Score, ROI. */
function MyPlace({ board }: { board: LeagueBoard | null }) {
  const me = board?.rows.find((r) => r.you);
  if (!board || !me) return null;
  const n = board.rows.length;
  return (
    <p className="m-0 text-sm text-fg-2">
      Vị trí của bạn: <span className="font-semibold text-fg">hạng {fmtInt(me.rank)}/{fmtInt(n)}</span>
      {me.score != null && <> · <span className="font-mono font-semibold text-fg tabular-nums">{fmtDec2(me.score)}</span> điểm</>}
      {" "}· ROI <span className={cx("font-mono tabular-nums", roiTone(me.roi_pct))}>{fmtPct2(me.roi_pct)}</span>
      {me.score_parts && (
        <span className="block text-[13px] text-muted">
          Hiệu suất {fmtDec2(me.score_parts.return)}/50 · Rủi ro {fmtDec2(me.score_parts.risk)}/30 · Kỷ luật {fmtDec2(me.score_parts.discipline)}/20
        </span>
      )}
    </p>
  );
}

export function LeagueView({ data, board, feed, summary, options, nickname }: {
  data: LeagueDetail; board: LeagueBoard | null; feed: LeagueFeed | null;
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
  // Dưới 1024px một cột, ba phần thành tab; từ 1024px hiện cả hai cột
  const [panel, setPanel] = useState<Panel>("bang");
  const show = (p: Panel) => (panel === p ? "flex" : "hidden lg:flex");

  async function accept() {
    setRulesError(null);
    try { setLg(await acceptLeagueRules(lg.code, lg.rules_version)); } catch (err) { setRulesError(errMessage(err, "Chưa đồng ý được.").message); }
  }

  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <ContestTabs />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="m-0 truncate text-xl font-semibold text-fg">{lg.name}</h1>
            <LeagueStatusPill status={lg.status} />
          </div>
          <p className="m-0 text-[13px] text-muted">
            {FORMAT_LABEL[lg.format]} · {progressText(lg)} · chủ giải {lg.owner}
          </p>
          {lg.description && <p className="m-0 text-sm text-fg-2">{lg.description}</p>}
          <MyPlace board={board} />
        </div>
        {active && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {/* Đấu Trường Nến Mù (#103): đấu một trận với bot rồi gửi lời thách đấu tới thành viên giải */}
            <Link href={duelLeagueHref(lg.code)} className={cx(ghostLink, "justify-center gap-1.5")}><Swords className="size-4" aria-hidden />Thách đấu 1v1</Link>
            <Link href={paperHref(PAPER_HREF, lg.code)} className={cx(primaryLink, "justify-center")}>Giao dịch</Link>
          </div>
        )}
      </div>

      {!lg.agreed && active && (
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-ref/40 bg-ref/15 px-4 py-3 text-sm text-ref sm:flex-row sm:items-center sm:justify-between">
          <span>Chủ giải vừa đổi luật (bản {fmtInt(lg.rules_version)}). Đọc luật bên cạnh rồi đồng ý để sẵn sàng.</span>
          <span className="flex items-center gap-3">
            <span role={rulesError ? "alert" : undefined} className={cx("text-neg", !rulesError && "invisible")}>{rulesError ?? "—"}</span>
            <Button onClick={accept}>Đồng ý luật mới</Button>
          </span>
        </div>
      )}

      {editing ? (
        <LeagueForm options={options} nickname={nickname} league={lg} onSaved={(x) => { setLg(x); setEditing(false); router.refresh(); }} />
      ) : (
        <>
          <UnderlineTabs label="Phần của trang giải" className="lg:hidden" tabs={([
            ["bang", "Bảng xếp hạng"], ["tin", "Bảng tin"], ["thong-tin", "Luật, thành viên"],
          ] as [Panel, string][]).map(([key, label]) => ({
            key, label, active: panel === key, id: `league-tab-${key}`, controls: `league-panel-${key}`, onClick: () => setPanel(key),
          }))} />
          <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
              <div id="league-panel-bang" role="tabpanel" aria-labelledby="league-tab-bang" className={cx("flex-col gap-4 sm:gap-5", show("bang"))}>
                {lg.status === "upcoming" && (
                  <Card labelledBy="league-lobby-h">
                    <Eyebrow id="league-lobby-h">Sảnh chờ</Eyebrow>
                    <p className="m-0 text-sm text-fg-2">Giải bắt đầu lúc 09:00, {fmtDate(lg.start_day)}. Lệnh đặt trước đó chưa được nhận.</p>
                    <Countdown day={lg.start_day} />
                  </Card>
                )}
                {summary && <LeagueSummaryMain s={summary} />}
                <Card labelledBy="league-board-h">
                  <span className="flex items-center gap-1">
                    <Eyebrow id="league-board-h">{summary ? "Bảng chung cuộc" : "Bảng xếp hạng"}</Eyebrow>
                    <HelpTip term="Bảng xếp hạng">
                      {lg.format === "score"
                        ? "Mamola Score thang 100: Hiệu suất 50 điểm (ROI so với VN-Index cùng kỳ), Rủi ro 30 điểm (sụt giảm lớn nhất càng nhỏ càng cao), Kỷ luật 20 điểm (bán trong 2 phiên sau khi quy tắc bán tự đặt đạt; chưa có lần nào thì 10 điểm). Cập nhật sau mỗi phiên."
                        : "Xếp theo ROI, bằng ROI thì sụt giảm thấp hơn đứng trên. Cập nhật sau mỗi phiên."}
                    </HelpTip>
                  </span>
                  <Board lg={lg} board={board} />
                </Card>
              </div>
              <div className={cx("flex-col", show("thong-tin"))}>
                <Members lg={lg} ask={setPending} onChange={setLg} />
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
              {summary && <div className={cx("flex-col gap-4 sm:gap-5", show("bang"))}><LeagueSummarySide s={summary} /></div>}
              <div id="league-panel-tin" role="tabpanel" aria-labelledby="league-tab-tin" className={cx("flex-col", show("tin"))}>
                <LeagueFeedCard code={lg.code} initial={feed} />
              </div>
              <div id="league-panel-thong-tin" role="tabpanel" aria-labelledby="league-tab-thong-tin" className={cx("flex-col gap-4 sm:gap-5", show("thong-tin"))}>
                {lg.is_owner && lg.invite_code && active && <InviteBox lg={lg} onCode={(code) => setLg({ ...lg, invite_code: code })} />}
                <Card labelledBy="league-rules-h">
                  <CardHeader>
                    <Eyebrow id="league-rules-h">Luật giải</Eyebrow>
                    {lg.is_owner && lg.status === "upcoming" && <button type="button" onClick={() => setEditing(true)}
                      className="min-h-11 cursor-pointer bg-transparent text-[13px] font-medium text-pos hover:underline">Sửa luật</button>}
                  </CardHeader>
                  <LeagueRules lg={lg} />
                </Card>
                {active && (
                  <div className="flex flex-wrap gap-2">
                    {!lg.is_owner && <Button variant="ghost" onClick={() => setPending({
                      title: "Rời giải", action: "Rời giải", danger: true,
                      body: "Lệnh chờ trong tài khoản giải hết hạn, tài khoản chỉ còn xem và bạn không còn trên bảng xếp hạng. Bạn vào lại được bằng mã mời nếu giải còn nhận người.",
                      run: async () => { await leaveLeague(lg.code); router.push(LEAGUES_HREF); },
                    })}>Rời giải</Button>}
                    {lg.is_owner && lg.status === "upcoming" && <Button variant="ghost" onClick={() => setPending({
                      title: "Hủy giải", action: "Hủy giải", danger: true,
                      body: "Giải bị hủy với mọi thành viên, tài khoản giải đóng và mã mời hết hiệu lực. Không hoàn tác được.",
                      run: async () => { await cancelLeague(lg.code); router.push(LEAGUES_HREF); },
                    })}>Hủy giải</Button>}
                    {lg.is_owner && lg.status === "running" && <Button variant="ghost" onClick={() => setPending({
                      title: "Kết thúc sớm", action: "Kết thúc sớm", danger: true,
                      body: "Phiên cuối của giải thành phiên gần nhất đã đóng cửa; bảng phiên đó là kết quả chung cuộc. Không hoàn tác được.",
                      run: async () => { setLg(await endLeague(lg.code)); router.refresh(); },
                    })}>Kết thúc sớm</Button>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      <p className="m-0 text-xs text-muted">{VIRTUAL_NOTE}</p>
      {pending && <ConfirmDialog p={pending} onClose={() => setPending(null)} />}
    </main>
  );
}
