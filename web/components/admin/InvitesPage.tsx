"use client";

import { cx } from "@/components/ui/Card";
import { fmtDateTime, fmtInt } from "@/lib/format";
import { useAdmin } from "./AdminShell";
import { INVITE_STATUS } from "./labels";
import { useDecideInvite } from "./useDecideInvite";
import { Btn, DataTable, Dot, Empty, Meter, Panel, TD } from "./ui";

const DECIDED_SHOWN = 10;

export function InvitesPage() {
  const { data } = useAdmin();
  const decide = useDecideInvite();
  const pending = data.invite_requests.filter((r) => r.status === "pending");
  const rows = [...pending, ...data.invite_requests.filter((r) => r.status !== "pending").slice(0, DECIDED_SHOWN)];
  const inv = data.invites;
  const left = inv?.cap ? Math.max(0, inv.cap - inv.activated) : null;
  const guest = data.guest;
  // Màn hẹp: mỗi dòng bảng thành một khối, email ở trên, hai nút luôn thấy được, không phải cuộn ngang
  const cell = "max-[820px]:border-0! max-[820px]:p-0!";

  return (
    <>
      {inv && (
        <section aria-label="Số chỗ" className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-line bg-surface px-5 py-[18px] max-[820px]:px-4">
          <div className="flex-[1_1_300px]">
            <div className={cx("flex justify-between", inv.cap > 0 && "mb-2")}>
              <span className="font-semibold">Tài khoản đã kích hoạt</span>
              <span>{fmtInt(inv.activated)}{inv.cap > 0 && ` / ${fmtInt(inv.cap)}`}</span>
            </div>
            {inv.cap > 0 && <Meter pct={(inv.activated / inv.cap) * 100} />}
          </div>
          <p className="m-0 flex-[1_1_300px] text-[13px] text-muted">
            {left == null ? "Không giới hạn số tài khoản kích hoạt." : `${left > 0 ? `Còn ${fmtInt(left)} chỗ. Hết chỗ thì` : "Đã hết chỗ:"} người đã xác minh email chờ tới khi tăng WYCKOFF_INVITE_CAP.`}
          </p>
        </section>
      )}
      <Panel title="Yêu cầu mã mời" note={`Mã dùng một lần, hạn ${fmtInt(guest?.code_hours ?? 48)} giờ${guest ? `, kèm ${guest.name} ${fmtInt(guest.days)} ngày` : ""}`}>
        {rows.length === 0 ? <Empty>Chưa có ai xin mã mời. Người dùng xin ở trang Đăng ký.</Empty> : (
          <DataTable
            label="Yêu cầu mã mời" minWidth={0} className="max-[820px]:[&_thead]:hidden"
            cols={[{ label: "Email", width: "34%" }, { label: "Xin lúc", width: "18%" }, { label: "Trạng thái", width: "26%" }, { label: "Thao tác", width: "22%", right: true, hidden: true }]}
          >
            {rows.map((r) => {
              const st = INVITE_STATUS[r.status];
              return (
                <tr key={r.id} className="max-[820px]:flex max-[820px]:flex-wrap max-[820px]:items-center max-[820px]:gap-x-3 max-[820px]:gap-y-1 max-[820px]:border-t max-[820px]:border-line max-[820px]:px-4 max-[820px]:py-3">
                  <td className={cx(TD, cell, "font-medium whitespace-normal wrap-anywhere max-[820px]:w-full")}>{r.email}</td>
                  <td className={cx(TD, cell)}>{fmtDateTime(r.requested)}</td>
                  <td className={cx(TD, cell)}>
                    <Dot tone={st.tone}>{st.label}</Dot>
                    {r.decided && <span className="block text-xs text-muted">{r.actor ? `${r.actor}, ` : ""}{fmtDateTime(r.decided)}</span>}
                  </td>
                  <td className={cx(TD, cell, "text-right max-[820px]:ml-auto")}>
                    {r.status === "pending" && (
                      <span className="inline-flex gap-2">
                        <Btn aria-label={`Từ chối ${r.email}`} onClick={() => decide(r, false)}>Từ chối</Btn>
                        <Btn kind="primary" aria-label={`Duyệt ${r.email}`} onClick={() => decide(r, true)}>Duyệt</Btn>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>
    </>
  );
}
