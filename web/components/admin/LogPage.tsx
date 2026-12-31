"use client";

import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { LOG_GROUPS, logGroup, type LogGroup } from "@/lib/admin";
import { fmtDateTime } from "@/lib/format";
import { useAdmin } from "./AdminShell";
import { logText } from "./labels";
import { Chips, DataTable, Empty, Panel, TD } from "./ui";

const GROUP = Object.fromEntries(LOG_GROUPS.map((g) => [g.id, g.label])) as Record<LogGroup, string>;

export function LogPage() {
  const { log } = useAdmin().data;
  const [group, setGroup] = useState<LogGroup | "all">("all");
  const shown = log.filter((e) => group === "all" || logGroup(e.action) === group);
  return (
    <Panel label="Nhật ký quản trị">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3 max-[820px]:px-4">
        <Chips<LogGroup | "all"> label="Lọc nhật ký" value={group} onChange={setGroup} options={[{ id: "all", label: "Tất cả" }, ...LOG_GROUPS]} />
        <span className="ml-auto text-[13px] text-muted">50 thao tác gần nhất</span>
      </div>
      {shown.length === 0 ? <Empty>{log.length === 0 ? "Chưa có thao tác nào." : "Chưa có thao tác nào trong nhóm này."}</Empty> : (
        <DataTable label="Nhật ký quản trị" minWidth={680} cols={[{ label: "Thời điểm", width: "20%" }, { label: "Admin", width: "12%" }, { label: "Nhóm", width: "16%" }, { label: "Thao tác", width: "52%" }]}>
          {shown.map((e) => (
            <tr key={e.id}>
              <td className={TD}>{fmtDateTime(e.created)}</td>
              <td className={TD}>{e.actor}</td>
              <td className={cx(TD, "text-muted")}>{GROUP[logGroup(e.action)]}</td>
              <td className={cx(TD, "whitespace-normal wrap-anywhere")}>{logText(e)}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Panel>
  );
}
