import { NextResponse, type NextRequest } from "next/server";
import { ACCOUNT_HREF, ACCOUNT_SECURITY_HREF, ACTIVATE_HREF, CONSENT_HREF, FACEBOOK_SIGNUP_HREF, FORGOT_HREF, GOOGLE_SIGNUP_HREF, INTRO_HREF, LOGIN_HREF, MFA_HREF, PAPER_BOARD_HREF, RESET_HREF, SESSION_COOKIE, SIGNUP_HREF, SLIDE_FRAME_HREF, TODAY_HREF, TRIAL_COOKIE, QUESTS_PREVIEW_HREF, TREE_PREVIEW_HREF, TRIAL_START_HREF, VERIFY_HREF, isLegalPath, isPaperPage, isSharePage, isSoonPage, isTrialPage, safeNext } from "@/lib/market";

const API_URL = process.env.WYCKOFF_API_URL || "http://127.0.0.1:8000";

/**
 * Chuyển về /dang-nhap khi máy chủ có bật đăng nhập mà phiên không hợp lệ, và về /dong-y khi đã đăng nhập
 * nhưng chưa đồng ý điều khoản bản hiện hành (#40). Đây chỉ là bước điều hướng: việc khóa dữ liệu nằm ở
 * FastAPI (/api/* trả 401 hoặc 403), nên proxy lỗi cũng không làm lộ dữ liệu.
 *
 * Người chưa đăng nhập mở trang chủ thì tới trang giới thiệu /gioi-thieu (công khai, ai cũng xem được).
 * Chơi thử (#88): người chưa đăng nhập mở Đầu tư giả lập thì tới /bat-dau (khi máy chủ bật chơi thử);
 * người đang chơi thử chỉ mở Đầu tư giả lập, Thị trường và các trang tài khoản, trang khác chuyển tới Đăng ký.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isLegalPath(pathname)) return NextResponse.next(); // văn bản pháp lý xem được khi chưa đăng nhập
  if (pathname === INTRO_HREF) return NextResponse.next(); // trang giới thiệu công khai, ai cũng xem được
  // Link trong email (xác minh, đặt lại mật khẩu) dùng được dù đang đăng nhập hay chưa (#34)
  if (pathname === VERIFY_HREF || pathname === RESET_HREF) return NextResponse.next();
  // Khung slide cho script dựng video: trang rỗng, không gọi API, nội dung do script đẩy vào (#37)
  if (pathname === SLIDE_FRAME_HREF) return NextResponse.next();
  // Thẻ chia sẻ (#86): trang, ảnh xem trước và ảnh dọc công khai; FastAPI chỉ trả số liệu đã chụp của thẻ
  if (isSharePage(pathname)) return NextResponse.next();
  // Trang xem thử hiệu ứng Cây Hạt Mầm: chỉ bản dev (bản production trả 404), không gọi API
  if (process.env.NODE_ENV !== "production" && (pathname === TREE_PREVIEW_HREF || pathname === QUESTS_PREVIEW_HREF)) return NextResponse.next();
  const cookie = [SESSION_COOKIE, TRIAL_COOKIE].flatMap((name) => {
    const value = request.cookies.get(name)?.value;
    return value ? [`${name}=${value}`] : [];
  }).join("; ");
  let session: { enabled: boolean; authenticated: boolean; soon_pages?: boolean; analysis_demo_only?: boolean; consent_pending?: boolean; mfa_setup_required?: boolean; trial?: object | null; trial_enabled?: boolean };
  try {
    const res = await fetch(`${API_URL}/api/auth/session`, {
      headers: cookie ? { Cookie: cookie } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    session = await res.json();
  } catch {
    return NextResponse.next(); // API chưa chạy: để trang tự báo lỗi kết nối
  }
  // Đăng nhập, đăng ký, quên mật khẩu: chỉ cho người chưa đăng nhập; đã đăng nhập thì chuyển tới trang đích
  // Kích hoạt bằng mã mời (#98): chưa có phiên đăng nhập (cookie riêng chỉ gửi kèm /api/auth/activate*)
  const onLogin = pathname === LOGIN_HREF || pathname === SIGNUP_HREF || pathname === GOOGLE_SIGNUP_HREF || pathname === FACEBOOK_SIGNUP_HREF || pathname === FORGOT_HREF
    || pathname === ACTIVATE_HREF;
  const onConsent = pathname === CONSENT_HREF;
  const onStart = pathname === TRIAL_START_HREF;
  const to = (href: string) => NextResponse.redirect(new URL(href, request.url));
  if (session.enabled && session.authenticated && session.consent_pending) {
    if (onConsent) return NextResponse.next();
    const url = new URL(CONSENT_HREF, request.url);
    const target = onLogin ? safeNext(request.nextUrl.searchParams.get("next")) : pathname + search;
    if (target !== "/") url.searchParams.set("next", target);
    return NextResponse.redirect(url);
  }
  // Admin chưa bật hai lớp khi máy chủ bắt buộc (#78): chỉ dùng được trang Tài khoản để bật
  if (session.enabled && session.authenticated && session.mfa_setup_required && pathname !== ACCOUNT_HREF && pathname !== ACCOUNT_SECURITY_HREF) {
    return NextResponse.redirect(new URL(MFA_HREF, request.url));
  }
  // Hôm nay (/), Lọc cổ phiếu, Danh mục chưa mở cho người dùng: chỉ admin vào; người dùng về Bảng giá Đầu tư giả lập (menu ghi "Sắp ra mắt", WYCKOFF_SOON_PAGES).
  // Phân tích cổ phiếu chỉ mở mã DEMO (WYCKOFF_ANALYSIS_DEMO_ONLY) thì vào được; mã khác trang tự báo
  if (session.enabled && session.authenticated && session.soon_pages && (pathname === TODAY_HREF || isSoonPage(pathname, session.analysis_demo_only))) return to(PAPER_BOARD_HREF);
  if (!session.enabled || session.authenticated) {
    if (onStart) return to(PAPER_BOARD_HREF); // đã có tài khoản: về trang mặc định như sau khi đăng nhập
    if (!onLogin) return NextResponse.next(); // /dong-y khi đã đồng ý: trang tự chuyển tiếp
    return to(safeNext(request.nextUrl.searchParams.get("next")));
  }
  if (session.trial) {
    if (onStart || pathname === TODAY_HREF) return to(PAPER_BOARD_HREF);
    if (onLogin || isTrialPage(pathname)) return NextResponse.next();
    return to(SIGNUP_HREF); // mục cần tài khoản: mời đăng ký
  }
  if (onLogin) return NextResponse.next();
  if (pathname === TODAY_HREF) return to(INTRO_HREF); // khách mở trang chủ: xem trang giới thiệu trước
  if (session.trial_enabled && (onStart || pathname === TODAY_HREF || isPaperPage(pathname))) {
    return onStart ? NextResponse.next() : to(TRIAL_START_HREF);
  }
  const url = new URL(LOGIN_HREF, request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Bỏ qua /api (FastAPI tự kiểm tra), file tĩnh của Next, hình minh họa trong public/illustrations (#88) và icon (dùng cho healthcheck của Docker)
  matcher: ["/((?!api/|_next/|illustrations/|images/|mascot/|icon.png|favicon.ico).*)"],
};
