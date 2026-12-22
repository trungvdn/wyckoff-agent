"use client";

import { ArrowRight, Check, Lock, X } from "lucide-react";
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

/** Gói hiện tại. Chưa có gói hoặc gói đã hết hạn: tên là bản Miễn phí (`freeName`), cùng tên với cột đầu bảng chọn gói. */
function CurrentCard({ sub, freeName }: { sub: Subscription; freeName: string }) {
  const pill = SUB_PILL[sub.status];
  if (sub.status === "none") {
    return (
      <Card labelledBy="sub-current">
        <CardHeader><Eyebrow id="sub-current">Gói hiện tại</Eyebrow><Pill className={pill.className}>{pill.label}</Pill></CardHeader>
        <p className="m-0 mt-1 text-xl font-semibold">{freeName}</p>
        <p className="m-0 text-fg-2">Tài khoản đang dùng bản {freeName.toLowerCase()}. Chọn một gói trả phí bên dưới để mở thêm tính năng.</p>
      </Card>
    );
  }
  const expired = sub.status === "expired";
  const tone = sub.status === "active" ? "bg-pos" : sub.status === "expiring" ? "bg-event" : "bg-neg";
  const pct = sub.total_days > 0 ? Math.max(sub.days_left > 0 ? 4 : 0, Math.round((sub.days_left / sub.total_days) * 100)) : 0;
  // Hết hạn, sắp hết hạn: viền và nền ngả màu cảnh báo nhẹ thay cho banner riêng
  const alert = sub.status === "expired"
    ? "border-neg/30 bg-linear-to-br from-neg/[0.07] via-surface to-surface"
    : sub.status === "expiring" ? "border-event/30 bg-linear-to-br from-event/[0.06] via-surface to-surface" : undefined;
  return (
    <Card labelledBy="sub-current" className={alert}>
      <CardHeader><Eyebrow id="sub-current">Gói hiện tại</Eyebrow><Pill className={pill.className}>{pill.label}</Pill></CardHeader>
      <div className="grid items-center gap-6 sm:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="m-0 mt-1 text-xl font-semibold">{expired ? freeName : sub.plan_name}</p>
          <KV
            className="mt-2"
            rows={[
              ...(expired ? [["Gói trước", sub.plan_name] as [string, React.ReactNode]] : []),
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
  wyckoff_reading: "Hồ sơ Wyckoff đủ sáu bước",
};

const limitText = (n: number | null, what: string) => (n == null ? `${what} không giới hạn` : `${what} tối đa ${fmtInt(n)} mã`);

/** Một dòng quyền trên thẻ chọn gói. `key` giống nhau giữa các gói để tìm gói mở được dòng đang khóa. */
type AccessItem = { key: string; text: string; on: boolean; perk?: boolean };

/** Mở cho mọi tài khoản đã đăng nhập (docs/subscription.md#phân-quyền): chỉ ghi ở thẻ Miễn phí. */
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

/** Dòng quyền dạng span (dùng được trong nút chọn gói). */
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

/** Dòng khóa ở thẻ Miễn phí: rê chuột (hoặc focus) thì ✕ đổi thành ổ khóa, chữ sáng lên và hiện tên gói mở được;
 * bấm thì chọn gói đó ở thanh thanh toán. */
function LockedRow({ item, plan, onPick }: { item: AccessItem; plan: PlanRow; onPick: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(plan.id)}
      aria-label={`${item.text}: chưa có ở bản miễn phí. Chọn ${plan.name}`}
      className="group/lock -mx-1.5 flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-1.5 py-0.5 text-left text-[13px] text-faint transition-colors duration-200 hover:bg-raised hover:text-fg-2 focus-visible:bg-raised focus-visible:text-fg-2 focus-visible:outline-none"
    >
      <span aria-hidden="true" className="relative size-3.5 flex-none">
        <X
          strokeWidth={2.5}
          className="absolute inset-0 size-3.5 text-faint/70 transition-all duration-200 group-hover/lock:scale-50 group-hover/lock:opacity-0 group-focus-visible/lock:scale-50 group-focus-visible/lock:opacity-0"
        />
        <Lock
          strokeWidth={2.5}
          className="absolute inset-0 size-3.5 scale-50 text-event opacity-0 transition-all duration-200 group-hover/lock:scale-100 group-hover/lock:opacity-100 group-focus-visible/lock:scale-100 group-focus-visible/lock:opacity-100 motion-safe:group-hover/lock:animate-lock-wiggle"
        />
      </span>
      <span className="min-w-0 flex-1 line-through decoration-faint/50 group-hover/lock:no-underline group-focus-visible/lock:no-underline">{item.text}</span>
      <span
        aria-hidden="true"
        className="inline-flex flex-none translate-x-1 items-center gap-0.5 text-2xs font-semibold whitespace-nowrap text-pos opacity-0 transition-all duration-200 group-hover/lock:translate-x-0 group-hover/lock:opacity-100 group-focus-visible/lock:translate-x-0 group-focus-visible/lock:opacity-100"
      >
        Có ở {plan.name}
        <ArrowRight className="size-3" strokeWidth={2.5} />
      </span>
    </button>
  );
}

function PlanBadge({ tone, children }: { tone: "pos" | "event" | "muted"; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center rounded-full px-2 text-2xs font-bold whitespace-nowrap",
        tone === "pos" ? "border border-pos-dim bg-pos-soft text-pos"
          : tone === "event" ? "bg-event text-bg" : "border border-line-strong bg-raised text-muted",
      )}
    >
      {children}
    </span>
  );
}

/** Cột đầu bảng giá: bản Miễn phí (hạng `free`). Không phải gói để mua nên không có radio, không đưa xuống thanh thanh toán. */
function FreeCard({ data, allFeatures, onPick }: { data: Billing; allFeatures: PlanFeature[]; onPick: (id: string) => void }) {
  const using = data.access.tier === "free";
  const items = [...ALWAYS_ON, ...accessItems(data.free.access, [], allFeatures)];
  // Gói rẻ nhất mở được từng dòng khóa (gói xếp theo số ngày tăng dần)
  const unlockBy = (key: string) => data.plans.find((p) => accessItems(p.access, p.perks, allFeatures).some((x) => x.key === key && x.on));
  return (
    <section aria-labelledby="plan-free" className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-[18px] text-fg">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h3 id="plan-free" className="m-0 text-[15px] font-semibold">{data.free.name}</h3>
        <PlanBadge tone={using ? "pos" : "muted"}>{using ? "Đang dùng" : "Mặc định"}</PlanBadge>
      </div>
      <p className="m-0 font-mono text-2xl font-semibold tabular-nums">
        {fmtVnd(0)}
        <span className="font-sans text-[13px] font-normal text-muted"> / vĩnh viễn</span>
      </p>
      <p className="m-0 text-[13px] text-muted">Dùng trọn đời, không cần thẻ</p>
      <ul className="m-0 flex list-none flex-col gap-1.5 border-t border-line p-0 pt-3 text-[13px]">
        {items.map((x) => {
          const plan = x.on ? undefined : unlockBy(x.key);
          return <li key={x.key}>{plan ? <LockedRow item={x} plan={plan} onPick={onPick} /> : <AccessRow item={x} />}</li>;
        })}
      </ul>
    </section>
  );
}

function PlansCard({ data, onOrder }: { data: Billing; onOrder: (o: Order) => void }) {
  const sub = data.subscription;
  const renewing = sub.status === "active" || sub.status === "expiring";
  // Chỉ chọn giữa các gói trả phí; mặc định gói đang dùng, chưa có thì gói tháng
  const [selected, setSelected] = useState(() => data.plans.find((p) => p.id === sub.plan_id)?.id ?? data.plans.find((p) => p.days >= 30)?.id ?? data.plans[0]?.id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coupon, setCoupon] = useState("");
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  // Tăng mỗi lần bấm dòng khóa ở thẻ Miễn phí: sau khi vẽ lại thì focus nút thanh toán của gói vừa chọn
  const [focusCta, setFocusCta] = useState(0);
  useEffect(() => {
    if (focusCta) document.getElementById("checkout-cta")?.focus();
  }, [focusCta]);
  const plan = data.plans.find((p) => p.id === selected) ?? data.plans[0];
  if (!plan) return null;
  const verb = renewing ? "Gia hạn" : "Đăng ký";
  // Tính năng có ở ít nhất một gói hoặc bản miễn phí, theo thứ tự của FEATURE_LABEL: thiếu thì hiện dòng khóa
  const allFeatures = (Object.keys(FEATURE_LABEL) as PlanFeature[]).filter(
    (f) => data.free.access.features.includes(f) || data.plans.some((p) => p.access.features.includes(f)),
  );

  function pick(id: string) {
    setSelected(id);
    setConfirming(false);
  }

  // Bấm dòng khóa ở thẻ Miễn phí: chọn gói mở được dòng đó rồi đưa nút thanh toán vào tầm mắt
  function pickFromFree(id: string) {
    pick(id);
    setFocusCta((n) => n + 1);
  }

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

  // Máy chủ chưa có chương trình giảm giá: đơn luôn theo giá gói, mã nhập vào không được áp dụng
  function applyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponMsg(coupon.trim() ? "Mã không áp dụng được: hiện chưa có chương trình giảm giá." : "Nhập mã giảm giá trước.");
  }

  return (
    <section aria-labelledby="sub-plans" id="chon-goi" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <Eyebrow id="sub-plans">{renewing ? "Gia hạn" : "Chọn gói"}</Eyebrow>
        <span className="text-xs text-faint">Giá đã gồm thuế</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <FreeCard data={data} allFeatures={allFeatures} onPick={pickFromFree} />
        <div role="radiogroup" aria-label="Gói trả phí" className="grid gap-3 md:col-span-2 md:grid-cols-2">
          {data.plans.map((p) => {
            const on = p.id === plan.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(p.id)}
                className={cx(
                  "relative flex cursor-pointer flex-col gap-2.5 rounded-xl border p-[18px] text-left text-fg transition-colors",
                  on ? "border-pos bg-pos-soft shadow-[0_0_0_1px_var(--color-pos)]" : "border-line bg-surface hover:border-line-strong",
                )}
              >
                <span className="flex min-h-5 items-center justify-between gap-2 text-[15px] font-semibold">
                  {p.name}
                  <span className="flex items-center gap-2">
                    {p.badge && <PlanBadge tone="pos">{p.badge}</PlanBadge>}
                    {p.savings_pct != null && <PlanBadge tone="event">Tiết kiệm {fmtInt(p.savings_pct)}%</PlanBadge>}
                    <span aria-hidden="true" className={cx("size-[18px] flex-none rounded-full border-2", on ? "border-[5px] border-pos" : "border-line-strong")} />
                  </span>
                </span>
                <span className="font-mono text-2xl font-semibold tabular-nums">
                  {fmtVnd(p.price)}
                  <span className="font-sans text-[13px] font-normal text-muted"> / {fmtInt(p.days)} ngày</span>
                </span>
                <span className="text-[13px] text-muted">{p.days === 1 ? "Dùng 1 ngày" : `≈ ${fmtVnd(p.per_day)}/ngày`}</span>
                <span className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px]">
                  {accessItems(p.access, p.perks, allFeatures).map((x) => <AccessRow key={x.key} item={x} />)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-line-strong bg-raised p-4 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <p className="m-0 min-w-0 text-fg-2">
            {verb} <b className="text-fg">{plan.name}</b> · Hạn mới: <b className="font-mono text-fg">{fmtDate(plan.new_end)}</b>
            <br />
            <span className="text-xs text-faint">
              {renewing ? <>Cộng tiếp từ ngày hết hạn hiện tại <span className="font-mono">{fmtDate(sub.end)}</span></> : "Tính từ ngày thanh toán thành công"}
            </span>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <form onSubmit={applyCoupon} className="flex gap-2">
              <label htmlFor="coupon" className="sr-only">Mã giảm giá</label>
              <input
                id="coupon"
                value={coupon}
                onChange={(e) => { setCoupon(e.target.value); setCouponMsg(null); }}
                placeholder="Mã giảm giá"
                autoComplete="off"
                maxLength={32}
                className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-sunken px-3 text-sm text-fg placeholder:text-faint focus:border-pos focus:outline-none sm:w-40 sm:flex-none"
              />
              <Button type="submit" variant="ghost">Áp dụng</Button>
            </form>
            {!confirming && <Button id="checkout-cta" onClick={() => setConfirming(true)}>{verb} · {fmtVnd(plan.price)}</Button>}
          </div>
        </div>
        {couponMsg && <p role="status" className="m-0 text-xs text-muted lg:text-right">{couponMsg}</p>}
        {confirming && (
          <div role="group" aria-labelledby="order-confirm" className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3.5 py-3">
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
      </div>
    </section>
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
            {notice && <p role="status" className="m-0 text-event">{notice}</p>}
            <CurrentCard sub={sub} freeName={data.free.name} />
            <PlansCard key={sub.end ?? "none"} data={data} onOrder={(o) => { setNotice(null); setPending(o); void reload(); }} />
          </>
        )}
        <HistoryCard orders={data.orders} />
      </main>
    </>
  );
}
