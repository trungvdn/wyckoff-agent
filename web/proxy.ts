import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_HREF, LOGIN_HREF, SESSION_COOKIE, isLegalPath, safeNext } from "@/lib/market";

const API_URL = process.env.WYCKOFF_API_URL || "http://127.0.0.1:8000";

/**
 * Chuyển về /dang-nhap khi máy chủ có bật đăng nhập mà phiên không hợp lệ, và về /dong-y khi đã đăng nhập
 * nhưng chưa đồng ý điều khoản bản hiện hành (#40). Đây chỉ là bước điều hướng: việc khóa dữ liệu nằm ở
 * FastAPI (/api/* trả 401 hoặc 403), nên proxy lỗi cũng không làm lộ dữ liệu.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isLegalPath(pathname)) return NextResponse.next(); // văn bản pháp lý xem được khi chưa đăng nhập
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let session: { enabled: boolean; authenticated: boolean; consent_pending?: boolean };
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
  const onConsent = pathname === CONSENT_HREF;
  if (session.enabled && session.authenticated && session.consent_pending) {
    if (onConsent) return NextResponse.next();
    const url = new URL(CONSENT_HREF, request.url);
    const target = onLogin ? safeNext(request.nextUrl.searchParams.get("next")) : pathname + search;
    if (target !== "/") url.searchParams.set("next", target);
    return NextResponse.redirect(url);
  }
  if (!session.enabled || session.authenticated) {
    if (!onLogin) return NextResponse.next(); // /dong-y khi đã đồng ý: trang tự chuyển tiếp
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
