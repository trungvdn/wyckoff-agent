"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { initials, matchUser, USER_FILTERS } from "@/lib/admin";
import { fmtDate, fmtInt, fmtUsd, fmtVnd } from "@/lib/format";
import { useAdmin } from "./AdminShell";
import { ACCOUNT_STATUS, planEnd, planName } from "./labels";
import { Avatar, Btn, Chips, DataTable, Dot, Empty, Panel, TD } from "./ui";

const PER_PAGE = 10;

export function UsersPage() {
  const { data, query, filter, setFilter, openUser } = useAdmin();
  // Trang đang xem gắn với bộ lọc: đổi từ khóa hay bộ lọc thì về trang đầu
  const key = `${filter}|${query}`;
  const [paging, setPaging] = useState({ key, page: 0 });
  if (!data.auth_enabled) {
    return <Panel title="Người dùng"><Empty>Máy chủ chưa bật đăng nhập nên chưa có tài khoản. Cách bật ở docs/deploy.md, mục Đăng nhập.</Empty></Panel>;
  }
  const found = data.users.filter((u) => matchUser(u, filter, query));
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = paging.key === key ? Math.min(paging.page, pages - 1) : 0;
  const start = page * PER_PAGE;
  const go = (p: number) => setPaging({ key, page: p });

  return (
    <Panel label="Người dùng">
      <div className="px-5 pt-4 pb-3 max-[820px]:px-4">
        <Chips
          label="Lọc tài khoản" value={filter} onChange={setFilter}
          options={USER_FILTERS.map((f) => ({ ...f, count: fmtInt(data.users.filter((u) => matchUser(u, f.id)).length) }))}
        />
      </div>
      {found.length === 0 ? <Empty>Không có tài khoản nào khớp. Thử xóa từ khóa hoặc chọn bộ lọc Tất cả.</Empty> : (
        <DataTable
          label="Tài khoản" minWidth={980}
          cols={[
            { label: "Tài khoản", width: "26%" }, { label: "Trạng thái", width: "12%" }, { label: "Gói", width: "12%" }, { label: "Hạn dùng", width: "16%" },
            { label: "Đã trả", width: "10%", right: true }, { label: "Hỏi Agent tháng này", width: "10%", right: true },
            { label: "Chi phí 30 ngày", width: "10%", right: true }, { label: "Mở chi tiết", width: "4%", hidden: true },
          ]}
        >
          {found.slice(start, start + PER_PAGE).map((u) => {
            const st = ACCOUNT_STATUS[u.status];
            const live = u.plan.status === "active" || u.plan.status === "expiring";
            return (
              <tr key={u.id} className="cursor-pointer" onClick={() => openUser(u.login)}>
                <td className={cx(TD, "max-w-[320px] max-[820px]:max-w-[220px]")}>
                  <div className="flex min-w-0 items-center gap-[11px]">
                    <Avatar text={initials(u.login)} />
                    <div className="min-w-0">
                      {/* Dòng mở được bằng chuột; nút này cho bàn phím và trình đọc màn hình */}
                      <button type="button" title={u.login} onClick={(e) => { e.stopPropagation(); openUser(u.login); }} className="block max-w-full cursor-pointer truncate text-left font-medium">{u.login}</button>
                      <span className="block text-xs text-muted">{u.role === "admin" ? "Quản trị viên" : `Đăng ký ${fmtDate(u.created)}`}</span>
                    </div>
                  </div>
                </td>
                <td className={TD}><Dot tone={st.tone}>{st.label}</Dot></td>
                <td className={TD}>{planName(u)}</td>
                <td className={cx(TD, u.plan.status === "expiring" ? "text-event" : !live && "text-muted")}>{planEnd(u)}</td>
                <td className={cx(TD, "text-right")}>{u.paid_total ? fmtVnd(u.paid_total) : "—"}</td>
                <td className={cx(TD, "text-right")}>{u.asks_month ? fmtInt(u.asks_month) : "—"}</td>
                <td className={cx(TD, "text-right")}>{u.cost_30d_usd ? fmtUsd(u.cost_30d_usd) : "—"}</td>
                <td className={cx(TD, "text-right text-muted")}><ChevronRight aria-hidden="true" className="inline size-4" strokeWidth={1.75} /></td>
              </tr>
            );
          })}
        </DataTable>
      )}
      <div className="flex items-center gap-2 border-t border-line px-5 py-3 max-[820px]:px-4">
        <span role="status" className="mr-auto text-[13px] text-muted">
          {found.length ? `${fmtInt(start + 1)}–${fmtInt(Math.min(found.length, start + PER_PAGE))} trong ${fmtInt(found.length)} tài khoản` : "0 tài khoản"}
        </span>
        <Btn disabled={page === 0} onClick={() => go(page - 1)}>Trước</Btn>
        <Btn disabled={page >= pages - 1} onClick={() => go(page + 1)}>Sau</Btn>
      </div>
    </Panel>
  );
}
