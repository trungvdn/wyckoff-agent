import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ReauthDialog } from "@/components/auth/ReauthDialog";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusProvider } from "@/components/layout/StatusContext";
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

export const metadata: Metadata = {
  title: { default: "Wyckoff Agent", template: "%s · Wyckoff Agent" },
  description: "Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff: pha, sự kiện, kịch bản và hỏi agent.",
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
      className={`${plexSans.variable} ${plexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <StatusProvider>
          <div className="xl:flex">
            <Sidebar />
            <div id="content" className="mx-auto flex max-w-[1384px] min-w-0 flex-1 flex-col gap-4 p-4 sm:gap-5 sm:px-7 sm:pt-6 sm:pb-8">
              <Suspense fallback={<div className="h-11" />}>
                <Header />
              </Suspense>
              {children}
              <Footer />
            </div>
          </div>
        </StatusProvider>
        <ReauthDialog />
      </body>
    </html>
  );
}
