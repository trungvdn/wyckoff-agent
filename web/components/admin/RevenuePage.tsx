"use client";

import { cx } from "@/components/ui/Card";
import { fmtInt, fmtVnd } from "@/lib/format";
import type { RevenueRow } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { revenueChart } from "./charts";
import { BarChart, DataTable, Empty, Panel, Strip, TD } from "./ui";

function RevenueTable({ first, label, rows }: { first: string; label: string; rows: (RevenueRow & { name: string })[] }) {
  return (
    <DataTable label={label} minWidth={320} cols={[{ label: first, width: "25%" }, { label: "Doanh thu", width: "30%", right: true }, { label: "Số đơn", width: "20%", right: true }, { label: "Thử", width: "25%", right: true }]}>
      {rows.map((r) => (
        <tr key={r.name}>
          <td className={TD}>{r.name}</td>
          <td className={cx(TD, "text-right")}>{fmtVnd(r.amount)}</td>
          <td className={cx(TD, "text-right")}>{fmtInt(r.orders)}</td>
          <td className={cx(TD, "text-right text-muted")}>{r.sandbox_orders > 0 ? <>{fmtVnd(r.sandbox_amount)}<span className="block text-xs">{fmtInt(r.sandbox_orders)} đơn</span></> : "—"}</td>
        </tr>
      ))}
    </DataTable>
  );
}

export function RevenuePage() {
  const { data } = useAdmin();
  const { months, plans } = data.revenue;
  const [current, previous] = months;
  const orders = (r?: RevenueRow) => `${fmtInt(r?.orders ?? 0)} đơn`;
  return (
    <>
      <Strip items={[
        { label: "Tháng này", value: fmtVnd(current?.amount ?? 0), sub: orders(current) },
        { label: "Tháng trước", value: fmtVnd(previous?.amount ?? 0), sub: orders(previous) },
        { label: "12 tháng", value: fmtVnd(months.reduce((s, m) => s + m.amount, 0)), sub: `${fmtInt(months.reduce((s, m) => s + m.orders, 0))} đơn` },
        { label: "Gói còn hạn", value: fmtInt(data.overview.with_plan), sub: `${fmtInt(data.overview.expiring)} sắp hết hạn` },
      ]} />
      <Panel title="Doanh thu 12 tháng" note="Đơn đã thanh toán, theo ngày thanh toán"><BarChart {...revenueChart(data)} /></Panel>
      <div className="grid grid-cols-2 items-start gap-4 max-[1100px]:grid-cols-1">
        <Panel title="Theo tháng">
          <RevenueTable first="Tháng" label="Doanh thu theo tháng"
            rows={months.filter((m, i) => i === 0 || m.orders + m.sandbox_orders > 0).map((m) => ({ ...m, name: `${m.month.slice(5)}/${m.month.slice(0, 4)}` }))} />
        </Panel>
        <Panel title="Theo gói, 12 tháng">
          {plans.length === 0 ? <Empty>Chưa có đơn nào được thanh toán.</Empty> : <RevenueTable first="Gói" label="Doanh thu theo gói" rows={plans.map((p) => ({ ...p, name: p.plan_name }))} />}
        </Panel>
      </div>
    </>
  );
}
