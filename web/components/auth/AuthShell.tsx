import { Droplets, Footprints, Sprout, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { FinMamLogo } from "@/components/common/FinMamLogo";

export const FIELD = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors placeholder:text-faint focus:border-brand focus:ring-2 focus:ring-brand/20";
export const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";
export const LINK = "text-pos underline-offset-2 hover:text-pos-hover hover:underline";
/** Nút chính của trang tài khoản: xanh ngọc FinMầm, bo tròn */
export const AUTH_CTA = "h-12 w-full cursor-pointer rounded-full border-0 bg-brand text-[15px] font-semibold text-brand-on transition-colors hover:enabled:bg-brand-light disabled:cursor-progress disabled:opacity-60";

const ICONS = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></>,
  ok: <polyline points="20 6 9 17 4 12" />,
  clock: <><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></>,
};

/** Đường kẻ có chữ ở giữa ("Hoặc đăng nhập với") */
export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-muted">
      <span className="h-px flex-1 bg-line-strong" />
      {children}
      <span className="h-px flex-1 bg-line-strong" />
    </div>
  );
}

/** Thông báo cho mã lỗi `?google=` mà FastAPI gắn khi chuyển về sau đăng nhập bằng Google (#34). */
const GOOGLE_MESSAGES: Record<string, string> = {
  huy: "Bạn đã hủy đăng nhập bằng Google.",
  "het-han": "Phiên đăng nhập bằng Google đã hết hạn. Bấm nút Google để thử lại.",
  loi: "Không đăng nhập được bằng Google. Thử lại sau.",
  "khong-ket-noi": "Không kết nối được Google. Thử lại sau.",
  "chua-xac-minh": "Email của tài khoản Google này chưa được Google xác minh.",
  admin: "Tài khoản admin chỉ đăng nhập bằng mật khẩu.",
  khoa: "Tài khoản đang bị khóa. Liên hệ admin.",
  dong: "Đăng ký đang tạm đóng nên chưa tạo được tài khoản mới bằng Google.",
  other: "Tài khoản có email này đã liên kết một tài khoản Google khác.",
  taken: "Tài khoản Google này đã liên kết với một tài khoản FinMầm khác.",
  "can-ma": "Tài khoản đã bật xác thực hai lớp: xác nhận lại bằng mã trong ứng dụng xác thực.",
  "khac-tai-khoan": "Tài khoản Google vừa chọn không phải tài khoản đã liên kết.",
};

export function googleMessage(code: string | null | undefined): string | null {
  return code ? (GOOGLE_MESSAGES[code] ?? null) : null;
}

/** Đăng nhập nhanh: Google (#34) là link điều hướng cả trang khi máy chủ đã bật (`googleHref`), không thì tắt và ghi
 *  "Sắp có"; Facebook chưa có nên luôn tắt. Hai nút giữ cùng kích thước để bố cục không đổi. */
export function SocialButtons({ googleHref, onGoogle }: { googleHref?: string | null; onGoogle?: () => void }) {
  const shape = "flex h-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-transparent text-sm font-medium";
  const off = `${shape} cursor-not-allowed text-fg-2 opacity-70`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-3">
        {googleHref ? (
          <a href={googleHref} onClick={onGoogle} className={`${shape} text-fg no-underline transition-colors hover:border-brand hover:bg-brand/10`}>
            <GoogleMark />Google
          </a>
        ) : (
          <button type="button" disabled aria-describedby="social-soon" className={off}>
            <GoogleMark />Google
          </button>
        )}
        <button type="button" disabled aria-describedby="social-soon" className={off}>
          <FacebookMark />Facebook
        </button>
      </div>
      <span id="social-soon" className="text-center text-xs text-faint">
        {googleHref ? "Đăng nhập bằng Facebook sắp có." : "Đăng nhập bằng Google, Facebook sắp có."}
      </span>
    </div>
  );
}

/** Logo Google, Facebook theo màu gốc của từng hãng (nhận diện của bên thứ ba, không phải token giao diện). */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path fill="#FFFFFF" d="M15.1 12.6 15.5 10h-2.5V8.3c0-.7.4-1.4 1.5-1.4h1.1V4.7s-1-.2-2-.2c-2.1 0-3.4 1.2-3.4 3.5v2h-2.3v2.6h2.3V19h2.8v-6.4h2.1z" />
    </svg>
  );
}

const BADGES: { icon: LucideIcon; text: string; className: string }[] = [
  { icon: Droplets, text: "Gieo kiến thức", className: "bottom-[2%] left-[4%]" },
  { icon: Sprout, text: "Ươm kỹ năng", className: "top-[52%] left-[44%]" },
  { icon: Footprints, text: "Vững bước đầu tư", className: "top-0 right-[4%]" },
];

/** Cột thương hiệu (chỉ màn rộng): logo, slogan, đồ thị tăng trưởng trang trí và ba nhãn lộ trình (gieo, ươm, vững bước). Đồ thị không mang số liệu thật. */
function BrandPanel() {
  return (
    <div className="relative hidden flex-col justify-center gap-6 lg:col-span-7 lg:flex">
      <FinMamLogo size="lg" vertical className="self-start" />
      <p className="m-0 font-brand text-[36px] leading-tight font-extrabold tracking-tight text-fg xl:text-[42px]">
        Học vững kiến thức –<br />Thực chiến an toàn
      </p>
      <div aria-hidden="true" className="relative h-56 w-full max-w-[460px]">
        <svg viewBox="0 0 560 240" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id="auth-growth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--color-brand)", stopOpacity: 0.35 }} />
              <stop offset="1" style={{ stopColor: "var(--color-brand)", stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {[40, 90, 140, 190].map((y) => <line key={y} x1="0" x2="560" y1={y} y2={y} className="stroke-line" strokeDasharray="3 6" />)}
          <path d="M0 230 L40 190 L70 205 L105 165 L135 180 L170 140 L195 160 L235 118 L262 132 L300 92 L330 108 L370 70 L400 84 L440 52 L470 66 L510 30 L560 8 L560 240 L0 240 Z" fill="url(#auth-growth)" />
          <path d="M0 230 L40 190 L70 205 L105 165 L135 180 L170 140 L195 160 L235 118 L262 132 L300 92 L330 108 L370 70 L400 84 L440 52 L470 66 L510 30 L560 8" fill="none" className="stroke-brand-light" strokeWidth="2.5" strokeLinejoin="round" />
          {[[170, 140], [300, 92], [440, 52]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="5" className="fill-brand-light drop-shadow-[0_0_6px_var(--color-brand-glow)]" />
          ))}
        </svg>
        {BADGES.map(({ icon: Icon, text, className }) => (
          <span
            key={text}
            className={`absolute flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-bg/80 px-3.5 py-1.5 text-sm font-semibold text-fg shadow-[0_0_16px_var(--color-brand-glow)] backdrop-blur-sm ${className}`}
          >
            <Icon size={16} className="text-brand-light" />
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Khung chung của các trang tài khoản (đăng nhập, đăng ký, xác minh, mật khẩu) theo nhận diện FinMầm: màn rộng chia hai
 *  cột (thương hiệu bên trái, thẻ kính mờ bên phải), màn hẹp chỉ còn logo và thẻ. Luôn dùng bộ Tối (`data-auth`, globals.css). */
export function AuthShell({ titleId, title, lead, icon, children }: {
  titleId: string;
  title: string;
  lead?: ReactNode;
  icon?: keyof typeof ICONS;
  children?: ReactNode;
}) {
  return (
    <main data-auth className="relative isolate flex flex-1 items-center overflow-clip rounded-3xl bg-brand-bg">
      {/* Nền lưới mờ và quầng xanh ngọc */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(var(--color-grid)_1px,transparent_1px),linear-gradient(90deg,var(--color-grid)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-32 -z-10 size-[420px] rounded-full bg-brand/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -bottom-40 -z-10 size-[380px] rounded-full bg-brand/10 blur-3xl" />

      {/* Hai cột gom trong khung giữa tối đa 1120px để cụm thương hiệu và thẻ form đứng gần nhau trên màn rộng;
          footer pháp lý vẫn ở đáy nhờ #content (min-h-dvh, flex-col) và Footer mt-auto trong app/layout.tsx */}
      <div className="mx-auto my-auto grid w-full max-w-[1120px] grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-14 lg:px-10">
        <BrandPanel />

        <div className="flex flex-col items-center gap-6 lg:col-span-5 lg:items-end">
          <FinMamLogo size="md" className="lg:hidden" />
          <section
            aria-labelledby={titleId}
            className="mx-auto flex w-full max-w-[440px] flex-col gap-5 lg:mr-0 lg:ml-auto rounded-2xl border border-brand/20 bg-brand-card p-6 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-8"
          >
            {icon && (
              <span className={`grid size-12 place-items-center self-center rounded-full ${icon === "clock" ? "bg-event-soft text-event" : "bg-pos-soft text-pos"}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {ICONS[icon]}
                </svg>
              </span>
            )}
            <div className="flex flex-col gap-1.5 text-center">
              <h1 id={titleId} className="m-0 font-brand text-[28px] font-extrabold tracking-tight text-fg">{title}</h1>
              {lead && <p className="m-0 leading-relaxed text-fg-2">{lead}</p>}
            </div>
            {children}
          </section>
        </div>
      </div>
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
