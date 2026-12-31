"use client";

import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { useAdmin } from "./AdminShell";
import { costChart } from "./charts";
import { BarChart, DataTable, Empty, Panel, Strip, TD } from "./ui";

const TOP_SHOWN = 5;
const DAYS = 30;

export function AgentPage() {
  const { data, openUser } = useAdmin();
  const o = data.overview;
  const cost30 = data.usage.days.reduce((s, d) => s + d.cost_usd, 0);
  const top = data.users.filter((u) => u.cost_30d_usd > 0).sort((a, b) => b.cost_30d_usd - a.cost_30d_usd).slice(0, TOP_SHOWN);
  return (
    <>
      <Strip items={[
        { label: "Tháng này", value: fmtUsd(o.llm_cost_month_usd), sub: `Từ ${fmtDate(`${data.today.slice(0, 8)}01`)}` },
        { label: "Hôm nay", value: fmtUsd(o.llm_cost_today_usd), sub: "Trần ngày đặt ở máy chủ" },
        { label: "30 ngày", value: fmtUsd(cost30), sub: `Trung bình ${fmtUsd(cost30 / DAYS)} mỗi ngày` },
        { label: "Lượt hỏi tháng này", value: fmtInt(data.users.reduce((s, u) => s + u.asks_month, 0)), sub: "Tính vào hạn mức" },
      ]} />
      <Panel title="Chi phí theo ngày, 30 ngày" note="USD, theo config/llm_prices.yaml"><BarChart {...costChart(data)} /></Panel>
      <div className="grid grid-cols-2 items-start gap-4 max-[1100px]:grid-cols-1">
        <Panel title="Theo model" note="30 ngày">
          {data.usage.models.length === 0 ? <Empty>Chưa có lượt gọi LLM nào.</Empty> : (
            <DataTable label="Chi phí theo model" minWidth={520} cols={[{ label: "Model", width: "34%" }, { label: "Lần gọi", width: "14%", right: true }, { label: "Token vào", width: "18%", right: true }, { label: "Token ra", width: "16%", right: true }, { label: "Chi phí", width: "18%", right: true }]}>
              {data.usage.models.map((m) => (
                <tr key={m.key}>
                  <td className={TD}>{m.key || "—"}</td>
                  <td className={cx(TD, "text-right")}>{fmtInt(m.calls)}</td>
                  <td className={cx(TD, "text-right")}>{fmtInt(m.input_tokens + m.cache_read_tokens + m.cache_write_tokens)}</td>
                  <td className={cx(TD, "text-right")}>{fmtInt(m.output_tokens)}</td>
                  <td className={cx(TD, "text-right")}>{fmtUsd(m.cost_usd)}{m.unpriced > 0 && <span className="block text-xs text-event">{fmtInt(m.unpriced)} lượt chưa có giá</span>}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
        <Panel title="Tài khoản dùng nhiều nhất" note="30 ngày">
          {top.length === 0 ? <Empty>Chưa có tài khoản nào phát sinh chi phí.</Empty> : (
            <DataTable label="Tài khoản dùng nhiều nhất" minWidth={420} cols={[{ label: "Tài khoản", width: "54%" }, { label: "Hỏi tháng này", width: "22%", right: true }, { label: "Chi phí", width: "24%", right: true }]}>
              {top.map((u) => (
                <tr key={u.id} className="cursor-pointer" onClick={() => openUser(u.login)}>
                  <td className={cx(TD, "max-w-[280px]")}>
                    <button type="button" title={u.login} onClick={(e) => { e.stopPropagation(); openUser(u.login); }} className="block max-w-full cursor-pointer truncate text-left">{u.login}</button>
                  </td>
                  <td className={cx(TD, "text-right")}>{u.asks_month ? fmtInt(u.asks_month) : "—"}</td>
                  <td className={cx(TD, "text-right")}>{fmtUsd(u.cost_30d_usd)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
      </div>
    </>
  );
}
