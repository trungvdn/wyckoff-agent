import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BillingTitle } from "@/components/billing/BillingView";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { Card, CardHeader, Eyebrow } from "@/components/ui/Card";
import { ApiError, getInvoice, getSubscription } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtVnd } from "@/lib/format";
import { BILLING_HREF, TODAY_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Phiếu thu" };

const GATEWAY_LABEL: Record<string, string> = { sandbox: "Cổng giả lập (chế độ thử)", payos: "VietQR qua PayOS" };

/** /goi-dang-ky/hoa-don/[id]: phiếu thu nội bộ của một đơn đã thanh toán. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  // Chưa mở bán cho người dùng thường (docs/subscription.md#mở-bán): trang gói và phiếu thu chỉ admin vào được
  if (!(await getSubscription().then((s) => s.sales_open === true).catch(() => false))) redirect(TODAY_HREF);
  if (!/^\d{1,9}$/.test(raw)) notFound();
  const inv = await getInvoice(Number(raw)).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (inv instanceof ApiError) {
    if (inv.status === 404) notFound();
    return <ErrorPanel title="Không tải được phiếu thu" message={inv.message} />;
  }
  const rows: [string, string][] = [
    ["Số", inv.number],
    ["Ngày", fmtDateTime(inv.issued)],
    ["Đơn", inv.order_code],
  ];
  return (
    <>
      <BillingTitle sandbox={inv.sandbox} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card labelledBy="invoice-title">
          <CardHeader>
            <Eyebrow id="invoice-title">Phiếu thu</Eyebrow>
            <Link href={BILLING_HREF} className="flex h-9 items-center rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold hover:border-muted">← Về trang gói</Link>
          </CardHeader>
          <div className="grid max-w-[720px] gap-[18px] rounded-xl border border-line bg-sunken p-6">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="m-0 text-lg font-semibold">Paper2Pro</p>
                <p className="m-0 text-xs text-faint">Phiếu thu nội bộ{inv.sandbox && " · chế độ thử"}</p>
              </div>
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                {rows.map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="m-0 font-mono">{v}</dd></div>
                ))}
              </dl>
            </div>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted">Người mua</dt><dd className="m-0">{inv.user}</dd>
              <dt className="text-muted">Thanh toán</dt>
              <dd className="m-0">{GATEWAY_LABEL[inv.gateway] ?? inv.gateway}{inv.reference && <> · mã GD <span className="font-mono">{inv.reference}</span></>}</dd>
            </dl>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="border-b border-line px-3 py-2 font-semibold">Nội dung</th>
                    <th className="border-b border-line px-3 py-2 font-semibold">Thời hạn</th>
                    <th className="border-b border-line px-3 py-2 text-right font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-3 py-2.5">{inv.plan_name} ({fmtInt(inv.days)} ngày)</td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{fmtDate(inv.start)} – {fmtDate(inv.end)}</td>
                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">{fmtVnd(inv.amount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="m-0 flex justify-end gap-6 text-base font-semibold">
              <span>Tổng cộng</span><span className="font-mono">{fmtVnd(inv.amount)}</span>
            </p>
            <p className="m-0 text-xs text-faint">
              Chứng từ ghi nhận thanh toán, chưa phải hóa đơn điện tử theo Nghị định 123/2020. Hóa đơn điện tử làm ở giai đoạn 3.
            </p>
          </div>
        </Card>
      </main>
    </>
  );
}
