import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Montserrat, Nunito } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ReauthDialog } from "@/components/auth/ReauthDialog";
import { AppPageMemory } from "@/components/settings/AppPageMemory";
import { SupportWidget } from "@/components/common/SupportWidget";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { PageNotice } from "@/components/layout/PageNotice";
import { PageTitle } from "@/components/layout/PageTitle";
import { PageTransition } from "@/components/layout/PageTransition";
import { QuoteProvider } from "@/components/layout/QuoteContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusProvider } from "@/components/layout/StatusContext";
import { FrameRoot } from "@/components/layout/FrameRoot";
import { TelemetryRoot } from "@/components/layout/TelemetryRoot";
import { DOCK_SCRIPT } from "@/lib/dock";
import { PORTFOLIO_VIEW_SCRIPT } from "@/lib/portfolioView";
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

// Chữ logo Paper2Pro: không chân, bo tròn, đậm
const nunito = Nunito({
  subsets: ["latin", "vietnamese"],
  weight: ["800"],
  variable: "--font-nunito",
  display: "swap",
});

// Chữ mục menu chính trên thanh điều hướng (hình học, gần Gotham của IBKR)
const navFont = Montserrat({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600"],
  variable: "--font-nav",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Paper2Pro - Học vững kiến thức, Thực chiến an toàn", template: "%s · Paper2Pro" },
  applicationName: "Paper2Pro",
  description: "Paper2Pro: học vững kiến thức, thực chiến an toàn. Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff, khóa học và đầu tư giả lập.",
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
      className={`${plexSans.variable} ${plexMono.variable} ${nunito.variable} ${navFont.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: DOCK_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SUPPORT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: PORTFOLIO_VIEW_SCRIPT }} />
      </head>
      <body>
        <StatusProvider>
          <QuoteProvider>
          {/* Bố cục kiểu Client Portal IBKR (05/12/2026): dải chỉ số và menu ngang ghim ở đỉnh (Sidebar), vùng nội dung tràn
              ngang với lề 16px (24px từ 640px) gồm tiêu đề trang, hàng tab con, nội dung; thanh chân trang mảnh sát đáy.
              Trang đọc chữ dài tự giới hạn bề rộng ở chính trang đó. Cao tối thiểu bằng màn hình để Footer nằm sát đáy */}
          <FrameRoot>
            <Sidebar />
            <div id="content" className="app-frame flex min-w-0 flex-1 flex-col gap-4 px-4 pt-5 pb-8 sm:px-6 sm:pt-6">
              <PageNotice />
              <PageTitle />
              <Suspense fallback={<div className="h-11" />}>
                <Header />
              </Suspense>
              <PageTransition>{children}</PageTransition>
            </div>
            <Footer />
          </FrameRoot>
          </QuoteProvider>
        </StatusProvider>
        <ReauthDialog />
        <Suspense fallback={null}><AppPageMemory /></Suspense>
        {/* Nút Hỗ trợ và góp ý (docs/feedback.md): mọi trang có menu, ẩn ở trang đăng nhập, văn bản pháp lý (isBarePage) */}
        <SupportWidget />
        {/* Lỗi JavaScript và trang xem gửi Application Insights khi máy chủ bật (docs/monitoring.md#trình-duyệt) */}
        <TelemetryRoot />
      </body>
    </html>
  );
}
