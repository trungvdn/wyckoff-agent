"use client";

import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec1, fmtInt, fmtSignedInt } from "@/lib/format";
import { useAdmin } from "./AdminShell";
import { DataTable, Empty, Panel, Strip, TD } from "./ui";

const ratio = (n: number, of: number) => (of === 0 ? "—" : `${fmtInt(n)}/${fmtInt(of)}`);

export function PaperPage() {
  const m = useAdmin().data.paper;
  if (!m || (m.opened === 0 && m.weeks.every((w) => w.trials === 0))) {
    return <Panel title="Theo tuần"><Empty>Chưa có ai mở trang Đầu tư giả lập.</Empty></Panel>;
  }
  const weeks = [...m.weeks].reverse(); // mới nhất trước
  const [now, before] = weeks;
  return (
    <>
      <Strip items={[
        { label: "Đã mở trang", value: fmtInt(m.opened), sub: "Từ khi ra mắt" },
        { label: "Đã kích hoạt", value: fmtInt(m.activated), sub: m.activation_pct == null ? "Có lệnh khớp đầu tiên" : `${fmtDec1(m.activation_pct)}% có lệnh khớp đầu tiên` },
        { label: "Hoạt động 30 ngày", value: fmtInt(now?.active_30d ?? 0), sub: now && before ? `${fmtSignedInt(now.active_30d - before.active_30d)} so với tuần trước` : "Tính tới cuối tuần" },
        { label: "Chơi thử tuần này", value: fmtInt(now?.trials ?? 0), sub: `${fmtInt(now?.trial_claimed ?? 0)} thành tài khoản` },
      ]} />
      <Panel title="Theo tuần" note="Quay lại: người mới của tuần còn hoạt động, trên số người đã đủ ngày">
        <DataTable
          label="Đầu tư giả lập theo tuần" minWidth={860}
          cols={[
            { label: "Tuần từ", width: "16%" }, { label: "Mới", width: "9%", right: true }, { label: "Kích hoạt", width: "11%", right: true },
            { label: "Hoạt động 30 ngày", width: "15%", right: true }, { label: "Quay lại sau 7 ngày", width: "15%", right: true },
            { label: "Sau 30 ngày", width: "12%", right: true }, { label: "Chơi thử", width: "10%", right: true }, { label: "Thành tài khoản", width: "12%", right: true },
          ]}
        >
          {weeks.map((w) => (
            <tr key={w.week}>
              <td className={TD}>{fmtDate(w.week)}</td>
              {[fmtInt(w.new), fmtInt(w.activated), fmtInt(w.active_30d), ratio(w.returned_7, w.eligible_7), ratio(w.returned_30, w.eligible_30), fmtInt(w.trials), ratio(w.trial_claimed, w.trials)]
                .map((v, i) => <td key={i} className={cx(TD, "text-right")}>{v}</td>)}
            </tr>
          ))}
        </DataTable>
      </Panel>
    </>
  );
}
