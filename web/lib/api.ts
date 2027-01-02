// Gọi API FastAPI. Trên server: gọi thẳng WYCKOFF_API_URL. Trên trình duyệt: đường dẫn tương đối /api/*
// được next.config.ts chuyển tiếp (rewrite) sang FastAPI, nên không cần CORS.
import { redirect } from "next/navigation";
import { ACCOUNT_SECURITY_HREF, CONSENT_HREF, LOGIN_HREF, MFA_HREF, SESSION_COOKIE, TRIAL_COOKIE } from "./market";
import { nextPaperSeq, publishPaper } from "./paperSummary";
import { shareInflight } from "./shareInflight";
import type { MyReadingPlan, PlanView, PositionSize } from "./readingPlan";
import type { FundamentalQuick, WyckoffQuick } from "./quick";
import type { WyckoffOverview } from "./overview";
import type { WyckoffBreadth } from "./stageBreadth";
import type { HoldingView } from "./holding";
import type { DividendChoice, DividendCompare } from "./dividends";
import type { Avatar, AvatarMedal } from "./avatar";
import type { FeedbackInput } from "./feedback";
import type { DuelRoom, DuelRoundResponse } from "./games/duel";
import type { DuelOrder } from "./games/duelClassic";
import type { ArcadeLobby, GameBoard, InventoryItem, PlayResult, SeedWallet } from "./games/arcade";
import type { CompassHome, CompassPlaced, CompassRun, Coins } from "./games/compass";
import type { CycleHome, CycleRun, PhaseId, ShockChoice, Weights } from "./games/cycle";
import type { OrderHome, OrderPlaced, OrderRun } from "./games/order";
import type { PulsePlots, PulsePractice, PulseSimulation, PulseSummary, PulseView } from "./games/pulse";
import type { ReplayRoundResponse } from "./games/replay";
import type { AgendaData, HeatMapData, ImpactData, LabSeries } from "./macroLab";
import type { TodayData } from "./today";
import type { FeedbackStatus } from "./types";
import type { CertExam, CertExamResult, Certificate, CertificatesView, CertPreview, CertVerify, FacebookPending, GooglePending, Journey, NotificationDetail, NotificationPage, NotificationSummary, TelemetryConfig } from "./types";
import type { ChartNote, LocalNote, NewNote, NotePatch } from "./chartNotes";
import type { Drawing, DrawingChanges } from "./drawings";
import type { AccountInfo, ActivationInfo, AlertPreview, BrokerAccount, BrokerPreview, BrokerStatus, BrokerSyncResult, AlertSettings, OrderBook, OrderCheck, OrderInput, OrderResult, HoldingRules, TradingLimits, TradingStatus, RealtimeBar, RealtimeDepth, DepthTick, RealtimeStatus, MfaCodes, MfaSetup, MfaStatus, IndicatorSeries, Analysis, Billing, ConsentStatus, LegalDoc, LegalDocSummary, Invoice, Order, Subscription, SubscriptionWithAccess, AdminData, AdminUserDetail, InviteRequest, AskQuota, AskResponse, AskTurn, ChapterQuiz, CourseLesson, CourseLinks, CourseOutline, CourseProgress, CourseSummary, Exercise, ExerciseListItem, ClosedHoldings, ForwardTest, NewForwardPosition, ExerciseMark, ExerciseSet, ExerciseResult, Explanation, Quiz, QuizChecked, QuizGraded, PracticeExam, PracticeGraded, HoldingBuy, HoldingFields, MacroOverview, MacroRegion, MarketBreadth, MarketForeign, MarketIndexDaily, MarketIndices, MarketIntraday5D, MarketOverview, MarketSession, Portfolio, RuleItem, RuleSetInfo, RuleSets, ListGroup, SymbolList, Watchlist, SavedFilter, ScanCandles, ScanData, ScanHistoryData, ScanProgress, SessionInfo, Timeframe, ProfileResponse, UserSettings, PaperAssetPeriod, PaperAssets, PaperBoard, PaperBoardGroup, PaperBoardList, PaperBoardLists, PaperCandles, PaperChartData, PaperCheckInput, PaperCheck, PaperHistory, PaperHistoryPeriod, PaperTradeDetail, PaperModifyCheck, PaperKind, PaperOrder, PaperOrderInput, PaperOverview, PaperPortfolio, PaperRebalance, PaperScenario, PaperQuote, PaperRules, PaperRulesOverview, StockSummary, Financials, ImpliedGrowth, Thesis, ThesisView, FinancialMode, SymbolItem, PaperAccountOption, LeagueDetail, LeagueFeed, LeagueFeedItem, LeagueInput, LeagueInvite, LeagueRace, LeagueSummary, LeaguesOverview, ContestsOverview, ContestDetail, ContestRace, ContestRules, Ceremony, CeremonyPalette, CeremonyReaction, CeremonySpeech, CeremonyState, ContestInfo, ContestProfile, ShareCard, ShareCardOwn, AdminContest, AdminContestOrders, AdminContestReview, PartnersInfo, MarketProfile, MarketLiveStocks, MarketStructure, ProFrames, AfterEvents } from "./types";

export const API_URL = process.env.WYCKOFF_API_URL || "http://127.0.0.1:8000";

export class ApiError extends Error {
  /** `code`: mã máy đọc được khi API trả `{detail, code}` (email_unverified, invalid_token, consent_required...). */
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** Trên server: chuyển tiếp cookie phiên (và phiên chơi thử #88) của người dùng sang FastAPI (trình duyệt tự gửi qua rewrite). */
async function sessionHeader(): Promise<Record<string, string>> {
  if (typeof window !== "undefined") return {};
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    const parts = [SESSION_COOKIE, TRIAL_COOKIE].flatMap((name) => {
      const value = jar.get(name)?.value;
      return value ? [`${name}=${value}`] : [];
    });
    return parts.length ? { Cookie: parts.join("; ") } : {};
  } catch {
    return {}; // ngoài phạm vi một request (ví dụ lúc build)
  }
}

/** Phiên hết hạn giữa chừng: về trang đăng nhập, xong thì quay lại trang đang xem. */
function toLogin(): void {
  if (typeof window === "undefined") redirect(LOGIN_HREF);
  const here = window.location.pathname + window.location.search;
  window.location.assign(here === "/" ? LOGIN_HREF : `${LOGIN_HREF}?next=${encodeURIComponent(here)}`);
}

/** Đã đăng nhập nhưng chưa đồng ý điều khoản bản hiện hành (#40): về trang đồng ý, xong thì quay lại. */
function toConsent(): void {
  if (typeof window === "undefined") redirect(CONSENT_HREF);
  const here = window.location.pathname + window.location.search;
  window.location.assign(here === "/" ? CONSENT_HREF : `${CONSENT_HREF}?next=${encodeURIComponent(here)}`);
}

/** Cần bật xác thực hai lớp (#78): về thẻ Bảo mật của trang Tài khoản (đang ở đó thì để trang tự báo lỗi). */
function toMfaSetup(): void {
  if (typeof window === "undefined") redirect(MFA_HREF);
  if (window.location.pathname !== ACCOUNT_SECURITY_HREF) window.location.assign(MFA_HREF);
}

/** Hộp thoại xác nhận lại (#78, `ReauthDialog`) đăng ký ở đây; trả true khi người dùng đã xác nhận. */
let reauthHandler: (() => Promise<boolean>) | null = null;

export function setReauthHandler(fn: (() => Promise<boolean>) | null): void {
  reauthHandler = fn;
}

/** `mfaRedirect` false: lời gọi chỉ để hỏi trạng thái (ẩn, hiện nút), 403 `mfa_setup_required` thành lỗi tại chỗ,
 * không đẩy người dùng sang trang bật hai lớp. */
type RequestOptions = { retried?: boolean; mfaRedirect?: boolean };

async function request<T>(url: string, init?: RequestInit, { retried = false, mfaRedirect = true }: RequestOptions = {}): Promise<T> {
  const cookie = await sessionHeader();
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { Accept: "application/json", ...cookie, ...init?.headers } });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    throw new ApiError(process.env.NODE_ENV === "production"
      ? "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."
      : "Không kết nối được máy chủ phân tích. Kiểm tra `python serve.py` đã chạy chưa.", 503);
  }
  const body = await res.json().catch(() => null);
  // Người chơi thử (#88) gọi route ngoài phạm vi: báo lỗi tại chỗ, không đẩy về trang đăng nhập
  if (res.status === 401 && !url.includes("/api/auth/") && body?.code !== "trial_limited") toLogin();
  if (res.status === 403 && body?.code === "consent_required") toConsent();
  if (res.status === 403 && body?.code === "mfa_setup_required" && mfaRedirect) toMfaSetup();
  // Thao tác nhạy cảm cần nhập lại mật khẩu hoặc mã hai lớp (#78): hỏi rồi gửi lại đúng một lần
  if (res.status === 403 && body?.code === "reauth_required" && !retried && typeof window !== "undefined" && reauthHandler) {
    if (await reauthHandler()) return request<T>(url, init, { retried: true, mfaRedirect });
  }
  if (!res.ok) {
    let msg = body?.detail;
    if (Array.isArray(msg)) msg = msg.map((d: { msg: string }) => d.msg).join("; ");
    // Không có `detail`: lỗi phía máy chủ (5xx) hiện câu dễ hiểu, không lộ mã trạng thái; lỗi khác giữ mã để tra cứu
    const fallback = res.status >= 500 ? "Chưa tải được dữ liệu. Thử lại sau ít phút." : `Yêu cầu không thành công (${res.status}).`;
    throw new ApiError(msg || fallback, res.status, typeof body?.code === "string" ? body.code : undefined);
  }
  return body as T;
}

const base = () => (typeof window === "undefined" ? API_URL : "");
const enc = encodeURIComponent;

export function getSession(signal?: AbortSignal) {
  return request<SessionInfo>(`${base()}/api/auth/session`, { cache: "no-store", signal });
}

/** GET /api/telemetry (docs/monitoring.md#trình-duyệt): rỗng khi máy chủ chưa bật Application Insights. */
export function getTelemetryConfig() {
  return request<TelemetryConfig>(`${base()}/api/telemetry`, { cache: "no-store" }, { mfaRedirect: false });
}

export function login(username: string, password: string) {
  return request<SessionInfo>(`${base()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

/** Bước hai của đăng nhập (#78): mã 6 số hoặc mã khôi phục. */
export function loginMfa(code: string) {
  return request<SessionInfo>(`${base()}/api/auth/login/mfa`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
}

/** Xác nhận lại (#78): `code` khi đã bật hai lớp, không thì `password`. Thẻ Giới hạn an toàn (#76) không biết tài khoản
 *  có bật hai lớp hay không nên gửi cùng một giá trị ở cả hai khóa; server chọn theo tài khoản. */
export function reauth(body: { code?: string; password?: string }) {
  return request<{ reauth_until: string }>(`${base()}/api/auth/reauth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Đăng nhập bằng Google (#34): điều hướng cả trang tới FastAPI (qua rewrite), FastAPI chuyển sang Google rồi về lại.
 *  `intent`: login (đăng nhập, đăng ký), link (gắn vào tài khoản đang đăng nhập), reauth (xác nhận lại khi chưa có
 *  mật khẩu). `next`: trang về sau khi xong. */
export function googleStartHref(intent: "login" | "link" | "reauth", next = "/") {
  return `/api/auth/google/start?intent=${intent}&next=${enc(next)}`;
}

export function getGooglePending(signal?: AbortSignal) {
  return request<GooglePending>(`${base()}/api/auth/google/pending`, { cache: "no-store", signal });
}

export function googleSignup(versions: Record<string, number>, share = "") {
  return request<SessionInfo>(`${base()}/api/auth/google/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ versions, share, confirm: true }),
  });
}

/** Đăng nhập bằng Facebook: như Google nhưng chỉ có `login` và `link` (docs/accounts.md#đăng-nhập-bằng-facebook). */
export function facebookStartHref(intent: "login" | "link", next = "/") {
  return `/api/auth/facebook/start?intent=${intent}&next=${enc(next)}`;
}

export function getFacebookPending(signal?: AbortSignal) {
  return request<FacebookPending>(`${base()}/api/auth/facebook/pending`, { cache: "no-store", signal });
}

/** Email Facebook chưa xác minh: gửi link xác nhận tới email người dùng nhập; luôn trả `{sent: true}`. */
export function facebookSignup(email: string, versions: Record<string, number>, share = "") {
  return request<{ sent: boolean }>(`${base()}/api/auth/facebook/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, versions, share, confirm: true }),
  });
}

export function unlinkFacebook() {
  return request<{ unlinked: boolean }>(`${base()}/api/account/facebook/unlink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
}

export function unlinkGoogle() {
  return request<{ unlinked: boolean }>(`${base()}/api/account/google/unlink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
}

export function getMfa(signal?: AbortSignal) {
  return request<MfaStatus>(`${base()}/api/account/mfa`, { cache: "no-store", signal });
}

function mfaPost<T>(path: string, body: object) {
  return request<T>(`${base()}/api/account/mfa${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const startMfaSetup = () => mfaPost<MfaSetup>("/setup", { confirm: true });
export const enableMfa = (code: string) => mfaPost<MfaCodes>("/enable", { code });
export const newRecoveryCodes = () => mfaPost<MfaCodes>("/recovery", { confirm: true });
export const disableMfa = () => mfaPost<MfaStatus>("/disable", { confirm: true });

export function logout() {
  return request<unknown>(`${base()}/api/auth/logout`, { method: "POST" });
}

export function getAnalysis(symbol: string, tf: Timeframe, opts: { refresh?: boolean; signal?: AbortSignal } = {}) {
  const q = `tf=${tf}${opts.refresh ? "&refresh=true" : ""}`;
  return request<Analysis>(`${base()}/api/analysis/${enc(symbol)}?${q}`, { cache: "no-store", signal: opts.signal });
}

/** Chuỗi của các chỉ báo người dùng chọn; `ids` như "ema-10-20,bb-20-2", cùng thứ tự với `bars`. */
export function getIndicators(symbol: string, tf: Timeframe, ids: string, signal?: AbortSignal) {
  return request<{ last: string; count: number; series: IndicatorSeries }>(`${base()}/api/analysis/${enc(symbol)}/indicators?tf=${tf}&ids=${enc(ids)}`, { cache: "no-store", signal });
}

/** Đa khung: 30 nến ngày, tuần, tháng gộp từ nến ngày. */
export function getProFrames(symbol: string, signal?: AbortSignal) {
  return request<ProFrames>(`${base()}/api/analysis/${enc(symbol)}/frames`, { cache: "no-store", signal });
}

/** Kiểm chứng lịch sử: giá sau mỗi sự kiện; bỏ `kind` thì server chọn loại có nhiều mẫu nhất. */
export function getAfterEvents(symbol: string, q: { kind: string | null; sessions: number; scope: AfterEvents["scope"] }, signal?: AbortSignal) {
  return request<AfterEvents>(`${base()}/api/analysis/${enc(symbol)}/after-events?sessions=${q.sessions}&scope=${q.scope}${q.kind ? `&kind=${enc(q.kind)}` : ""}`, { cache: "no-store", signal });
}

/** Hộp Kế hoạch của bạn: kế hoạch đã lưu, giá đóng cửa để điền sẵn, mốc xác nhận (docs/wyckoff-reading.md) */
export function getReadingPlan(symbol: string, signal?: AbortSignal) {
  return request<PlanView>(`${base()}/api/analysis/${enc(symbol)}/plan`, { cache: "no-store", signal });
}

/** Popup Phân tích Wyckoff ở biểu đồ Đặt lệnh; tính lượt xem như `getAnalysis` */
export function getWyckoffQuick(symbol: string, signal?: AbortSignal) {
  return request<WyckoffQuick>(`${base()}/api/analysis/${enc(symbol)}/quick`, { cache: "no-store", signal });
}

/** Popup Phân tích cơ bản ở biểu đồ Đặt lệnh */
export function getFundamentalQuick(symbol: string, signal?: AbortSignal) {
  return request<FundamentalQuick>(`${base()}/api/stocks/${enc(symbol)}/financials/quick`, { cache: "no-store", signal });
}

/** Toàn cảnh Wyckoff: mã theo vùng của chu kỳ, từ lượt quét gần nhất */
export function getWyckoffOverview() {
  return request<WyckoffOverview>(`${base()}/api/wyckoff/overview`, { cache: "no-store" });
}

/** Tỷ lệ mã theo xu hướng qua 250 phiên và giai đoạn theo ngành của Toàn cảnh Wyckoff */
export function getWyckoffBreadth() {
  return request<WyckoffBreadth>(`${base()}/api/wyckoff/breadth`, { cache: "no-store" });
}

/** Thử nắm giữ: mua vào từng phiên trong lịch sử rồi giữ `sessions` phiên. Số tiền đang nhập không gửi đi */
export function getHolding(symbol: string, sessions: number, signal?: AbortSignal) {
  return request<HoldingView>(`${base()}/api/stocks/${enc(symbol)}/holding?sessions=${sessions}`, { cache: "no-store", signal });
}

/** Cổ tức hay gửi tiết kiệm: mọi số là tỷ lệ trên vốn. Số vốn đang nhập không gửi đi */
export function getDividendCompare(c: DividendChoice, signal?: AbortSignal) {
  const q = new URLSearchParams({ years: String(c.years), reinvest: String(c.reinvest), tax: String(c.tax) });
  if (c.rate != null) q.set("rate", String(c.rate));
  return request<DividendCompare>(`${base()}/api/stocks/${enc(c.symbol)}/dividends-vs-deposit?${q}`, { cache: "no-store", signal });
}

/** Khối lượng theo mức lỗ chịu được: vốn gửi bằng thân JSON, máy chủ không lưu */
export function postPositionSize(symbol: string, body: { entry: number; stop: number; capital_vnd: number; risk_pct: number }, signal?: AbortSignal) {
  return request<PositionSize>(`${base()}/api/analysis/${enc(symbol)}/position-size`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  });
}

/** Lưu Kế hoạch của bạn theo tài khoản; không gửi vốn */
export function saveReadingPlan(symbol: string, body: { entry: number; stop: number; risk_pct: number; notify_confirm: boolean; notify_stop: boolean; notify_change: boolean }) {
  return request<MyReadingPlan>(`${base()}/api/analysis/${enc(symbol)}/plan`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function deleteReadingPlan(symbol: string) {
  return request<null>(`${base()}/api/analysis/${enc(symbol)}/plan`, { method: "DELETE" });
}

/** Ghi chú của người đang đăng nhập trên biểu đồ một mã (#113, wyckoff/chart_notes.py) */
export function getChartNotes(symbol: string, signal?: AbortSignal) {
  return request<{ symbol: string; notes: ChartNote[] }>(`${base()}/api/analysis/${enc(symbol)}/notes`, { cache: "no-store", signal });
}

export function addChartNote(symbol: string, note: NewNote) {
  return request<ChartNote>(`${base()}/api/analysis/${enc(symbol)}/notes`, jsonBody("POST", note));
}

export function updateChartNote(symbol: string, id: number, patch: NotePatch) {
  return request<ChartNote>(`${base()}/api/analysis/${enc(symbol)}/notes/${id}`, jsonBody("PATCH", patch));
}

export function collapseChartNotes(symbol: string, collapsed: boolean) {
  return request<null>(`${base()}/api/analysis/${enc(symbol)}/notes/collapsed`, jsonBody("PUT", { collapsed }));
}

export function deleteChartNote(symbol: string, id: number) {
  return request<null>(`${base()}/api/analysis/${enc(symbol)}/notes/${id}`, { method: "DELETE" });
}

/** Nét vẽ của người đang đăng nhập trên biểu đồ một mã, một khung thời gian (wyckoff/chart_drawings.py) */
export function getChartDrawings(symbol: string, tf: Timeframe) {
  return request<{ symbol: string; timeframe: Timeframe; drawings: Drawing[] }>(`${base()}/api/analysis/${enc(symbol)}/drawings?tf=${tf}`, { cache: "no-store" });
}

export function saveChartDrawings(symbol: string, changes: DrawingChanges) {
  return request<null>(`${base()}/api/analysis/${enc(symbol)}/drawings`, jsonBody("POST", changes));
}

export function importChartNotes(notes: LocalNote[]) {
  return request<{ added: number }>(`${base()}/api/chart-notes/import`, jsonBody("POST", { notes }));
}

export function getMarket(signal?: AbortSignal) {
  return request<MarketOverview>(`${base()}/api/market`, { cache: "no-store", signal });
}

/** Độ rộng, bản đồ nhiệt, đóng góp điểm, ngành, sức khỏe thị trường của phiên đã đóng mới nhất (wyckoff/market_breadth.py). */
/** Khung 5D của biểu đồ VN-Index: nến 15 phút của 5 phiên gần nhất. */
export function getMarketIntraday5D(signal?: AbortSignal) {
  return request<MarketIntraday5D>(`${base()}/api/market/intraday-5d`, { cache: "no-store", signal });
}

/** Khối lượng theo vùng điểm của VN-Index từ `from` tới `to` (ngày ISO, gồm hai đầu). */
export function getMarketProfile(from: string, to: string, signal?: AbortSignal) {
  return request<MarketProfile>(`${base()}/api/market/profile?from=${from}&to=${to}`, { cache: "no-store", signal });
}

/** Trang Hôm nay: mọi phần trong một lần gọi, phần lỗi báo riêng. Dữ liệu riêng của người dùng. */
export function getToday(signal?: AbortSignal) {
  return request<TodayData>(`${base()}/api/today`, { cache: "no-store", signal });
}

export function getMarketSession(signal?: AbortSignal) {
  return request<MarketSession>(`${base()}/api/market/session`, { cache: "no-store", signal });
}

/** Giá trong phiên của mọi mã HOSE; 403 khi tài khoản không xem được realtime. `list`: danh sách đang mở, server hỏi dày hơn. */
export function getMarketLiveStocks(signal?: AbortSignal, list?: string) {
  return request<MarketLiveStocks>(`${base()}/api/realtime/market/stocks${list ? `?ds=${encodeURIComponent(list)}` : ""}`, { cache: "no-store", signal });
}

export function getMarketStructure(signal?: AbortSignal) {
  return request<MarketStructure>(`${base()}/api/market/structure`, { cache: "no-store", signal });
}

export function getMarketBreadth(signal?: AbortSignal) {
  return request<MarketBreadth>(`${base()}/api/market/breadth`, { cache: "no-store", signal });
}

/** Khối ngoại toàn HOSE theo phiên và các mã mua ròng, bán ròng nhiều nhất (wyckoff/foreign_flow.py). */
export function getMarketForeign(signal?: AbortSignal) {
  return request<MarketForeign>(`${base()}/api/market/foreign`, { cache: "no-store", signal });
}

export function getMacro(region: MacroRegion) {
  return request<MacroOverview>(`${base()}/api/macro?region=${region}`, { cache: "no-store" });
}

/** Mọi kỳ của một chỉ số kèm số đo từng khoảng (wyckoff/macro_lab.py); `vnindex` để đặt cạnh. */
export function getMacroLab(key: string) {
  return request<LabSeries>(`${base()}/api/macro/lab/${enc(key)}`, { cache: "no-store" });
}
/** Bản đồ nhiệt (wyckoff/macro_heat.py). */
export function getMacroHeat(region: MacroRegion) {
  return request<HeatMapData>(`${base()}/api/macro/heat?region=${region}`, { cache: "no-store" });
}
/** Bảng yếu tố và nhóm ngành (wyckoff/macro_impact.py), chung cho hai trang. */
export function getMacroImpact() {
  return request<ImpactData>(`${base()}/api/macro/impact`, { cache: "no-store" });
}
/** Lịch công bố của cả hai vùng (wyckoff/macro_agenda.py). */
export function getMacroAgenda() {
  return request<AgendaData>(`${base()}/api/macro/agenda`, { cache: "no-store" });
}

/** Lưu bố cục thẻ vĩ mô (#83); `cards: null` về mặc định. Trả lại trang vĩ mô theo bố cục mới. */
export function saveMacroLayout(region: MacroRegion, cards: string[] | null) {
  return request<MacroOverview>(`${base()}/api/macro/layout`, jsonBody("PUT", { region, cards }));
}

export function getPortfolio() {
  return request<Portfolio>(`${base()}/api/portfolio`, { cache: "no-store" });
}

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export function addHolding(symbol: string, fields: HoldingFields) {
  return notifyWatchlist(request<unknown>(`${base()}/api/portfolio`, jsonBody("POST", { symbol, ...fields })));
}

export function updateHolding(symbol: string, fields: HoldingFields) {
  return request<unknown>(`${base()}/api/portfolio/${enc(symbol)}`, jsonBody("PUT", fields));
}

export function deleteHolding(symbol: string) {
  return notifyWatchlist(request<unknown>(`${base()}/api/portfolio/${enc(symbol)}`, { method: "DELETE" }));
}

export function getForwardTest() {
  return request<ForwardTest>(`${base()}/api/forward-test`, { cache: "no-store" });
}

export function addForwardPosition(body: NewForwardPosition) {
  return request<{ id: number; symbol: string }>(`${base()}/api/forward-test`, jsonBody("POST", body));
}

export function deleteForwardPosition(id: number) {
  return request<unknown>(`${base()}/api/forward-test/${id}`, { method: "DELETE" });
}

/** Chốt lãi hoặc chốt lỗ vị thế giả định bằng tay; bỏ trống ngày, giá: phiên mới nhất, giá đóng cửa. */
export function sellForwardPosition(id: number, side: "profit" | "loss", sellDate: string | null, sellPrice: number | null, note: string | null = null) {
  return request<{ sell_date: string; sell_price: number }>(
    `${base()}/api/forward-test/${id}/sell`,
    jsonBody("POST", { side, sell_date: sellDate, sell_price: sellPrice, note }),
  );
}

/** Sửa hoặc xóa ghi chú lý do chốt của vị thế giả định đã chốt (#66); null hoặc chuỗi rỗng là xóa. */
export function setForwardNote(id: number, note: string | null) {
  return request<{ id: number; note: string | null }>(`${base()}/api/forward-test/${id}/note`, jsonBody("PUT", { note }));
}

/** Link tải CSV (#66): trình duyệt tải qua rewrite `/api/*`, cookie phiên đi kèm. */
export const EXPORT_HREF = {
  holdings: "/api/portfolio/export/holdings",
  closed: "/api/portfolio/export/closed",
  forward: "/api/forward-test/export",
} as const;

/** Bỏ lệnh bán thủ công để vị thế được theo dõi tiếp. */
export function undoForwardSale(id: number) {
  return request<unknown>(`${base()}/api/forward-test/${id}/sell`, { method: "DELETE" });
}


/** Chốt lãi hoặc chốt lỗ một mã đang giữ (#61): `quantity` null là bán toàn bộ (mã rời Nắm giữ), nhỏ hơn số đang giữ là
 * bán một phần (#63, mã ở lại với số còn lại). */
export function closeHolding(symbol: string, side: "profit" | "loss", sellDate: string | null, sellPrice: number | null, quantity: number | null = null, note: string | null = null) {
  return notifyWatchlist(request<{ id: number; sell_date: string; sell_price: number; quantity: number; remaining: number }>(
    `${base()}/api/portfolio/${encodeURIComponent(symbol)}/close`,
    jsonBody("POST", { side, sell_date: sellDate, sell_price: sellPrice, quantity, note }),
  ));
}

/** Sửa hoặc xóa ghi chú lý do chốt của một lệnh chốt ở Nắm giữ (#66). */
export function setClosedNote(id: number, note: string | null) {
  return request<{ id: number; note: string | null }>(`${base()}/api/portfolio/closed/${id}/note`, jsonBody("PUT", { note }));
}

/** Mua thêm một mã đang giữ (#65): cộng số lượng, giá vốn bình quân gia quyền; ngày mua đầu giữ nguyên. */
export function buyMore(symbol: string, buyDate: string, quantity: number, price: number) {
  return request<HoldingBuy>(
    `${base()}/api/portfolio/${encodeURIComponent(symbol)}/buy`,
    jsonBody("POST", { buy_date: buyDate, quantity, price }),
  );
}

/** Bỏ lệnh mua thêm: số lượng, giá vốn về như trước lệnh; chỉ được khi mã chưa đổi sau lệnh đó. */
export function undoBuy(id: number) {
  return request<unknown>(`${base()}/api/portfolio/buys/${id}`, { method: "DELETE" });
}

export function getClosedHoldings() {
  return request<ClosedHoldings>(`${base()}/api/portfolio/closed`, { cache: "no-store" });
}

/** Bỏ lệnh chốt: mã trở lại Nắm giữ cùng quy tắc và bộ quy tắc. */
export function reopenClosed(id: number) {
  return notifyWatchlist(request<unknown>(`${base()}/api/portfolio/closed/${id}`, { method: "DELETE" }));
}

/** `priority: "low"`: tải trước ở nền (cột trái Wyckoff Workspace), nhường băng thông cho biểu đồ và phân tích. */
type ListFetch = { signal?: AbortSignal; priority?: "high" | "low" | "auto" };

export function getWatchlist({ signal, priority }: ListFetch = {}) {
  return request<Watchlist>(`${base()}/api/watchlist`, { cache: "no-store", signal, priority });
}

/** Một danh sách mã theo lượt quét mới nhất (cột trái trang Phương pháp Wyckoff): VN30, Nắm giữ, danh mục tự tạo, ngành. */
export function getSymbolList(id: string, { signal, priority }: ListFetch = {}) {
  return request<SymbolList>(`${base()}/api/watchlist/lists/${encodeURIComponent(id)}`, { cache: "no-store", signal, priority });
}

export function getListGroups() {
  return request<{ groups: ListGroup[] }>(`${base()}/api/watchlist/lists`, { cache: "no-store" });
}

/** Báo khi danh sách theo dõi hoặc Nắm giữ (cờ `held`) vừa đổi, để bỏ bản cache (lib/watchlistCache.ts). Đăng ký
 *  ở đây thay vì import thẳng để không vòng import giữa hai module. */
const watchlistListeners = new Set<() => void>();

export function onWatchlistChanged(fn: () => void): () => void {
  watchlistListeners.add(fn);
  return () => { watchlistListeners.delete(fn); };
}

/** Chạy sau khi lời gọi đổi dữ liệu xong (thành công hay lỗi: lỗi 409 vẫn có thể là dữ liệu đã đổi ở tab khác). */
function notifyWatchlist<T>(p: Promise<T>): Promise<T> {
  const done = () => { for (const fn of watchlistListeners) fn(); };
  p.then(done, done);
  return p;
}

/** Chỉ danh sách mã, không phân tích: cho nút Theo dõi. */
export function getWatchedSymbols(signal?: AbortSignal) {
  return request<{ symbols: string[]; limit: number | null }>(`${base()}/api/watchlist/symbols`, { cache: "no-store", signal });
}

export function addWatch(symbol: string) {
  return notifyWatchlist(request<{ symbol: string; added: string }>(`${base()}/api/watchlist`, jsonBody("POST", { symbol })));
}

export function removeWatch(symbol: string) {
  return notifyWatchlist(request<unknown>(`${base()}/api/watchlist/${enc(symbol)}`, { method: "DELETE" }));
}

export function setHoldingAlerts(symbol: string, enabled: boolean) {
  return request<unknown>(`${base()}/api/portfolio/${enc(symbol)}/alerts`, jsonBody("PUT", { enabled }));
}

export function getAlertPreview(signal?: AbortSignal) {
  return request<AlertPreview>(`${base()}/api/alerts/preview`, { cache: "no-store", signal });
}

export function sendAlert() {
  return request<unknown>(`${base()}/api/alerts/send`, jsonBody("POST", { confirm: true }));
}

/** Cài đặt cá nhân (#73); PUT cũng đặt cookie giao diện để lần tải sau không nháy màu. */
export function getUserSettings(signal?: AbortSignal) {
  return request<UserSettings>(`${base()}/api/account/settings`, { cache: "no-store", signal });
}

export function updateUserSettings(patch: { theme: UserSettings["theme"] }) {
  return request<UserSettings>(`${base()}/api/account/settings`, jsonBody("PUT", patch));
}

/** Hồ sơ hiển thị: tên hiển thị (rỗng là về tên đăng nhập) và ảnh đại diện. */
export function getProfile(signal?: AbortSignal) {
  return request<ProfileResponse>(`${base()}/api/account/profile`, { cache: "no-store", signal });
}

export function updateDisplayName(displayName: string) {
  return request<ProfileResponse>(`${base()}/api/account/profile`, jsonBody("PUT", { display_name: displayName }));
}

/** `preset`: mã trong bộ có sẵn, null là chữ cái đầu; `image`: base64 của ảnh đã thu nhỏ (`shrinkImage`). */
export function updateAvatar(body: { preset: string | null } | { image: string }) {
  return request<ProfileResponse>(`${base()}/api/account/avatar`, jsonBody("PUT", body));
}

export function getAlertSettings(signal?: AbortSignal) {
  return request<AlertSettings>(`${base()}/api/alerts/settings`, { cache: "no-store", signal });
}

export function updateAlertSettings(patch: { telegram_enabled?: boolean; email_enabled?: boolean; near_enabled?: boolean; forward_enabled?: boolean; fills_enabled?: boolean }) {
  return request<AlertSettings>(`${base()}/api/alerts/settings`, jsonBody("PUT", patch));
}

/** Link mở bot kèm mã dùng một lần; người dùng bấm Start rồi gọi `checkTelegramLink`. */
export function createTelegramLink() {
  return request<{ url: string; expires_in: number }>(`${base()}/api/alerts/telegram/link`, jsonBody("POST", { confirm: true }));
}

export function checkTelegramLink() {
  return request<AlertSettings>(`${base()}/api/alerts/telegram/check`, { method: "POST" });
}

export function unlinkTelegram() {
  return request<AlertSettings>(`${base()}/api/alerts/telegram`, { method: "DELETE" });
}

/** Điều kiện thêm của quy tắc "đóng cửa dưới" (#38). */
export interface RuleOptions {
  vol_min: number;
  min_sessions: number;
  period?: number; // chu kỳ của `below_sma_n` (SMA chu kỳ tự chọn)
}

export const NO_RULE_OPTIONS: RuleOptions = { vol_min: 0, min_sessions: 1 };

export function addRule(symbol: string, kind: string, value: number | null, side: RuleItem["side"], sufficient: boolean, options: RuleOptions = NO_RULE_OPTIONS) {
  return request<unknown>(`${base()}/api/rules`, jsonBody("POST", { symbol, kind, value, side, sufficient, ...options }));
}

export function updateRule(id: number, kind: string, value: number | null, side: RuleItem["side"], sufficient: boolean, options: RuleOptions = NO_RULE_OPTIONS) {
  return request<unknown>(`${base()}/api/rules/${id}`, jsonBody("PUT", { kind, value, side, sufficient, ...options }));
}

export function deleteRule(id: number) {
  return request<unknown>(`${base()}/api/rules/${id}`, { method: "DELETE" });
}

// Bộ quy tắc dùng chung cho nhiều mã (#38)
export function getRuleSets() {
  return request<RuleSets>(`${base()}/api/rule-sets`, { cache: "no-store" });
}

export function addRuleSet(name: string) {
  return request<RuleSetInfo>(`${base()}/api/rule-sets`, jsonBody("POST", { name }));
}

export function renameRuleSet(id: number, name: string) {
  return request<RuleSetInfo>(`${base()}/api/rule-sets/${id}`, jsonBody("PUT", { name }));
}

export function deleteRuleSet(id: number) {
  return request<unknown>(`${base()}/api/rule-sets/${id}`, { method: "DELETE" });
}

export function addSetRule(setId: number, kind: string, value: number | null, side: RuleItem["side"], sufficient: boolean, options: RuleOptions = NO_RULE_OPTIONS) {
  return request<unknown>(`${base()}/api/rule-sets/${setId}/rules`, jsonBody("POST", { kind, value, side, sufficient, ...options }));
}

export function updateSetRule(setId: number, id: number, kind: string, value: number | null, side: RuleItem["side"], sufficient: boolean, options: RuleOptions = NO_RULE_OPTIONS) {
  return request<unknown>(`${base()}/api/rule-sets/${setId}/rules/${id}`, jsonBody("PUT", { kind, value, side, sufficient, ...options }));
}

export function deleteSetRule(setId: number, id: number) {
  return request<unknown>(`${base()}/api/rule-sets/${setId}/rules/${id}`, { method: "DELETE" });
}

/** Thay các bộ quy tắc gắn vào một mã trong danh mục. */
export function setSymbolRuleSets(symbol: string, setIds: number[]) {
  return request<unknown>(`${base()}/api/portfolio/${encodeURIComponent(symbol)}/rule-sets`, jsonBody("PUT", { set_ids: setIds }));
}

export function previewRule(symbol: string, kind: string, value: number | null, signal?: AbortSignal, options: RuleOptions = NO_RULE_OPTIONS) {
  const q = new URLSearchParams({
    symbol,
    kind,
    ...(value === null ? {} : { value: String(value) }),
    vol_min: String(options.vol_min),
    min_sessions: String(options.min_sessions),
    ...(options.period ? { period: String(options.period) } : {}),
  });
  return request<RuleItem>(`${base()}/api/rules/preview?${q}`, { cache: "no-store", signal });
}

export function getQuote(symbol: string, signal?: AbortSignal) {
  return request<{ symbol: string; close: number; as_of: string }>(`${base()}/api/quote/${enc(symbol)}`, { cache: "no-store", signal });
}

export function getExplanation(symbol: string, tf: Timeframe, signal?: AbortSignal) {
  return request<Explanation>(`${base()}/api/explanation/${enc(symbol)}?tf=${tf}`, { cache: "no-store", signal });
}

export function getAskQuota(signal?: AbortSignal) {
  return request<AskQuota>(`${base()}/api/usage`, { cache: "no-store", signal });
}

export function ask(symbol: string, tf: Timeframe, question: string, history: AskTurn[] = []) {
  return request<AskResponse>(`${base()}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, timeframe: tf, question, history }),
  });
}

export function getCourses() {
  return request<CourseSummary[]>(`${base()}/api/courses`, { cache: "no-store" });
}

export function getCourse(courseId: string) {
  return request<CourseOutline>(`${base()}/api/courses/${enc(courseId)}`, { cache: "no-store" });
}

export function getLesson(courseId: string, id: string) {
  return request<CourseLesson>(`${base()}/api/courses/${enc(courseId)}/${enc(id)}`, { cache: "no-store" });
}

export function getCourseLinks(courseId: string) {
  return request<CourseLinks>(`${base()}/api/courses/${enc(courseId)}/links`, { cache: "no-store" });
}

export function getCourseProgress(courseId: string) {
  return request<CourseProgress>(`${base()}/api/courses/${enc(courseId)}/progress`, { cache: "no-store" });
}

export function recordCourseProgress(courseId: string, lessonId: string, slide: number, finished: boolean) {
  return request<CourseProgress>(`${base()}/api/courses/${enc(courseId)}/progress`, jsonBody("PUT", { lesson_id: lessonId, slide, finished }));
}

/** Gộp tiến độ cũ ở localStorage (trước #45) vào server. */
export function importCourseProgress(courseId: string, progress: Pick<CourseProgress, "done" | "last">) {
  return request<CourseProgress>(`${base()}/api/courses/${enc(courseId)}/progress/import`, jsonBody("POST", { done: progress.done, last: progress.last }));
}

export function getQuiz(courseId: string, lessonId: string, signal?: AbortSignal) {
  return request<Quiz>(`${base()}/api/courses/${enc(courseId)}/${enc(lessonId)}/quiz`, { cache: "no-store", signal });
}

/** Đường dẫn video bài giảng hoặc phụ đề cho thẻ `<video>` ở trình duyệt (qua rewrite, có cookie phiên). */
export function lessonVideoUrl(courseId: string, lessonId: string, kind: "mp4" | "vtt") {
  return `/api/courses/${enc(courseId)}/${enc(lessonId)}/video.${kind}`;
}

export function submitQuiz(courseId: string, lessonId: string, answers: number[]) {
  return request<QuizGraded>(`${base()}/api/courses/${enc(courseId)}/${enc(lessonId)}/quiz/attempts`, jsonBody("POST", { answers }));
}

/** Chấm một câu để hiện phản hồi ngay; không lưu lượt làm. `target`: mã bài, hoặc số chương của bài kiểm tra cuối chương. */
export function checkQuizAnswer(courseId: string, target: string | number, question: number, choice: number) {
  const path = typeof target === "number" ? `chapters/${target}` : enc(target);
  return request<QuizChecked>(`${base()}/api/courses/${enc(courseId)}/${path}/quiz/check`, jsonBody("POST", { question, choice }));
}

/** Khóa sắp ra mắt người dùng đã bật nhận thông báo. */
export function getCourseWaitlist(signal?: AbortSignal) {
  return request<{ courses: string[] }>(`${base()}/api/account/course-waitlist`, { cache: "no-store", signal });
}

export function setCourseWaitlist(course: string, on: boolean) {
  return request<{ courses: string[] }>(`${base()}/api/account/course-waitlist`, jsonBody("PUT", { course, on }));
}

export function getPractice(courseId: string, lessonId: string, symbol: string, signal?: AbortSignal) {
  return request<PracticeExam>(`${base()}/api/courses/${enc(courseId)}/${enc(lessonId)}/practice?ma=${enc(symbol)}`, { cache: "no-store", signal });
}

/** Nộp bài thực hành: 409 khi số liệu của mã vừa cập nhật (tải lại đề). */
export function submitPractice(courseId: string, lessonId: string, symbol: string, key: string, answers: number[]) {
  return request<PracticeGraded>(`${base()}/api/courses/${enc(courseId)}/${enc(lessonId)}/practice/attempts`, jsonBody("POST", { symbol, key, answers }));
}

export function getChapterQuiz(courseId: string, chapter: number, signal?: AbortSignal) {
  return request<ChapterQuiz>(`${base()}/api/courses/${enc(courseId)}/chapters/${chapter}/quiz`, { cache: "no-store", signal });
}

export function submitChapterQuiz(courseId: string, chapter: number, answers: number[]) {
  return request<QuizGraded>(`${base()}/api/courses/${enc(courseId)}/chapters/${chapter}/quiz/attempts`, jsonBody("POST", { answers }));
}

/** POST /api/games/replay/round (#103, docs/games.md#api): 5 con sóng chưa chơi; `seen` là mã đã chơi. */
export function getReplayRound(seen: string[]) {
  return request<ReplayRoundResponse>(`${base()}/api/games/replay/round`, jsonBody("POST", { seen }));
}

/** Một trận Đấu Trường Nến Mù: 80 nến, 10 lựa chọn của ba bot và hệ thống, luật (#103). */
export function getDuelRound(seen: string[]) {
  return request<DuelRoundResponse>(`${base()}/api/games/duel/round`, jsonBody("POST", { seen }));
}

/** Tạo phòng thách đấu (#103): từ trận vừa chơi (`scenarioId`, `picks`, server chấm lại) hoặc tạo trước ở sảnh (chỉ
 *  `seen`, server chọn biểu đồ, chủ phòng đấu sau). Gắn giải nhóm thì thành viên nhận thông báo nên gửi kèm `confirm`. */
export function createDuelRoom(body: { scenarioId?: string; picks?: string; seen?: string[]; league?: string | null }) {
  const { league, ...rest } = body;
  return request<DuelRoom>(`${base()}/api/games/duels`, jsonBody("POST", { ...rest, ...(league ? { league, confirm: true } : {}) }));
}

export function getDuelRoom(code: string, signal?: AbortSignal) {
  return request<DuelRoom>(`${base()}/api/games/duels/${enc(code)}`, { cache: "no-store", signal });
}

/** Gửi một lượt đấu phòng, server chấm lại (mỗi người một lần): 10 lựa chọn, hoặc nhật ký lệnh với phòng luật cũ. */
export function playDuelRoom(code: string, moves: { picks: string } | { orders: DuelOrder[] }) {
  return request<DuelRoom>(`${base()}/api/games/duels/${enc(code)}/play`, jsonBody("POST", moves));
}

/** Dự Đoán Phiên Mai (#103): màn hình chơi, server tự chấm phiên đã có kết quả. */
export function getPulse(signal?: AbortSignal) {
  return request<PulseView>(`${base()}/api/games/pulse`, { cache: "no-store", signal });
}

/** Banner nhắc Dự Đoán Phiên Mai ở trang Hôm nay, Thị trường. */
export function getPulseSummary(signal?: AbortSignal) {
  return request<PulseSummary>(`${base()}/api/games/pulse/summary`, { cache: "no-store", signal });
}

/** Vườn tập của Dự Đoán Phiên Mai: vài phiên thật đã qua kèm kết quả, không cộng Hạt Mầm. */
export function getPulsePractice(signal?: AbortSignal) {
  return request<PulsePractice>(`${base()}/api/games/pulse/practice`, { cache: "no-store", signal });
}

/** Gieo hoặc dời hạt trước giờ chốt sổ (409 khi đã khóa). */
export function votePulse(plots: PulsePlots) {
  return request<PulseView>(`${base()}/api/games/pulse/vote`, jsonBody("POST", { plots }));
}

/** Chỉ máy phát triển (WYCKOFF_PULSE_DEV=1): giả lập đóng cửa phiên và trả thưởng. */
export function simulatePulse() {
  return request<PulseSimulation>(`${base()}/api/games/pulse/simulate`, jsonBody("POST", {}));
}

/** Sảnh Gieo Hạt (#103): ví Hạt Mầm dùng chung của mục Trò chơi (lần đầu gọi thì tặng quà khởi nghiệp). */
export function getSeedWallet(signal?: AbortSignal) {
  return request<SeedWallet>(`${base()}/api/games/wallet`, { cache: "no-store", signal });
}

/** Sảnh Gieo Hạt: ví, nhiệm vụ hôm nay, thành tích từng trò, cửa hàng, Bảng Vàng tuần. */
export function getArcadeLobby(signal?: AbortSignal) {
  return request<ArcadeLobby>(`${base()}/api/games/lobby`, { cache: "no-store", signal });
}

/** Bảng xếp hạng một trò chơi: top 20, kèm dòng của người xem nếu nằm ngoài top. */
export function getGameBoard(game: string, signal?: AbortSignal) {
  return request<GameBoard>(`${base()}/api/games/boards/${encodeURIComponent(game)}`, { cache: "no-store", signal });
}

/** Kết quả một ván của trò chạy ở trình duyệt; server kẹp Hạt Mầm theo trần mỗi ván và mỗi ngày. */
export function reportGamePlay(play: { game: string; ref: string; score: number | null; won: boolean; seeds: number; detail: Record<string, unknown> }) {
  return request<PlayResult>(`${base()}/api/games/plays`, jsonBody("POST", play));
}

/** Nhận thưởng nhiệm vụ hôm nay (409 khi chưa làm hoặc đã nhận). */
export function claimQuest(id: string) {
  return request<{ seeds: number; wallet: SeedWallet }>(`${base()}/api/games/quests/${enc(id)}/claim`, jsonBody("POST", {}));
}

/** Tưới Cây Hạt Mầm: +Hạt Mầm một lần mỗi ngày (409 khi đã tưới). */
export function waterTree() {
  return request<{ seeds: number; wallet: SeedWallet }>(`${base()}/api/games/water`, jsonBody("POST", {}));
}

/** Bật / tắt Nhắc tôi cho trò sắp ra mắt; server ghi tin chuông khi trò ra mắt. */
export function remindSoonGame(game: string, on: boolean) {
  return request<{ reminders: string[] }>(`${base()}/api/games/soon/${enc(game)}/remind`, jsonBody("POST", { on }));
}

/** Đặt món làm mục tiêu tích Giọt Sương, null để bỏ (409 khi món đã có hoặc chưa mở). */
export function setGiftGoal(item: string | null) {
  return request<{ goal: string | null }>(`${base()}/api/games/goal`, jsonBody("POST", { item }));
}

/** Đổi Giọt Sương lấy vật phẩm trong trò chơi. */
export function buyStoreItem(item: string) {
  return request<{ item: string; wallet: SeedWallet }>(`${base()}/api/games/store/buy`, jsonBody("POST", { item, confirm: true }));
}

/** Kích hoạt món có thời hạn trong Túi đồ (Thẻ Nhân Đôi Hạt Mầm 24 giờ); 409 khi đang hiệu lực hoặc hết món. */
export function activateItem(item: string) {
  return request<{ item: string; active_until: string; inventory: InventoryItem[]; wallet: SeedWallet }>(
    `${base()}/api/games/items/${encodeURIComponent(item)}/activate`, jsonBody("POST", { confirm: true }));
}

/** Trang bị / tháo huy hiệu, khung avatar trong Túi đồ. */
export function equipItem(item: string, on: boolean) {
  return request<{ item: string; equipped: boolean; inventory: InventoryItem[] }>(
    `${base()}/api/games/items/${encodeURIComponent(item)}/equip`, jsonBody("POST", { on }));
}

/** Dùng một kính lúp đã đổi ở Thám Tử Báo Cáo Tài Chính (409 khi hết). */
export function consumeMagnifier() {
  return request<{ magnifier: number }>(`${base()}/api/games/items/magnifier/use`, jsonBody("POST", {}));
}

/** Thử Thách Bản Lĩnh Vào Lệnh (#103): sảnh và ván đang dở. */
export function getOrderGame(signal?: AbortSignal) {
  return request<OrderHome>(`${base()}/api/games/order`, { cache: "no-store", signal });
}

/** Ván mới (ván đang dở bị bỏ): nhịp 1 của phiên 1, chưa có diễn biến. */
export function startOrderGame() {
  return request<OrderRun>(`${base()}/api/games/order/start`, jsonBody("POST", {}));
}

/** Đặt lệnh một nhịp: `step` là bậc giá so với bậc đầu tiên có hàng (LO), null là MP. 409 khi nhịp đã đặt lệnh. */
export function placeOrderStep(id: string, session: number, beat: number, step: number | null) {
  return request<OrderPlaced>(`${base()}/api/games/order/${encodeURIComponent(id)}/place`, jsonBody("POST", { session, beat, step }));
}

/** Vòng Quay Khủng Hoảng (#103): sảnh, Hạt Mầm, lượt thưởng còn trong ngày, ván đang dở. */
export function getCycle(signal?: AbortSignal) {
  return request<CycleHome>(`${base()}/api/games/cycle`, { cache: "no-store", signal });
}

/** Ván mới (ván đang dở bị bỏ): bản tin quý 1, chưa có lợi suất. */
export function startCycle() {
  return request<CycleRun>(`${base()}/api/games/cycle/start`, jsonBody("POST", {}));
}

/** Chốt tỷ trọng một quý kèm pha đoán; server tính NAV, trả kết quả quý và bản tin quý sau, hoặc `shock` đang chờ chọn (409 khi quý đã chốt). */
export function allocateCycle(id: string, quarter: number, weights: Weights, guess: PhaseId | null) {
  return request<CycleRun>(`${base()}/api/games/cycle/${enc(id)}/allocate`, jsonBody("POST", { quarter, weights, guess }));
}

/** La Bàn Dòng Tiền: màn mở đầu, ván mới, chốt 10 đồng xu của pha `round` (1 tới 4). */
export function getCompass(signal?: AbortSignal) {
  return request<CompassHome>(`${base()}/api/games/compass`, { cache: "no-store", signal });
}

export function startCompass() {
  return request<CompassRun>(`${base()}/api/games/compass/start`, jsonBody("POST", {}));
}

export function placeCompass(id: string, round: number, coins: Coins) {
  return request<CompassPlaced>(`${base()}/api/games/compass/${enc(id)}/place`, jsonBody("POST", { round, coins }));
}

/** Chọn cách xử lý cú sốc giữa quý; quá 10 giây theo giờ server thì server coi là giữ nguyên. */
export function resolveCycleShock(id: string, quarter: number, choice: ShockChoice) {
  return request<CycleRun>(`${base()}/api/games/cycle/${enc(id)}/shock`, jsonBody("POST", { quarter, choice }));
}

export function getExercises(courseId: string) {
  return request<{ course: { id: string; title: string }; sets: ExerciseSet[]; exercises: ExerciseListItem[] }>(`${base()}/api/courses/${enc(courseId)}/exercises`, { cache: "no-store" });
}

export function getExercise(courseId: string, id: string) {
  return request<Exercise>(`${base()}/api/courses/${enc(courseId)}/exercises/${enc(id)}`, { cache: "no-store" });
}

export function submitExercise(courseId: string, id: string, marks: ExerciseMark[]) {
  return request<ExerciseResult>(`${base()}/api/courses/${enc(courseId)}/exercises/${enc(id)}/attempts`, jsonBody("POST", { marks }));
}

export function getScan(asOf?: string) {
  return request<ScanData>(`${base()}/api/scan${asOf ? `?as_of=${enc(asOf)}` : ""}`, { cache: "no-store" });
}

/** Số dùng để lọc của các lượt quét gần nhất, khoảng 1 MB (0,4 MB khi nén): tải sau khi danh sách đã hiện. */
export function getScanHistory(signal?: AbortSignal) {
  return request<ScanHistoryData>(`${base()}/api/scan/history`, { cache: "no-store", signal });
}

/** Nến ngày của tối đa 100 mã, tới hết phiên `asOf`. */
export function getScanCandles(symbols: string[], asOf: string, signal?: AbortSignal) {
  return request<{ as_of: string | null; candles: Record<string, ScanCandles> }>(`${base()}/api/scan/candles?symbols=${enc(symbols.join(","))}&as_of=${enc(asOf)}`, { cache: "no-store", signal });
}

export function startScan() {
  return request<ScanProgress>(`${base()}/api/scan`, jsonBody("POST", { confirm: true }));
}

export function getScanStatus(signal?: AbortSignal) {
  return request<ScanProgress>(`${base()}/api/scan/status`, { cache: "no-store", signal });
}

export function stopScan() {
  return request<ScanProgress>(`${base()}/api/scan/stop`, { method: "POST" });
}

export function getFilters() {
  return request<SavedFilter[]>(`${base()}/api/filters`, { cache: "no-store" });
}

export function saveFilter(name: string, filters: unknown, notify: boolean, id?: number) {
  return id == null
    ? request<SavedFilter>(`${base()}/api/filters`, jsonBody("POST", { name, filters, notify }))
    : request<SavedFilter>(`${base()}/api/filters/${id}`, jsonBody("PUT", { name, filters, notify }));
}

/** Bật, tắt báo ở chuông của một bộ lọc đã lưu, không đổi điều kiện. */
export function setFilterNotify(id: number, notify: boolean) {
  return request<{ id: number; notify: boolean }>(`${base()}/api/filters/${id}/notify`, jsonBody("PUT", { notify }));
}

export function deleteFilter(id: number) {
  return request<unknown>(`${base()}/api/filters/${id}`, { method: "DELETE" });
}

// Gói đăng ký (#35) ------------------------------------------------------------

// Quản trị (#42): chỉ admin, người khác nhận 403 admin_required
export function getAdmin() {
  return request<AdminData>(`${base()}/api/admin`, { cache: "no-store" });
}

export function getAdminUser(login: string, signal?: AbortSignal) {
  return request<AdminUserDetail>(`${base()}/api/admin/users/${enc(login)}`, { cache: "no-store", signal });
}

export function setAccountLocked(login: string, locked: boolean) {
  return request<{ login: string; status: string }>(`${base()}/api/admin/users/${enc(login)}/${locked ? "lock" : "unlock"}`, jsonBody("POST", { confirm: true }));
}

/** Duyệt (tạo mã, gửi email) hoặc từ chối một yêu cầu mã mời (#59); cần admin bấm xác nhận. */
export function decideInviteRequest(id: number, approve: boolean) {
  return request<InviteRequest>(`${base()}/api/admin/invite-requests/${id}/${approve ? "approve" : "reject"}`, jsonBody("POST", { confirm: true }));
}

/** Đổi trạng thái xử lý một góp ý (beta kín); ghi vào nhật ký quản trị. */
export function setFeedbackStatus(id: number, status: FeedbackStatus) {
  return request<{ id: number; status: FeedbackStatus; answered_at: string | null }>(
    `${base()}/api/admin/feedback/${id}/status`, jsonBody("POST", { status, confirm: true }));
}

export function grantPlan(login: string, planId: string, days: number | null) {
  return request<{ subscription: Subscription }>(`${base()}/api/admin/users/${enc(login)}/grant`, jsonBody("POST", { plan_id: planId, days, confirm: true }));
}

export function getBilling() {
  return request<Billing>(`${base()}/api/billing`, { cache: "no-store" });
}

export function getSubscription(signal?: AbortSignal) {
  return request<SubscriptionWithAccess>(`${base()}/api/subscription`, { cache: "no-store", signal });
}

/** Tạo đơn chờ thanh toán: cần người dùng bấm xác nhận (thân `{confirm: true}`). */
export function createOrder(planId: string) {
  return request<Order>(`${base()}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan_id: planId, confirm: true }),
  });
}

export function getOrder(id: number, signal?: AbortSignal) {
  return request<Order>(`${base()}/api/orders/${id}`, { cache: "no-store", signal });
}

export function cancelOrder(id: number) {
  return request<Order>(`${base()}/api/orders/${id}/cancel`, { method: "POST" });
}

/** Chỉ có ở cổng giả lập: báo "đã nhận tiền" cho đơn. */
export function simulatePaid(id: number) {
  return request<Order>(`${base()}/api/orders/${id}/simulate-paid`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
}

export function getInvoice(id: number) {
  return request<Invoice>(`${base()}/api/invoices/${id}`, { cache: "no-store" });
}

// Điều khoản, quyền riêng tư, miễn trừ (#40) -----------------------------------

export function getLegalDoc(slug: string) {
  return request<LegalDoc>(`${base()}/api/legal/${enc(slug)}`, { cache: "no-store" });
}

export function getConsent() {
  return request<ConsentStatus>(`${base()}/api/legal/consent`, { cache: "no-store" });
}

/** Ghi đồng ý cho đúng các phiên bản người dùng vừa đọc; văn bản đổi giữa chừng thì API trả 409. */
export function acceptConsent(versions: Record<string, number>) {
  return request<{ pending: unknown[] }>(`${base()}/api/legal/consent`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true, versions }),
  });
}

// Trang Tài khoản (#50) ---------------------------------------------------------

export function getAccount(signal?: AbortSignal) {
  return request<AccountInfo>(`${base()}/api/account`, { cache: "no-store", signal });
}

/** Cần mật khẩu hiện tại; xong thì mọi phiên khác bị đăng xuất, thiết bị này nhận phiên mới. */
export function changePassword(current: string, password: string) {
  return request<SessionInfo>(`${base()}/api/account/password`, jsonBody("POST", { current, password }));
}

export function logoutOtherSessions() {
  return request<{ closed: number; sessions: AccountInfo["sessions"] }>(`${base()}/api/account/logout-others`, jsonBody("POST", { confirm: true }));
}

// Tài khoản (#34) ---------------------------------------------------------------

function postJson<T>(path: string, body: unknown) {
  return request<T>(`${base()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Đăng ký: email đã có tài khoản cũng trả kết quả như email mới (API gửi thư báo thay vì tạo mới).
 *  `activation_required` (chế độ mã mời): mã mời đã gửi tới email, sang /kich-hoat nhập mã. */
/** `share`: token thẻ chia sẻ dẫn tới trang đăng ký (#86), máy chủ chỉ dùng để đếm. */
export function signup(email: string, password: string, versions: Record<string, number>, share = "") {
  return postJson<{ sent: boolean; activation_required?: boolean }>("/api/auth/signup", { email, password, versions, confirm: true, ...(share ? { share } : {}) });
}

/** Bắt đầu chơi thử không cần đăng ký (#88): máy chủ đặt cookie phiên chơi thử tới 23:59 hôm nay. */
export function startTrial(name: string) {
  return postJson<{ name: string; expires: string }>("/api/trial/start", { name, confirm: true });
}

/** Kích hoạt bằng mã mời (#98): cookie kích hoạt do FastAPI đặt ngay khi đăng ký, còn hạn tới khi nhập đúng mã. */
export function getActivation(signal?: AbortSignal) {
  return request<ActivationInfo>(`${base()}/api/auth/activate`, { cache: "no-store", signal });
}

/** `versions`: phiên bản điều khoản đã đồng ý, chỉ gửi khi `ActivationInfo.consent`; `share`: thẻ chia sẻ (#86) */
export function activateAccount(code: string, versions?: Record<string, number>, share = "") {
  return postJson<SessionInfo>("/api/auth/activate", versions ? { code, versions, share } : { code });
}

/** Gửi lại mã mời tới email đăng ký; `full`: đã đủ chỗ, không gửi. */
export function resendActivation() {
  return postJson<{ sent: boolean; full: boolean }>("/api/auth/activate/resend", { confirm: true });
}

/** Xin mã mời (#59): admin duyệt rồi mã gửi qua email. Luôn trả `{sent: true}`. */
export function requestInvite(email: string) {
  return postJson<{ sent: boolean }>("/api/auth/invite-request", { email, confirm: true });
}

export function verifyEmail(token: string) {
  return postJson<SessionInfo>("/api/auth/verify", { token });
}

export function resendVerification(email: string) {
  return postJson<{ sent: boolean }>("/api/auth/resend", { email });
}

export function forgotPassword(email: string) {
  return postJson<{ sent: boolean }>("/api/auth/forgot", { email });
}

export function resetInfo(token: string) {
  return postJson<{ email: string | null }>("/api/auth/reset/info", { token });
}

export function resetPassword(token: string, password: string) {
  return postJson<SessionInfo>("/api/auth/reset", { token, password });
}

export function getLegalDocs() {
  return request<LegalDocSummary[]>(`${base()}/api/legal`, { cache: "no-store" });
}

// Kết nối DNSE chỉ đọc (#19) ------------------------------------------------------

export function getBrokerStatus(signal?: AbortSignal) {
  return request<BrokerStatus>(`${base()}/api/broker/dnse`, { cache: "no-store", signal });
}

/** Kiểm tra key với DNSE rồi mới lưu (mã hóa ở server). */
export function connectDnse(apiKey: string, apiSecret: string) {
  return request<BrokerStatus & { accounts: BrokerAccount[] }>(`${base()}/api/broker/dnse`,
    jsonBody("PUT", { api_key: apiKey, api_secret: apiSecret, confirm: true }));
}

export function getDnseAccounts() {
  return request<{ accounts: BrokerAccount[] }>(`${base()}/api/broker/dnse/accounts`, { cache: "no-store" });
}

export function setDnseAccount(accountNo: string) {
  return request<BrokerStatus>(`${base()}/api/broker/dnse/account`, jsonBody("PUT", { account_no: accountNo }));
}

export function disconnectDnse() {
  return request<null>(`${base()}/api/broker/dnse`, { method: "DELETE" });
}

export function previewDnse(refresh = false) {
  return request<BrokerPreview>(`${base()}/api/broker/dnse/preview${refresh ? "?refresh=true" : ""}`, { cache: "no-store" });
}

export function syncDnse(symbols: string[]) {
  return request<{ results: BrokerSyncResult[]; status: BrokerStatus }>(`${base()}/api/broker/dnse/sync`,
    jsonBody("POST", { symbols, confirm: true }));
}

// Đặt lệnh qua DNSE (#20): chỉ admin. Mọi thao tác gửi ra DNSE kèm {confirm: true} sau bước xác nhận trên giao diện. ------

export function getDnseTrading(signal?: AbortSignal) {
  return request<TradingStatus>(`${base()}/api/broker/dnse/trading`, { cache: "no-store", signal });
}

/** Như `getDnseTrading` nhưng chỉ để ẩn, hiện tab Sổ lệnh và nút Mua, Bán ở mọi trang: máy chủ bắt buộc hai lớp mà tài
 * khoản chưa bật thì trả 403, coi như chưa bật đặt lệnh, không chuyển sang trang Tài khoản. */
export function probeDnseTrading(signal?: AbortSignal) {
  return request<TradingStatus>(`${base()}/api/broker/dnse/trading`, { cache: "no-store", signal }, { mfaRedirect: false });
}

/** DNSE gửi mã OTP tới email của tài khoản (Smart OTP thì lấy mã trong app DNSE). */
export function sendDnseOtp() {
  return request<{ sent: boolean }>(`${base()}/api/broker/dnse/otp`, jsonBody("POST", { confirm: true }));
}

/** Đổi OTP lấy phiên đặt lệnh 8 giờ; mã OTP không được lưu. */
export function verifyDnseOtp(otpType: "email" | "smart", passcode: string) {
  return request<TradingStatus>(`${base()}/api/broker/dnse/trading-token`,
    jsonBody("POST", { otp_type: otpType, passcode, confirm: true }));
}

export function checkDnseOrder(order: OrderInput) {
  return request<OrderCheck>(`${base()}/api/broker/dnse/orders/check`, jsonBody("POST", order));
}

export function placeDnseOrder(order: OrderInput) {
  return request<OrderResult>(`${base()}/api/broker/dnse/orders`, jsonBody("POST", { ...order, confirm: true }));
}

/** Trạng thái quy tắc bán của một mã đang nắm giữ, cho form lệnh Bán (#77). */
export function getHoldingRules(symbol: string, signal?: AbortSignal) {
  return request<HoldingRules>(`${base()}/api/portfolio/${enc(symbol)}/rules`, { cache: "no-store", signal });
}

export function getDnseLimits() {
  return request<TradingLimits>(`${base()}/api/broker/dnse/limits`, { cache: "no-store" });
}

/** Tăng hoặc bỏ trần thì server trả 403 `reauth_required` khi chưa xác nhận lại trong 10 phút (#78). */
export function setDnseLimits(order_max_vnd: number | null, daily_max_vnd: number | null) {
  return request<TradingLimits>(`${base()}/api/broker/dnse/limits`, jsonBody("PUT", { order_max_vnd, daily_max_vnd, confirm: true }));
}

export function getDnseOrders() {
  return request<OrderBook>(`${base()}/api/broker/dnse/orders`, { cache: "no-store" });
}

export function replaceDnseOrder(id: string, price: number, quantity: number) {
  return request<OrderResult>(`${base()}/api/broker/dnse/orders/${enc(id)}`, jsonBody("PUT", { price, quantity, confirm: true }));
}

export function cancelDnseOrder(id: string) {
  return request<OrderResult>(`${base()}/api/broker/dnse/orders/${enc(id)}/cancel`, jsonBody("POST", { confirm: true }));
}

/** Nến realtime (#70): có bật cho tài khoản này không và đang trong giờ giao dịch không. */
export function getRealtime(signal?: AbortSignal) {
  return request<RealtimeStatus>(`${base()}/api/realtime`, { cache: "no-store", signal });
}

/** Như `getRealtime`, gộp các nơi cùng hỏi lúc mở trang (biểu đồ, bước giá) vào một request; không hủy được. */
export const sharedRealtimeStatus = shareInflight(() => getRealtime());

/** Nến hôm nay đang hình thành của một mã, chưa dùng cho phân tích. */
export function getRealtimeBar(symbol: string, tf: Timeframe, signal?: AbortSignal) {
  return request<RealtimeBar>(`${base()}/api/realtime/${enc(symbol)}?tf=${tf}`, { cache: "no-store", signal });
}

/** Bước giá realtime (#89): mức giá mua, bán tốt nhất, lệnh khớp, nước ngoài; chỉ admin trên máy chủ đã bật. */
export function getRealtimeDepth(symbol: string, signal?: AbortSignal) {
  return request<RealtimeDepth>(`${base()}/api/realtime/${enc(symbol)}/depth`, { cache: "no-store", signal });
}

/** Ảnh chụp Bước giá cuối phiên gần nhất của mã, mọi tài khoản (không cần realtime): 3 mức giá, dư mua bán, Thấp/TB/Cao. */
export function getDepthSnapshot(symbol: string, signal?: AbortSignal) {
  return request<RealtimeDepth & { session_day: string | null }>(`${base()}/api/paper/depth-snapshot/${enc(symbol)}`, { cache: "no-store", signal });
}

/** Lệnh khớp cũ hơn của Bước giá (#89): `before` là `seq` của dòng cuối đang hiện. */
export function getRealtimeTrades(symbol: string, before: number, limit = 100) {
  return request<{ trades: DepthTick[] }>(`${base()}/api/realtime/${enc(symbol)}/trades?before=${before}&limit=${limit}`, { cache: "no-store" });
}

// ------------------------------------------------------------------ Đầu tư giả lập (#85)
// `account`: mã giải (#86) để đọc, ghi tài khoản giải; trống là tài khoản tập luyện.

/** Thêm `account=<mã giải>` vào đường dẫn API của Đầu tư giả lập. */
export function withPaperAccount(url: string, account?: string | null) {
  if (!account) return url;
  return `${url}${url.includes("?") ? "&" : "?"}account=${enc(account)}`;
}

export function getPaper(signal?: AbortSignal, account?: string | null) {
  const n = nextPaperSeq();
  return request<PaperOverview>(withPaperAccount(`${base()}/api/paper`, account), { cache: "no-store", signal })
    .then((d) => { publishPaper(account, n, d); return d; });   // ô số dư ở thanh trên cùng dùng cùng bản số
}

export function getPaperAccounts(signal?: AbortSignal) {
  return request<{ accounts: PaperAccountOption[] }>(`${base()}/api/paper/accounts`, { cache: "no-store", signal });
}

/** Như `getPaperAccounts`, gộp ô chọn tài khoản và phần tải trước của trang Đặt lệnh vào một request; không hủy được. */
export const sharedPaperAccounts = shareInflight(() => getPaperAccounts());

/** Như `getSession`, gộp thanh menu và dòng thông báo trang lúc mở trang vào một request; không hủy được. */
export const sharedSession = shareInflight(() => getSession());

/** Mã có dữ liệu giá kèm tên công ty cho ô tìm cổ phiếu (#90). */
export function getSymbols(signal?: AbortSignal) {
  return request<{ symbols: SymbolItem[] }>(`${base()}/api/symbols`, { signal });
}

/** Tab Thông tin ở Đầu tư giả lập: chỉ số cơ bản và chỉ số từ nến ngày đã đóng. */
export function getStockSummary(symbol: string, signal?: AbortSignal) {
  return request<StockSummary>(`${base()}/api/stocks/${enc(symbol)}/summary`, { signal });
}

/** Báo cáo tài chính của trang Phân tích cơ bản: 8 quý hoặc 5 năm (docs/financials.md). */
export function getFinancials(symbol: string, mode: FinancialMode, signal?: AbortSignal) {
  return request<Financials>(`${base()}/api/stocks/${enc(symbol)}/financials?period=${mode}`, { signal });
}

/** Định giá ngược: cả lưới giả định trong một lần, kéo thanh trượt không gọi lại. */
export function getImpliedGrowth(symbol: string, signal?: AbortSignal) {
  return request<ImpliedGrowth>(`${base()}/api/stocks/${enc(symbol)}/implied-growth`, { signal });
}

/** Luận điểm của mình về một mã và số hiện tại của các chỉ số đặt được điều kiện. */
export function getThesis(symbol: string, signal?: AbortSignal) {
  return request<ThesisView>(`${base()}/api/stocks/${enc(symbol)}/thesis`, { cache: "no-store", signal });
}

export function saveThesis(symbol: string, body: Pick<Thesis, "note" | "conditions">) {
  return request<Thesis>(`${base()}/api/stocks/${enc(symbol)}/thesis`, jsonBody("PUT", body));
}

export function deleteThesis(symbol: string) {
  return request<null>(`${base()}/api/stocks/${enc(symbol)}/thesis`, { method: "DELETE" });
}

export function getPaperQuote(symbol: string, kind: PaperKind, signal?: AbortSignal) {
  return request<PaperQuote>(`${base()}/api/paper/quote/${enc(symbol)}?kind=${kind}`, { cache: "no-store", signal });
}

export function checkPaperOrder(body: PaperCheckInput, account?: string | null, signal?: AbortSignal) {
  return request<PaperCheck>(withPaperAccount(`${base()}/api/paper/orders/check`, account), { ...jsonBody("POST", body), signal });
}

/** Sự kiện trên window khi vừa có thông báo mới do chính người dùng tạo (đặt, hủy, sửa lệnh): chuông tải lại ngay. */
export const NOTIFICATIONS_CHANGED_EVENT = "wyckoff:notifications-changed";
const notified = <T,>(p: Promise<T>) =>
  p.then((r) => {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    return r;
  });

export function placePaperOrder(body: PaperOrderInput, account?: string | null) {
  return notified(request<PaperOrder>(withPaperAccount(`${base()}/api/paper/orders`, account), jsonBody("POST", body)));
}

export function cancelPaperOrder(id: number) {
  return notified(request<PaperOrder>(`${base()}/api/paper/orders/${id}`, { method: "DELETE" }));
}

/** Sửa lệnh LO đang chờ: kiểm tra (không lưu) rồi sửa. `quantity` là tổng muốn có. */
export function checkPaperModify(id: number, body: { price: number; quantity: number }, account?: string | null) {
  return request<PaperModifyCheck>(withPaperAccount(`${base()}/api/paper/orders/${id}/modify/check`, account), jsonBody("POST", body));
}

export function modifyPaperOrder(id: number, body: { price: number; quantity: number }, account?: string | null) {
  return notified(request<PaperOrder>(withPaperAccount(`${base()}/api/paper/orders/${id}/modify`, account), jsonBody("POST", { ...body, confirm: true })));
}

export function getPaperOrders(status: "all" | "open" | "done" = "all", signal?: AbortSignal, account?: string | null) {
  return request<{ orders: PaperOrder[] }>(withPaperAccount(`${base()}/api/paper/orders?status=${status}`, account), { cache: "no-store", signal });
}

/** Tab Bảng giá: giá cuối phiên mọi mã trong cache/, lọc theo nhóm. */
export function getPaperBoard(group: PaperBoardGroup, account?: string | null, signal?: AbortSignal, list?: string | null) {
  const q = group === "list" && list ? `&list=${enc(list)}` : "";
  return request<PaperBoard>(withPaperAccount(`${base()}/api/paper/board?group=${group}${q}`, account), { cache: "no-store", signal });
}

/** Danh mục ở Bảng giá: Nắm giữ (khóa) đứng đầu, rồi các danh mục người dùng tạo. */
export function getPaperLists(account?: string | null, signal?: AbortSignal) {
  return request<PaperBoardLists>(withPaperAccount(`${base()}/api/paper/lists`, account), { cache: "no-store", signal });
}

export function createPaperList(name: string) {
  return request<PaperBoardList>(`${base()}/api/paper/lists`, jsonBody("POST", { name }));
}

export function renamePaperList(id: string, name: string) {
  return request<PaperBoardList>(`${base()}/api/paper/lists/${enc(id)}`, jsonBody("PUT", { name }));
}

export function deletePaperList(id: string) {
  return request<unknown>(`${base()}/api/paper/lists/${enc(id)}`, { method: "DELETE" });
}

export function addPaperListSymbol(id: string, symbol: string) {
  return request<PaperBoardList>(`${base()}/api/paper/lists/${enc(id)}/symbols`, jsonBody("POST", { symbol }));
}

export function removePaperListSymbol(id: string, symbol: string) {
  return request<PaperBoardList>(`${base()}/api/paper/lists/${enc(id)}/symbols/${enc(symbol)}`, { method: "DELETE" });
}

/** Thẻ 4 chỉ số trên tab Bảng giá: đường điểm trong phiên, tham chiếu, độ rộng thị trường. */
export function getMarketIndices(signal?: AbortSignal) {
  return request<MarketIndices>(`${base()}/api/market/indices-intraday`, { cache: "no-store", signal });
}

/** Chế độ Ngày của thẻ chỉ số: nến ngày 4 chỉ số (60 phiên gần nhất). */
export function getMarketIndexDaily(signal?: AbortSignal) {
  return request<MarketIndexDaily>(`${base()}/api/market/indices-daily`, { cache: "no-store", signal });
}

/** Tab Tài sản: NAV theo phiên kèm VN-Index quy đổi, cơ cấu, nguồn gốc lãi lỗ, biến động theo phiên. */
export function getPaperAssets(period: PaperAssetPeriod, account?: string | null, signal?: AbortSignal) {
  return request<PaperAssets>(withPaperAccount(`${base()}/api/paper/assets?period=${period}`, account), { cache: "no-store", signal });
}

/** Tab Danh mục: mã đang giữ, mức chốt lãi, chốt lỗ tự đặt, việc cần xem lại. */
export function getPaperPortfolio(account?: string | null, signal?: AbortSignal) {
  return request<PaperPortfolio>(withPaperAccount(`${base()}/api/paper/portfolio`, account), { cache: "no-store", signal });
}

/** Phương án cân tỷ trọng theo tỷ trọng đã lưu. */
export function getPaperRebalance(account?: string | null, signal?: AbortSignal) {
  return request<PaperRebalance>(withPaperAccount(`${base()}/api/paper/rebalance`, account), { cache: "no-store", signal });
}

/** Tính phương án theo tỷ trọng đang kéo; `save` thì lưu luôn. Không đặt lệnh nào. */
export function planPaperRebalance(targets: Record<string, number>, account?: string | null, save = false, signal?: AbortSignal) {
  return request<PaperRebalance>(withPaperAccount(`${base()}/api/paper/rebalance`, account), { method: save ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targets }), signal });
}

export function getPaperScenario(account?: string | null, signal?: AbortSignal) {
  return request<PaperScenario>(withPaperAccount(`${base()}/api/paper/scenario`, account), { cache: "no-store", signal });
}

const historyQuery = (period: PaperHistoryPeriod, symbol: string | null) => `?period=${period}${symbol ? `&symbol=${enc(symbol)}` : ""}`;

export function getPaperHistory(account?: string | null, period: PaperHistoryPeriod = "all", symbol: string | null = null, signal?: AbortSignal) {
  return request<PaperHistory>(withPaperAccount(`${base()}/api/paper/history${historyQuery(period, symbol)}`, account), { cache: "no-store", signal });
}

/** Một thương vụ kèm giá đóng cửa quanh lúc giữ, cho ngăn chi tiết của tab Lịch sử. */
export function getPaperTrade(id: number, account?: string | null, signal?: AbortSignal) {
  return request<PaperTradeDetail>(withPaperAccount(`${base()}/api/paper/trades/${id}`, account), { cache: "no-store", signal });
}

/** Lưu ghi chú của thương vụ; chuỗi trống là xóa. */
export function savePaperTradeNote(id: number, note: string, account?: string | null) {
  return request<{ id: number; note: string | null }>(withPaperAccount(`${base()}/api/paper/trades/${id}/note`, account), jsonBody("PUT", { note }));
}

export const paperTradesCsv = (period: PaperHistoryPeriod, symbol: string | null, account?: string | null) =>
  withPaperAccount(`/api/paper/export/trades${historyQuery(period, symbol)}`, account);

export function resetPaper() {
  return request<{ resets: number }>(`${base()}/api/paper/reset`, jsonBody("POST", { confirm: true }));
}

/** Xem trước một quy tắc bán chưa lưu theo vị thế của tài khoản ảo (chưa giữ mã thì giá vốn giả định `assumed_cost`). */
export function previewPaperRule(symbol: string, kind: string, value: number | null, side: RuleItem["side"],
  options: RuleOptions = NO_RULE_OPTIONS, signal?: AbortSignal, account?: string | null) {
  const q = new URLSearchParams({
    symbol,
    kind,
    side,
    ...(value === null ? {} : { value: String(value) }),
    vol_min: String(options.vol_min),
    min_sessions: String(options.min_sessions),
    period: String(options.period ?? 0),
  });
  return request<RuleItem & { assumed_cost: number | null }>(withPaperAccount(`${base()}/api/paper/rules/preview?${q}`, account), { cache: "no-store", signal });
}

export function getPaperRules(symbol: string, signal?: AbortSignal, account?: string | null) {
  return request<PaperRules>(withPaperAccount(`${base()}/api/paper/rules/${enc(symbol)}`, account), { cache: "no-store", signal });
}

export function addPaperRule(symbol: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions = NO_RULE_OPTIONS, account?: string | null) {
  return request<unknown>(withPaperAccount(`${base()}/api/paper/rules`, account), jsonBody("POST", { symbol, kind, value, side, ...options }));
}

/** Sửa thông số một quy tắc của tài khoản đang chọn (mã giữ nguyên); server kiểm tra quyền sở hữu. */
export function updatePaperRule(id: number, symbol: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions = NO_RULE_OPTIONS, account?: string | null) {
  return request<unknown>(withPaperAccount(`${base()}/api/paper/rules/${id}`, account), jsonBody("PUT", { symbol, kind, value, side, ...options }));
}

export function deletePaperRule(id: number, account?: string | null) {
  return request<unknown>(withPaperAccount(`${base()}/api/paper/rules/${id}`, account), { method: "DELETE" });
}

/** Tab Quy tắc bán: mọi mã đang giữ của tài khoản đang chọn kèm trạng thái quy tắc. */
export function getPaperRulesOverview(signal?: AbortSignal, account?: string | null) {
  return request<PaperRulesOverview>(withPaperAccount(`${base()}/api/paper/rules`, account), { cache: "no-store", signal });
}

/** Tải CSV (#66): link thường, trình duyệt gửi cookie phiên qua rewrite `/api/*`. */
export const PAPER_EXPORT_ORDERS = "/api/paper/export/orders";
export const PAPER_EXPORT_FILLS = "/api/paper/export/fills";
export const PAPER_EXPORT_ASSETS = "/api/paper/export/assets";

/** Giá đóng cửa 30 phiên của tối đa 100 mã, cho nét giá nhỏ ở cột mã của trang Đặt lệnh. */
export function getPaperSparks(symbols: string[], signal?: AbortSignal) {
  return request<{ sparks: Record<string, number[]> }>(`${base()}/api/paper/sparks?symbols=${enc(symbols.join(","))}`, { cache: "no-store", signal });
}

/** 60 nến ngày gần nhất cho ngăn chi tiết của Bảng giá (đọc cache của server, không chạy phân tích). */
export function getPaperCandles(symbol: string, signal?: AbortSignal) {
  return request<PaperCandles>(`${base()}/api/paper/candles/${enc(symbol)}`, { cache: "no-store", signal });
}

export function getPaperChart(symbol: string, signal?: AbortSignal, account?: string | null) {
  return request<PaperChartData>(withPaperAccount(`${base()}/api/paper/chart/${enc(symbol)}`, account), { cache: "no-store", signal });
}

// ------------------------------------------------------------------ Giải đấu (#86)

// Giải nhóm (#102, docs/private-league.md#api): người ngoài và mã sai cùng nhận 404
export function getLeagues(signal?: AbortSignal) {
  return request<LeaguesOverview>(`${base()}/api/leagues`, { cache: "no-store", signal });
}

export function getLeague(code: string, signal?: AbortSignal) {
  return request<LeagueDetail>(`${base()}/api/leagues/${enc(code)}`, { cache: "no-store", signal });
}

/** Đường đua giải nhóm (docs/private-league.md#đường-đua). Lỗi thì null: trang vẫn hiện phần còn lại. */
export async function getLeagueRace(code: string): Promise<LeagueRace | null> {
  try {
    return await request<LeagueRace>(`${base()}/api/leagues/${enc(code)}/race`, { cache: "no-store" });
  } catch (err) {
    if (err instanceof ApiError) return null;
    throw err;
  }
}

export function getLeagueFeed(code: string, signal?: AbortSignal) {
  return request<LeagueFeed>(`${base()}/api/leagues/${enc(code)}/feed`, { cache: "no-store", signal });
}

/** Bật, tắt cảm xúc hoặc chọn (bỏ) câu chọn sẵn trên một tin; trả tin sau khi đổi. */
export function reactLeagueFeed(code: string, key: string, kind: string) {
  return request<LeagueFeedItem>(`${base()}/api/leagues/${enc(code)}/feed/react`, jsonBody("POST", { key, kind }));
}

export function getLeagueSummary(code: string, signal?: AbortSignal) {
  return request<LeagueSummary>(`${base()}/api/leagues/${enc(code)}/summary`, { cache: "no-store", signal });
}

/** Bật, tắt cho nhóm xem danh mục cuối giải (mã và tỷ trọng %) */
export function setLeagueShowPortfolio(code: string, show: boolean) {
  return request<{ show_portfolio: boolean }>(`${base()}/api/leagues/${enc(code)}/me`, jsonBody("PUT", { show_portfolio: show }));
}

/** Thẻ chia sẻ giải nhóm: link công khai nên cần xác nhận (bất biến 5) */
export function createLeagueShareCard(code: string) {
  return request<ShareCardOwn>(`${base()}/api/leagues/${enc(code)}/share`, jsonBody("POST", { confirm: true }));
}

export function getLeagueInvite(invite: string, signal?: AbortSignal) {
  return request<LeagueInvite>(`${base()}/api/leagues/invite/${enc(invite)}`, { cache: "no-store", signal });
}

export function createLeague(input: LeagueInput) {
  return request<LeagueDetail>(`${base()}/api/leagues`, jsonBody("POST", input));
}

export function updateLeague(code: string, changes: Partial<LeagueInput>) {
  return request<LeagueDetail>(`${base()}/api/leagues/${enc(code)}`, jsonBody("PATCH", changes));
}

export function joinLeague(invite: string, rulesVersion: number) {
  return request<LeagueDetail>(`${base()}/api/leagues/invite/${enc(invite)}/join`,
    jsonBody("POST", { accept_rules: true, rules_version: rulesVersion }));
}

export function acceptLeagueRules(code: string, rulesVersion: number) {
  return request<LeagueDetail>(`${base()}/api/leagues/${enc(code)}/rules`,
    jsonBody("POST", { accept_rules: true, rules_version: rulesVersion }));
}

export function newLeagueCode(code: string) {
  return request<{ invite_code: string }>(`${base()}/api/leagues/${enc(code)}/invite-code`, jsonBody("POST", { confirm: true }));
}

export function kickLeagueMember(code: string, nickname: string) {
  return request<LeagueDetail>(`${base()}/api/leagues/${enc(code)}/kick`, jsonBody("POST", { confirm: true, nickname }));
}

export function leaveLeague(code: string) {
  return request<{ code: string; joined: boolean }>(`${base()}/api/leagues/${enc(code)}/leave`, jsonBody("POST", { confirm: true }));
}

export function endLeague(code: string) {
  return request<LeagueDetail & { last_session: string }>(`${base()}/api/leagues/${enc(code)}/end`, jsonBody("POST", { confirm: true }));
}

export function cancelLeague(code: string) {
  return request<{ code: string; status: string }>(`${base()}/api/leagues/${enc(code)}/cancel`, jsonBody("POST", { confirm: true }));
}

export function getContests(signal?: AbortSignal) {
  return request<ContestsOverview>(`${base()}/api/contests`, { cache: "no-store", signal });
}

export function getContest(code: string, signal?: AbortSignal) {
  return request<ContestDetail>(`${base()}/api/contests/${enc(code)}`, { cache: "no-store", signal });
}

/** Đường đua: ROI, hạng qua từng phiên (docs/contests.md#đường-đua). Lỗi thì null: trang vẫn hiện phần còn lại. */
export async function getContestRace(code: string): Promise<ContestRace | null> {
  try {
    return await request<ContestRace>(`${base()}/api/contests/${enc(code)}/race`, { cache: "no-store" });
  } catch (err) {
    if (err instanceof ApiError) return null;
    throw err;
  }
}

export function getContestRules(signal?: AbortSignal) {
  return request<ContestRules>(`${base()}/api/contests/rules`, { cache: "no-store", signal });
}

/** Nhân vật ở lễ trao giải (#86 bước 7b): `avatar` null là chưa tạo. */
export function getContestAvatar(signal?: AbortSignal) {
  return request<{ avatar: Avatar | null; gown?: boolean; profile: ContestProfile | null; locked: boolean; medals: AvatarMedal[]; nickname_locked: boolean }>(`${base()}/api/contests/avatar`, { cache: "no-store", signal });
}

/** Trang lễ trao giải (#86 bước 7c): lịch, nhân vật của mình. `ceremony` null là chưa có lịch. */
export function getContestCeremony(code: string, signal?: AbortSignal) {
  return request<CeremonyState & { contest: Omit<ContestInfo, "joined" | "left" | "entrants">; avatar: Avatar | null; gown?: boolean;
    profile: ContestProfile | null; is_admin: boolean; speech: CeremonySpeech | null; reactions: CeremonyReaction[] }>(
    `${base()}/api/contests/${enc(code)}/ceremony`, { cache: "no-store", signal });
}

/** Hội trường (#86 bước 7d): tín hiệu đang xem (5 giây một lần) kèm vỗ tay, icon cảm xúc; trả kịch bản, người có mặt mới. */
export function ceremonyBeat(code: string, clap = false, reaction: CeremonyReaction | null = null) {
  return request<CeremonyState>(`${base()}/api/contests/${enc(code)}/ceremony/presence`, jsonBody("POST", { clap, reaction }));
}

/** Lời phát biểu của 3 hạng đầu, viết trước giờ lễ; chuỗi rỗng là xóa. Sửa thì chờ admin duyệt lại. */
export function setCeremonySpeech(code: string, text: string) {
  return request<{ speech: CeremonySpeech | null }>(`${base()}/api/contests/${enc(code)}/ceremony/speech`, jsonBody("PUT", { text }));
}

/** URL file nhạc lễ và giọng thuyết minh (server đọc file trong thư mục lễ) */
export function ceremonyMusicUrl(name: string) {
  return `/api/contests/ceremony/music/${enc(name)}`;
}
export function ceremonyAudioUrl(code: string, key: string) {
  return `/api/contests/${enc(code)}/ceremony/audio/${enc(key)}.mp3`;
}

/** Admin tạm dừng, chạy tiếp kịch bản; thời gian dừng cộng vào giờ kết thúc lễ. */
export function setCeremonyPaused(code: string, pause: boolean) {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}/ceremony/${pause ? "pause" : "resume"}`,
    jsonBody("POST", { confirm: true }));
}

export function setCeremonyRsvp(code: string, on: boolean) {
  return request<{ ceremony: Ceremony }>(`${base()}/api/contests/${enc(code)}/ceremony/rsvp`, jsonBody("PUT", { on }));
}

export function saveContestAvatar(avatar: Avatar) {
  return request<{ avatar: Avatar }>(`${base()}/api/contests/avatar`, jsonBody("PUT", avatar));
}

export function setContestNickname(nickname: string) {
  return request<{ nickname: string; display: string; hidden: boolean }>(`${base()}/api/contests/profile`, jsonBody("PUT", { nickname }));
}

/** Tham gia giải: gửi kèm phiên bản thể lệ đã đọc; thể lệ đổi thì API trả 409. */
export function joinContest(code: string, rulesVersion: number) {
  return request<{ code: string; joined: boolean }>(`${base()}/api/contests/${enc(code)}/join`, jsonBody("POST", { accept_rules: true, rules_version: rulesVersion }));
}

/** Tạo thẻ chia sẻ (#86 bước 6): link công khai nên cần `{confirm: true}`; cùng phiên đã có thẻ thì trả thẻ đó. */
export function createShareCard(code: string) {
  return request<ShareCardOwn>(`${base()}/api/contests/${enc(code)}/share`, jsonBody("POST", { confirm: true }));
}

export function revokeShareCard(token: string) {
  return request<void>(`${base()}/api/contests/shares/${enc(token)}`, { method: "DELETE" });
}

/** Công khai, không cần đăng nhập: số liệu đã chụp của thẻ. */
export function getShareCard(token: string, signal?: AbortSignal) {
  return request<ShareCard>(`${base()}/api/share/${enc(token)}`, { cache: "no-store", signal });
}

/** Một lượt mở link (gọi từ trình duyệt, mỗi phiên trình duyệt một lần). */
export function markShareOpened(token: string) {
  return request<void>(`${base()}/api/share/${enc(token)}/open`, { method: "POST" });
}

export function leaveContest(code: string) {
  return request<{ code: string; joined: boolean }>(`${base()}/api/contests/${enc(code)}/leave`, jsonBody("POST", { confirm: true }));
}

// Trao thưởng giải đấu (#86 bước 7a): chỉ admin. Xem lệnh của một người được ghi vào nhật ký quản trị.
export function getAdminContests() {
  return request<{ contests: AdminContest[] }>(`${base()}/api/admin/contests`, { cache: "no-store" });
}

export function getAdminContest(code: string, signal?: AbortSignal) {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}`, { cache: "no-store", signal });
}

export function getAdminContestOrders(code: string, login: string) {
  return request<AdminContestOrders>(`${base()}/api/admin/contests/${enc(code)}/orders?login=${enc(login)}`, { cache: "no-store" });
}

/** Loại (có lý do) hoặc bỏ loại (`reason` rỗng); giải đã kết thúc thì người thắng được chọn lại. */
export function setContestDisqualified(code: string, login: string, reason: string) {
  return request<{ added: string[]; removed: string[]; review: AdminContestReview }>(
    `${base()}/api/admin/contests/${enc(code)}/disqualify`, jsonBody("POST", { confirm: true, login, reason }));
}

/** Đặt, đổi lịch lễ (#86 bước 7c): `starts_at` giờ Việt Nam `2026-12-05T20:00`. Người bấm Nhắc tôi và người thắng
 * nhận lời nhắc nên cần `{confirm: true}`. */
export function scheduleCeremony(code: string, body: { starts_at: string; palette: CeremonyPalette; title: string; subtitle: string;
  music_bg: string; music_award: string }) {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}/ceremony`, jsonBody("PUT", { confirm: true, ...body }));
}

/** Duyệt hoặc ẩn lời phát biểu của người thắng (ghi nhật ký quản trị). */
export function reviewCeremonySpeech(code: string, login: string, status: "approved" | "hidden") {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}/ceremony/speech`,
    jsonBody("POST", { confirm: true, login, status }));
}

export function cancelCeremony(code: string) {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}/ceremony/cancel`, jsonBody("POST", { confirm: true }));
}

/** Công bố bảng xếp hạng đang đóng băng (khi không tổ chức lễ, hoặc cần công bố sớm). */
export function revealContestBoard(code: string) {
  return request<AdminContestReview>(`${base()}/api/admin/contests/${enc(code)}/reveal`, jsonBody("POST", { confirm: true }));
}

/** Cộng gói cho người thắng chưa nhận, gửi email; giải chuyển sang Đã trao thưởng. */
export function awardContest(code: string) {
  return request<{ granted: { login: string; prize: string; plan_name: string; days: number; end: string }[]; emailed: number; review: AdminContestReview }>(
    `${base()}/api/admin/contests/${enc(code)}/prizes`, jsonBody("POST", { confirm: true }));
}

// ------------------------------------------------------------------ Mở tài khoản thật (#87)

export function getPartners(signal?: AbortSignal) {
  return request<PartnersInfo>(`${base()}/api/partners`, { cache: "no-store", signal });
}

/** Đóng banner Chuyển sang tài khoản thật (#87): 30 ngày sau mới hiện lại. */
export function dismissPartnerBanner() {
  return request<null>(`${base()}/api/partners/banner/dismiss`, { method: "POST" });
}

// Hành trình đầu tư (#95) -----------------------------------------------------------

export function getJourney(signal?: AbortSignal) {
  return request<Journey>(`${base()}/api/journey`, { cache: "no-store", signal });
}

/** Nhận thưởng một chặng đã xong; nhận lại không cộng thêm. Trả hành trình mới. */
/** Hỗ trợ và góp ý (docs/feedback.md): lưu góp ý, máy chủ báo admin qua webhook nếu có. */
export function sendFeedback(input: FeedbackInput) {
  return postJson<{ id: number; created_at: string }>("/api/feedback", { ...input, confirm: true });
}

export function claimJourneyStage(stage: string) {
  return postJson<Journey>(`/api/journey/${enc(stage)}/claim`, {});
}

// Giấy chứng nhận đầu tư (#104, docs/certificates.md#api) -------------------------------------------------------------

/** Ba cấp, tiêu chí, trạng thái bài thi. `preview`: chế độ xem trước của admin (WYCKOFF_CERT_DEV), không ghi gì. */
export function getCertificates(preview?: CertPreview | null, signal?: AbortSignal) {
  const q = preview ? `?xem-truoc=${enc(preview)}` : "";
  return request<CertificatesView>(`${base()}/api/certificates${q}`, { cache: "no-store", signal });
}

/** Bắt đầu, hoặc mở lại lượt thi đang làm của một cấp. Đề không kèm đáp án. */
export function startCertExam(level: number, preview = false) {
  return postJson<CertExam>(`/api/certificates/${level}/exam`, { preview });
}

/** Nộp bài: `answers[i]` là vị trí lựa chọn đã chọn của câu i (theo thứ tự hiện), null khi bỏ trống. */
export function submitCertExam(attemptId: number, answers: (number | null)[]) {
  return postJson<CertExamResult>(`/api/certificates/exams/${attemptId}/submit`, { answers });
}

/** Họ tên in trên bằng, hiện họ tên ở trang xác minh công khai hay không. */
export function updateCertificate(level: number, patch: { print_name?: string; show_name?: boolean }) {
  return request<Certificate>(`${base()}/api/certificates/${level}`, jsonBody("PATCH", patch));
}

/** Trang xác minh công khai (mã QR trên bằng), không cần đăng nhập. */
export function getCertVerify(code: string, signal?: AbortSignal) {
  return request<CertVerify>(`${base()}/api/share/cert/${enc(code)}`, { cache: "no-store", signal });
}

// Chuông thông báo (docs/notifications.md) ---------------------------------------------------

export function getNotificationSummary(signal?: AbortSignal) {
  return request<NotificationSummary>(`${base()}/api/notifications/summary`, { cache: "no-store", signal });
}

export interface NotificationQuery {
  category?: string | null;
  /** Tìm trong tiêu đề, nội dung (mã cổ phiếu, loại tin) */
  q?: string;
  status?: "all" | "unread" | "read";
  sort?: "new" | "old";
  /** `next` của trang trước */
  cursor?: number | null;
}

/** Danh sách tin theo trang, có tìm, lọc đã đọc và sắp xếp (docs/notifications.md#api). */
export function getNotifications(query: NotificationQuery = {}, signal?: AbortSignal) {
  const q = new URLSearchParams();
  if (query.category) q.set("nhom", query.category);
  if (query.q?.trim()) q.set("q", query.q.trim());
  if (query.status === "unread") q.set("trang-thai", "chua-doc");
  if (query.status === "read") q.set("trang-thai", "da-doc");
  if (query.sort === "old") q.set("sap-xep", "cu");
  if (query.cursor != null) q.set(query.sort === "old" ? "sau" : "truoc", String(query.cursor));
  const qs = q.toString();
  return request<NotificationPage>(`${base()}/api/notifications${qs ? `?${qs}` : ""}`, { cache: "no-store", signal });
}

export function getNotification(id: number, signal?: AbortSignal) {
  return request<NotificationDetail>(`${base()}/api/notifications/${id}`, { cache: "no-store", signal });
}

/** Đánh dấu đã đọc (chỉ ghi dữ liệu của mình, không cần `confirm`). */
export function readNotification(id: number) {
  return postJson<NotificationDetail>(`/api/notifications/${id}/read`, {});
}

export function readAllNotifications(category: string | null = null) {
  return postJson<{ updated: number; ids: number[] }>("/api/notifications/read-all", category ? { nhom: category } : {});
}

/** Hoàn tác đọc hết: đưa các tin (`ids` của `readAllNotifications`) về chưa đọc. */
export function unreadNotifications(ids: number[]) {
  return postJson<{ updated: number }>("/api/notifications/unread", { ids });
}
