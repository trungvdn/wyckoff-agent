"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, cancelOrder, createOrder, getBilling, getOrder, simulatePaid } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtVnd } from "@/lib/format";
import { BILLING_CHANGED_EVENT, BILLING_HREF } from "@/lib/market";
import type { Billing, Order, OrderStatus, PlanFeature, PlanRow, Subscription, SubscriptionStatus } from "@/lib/types";
import { QrCode } from "./QrCode";

const POLL_MS = 3000;

const SUB_PILL: Record<SubscriptionStatus, { label: string; className: string }> = {
  active: { label: "Đang dùng", className: "bg-pos-soft text-pos-hover" },
  expiring: { label: "Sắp hết hạn", className: "bg-event-soft text-event" },
  expired: { label: "Đã hết hạn", className: "bg-neg-soft text-neg" },
  none: { label: "Chưa có gói", className: "bg-raised text-muted" },
};

const ORDER_TAG: Record<OrderStatus, { label: string; className: string }> = {
  paid: { label: "Đã thanh toán", className: "bg-pos-soft text-pos-hover" },
  pending: { label: "Chờ thanh toán", className: "bg-event-soft text-event" },
  expired: { label: "Hết hạn QR", className: "bg-raised text-muted" },
  canceled: { label: "Đã hủy", className: "bg-raised text-muted" },
  failed: { label: "Thất bại", className: "bg-neg-soft text-neg" },
};

const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");
const notifyChanged = () => window.dispatchEvent(new Event(BILLING_CHANGED_EVENT));
export const invoiceHref = (id: number) => `${BILLING_HREF}/hoa-don/${id}`;

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold", className)}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function Tag({ status }: { status: OrderStatus }) {
  const t = ORDER_TAG[status];
  return <span className={cx("inline-block rounded-md px-2 py-px text-xs font-semibold whitespace-nowrap", t.className)}>{t.label}</span>;
}

function KV({ rows, className }: { rows: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cx("m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="m-0 min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function CurrentCard({ sub }: { sub: Subscription }) {
  const pill = SUB_PILL[sub.status];
  if (sub.status === "none") {
    return (
      <Card labelledBy="sub-current">
        <CardHeader><Eyebrow id="sub-current">Gói hiện tại</Eyebrow><Pill className={pill.className}>{pill.label}</Pill></CardHeader>
        <p className="m-0 text-fg-2">Tài khoản chưa đăng ký gói nào. Chọn một gói bên dưới để bắt đầu.</p>
      </Card>
    );
  }
  const tone = sub.status === "active" ? "bg-pos" : sub.status === "expiring" ? "bg-event" : "bg-neg";
  const pct = sub.total_days > 0 ? Math.max(sub.days_left > 0 ? 4 : 0, Math.round((sub.days_left / sub.total_days) * 100)) : 0;
  return (
    <Card labelledBy="sub-current">
      <CardHeader><Eyebrow id="sub-current">Gói hiện tại</Eyebrow><Pill className={pill.className}>{pill.label}</Pill></CardHeader>
      <div className="grid items-center gap-6 sm:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="m-0 mt-1 text-xl font-semibold">{sub.plan_name}</p>
          <KV
            className="mt-2"
            rows={[
              ["Bắt đầu", <span key="s" className="font-mono">{fmtDate(sub.start)}</span>],
              ["Hết hạn", <span key="e" className="font-mono">{fmtDate(sub.end)} · 23:59</span>],
              ["Gia hạn", "Không tự động trừ tiền, bạn chủ động gia hạn"],
            ]}
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="m-0 font-mono text-[40px] leading-none font-semibold tabular-nums">
            {fmtInt(sub.days_left)}
            <span className="ml-1.5 font-sans text-sm font-normal text-muted">{sub.status === "expired" ? "ngày còn lại · đã hết hạn" : "ngày còn lại"}</span>
          </p>
          <div
            role="progressbar"
            aria-label="Thời gian còn lại"
            aria-valuemin={0}
            aria-valuemax={sub.total_days}
            aria-valuenow={sub.days_left}
            className="h-2 overflow-hidden rounded-full bg-raised"
          >
            <span className={cx("block h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
          </div>
          <div className="flex justify-between font-mono text-xs text-faint">
            <span>{fmtDate(sub.start)}</span>
            <span>{fmtDate(sub.end)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export const FEATURE_LABEL: Record<PlanFeature, string> = {
  portfolio: "Danh mục, quy tắc bán, cảnh báo",
  screener: "Lọc cổ phiếu",
  exercises: "Bài tập khóa học",
  broker: "Kết nối DNSE",
};

const limitText = (n: number | null, what: string) => (n == null ? `${what} không giới hạn` : `${what} tối đa ${fmtInt(n)} mã`);

/** Quyền của một gói (#36): lượt hỏi Agent, chương khóa học, tính năng, số mã Nắm giữ và Theo dõi (#43). Trong nút nên chỉ dùng span. */
function PlanAccess({ access }: { access: PlanRow["access"] }) {
  const items = [
    access.ask_per_day == null ? "Hỏi Agent không giới hạn" : `Hỏi Agent ${fmtInt(access.ask_per_day)} lượt/ngày`,
    access.course_chapters == null ? "Toàn bộ khóa học"
      : access.course_chapters.length ? `Khóa học: chương ${access.course_chapters.join(", ")}` : "Chưa mở khóa học",
    ...access.features.map((f) => FEATURE_LABEL[f]),
    limitText(access.portfolio_max, "Nắm giữ"),
    limitText(access.watchlist_max, "Theo dõi"),
  ];
  return (
    <span className="flex flex-col gap-1 border-t border-line pt-2.5 text-[13px] text-fg-2">
      {items.map((x) => (
        <span key={x} className="flex gap-2"><span aria-hidden="true" className="text-pos">✓</span>{x}</span>
      ))}
    </span>
  );
}

function PlansCard({ data, onOrder }: { data: Billing; onOrder: (o: Order) => void }) {
  const sub = data.subscription;
  const renewing = sub.status === "active" || sub.status === "expiring";
  const [selected, setSelected] = useState(() => data.plans.find((p) => p.id === sub.plan_id)?.id ?? data.plans.find((p) => p.days >= 30)?.id ?? data.plans[0]?.id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = data.plans.find((p) => p.id === selected) ?? data.plans[0];
  if (!plan) return null;
  const verb = renewing ? "Gia hạn" : "Đăng ký";

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      onOrder(await createOrder(plan.id));
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  }

  return (
    <Card labelledBy="sub-plans" id="chon-goi">
      <CardHeader>
        <Eyebrow id="sub-plans">{renewing ? "Gia hạn" : "Chọn gói"}</Eyebrow>
        <span className="text-xs text-faint">Giá đã gồm thuế</span>
      </CardHeader>
      <div role="radiogroup" aria-label="Gói" className="grid gap-3 sm:grid-cols-3">
        {data.plans.map((p) => {
          const on = p.id === plan.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { setSelected(p.id); setConfirming(false); }}
              className={cx(
                "relative flex cursor-pointer flex-col gap-2.5 rounded-xl border p-[18px] text-left text-fg transition-colors",
                on ? "border-pos bg-pos-soft" : "border-line bg-sunken hover:border-line-strong",
              )}
            >
              {p.savings_pct != null && (
                <span className="absolute -top-2.5 right-3.5 rounded-full bg-event px-2 py-px text-2xs font-bold text-bg">Tiết kiệm {p.savings_pct}%</span>
              )}
              <span className="flex items-center justify-between text-[15px] font-semibold">
                {p.name}
                <span aria-hidden="true" className={cx("size-[18px] flex-none rounded-full border-2", on ? "border-[5px] border-pos" : "border-line-strong")} />
              </span>
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {fmtVnd(p.price)}
                <span className="font-sans text-[13px] font-normal text-muted"> / {fmtInt(p.days)} ngày</span>
              </span>
              <span className="text-[13px] text-muted">{p.days === 1 ? "Dùng 1 ngày" : `≈ ${fmtVnd(p.per_day)}/ngày`}</span>
              <PlanAccess access={p.access} />
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-3.5">
        <p className="m-0 text-fg-2">
          {verb} <b className="text-fg">{plan.name}</b> · hạn mới: <b className="font-mono text-fg">{fmtDate(plan.new_end)}</b>
          <br />
          <span className="text-xs text-faint">
            {renewing ? <>Cộng tiếp từ ngày hết hạn hiện tại <span className="font-mono">{fmtDate(sub.end)}</span></> : "Tính từ ngày thanh toán thành công"}
          </span>
        </p>
        {!confirming && <Button onClick={() => setConfirming(true)}>{verb} · {fmtVnd(plan.price)}</Button>}
      </div>
      {confirming && (
        <div role="group" aria-labelledby="order-confirm" className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line-strong bg-raised px-3.5 py-3">
          <p id="order-confirm" className="m-0 min-w-[220px] flex-1">
            Tạo đơn <b>{plan.name}</b>, số tiền <b className="font-mono">{fmtVnd(plan.price)}</b>? Mã QR có hiệu lực 15 phút.
            {" "}Tạo đơn nghĩa là bạn đồng ý <Link href="/dieu-khoan" target="_blank" className="text-pos hover:underline">Điều khoản sử dụng</Link>.
          </p>
          <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Hủy</Button>
          <Button disabled={busy} onClick={() => void submit()} autoFocus>
            {busy ? "Đang tạo đơn…" : "Tạo đơn và hiện QR"}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </Card>
  );
}

function useCountdown(expires: string): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((Date.parse(expires) - now) / 1000));
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

function PendingCard({ order, sandbox, canSimulate, onDone }: { order: Order; sandbox: boolean; canSimulate: boolean; onDone: (o: Order) => void }) {
  const left = useCountdown(order.expires);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hỏi trạng thái đơn định kỳ: cổng báo đã nhận tiền thì đơn chuyển sang paid
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setInterval(() => {
      getOrder(order.id, ctrl.signal).then((o) => { if (o.status !== "pending") onDone(o); }).catch(() => {});
    }, POLL_MS);
    return () => { clearInterval(t); ctrl.abort(); };
  }, [order.id, onDone]);

  async function act(fn: () => Promise<Order>) {
    setBusy(true);
    setError(null);
    try {
      onDone(await fn());
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  }

  function copy() {
    navigator.clipboard?.writeText(order.transfer_note)
      .then(() => setCopied("Đã chép"))
      .catch(() => setCopied("Chọn và chép tay"));
  }

  return (
    <Card labelledBy="sub-pay">
      <CardHeader>
        <Eyebrow id="sub-pay">Thanh toán đơn {order.display_code}</Eyebrow>
        <Tag status="pending" />
      </CardHeader>
      <div className="grid items-start gap-7 sm:grid-cols-[auto_1fr]">
        <div className="flex w-[232px] max-w-full flex-col items-center gap-2 justify-self-center rounded-xl bg-fg p-3.5">
          {order.qr
            ? <QrCode value={order.qr} label={`Mã VietQR thanh toán ${fmtVnd(order.amount)}`} className="block size-[204px] max-w-full" />
            : <p className="m-0 py-20 text-center text-bg">Cổng không trả mã QR</p>}
          <span className="text-xs font-semibold text-bg">{sandbox ? "VietQR · chế độ thử" : "VietQR"}</span>
        </div>
        <div className="flex min-w-0 flex-col gap-3.5">
          <KV
            rows={[
              ["Gói", `${order.plan_name} · ${fmtInt(order.days)} ngày`],
              ["Số tiền", <span key="a" className="font-mono text-lg font-semibold">{fmtVnd(order.amount)}</span>],
              ["Nội dung CK", (
                <span key="n" className="flex flex-wrap items-center gap-2">
                  <code className="rounded-md border border-line bg-sunken px-2 py-0.5 font-mono select-all">{order.transfer_note}</code>
                  <button type="button" onClick={copy} className="cursor-pointer border-0 bg-transparent p-1 text-[13px] text-pos hover:text-pos-hover">
                    {copied ?? "Sao chép"}
                  </button>
                </span>
              )],
              ["QR còn hiệu lực", <span key="c" className="font-mono">{left}</span>],
            ]}
          />
          <ol className="m-0 grid gap-1 pl-5 text-fg-2">
            <li>Mở ứng dụng ngân hàng, chọn quét QR.</li>
            <li>Giữ nguyên số tiền và nội dung chuyển khoản.</li>
            <li>Trang tự cập nhật khi nhận được tiền, không cần tải lại.</li>
          </ol>
          {order.checkout_url && (
            <a href={order.checkout_url} target="_blank" rel="noopener noreferrer" className="text-pos hover:text-pos-hover">Mở trang thanh toán của cổng</a>
          )}
          <p role="status" className="m-0 flex items-center gap-2.5 font-semibold text-event">
            <span aria-hidden="true" className="size-2 rounded-full bg-event motion-safe:animate-blink" />
            Đang chờ xác nhận từ cổng thanh toán…
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => void act(() => cancelOrder(order.id))}>Hủy đơn</Button>
            {canSimulate && (
              <Button variant="ghost" disabled={busy} onClick={() => void act(() => simulatePaid(order.id))}>
                Giả lập đã thanh toán
              </Button>
            )}
          </div>
          {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        </div>
      </div>
    </Card>
  );
}

function PaidCard({ order, previousEnd, newEnd, onBack }: { order: Order; previousEnd: string | null; newEnd: string | null; onBack: () => void }) {
  return (
    <Card labelledBy="sub-paid">
      <div className="flex flex-col items-start gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-pos-soft text-pos">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
        </span>
        <h2 id="sub-paid" className="m-0 text-lg font-semibold">{previousEnd ? "Đã gia hạn" : "Đã đăng ký"} {order.plan_name}</h2>
        <KV
          rows={[
            ["Đã nhận", <span key="r" className="font-mono">{fmtVnd(order.amount)} · {fmtDateTime(order.paid_at)}</span>],
            ["Hạn mới", <span key="e" className="font-mono">{fmtDate(newEnd)}{previousEnd && ` (trước đó ${fmtDate(previousEnd)})`}</span>],
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {order.invoice_id != null && (
            <Link href={invoiceHref(order.invoice_id)} className="flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos hover:bg-pos-hover">
              Xem phiếu thu
            </Link>
          )}
          <Button variant="ghost" onClick={onBack}>Về trang gói</Button>
        </div>
      </div>
    </Card>
  );
}

function HistoryCard({ orders }: { orders: Order[] }) {
  return (
    <Card labelledBy="sub-history">
      <CardHeader><Eyebrow id="sub-history">Lịch sử đơn và phiếu thu</Eyebrow></CardHeader>
      {orders.length === 0 ? (
        <p className="m-0 py-2 text-muted">Chưa có đơn nào.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="text-left text-xs font-semibold text-muted">
                <th className="border-b border-line px-3 py-2 font-semibold whitespace-nowrap">Thời gian</th>
                <th className="border-b border-line px-3 py-2 font-semibold">Mã đơn</th>
                <th className="border-b border-line px-3 py-2 font-semibold">Gói</th>
                <th className="border-b border-line px-3 py-2 text-right font-semibold">Số tiền</th>
                <th className="border-b border-line px-3 py-2 font-semibold">Trạng thái</th>
                <th className="border-b border-line px-3 py-2 font-semibold">Phiếu thu</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="[&:last-child>td]:border-b-0">
                  <td className="border-b border-line px-3 py-2.5 font-mono whitespace-nowrap">{fmtDateTime(o.created)}</td>
                  <td className="border-b border-line px-3 py-2.5 font-mono whitespace-nowrap">{o.display_code}</td>
                  <td className="border-b border-line px-3 py-2.5 whitespace-nowrap">{o.plan_name}</td>
                  <td className="border-b border-line px-3 py-2.5 text-right font-mono whitespace-nowrap">{fmtVnd(o.amount)}</td>
                  <td className="border-b border-line px-3 py-2.5"><Tag status={o.status} /></td>
                  <td className="border-b border-line px-3 py-2.5">
                    {o.invoice_id != null ? <Link href={invoiceHref(o.invoice_id)} className="font-mono text-pos hover:underline">Xem</Link> : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function BillingTitle({ sandbox }: { sandbox: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="m-0 text-lg font-semibold">Gói dịch vụ</h1>
        <p className="m-0 mt-0.5 text-muted">Hạn dùng, gia hạn và phiếu thu của tài khoản.</p>
      </div>
      {sandbox && (
        <span title="WYCKOFF_PAYMENT_GATEWAY=sandbox" className="inline-flex h-7 items-center rounded-full border border-dashed border-event-dim px-2.5 text-xs font-semibold text-event">
          Chế độ thử: không trừ tiền thật
        </span>
      )}
    </div>
  );
}

/** /goi-dang-ky: gói hiện tại, chọn gói và gia hạn, thanh toán qua mã QR, lịch sử đơn. Mọi con số do API tính. */
export function BillingView({ data: initial }: { data: Billing }) {
  const [data, setData] = useState(initial);
  const [pending, setPending] = useState<Order | null>(() => initial.orders.find((o) => o.status === "pending") ?? null);
  const [paid, setPaid] = useState<{ order: Order; previousEnd: string | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sub = data.subscription;

  const reload = useCallback(async () => {
    try {
      setData(await getBilling());
    } catch { /* giữ dữ liệu cũ, lần sau tải lại */ }
  }, []);

  const finished = useCallback((o: Order) => {
    setPending(null);
    if (o.status === "paid") {
      const previous = data.subscription.status === "active" || data.subscription.status === "expiring" ? data.subscription.end : null;
      setPaid({ order: o, previousEnd: previous });
      notifyChanged();
    } else if (o.status === "pending") {
      setPending(o);
    } else {
      setNotice(o.status === "expired" ? "Mã QR đã hết hạn. Tạo đơn mới nếu bạn vẫn muốn thanh toán." : null);
    }
    void reload();
  }, [data.subscription, reload]);

  // Ngay sau khi trả tiền, dữ liệu gói còn là bản cũ cho tới khi tải lại xong: chưa hiện hạn mới
  const paidEnd = paid && sub.status !== "none" && sub.end !== paid.previousEnd ? sub.end : null;

  return (
    <>
      <BillingTitle sandbox={data.sandbox} />
      <main className="flex flex-col gap-4 sm:gap-5">
        {pending ? (
          <PendingCard order={pending} sandbox={data.sandbox} canSimulate={data.can_simulate} onDone={finished} />
        ) : paid ? (
          <PaidCard order={paid.order} previousEnd={paid.previousEnd} newEnd={paidEnd} onBack={() => setPaid(null)} />
        ) : (
          <>
            {(sub.status === "expiring" || sub.status === "expired") && (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-event-dim bg-event-soft px-[18px] py-3.5">
                <p className="m-0 min-w-[220px] flex-1">
                  {sub.status === "expiring"
                    ? <><b className="text-event">{sub.plan_name} còn {fmtInt(sub.days_left)} ngày</b>, hết hạn {fmtDate(sub.end)}. Gia hạn bây giờ thì thời gian mới được cộng tiếp từ ngày hết hạn, không mất ngày nào.</>
                    : <><b className="text-event">{sub.plan_name} đã hết hạn</b> ngày {fmtDate(sub.end)}. Gia hạn thì thời gian mới tính từ ngày thanh toán.</>}
                </p>
                <a href="#chon-goi" className="flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos hover:bg-pos-hover">Gia hạn</a>
              </div>
            )}
            {notice && <p role="status" className="m-0 text-event">{notice}</p>}
            <CurrentCard sub={sub} />
            <PlansCard key={sub.end ?? "none"} data={data} onOrder={(o) => { setNotice(null); setPending(o); void reload(); }} />
          </>
        )}
        <HistoryCard orders={data.orders} />
      </main>
    </>
  );
}
