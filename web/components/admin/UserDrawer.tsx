"use client";

// Ngăn chi tiết một tài khoản: gói, hạn mức hỏi Agent, kỳ hạn, đơn; gia hạn bằng tay và khóa, mở khóa. Gia hạn xem trước hạn mới
// rồi bấm nút Xác nhận; khóa, mở khóa qua hộp xác nhận. API ghi mọi thao tác vào nhật ký.
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { grantEnd, initials, parseDays } from "@/lib/admin";
import { getAdminUser, grantPlan, setAccountLocked } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtUsd, fmtVnd } from "@/lib/format";
import type { AdminUser, AdminUserDetail, AskQuotaPart, OrderStatus } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { ACCOUNT_STATUS, planEnd, planName } from "./labels";
import { Avatar, Btn, Chips, Dot, errText, INPUT, KeyValue, LoadError, Meter, RowsSkeleton } from "./ui";

const SOURCE: Record<string, string> = { manual: "Cộng tay", payment: "Thanh toán", order: "Thanh toán", guest: "Khách mời", contest: "Giải đấu" };
const ORDER: Record<OrderStatus, string> = { pending: "Chờ thanh toán", paid: "Đã thanh toán", expired: "Hết hạn", canceled: "Đã hủy", failed: "Lỗi" };

function Quota({ label, part }: { label: string; part: AskQuotaPart }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span>{fmtInt(part.used)}{part.limit != null && ` / ${fmtInt(part.limit)}`} lượt</span>
      </div>
      <Meter pct={part.limit ? (part.used / part.limit) * 100 : 0} />
    </div>
  );
}

function Pair({ title, sub, right, rightSub }: { title: string; sub: string; right: string; rightSub?: string }) {
  return (
    <li className="flex justify-between gap-4 border-b border-line py-[9px] last:border-b-0">
      <span className="min-w-0 wrap-anywhere">{title}<span className="block text-xs text-muted">{sub}</span></span>
      <span className="flex-none text-right">{right}{rightSub && <span className="block text-xs text-muted">{rightSub}</span>}</span>
    </li>
  );
}

export function UserDrawer({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { data, self, refresh, confirm } = useAdmin();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [version, setVersion] = useState(0); // tăng sau mỗi thao tác để tải lại chi tiết
  const [form, setForm] = useState(false);
  const first = data.plans.find((p) => p.id === "month") ?? data.plans[0];
  const [planId, setPlanId] = useState(first?.id ?? "");
  const [days, setDays] = useState(String(first?.days ?? 30));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    getAdminUser(user.login, ctrl.signal).then((d) => { setDetail(d); setFailed(null); }).catch((err: unknown) => {
      if (!ctrl.signal.aborted) setFailed(errText(err));
    });
    return () => ctrl.abort();
  }, [user.login, version]);

  const n = parseDays(days);
  const end = detail ? detail.subscription.end : user.plan.end;
  const next = n == null ? null : grantEnd(end, data.today, n);
  const locked = user.status === "locked";

  function changed(text: string) {
    setNotice(text);
    setError(null);
    setVersion((v) => v + 1);
    refresh();
  }

  async function grant() {
    if (n == null || !planId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await grantPlan(user.login, planId, n);
      setForm(false);
      changed(`Đã gia hạn tới ${fmtDate(r.subscription.end)}.`);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const askLock = () => confirm({
    title: `${locked ? "Mở khóa" : "Khóa"} ${user.login}?`,
    body: locked ? "Người này đăng nhập lại được bình thường." : "Người này bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.",
    action: locked ? "Mở khóa" : "Khóa tài khoản",
    danger: !locked,
    run: async () => {
      await setAccountLocked(user.login, !locked);
      changed(locked ? "Đã mở khóa tài khoản." : "Đã khóa tài khoản và đăng xuất mọi phiên.");
    },
  });

  const status = ACCOUNT_STATUS[user.status];
  return (
    <dialog
      ref={ref} aria-labelledby={id} onClose={onClose}
      onMouseDown={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className="m-0 ml-auto h-dvh max-h-none w-[500px] max-w-full border-0 border-l border-line-strong bg-surface p-0 text-sm text-fg tabular-nums shadow-2xl backdrop:bg-black/60"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3.5 border-b border-line px-6 py-5 max-[820px]:px-4">
          <Avatar large text={initials(user.login)} />
          <div className="min-w-0 flex-1">
            <h2 id={id} className="m-0 text-base font-semibold wrap-anywhere">{user.login}</h2>
            <Dot tone={status.tone}>{status.label}</Dot>
          </div>
          <button
            type="button" aria-label="Đóng" onClick={() => ref.current?.close()}
            className="grid size-10 flex-none cursor-pointer place-items-center rounded-lg border border-line-strong text-muted transition-colors hover:border-muted hover:text-fg max-[820px]:size-11"
          >
            <X aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5 max-[820px]:px-4">
          <dl className="m-0">
            <KeyValue k="Gói">{planName(user)}</KeyValue>
            <KeyValue k="Hạn dùng">{planEnd(user)}</KeyValue>
            <KeyValue k="Đã trả">{fmtVnd(user.paid_total)}{user.sandbox_total > 0 && <span className="block text-xs font-normal text-muted">Thử {fmtVnd(user.sandbox_total)}</span>}</KeyValue>
            <KeyValue k="Chi phí LLM 30 ngày">{fmtUsd(user.cost_30d_usd)}</KeyValue>
            <KeyValue k="Đăng ký">{fmtDate(user.created)}</KeyValue>
            <KeyValue k="Đăng nhập gần nhất">{fmtDateTime(user.last_login)}</KeyValue>
          </dl>
          {detail ? (
            <>
              <section className="flex flex-col gap-2.5">
                <h3 className="m-0 text-[13px] font-semibold">Hạn mức hỏi Agent</h3>
                {detail.quota.unlimited ? <p className="m-0 text-[13px] text-muted">Không giới hạn.</p> : (
                  <><Quota label="Hôm nay" part={detail.quota.day} /><Quota label="Tháng này" part={detail.quota.month} /></>
                )}
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="m-0 text-[13px] font-semibold">Kỳ hạn</h3>
                {detail.periods.length === 0 ? <p className="m-0 text-[13px] text-muted">Chưa có kỳ hạn nào. Gia hạn bằng tay ở nút bên dưới.</p> : (
                  <ul className="m-0 list-none p-0">
                    {detail.periods.map((p) => <Pair key={p.id} title={p.plan_name} sub={SOURCE[p.source] ?? p.source} right={`${fmtDate(p.start)} – ${fmtDate(p.end)}`} />)}
                  </ul>
                )}
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="m-0 text-[13px] font-semibold">Đơn</h3>
                {detail.orders.length === 0 ? <p className="m-0 text-[13px] text-muted">Chưa có đơn nào.</p> : (
                  <ul className="m-0 list-none p-0">
                    {detail.orders.map((o) => (
                      <Pair key={o.id} title={o.display_code} sub={`${fmtDateTime(o.created)}, ${o.plan_name}`} right={fmtVnd(o.amount)}
                        rightSub={`${ORDER[o.status] ?? o.status}${o.gateway === "sandbox" ? " (thử)" : ""}`} />
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : failed ? <LoadError message={failed} onRetry={() => { setFailed(null); setVersion((v) => v + 1); }} /> : <RowsSkeleton rows={8} />}
        </div>

        <div className="flex flex-col gap-3.5 border-t border-line bg-sunken px-6 py-4 max-[820px]:px-4">
          {form && (
            <>
              <div className="flex flex-wrap items-end gap-2.5">
                <div className="flex flex-col gap-[5px]">
                  <span className="text-xs text-muted">Gói</span>
                  <Chips
                    label="Gói cộng thêm" value={planId} options={data.plans.map((p) => ({ id: p.id, label: p.name }))}
                    onChange={(v) => { setPlanId(v); setDays(String(data.plans.find((p) => p.id === v)?.days ?? days)); }}
                  />
                </div>
                <label className="flex flex-col gap-[5px]">
                  <span className="text-xs text-muted">Số ngày (1 đến 3.650)</span>
                  <input inputMode="numeric" value={days} aria-invalid={n == null} aria-describedby={`${id}p`} onChange={(e) => setDays(e.target.value)} className={cx(INPUT, "w-[130px]")} />
                </label>
              </div>
              <p id={`${id}p`} role="status" className={cx("m-0 text-[13px]", !next && "text-neg")}>
                {next
                  ? `Hạn mới: ${fmtDate(next.end)}${next.continues ? `, nối tiếp hạn hiện tại ${fmtDate(end)}.` : ", tính từ hôm nay."} Không tạo đơn hay phiếu thu.`
                  : "Số ngày là số nguyên từ 1 đến 3.650."}
              </p>
            </>
          )}
          {notice && <p role="status" className="m-0 font-medium text-pos">{notice}</p>}
          {error && <p role="alert" className="m-0 text-neg">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {form ? (
              <>
                <Btn kind="primary" disabled={busy || n == null || !detail} onClick={() => void grant()}>
                  {busy ? "Đang cộng…" : n == null ? "Xác nhận cộng" : `Xác nhận cộng ${fmtInt(n)} ngày`}
                </Btn>
                <Btn disabled={busy} onClick={() => setForm(false)}>Hủy</Btn>
              </>
            ) : (
              <Btn kind="primary" disabled={!first} onClick={() => { setNotice(null); setError(null); setForm(true); }}>Gia hạn</Btn>
            )}
            {user.role !== "admin" && user.login !== self && (
              <Btn kind={locked ? "ghost" : "quiet"} className="ml-auto" disabled={busy} onClick={askLock}>{locked ? "Mở khóa" : "Khóa tài khoản"}</Btn>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
