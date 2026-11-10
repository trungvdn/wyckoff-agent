import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_HREF, SESSION_COOKIE, safeNext } from "@/lib/market";

const API_URL = process.env.WYCKOFF_API_URL || "http://127.0.0.1:8000";

/**
 * Chuyển về /dang-nhap khi máy chủ có bật đăng nhập mà phiên không hợp lệ. Đây chỉ là bước điều hướng:
 * việc khóa dữ liệu nằm ở FastAPI (mọi /api/* trả 401), nên proxy lỗi cũng không làm lộ dữ liệu.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let session: { enabled: boolean; authenticated: boolean };
  try {
    const res = await fetch(`${API_URL}/api/auth/session`, {
      headers: token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    session = await res.json();
  } catch {
    return NextResponse.next(); // API chưa chạy: để trang tự báo lỗi kết nối
  }
  const onLogin = pathname === LOGIN_HREF;
  if (!session.enabled || session.authenticated) {
    if (!onLogin) return NextResponse.next();
    return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url));
  }
  if (onLogin) return NextResponse.next();
  const url = new URL(LOGIN_HREF, request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Bỏ qua /api (FastAPI tự kiểm tra), file tĩnh của Next và icon (dùng cho healthcheck của Docker)
  matcher: ["/((?!api/|_next/|icon.svg|favicon.ico).*)"],
};
