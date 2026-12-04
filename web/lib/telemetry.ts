// Giám sát trình duyệt bằng Application Insights (docs/monitoring.md#trình-duyệt): lỗi JavaScript, promise bị từ chối
// không bắt, lỗi trong error boundary, trang đã xem. Chỉ nạp SDK khi máy chủ bật (GET /api/telemetry có connection string).
//
// Không gửi: đường dẫn thật (mã cổ phiếu, mã giải, token chia sẻ, mã hóa đơn đổi thành mẫu route), query, trang trước,
// tiêu đề trang, IP (đặt 0.0.0.0 nên Azure không suy ra vị trí), lời gọi /api (tắt theo dõi fetch, XHR). Không dùng cookie
// hay localStorage, sessionStorage. Người dùng chỉ có ID ẩn danh do server băm HMAC, giống phía API.
import { getTelemetryConfig } from "./api";

type Sdk = import("@microsoft/applicationinsights-web").ApplicationInsights;

/** Đoạn đường dẫn là dữ liệu riêng hoặc định danh: thay bằng tên tham số. Thứ tự quan trọng (mục cụ thể trước). */
const ROUTES: [RegExp, string][] = [
  [/^\/co-phieu\/[^/]+/, "/co-phieu/[symbol]"],
  [/^\/chia-se\/[^/]+/, "/chia-se/[token]"],
  [/^\/giai-dau\/nhan-vat(?=\/|$)/, "/giai-dau/nhan-vat"],
  [/^\/giai-dau\/[^/]+/, "/giai-dau/[code]"],
  [/^\/goi-dang-ky\/hoa-don\/[^/]+/, "/goi-dang-ky/hoa-don/[id]"],
];

/** Mẫu route của một đường dẫn: `/co-phieu/HPG/co-ban` -> `/co-phieu/[symbol]/co-ban`. Khóa học giữ nguyên mã bài
 *  (nội dung công khai, cần cho phễu học). Đường lạ do người dùng gõ chỉ giữ tối đa 3 đoạn, mỗi đoạn 40 ký tự. */
export function routePattern(pathname: string): string {
  const path = (pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  for (const [re, name] of ROUTES) {
    if (re.test(path)) return path.replace(re, name);
  }
  return "/" + path.split("/").filter(Boolean).slice(0, 3).map((s) => s.slice(0, 40)).join("/");
}

/** URL cùng origin trong chuỗi (thông báo lỗi, stack, errorSrc): bỏ query, hash; trang đổi sang mẫu route, file
 *  `/_next/...` giữ nguyên đường dẫn để đọc stack. URL ngoài origin giữ nguyên (CDN, extension của trình duyệt). */
export function scrubUrls(text: string, origin: string): string {
  const esc = origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`${esc}(?=[/?#\\s"':)]|$)(/[^\\s?#"')]*)?(\\?[^\\s#"')]*)?(#[^\\s"')]*)?`, "g"), (_m, path = "/") =>
    origin + (path.startsWith("/_next/") ? path : routePattern(path)),
  );
}

function scrubDeep(value: unknown, origin: string): unknown {
  if (typeof value === "string") return scrubUrls(value, origin);
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, origin));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrubDeep(v, origin);
    return out;
  }
  return value;
}

let sdk: Sdk | null = null;
let starting: Promise<void> | null = null;
let user: string | null = null;
// Lỗi, trang xem trước khi SDK nạp xong (hoặc khi đang tắt: bỏ khi biết chắc tắt)
let queue: ((s: Sdk) => void)[] = [];
let disabled = false;

function run(fn: (s: Sdk) => void) {
  if (sdk) fn(sdk);
  else if (!disabled && queue.length < 50) queue.push(fn);
}

function setUser(s: Sdk, id: string | null | undefined) {
  if (!id || id === user) return;
  user = id;
  s.setAuthenticatedUserContext(id, undefined, false);   // không lưu cookie
}

async function load(): Promise<void> {
  const cfg = await getTelemetryConfig().catch(() => null);
  if (!cfg?.connection_string) {
    disabled = true;
    queue = [];
    return;
  }
  const { ApplicationInsights } = await import("@microsoft/applicationinsights-web");
  const ai = new ApplicationInsights({
    config: {
      connectionString: cfg.connection_string,
      disableCookiesUsage: true,
      isStorageUseDisabled: true,
      enableSessionStorageBuffer: false,   // mặc định SDK giữ hàng đợi gửi trong sessionStorage
      disableAjaxTracking: true,
      disableFetchTracking: true,
      disableCorrelationHeaders: true,
      enableUnhandledPromiseRejectionTracking: true,
      enableAutoRouteTracking: false,   // TelemetryRoot tự gửi trang xem theo usePathname, đã đổi sang mẫu route
      autoTrackPageVisitTime: false,
    },
  });
  ai.loadAppInsights();
  ai.addTelemetryInitializer((item) => {
    const data = (item.baseData ?? {}) as Record<string, unknown>;
    // Trang xem: trackPage đã đặt tên theo đường dẫn lúc gọi (trang chuyển hướng ngay vẫn giữ tên của nó), chỉ lọc lại
    // phòng khi gọi từ chỗ khác; bản ghi khác lấy trang đang mở
    const route = item.baseType === "PageviewData" && typeof data.name === "string"
      ? routePattern(data.name)
      : routePattern(location.pathname);
    item.tags = { ...item.tags, "ai.operation.name": route, "ai.location.ip": "0.0.0.0" };
    if (item.baseType === "PageviewData") {
      data.name = route;
      data.uri = route;
    } else if ("uri" in data) {
      data.uri = route;
    }
    delete data.refUri;
    // Thuộc tính tùy biến nằm ở item.data (SDK gộp vào properties lúc gửi), của SDK ở baseData.properties
    for (const props of [data.properties, item.data] as (Record<string, unknown> | undefined)[]) {
      if (props) {
        delete props.refUri;
        delete props.url;
      }
    }
    // Lỗi: thông báo, stack, errorSrc có thể chứa URL trang kèm query (?ma=HPG)
    if (item.baseType === "ExceptionData") {
      for (const key of ["exceptions", "properties"]) {
        if (data[key]) data[key] = scrubDeep(data[key], location.origin);
      }
      if (item.data) item.data = scrubDeep(item.data, location.origin) as typeof item.data;
    }
    return true;
  });
  setUser(ai, cfg.user);
  sdk = ai;
  const pending = queue;
  queue = [];
  pending.forEach((fn) => fn(ai));
}

/** Gọi một lần khi giao diện mở (TelemetryRoot). Lỗi mạng thì coi như tắt, không thử lại. */
export function startTelemetry(): Promise<void> {
  starting ??= load().catch(() => {
    disabled = true;
    queue = [];
  });
  return starting;
}

/** Trang xem: chỉ mẫu route. Sau đăng nhập lấy lại ID ẩn danh (lần đầu nạp có thể chưa đăng nhập). */
export function trackPage(pathname: string) {
  const route = routePattern(pathname);
  run((s) => s.trackPageView({ name: route, uri: route }));
  if (sdk && !user) {
    getTelemetryConfig()
      .then((cfg) => sdk && setUser(sdk, cfg.user))
      .catch(() => {});
  }
}

/** Lỗi dựng trang bắt được ở error.tsx: React không đưa lỗi đã bắt lên window.onerror nên phải gửi tay. */
export function reportError(error: Error & { digest?: string }, boundary: string) {
  console.error(error);
  run((s) =>
    s.trackException({ exception: error, severityLevel: 3 }, { boundary, ...(error.digest ? { digest: error.digest } : {}) }),
  );
}
