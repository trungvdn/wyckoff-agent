"use client";

// Trang quản trị (#42): tổng quan, người dùng, doanh thu, lượt dùng Agent, nhật ký. Mọi con số do API tính.
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, decideInviteRequest, getAdminUser, grantPlan, setAccountLocked } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtDec1, fmtUsd, fmtVnd } from "@/lib/format";
import type { AccountStatus, AdminContest, AdminData, AdminLogEntry, AdminUser, AdminUserDetail, InviteRequest, SubscriptionStatus, UsageRow } from "@/lib/types";
import { ContestsCard } from "./ContestsAdmin";
import { FeedbackCard } from "./FeedbackAdmin";

const SOURCE: Record<string, string> = { manual: "Cộng tay", payment: "Thanh toán", order: "Thanh toán", guest: "Khách mời", contest: "Giải đấu" };

const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");

const STATUS: Record<AccountStatus, { label: string; className: string }> = {
  active: { label: "Đang dùng", className: "bg-pos-soft text-pos" },
  pending: { label: "Chưa xác minh", className: "bg-raised text-muted" },
  awaiting_invite: { label: "Chờ mã mời", className: "bg-event-soft text-event" },
  locked: { label: "Bị khóa", className: "bg-neg-soft text-neg" },
};

const PLAN: Record<SubscriptionStatus, { label: string; className: string }> = {
  active: { label: "Còn hạn", className: "text-pos" },
  expiring: { label: "Sắp hết hạn", className: "text-event" },
  expired: { label: "Hết hạn", className: "text-neg" },
  none: { label: "Không có gói", className: "text-faint" },
};

const FILTERS = [
  { id: "all", label: "Tất cả", test: () => true },
  { id: "active", label: "Đang dùng", test: (u: AdminUser) => u.status === "active" },
  { id: "pending", label: "Chưa xác minh", test: (u: AdminUser) => u.status === "pending" },
  { id: "locked", label: "Bị khóa", test: (u: AdminUser) => u.status === "locked" },
  { id: "plan", label: "Có gói còn hạn", test: (u: AdminUser) => u.plan.status === "active" || u.plan.status === "expiring" },
  { id: "expiring", label: "Sắp hết hạn", test: (u: AdminUser) => u.plan.status === "expiring" },
  { id: "noplan", label: "Không có gói hoặc hết hạn", test: (u: AdminUser) => u.plan.status === "none" || u.plan.status === "expired" },
] as const;

const TH = "border-b border-line px-3 py-2 font-semibold whitespace-nowrap";
const TD = "border-b border-line px-3 py-2.5";
const NUM = "text-right font-mono whitespace-nowrap";

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cx("inline-block rounded-md px-2 py-px text-xs font-semibold whitespace-nowrap", className)}>{children}</span>;
}

function Table({ head, children, minWidth = 560 }: { head: [string, boolean?][]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        <thead>
          <tr className="text-left text-xs text-muted">
            {head.map(([h, right]) => <th key={h} className={cx(TH, right && "text-right")}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">{children}</tbody>
      </table>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface p-4">
      <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{label}</span>
      <span className="font-mono text-xl font-semibold">{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}

function Overview({ data }: { data: AdminData }) {
  const o = data.overview;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile label="Tài khoản" value={fmtInt(o.accounts)} sub={`${fmtInt(o.active)} đang dùng · ${fmtInt(o.pending)} chưa xác minh · ${fmtInt(o.locked)} bị khóa`} />
      <Tile label="Có gói còn hạn" value={fmtInt(o.with_plan)} sub={`${fmtInt(o.expiring)} sắp hết hạn (còn ≤ ${fmtInt(o.expiring_days)} ngày)`} />
      <Tile
        label="Doanh thu tháng này"
        value={fmtVnd(o.revenue_month)}
        sub={<>Tháng trước {fmtVnd(o.revenue_last_month)}{o.sandbox_month > 0 && <> · thử {fmtVnd(o.sandbox_month)}</>}</>}
      />
      <Tile label="Chi phí Agent tháng này" value={fmtUsd(o.llm_cost_month_usd)} sub={`Hôm nay ${fmtUsd(o.llm_cost_today_usd)}`} />
    </div>
  );
}

function UsersCard({ users, authEnabled, onOpen }: { users: AdminUser[]; authEnabled: boolean; onOpen: (u: AdminUser) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = FILTERS.find((f) => f.id === filter)!.test;
    return users.filter((u) => test(u) && (!q || u.login.toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q)));
  }, [users, query, filter]);

  return (
    <Card labelledBy="admin-users">
      <CardHeader>
        <Eyebrow id="admin-users">Người dùng</Eyebrow>
        <span className="text-xs text-muted">{fmtInt(shown.length)}/{fmtInt(users.length)} tài khoản</span>
      </CardHeader>
      {!authEnabled ? (
        <p className="m-0 text-muted">Máy chủ chưa bật đăng nhập nên chưa có tài khoản (docs/deploy.md#đăng-nhập).</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2.5">
            <label htmlFor="admin-q" className="sr-only">Tìm theo email</label>
            <input
              id="admin-q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo email"
              className="h-11 min-w-0 flex-[1_1_220px] rounded-lg border border-line-strong bg-sunken px-3.5 outline-none placeholder:text-faint focus:border-pos"
            />
            <label htmlFor="admin-filter" className="sr-only">Lọc tài khoản</label>
            <select
              id="admin-filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="h-11 flex-[0_1_240px] rounded-lg border border-line-strong bg-sunken px-3 outline-none focus:border-pos"
            >
              {FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </div>
          {shown.length === 0 ? (
            <p className="m-0 py-2 text-muted">Không có tài khoản nào khớp.</p>
          ) : (
            <Table
              minWidth={980}
              head={[["Tài khoản"], ["Trạng thái"], ["Đăng ký"], ["Đăng nhập gần nhất"], ["Gói"], ["Hạn dùng"], ["Đã trả", true], ["Hỏi Agent ngày/tháng", true], ["Chi phí 30 ngày", true], [""]]}
            >
              {shown.map((u) => (
                <tr key={u.id}>
                  <td className={cx(TD, "max-w-[260px]")}>
                    <span className="block truncate font-medium" title={u.login}>{u.login}</span>
                    {u.role === "admin" && <span className="text-xs text-muted">admin</span>}
                  </td>
                  <td className={TD}><Badge className={STATUS[u.status].className}>{STATUS[u.status].label}</Badge></td>
                  <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDate(u.created)}</td>
                  <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDateTime(u.last_login)}</td>
                  <td className={cx(TD, "whitespace-nowrap")}>
                    <span className={PLAN[u.plan.status].className}>{u.plan.plan_name ?? PLAN[u.plan.status].label}</span>
                  </td>
                  <td className={cx(TD, "font-mono whitespace-nowrap")}>
                    {u.plan.end ? <>{fmtDate(u.plan.end)}{u.plan.status !== "expired" && <span className="text-muted"> · {fmtInt(u.plan.days_left)} ngày</span>}</> : "—"}
                  </td>
                  <td className={cx(TD, NUM)}>
                    {fmtVnd(u.paid_total)}
                    {u.sandbox_total > 0 && <span className="block text-xs text-muted">thử {fmtVnd(u.sandbox_total)}</span>}
                  </td>
                  <td className={cx(TD, NUM)}>{fmtInt(u.asks_today)}/{fmtInt(u.asks_month)}</td>
                  <td className={cx(TD, NUM)}>{fmtUsd(u.cost_30d_usd)}</td>
                  <td className={cx(TD, "text-right")}>
                    <Button variant="ghost" className="h-9 px-3" onClick={() => onOpen(u)} aria-label={`Chi tiết ${u.login}`}>Chi tiết</Button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </Card>
  );
}

const REQUEST: Record<InviteRequest["status"], { label: string; className: string }> = {
  pending: { label: "Chờ duyệt", className: "bg-event-soft text-event" },
  approved: { label: "Đã gửi mã", className: "bg-pos-soft text-pos" },
  rejected: { label: "Từ chối", className: "bg-raised text-muted" },
  waitlist: { label: "Chờ chỗ", className: "bg-neg-soft text-neg" },
};
const DECIDED_SHOWN = 10;

/** Yêu cầu mã mời (#59): duyệt thì tạo mã gắn email và gửi email; từ chối thì không gửi gì. Mỗi thao tác cần xác nhận. */
function InviteRequestsCard({ data, onChanged }: { data: AdminData; onChanged: () => void }) {
  const pending = data.invite_requests.filter((r) => r.status === "pending");
  const decided = data.invite_requests.filter((r) => r.status !== "pending").slice(0, DECIDED_SHOWN);
  const [ask, setAsk] = useState<{ req: InviteRequest; approve: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const guest = data.guest;

  async function run() {
    if (!ask) return;
    setBusy(true);
    setError(null);
    try {
      await decideInviteRequest(ask.req.id, ask.approve);
      setNotice(ask.approve ? `Đã gửi mã mời tới ${ask.req.email}.` : `Đã từ chối ${ask.req.email}.`);
      setAsk(null);
      onChanged();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const confirmText = !ask ? null
    : ask.approve
      ? `Gửi mã mời tới ${ask.req.email}? Mã dùng một lần, hạn ${fmtInt(guest?.code_hours ?? 48)} giờ`
        + (guest ? `; tài khoản mới được ${guest.name} ${fmtInt(guest.days)} ngày khi xác minh email.` : ".")
      : `Từ chối ${ask.req.email}? Không gửi email; người này xin lại cũng không tạo yêu cầu mới.`;

  return (
    <Card labelledBy="admin-invites">
      <CardHeader>
        <Eyebrow id="admin-invites">Yêu cầu mã mời</Eyebrow>
        <span className="text-xs text-muted">
          {data.invites && `Đã kích hoạt ${fmtInt(data.invites.activated)}${data.invites.cap ? `/${fmtInt(data.invites.cap)}` : ""} · `}
          {fmtInt(pending.length)} chờ duyệt{guest && ` · tài khoản mới được ${guest.name} ${fmtInt(guest.days)} ngày`}
        </span>
      </CardHeader>
      {data.invite_requests.length === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có ai xin mã mời. Người dùng xin ở trang Đăng ký.</p>
      ) : (
        <Table head={[["Email"], ["Xin lúc"], ["Trạng thái"], [""]]} minWidth={560}>
          {[...pending, ...decided].map((r) => (
            <tr key={r.id}>
              <td className={cx(TD, "max-w-[280px]")}><span className="block truncate font-medium" title={r.email}>{r.email}</span></td>
              <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDateTime(r.requested)}</td>
              <td className={TD}>
                <Badge className={REQUEST[r.status].className}>{REQUEST[r.status].label}</Badge>
                {r.decided && <span className="block text-xs text-muted">{r.actor} · {fmtDateTime(r.decided)}</span>}
              </td>
              <td className={cx(TD, "text-right whitespace-nowrap")}>
                {r.status === "pending" && (
                  <span className="inline-flex gap-2">
                    <Button disabled={busy} onClick={() => { setNotice(null); setError(null); setAsk({ req: r, approve: true }); }}>Duyệt</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => { setNotice(null); setError(null); setAsk({ req: r, approve: false }); }}>Từ chối</Button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {confirmText && (
        <div role="alertdialog" aria-label="Xác nhận" className="flex flex-wrap items-center gap-2.5 rounded-lg border border-event-dim bg-event-soft p-3">
          <p className="m-0 min-w-0 flex-[1_1_260px]">{confirmText}</p>
          <Button variant="ghost" disabled={busy} onClick={() => setAsk(null)}>Hủy</Button>
          <Button disabled={busy} onClick={() => void run()}>{busy ? "Đang làm…" : "Xác nhận"}</Button>
        </div>
      )}
      {notice && <p role="status" className="m-0 font-semibold text-pos">{notice}</p>}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </Card>
  );
}

function RevenueCard({ data }: { data: AdminData }) {
  const months = data.revenue.months.filter((m) => m.orders + m.sandbox_orders > 0 || m === data.revenue.months[0]);
  return (
    <Card labelledBy="admin-revenue">
      <CardHeader>
        <Eyebrow id="admin-revenue">Doanh thu</Eyebrow>
        <span className="text-xs text-muted">Đơn đã thanh toán, theo ngày thanh toán; cột Thử là cổng giả lập, không phải tiền thật</span>
      </CardHeader>
      <Table head={[["Tháng"], ["Doanh thu", true], ["Số đơn", true], ["Thử", true]]} minWidth={420}>
        {months.map((m) => (
          <tr key={m.month}>
            <td className={cx(TD, "font-mono")}>{`${m.month.slice(5)}/${m.month.slice(0, 4)}`}</td>
            <td className={cx(TD, NUM)}>{fmtVnd(m.amount)}</td>
            <td className={cx(TD, NUM)}>{fmtInt(m.orders)}</td>
            <td className={cx(TD, NUM, "text-muted")}>{m.sandbox_orders > 0 ? `${fmtVnd(m.sandbox_amount)} · ${fmtInt(m.sandbox_orders)} đơn` : "—"}</td>
          </tr>
        ))}
      </Table>
      {data.revenue.plans.length > 0 && (
        <Table head={[["Gói (12 tháng)"], ["Doanh thu", true], ["Số đơn", true], ["Thử", true]]} minWidth={420}>
          {data.revenue.plans.map((p) => (
            <tr key={p.plan_name}>
              <td className={TD}>{p.plan_name}</td>
              <td className={cx(TD, NUM)}>{fmtVnd(p.amount)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(p.orders)}</td>
              <td className={cx(TD, NUM, "text-muted")}>{p.sandbox_orders > 0 ? `${fmtVnd(p.sandbox_amount)} · ${fmtInt(p.sandbox_orders)} đơn` : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}

function UsageTable({ rows, first }: { rows: UsageRow[]; first: string }) {
  return (
    <Table head={[[first], ["Hỏi", true], ["Diễn giải", true], ["Lần gọi", true], ["Token vào", true], ["Token ra", true], ["Chi phí", true]]} minWidth={640}>
      {rows.map((r) => (
        <tr key={r.key}>
          <td className={cx(TD, first === "Ngày" && "font-mono")}>{first === "Ngày" ? fmtDate(r.key) : r.key || "—"}</td>
          <td className={cx(TD, NUM)}>{fmtInt(r.asks)}</td>
          <td className={cx(TD, NUM)}>{fmtInt(r.explains)}</td>
          <td className={cx(TD, NUM)}>{fmtInt(r.calls)}</td>
          <td className={cx(TD, NUM)}>{fmtInt(r.input_tokens + r.cache_read_tokens + r.cache_write_tokens)}</td>
          <td className={cx(TD, NUM)}>{fmtInt(r.output_tokens)}</td>
          <td className={cx(TD, NUM)}>
            {fmtUsd(r.cost_usd)}
            {r.unpriced > 0 && <span className="block text-xs text-event">{fmtInt(r.unpriced)} lượt chưa có giá</span>}
          </td>
        </tr>
      ))}
    </Table>
  );
}

function UsageCard({ data }: { data: AdminData }) {
  const days = [...data.usage.days].reverse(); // mới nhất trước
  return (
    <Card labelledBy="admin-usage">
      <CardHeader>
        <Eyebrow id="admin-usage">Lượt dùng và chi phí Agent</Eyebrow>
        <span className="text-xs text-muted">30 ngày gần nhất; Hỏi là lượt tính vào hạn mức, Diễn giải không tính lượt</span>
      </CardHeader>
      {days.length === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có lượt gọi LLM nào.</p>
      ) : (
        <>
          <UsageTable rows={days} first="Ngày" />
          <UsageTable rows={data.usage.models} first="Model" />
        </>
      )}
    </Card>
  );
}

function ratio(n: number, of: number): string {
  return of === 0 ? "—" : `${fmtInt(n)}/${fmtInt(of)}`;
}

function PaperCard({ m }: { m: AdminData["paper"] }) {
  const weeks = [...m.weeks].reverse(); // mới nhất trước
  return (
    <Card labelledBy="admin-paper">
      <CardHeader>
        <Eyebrow id="admin-paper">Đầu tư giả lập</Eyebrow>
        <span className="text-xs text-muted">
          Kích hoạt {fmtInt(m.activated)}/{fmtInt(m.opened)} người mở trang{m.activation_pct != null ? ` (${fmtDec1(m.activation_pct)}%)` : ""} · chuyển đổi chưa đo
        </span>
      </CardHeader>
      {m.opened === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có ai mở trang Đầu tư giả lập.</p>
      ) : (
        <Table head={[["Tuần"], ["Mới", true], ["Kích hoạt", true], ["Hoạt động 30 ngày", true], ["Quay lại sau 7 ngày", true], ["Sau 30 ngày", true], ["Chơi thử", true], ["Thành tài khoản", true]]} minWidth={800}>
          {weeks.map((w) => (
            <tr key={w.week}>
              <td className={cx(TD, "font-mono")}>{fmtDate(w.week)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(w.new)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(w.activated)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(w.active_30d)}</td>
              <td className={cx(TD, NUM)}>{ratio(w.returned_7, w.eligible_7)}</td>
              <td className={cx(TD, NUM)}>{ratio(w.returned_30, w.eligible_30)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(w.trials)}</td>
              <td className={cx(TD, NUM)}>{ratio(w.trial_claimed, w.trials)}</td>
            </tr>
          ))}
        </Table>
      )}
      <p className="m-0 text-xs text-muted">Quay lại: trong nhóm người mới của tuần, số người còn hoạt động sau 7, 30 ngày trên số người đã đủ ngày.</p>
    </Card>
  );
}

const FEEDBACK_LABEL: Record<string, string> = { new: "Mới", ack: "Đã nhận", fixed: "Đã sửa", wontfix: "Không sửa" };

function logText(e: AdminLogEntry): string {
  if (e.action === "lock") return `khóa ${e.target}`;
  if (e.action === "unlock") return `mở khóa ${e.target}`;
  if (e.action === "invite_approve") return `gửi mã mời tới ${e.target}${e.detail.guest_days ? ` (khách mời ${fmtInt(e.detail.guest_days)} ngày)` : ""}`;
  if (e.action === "invite_reject") return `từ chối yêu cầu mã mời của ${e.target}`;
  const d = e.detail;
  if (e.action === "feedback_status") return `đổi trạng thái góp ý ${e.target}: ${FEEDBACK_LABEL[String(d.status)] ?? d.status}`;
  if (e.action === "contest_orders") return `xem lệnh giải ${d.contest ?? ""} của ${e.target}`;
  if (e.action === "contest_disqualify") return `loại ${e.target} khỏi giải ${d.contest ?? ""}: ${d.reason ?? ""}`;
  if (e.action === "contest_reinstate") return `bỏ loại ${e.target} ở giải ${d.contest ?? ""}`;
  if (e.action === "contest_ceremony") return `đặt lịch lễ trao giải ${d.contest ?? ""} lúc ${fmtDateTime(d.starts_at)}`;
  if (e.action === "contest_ceremony_cancel") return `hủy lễ trao giải ${d.contest ?? ""}`;
  if (e.action === "contest_ceremony_pause") return `tạm dừng lễ trao giải ${d.contest ?? ""}`;
  if (e.action === "contest_ceremony_resume") return `chạy tiếp lễ trao giải ${d.contest ?? ""}`;
  if (e.action === "contest_speech") return `${d.status === "approved" ? "duyệt" : "ẩn"} lời phát biểu ở lễ ${d.contest ?? ""}`;
  if (e.action === "contest_reveal") return `công bố bảng xếp hạng giải ${d.contest ?? ""}`;
  if (e.action === "contest_award") return `trao ${d.prize ?? ""} giải ${d.contest ?? ""} cho ${e.target}: ${d.plan_name ?? ""}, ${fmtInt(d.days)} ngày (tới ${fmtDate(d.end)})`;
  return `gia hạn ${e.target}: ${d.plan_name ?? ""}, ${fmtInt(d.days)} ngày (${fmtDate(d.start)} – ${fmtDate(d.end)})`;
}

function LogCard({ log }: { log: AdminLogEntry[] }) {
  return (
    <Card labelledBy="admin-log">
      <CardHeader>
        <Eyebrow id="admin-log">Nhật ký quản trị</Eyebrow>
        <span className="text-xs text-muted">50 thao tác gần nhất</span>
      </CardHeader>
      {log.length === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có thao tác nào.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {log.map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-3 text-sm">
              <span className="font-mono text-muted">{fmtDateTime(e.created)}</span>
              <span><b className="font-semibold">{e.actor}</b> {logText(e)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type Pending = { kind: "lock" | "unlock" } | { kind: "grant"; planId: string; days: number | null };

/** Chi tiết một tài khoản và thao tác tay; mỗi thao tác cần bấm xác nhận lần hai. */
function UserDialog({ user, plans, self, onClose, onChanged }: {
  user: AdminUser;
  plans: AdminData["plans"];
  self: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [status, setStatus] = useState<AccountStatus>(user.status);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // tăng sau mỗi thao tác để tải lại chi tiết
  const [planId, setPlanId] = useState(plans.find((p) => p.id === "month")?.id ?? plans[0]?.id ?? "");
  const [days, setDays] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    getAdminUser(user.login, ctrl.signal).then(setDetail).catch((err: unknown) => {
      if (!(err instanceof Error && err.name === "AbortError")) setError(errText(err));
    });
    return () => ctrl.abort();
  }, [user.login, version]);

  function ask(p: Pending) {
    setNotice(null);
    setError(null);
    setPending(p);
  }

  const plan = plans.find((p) => p.id === planId);
  const daysNum = days.trim() ? Number(days) : null;
  const daysValid = daysNum === null || (Number.isInteger(daysNum) && daysNum >= 1 && daysNum <= 3650);

  async function run() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      if (pending.kind === "grant") {
        const r = await grantPlan(user.login, pending.planId, pending.days);
        setNotice(`Đã gia hạn. Hạn mới ${fmtDate(r.subscription.end)}.`);
      } else {
        const r = await setAccountLocked(user.login, pending.kind === "lock");
        setStatus(r.status as AccountStatus);
        setNotice(pending.kind === "lock" ? "Đã khóa tài khoản và đăng xuất mọi phiên." : "Đã mở khóa tài khoản.");
      }
      setPending(null);
      setVersion((v) => v + 1);
      onChanged();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const confirmText = !pending ? null
    : pending.kind === "grant" ? `Cộng ${fmtInt(pending.days ?? plan?.days)} ngày ${plan?.name ?? ""} cho ${user.login}? Không tạo đơn hay phiếu thu.`
    : pending.kind === "lock" ? `Khóa ${user.login}? Người này bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.`
    : `Mở khóa ${user.login}?`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[760px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="m-0 min-w-0 truncate text-lg font-semibold">{user.login}</h2>
        <Badge className={STATUS[status].className}>{STATUS[status].label}</Badge>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {!detail && !error && <p className="m-0 text-muted" role="status">Đang tải…</p>}
        {detail && (
          <>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted">Gói</dt>
              <dd className="m-0">
                <span className={PLAN[detail.subscription.status].className}>{detail.subscription.plan_name ?? PLAN[detail.subscription.status].label}</span>
                {detail.subscription.end && <> · hết hạn <span className="font-mono">{fmtDate(detail.subscription.end)}</span></>}
              </dd>
              <dt className="text-muted">Hỏi Agent</dt>
              <dd className="m-0">
                {detail.quota.unlimited
                  ? "Không giới hạn"
                  : `Hôm nay ${fmtInt(detail.quota.day.used)}/${fmtInt(detail.quota.day.limit)} · tháng này ${fmtInt(detail.quota.month.used)}/${fmtInt(detail.quota.month.limit)}`}
              </dd>
              <dt className="text-muted">Chi phí 30 ngày</dt>
              <dd className="m-0 font-mono">{fmtUsd(detail.usage.reduce((s, r) => s + r.cost_usd, 0))}</dd>
            </dl>

            <section aria-label="Kỳ hạn">
              <h3 className="m-0 mb-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Kỳ hạn</h3>
              {detail.periods.length === 0 ? <p className="m-0 text-muted">Chưa có.</p> : (
                <Table head={[["Gói"], ["Từ"], ["Đến"], ["Nguồn"]]} minWidth={420}>
                  {detail.periods.map((p) => (
                    <tr key={p.id}>
                      <td className={TD}>{p.plan_name}</td>
                      <td className={cx(TD, "font-mono")}>{fmtDate(p.start)}</td>
                      <td className={cx(TD, "font-mono")}>{fmtDate(p.end)}</td>
                      <td className={TD}>{SOURCE[p.source] ?? p.source}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>

            <section aria-label="Đơn">
              <h3 className="m-0 mb-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Đơn</h3>
              {detail.orders.length === 0 ? <p className="m-0 text-muted">Chưa có.</p> : (
                <Table head={[["Thời gian"], ["Mã đơn"], ["Gói"], ["Số tiền", true], ["Trạng thái"]]} minWidth={560}>
                  {detail.orders.map((o) => (
                    <tr key={o.id}>
                      <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDateTime(o.created)}</td>
                      <td className={cx(TD, "font-mono whitespace-nowrap")}>{o.display_code}</td>
                      <td className={TD}>{o.plan_name}</td>
                      <td className={cx(TD, NUM)}>{fmtVnd(o.amount)}</td>
                      <td className={TD}>{o.status}{o.gateway === "sandbox" && <span className="text-muted"> · thử</span>}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>
          </>
        )}

        <section aria-label="Thao tác" className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Gia hạn bằng tay</span>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="h-11 rounded-lg border border-line-strong bg-sunken px-3 outline-none focus:border-pos"
              >
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({fmtInt(p.days)} ngày)</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Số ngày (để trống: theo gói)</span>
              <input
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="h-11 w-[150px] rounded-lg border border-line-strong bg-sunken px-3 font-mono outline-none focus:border-pos"
              />
            </label>
            <Button
              variant="ghost"
              disabled={busy || !plan || !daysValid}
              onClick={() => ask({ kind: "grant", planId, days: daysNum })}
            >
              Gia hạn
            </Button>
            {!self && user.role !== "admin" && (
              status === "locked"
                ? <Button variant="ghost" disabled={busy} onClick={() => ask({ kind: "unlock" })}>Mở khóa</Button>
                : <Button variant="ghost" disabled={busy} className="text-neg" onClick={() => ask({ kind: "lock" })}>Khóa tài khoản</Button>
            )}
          </div>
          {!daysValid && <p className="m-0 text-neg">Số ngày là số nguyên từ 1 đến 3.650.</p>}
          {confirmText && (
            <div role="alertdialog" aria-label="Xác nhận" className="flex flex-wrap items-center gap-2.5 rounded-lg border border-event-dim bg-event-soft p-3">
              <p className="m-0 min-w-0 flex-[1_1_260px]">{confirmText}</p>
              <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>Hủy</Button>
              <Button disabled={busy} onClick={() => void run()}>{busy ? "Đang làm…" : "Xác nhận"}</Button>
            </div>
          )}
          {notice && <p role="status" className="m-0 font-semibold text-pos">{notice}</p>}
          {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        </section>

        <div className="flex justify-end">
          <Button variant="ghost" onClick={() => ref.current?.close()}>Đóng</Button>
        </div>
      </div>
    </dialog>
  );
}

/** /quan-tri: chỉ admin. Thao tác xong thì tải lại dữ liệu trang (router.refresh). */
export function AdminView({ data, self, contests }: { data: AdminData; self: string | null; contests: AdminContest[] | null }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<AdminUser | null>(null);
  const sandbox = data.gateway === "sandbox";

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-lg font-semibold">Quản trị</h1>
          <p className="m-0 mt-0.5 text-muted">Người dùng, gói, doanh thu và chi phí Agent. Số liệu ngày {fmtDate(data.today)}.</p>
        </div>
        {sandbox && (
          <span className="inline-flex h-7 items-center rounded-full border border-dashed border-event-dim px-2.5 text-xs font-semibold text-event">
            Cổng giả lập: chưa có doanh thu thật
          </span>
        )}
      </div>
      <main id="content" className="flex flex-col gap-4 sm:gap-5">
        <Overview data={data} />
        {data.auth_enabled && <InviteRequestsCard data={data} onChanged={() => startTransition(() => router.refresh())} />}
        <FeedbackCard data={data.feedback} onChanged={() => startTransition(() => router.refresh())} />
        <UsersCard users={data.users} authEnabled={data.auth_enabled} onOpen={setOpen} />
        <ContestsCard contests={contests} onChanged={() => startTransition(() => router.refresh())} />
        <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
          <RevenueCard data={data} />
          <LogCard log={data.log} />
        </div>
        <UsageCard data={data} />
        {data.paper && <PaperCard m={data.paper} />}
      </main>
      {open && (
        <UserDialog
          key={open.login}
          user={open}
          plans={data.plans}
          self={open.login === self}
          onClose={() => setOpen(null)}
          onChanged={() => startTransition(() => router.refresh())}
        />
      )}
    </>
  );
}
