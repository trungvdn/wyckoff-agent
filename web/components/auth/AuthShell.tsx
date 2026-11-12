import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";

export const FIELD = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors focus:border-pos";
export const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";
export const LINK = "text-pos underline-offset-2 hover:text-pos-hover hover:underline";

const ICONS = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></>,
  ok: <polyline points="20 6 9 17 4 12" />,
  clock: <><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></>,
};

/** Khung chung của các trang tài khoản (đăng nhập, đăng ký, xác minh, mật khẩu): thẻ giữa trang, không có menu. */
export function AuthShell({ titleId, title, lead, icon, children }: {
  titleId: string;
  title: string;
  lead?: ReactNode;
  icon?: keyof typeof ICONS;
  children?: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-20">
      <Card labelledBy={titleId} className="w-full max-w-[420px] gap-5 sm:p-7">
        {icon ? (
          <span className={`grid size-12 place-items-center rounded-full ${icon === "clock" ? "bg-event-soft text-event" : "bg-pos-soft text-pos"}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {ICONS[icon]}
            </svg>
          </span>
        ) : (
          <div className="flex items-center gap-2.5 text-pos">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="3 17 9 11 13 15 21 7" />
              <polyline points="15 7 21 7 21 13" />
            </svg>
            <span className="text-[19px] font-bold tracking-tight text-fg">Wyckoff Agent</span>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <h1 id={titleId} className="m-0 text-xl font-semibold text-fg">{title}</h1>
          {lead && <p className="m-0 leading-relaxed text-fg-2">{lead}</p>}
        </div>
        {children}
      </Card>
    </main>
  );
}

/** Thanh độ dài mật khẩu: chỉ báo đã đủ số ký tự tối thiểu hay chưa, không chấm điểm độ mạnh. */
export function PasswordMeter({ length, min }: { length: number; min: number }) {
  const level = length === 0 ? 0 : length < min ? 1 : length < min + 4 ? 2 : length < min + 8 ? 3 : 4;
  return (
    <>
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={`h-1 flex-1 rounded-sm ${i < level ? (level >= 2 ? "bg-pos" : "bg-event") : "bg-raised"}`} />
        ))}
      </span>
      <span className="text-xs text-faint" aria-live="polite">
        {length > 0 && length < min ? `Còn thiếu ${min - length} ký tự.` : `Từ ${min} ký tự. Nên dùng một câu dễ nhớ.`}
      </span>
    </>
  );
}

export const MIN_PASSWORD = 10;
