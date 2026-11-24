"use client";

// Trao thưởng giải đấu ở trang quản trị (#86 bước 7a, docs/contests.md#giải-thưởng): danh sách giải, bảng phiên cuối
// (người thắng và người đứng gần, lý do không nhận giải), lịch sử lệnh của một người (ghi nhật ký), loại hoặc bỏ loại
// (người thắng chọn lại), trao thưởng (cộng gói, gửi email). Mọi số do API tính.
import { useEffect, useId, useRef, useState } from "react";
import { SIDE, STATUS as ORDER_STATUS } from "@/components/paper/labels";
import { CeremonyAdmin } from "./CeremonyAdmin";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, awardContest, getAdminContest, getAdminContestOrders, setContestDisqualified } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import type { AdminContest, AdminContestOrders, AdminContestReview, AdminContestRow, ContestStatus } from "@/lib/types";

const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");
const TH = "border-b border-line px-3 py-2 font-semibold whitespace-nowrap";
const TD = "border-b border-line px-3 py-2.5 align-top";
const NUM = "text-right font-mono whitespace-nowrap";

const STATUS_CLS: Record<ContestStatus, string> = {
  upcoming: "border-line-strong text-muted",
  running: "border-pos/40 text-pos",
  review: "border-event-dim text-event",
  awarded: "border-line-strong text-fg",
};

function StatusBadge({ status, label }: { status: ContestStatus; label: string }) {
  return (
    <span className={cx("inline-flex h-6 items-center rounded-full border px-2 text-xs font-semibold whitespace-nowrap", STATUS_CLS[status])}>
      {label}
    </span>
  );
}

function Table({ head, children, minWidth }: { head: [string, boolean?][]; children: React.ReactNode; minWidth: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        <thead>
          <tr className="text-left text-xs text-muted">
            {head.map(([h, num]) => <th key={h} scope="col" className={cx(TH, num && "text-right")}>{h}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function ContestsCard({ contests, onChanged }: { contests: AdminContest[] | null; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card labelledBy="admin-contests">
      <CardHeader>
        <Eyebrow id="admin-contests">Giải đấu</Eyebrow>
        <span className="text-xs text-muted">Người thắng ghi lúc kết thúc giải, chờ duyệt rồi mới cộng gói</span>
      </CardHeader>
      {contests === null ? (
        <p className="m-0 py-2 text-muted">Không tải được danh sách giải.</p>
      ) : contests.length === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có giải nào. Tạo giải bằng scripts/contest.py create.</p>
      ) : (
        <Table head={[["Giải"], ["Thời gian"], ["Trạng thái"], ["Người tham gia", true], ["Người thắng", true], [""]]} minWidth={640}>
          {contests.map((c) => (
            <tr key={c.code}>
              <td className={cx(TD, "font-medium")}>{c.name}</td>
              <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDate(c.start_day)} – {fmtDate(c.end_day)}</td>
              <td className={TD}><StatusBadge status={c.status} label={c.status_label} /></td>
              <td className={cx(TD, NUM)}>{fmtInt(c.entrants)}</td>
              <td className={cx(TD, NUM)}>{c.closed ? `${fmtInt(c.granted)}/${fmtInt(c.winners)} đã cộng` : "—"}</td>
              <td className={cx(TD, "text-right")}>
                <button type="button" className="text-pos underline-offset-2 hover:underline" onClick={() => setOpen(c.code)}>
                  {c.status === "review" ? "Duyệt" : "Xem"}
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {open && <ContestDialog key={open} code={open} onClose={() => setOpen(null)} onChanged={onChanged} />}
    </Card>
  );
}

type Pending = { kind: "disqualify"; row: AdminContestRow } | { kind: "reinstate"; row: AdminContestRow } | { kind: "award" };

function PrizeCell({ r }: { r: AdminContestRow }) {
  if (!r.prize) return <span className="text-muted">{r.issue ?? "—"}</span>;
  const p = r.prize;
  return (
    <div className="flex flex-col">
      <span className="font-semibold text-event">{p.label}</span>
      <span className="text-xs text-muted">{p.plan_name}, {fmtInt(p.days)} ngày</span>
      {p.granted_at
        ? <span className="text-xs text-pos">Đã cộng {fmtDateTime(p.granted_at)}{p.notified_at ? " · đã gửi email" : ""}</span>
        : r.issue && <span className="text-xs text-neg">{r.issue}</span>}
    </div>
  );
}

function OrdersPanel({ data, onClose }: { data: AdminContestOrders; onClose: () => void }) {
  return (
    <section aria-label={`Lệnh của ${data.login}`} className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold break-all">Lệnh trong tài khoản giải của {data.login}</h3>
        <button type="button" className="text-[13px] text-muted hover:text-fg" onClick={onClose}>Đóng</button>
      </div>
      <p className="m-0 text-xs text-muted">Dữ liệu riêng của người dùng: lần xem này đã ghi vào nhật ký quản trị. Tối đa {fmtInt(data.limit)} lệnh gần nhất.</p>
      {data.orders.length === 0 ? <p className="m-0 text-muted">Không có lệnh.</p> : (
        <Table head={[["Đặt lúc"], ["Phiên"], ["Mã"], ["Lệnh"], ["Giá", true], ["KL", true], ["Khớp", true], ["Trạng thái"]]} minWidth={640}>
          {data.orders.map((o) => (
            <tr key={o.id}>
              <td className={cx(TD, "font-mono whitespace-nowrap")}>{fmtDateTime(o.placed_at)}</td>
              <td className={cx(TD, "font-mono")}>{fmtDate(o.session_date)}</td>
              <td className={cx(TD, "font-mono font-semibold")}>{o.symbol}</td>
              <td className={TD}>{SIDE[o.side]} {o.kind}</td>
              <td className={cx(TD, NUM)}>{o.price == null ? o.kind : fmtPrice(o.price)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(o.quantity)}</td>
              <td className={cx(TD, NUM)}>{fmtInt(o.filled)}</td>
              <td className={TD}>{ORDER_STATUS[o.status]}</td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}

function ContestDialog({ code, onClose, onChanged }: { code: string; onClose: () => void; onChanged: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [data, setData] = useState<AdminContestReview | null>(null);
  const [orders, setOrders] = useState<AdminContestOrders | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    getAdminContest(code, ctrl.signal).then(setData).catch((err: unknown) => {
      if (!(err instanceof Error && err.name === "AbortError")) setError(errText(err));
    });
    return () => ctrl.abort();
  }, [code]);

  const editable = data != null && data.status !== "awarded" && !data.rows.some((r) => r.prize?.granted_at);
  const toGrant = data?.rows.filter((r) => r.prize && !r.prize.granted_at).length ?? 0;

  function ask(p: Pending) {
    setError(null);
    setNotice(null);
    setReason("");
    setPending(p);
  }

  async function showOrders(login: string) {
    setError(null);
    try {
      setOrders(await getAdminContestOrders(code, login));
    } catch (err) {
      setError(errText(err));
    }
  }

  async function run() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      if (pending.kind === "award") {
        const r = await awardContest(code);
        setData(r.review);
        setNotice(`Đã cộng gói cho ${fmtInt(r.granted.length)} người, gửi ${fmtInt(r.emailed)} email.`);
      } else {
        const r = await setContestDisqualified(code, pending.row.login, pending.kind === "disqualify" ? reason.trim() : "");
        setData(r.review);
        const changes = [...r.removed.map((u) => `bỏ ${u}`), ...r.added.map((u) => `thêm ${u}`)];
        const done = pending.kind === "disqualify" ? "Đã loại" : "Đã bỏ loại";
        setNotice(changes.length ? `${done}. Người thắng: ${changes.join(", ")}.` : `${done}.`);
      }
      setPending(null);
      onChanged();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const confirmText = !pending ? null
    : pending.kind === "award"
      ? `Cộng gói cho ${fmtInt(toGrant)} người thắng chưa nhận và gửi email báo giải. Không hoàn tác được: muốn thu lại thì phải trừ hạn bằng tay.`
      : pending.kind === "disqualify"
        ? `Loại ${pending.row.nickname || pending.row.login} khỏi giải thưởng (vẫn giữ hạng trên bảng).${data?.closed ? " Người thắng được chọn lại." : ""}`
        : `Bỏ loại ${pending.row.nickname || pending.row.login}?${data?.closed ? " Người thắng được chọn lại." : ""}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[960px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="m-0 text-lg font-semibold">{data?.name ?? "Giải đấu"}</h2>
        {data && <StatusBadge status={data.status} label={data.status_label} />}
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {!data && !error && <p className="m-0 text-muted" role="status">Đang tải…</p>}
        {data && (
          <>
            <p className="m-0 text-muted">
              {fmtDate(data.start_day)} – {fmtDate(data.end_day)} · {fmtInt(data.entrants)} người trên bảng phiên cuối · nhận giải cần
              ít nhất {fmtInt(data.min_active_sessions)} phiên có lệnh khớp. Giải: {data.prizes_table.map((p) => `${p.label} ${fmtInt(p.days)} ngày`).join("; ")}.
            </p>
            {!data.final_ranked ? (
              <p className="m-0 text-muted">Chưa xếp hạng phiên cuối {fmtDate(data.end_day)}.</p>
            ) : (
              <Table head={[["Hạng", true], ["Người chơi"], ["ROI", true], ["Sụt giảm", true], ["Phiên có lệnh", true], ["Giải"], [""]]} minWidth={820}>
                {data.rows.map((r) => (
                  <tr key={r.login} className={cx(r.prize && "bg-event-soft/40")}>
                    <td className={cx(TD, NUM)}>{fmtInt(r.rank)}</td>
                    <td className={TD}>
                      <div className="flex flex-col">
                        <span className="font-medium">{r.nickname || "—"}</span>
                        <span className="text-xs break-all text-muted">{r.login}</span>
                      </div>
                    </td>
                    <td className={cx(TD, NUM, r.roi_pct > 0 ? "text-pos" : r.roi_pct < 0 ? "text-neg" : "")}>{fmtPct2(r.roi_pct)}</td>
                    <td className={cx(TD, NUM)}>{fmtPct2(-r.max_drawdown_pct)}</td>
                    <td className={cx(TD, NUM)}>{fmtInt(r.active_sessions)}</td>
                    <td className={TD}><PrizeCell r={r} /></td>
                    <td className={cx(TD, "whitespace-nowrap text-right")}>
                      <div className="flex justify-end gap-3">
                        <button type="button" className="text-pos underline-offset-2 hover:underline" onClick={() => void showOrders(r.login)}>Lệnh</button>
                        {editable && (r.disqualified
                          ? <button type="button" className="text-muted hover:text-fg" onClick={() => ask({ kind: "reinstate", row: r })}>Bỏ loại</button>
                          : <button type="button" className="text-neg underline-offset-2 hover:underline" onClick={() => ask({ kind: "disqualify", row: r })}>Loại</button>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            {orders && <OrdersPanel data={orders} onClose={() => setOrders(null)} />}
            {data.status !== "awarded" && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className={cx("m-0 min-w-0 flex-[1_1_320px]", data.can_award ? "text-muted" : "text-event")}>
                  {data.can_award
                    ? `Trao thưởng cộng gói cho ${fmtInt(toGrant)} người thắng (ghi nhật ký quản trị) và gửi email báo giải.`
                    : data.award_blocker}
                </p>
                <Button disabled={!data.can_award || busy} onClick={() => ask({ kind: "award" })}>Trao thưởng</Button>
              </div>
            )}
            <CeremonyAdmin key={data.code} data={data} onData={(d) => { setData(d); onChanged(); }} />
          </>
        )}

        {confirmText && (
          <div role="alertdialog" aria-label="Xác nhận" className="flex flex-col gap-2.5 rounded-lg border border-event-dim bg-event-soft p-3">
            <p className="m-0">{confirmText}</p>
            {pending?.kind === "disqualify" && (
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">Lý do (người chơi không thấy, ghi vào nhật ký)</span>
                <input
                  value={reason}
                  maxLength={200}
                  onChange={(e) => setReason(e.target.value)}
                  className="h-11 rounded-lg border border-line-strong bg-sunken px-3 outline-none focus:border-pos"
                />
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>Hủy</Button>
              <Button disabled={busy || (pending?.kind === "disqualify" && !reason.trim())} onClick={() => void run()}>
                {busy ? "Đang làm…" : "Xác nhận"}
              </Button>
            </div>
          </div>
        )}
        {notice && <p role="status" className="m-0 font-semibold text-pos">{notice}</p>}
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}

        <div className="flex justify-end">
          <Button variant="ghost" onClick={() => ref.current?.close()}>Đóng</Button>
        </div>
      </div>
    </dialog>
  );
}
