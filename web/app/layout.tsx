import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Nunito } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ReauthDialog } from "@/components/auth/ReauthDialog";
import { SupportWidget } from "@/components/common/SupportWidget";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { PageTransition } from "@/components/layout/PageTransition";
import { QuoteProvider } from "@/components/layout/QuoteContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusProvider } from "@/components/layout/StatusContext";
import { TelemetryRoot } from "@/components/layout/TelemetryRoot";
import { DOCK_SCRIPT } from "@/lib/dock";
import { SUPPORT_SCRIPT } from "@/lib/support";
import { parseChoice, THEME_COLOR, THEME_COOKIE, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// next/font tải font lúc build và tự host (không gọi Google Fonts lúc chạy)
const plexSans = IBM_Plex_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

// Chữ logo Mamola: không chân, bo tròn, đậm
const nunito = Nunito({
  subsets: ["latin", "vietnamese"],
  weight: ["800"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Mamola - Học vững kiến thức, Thực chiến an toàn", template: "%s · Mamola" },
  applicationName: "Mamola",
  description: "Mamola: học vững kiến thức, thực chiến an toàn. Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff, khóa học và đầu tư giả lập.",
};

/** Lựa chọn giao diện (#73) từ cookie do API đặt lúc lưu cài đặt và lúc đăng nhập; chưa có thì Tối. */
async function themeChoice() {
  return parseChoice((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  const choice = await themeChoice();
  if (choice === "system") {
    return {
      colorScheme: "light dark",
      themeColor: [
        { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
        { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
      ],
    };
  }
  return { colorScheme: choice, themeColor: THEME_COLOR[choice] };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const choice = await themeChoice();
  // `data-theme` là bộ màu thực dùng; với "Theo hệ thống" script trong <head> sửa lại trước khi vẽ nên bỏ cảnh báo hydrate
  return (
    <html
      lang="vi"
      data-theme-choice={choice}
      data-theme={choice === "light" ? "light" : "dark"}
      suppressHydrationWarning
      className={`${plexSans.variable} ${plexMono.variable} ${nunito.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: DOCK_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SUPPORT_SCRIPT }} />
      </head>
      <body>
        <StatusProvider>
          <QuoteProvider>
          <div className="menu-side:flex">
            <Sidebar />
            {/* Khung chuẩn của mọi trang, theo trang Bảng giá: tràn hết chiều ngang còn lại cạnh thanh bên (không giới hạn
                bề rộng, không căn giữa), lề ngang 16px ở mọi cỡ màn hình nên Header, thẻ và bảng thẳng mép; thu gọn hay mở
                rộng thanh bên thì vùng này tự co giãn. Trang đọc chữ dài tự giới hạn bề rộng ở chính trang đó.
                Cao tối thiểu bằng màn hình để Footer (mt-auto) nằm sát đáy ở trang ngắn */}
            <div id="content" className="flex min-h-dvh w-full min-w-0 flex-1 flex-col gap-4 p-4 sm:gap-5 sm:pt-6 sm:pb-8">
              <Suspense fallback={<div className="h-11" />}>
                <Header />
              </Suspense>
              <PageTransition>{children}</PageTransition>
              <Footer />
            </div>
          </div>
          </QuoteProvider>
        </StatusProvider>
        <ReauthDialog />
        {/* Nút Hỗ trợ và góp ý (docs/feedback.md): mọi trang có menu, ẩn ở trang đăng nhập, văn bản pháp lý (isBarePage) */}
        <SupportWidget />
        {/* Lỗi JavaScript và trang xem gửi Application Insights khi máy chủ bật (docs/monitoring.md#trình-duyệt) */}
        <TelemetryRoot />
      </body>
    </html>
  );
}
