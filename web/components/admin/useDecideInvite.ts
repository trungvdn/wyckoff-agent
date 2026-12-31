"use client";

import { decideInviteRequest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import type { InviteRequest } from "@/lib/types";
import { useAdmin } from "./AdminShell";

/** Duyệt (tạo mã gắn email, gửi email) hoặc từ chối một yêu cầu mã mời (#59), qua hộp xác nhận. */
export function useDecideInvite() {
  const { data, confirm, say, refresh } = useAdmin();
  const guest = data.guest;
  return (r: InviteRequest, approve: boolean) => confirm({
    title: approve ? `Gửi mã mời tới ${r.email}?` : `Từ chối ${r.email}?`,
    body: approve
      ? `Mã dùng một lần, hạn ${fmtInt(guest?.code_hours ?? 48)} giờ.${guest ? ` Tài khoản mới được ${guest.name} ${fmtInt(guest.days)} ngày khi xác minh email.` : ""}`
      : "Không gửi email. Người này xin lại cũng không tạo yêu cầu mới.",
    action: approve ? "Gửi mã mời" : "Từ chối",
    danger: !approve,
    run: async () => {
      await decideInviteRequest(r.id, approve);
      say(approve ? `Đã gửi mã mời tới ${r.email}.` : `Đã từ chối ${r.email}.`);
      refresh();
    },
  });
}
