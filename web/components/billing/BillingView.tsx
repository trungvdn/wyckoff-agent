"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { planNote } from "@/components/account/AccountView";
import { PillButton, PillLink, SettingRow, SettingsDialog, SettingsSection, StatusOk } from "@/components/settings/SettingsUi";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, cancelOrder, createOrder, getBilling, getOrder, simulatePaid } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtVnd } from "@/lib/format";
import { BILLING_CHANGED_EVENT, BILLING_HREF } from "@/lib/market";
import type { Billing, Order, OrderStatus, PlanFeature, PlanRow, Subscription, SubscriptionStatus } from "@/lib/types";
import { QrCode } from "./QrCode";

const POLL_MS = 3000;

const SUB_PILL: Record<SubscriptionStatus, { label: string; className: string }> = {
  active: { label: "Đang dùng", className: "text-pos" },
  expiring: { label: "Sắp hết hạn", className: "text-event" },
  expired: { label: "Đã hết hạn", className: "text-neg" },
  none: { label: "Chưa có gói", className: "text-muted" },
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

/** Gói hiện tại. Chưa có gói hoặc gói đã hết hạn: tên là bản Miễn phí (`freeName`), cùng tên với dòng đầu Lựa chọn gói. */
function CurrentSection({ sub, freeName, orders }: { sub: Subscription; freeName: string; orders: Order[] }) {
  const [history, setHistory] = useState(false);
  const pill = SUB_PILL[sub.status];
  const paid = sub.status === "active" || sub.status === "expiring";
  const note = sub.status === "none" ? "Chọn một gói bên dưới để mở thêm tính năng"
    : sub.status === "expired" ? `${sub.plan_name} đã hết hạn ${fmtDate(sub.end)}` : planNote(sub);
  return (
    <SettingsSection title="Gói hiện tại" hint={paid ? "Không tự động trừ tiền, bạn chủ động gia hạn." : undefined}>
      <SettingRow
        title={paid ? sub.plan_name : freeName}
        note={note}
        value={sub.status === "active" ? <StatusOk>{pill.label}</StatusOk> : <span className={pill.className}>{pill.label}</span>}
      />
      {paid && <SettingRow title="Ngày bắt đầu" value={fmtDate(sub.start)} />}
      <SettingRow title="Lịch sử thanh toán" actions={<PillButton onClick={() => setHistory(true)}>Xem lịch sử</PillButton>} />
      {history && <HistoryDialog orders={orders} onClose={() => setHistory(false)} />}
    </SettingsSection>
  );
}

export const FEATURE_LABEL: Record<PlanFeature, string> = {
  portfolio: "Danh mục, quy tắc bán, cảnh báo",
  screener: "Lọc cổ phiếu",
  exercises: "Bài tập khóa học",
  broker: "Kết nối DNSE",
  wyckoff_reading: "Kế hoạch theo từng mã, báo tin sau phiên",
};

const limitText = (n: number | null, what: string) => (n == null ? `${what} không giới hạn` : `${what} tối đa ${fmtInt(n)} mã`);

/** Một dòng quyền trên thẻ chọn gói. */
type AccessItem = { key: string; text: string; on: boolean; perk?: boolean };

/** Mở cho mọi tài khoản đã đăng nhập (docs/subscription.md#phân-quyền): chỉ ghi ở bản Miễn phí. */
const ALWAYS_ON: AccessItem[] = [
  { key: "paper", text: "Đầu tư giả lập", on: true },
  { key: "market", text: "Thị trường", on: true },
];

/** Quyền của một hạng (#36, #43): mọi tính năng mà một gói nào đó có đều được liệt kê, thiếu thì là dòng khóa.
 * Dòng có trước, dòng khóa xếp sau. `perks` (plans.yaml) là quyền lợi thêm, chỉ để hiển thị. */
function accessItems(access: PlanRow["access"], perks: string[], allFeatures: PlanFeature[]): AccessItem[] {
  const ch = access.course_chapters;
  const items: AccessItem[] = [
    { key: "ask", text: access.ask_per_day == null ? "Hỏi Agent không giới hạn" : `Hỏi Agent ${fmtInt(access.ask_per_day)} lượt/ngày`, on: true },
    { key: "analysis", text: access.analysis_max == null ? "Phân tích Wyckoff không giới hạn" : `Phân tích Wyckoff: ${fmtInt(access.analysis_max)} mã/ngày`, on: true },
    ...(ch == null
      ? [{ key: "course", text: "Toàn bộ khóa học", on: true }]
      : [
          ...(ch.length ? [{ key: "course-some", text: `Khóa học: chương ${ch.join(", ")}`, on: true }] : []),
          { key: "course", text: ch.length ? "Khóa học: các chương còn lại" : "Khóa học", on: false },
        ]),
    ...allFeatures.map((f) => ({ key: f, text: FEATURE_LABEL[f], on: access.features.includes(f) })),
    ...perks.map((text) => ({ key: `perk:${text}`, text, on: true, perk: true })),
    access.features.includes("portfolio")
      ? { key: "holdings", text: limitText(access.portfolio_max, "Nắm giữ"), on: true }
      : { key: "holdings", text: "Nắm giữ", on: false },
    { key: "watch", text: limitText(access.watchlist_max, "Theo dõi"), on: true },
  ];
  return [...items.filter((x) => x.on), ...items.filter((x) => !x.on)];
}

/** Dòng quyền: có (dấu tích) hoặc không có ở gói này (gạch ngang). */
function AccessRow({ item }: { item: AccessItem }) {
  return (
    <span
      className={cx(
        "flex items-start gap-2",
        !item.on && "text-faint line-through decoration-faint/50",
        item.on && !item.perk && "text-fg-2",
        item.perk && "-mx-1.5 rounded-md bg-event-soft px-1.5 py-0.5 font-medium text-event",
      )}
    >
      {item.on
        ? <Check aria-hidden="true" className={cx("mt-0.5 size-3.5 flex-none", item.perk ? "text-event" : "text-pos")} strokeWidth={2.5} />
        : <X aria-hidden="true" className="mt-0.5 size-3.5 flex-none text-faint/70" strokeWidth={2.5} />}
      <span>{item.on ? item.text : <><span className="sr-only">Không có: </span>{item.text}</>}</span>
    </span>
  );
}

/** Tính năng có ở ít nhất một gói hoặc bản miễn phí, theo thứ tự của FEATURE_LABEL: gói thiếu thì hiện dòng gạch ngang. */
function featuresOf(data: Billing): PlanFeature[] {
  return (Object.keys(FEATURE_LABEL) as PlanFeature[]).filter(
    (f) => data.free.access.features.includes(f) || data.plans.some((p) => p.access.features.includes(f)),
  );
}

function AccessList({ items }: { items: AccessItem[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
      {items.map((x) => <li key={x.key}><AccessRow item={x} /></li>)}
    </ul>
  );
}

function BenefitsDialog({ data, onClose }: { data: Billing; onClose: () => void }) {
  const features = featuresOf(data);
  const columns = [
    { id: "free", name: data.free.name, items: [...ALWAYS_ON, ...accessItems(data.free.access, [], features)] },
    ...data.plans.map((p) => ({ id: p.id, name: p.name, items: accessItems(p.access, p.perks, features) })),
  ];
  return (
    <SettingsDialog title="Quyền lợi từng gói" wide onClose={onClose}>
      <div className="grid gap-5 sm:grid-cols-3">
        {columns.map((c) => (
          <section key={c.id} aria-label={c.name} className="flex flex-col gap-2.5">
            <h3 className="m-0 text-sm font-semibold">{c.name}</h3>
            <AccessList items={c.items} />
          </section>
        ))}
      </div>
      <PillButton onClick={onClose} className="self-start">Đóng</PillButton>
    </SettingsDialog>
  );
}

/** Xác nhận trước khi tạo đơn: giá, hạn mới nếu mua hôm nay, quyền lợi của gói. */
function OrderDialog({ data, plan, verb, onOrder, onClose }: { data: Billing; plan: PlanRow; verb: string; onOrder: (o: Order) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sub = data.subscription;
  const renewing = sub.status === "active" || sub.status === "expiring";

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
    <SettingsDialog title={`${verb} · ${plan.name}`} onClose={onClose}>
      <KV
        rows={[
          ["Số tiền", <b key="a" className="font-semibold">{fmtVnd(plan.price)}</b>],
          ["Thời hạn", `${fmtInt(plan.days)} ngày`],
          ["Hạn mới", fmtDate(plan.new_end)],
        ]}
      />
      <p className="m-0 text-[13px] text-muted">
        {renewing ? `Cộng tiếp từ ngày hết hạn hiện tại ${fmtDate(sub.end)}.` : "Tính từ ngày thanh toán thành công."}
      </p>
      <AccessList items={accessItems(plan.access, plan.perks, featuresOf(data))} />
      <p className="m-0 text-[13px] text-muted">
        Mã QR có hiệu lực 15 phút. Tạo đơn nghĩa là bạn đồng ý{" "}
        <Link href="/dieu-khoan" target="_blank" className="text-fg underline underline-offset-4">Điều khoản sử dụng</Link>.
      </p>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <PillButton disabled={busy} onClick={onClose}>Hủy</PillButton>
        <PillButton variant="primary" disabled={busy} onClick={() => void submit()}>{busy ? "Đang tạo đơn…" : "Tạo đơn và hiện QR"}</PillButton>
      </div>
    </SettingsDialog>
  );
}

function PlansSection({ data, onOrder }: { data: Billing; onOrder: (o: Order) => void }) {
  const sub = data.subscription;
  const renewing = sub.status === "active" || sub.status === "expiring";
  const [ordering, setOrdering] = useState<PlanRow | null>(null);
  const [benefits, setBenefits] = useState(false);
  const verbOf = (p: PlanRow) => (!renewing ? "Đăng ký" : p.id === sub.plan_id ? "Gia hạn" : "Đổi gói");
  return (
    <SettingsSection title="Lựa chọn gói" id="chon-goi" hint="Giá đã gồm thuế.">
      <SettingRow title={data.free.name} note="Dùng trọn đời, không cần thẻ" value={fmtVnd(0)} />
      {data.plans.map((p) => (
        <SettingRow
          key={p.id}
          title={`${p.name} · ${fmtVnd(p.price)}`}
          note={[
            `${fmtInt(p.days)} ngày`,
            p.days > 1 && `khoảng ${fmtVnd(p.per_day)}/ngày`,
            p.savings_pct != null && `tiết kiệm ${fmtInt(p.savings_pct)}%`,
          ].filter(Boolean).join(" · ")}
          actions={<PillButton aria-label={`${verbOf(p)}: ${p.name}`} onClick={() => setOrdering(p)}>{verbOf(p)}</PillButton>}
        />
      ))}
      <SettingRow title="Quyền lợi từng gói" actions={<PillButton onClick={() => setBenefits(true)}>So sánh</PillButton>} />
      {ordering && <OrderDialog data={data} plan={ordering} verb={verbOf(ordering)} onOrder={onOrder} onClose={() => setOrdering(null)} />}
      {benefits && <BenefitsDialog data={data} onClose={() => setBenefits(false)} />}
    </SettingsSection>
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
    <Card labelledBy="sub-pay" className="rounded-[15px]">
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
            <PillButton variant="ghost" disabled={busy} onClick={() => void act(() => cancelOrder(order.id))}>Hủy đơn</PillButton>
            {canSimulate && (
              <PillButton variant="ghost" disabled={busy} onClick={() => void act(() => simulatePaid(order.id))}>
                Giả lập đã thanh toán
              </PillButton>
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
    <Card labelledBy="sub-paid" className="rounded-[15px]">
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
            <Link href={invoiceHref(order.invoice_id)} className="inline-flex h-[34px] items-center rounded-full bg-fg px-3.5 text-[13px] font-medium text-bg hover:bg-fg-2">
              Xem phiếu thu
            </Link>
          )}
          <PillButton variant="ghost" onClick={onBack}>Về trang gói</PillButton>
        </div>
      </div>
    </Card>
  );
}

function HistoryDialog({ orders, onClose }: { orders: Order[]; onClose: () => void }) {
  return (
    <SettingsDialog title="Lịch sử thanh toán" wide onClose={onClose}>
      {orders.length === 0 ? (
        <p className="m-0 text-muted">Chưa có đơn nào. Đơn và phiếu thu sẽ hiện ở đây sau khi bạn đăng ký gói.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-[1_1_200px]">
                <p className="m-0">{o.plan_name} · {fmtVnd(o.amount)}</p>
                <p className="m-0 mt-[3px] text-[13px] text-muted">{fmtDateTime(o.created)} · {o.display_code}</p>
              </div>
              <div className="ml-auto flex items-center gap-2.5">
                <Tag status={o.status} />
                {o.invoice_id != null && <PillLink href={invoiceHref(o.invoice_id)} label={`Xem phiếu thu đơn ${o.display_code}`}>Phiếu thu</PillLink>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <PillButton onClick={onClose} className="self-start">Đóng</PillButton>
    </SettingsDialog>
  );
}

/** Nhãn cổng giả lập; tiêu đề trang do khung Cài đặt vẽ. */
export function SandboxNote({ sandbox }: { sandbox: boolean }) {
  if (!sandbox) return null;
  return <p title="WYCKOFF_PAYMENT_GATEWAY=sandbox" className="m-0 mt-1 text-[13px] text-event">Chế độ thử: không trừ tiền thật</p>;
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
      <SandboxNote sandbox={data.sandbox} />
      {notice && <p role="status" className="m-0 mt-3 text-event">{notice}</p>}
      {pending ? (
        <div className="mt-6"><PendingCard order={pending} sandbox={data.sandbox} canSimulate={data.can_simulate} onDone={finished} /></div>
      ) : paid ? (
        <div className="mt-6"><PaidCard order={paid.order} previousEnd={paid.previousEnd} newEnd={paidEnd} onBack={() => setPaid(null)} /></div>
      ) : (
        <>
          <CurrentSection sub={sub} freeName={data.free.name} orders={data.orders} />
          <PlansSection key={sub.end ?? "none"} data={data} onOrder={(o) => { setNotice(null); setPending(o); void reload(); }} />
        </>
      )}
    </>
  );
}
