"use client";

// Mục Tài khoản của khung Cài đặt (#50): hồ sơ, gói đang dùng, hạn mức, trạng thái hai lớp. Mọi số liệu do API trả
// (/api/account, /api/subscription, /api/usage, /api/account/profile, /api/account/mfa). Bảo mật ở SecurityView.tsx.
import { Pencil } from "lucide-react";
import { useState } from "react";
import { ProfileAvatar } from "@/components/account/ProfileAvatar";
import { ProfileDialog } from "@/components/account/ProfileDialog";
import { PillButton, PillLink, SettingRow, SettingsSection, StatusOk } from "@/components/settings/SettingsUi";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_SECURITY_HREF, BILLING_HREF } from "@/lib/market";
import { profileName } from "@/lib/profile";
import type { AccountInfo, AskQuota, MfaStatus, ProfileResponse, Subscription, SubscriptionWithAccess } from "@/lib/types";

/** Dòng hạn mức: thanh và số đã dùng / tối đa; từ 80% thanh chuyển màu cảnh báo. `max` null là không giới hạn, không có thanh. */
function QuotaRow({ label, used, max }: { label: string; used: number; max: number | null }) {
  if (max == null) return <SettingRow title={label} value={`${fmtInt(used)} · Không giới hạn`} />;
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  return (
    <SettingRow
      title={label}
      value={
        <span className="flex items-center gap-2 md:gap-3">
          <span
            role="meter"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={Math.min(used, max)}
            aria-valuetext={`${fmtInt(used)} trên ${fmtInt(max)}`}
            className="block h-[5px] w-14 overflow-hidden rounded-full bg-line md:w-20 min-[56.3125rem]:w-[126px]"
          >
            <span className={cx("block h-full rounded-full", pct >= 80 ? "bg-notice-warn" : "bg-fg")} style={{ width: `${pct}%` }} />
          </span>
          <span className="min-w-[60px] text-right">{fmtInt(used)} / {fmtInt(max)}</span>
        </span>
      }
    />
  );
}

/** Dòng phụ của gói: "Còn 15 ngày · Hết hạn 12/01/2027". */
export function planNote(sub: Subscription): string | null {
  if (sub.status === "none") return null;
  if (sub.status === "expired") return `Đã hết hạn ${fmtDate(sub.end)}`;
  return `Còn ${fmtInt(sub.days_left)} ngày · Hết hạn ${fmtDate(sub.end)}`;
}

/** `profile`, `mfa` null khi không đọc được: ẩn nút Chỉnh sửa, ẩn nhóm Bảo mật, phần còn lại vẫn hiện. */
export function AccountView({ account, sub, quota, profile: initial, mfa }: {
  account: AccountInfo;
  sub: SubscriptionWithAccess;
  quota: AskQuota;
  profile: ProfileResponse | null;
  mfa: MfaStatus | null;
}) {
  const [profile, setProfile] = useState(initial);
  const [editing, setEditing] = useState(false);
  const login = account.email ?? account.login;
  const access = sub.access;
  const salesOpen = sub.sales_open === true;   // chưa mở bán: ẩn gói đang dùng và nút chọn gói
  const warn = sub.status === "expiring" || sub.status === "expired";
  const note = planNote(sub);

  return (
    <>
      <SettingsSection title="Hồ sơ">
        {account.enabled ? (
          <>
            <div className="flex items-center justify-between gap-3 py-3.5 md:py-4">
              <div className="flex min-w-0 items-center gap-2 md:gap-3">
                <ProfileAvatar profile={profile} login={login} className="size-9 text-[13px] font-semibold md:size-12 md:text-[17px]" />
                <div className="min-w-0">
                  <h3 className="m-0 text-base font-semibold break-words">{profileName(profile, login)}</h3>
                  <p className="m-0 mt-[3px] text-xs break-all text-muted md:text-[13px]">{login}</p>
                </div>
              </div>
              {profile && (
                <PillButton aria-label="Chỉnh sửa hồ sơ" onClick={() => setEditing(true)} className="max-md:size-9 max-md:px-0">
                  <Pencil aria-hidden="true" className="size-4 md:size-[15px]" strokeWidth={1.7} />
                  <span className="max-md:hidden">Chỉnh sửa</span>
                </PillButton>
              )}
            </div>
            {account.email && (
              <SettingRow title="Email đăng nhập" value={account.verified_at ? <StatusOk>Đã xác minh</StatusOk> : "Chưa xác minh"} />
            )}
            <SettingRow title="Vai trò" value={account.role === "admin" ? "Quản trị viên" : "Người dùng"} />
            <SettingRow title="Ngày tham gia" value={account.created ? fmtDate(account.created) : "Chưa ghi nhận"} />
          </>
        ) : (
          <SettingRow title="Máy này" note="Máy chủ chưa bật đăng nhập nên chỉ chạy trên máy này, không có tài khoản riêng." />
        )}
      </SettingsSection>

      {salesOpen && (
        <SettingsSection title="Gói dịch vụ">
          <SettingRow
            title={sub.status === "none" ? "Chưa có gói" : sub.plan_name}
            note={note && <span className={warn ? "text-event" : undefined}>{note}</span>}
            actions={<PillLink href={BILLING_HREF} chevron label="Quản lý gói dịch vụ">Quản lý</PillLink>}
          />
        </SettingsSection>
      )}

      <SettingsSection
        title="Hạn mức sử dụng"
        hint={<>Hạn mức hỏi AI được đặt lại lúc 00:00 mỗi ngày.{!salesOpen && " Gói dịch vụ trả phí sắp ra mắt."}</>}
      >
        <QuotaRow label="Lượt hỏi AI hôm nay" used={quota.day.used} max={quota.unlimited ? null : quota.day.limit} />
        <QuotaRow label="Mã nắm giữ" used={account.holdings} max={access.portfolio_max} />
        <QuotaRow label="Mã theo dõi" used={account.watchlist} max={access.watchlist_max} />
      </SettingsSection>

      {account.enabled && mfa?.available && (
        <SettingsSection title="Bảo mật">
          <SettingRow
            title="Xác thực hai lớp"
            note={mfa.enabled ? "Đã bật" : "Chưa bật"}
            actions={<PillLink href={ACCOUNT_SECURITY_HREF} chevron label="Quản lý bảo mật">Quản lý</PillLink>}
          />
        </SettingsSection>
      )}

      {editing && profile && <ProfileDialog profile={profile} login={login} onSaved={setProfile} onClose={() => setEditing(false)} />}
    </>
  );
}
