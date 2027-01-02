// Kiểu dữ liệu khớp với view model của FastAPI (wyckoff/web/viewmodel.py, wyckoff/web/app.py).
import type { Avatar } from "./avatar";

export type Timeframe = "1D" | "1W";

/** GET /api/telemetry: cấu hình SDK Application Insights của trình duyệt; `{}` khi máy chủ chưa bật. */
export interface TelemetryConfig {
  connection_string?: string;
  /** ID ẩn danh (HMAC của tên đăng nhập, 16 ký tự hex); null khi chưa đăng nhập, không chơi thử */
  user?: string | null;
}

/** GET /api/auth/session. `enabled` false: máy chủ chưa bật đăng nhập, ai mở trang cũng vào được. */
export interface SessionInfo {
  enabled: boolean;
  authenticated: boolean;
  username: string | null;
  email: string | null;
  role: "admin" | "user" | null;
  /** Đăng ký tài khoản (#34): invite (cần mã mời), open, off */
  signup: "invite" | "open" | "off";
  consent_pending: boolean;
  /** Phiên chơi thử không cần đăng ký (#88) khi chưa đăng nhập: tên khách và giờ hết hạn (23:59 hôm nay) */
  trial: { name: string; expires: string } | null;
  /** Máy chủ có bật chơi thử (`WYCKOFF_TRIAL=1`) */
  trial_enabled: boolean;
  /** Cổ phiếu, Lọc cổ phiếu, Danh mục còn "Sắp ra mắt" với tài khoản này (WYCKOFF_SOON_PAGES, không áp cho admin) */
  soon_pages?: boolean;
  /** Phân tích cổ phiếu mở nhưng chỉ có mã DEMO với tài khoản này (WYCKOFF_ANALYSIS_DEMO_ONLY, không áp cho admin) */
  analysis_demo_only?: boolean;
  /** Vốn ảo của tài khoản tập luyện (đồng) cho trang Bắt đầu; null khi không bật chơi thử */
  trial_capital: number | null;
  /** Phiên của tài khoản đã bật xác thực hai lớp (#78) */
  mfa?: boolean;
  /** Admin chưa bật hai lớp khi máy chủ bắt buộc: chỉ dùng được trang Tài khoản (#78) */
  mfa_setup_required?: boolean;
  /** Tên hiển thị và ảnh đại diện cho thanh trên cùng; null khi chơi thử hoặc chưa đăng nhập */
  profile?: UserProfile | null;
  /** POST /api/auth/login: đúng mật khẩu, chờ mã hai lớp */
  mfa_required?: boolean;
  /** POST /api/auth/reset: đã đặt mật khẩu, đăng nhập lại kèm mã hai lớp */
  mfa_login?: boolean;
  /** #98: email đã xác minh nhưng chưa kích hoạt bằng mã mời: chuyển tới /kich-hoat (mã đã gửi tới email) */
  activation_required?: boolean;
  /** Đi kèm `activation_required`: đã đủ số tài khoản cho phép nên không gửi mã */
  full?: boolean;
  /** Xác minh email, kích hoạt (#98): đã nhận dữ liệu Đầu tư giả lập của phiên chơi thử (#88); null khi không có */
  trial_claimed?: boolean | null;
  /** Máy chủ bật đăng nhập bằng Google (#34): hiện nút Google */
  google?: boolean;
  /** Máy chủ bật đăng nhập bằng Facebook: hiện nút Facebook */
  facebook?: boolean;
  /** Tài khoản đã có mật khẩu; false: chỉ đăng nhập bằng Google, Xác nhận lại dùng Google */
  has_password?: boolean;
}

/** GET /api/auth/activate (#98): email (che bớt) đã nhận mã mời, đã đủ chỗ chưa, hạn của mã (giờ). */
export interface ActivationInfo {
  email: string;
  full: boolean;
  hours: number;
  /** Tài khoản tạo thẳng từ Google (#98) chưa đồng ý điều khoản: đồng ý ở trang Kích hoạt */
  consent: boolean;
}

/** GET /api/auth/facebook/pending: email Facebook gợi ý (có thể trống, chưa xác minh) ở /dang-ky/facebook */
export interface FacebookPending {
  email: string;
  trial: boolean;
}

/** GET /api/auth/google/pending (#34): email Google đang chờ tạo tài khoản ở /dang-ky/google */
export interface GooglePending {
  email: string;
  trial: boolean;
}

/** GET /api/account/mfa (#78). `required`: không được tắt (admin hoặc đang kết nối DNSE, khi máy chủ bắt buộc). */
export interface MfaStatus {
  available: boolean;
  enabled: boolean;
  enabled_at: string | null;
  recovery_left: number;
  required: boolean;
  enforced: boolean;
}

/** POST /api/account/mfa/setup: khóa chỉ trả ở bước này. `qr_svg` là SVG do máy chủ dựng. */
export interface MfaSetup {
  secret: string;
  uri: string;
  qr_svg: string;
}

/** Bật hai lớp hoặc tạo lại mã: 10 mã khôi phục, chỉ trả đúng một lần. */
export interface MfaCodes extends MfaStatus {
  recovery_codes: string[];
}

/** /api/account: trang Tài khoản (#50). Chỉ thông tin của chính người đang đăng nhập. */
/** GET/PUT /api/account/settings (#73). */
/** Hồ sơ hiển thị (trang /tai-khoan). `avatar.kind`: chữ cái đầu, ảnh trong bộ có sẵn (`preset`) hoặc ảnh tải lên (`url`). */
export interface UserProfile {
  display_name: string | null;
  avatar: { kind: "initials" | "preset" | "image"; preset: string | null; url: string | null };
}

/** GET/PUT /api/account/profile, PUT /api/account/avatar */
export interface ProfileResponse extends UserProfile {
  presets: string[];
  name_max: number;
}

export interface UserSettings {
  theme: "dark" | "light" | "system";
  themes: ("dark" | "light" | "system")[];
}

export interface AccountInfo {
  /** false: máy chủ chưa bật đăng nhập (chạy trên máy này) */
  enabled: boolean;
  login: string;
  email: string | null;
  role: "admin" | "user";
  status: "active" | "pending" | "locked";
  verified_at: string | null;
  created: string | null;
  /** false với admin cấu hình trong .env (đổi bằng scripts/set_password.py) và tài khoản chưa có mật khẩu */
  can_change_password: boolean;
  /** false: tài khoản tạo bằng Google, chưa đặt mật khẩu (đặt qua Quên mật khẩu) */
  has_password: boolean;
  /** Đăng nhập bằng Google (#34); null khi chưa bật đăng nhập */
  google: { available: boolean; linked: { email: string; linked_at: string; last_used: string | null } | null } | null;
  /** Đăng nhập bằng Facebook; `linked.email` có thể trống (Facebook không trả email) */
  facebook: { available: boolean; linked: { email: string; linked_at: string; last_used: string | null } | null } | null;
  /** Phiên còn hiệu lực của tài khoản; null khi chưa bật đăng nhập */
  sessions: { count: number; current_expires: string | null } | null;
  /** Số mã ở Nắm giữ và Theo dõi */
  holdings: number;
  watchlist: number;
}

// Điều khoản, quyền riêng tư, miễn trừ (#40)
export interface LegalDocSummary {
  slug: string;
  title: string;
  version: number;
  updated: string;
}

export interface LegalDoc extends LegalDocSummary {
  markdown: string;
  draft: boolean;
  missing_contact: boolean;
}

export interface ConsentStatus {
  required: boolean;
  pending: LegalDocSummary[];
  docs: LegalDocSummary[];
  history: { doc: string; version: number; accepted_at: string }[];
}

export interface Bar {
  t: string; // YYYY-MM-DD
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vr: number | null; // volume / TB20
  vma: number | null; // TB20 volume
  ema_fast: number | null; // EMA ngắn, chu kỳ trong ema_periods
  ema_slow: number | null; // EMA dài
  rs: number | null; // RS = giá đóng cửa / chỉ số so sánh (#38); không có bối cảnh thị trường thì null
  rs_sma: number | null; // đường trung bình của RS
}

export interface ChartEvent {
  kind: string;
  t: string;
  i: number; // vị trí trong `bars`
  price: number;
  above: boolean;
  current: boolean; // thuộc cấu trúc hiện tại
  status: RevisionStatus;
}

export type RevisionStatus = "potential" | "confirmed" | "rejected";

export interface RevisionChange {
  date: string;
  subject: string;
  status: RevisionStatus | "developing";
  reason: string;
}

export interface RangeBox {
  id: number;
  support: number;
  resistance: number;
  i0: number;
  i1: number;
  active: boolean;
  current: boolean;
  drawn?: boolean; // khung vẽ trên biểu đồ: cấu trúc hiện tại, hoặc range vừa thoát khi chưa có cấu trúc mới
  context: string;
}

export interface PhaseSegment {
  phase: string; // A-E, "invalid", hoặc "potential" (giá ra ngoài biên range, chờ xác nhận)
  i0: number;
  i1: number;
}

export interface StageSegment {
  kind: "up" | "down" | "up_potential" | "down_potential" | "range" | "accumulation" | "accumulation_developing" | "accumulation_potential" | "reaccumulation" | "reaccumulation_developing" | "reaccumulation_potential" | "distribution" | "distribution_developing" | "distribution_potential" | "redistribution" | "redistribution_developing" | "redistribution_potential" | "none";
  label: string;
  i0: number;
  i1: number;
}

export type StepStatus = "done" | "current" | "pending";

export interface PhaseInfo {
  phase: string | null;
  title: string;
  steps: { id: string; status: StepStatus }[];
  since: string | null;
  reason: string;
  support: number | null;
  resistance: number | null;
  atr: number;
  range_context: string | null;
}

export interface StrengthSignal {
  key: string;
  title: string;
  text: string;
  points: number; // -1 | 0 | +1
}

export interface TrendStrength {
  side: "demand" | "supply";
  level: "mạnh" | "trung bình" | "yếu đi";
  score: number;
  headline: string;
  up_volume_pct: number | null; // tỷ trọng khối lượng phiên tăng
  window: number;
  signals: StrengthSignal[];
  correction: { active: boolean; quality: "light" | "normal" | "heavy" | null; verdict: string };
}

export interface StageInfo {
  view: "range" | "trend" | "transition"; // trong range: có pha; xu hướng: có sức mạnh cung cầu
  stage: string | null; // Markup | Markdown; null khi trong range hoặc chưa có xu hướng
  revision_status: RevisionStatus | "developing" | null; // mức chắc chắn của xu hướng hiện tại theo dữ liệu về sau
  trend_conditions: { key: string; label: string; met: boolean; detail: string }[]; // điều kiện của Markup / Markdown hiện tại
  trend_supporting: string[]; // sự kiện hỗ trợ: SOW, LPSY hoặc SOS, LPS; không bắt buộc
  trend_state: string | null; // Markup: Early, Established, Extended, Weakening; không phải pha Wyckoff
  trend_steps: { id: string; status: StepStatus }[]; // dải trạng thái Markup; rỗng khi không phải Markup hoặc chưa có breakout
  primary: "accumulation" | "distribution"; // giả thuyết hiện trên thẻ khi trong range; giả thuyết còn lại nằm trong phần gập
  accumulation: {
    level: "potential" | "developing" | "confirmed" | "rejected";
    structure_type: string;
    label: string | null;
    since: string;
    reason: string;
    conditions: { key: string; label: string; met: boolean; detail: string }[];
    supporting: string[]; // sự kiện làm bằng chứng, không bắt buộc
    leaning: string | null; // range sau Markup: nghiêng về Re-accumulation hay Distribution
  } | null; // mức Accumulation / Re-accumulation của range hiện tại
  distribution: StageInfo["accumulation"]; // mức Distribution của range hiện tại, xét song song với Re-accumulation
  market: { state: string | null; structure: string | null; leaning: string | null }; // Market State tách khỏi Market Structure
  evidence: { met: number; total: number; level: "cao" | "trung bình" | "thấp" } | null; // độ đầy đủ của bằng chứng, không phải xác suất
  structure_type: string;
  strength: TrendStrength | null;
  note: string | null; // lưu ý từ kết quả kiểm định khi có pha C trong range
  distribution_phase: {
    phase: string | null;
    title: string;
    steps: { id: string; status: StepStatus }[];
    since: string | null;
    reason: string;
    events: string[];
  } | null; // pha theo sơ đồ phân phối khi đang trong range, chỉ ghi nhận
  title: string;
  since: string | null;
  reason: string;
  prior_stage: string | null;
  candidates: string[]; // giả thuyết khi đang trong range, chưa chốt
  range_id: number | null;
  last_resolved: { range_id: number; label: string; date: string } | null;
}

export interface ConfidenceFactor {
  factor: string;
  points: number;
  evidence: string;
  key: string;
}

export interface Confidence {
  level: "thấp" | "trung bình" | "cao" | "không áp dụng";
  score: number | null;
  factors: ConfidenceFactor[];
}

export interface WyckoffEvent {
  id: string;
  kind: string;
  text: string;
  date: string;
  confirmed_date: string | null;
  close: number;
  vol_ratio: number | null;
  spread_atr: number | null;
  close_pos: number | null;
  status: RevisionStatus;
}

export interface Level {
  id: string;
  type: "confirm" | "invalidate";
  label: string;
  condition: string;
  price: number | null;
}

export interface Target {
  direction: "up" | "down";
  reached: boolean; // giá hiện tại đã đi qua mức thận trọng
  columns: number;
  box: number;
  reversal: number;
  count_from: string;
  count_to: string;
  count_to_event: string | null;
  base_low?: number;
  base_high?: number;
  count_line: number;
  conservative: number;
  aggressive: number;
  provisional: boolean;
}

export interface Analysis {
  symbol: string;
  timeframe: Timeframe;
  as_of: string;
  price_unit: string;
  notices: string[];
  warnings: string[];
  bars: Bar[]; // toàn bộ lịch sử đã phân tích
  view_from: number; // nến đầu tiên của khung nhìn mặc định
  chart_events: ChartEvent[];
  ranges: RangeBox[];
  phase_segments: PhaseSegment[];
  stage_segments: StageSegment[];
  ema_periods: [number, number];
  ema_crosses: { i: number; up: boolean }[]; // phiên EMA ngắn cắt EMA dài
  revision_changes: RevisionChange[];
  stage: StageInfo;
  phase: PhaseInfo;
  confidence: Confidence;
  events: WyckoffEvent[];
  scenarios: Scenarios;
  levels: Level[];
  target: Target | null;
  target_down: Target | null;
  market: { benchmark: string; trend: string; rs_change_60d_pct: number | null } | null;
  diagnosis: Diagnosis;
  volume_notes: VolumeNote[]; // nhãn khối lượng VSA trên pane khối lượng (wyckoff/web/vsa.py)
  pro: WyckoffPro;
  /** Mẫu hình LTSR (wyckoff/ltsr/view.py), chỉ khung ngày; null ở khung tuần hoặc khi không tính được */
  ltsr: Ltsr | null;
  /** RSI, MACD để đối chiếu (wyckoff/momentum.py); null khi không tính được */
  momentum: Momentum | null;
  /** Ký hiệu trên cột khối lượng (wyckoff/volume_marks.py); null khi không tính được */
  volume_marks: VolumeMarks | null;
}

export type VolumeMarkKind = "surge" | "selloff" | "buying_climax" | "selling_climax" | "effort";
/** `i` là vị trí nến trong `bars`; `facts` là câu số liệu, `note` là câu nhắc chung, server soạn sẵn */
export interface VolumeMark { i: number; kind: VolumeMarkKind; facts: string }
export interface VolumeMarks {
  kinds: Record<VolumeMarkKind, { name: string; text: string }>;
  marks: VolumeMark[];
  note: string;
}

/** Các chuỗi cùng thứ tự với `bars`, null là chưa đủ nến. MACD, tín hiệu, chênh lệch theo % giá. */
/** Chuỗi của một chỉ báo người dùng chọn (wyckoff/chart_indicators.py), khóa là mã như "ema-10-20" */
export type IndicatorValues = (number | null)[];
/** Phiên EMA nhanh cắt lên (`up`) hay cắt xuống EMA chậm; `i` là vị trí nến, `price` là mức đường chậm */
export interface EmaCross { i: number; up: boolean; price: number }
/** Khối lượng theo mức giá (ước tính), các mức từ thấp lên cao; `start` là vị trí nến đầu được tính, `poc` mức nhiều nhất */
export interface VolumeProfileData { start: number; sessions: number; rows: { low: number; high: number; volume: number }[]; poc: number; value_low: number; value_high: number }
export type IndicatorSeries = Record<string,
  VolumeProfileData | { values: IndicatorValues } | { fast: IndicatorValues; slow: IndicatorValues; cross: EmaCross[] } | { upper: IndicatorValues; mid: IndicatorValues; lower: IndicatorValues } | { macd: IndicatorValues; signal: IndicatorValues; hist: IndicatorValues }>;

export interface Momentum {
  unit: string;
  rsi_period: number;
  macd_periods: [number, number, number];
  rsi_levels: [number, number];
  rsi: (number | null)[];
  macd: (number | null)[];
  signal: (number | null)[];
  hist: (number | null)[];
  rsi_text: string;
  macd_text: string;
}

// Mẫu hình Kiểm tra cung – Rũ bỏ – Đảo chiều (docs/ltsr.md): server tính và soạn câu, giao diện chỉ hiện.
export type LtsrState = "CONTRACTION" | "LOW_VOLUME_TEST" | "SELL_OFF" | "REJECTION" | "RETEST" | "CONFIRMED" | "FAILED" | "EXPIRED";
export interface LtsrEvent {
  id: string;
  state: LtsrState;
  label: string;
  mark: string | null; // chữ trên biểu đồ: T, SO, R, ST, C, F
  date: string; // phiên diễn ra
  detected: string; // phiên nhận biết được
  close: number;
  volume: number;
  reason: string;
  score: number;
  checks: { label: string; met: boolean; value: string }[];
}
export interface LtsrLevel { key: "support" | "low_zone" | "midpoint" | "confirm" | "invalid"; label: string; price: number; price2?: number; from: string }
/** Mẫu hình đã qua: đủ để vẽ lên biểu đồ */
export interface LtsrPattern {
  id: string;
  state: LtsrState;
  state_label: string;
  confirmation_label: string;
  cause_label: string | null;
  ended: string | null;
  score: number;
  events: LtsrEvent[];
  levels: LtsrLevel[];
}
export interface LtsrCurrent extends LtsrPattern {
  confirmation: string;
  context_label: string;
  sell_off_label: string | null;
  score_parts: { key: string; label: string; max: number; points: number; reasons: { text: string; delta: number }[] }[];
  checklist: { key: string; label: string; status: "met" | "pending" | "skipped" | "failed" }[];
  comment: string;
  positives: string[];
  risks: string[];
  next: string | null;
  invalidation: string | null;
  metrics: { label: string; value: string; how: string }[];
  effort: { step: string; date: string; text: string }[];
}
export interface Ltsr {
  short: string;
  name: string;
  note: string;
  as_of: string;
  locked: boolean;
  message?: string;
  data: { ok: boolean; problem: string | null; notes: string[] };
  /** Kết quả kiểm thử trên lịch sử của đúng bộ ngưỡng đang chạy; null khi chưa có */
  history: string | null;
  current: LtsrCurrent | null;
  /** Chỉ các lần đã xác nhận */
  past: LtsrPattern[];
  /** Câu đếm số lần thất bại, hết hạn không hiện */
  hidden: string | null;
  /** Mẫu hình thất bại ở phiên mới nhất, cho chuông; giao diện không vẽ */
  just_failed: LtsrPattern[];
}

// Số liệu trang Phương pháp Wyckoff (wyckoff/web/wyckoff_pro.py): server tính hết, giao diện chỉ hiện.
export type ProTone = "climax" | "neutral" | "demand" | "supply";

export interface ProEvent {
  kind: string;
  label: string; // "SC?" khi còn chờ xác nhận
  name: string;
  tone: ProTone;
  date: string;
  price: number;
  note: string | null; // "Chờ xác nhận", "Đang hình thành"; null khi đã xác nhận
}

export interface ProScenario {
  id: "down" | "up";
  title: string;
  label: string; // nhãn ở cuối đường minh họa
  level: number;
  volume: string; // điều kiện khối lượng, câu ngắn
  confirm: string;
  reject: string; // điều kiện xác nhận của kịch bản kia
  score: number; // điểm hỗ trợ 0–100, hai kịch bản cộng lại 100; không phải xác suất
  rank: string; // "Ưu tiên", "Thay thế", "Cân bằng"
  status?: string; // "Chờ xác nhận"; server bản cũ không có, như `checks`
  checks?: ProCheck[];
  path: number[]; // 8 mức giá minh họa, bắt đầu từ giá đóng cửa; không phải dự báo
}

/** Điều kiện của kịch bản và số hiện tại; `met` null: chỉ xét ở phiên giá qua mốc (khối lượng). */
export interface ProCheck {
  key: "price" | "volume";
  label: string;
  need: string;
  now: string;
  met: boolean | null;
  gap_pct: number | null; // % từ giá đóng cửa tới mốc
  note?: string;
}

/** Một trong bốn tín hiệu của điểm hỗ trợ; kịch bản giảm được cộng `down` điểm, kịch bản tăng nhận số đối. */
export interface ProFactor {
  key: "place" | "trend" | "volume" | "share";
  label: string;
  value: string;
  brief: string; // bản ngắn cho mục Dữ liệu đối chiếu
  down: number;
}

export interface WyckoffPro {
  quote: { price: number; change: number; pct: number | null; high: number; low: number; volume: number; vol_ratio: number | null; vol_vs_avg_pct: number | null; date: string; state?: BreadthState | null };
  unit: string; // phiên, tuần
  avg_label: string; // TB20
  phase: "A" | "B" | "C" | "D" | "E" | null;
  phase_title: string;
  stage: string;
  range: { support: number; resistance: number; from: string } | null;
  /** Phiên giá thoát khỏi khung đang vẽ; null khi chưa thoát, không có khi API bản cũ */
  box_exit?: { i: number; date: string; direction: "up" | "down" } | null;
  place: "below" | "inside" | "above" | null;
  place_label: string;
  down_share: number | null; // % khối lượng thuộc nến giảm trong `down_window` nến gần nhất
  up_share: number | null; // như trên với nến tăng; phần còn lại là nến đứng giá
  down_window: number;
  summary: string;
  topics: { key: "phase" | "volume" | "scenario"; label: string; title: string; text: string }[];
  events: ProEvent[]; // mới nhất trước, bỏ sự kiện đã bị bác bỏ
  kinds: Record<string, { name: string; text: string }>; // tên và câu giải thích của từng loại sự kiện trên biểu đồ
  scenarios: ProScenario[];
  factors: ProFactor[];
  /** Kịch bản có điểm hỗ trợ cao hơn; `id` null khi hai hướng bằng điểm */
  lead: { id: "down" | "up" | null; score: number; title: string; trend: string; text: string; opening?: string };
  levels: { label: string; price: number; pct: number | null }[];
}

/** GET /api/analysis/{mã}/frames: nến ngày gộp thành tuần, tháng. */
export interface ProFrame {
  tf: "1D" | "1W" | "1M";
  label: string;
  bars: { t: string; end: string; o: number; h: number; l: number; c: number; v: number }[];
  change: number | null;
  /** Trần, sàn của phiên cuối, chỉ ở khung ngày */
  state?: BreadthState | null;
  low: number;
  high: number;
  volume: number;
  from: string;
  to: string;
  trend_bars: number;
  trend: string;
  open?: boolean; // kỳ cuối chưa kết thúc: giá đóng cửa, khối lượng của kỳ còn thay đổi
}

export interface ProFrames {
  symbol: string;
  as_of: string;
  place: string;
  range: { support: number; resistance: number } | null;
  frames: ProFrame[];
}

/** Phân phối biến động (%) và mức giảm sâu nhất trong kỳ, trên toàn bộ mẫu. */
export interface OutcomeSpread { median: number; q1: number; q3: number; min: number; max: number; mae: number; mae_worst: number }

/** GET /api/analysis/{mã}/after-events: giá sau mỗi sự kiện trong nhật ký của engine. */
export interface AfterEvents {
  kinds: { kind: string; name: string; count: number }[];
  kind: string | null;
  sessions: number;
  horizons: number[];
  pending: number;
  stats: { n: number; avg: number | null; up_pct: number | null; small: boolean };
  baseline: { n: number; avg: number | null; up_pct: number | null };
  rows: { symbol: string; date: string; noted: string; from: number; to: number; end: string; pct: number | null; mae?: number | null }[];
  /** null: chưa có mẫu; `bins` null: ít hơn `min_n` mẫu. Nhóm gồm mút phải, không gồm mút trái */
  spread?: {
    events: OutcomeSpread; baseline: OutcomeSpread | null; min_n: number;
    bins: { from: number | null; to: number | null; n: number; pct: number; base_pct: number }[] | null;
  } | null;
  symbols: number;
  scope: "symbol" | "watchlist";
  can_watchlist: boolean;
  failed: string[];
}

// Cột Chẩn đoán (wyckoff/web/diagnosis.py, Wyckoff Workspace 10/12/2026): lớp chỉ ghi nhận, mẫu câu tất định.
// tone: ok nghiêng về phía cầu, bad nghiêng về phía cung, warn trung tính hoặc chưa rõ.
export type LawTone = "ok" | "warn" | "bad";

export interface WyckoffLaw {
  key: "supply_demand" | "cause_effect" | "effort_result";
  name: string;
  tone: LawTone;
  verdict: string;
  detail: string;
}

export interface Diagnosis {
  side: "accumulation" | "distribution" | null;
  phase: string | null; // A–E của phía đang theo dõi; xu hướng là E
  composite_man: string;
  laws: WyckoffLaw[];
}

// Kịch bản theo trạng thái engine (wyckoff/web/scenarios.py, #51): chỉ mô tả bằng lời, không có con số
export interface ScenarioEvidence {
  text: string;
  seen: boolean | null; // true: điều kiện đã đạt; false: chưa; null: engine không theo dõi trực tiếp
}

export interface ScenarioItem {
  key: string;
  letter: string;
  title: string;
  narrative: string;
  evidence: ScenarioEvidence[];
  current: boolean; // kịch bản ứng với nhận định hiện tại của engine
  badge: string | null;
}

export interface Scenarios {
  items: ScenarioItem[];
  note: string;
}

export interface Scenario {
  level_id: string;
  narrative: string;
}

export interface Explanation {
  source: "llm" | "cache" | "template";
  model: string | null;
  summary: string;
  phase_assessment: string;
  context_assessment: string;
  market_assessment: string;
  confirmation_scenarios: Scenario[];
  invalidation_scenarios: Scenario[];
  risks: string[];
  confidence_explanation: string;
  errors: string[];
}

// Một lượt hỏi–đáp trước đó, trình duyệt gửi kèm câu hỏi mới (#8). Server không lưu lịch sử
export interface AskTurn {
  question: string;
  answer: string;
}

export interface AskResponse {
  answer: string;
  event_ids: string[]; // dạng "MÃ:ev_N" (#8)
  source: "llm" | "template";
  model: string | null;
  errors: string[];
  symbols: string[]; // mã đã dùng, mã của trang đứng đầu
  dropped_symbols: string[]; // mã bị bỏ vì quá max_symbols
  max_symbols: number;
  history_used: number;
  quota: AskQuota;
}

// Hạn mức hỏi Agent (#41, wyckoff/llm_usage.py: UsageStore.ask_view). `limit`, `remaining` là null khi không giới hạn
export interface AskQuotaPart {
  used: number;
  limit: number | null;
  remaining: number | null;
  resets: string; // ngày đặt lại lượt, 00:00 giờ Việt Nam
}

export interface AskQuota {
  /** `admin` hoặc id hạng trong config/plans.yaml (`free`, `basic`, `paid`...) */
  tier: string;
  unlimited: boolean;
  day: AskQuotaPart;
  month: AskQuotaPart;
}

// Trang thị trường (wyckoff/market.py: market_overview)
export type TrendKind = "uptrend" | "downtrend" | "sideways";

export interface TrendCondition {
  id: "close_fast" | "fast_slow" | "slope";
  label: string;
  op: ">" | "<";
  met: boolean;
  value: number;
  threshold: number;
  gap_pct: number; // % cần đi thêm để value chạm threshold
  gap_points: number;
  slope_pct: number | null; // chỉ có ở điều kiện "slope"
}

export interface MarketBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vma: number | null;
  ema_fast: number | null; // chỉ để vẽ
  ema_slow: number | null; // chỉ để vẽ
  sma_fast: number | null;
  sma_slow: number | null;
  /** RSI, MACD, dải Bollinger: chỉ để vẽ (wyckoff/market.py `chart_oscillators`) */
  rsi?: number | null;
  macd?: number | null;
  macd_signal?: number | null;
  macd_hist?: number | null;
  bb_up?: number | null;
  bb_low?: number | null;
}

export type MacroRegion = "vn" | "world";
export type MacroFreq = "D" | "M" | "Q";
export type MacroChangeKind = "pt" | "pct" | "abs";

/** Một thẻ chỉ số vĩ mô (#83, wyckoff/macro_view.py `card`). Kỳ là ngày cuối kỳ YYYY-MM-DD. */
export interface MacroIndicator {
  key: string;
  name: string;
  unit: string;
  freq: MacroFreq;
  change_kind: MacroChangeKind;
  desc: string;
  /** mức giữ nguyên tới lần đổi sau (lãi suất điều hành): `latest.period` là ngày áp dụng, `prev` là mức trước */
  step: boolean;
  latest: { period: string; value: number; published: string; published_est: boolean } | null;
  prev: { period: string; value: number } | null;
  /** kỳ liền trước theo lịch khi kỳ đó thiếu số (không so với kỳ cũ hơn), V5.1 */
  prev_missing?: string | null;
  change: number | null;
  streak: { dir: "up" | "down" | "flat"; n: number } | null;
  extreme: { kind: "max" | "min"; n: number } | null;
  spark: number[];
  source: string | null;
  /** nhãn "Mới": số mới nhất công bố trong 10 ngày; chuỗi theo ngày luôn false (server tính, `is_new`) */
  fresh: boolean;
  /** kỳ của từng điểm trong `spark` (ngày cuối kỳ) */
  spark_periods?: string[];
  /** so cùng kỳ năm trước: kỳ thật được so, giá trị, thay đổi cùng loại `change_kind`; null với chỉ số giữ mức */
  yoy?: { period: string; value: number; change: number | null } | null;
  /** khoảng một năm gần nhất (12 tháng, 4 quý) của chuỗi theo kỳ */
  range12?: { min: number; max: number; avg: number; n: number } | null;
  /** số ngày từ lúc công bố số mới nhất tới ngày xem */
  age_days?: number | null;
  /** chuỗi theo ngày quá 7 ngày chưa có số mới (nguồn hoặc job đồng bộ dừng) */
  stale?: boolean;
  /** kỳ đã quá ngày công bố dự kiến mà chưa có số (wyckoff/macro_calendar.py `mark_late`) */
  late?: { date: string; period: string | null; estimated: boolean } | null;
  /** độ mới theo tần suất công bố (wyckoff/macro_view.py `freshness`): `late` khi kỳ sau lẽ ra đã có, `expected` là ngày
   *  công bố thường lệ của kỳ sau (`next_period`) */
  freshness?: MacroFreshness;
  /** lịch sử đã lưu: kỳ đầu (YYYY-MM), số kỳ theo tháng / quý; null khi chưa có số */
  history?: { first: string; n: number } | null;
  /** đưa về Base 100 được (chuỗi mức: tỷ giá, kim ngạch); tỷ lệ %, PMI, cán cân thì không */
  rebase?: boolean;
  /** chỉ trang Thế giới: mô hình thống nhất của chỉ số (wyckoff/macro_world.py `metric`) */
  world?: import("@/lib/macroWorld").WorldMetric;
}

export interface MacroFreshness {
  state: "empty" | "effective" | "stale" | "late" | "new" | "current" | "waiting";
  expected: string | null;
  next_period: string | null;
  /** lý do (wyckoff/macro_view.py `reason`): đúng lịch, hiệu lực, chưa có số, đồng bộ lỗi, nguồn chưa công bố... */
  reason?: MacroDataReason;
}

export type MacroDataReason =
  "on_time" | "effective" | "no_data" | "sync_failed" | "source_blocked" | "sync_partial" | "source_pending" | "awaiting_source" | "manual_pending";

/** Tình trạng dữ liệu cho header Tổng quan (wyckoff/macro_view.py `data_status`). */
export interface MacroDataStatus {
  total: number;
  on_time: number;
  /** đang chờ nguồn (độ trễ công bố dài), chậm: tách khỏi đúng lịch (V5.1) */
  waiting?: number;
  late?: number;
  empty: number;
  items: {
    key: string; name: string; freq: MacroFreq; state: MacroFreshness["state"] | null; reason: MacroDataReason | null;
    period: string | null; published: string | null; expected: string | null; next_period: string | null;
    source: string | null; manual: boolean; history_n?: number | null; lag_days?: number | null;
    sync: { last_run: string | null; last_ok: string | null; status: "ok" | "partial" | "failed" | null } | null;
  }[];
}

/** Trụ cột của Bức tranh vĩ mô (wyckoff/macro_insights.py `pillars`): chỉ số đại diện, trạng thái kèm cách tính. */
export interface MacroPillar {
  key: "growth" | "inflation" | "monetary" | "fx";
  label: string;
  lead: string;
  indicators: string[];
  state: { label: string; dir: "up" | "down" | "flat"; basis: string } | null;
  sentence: string;
  /** chi tiết cho phần rê chuột (cách tính, kỳ, số cũ) */
  detail?: string | null;
  /** ý cùng chủ đề của Tóm tắt kỳ này (LLM viết, đã kiểm số), null khi chưa có */
  summary: { headline: string; text: string; day: string } | null;
}

/** Điểm nhấn vĩ mô (wyckoff/macro_insights.py `highlights`), tối đa 5, mỗi chỉ số một. */
export interface MacroHighlight {
  key: string;
  /** latest: không có tín hiệu đặc biệt, thay đổi gần nhất của chỉ số còn mới */
  /** group: gộp điểm nhấn cùng chủ đề (xuất khẩu, nhập khẩu, cán cân cùng kỳ) thành một câu */
  kind: "threshold" | "policy" | "extreme" | "unusual" | "reversal" | "fresh" | "latest" | "group";
  score: number;
  /** chỉ số làm căn cứ (nhiều mục khi gộp), chủ đề */
  keys?: string[];
  theme?: string;
  title: string;
  basis: string;
  /** cách tính (độ lệch chuẩn...), cho phần rê chuột */
  detail?: string | null;
  period?: string;
  published: string;
}

/** Kênh tác động thường gặp theo trạng thái trụ cột (mô tả cơ chế, không khuyến nghị). */
export interface MacroImpact {
  pillar: MacroPillar["key"];
  label: string;
  signal: string;
  dir: "up" | "down" | "flat";
  text: string;
  sectors: string[];
  /** ý nghĩa ngắn với thị trường (dòng thu gọn), điều kiện cần xác nhận, trang liên quan */
  meaning?: string;
  confirm?: string[];
  links?: { label: string; href: string }[];
  /** điều cần theo dõi tiếp, kịch bản ngược chiều, dữ liệu chứng minh (số của thẻ) */
  watch?: string[];
  risk?: string;
  evidence?: { key: string; name: string; value: string; period: string; outdated: boolean }[];
  /** mechanism: cơ chế truyền dẫn giả định, không phải kết quả thống kê */
  kind?: "mechanism";
}

export interface MacroInsights {
  pillars: MacroPillar[];
  highlights: MacroHighlight[];
  impact: MacroImpact[];
  /** chỉ số chậm cập nhật (kỳ sau lẽ ra đã có, chuỗi ngày quá hạn) */
  waiting?: { key: string; name: string; state: "late" | "stale"; period: string; freq: MacroFreq; expected: string | null; next_period: string | null; reason?: MacroDataReason | null }[];
}

/** Câu chuyện của trang Tổng quan (wyckoff/macro_story.py): câu kết luận theo quy tắc cố định và số cho biểu đồ chứng minh.
 *  Việt Nam có `path`, `trade`, `position`; Thế giới có `moves`, `gap`, `curve`. Thiếu số thì mục đó null. */
export interface MacroStory {
  headline: string;
  lead: string;
  caveat: string | null;
  moves?: string | null;
  /** GDP và CPI bình quân theo quý (tối đa 12 quý liền nhau), trung vị `n` quý */
  path?: { points: { period: string; gdp: number; cpi: number }[]; median: { gdp: number; cpi: number; n: number } } | null;
  /** tỷ USD theo tháng, tối đa 24 tháng */
  trade?: { title: string; text: string; rows: { period: string; exports: number; imports: number; balance: number }[] } | null;
  /** vị trí 0–100 của số mới nhất giữa mức thấp nhất và cao nhất của đường diễn biến; null khi đứng yên hoặc thiếu kỳ */
  position?: Record<string, { pct: number; n: number } | null>;
  /** lãi suất tái cấp vốn và Fed hiệu dụng cuối tháng, chênh lệch điểm % */
  gap?: { title: string; text: string; rows: { period: string; vn: number; us: number; gap: number }[]; as_of: string } | null;
  curve?: { title: string; text: string; now: string; ago: string; points: { key: string; label: string; now: number; ago: number; change: number }[] } | null;
}

export interface MacroOverview {
  region: MacroRegion;
  as_of: string;
  updated: string | null;
  indicators: MacroIndicator[];
  /** chỉ số còn lại của danh mục, không ở bố cục (tab Chỉ số liệt kê đủ, ghim để đưa lên Tổng quan) */
  extra?: MacroIndicator[];
  /** Bức tranh vĩ mô, Điểm nhấn, Kênh tác động; chỉ vùng Việt Nam */
  insights?: MacroInsights | null;
  /** bố cục thẻ của người dùng (#83): mã theo thứ tự, `custom` khi khác mặc định */
  layout: { cards: string[]; custom: boolean; defaults: string[] };
  /** mọi chỉ số thêm được thành thẻ ở vùng này */
  catalog: { key: string; name: string; unit: string; freq: MacroFreq; desc: string }[];
  /** Tóm tắt kỳ này (#83 bước 4): bản mới nhất viết tới `as_of`, null khi chưa có */
  summary: MacroSummary | null;
  /** Lịch công bố (#83, wyckoff/macro_calendar.py): sắp công bố `ahead` ngày tới, vừa công bố `back` ngày qua */
  calendar: MacroCalendar;
  data_status?: MacroDataStatus;
  story?: MacroStory | null;
  /** nhóm, tên gọn, câu đọc của tab Chỉ số (wyckoff/macro_lab.py) */
  lab?: import("@/lib/macroLab").LabPage;
  /** chỉ trang Thế giới (wyckoff/macro_world.py `page`): Bức tranh, Tác động tới Việt Nam, Heatmap, nguồn */
  world?: import("@/lib/macroWorld").WorldData | null;
}

/** Một dòng lịch công bố. `period` là ngày cuối kỳ, null với họp FOMC; `estimated` khi ngày là ước tính. */
export interface MacroCalendarEntry {
  item: string;
  name: string;
  /** chỉ số có thẻ trên trang (bấm dòng để xem biểu đồ), null khi không có */
  card: string | null;
  date: string;
  period: string | null;
  /** M, Q; E là sự kiện (họp FOMC, quyết định lãi suất) */
  freq: "M" | "Q" | "E";
  estimated: boolean;
  source: string;
  note: string;
  /** ngày ước tính rơi vào cuối tuần, ngày lễ (tên ngày), null khi là ngày làm việc */
  off_day?: string | null;
  /** chỉ ở phần sắp công bố: số ngày từ hôm nay (0 là hôm nay) */
  days?: number;
  /** kỳ gần nhất đã có khi kỳ này chưa công bố (cột Kỳ trước); vừa công bố thì kỳ trước là `prev` */
  previous?: { period: string; value: number };
  prev?: { period: string; value: number } | null;
  /** chỉ ở phần vừa công bố: có số, quá ngày ước tính chưa có số, họp đã diễn ra, đã phát hành nhưng trang không lưu số */
  status?: "published" | "missing" | "held" | "released";
  /** giờ công bố theo lịch cơ quan công bố, đổi sang giờ Việt Nam (zoneinfo, đúng DST); không có khi chỉ biết ngày */
  at_local?: string;
  local_date?: string;
  local_time?: string;
  origin_time?: string;
  origin_tz?: string;
  /** chỉ dòng lịch Thế giới: cơ quan công bố, ý nghĩa, thị trường liên quan, quốc gia */
  agency?: string;
  meaning?: string;
  markets?: string;
  country?: string;
  value?: number;
  unit?: string;
  change?: number | null;
  change_kind?: MacroChangeKind;
  /** chỉ dòng lịch Thế giới: từng chỉ số của lần công bố (số của đúng kỳ, kỳ trước, đã sửa sau lần đầu) */
  metrics?: MacroReleaseMetric[];
}

export interface MacroReleaseMetric {
  key: string; label: string; unit: string; change_kind: MacroChangeKind; freq: MacroFreq; period: string | null;
  value: number | null; prev: { period: string; value: number } | null; change: number | null; revised: boolean;
}

export interface MacroCalendar {
  upcoming: MacroCalendarEntry[];
  recent: MacroCalendarEntry[];
  ahead: number;
  back: number;
}

/** Một ý của Tóm tắt kỳ này: nhóm, nhãn nhóm và sắc thái do server chọn (neutral: bản theo mẫu, không đánh giá). */
export interface MacroSummaryPoint {
  topic: "rates" | "money" | "growth" | "inflation";
  label: string;
  tone: "positive" | "cautious" | "stable" | "event" | "neutral";
  /** Tên điều đang xảy ra kèm con số chính trong ngoặc; rỗng ở bản theo mẫu và bản viết trước 28/11/2026 (v3) */
  headline?: string;
  text: string;
  indicators: string[];
}

export interface MacroSummary {
  day: string;              // YYYY-MM-DD ngày viết (theo số liệu tới ngày này)
  /** Ba ý có nhãn sắc thái; bản viết trước 28/11/2026 chưa có, khi đó dùng `sentences` */
  points?: MacroSummaryPoint[];
  sentences: string[];
  indicators: string[];     // mã chỉ số được nhắc
  source: "llm" | "template";
  model: string | null;
  created: string;
}

export interface MacroPoint {
  period: string;   // YYYY-MM-DD cuối kỳ khi xem theo tháng, YYYY khi xem theo năm
  value: number;
  count: number;
  partial: boolean;
  /** theo năm: số cả năm do nguồn công bố (GDP của Cục Thống kê, World Bank), không phải gộp các kỳ */
  annual?: boolean;
  /** theo năm, chỉ số có cột (`MacroSeries.bar`): giá trị cột của năm, null khi chưa có số */
  bar?: number | null;
  /** theo tháng, chỉ số theo tháng / quý: ngày công bố của kỳ */
  published?: string;
  published_est?: boolean;
  /** Base 100 (`base100`): giá trị đổi về 100 tại tháng gốc */
  idx?: number | null;
  /** `align=published`: kỳ dữ liệu gốc (điểm đặt ở tháng công bố) */
  data_period?: string;
  /** so kỳ trước (đúng kỳ liền trước theo lịch; theo năm: năm trước, cả hai năm đủ kỳ), thiếu thì null */
  change?: number | null;
}

export type MacroTransform = "prev" | "yoy" | "ytd" | "ma3" | "ma12" | "season";

export interface MacroSeries {
  key: string;
  name: string;
  unit: string;
  freq: MacroFreq;
  year_agg: "avg" | "end" | "sum";
  change_kind: MacroChangeKind;
  desc: string;
  step: boolean;
  mode: "month" | "year";
  start: string | null;
  end: string | null;
  available: { first: string | null; last: string | null };
  points: MacroPoint[];
  /** theo năm: chỉ tính năm đủ kỳ khi còn năm đủ (`partial_excluded`) */
  stats: { first: MacroPoint; last: MacroPoint; max: MacroPoint; min: MacroPoint; change: number | null; avg?: number; n?: number; partial_excluded: boolean } | null;
  /** kỳ đầu, cuối thực có số trong khoảng; `truncated` khi khoảng chọn dài hơn lịch sử đã lưu */
  shown?: { first: string | null; last: string | null; truncated: boolean };
  /** chuỗi so sánh vẽ cạnh (chỉ số khác, VN-Index), theo tháng; `base` là tháng gốc của Base 100 */
  overlay?: {
    key: string; name: string; unit: string; points: { period: string; value: number | null; idx?: number | null }[];
    base: string | null;
    /** số tháng hai chuỗi cùng có số trong khoảng (0: không giao nhau) */
    overlap?: number;
    rebase?: boolean;
    freq?: MacroFreq;
    gaps?: { from: string; to: string }[];
  } | null;
  /** đoạn tháng thiếu số giữa hai kỳ có số (YYYY-MM) */
  gaps?: { from: string; to: string }[];
  /** phép biến đổi đang áp (null là số gốc) và các phép hợp lệ của chỉ số */
  transform?: { key: MacroTransform; label: string; unit: string; change_kind: MacroChangeKind } | null;
  transforms?: MacroTransform[];
  /** transform=season: các đường theo tháng 1..12 */
  season?: { lines: { key: string; label: string; values: (number | null)[] }[] };
  /** chuỗi chính đưa về Base 100 được */
  rebase?: boolean;
  /** điểm đặt theo kỳ dữ liệu (`period`) hay tháng công bố (`published`) */
  align?: "period" | "published";
  /** theo năm: chuỗi vẽ thành cột (trục trái) cạnh đường % (trục phải), ví dụ quy mô GDP tỷ USD; null nếu không có */
  bar: { key: string; name: string; unit: string } | null;
}

export interface MarketOverview {
  symbol: string;
  as_of: string;
  close: number;
  change: number | null;
  change_pct: number | null;
  trend: {
    kind: TrendKind | null; // null: chưa đủ lịch sử
    since: string | null;
    sessions: number | null;
    sma_fast: number | null;
    sma_slow: number | null;
    required_bars: number;
  };
  conditions: { up: TrendCondition[]; down: TrendCondition[] } | null;
  returns: { window: number; pct: number | null; from_close: number | null; from_date: string | null }[];
  /** Mốc kỹ thuật: mức, ngày, khoảng cách của đóng cửa tới mốc (%, dương là đang trên mốc) */
  levels?: { id: "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow" | "peak" | "trough" | "ref"; label: string; value: number; date: string | null;
    /** Đóng cửa so với mốc, mẫu là mốc (giá dưới SMA50 3,3%) */
    dist_pct: number;
    /** Mức đóng cửa cần đổi để chạm mốc, mẫu là đóng cửa (cần tăng 3,4%) */
    reach_pct?: number }[];
  /** Từ đầu năm: so với đóng cửa phiên cuối năm trước */
  ytd?: { pct: number | null; from_close: number | null; from_date: string | null };
  drawdown: { pct: number; peak: number; peak_date: string; sessions_since: number; lookback: number; trough?: number; trough_date?: string; from_trough_pct?: number };
  sma_periods: [number, number];
  ema_periods: [number, number];
  volume_ma_period: number;
  osc_periods?: { rsi: number; macd: [number, number, number]; bb: [number, number] };
  bars: MarketBar[];
  trend_segments: { kind: TrendKind; i0: number; i1: number }[];
  notices: string[];
  /** Phiên cuối trong cache/ của máy chủ; các phiên sau đó (nếu có) nối từ nến ngày DNSE (`extended_days`) */
  cache_as_of?: string;
  extended_days?: string[];
}

/** Trạng thái giá phiên của một mã so với tham chiếu (wyckoff/market_breadth.py). */
export type BreadthState = "ceiling" | "up" | "unchanged" | "down" | "floor";
export type BreadthScope = "HOSE" | "VN30" | "UPCOM";

/** Một mã trong `/api/market/breadth`: tên khóa ngắn để gói JSON nhỏ (khoảng 400 mã). Giá nghìn đồng, tiền đồng. */
export interface BreadthStock {
  s: string;
  n: string | null;
  ex: "HOSE" | "HNX" | "UPCOM" | null;
  vn30: boolean;
  sec: string;              // id ngành trong config/sectors.yaml, "other" khi chưa phân ngành
  c: number;                // đóng cửa
  r: number;                // tham chiếu (đóng cửa phiên trước)
  p: number;                // % thay đổi
  v: number;                // khối lượng
  val: number;              // giá trị ước tính, đồng
  cap: number | null;       // vốn hóa, đồng
  st: BreadthState;
  ctb: number | null;       // đóng góp điểm VN-Index ước tính (chỉ HOSE)
  vr: number | null;        // khối lượng so trung bình 20 phiên trước
  k: number[];              // đóng cửa 20 phiên gần nhất (đường giá nhỏ của Xem nhanh)
  /** % thay đổi 1, 20, 60 phiên cùng ngày đầu, ngày cuối với ngành và VN-Index (`MarketBreadth.perf`) */
  pf?: Record<PerfWindow, number | null>;
}
export type PerfWindow = "1" | "20" | "60";

export interface BreadthCounts { ceiling: number; up: number; unchanged: number; down: number; floor: number; total: number; value: number; missing: number }

export interface BreadthSector {
  id: string;
  label: string;
  count: number;
  change: { "1d": number | null; "1w": number | null; "1m": number | null };
  value: number;
  value_ratio: number | null;
  up: number;
  down: number;
  unchanged: number;
  cap: number | null;
  spark: number[];
  /** % thay đổi theo vốn hóa 1, 20, 60 phiên (cùng kỳ với `BreadthStock.pf`) */
  perf?: Record<PerfWindow, number | null>;
  /** Sức mạnh tương đối: thay đổi ngành − thay đổi VN-Index cùng kỳ, điểm % */
  rs: { "1d": number | null; "1w": number | null; "1m": number | null };
}

export interface BreadthHistoryRow {
  t: string;
  up: number;
  down: number;
  unchanged: number;
  above20: number | null;
  above50: number | null;
  above200: number | null;
  index?: number | null;
  value: number;            // GTGD khớp lệnh HOSE ước tính, đồng
  /** GTGD so với trung bình 20 phiên trước phiên đó, lần; null khi chưa đủ 20 phiên */
  value_ratio: number | null;
  /** Tỷ lệ mã tăng trong số mã có giao dịch, % */
  up_pct: number | null;
}

/** `/api/market/session` (wyckoff/market_session.py): khối lượng lũy kế 5 phút của VN-Index (cổ phiếu) so cùng giờ */
export type MarketSessionLiquidity = {
  labels: string[];
  today: (number | null)[];
  prev: (number | null)[] | null;
  avg: (number | null)[] | null;
  /** Số phiên thực có dữ liệu (mục tiêu `sessions_target` = 20) */
  sessions: number;
  sessions_target: number;
  /** So sánh cùng một mốc đã hoàn tất: `t` đầu khung (khóa trong `labels`), `until` giờ kết thúc khung ("tới HH:MM");
   *  `ratio_pct` = volume / avg, `vs_prev_pct` = volume / prev; null khi chưa có khung 5 phút nào hoàn tất */
  compare: {
    t: string; until: string; volume: number | null; avg: number | null; prev: number | null; avg_sessions: number;
    ratio_pct: number | null; vs_prev_pct: number | null; diff_avg: number | null; diff_prev: number | null;
    /** Mức chênh % = tỷ lệ − 100, tính từ số gốc (âm: thấp hơn); thiếu ở số đệm cũ */
    avg_change_pct?: number | null; prev_change_pct?: number | null;
  } | null;
  /** Khối lượng cộng dồn mới nhất (gồm khung đang chạy): chỉ hiển thị, không dùng để so sánh */
  /** Số mới nhất, gồm khung 5 phút đang chạy `t`–`until` (chưa xong khi `complete` false): chỉ để xem, không đem chia */
  live: { t: string; until: string; volume: number | null; complete: boolean } | null;
};

export type BriefTone = "pos" | "neg" | "flat";

export type LiveBrief = {
  day: string; at: string | null; title: string; summary: string; tone: BriefTone;
  /** Bảng đánh giá nhanh: mức chữ theo quy tắc cố định (wyckoff/market_session.py::live_brief) */
  assess: { id: "index" | "breadth" | "liquidity"; label: string; value: string; tone: BriefTone; detail: string; ratio_pct?: number }[];
  /** Tối đa 3 điểm cần theo dõi, chỉ khi điều kiện đạt */
  watch: string[];
};

export type MarketSession = {
  session_day: string; current_day: string; session_status: "live" | "closed"; as_of: string;
  unit: "shares"; bucket_minutes: number; prev_day: string | null; first_t: string | null;
  liquidity: MarketSessionLiquidity; brief: LiveBrief | null;
};

export interface BriefItem {
  id: "movers" | "breadth" | "liquidity" | "level";
  label: string;
  text: string;
  tone?: string | null;
  lead?: { s: string; ctb: number }[];
  drag?: { s: string; ctb: number }[];
  lead_label?: string;
  drag_label?: string;
}

/** Nhận định phiên do server sinh theo quy tắc cố định (wyckoff/market_breadth.py::market_brief) */
export interface MarketBrief {
  day: string;
  title: string;
  summary: string;
  tone: "pos" | "neg" | "ref";
  items: BriefItem[];
}

export interface MarketBreadth {
  session_day: string | null;
  stocks: BreadthStock[];
  scopes: Partial<Record<BreadthScope, BreadthCounts>>;
  sectors: BreadthSector[];
  history: BreadthHistoryRow[];
  health: {
    above_ma: Record<string, { pct: number | null; n: number }>;
    new_highs: string[];
    new_lows: string[];
    high_low_sessions: number;
    value: number;
    value_avg20: number | null;
    value_ratio: number | null;
    top10_share_pct: number | null;
    sectors_up: number;
    sectors_total: number;
    distribution_days: string[];
    distribution_lookback: number;
    distribution_drop_pct: number;
  } | null;
  contribution: {
    index_ref: number; index_close: number; actual: number; estimated: number; covered: number;
    gainers: string[]; losers: string[];
  } | null;
  index_change: { "1d": number | null; "1w": number | null; "1m": number | null };
  /** Hiệu suất cùng kỳ: VN-Index và ngày đầu từng cửa sổ, ngày cuối `to` (phiên mới nhất); thiếu ở số đệm cũ */
  perf?: { index: Record<PerfWindow, number | null>; to: string; windows: Partial<Record<PerfWindow, { sessions: number; from: string }>> };
  brief: MarketBrief | null;
}

/** Khối ngoại (#11, wyckoff/foreign_flow.py): tiền là số nguyên đồng, gồm cả thỏa thuận; `net` = mua trừ bán. */
export interface ForeignTotal { buy: number; sell: number; net: number }
export interface ForeignSession extends ForeignTotal { t: string }
export interface ForeignFlowBase {
  available: boolean;
  session_day: string | null;
  last: ForeignTotal | null;
  prev: (ForeignTotal & { day: string }) | null;
  /** Cộng dồn 5, 20, 60 phiên; null khi chưa đủ phiên */
  windows: Record<"5" | "20" | "60", ForeignTotal | null>;
  /** Chuỗi phiên ròng cùng chiều tới phiên cuối; null khi phiên cuối ròng bằng 0. `at_least`: chạm phiên đầu có số, có thể dài hơn */
  streak: { side: "buy" | "sell"; sessions: number; net: number; at_least: boolean } | null;
  /** Phiên giao dịch gần nhất thiếu số; `prev`, `windows`, `streak` chỉ tính trên các phiên sau đó. null khi liền nhau */
  gap: string | null;
  /** Tối đa 60 phiên, cũ trước mới sau */
  sessions: ForeignSession[];
}
/** `GET /api/stocks/{mã}/foreign` */
export interface StockForeign extends ForeignFlowBase { symbol: string; since: string | null; synthetic: boolean }
/** `GET /api/market/foreign`: toàn HOSE */
export interface MarketForeign extends ForeignFlowBase {
  exchange: string;
  top_buy: { symbol: string; name: string | null; net: number }[];
  top_sell: { symbol: string; name: string | null; net: number }[];
  buyers: number;
  sellers: number;
  /** Số mã chưa tải được ở phiên cuối (tối đa 1% số mã, quá thì phiên đó không hiện) */
  missing: number;
}

/** Mã tác động lên VN-Index trong một mốc: điểm ước tính, % thay đổi, `path` % từ phiên gốc (tối đa 60 điểm, đường giá nhỏ). */
export interface MarketImpact { s: string; points: number; pct: number; path?: number[] }

/** Một mốc so sánh của `/api/market/structure`: các mảng cùng độ dài với `t`, đơn vị % so với phiên gốc `from`. */
export interface MarketWindow {
  id: "ytd" | "peak" | "trough" | "year";
  label: string;
  from: string;
  /** số mã HOSE có giá ở cả hai đầu */
  n: number;
  t: string[];
  index: number[];
  median: number[];
  /** rổ các mã theo vốn hóa, bỏ mã lớn nhất (ước tính); null khi mã đó chưa có giá ở phiên gốc */
  without_largest: number[] | null;
  down_pct: number;
  below_index: number;
  up: MarketImpact[];
  down: MarketImpact[];
  /** tổng đóng góp ước tính và thay đổi thật của chỉ số, điểm */
  estimated: number;
  actual: number;
}

export interface MarketDistribution { n: number; up: number; down: number; unchanged: number; median: number; index: number; below_index: number }

export interface SectorRotationRow {
  id: string;
  label: string;
  /** chênh với VN-Index, điểm %: 60 phiên và 20 phiên */
  long: number;
  short: number;
  /** [60 phiên, 20 phiên] tại 15, 10, 5, 0 phiên trước */
  trail: [number, number][];
}

/** `/api/market/profile`: khối lượng theo vùng điểm của các nến ngày trong khoảng, ước tính (wyckoff/market.py::volume_profile).
 *  `volumes[i]` là khối lượng của vùng `low + i * step` tới `low + (i + 1) * step`; `top` là vùng nhiều nhất. */
export interface MarketProfile {
  from: string; to: string; sessions: number; low: number; step: number; volumes: number[]; top: { low: number; high: number };
}

export interface MarketDrawdown {
  peak: string;
  value: number;
  depth_pct: number;
  /** số phiên từ đỉnh tới đáy; từ đáy tới khi vượt lại đỉnh (null: chưa vượt lại) */
  to_low: number;
  low: string;
  recovered: string | null;
  to_recover: number | null;
  sessions: number;
  current_pct: number | null;
  /** % so với đỉnh theo phiên, tối đa 260 phiên đầu */
  path: number[];
}

/** `/api/realtime/market/stocks` (wyckoff/market_live.py): giá trong phiên của mọi mã HOSE. `off`: ngoài phiên hoặc số cuối
 *  phiên đã có; `loading`: chưa hỏi đủ mã; `waiting`: chưa mã nào khớp; `closed`: phiên đã đóng, chờ số cuối ngày. */
export interface MarketLiveStocks {
  status: "off" | "loading" | "waiting" | "live" | "closed";
  session_day: string | null;
  updated: string | null;
  loaded: number;
  total: number;
  /** mã -> [giá nghìn đồng, % so với tham chiếu, trạng thái giá] */
  stocks: Record<string, [number, number, BreadthState]>;
  distribution: (Omit<MarketDistribution, "index" | "below_index"> & { untraded: number; index: number | null; below_index: number | null }) | null;
}

/** `/api/market/structure` (wyckoff/market_structure.py): phía sau VN-Index, từ phiên đã đóng trong cache/ */
export interface MarketStructure {
  session_day: string | null;
  largest: { s: string; weight_pct: number } | null;
  windows: MarketWindow[];
  distribution: Partial<Record<PerfWindow, MarketDistribution>>;
  /** % mã HOSE trên SMA50 và tỷ lệ số phiên gần đây có mức cao hơn hôm nay */
  breadth_rank: { above50: number; sessions: number; lower_than_pct: number } | null;
  rotation: SectorRotationRow[];
  drawdowns: MarketDrawdown[];
  history_from: string | null;
}

// Danh mục (wyckoff/portfolio.py). Giá: nghìn đồng; giá trị: đồng.
export type LevelKind = "support" | "resistance" | "confirm" | "invalidate";

export interface LevelRef {
  kind: LevelKind;
  price: number;
  pct: number;
  breached: boolean;
}

export type HoldingChange =
  | { kind: "stage" | "phase"; from: string; to: string }
  | { kind: "level"; level: LevelKind; price: number; direction: "below" | "above"; close: number; prev_close: number };

export interface AlertPreview {
  text: string;
  as_of: string | null;
  enabled_count: number;
  muted_count: number;
  muted: string[];
  /** Người đang đăng nhập có ít nhất một kênh nhận dùng được. */
  configured: boolean;
  channels: AlertChannel[];
}

export type AlertChannel = "telegram" | "email";

/** Cài đặt thông báo của tài khoản (#44). */
export interface AlertSettings {
  telegram: {
    /** Máy chủ có bot nên tạo được link liên kết. */
    can_link: boolean;
    linked: boolean;
    name: string;
    linked_at: string | null;
    enabled: boolean;
    /** Chủ hệ thống chưa tự liên kết: đang gửi tới chat đặt trong .env. */
    via_env: boolean;
  };
  email: { address: string | null; available: boolean; enabled: boolean; smtp: boolean };
  near_enabled: boolean;
  /** #64: báo vị thế giả định đạt quy tắc lần đầu */
  forward_enabled: boolean;
  /** #75: báo lệnh DNSE khớp; `since` là lúc bật (UTC), chỉ báo lệnh cập nhật từ lúc đó */
  fills: { enabled: boolean; since: string | null; allowed: boolean; connected: boolean };
}

interface HoldingBase {
  symbol: string;
  alerts_enabled: boolean;
  quantity: number;
  cost: number;
  bought_on: string;
  cost_value: number;
  changes: HoldingChange[] | null; // null: không so được với phiên trước
  rules: RuleItem[];
  exit: { profit: ExitGroup; loss: ExitGroup }; // gộp mọi nhóm: đủ khi một nhóm bất kỳ đủ
  exit_groups: ExitGroupSet[]; // quy tắc riêng trước, rồi từng bộ quy tắc gắn vào mã
  attention: "loss" | "profit" | "near" | null;
  buys: HoldingBuy[]; // lệnh mua thêm (#65), mới trước
}

/** Lệnh mua thêm một mã đang giữ (#65): giá vốn sau lệnh là bình quân gia quyền, ngày mua đầu giữ nguyên. */
export interface HoldingBuy {
  id: number;
  symbol: string;
  buy_date: string;
  quantity: number;
  price: number;
  quantity_before: number;
  cost_before: number;
  quantity_after: number;
  cost_after: number;
}

export interface HoldingOk extends HoldingBase {
  error: null;
  as_of: string;
  price: number;
  prev_close: number;
  day_pct: number;
  /** Trần, sàn, tăng, giảm của phiên để tô màu % (`lib/dayTone.ts`) */
  day_state?: BreadthState | null;
  day_value: number;
  value: number;
  pl: number;
  pl_pct: number;
  stage: string;
  phase: string;
  below: LevelRef | null;
  above: LevelRef | null;
}

export interface HoldingError extends HoldingBase {
  error: string;
}

export type HoldingRow = HoldingOk | HoldingError;

export interface Portfolio {
  as_of: string | null;
  summary: { count: number; value: number; cost: number; pl: number; pl_pct: number | null; day: number; day_pct: number | null; rules_total: number; rules_met: number; rules_fresh: number; symbols_with_rules: number; symbols_profit: number; symbols_loss: number; symbols_near: number };
  near_pct: number;
  rows: HoldingRow[];
  rule_catalog: RuleCatalogGroup[];
  rule_sets: { id: number; name: string; count: number }[]; // các bộ quy tắc của người dùng, cho nút Gắn bộ quy tắc
  notices: string[];
  warnings: string[];
  /** Hiện nút Đồng bộ DNSE: hạng có tính năng `broker` (hiện chỉ admin, #19) */
  broker: boolean;
}

// Danh sách theo dõi (#43, wyckoff/watchlist.py): chỉ mã và ngày thêm, không có số lượng hay giá vốn.
interface WatchBase {
  symbol: string;
  added: string;
  /** Mã này cũng có trong Nắm giữ */
  held: boolean;
  changes: HoldingChange[] | null; // null: không so được với phiên trước
}

export interface WatchOk extends WatchBase {
  error: null;
  as_of: string;
  price: number;
  prev_close: number;
  day_pct: number;
  /** Trần, sàn, tăng, giảm của phiên để tô màu % (`lib/dayTone.ts`) */
  day_state?: BreadthState | null;
  /** `null` khi `locked`: mã chưa nằm trong số mã được xem phân tích hôm nay */
  stage: string | null;
  phase: string | null;
  below: LevelRef | null;
  above: LevelRef | null;
  locked?: boolean;
}

export interface WatchError extends WatchBase {
  error: string;
}

export type WatchRow = WatchOk | WatchError;

export interface Watchlist {
  /** Mã có thay đổi trong phiên trước, rồi mới thêm trước */
  rows: WatchRow[];
  count: number;
  /** Số mã tối đa theo gói; `null` là không giới hạn */
  limit: number | null;
  as_of: string | null;
  notices: string[];
}

/** Một dòng của cột trái trang Phương pháp Wyckoff (wyckoff/watch_lists.py): có giá khi `error` là null. */
export interface ListItem {
  symbol: string;
  error: string | null;
  price?: number;
  day_pct?: number;
  /** Trạng thái giá của phiên `as_of`, để tô màu trần, sàn */
  day_state?: BreadthState | null;
  stage?: string | null;
  phase?: string | null;
  /** Sự kiện Wyckoff gần nhất trong 60 phiên (bỏ sự kiện bị bác bỏ); `ago` số phiên trước, 0 là phiên cuối. */
  last_event?: { kind: string; ago: number } | null;
  locked?: boolean;
  /** Phiên của giá và pha (khung 1D: Theo dõi là phân tích trong cache, danh sách khác là lượt quét); null khi lỗi */
  as_of?: string | null;
}

/** GET /api/watchlist/lists/{id}: mã của một danh sách theo lượt quét mới nhất; `as_of` null khi chưa có lượt quét nào. */
export interface SymbolList {
  rows: ListItem[];
  count: number;
  as_of: string | null;
}

/** GET /api/watchlist/lists: các danh sách chọn được; `label` null là nhóm đầu, không có tiêu đề. */
export interface ListGroup {
  label: string | null;
  lists: { id: string; label: string }[];
}

// Giả lập mua bán (wyckoff/forward_test.py, #60): vị thế giả định; hệ thống không tự bán, quy tắc đạt thì hiện nhãn
// Chốt lãi / Chốt lỗ, người dùng tự chốt; so lệnh chốt với giữ tiếp và với bán ngay khi quy tắc đạt.
export interface ForwardMark {
  label: string;
  sessions: number | null; // null: phiên mới nhất
  date: string | null; // null: chưa đủ phiên
  close: number | null;
  hold_ret_pct: number | null; // lợi suất nếu giữ tiếp tới mốc này, đã trừ chi phí khứ hồi
  diff_pct: number | null; // lệnh chốt trừ giữ tiếp, điểm %; dương: bán có lợi hơn
  diff_value: number | null; // đồng
}

export interface ForwardRuleState {
  id: number;
  kind: string;
  value: number | null;
  side: "profit" | "loss";
  label: string;
  vol_min: number; // đóng cửa dưới: khối lượng phiên đầu tiên dưới mức từ bấy nhiêu lần TB20 phiên (0: không xét)
  min_sessions: number;
  period: number; // chu kỳ SMA tự chọn (0: SMA mặc định)
  met?: boolean;
  near?: boolean;
  gap_pct?: number | null;
  threshold?: number | null;
  note?: string | null;
}

export interface ForwardRow {
  id: number;
  symbol: string;
  quantity: number;
  buy_price: number;
  buy_date: string;
  /** holding: đang giữ; sold: đã chốt thủ công; waiting: chưa có phiên từ ngày mua */
  status: "holding" | "sold" | "waiting" | "error";
  error: string | null;
  as_of?: string;
  price?: number;
  cost_value: number;
  value?: number; // đồng; đã bán: giá trị sau khi trừ chi phí
  pl?: number;
  pl_pct?: number;
  rules: ForwardRuleState[];
  /** Lệnh chốt thủ công (chốt lãi hoặc chốt lỗ) */
  sale: {
    signal_date: string;
    sell_date: string;
    sell_price: number;
    rule: string;
    side: "profit" | "loss";
    manual: boolean;
    /** Ghi chú lý do chốt (#66), dữ liệu riêng */
    note: string | null;
  } | null;
  /** Lần đầu quy tắc đạt kể từ ngày mua, kèm lệnh bán theo quy tắc giả định (đã chốt: chỉ xét tới ngày chốt) */
  signal: ForwardSignal | null;
  /** Nhãn như trang Nắm giữ, theo phiên mới nhất; vị thế đã chốt luôn false */
  exit: Record<"profit" | "loss", { ready: boolean; near: boolean }>;
  /** `rule_ret_pct`: lợi suất của lệnh chốt sau chi phí; `vs_rule`: so với bán ngay khi quy tắc đạt */
  comparison: {
    rule_ret_pct: number;
    sessions_since_sale: number;
    marks: ForwardMark[];
    now: ForwardMark;
    vs_rule: (ForwardSignal & { diff_pct: number; diff_value: number }) | null;
  } | null;
  /** Lịch sử chốt của Nắm giữ: lệnh bán một phần (#63), null là bán toàn bộ; trang Giả lập mua bán không có trường này */
  partial?: { sold: number; before: number } | null;
  /** Kỷ luật bán (#62), chỉ quy tắc theo giá; `lag`: số phiên từ phiên quy tắc đạt tới phiên chốt (đang giữ: tới phiên mới nhất) */
  discipline: {
    kind: "after_signal" | "before_signal" | "no_rule" | "pending";
    side: "profit" | "loss" | null;
    lag: number | null;
  } | null;
}

/** Lệnh chốt khi quy tắc của một bên đã đạt; trung bình là null khi chưa đủ `min_for_mean` lệnh */
export interface DisciplineSide {
  n: number;
  on_time: number;
  late: number;
  mean_lag: number | null;
  max_lag: number | null;
  vs_rule: { n: number; better: number; worse: number; mean_diff_pct: number | null; total_diff_value: number | null };
}

export interface Discipline {
  sold: number;
  min_for_mean: number;
  on_time_lag: number;
  after: { n: number; on_time: number; late: number; by_side: Record<"loss" | "profit", DisciplineSide> };
  before: { n: number; vs_hold_now: { n: number; better: number; worse: number; mean_diff_pct: number | null } };
  no_rule: number;
  pending: Record<"loss" | "profit", { n: number; max_lag: number | null }>;
}

export interface ForwardSignal {
  date: string; // đóng cửa phiên quy tắc đạt
  rule: string; // các nhãn đạt cùng phiên, nối bằng " · "
  side: "profit" | "loss";
  sell_date: string | null; // mở cửa phiên sau; null: chưa có phiên đó
  sell_price: number | null;
  ret_pct: number | null; // lợi suất sau chi phí nếu bán theo quy tắc
}

export interface ForwardSummaryMark {
  label: string;
  sessions: number | null;
  n: number;
  better: number;
  worse: number;
  mean_diff_pct: number | null;
}

export interface ForwardSummary {
  count: number;
  holding: number;
  sold: number;
  profit_ready: number; // số vị thế đang giữ có nhãn Chốt lãi
  loss_ready: number;
  cost: number;
  value: number;
  pl: number;
  pl_pct: number | null;
  hold_all_pl: number;
  sold_vs_hold: number; // các lệnh chốt hơn (+) hay kém (-) giữ tiếp tới nay, đồng
  marks: ForwardSummaryMark[];
  vs_rule: Omit<ForwardSummaryMark, "label" | "sessions">; // lệnh chốt so với bán ngay khi quy tắc đạt
  /** Tổng của từng thẻ trên trang: đang giữ, đã chốt */
  groups: Record<"holding" | "sold", ForwardGroupTotal>;
  /** Kỷ luật bán (#62) */
  discipline: Discipline;
}

export interface ForwardGroupTotal {
  count: number;
  cost: number; // đồng, bỏ vị thế lỗi dữ liệu
  pl: number; // đang giữ: theo giá đóng cửa, chưa trừ chi phí; đã bán: sau chi phí khứ hồi
  pl_pct: number | null;
  vs_hold: number | null; // thẻ đã bán: hơn (+) hay kém (-) giữ tiếp tới phiên mới nhất, đồng; thẻ đang giữ là null
}

export interface ForwardTest {
  rows: ForwardRow[];
  summary: ForwardSummary;
  limit: number;
  rule_limit: number;
  cost_pct: number;
  rule_catalog: RuleCatalogGroup[];
  rule_sets: { id: number; name: string; usable: number; total: number }[];
  as_of: string | null;
  notices: string[];
}

// Lịch sử chốt của Nắm giữ (#61): cùng dạng dòng và tổng hợp với thẻ Đã chốt của Giả lập mua bán
export interface ClosedHoldings {
  rows: ForwardRow[];
  summary: ForwardSummary;
  cost_pct: number;
  as_of: string | null;
}

export interface NewForwardPosition {
  symbol: string;
  quantity: number;
  buy_price: number;
  buy_date: string;
  rules: { kind: string; value: number | null; side?: "profit" | "loss"; vol_min?: number; min_sessions?: number; period?: number | null }[];
  rule_set_id?: number | null;
}

export interface HoldingFields {
  quantity: number;
  cost: number;
  bought_on: string;
}

// Quy tắc bán (wyckoff/portfolio.py). Hệ thống chỉ báo đạt hay chưa.
export interface ExitGroup {
  total: number;
  met: number;
  ready: boolean; // đạt toàn bộ quy tắc của nhóm, hoặc có quy tắc "đạt là đủ" đã đạt
  by_sufficient: boolean; // đủ điều kiện nhờ quy tắc "đạt là đủ"
  has_sufficient: boolean;
  fresh: boolean; // vừa đủ điều kiện ở phiên cuối
  near: boolean; // chưa đủ, nhưng mọi quy tắc còn lại đều gần đạt, hoặc có quy tắc "đạt là đủ" gần đạt
}

/** Quy tắc bán của một mã đang nắm giữ cho form lệnh Bán (#77); không có số lượng, giá vốn, lãi lỗ. */
export interface HoldingRules {
  symbol: string;
  held: boolean;
  as_of: string | null;
  rules: RuleItem[];
  exit: HoldingRow["exit"] | null;
  exit_groups: ExitGroupSet[];
  error?: string | null;
}

export interface RuleItem {
  id: number;
  symbol: string;
  kind: string;
  value: number | null;
  side: "profit" | "loss"; // chốt lãi hay chốt lỗ
  sufficient: boolean; // "đạt là đủ": chỉ cần quy tắc này đạt là cả nhóm đủ điều kiện
  vol_min: number; // quy tắc "đóng cửa dưới": khối lượng phiên xuống dưới mức từ bấy nhiêu lần trung bình, 0 là không xét (#38)
  min_sessions: number; // quy tắc "đóng cửa dưới": số phiên nằm dưới liên tục
  period: number; // chu kỳ của "đóng cửa dưới SMA chu kỳ tự chọn" (`below_sma_n`); loại khác là 0
  near: boolean; // gần đạt
  label: string;
  now: number | string | null;
  now_type: "pct" | "price" | "text" | "sessions" | "ratio"; // sessions: số phiên; ratio: lần khối lượng trung bình
  threshold: number | null;
  // Đầu tư giả lập: mức kích hoạt làm tròn theo bước giá của sàn, giá hợp lệ đầu tiên làm quy tắc đạt (chỉ hiển thị;
  // đạt, gần đạt vẫn chấm theo `threshold`). up: chốt lãi (>=), down: chốt lỗ, giảm từ đỉnh (<=), below: loại "dưới" (<)
  trigger?: number | null;
  trigger_mode?: "up" | "down" | "below" | null;
  threshold_text: string | null;
  reference: number | null; // giá trị đường trung bình khi quy tắc có mức % so với đường; đỉnh với quy tắc giảm từ đỉnh
  reference_date: string | null; // phiên tham chiếu: đỉnh, phiên khối lượng lớn, phiên gap
  detail: string | null; // con số kèm theo, đã viết thành câu (đỉnh, khối lượng, RS, số phiên nằm dưới)
  met: boolean;
  fresh: boolean; // vừa đạt ở phiên cuối
  since: string | null;
  sessions: number | null;
  gap_pct: number | null;
  note: string | null;
  error: string | null;
  set_id: number | null; // thuộc bộ quy tắc nào (#38); null: quy tắc riêng của mã
  set_name: string | null;
  key: string; // không trùng giữa quy tắc riêng và quy tắc trong bộ
  in_ready: boolean; // là một trong các quy tắc làm nhóm của nó đủ điều kiện chốt
}

/** Trạng thái chốt của một nhóm: quy tắc riêng (`set_id` null) hoặc một bộ quy tắc gắn vào mã. */
export interface ExitGroupSet {
  set_id: number | null;
  name: string | null;
  profit: ExitGroup;
  loss: ExitGroup;
}

/** Quy tắc trong một bộ (chỉ cấu hình, chưa đánh giá trên mã nào). */
export interface RuleSetRule {
  id: number;
  kind: string;
  value: number | null;
  side: "profit" | "loss";
  sufficient: boolean;
  vol_min: number;
  min_sessions: number;
  period: number; // chu kỳ SMA tự chọn (`below_sma_n`), loại khác là 0
  label: string;
}

export interface RuleSetInfo {
  id: number;
  name: string;
  symbols: string[]; // các mã đang gắn bộ này
  rules: RuleSetRule[];
}

/** /api/rule-sets */
export interface RuleSets {
  sets: RuleSetInfo[];
  limit: number;
  rule_limit: number;
  rule_catalog: RuleCatalogGroup[];
  symbols: string[]; // các mã trong danh mục, để xem trước và gắn bộ
}

export interface RuleCatalogGroup {
  group: string;
  kinds: {
    kind: string;
    label: string;
    value_label?: string | null;
    default_value?: number;
    value_hint?: string;
    value_step?: number;
    line?: string;
    fixed_side?: "profit" | "loss";
    below_options?: boolean; // có thêm ô khối lượng và số phiên nằm dưới
    period_label?: string; // SMA chu kỳ tự chọn (Giả lập mua bán, #60)
    default_period?: number;
    period_min?: number;
    period_max?: number;
  }[];
}

// Lọc cổ phiếu (wyckoff/scanner.py). Mỗi mã một dòng mô tả trạng thái tại phiên cuối; lọc làm ở trình duyệt.
export type StageGroup = "Accumulation" | "Re-accumulation" | "Markup" | "Distribution" | "Re-distribution" | "Markdown" | "unclear";
export type StageStatus = "confirmed" | "developing" | "potential";

export interface ScanEvent {
  kind: string;
  date: string;
  status: string; // confirmed | potential
  ago: number; // số phiên tính tới phiên cuối của mã
}

export interface ScanRow {
  symbol: string;
  as_of: string;
  close: number;
  day_pct: number | null;
  day_state?: BreadthState | null;
  value20: number; // GTGD trung bình 20 phiên, tỷ đồng
  vol20: number;
  vol_ratio: number | null; // KL phiên cuối so với trung bình
  stage: string;
  stage_group: StageGroup;
  stage_status: StageStatus | null;
  stage_age: number | null;
  phase: string | null; // A-E, invalid, potential
  phase_title: string;
  phase_since: string | null;
  phase_age: number | null;
  confidence: string | null;
  confidence_rank: number; // 0 không áp dụng, 1 thấp, 2 trung bình, 3 cao
  events: ScanEvent[];
  confirm_pct: number | null;
  invalidate_pct: number | null;
  invalidate_breached: boolean;
  range_pos: number | null;
  target_pct: number | null;
  sma_fast_pct: number | null;
  sma_slow_pct: number | null;
  ema_up: boolean | null;
  ret20: number | null;
  ret60: number | null;
  rs20: number | null;
  rs60: number | null;
  high52_pct: number | null;
  // Mẫu hình LTSR (wyckoff/ltsr/view.py::scan_fields); lượt quét cũ không có
  ltsr_state?: LtsrState | null;
  ltsr_score?: number | null;
  ltsr_ago?: number | null; // số phiên từ lần chuyển trạng thái gần nhất
  ltsr?: { v: string; confirmation?: string; cause?: string | null; t0?: string | null; t1?: string | null; vol?: number | null; recovery?: number | null; confirmed?: string | null };
  held: boolean;
  // Ghép lúc trả API (wyckoff/scan_listing.py), không lưu trong lượt quét
  name: string | null;
  exchange: string | null; // HOSE, UPCOM (HNX tới hết phiên 23/12/2026)
  sector: string; // id trong ScanData.sectors; "other" khi chưa phân ngành
  cap: number | null; // vốn hóa, tỷ đồng
  turnover_pct: number | null; // GTGD trung bình 20 phiên chia vốn hóa
  low52: number | null; // đáy, đỉnh 250 phiên, nghìn đồng
  high52: number | null;
  spark: number[]; // đóng cửa 60 phiên quy về mức 0–100, cũ trước mới sau
}

export interface ScanProgress {
  running: boolean;
  total: number;
  done: number;
  current: string | null;
  waiting: string | null;
  failed: { symbol: string; reason: string }[];
  started: string | null;
  finished: string | null;
  elapsed_s: number;
  eta_s: number | null;
  stopped: boolean;
  as_of: string | null;
  error: string | null;
}

export interface ScanData {
  as_of: string | null;
  finished: string | null;
  universe: number;
  rows: ScanRow[];
  failed: { symbol: string; reason: string }[];
  sessions: string[];
  held: string[];
  job: ScanProgress;
  notices: string[];
  sma_periods: [number, number];
  /** Ngành có mặt trong lượt quét, theo thứ tự config/sectors.yaml */
  sectors: { id: string; label: string }[];
}

/** GET /api/scan/history (wyckoff/scan_history.py): số dùng để lọc của các lượt quét gần nhất, dạng cột; giải nén ở lib/screenerHistory.ts */
export interface ScanHistoryData {
  symbols: string[];
  /** Theo thứ tự `symbols` */
  exchange: (string | null)[];
  sector: string[];
  /** Chữ của các cột chữ và loại sự kiện: trong `sessions` chỉ có số thứ tự */
  words: string[];
  /** Cũ trước mới sau */
  sessions: {
    as_of: string;
    /** Số thứ tự bộ quy tắc Wyckoff của lượt quét; null là lượt cũ không ghi lại */
    rules: number | null;
    /** Số thứ tự bộ ngưỡng mẫu hình LTSR; null là lượt quét chưa có mẫu hình này */
    ltsr: number | null;
    /** Mã thứ i của phiên là `symbols[at[i]]` */
    at: number[];
    cols: Record<string, (number | null)[]>;
    /** Mỗi sự kiện: [loại trong `words`, số phiên trước, 1 là đã xác nhận] */
    events: [number, number, number][][];
  }[];
}

/** Nến ngày dạng cột của một mã (GET /api/scan/candles), cũ trước mới sau; giá nghìn đồng */
export interface ScanCandles {
  t: string[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  v: number[];
}

// Khóa học (wyckoff/course.py)
export type SlideKind = "title" | "bullets" | "flow" | "compare" | "quote" | "schematic" | "summary";
export type SlideSource = "llm" | "template";

export interface Slide {
  kind: SlideKind;
  title: string;
  /** title: câu dẫn; quote: câu trích nguyên văn */
  text: string;
  items: string[];
  left_label: string;
  left: string[];
  right_label: string;
  right: string[];
  diagram: "" | "accumulation" | "distribution";
  /** Điểm (SC, Spring...) hoặc pha (A–E) được tô sáng trên sơ đồ */
  highlight: string;
  /** Lời giảng; rỗng với slide theo mẫu */
  notes: string;
}

export interface LessonRef {
  id: string;
  /** "5.24"; rỗng với bài mở đầu Part */
  number: string;
  title: string;
}

/** Thông tin chung của một khóa học (wyckoff/course.py::COURSES). */
export interface CourseInfo {
  id: string;
  title: string;
  provider: string;
  /** Loại nội dung hiện trên thẻ, ví dụ "Khóa học" */
  kind: string;
  description: string;
}

/** Một bài trong thẻ khóa học: mã để tính tiến độ, tên bài và chương để hiện "Tiếp tục học". */
export interface CourseSummaryLesson {
  id: string;
  /** "5.24"; rỗng với đoạn mở đầu Part */
  number: string;
  title: string;
  chapter: number;
  chapter_title: string;
  /** Phút đọc ước tính */
  minutes: number;
  /** Số câu quiz của bài; 0 khi chưa có */
  quiz: number;
  /** Thời lượng video (giây) và giây của khung hình minh họa; null khi bài chưa dựng video */
  video: { duration: number; still: number } | null;
}

/** Thẻ khóa học ở trang danh sách (GET /api/courses), theo thứ tự lộ trình: cơ bản trước. */
export interface CourseSummary extends CourseInfo {
  /** Cấp độ: "basic" (Cơ bản) hoặc "advanced" (Chuyên sâu) */
  level: "basic" | "advanced";
  chapters: number;
  total_lessons: number;
  /** Tổng phút đọc ước tính của mọi bài */
  minutes: number;
  /** Từng chương: số bài, số câu kiểm tra cuối chương, gói hiện tại chưa mở (#36) */
  chapter_list: { number: number; title: string; lessons: number; quiz: number; locked: boolean }[];
  lessons: CourseSummaryLesson[];
}

/** Tiến độ học của người dùng đang đăng nhập (GET/PUT /api/courses/{id}/progress, #45). */
export interface CourseProgress {
  /** Mã các bài đã xem tới slide cuối */
  done: string[];
  /** Bài mở gần nhất và slide đang xem (tính từ 0) */
  last: { id: string; slide: number } | null;
  /** Kết quả quiz theo mã bài (#45); bài chưa làm quiz không có trong bảng */
  quiz: Record<string, QuizResultSummary>;
  /** Kết quả thực hành trên số liệu thật theo mã bài (khóa Cơ bản, #100 giai đoạn 3) */
  practice: Record<string, PracticeResultSummary>;
}

// Thực hành trên số liệu thật (wyckoff/fin_practice.py, #100 giai đoạn 3)
/** Lần nộp gần nhất của một bài và đã từng đạt (từ 70% số câu) chưa. */
export interface PracticeResultSummary {
  count: number;
  /** Mã và kỳ báo cáo (`2026-Q3`) của lần nộp gần nhất */
  symbol: string;
  period: string;
  score: number;
  total: number;
  passed: boolean;
  /** Số mã khác nhau đã làm đạt */
  passed_symbols: number;
  at: string;
}

export interface PracticeQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Thẻ trên trang Phân tích cơ bản để đọc số (`?hinh=`) và tab của thẻ (`?muc=`) */
  chart: string;
  tab: string;
}

/** Đề thực hành của một bài trên một mã (GET /api/courses/{khóa}/{bài}/practice?ma=), không có đáp án. */
export interface PracticeExam {
  lesson: string;
  symbol: string;
  /** Kỳ báo cáo `2026-Q3` và nhãn `Q3/2026` */
  period: string;
  label: string;
  /** Ngày giá đóng cửa dùng cho bài định giá (5.2, 5.3), ISO; bài khác null */
  price_day: string | null;
  /** Băm nội dung đề, gửi lại khi nộp để server biết số liệu chưa đổi */
  key: string;
  questions: PracticeQuestion[];
  result: PracticeResultSummary | null;
}

export interface PracticeGraded {
  score: number;
  total: number;
  passed: boolean;
  /** `note`: vì sao phương án đã chọn sai (lỗi hay gặp), rỗng khi đúng */
  results: { id: string; chosen: number; answer: number; correct: boolean; note: string; explain: string; chart: string; tab: string }[];
  result: PracticeResultSummary;
}

// Quiz trắc nghiệm theo bài (wyckoff/course.py, #45)
/** Lần nộp gần nhất và điểm cao nhất của người dùng cho một bài. */
export interface QuizResultSummary {
  count: number;
  score: number;
  total: number;
  best: number;
  /** ISO, giờ VN */
  at: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
}

export interface Quiz {
  lesson: LessonRef;
  questions: QuizQuestion[];
  result: QuizResultSummary | null;
}

export interface QuizGraded {
  score: number;
  total: number;
  /** Theo thứ tự câu hỏi; `chosen`, `answer` là chỉ số trong `options` */
  /** `lesson`: bài nguồn của câu, chỉ có ở bài kiểm tra cuối chương */
  results: QuizChecked[];
  result: QuizResultSummary;
}

/** Chấm một câu (POST .../quiz/check) hoặc một dòng của kết quả nộp. */
export interface QuizChecked {
  chosen: number;
  answer: number;
  correct: boolean;
  explain: string;
  evidence: string;
  lesson?: LessonRef;
}

/** Bài kiểm tra cuối chương (GET /api/courses/{id}/chapters/{n}/quiz): câu hỏi không lộ bài nguồn. */
export interface ChapterQuiz {
  course: { id: string; title: string };
  /** `lessons`: số bài trong chương */
  chapter: { number: number; title: string; lessons: number };
  questions: QuizQuestion[];
  result: QuizResultSummary | null;
}

// Bài tập đánh dấu sự kiện (wyckoff/exercises.py, #45)
/** Loại dấu: bộ tích lũy SC, Spring, SOS; bộ phân phối BC, UTAD (so với cả UT, UTAD của engine), SOW. */
export type ExerciseKind = "SC" | "Spring" | "SOS" | "BC" | "UTAD" | "SOW";

/** Bộ đề (#55): tích lũy hoặc phân phối. */
export interface ExerciseSet {
  id: "tich-luy" | "phan-phoi";
  title: string;
  kinds: ExerciseKind[];
}

/** Kết quả lần nộp gần nhất của người dùng. */
export interface ExerciseAttemptSummary {
  count: number;
  matched: number;
  missed: number;
  extra: number;
  at: string;
}

export interface ExerciseListItem {
  id: string;
  set: ExerciseSet["id"];
  title: string;
  bars: number;
  attempt: ExerciseAttemptSummary | null;
}

/** Đề: nến đã ẩn mã và ngày, không có đáp án. */
export interface Exercise {
  id: string;
  set: ExerciseSet["id"];
  title: string;
  bars: { o: number; h: number; l: number; c: number; v: number }[];
  kinds: ExerciseKind[];
  /** Lệch tối đa (phiên) để dấu khớp với sự kiện engine */
  tolerance: number;
  course: { id: string; title: string };
  attempt: ExerciseAttemptSummary | null;
}

export interface ExerciseMark {
  i: number;
  kind: ExerciseKind;
}

/** Sự kiện engine ghi nhận trong đoạn. `alts`: phiên của sự kiện cùng loại sát bên đã gộp vào. */
export interface ExerciseAnswer {
  kind: ExerciseKind;
  /** Nhãn engine: SC, Spring, SOS, SOS nội bộ, BC, UT, UTAD, SOW, SOW nội bộ */
  label: string;
  i: number;
  date: string;
  status: RevisionChange["status"];
  alts: number[];
}

export interface ExerciseResult {
  matched: (ExerciseAnswer & { mark_i: number; offset: number })[];
  missed: ExerciseAnswer[];
  extra: ExerciseMark[];
  counts: { matched: number; missed: number; extra: number; engine: number };
  marks: ExerciseMark[];
  reveal: { symbol: string; start: string; end: string; dates: string[] };
  attempt: ExerciseAttemptSummary;
}

/** Nhãn trên dashboard -> bài học (GET /api/courses/{id}/links). Chỉ có bài đang có trong tài liệu. */
export interface CourseLinks {
  /** Nhãn sự kiện: SC, Spring, SOS nội bộ, AR(d)... */
  events: Record<string, { id: string; title: string }>;
  /** Pha A–E theo sơ đồ tích lũy */
  accumulation: Record<string, { id: string; title: string }>;
  /** Pha A–E theo sơ đồ phân phối */
  distribution: Record<string, { id: string; title: string }>;
  /** Loại cấu trúc: Accumulation, Re-accumulation, Distribution, Re-distribution */
  structures: Record<string, { id: string; title: string }>;
  /** Khóa Cơ bản (#100 giai đoạn 2): id thẻ trên trang Phân tích cơ bản -> bài. Bản API cũ không có nhóm này. */
  charts?: Record<string, { id: string; title: string }>;
}

export interface CourseOutline extends CourseInfo {
  chapters: {
    number: number;
    title: string;
    /** Mô tả một dòng ở thẻ chương (frontmatter `chapter_summary`); rỗng khi tài liệu chưa có */
    summary: string;
    /** `minutes`: phút đọc ước tính do server tính từ độ dài bài (`reading_minutes`) */
    parts: { number: string; title: string; lessons: (LessonRef & { slides: number; source: SlideSource; quiz: number; minutes: number; video?: boolean })[] }[];
    /** Số câu kiểm tra cuối chương; 0 là chương chưa có bài kiểm tra */
    quiz: number;
    /** Gói hiện tại không đọc được chương này (#36) */
    locked: boolean;
  }[];
  total_lessons: number;
}

export interface LessonVideo {
  /** Giây */
  duration: number;
  voice: string;
  /** Giây bắt đầu của từng slide, cùng thứ tự `slides`; video theo cảnh: giây bắt đầu từng cảnh */
  slides: number[];
  /** Video theo cảnh (khóa Nhập môn): tên từng cảnh, thay cho tên slide */
  scenes?: string[];
}

export interface CourseLesson extends LessonRef {
  course: { id: string; title: string };
  /** `quiz`: số câu kiểm tra cuối chương (0 là chưa có); `last`: bài này là bài cuối của chương */
  chapter: { number: number; title: string; quiz: number; last: boolean };
  part: { number: string; title: string };
  siblings: LessonRef[];
  slides: Slide[];
  source: SlideSource;
  /** Một dòng tóm tắt cho slide bìa (`lesson_summary`, đoạn văn đầu của bài); rỗng khi bài không có đoạn văn */
  summary: string;
  markdown: string;
  /** Số câu quiz; 0 là bài chưa có quiz */
  quiz: number;
  /** Video bài giảng (#37) nếu đã dựng và còn khớp slide hiện tại */
  video: LessonVideo | null;
  prev: LessonRef | null;
  next: LessonRef | null;
  /** Khóa Cơ bản (#100 giai đoạn 2): hình để thực hành bài trên trang Phân tích cơ bản và mã ví dụ đã có báo cáo
   *  (xếp ABC, không có mã nào thì `DEMO`); bài không có hình hoặc khóa khác thì null. Bản API cũ không có trường này. */
  practice?: LessonPractice | null;
}

export interface LessonPractice {
  /** Tab `?muc=` của trang Phân tích cơ bản */
  tab: string;
  /** Id thẻ trên trang (`fin-income-waterfall`, `ov-pe`...) */
  chart: string;
  symbols: string[];
}

export interface SavedFilter<F = unknown> {
  id: number;
  name: string;
  filters: F;
  updated: string;
  /** Báo ở chuông khi có mã mới khớp (wyckoff/filter_alerts.py) */
  notify: boolean;
}

// Gói đăng ký (#35): /api/billing, /api/orders, /api/invoices
export type SubscriptionStatus = "none" | "active" | "expiring" | "expired";

export interface Subscription {
  /** Mua gói và mở tài khoản thật đã mở cho người này (admin luôn true); false thì giao diện ghi "Sắp ra mắt" */
  sales_open?: boolean;
  status: SubscriptionStatus;
  plan_id: string | null;
  plan_name: string | null;
  start: string | null;
  end: string | null;
  days_left: number;
  total_days: number;
  expiring_days: number;
}

/** Tính năng cần gói (#36, wyckoff/access.py: FEATURES) */
export type PlanFeature = "portfolio" | "screener" | "exercises" | "broker" | "wyckoff_reading";

/** Quyền của người đang đăng nhập theo hạng gói (#36) */
export interface Access {
  tier: string;
  tier_name: string;
  features: Record<PlanFeature, boolean>;
  /** Chương khóa học được đọc; `null` là mọi chương */
  course_chapters: number[] | null;
  /** Số mã tối đa ở Nắm giữ và Theo dõi (#43); `null` là không giới hạn */
  portfolio_max: number | null;
  watchlist_max: number | null;
  /** Số mã khác nhau xem phân tích Wyckoff mỗi ngày; `null` là không giới hạn */
  analysis_max: number | null;
  /** Mã đã xem phân tích hôm nay (giờ VN); `null` khi không giới hạn. Có ở /api/subscription, /api/billing */
  analysis_today?: string[] | null;
}

/** /api/subscription: gói hiện tại kèm quyền */
export interface SubscriptionWithAccess extends Subscription {
  access: Access;
}

export interface PlanRow {
  id: string;
  name: string;
  days: number;
  price: number;        // đồng
  per_day: number;      // đồng
  savings_pct: number | null;
  /** Nhãn trên thẻ chọn gói ("Phổ biến nhất"), quyền lợi thêm ngoài quyền của hạng; chỉ hiển thị (plans.yaml) */
  badge: string | null;
  perks: string[];
  new_start: string;    // nếu mua hôm nay
  new_end: string;
  /** Quyền của gói (#36) */
  access: { tier_name: string; ask_per_day: number | null; features: PlanFeature[]; course_chapters: number[] | null; portfolio_max: number | null; watchlist_max: number | null; analysis_max: number | null };
}

export type OrderStatus = "pending" | "paid" | "expired" | "canceled" | "failed";

export interface Order {
  id: number;
  code: number;
  display_code: string;
  transfer_note: string;
  user: string;
  plan_id: string;
  plan_name: string;
  days: number;
  amount: number;
  status: OrderStatus;
  gateway: string;
  created: string;
  expires: string;
  checkout_url: string | null;
  qr: string | null;
  paid_at: string | null;
  reference: string | null;
  invoice_id: number | null;
}

// Trang quản trị (#42, wyckoff/admin.py, /api/admin)
/** `awaiting_invite` (#98): email đã xác minh, chờ nhập mã mời ở trang /kich-hoat. */
export type AccountStatus = "pending" | "awaiting_invite" | "active" | "locked";

export interface AdminUser {
  id: number;
  login: string;
  email: string | null;
  role: "admin" | "user";
  status: AccountStatus;
  verified: boolean;
  created: string | null;
  last_login: string | null;
  plan: { status: SubscriptionStatus; plan_name: string | null; end: string | null; days_left: number };
  paid_total: number;       // đồng, chỉ cổng thật
  paid_orders: number;
  sandbox_total: number;    // đồng, cổng giả lập
  asks_today: number;
  asks_month: number;
  cost_30d_usd: number;
}

export interface RevenueRow {
  amount: number;
  orders: number;
  sandbox_amount: number;
  sandbox_orders: number;
}

export interface UsageRow {
  key: string;              // ngày (YYYY-MM-DD), người dùng hoặc model
  asks: number;
  explains: number;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  cost_usd: number;
  unpriced: number;
}

export interface AdminLogEntry {
  id: number;
  created: string;
  actor: string;
  action: "lock" | "unlock" | "grant" | "invite_approve" | "invite_reject"
    | "contest_orders" | "contest_disqualify" | "contest_reinstate" | "contest_award"
    | "contest_ceremony" | "contest_ceremony_cancel" | "contest_reveal" | "contest_ceremony_pause" | "contest_ceremony_resume"
    | "contest_speech" | "feedback_status";
  target: string;
  detail: { status?: AccountStatus | SpeechStatus | FeedbackStatus; plan_name?: string; days?: number; start?: string; end?: string; guest_days?: number;
    contest?: string; reason?: string | null; prize?: string; starts_at?: string; palette?: string; elapsed_s?: number };
}

/** Yêu cầu mã mời (#59): chờ admin duyệt; duyệt xong mã gửi qua email (API không trả mã). */
export interface InviteRequest {
  id: number;
  email: string;
  status: "pending" | "approved" | "rejected" | "waitlist";   // waitlist (#98): hết chỗ, chờ nâng giới hạn
  created: string | null;
  requested: string | null;
  decided: string | null;
  actor: string | null;
}

export type FeedbackStatus = "new" | "ack" | "fixed" | "wontfix";

/** Một góp ý ở trang Góp ý /quan-tri/gop-y (beta kín); `overdue`: chưa phản hồi quá `sla_hours`. */
export interface AdminFeedback {
  id: number;
  category: "question" | "idea" | "bug";
  category_label: string;
  message: string;
  rating: number | null;
  contact: string | null;
  page: string | null;
  created_at: string;
  status: FeedbackStatus;
  answered_at: string | null;
  user: string | null;
  trial: boolean;
  overdue: boolean;
}

export interface AdminFeedbackData {
  items: AdminFeedback[];
  waiting: number;
  overdue: number;
  sla_hours: number;
}

export interface AdminData {
  today: string;
  auth_enabled: boolean;
  gateway: string;
  overview: {
    accounts: number;
    active: number;
    pending: number;
    locked: number;
    with_plan: number;
    expiring: number;
    expiring_days: number;
    revenue_month: number;
    revenue_last_month: number;
    sandbox_month: number;
    llm_cost_today_usd: number;
    llm_cost_month_usd: number;
  };
  users: AdminUser[];
  revenue: {
    months: (RevenueRow & { month: string })[];
    plans: (RevenueRow & { plan_name: string })[];
    gateways: { gateway: string; sandbox: boolean; amount: number; orders: number }[];
  };
  usage: { days: UsageRow[]; models: UsageRow[] };
  plans: { id: string; name: string; days: number; price: number }[];
  log: AdminLogEntry[];
  invite_requests: InviteRequest[];
  /** #98: số tài khoản đã kích hoạt bằng mã mời và giới hạn (0: không giới hạn); null khi chưa bật đăng nhập. */
  invites: { activated: number; cap: number } | null;
  /** Gói khách mời (#59) cộng cho tài khoản đăng ký bằng mã; null khi plans.yaml không có mục guest. */
  guest: { name: string; days: number; code_hours: number } | null;
  feedback: AdminFeedbackData;
  /** Số đo Đầu tư giả lập theo tuần (#85, docs/paper-trading.md#đo-lường): chỉ số đếm. */
  paper: PaperMetrics;
}

export interface PaperMetricsWeek {
  week: string; // thứ Hai đầu tuần
  new: number; // mở trang lần đầu trong tuần
  activated: number; // lệnh khớp đầu tiên trong tuần
  active_30d: number; // mở trang hoặc đặt lệnh trong 30 ngày tới cuối tuần
  eligible_7: number;
  returned_7: number;
  eligible_30: number;
  returned_30: number;
  trials: number; // phiên chơi thử mở trong tuần (#88)
  trial_claimed: number; // trong số đó, đã thành tài khoản
}

export interface PaperMetrics {
  weeks: PaperMetricsWeek[];
  opened: number;
  activated: number;
  activation_pct: number | null;
  conversion: null; // chưa đo (#87, #19)
}

export interface AdminPeriod {
  id: number;
  user: string;
  plan_id: string;
  plan_name: string;
  start: string;
  end: string;
  source: "order" | "manual" | string;
  order_id: number | null;
}

export interface AdminUserDetail {
  login: string;
  subscription: Subscription;
  periods: AdminPeriod[];
  orders: Order[];
  quota: AskQuota;
  usage: UsageRow[];
}

export interface Billing {
  user: string;
  gateway: string;
  sandbox: boolean;
  can_simulate: boolean;   // chỉ admin trên cổng giả lập thấy nút "Giả lập đã thanh toán"
  today: string;
  subscription: Subscription;
  access: Access;
  plans: PlanRow[];
  /** Bản Miễn phí (hạng `free`): cột đầu bảng giá, không mua được */
  free: { name: string; access: PlanRow["access"] };
  orders: Order[];
}

export interface Invoice {
  id: number;
  number: string;
  order_id: number;
  order_code: string;
  user: string;
  issued: string;
  plan_name: string;
  days: number;
  start: string;
  end: string;
  amount: number;
  gateway: string;
  reference: string | null;
  sandbox: boolean;
}

// Kết nối DNSE chỉ đọc (#19, wyckoff/broker.py, docs/broker-dnse.md) ------------------------------------

export interface BrokerStatus {
  connected: boolean;
  broker?: "dnse";
  account_no?: string;
  /** 4 ký tự cuối của API key; API không bao giờ trả key hay secret */
  key_tail?: string;
  connected_at?: string;
  synced_at?: string | null;
}

export interface BrokerAccount {
  id: string;
  deal: boolean;
}

export interface BrokerSide {
  quantity: number;
  cost: number; // nghìn đồng
  bought_on: string;
}

/** Lệnh sẽ ghi vào Nắm giữ từ lịch sử lệnh khớp DNSE (#69). Giá nghìn đồng. */
export interface BrokerSyncStep {
  kind: "buy" | "close";
  /** Với close: profit khi giá bán từ giá vốn lúc bán trở lên, loss khi thấp hơn */
  side: "profit" | "loss" | null;
  date: string;
  quantity: number;
  price: number;
  order_id: string;
}

export interface BrokerPreviewRow {
  symbol: string;
  /** add: chỉ có trên DNSE; update: khác số lượng hoặc giá vốn; same: khớp; missing: chỉ có trong Nắm giữ */
  action: "add" | "update" | "same" | "missing";
  remote: BrokerSide | null;
  local: BrokerSide | null;
  synced: boolean;
  /** history: ghi lệnh Mua thêm, Chốt theo lịch sử lệnh; direct: sửa thẳng số lượng, giá vốn; null: không có gì để ghi */
  method: "history" | "direct" | null;
  steps: BrokerSyncStep[] | null;
  /** Giá vốn sau khi ghi theo lịch sử lệnh, có thể lệch giá vốn DNSE vì phí */
  cost_after: number | null;
}

export interface BrokerPreview {
  account_no: string;
  rows: BrokerPreviewRow[];
  /** Đồng; trường thiếu là null */
  balances: Record<"totalCash" | "availableCash" | "withdrawableCash" | "totalDebt" | "cashDividendReceiving", number | null>;
  limit: number | null;
  /** ok; incomplete: DNSE trả thiếu dòng; unavailable: không đọc được. Hai trạng thái sau thì đồng bộ sửa thẳng */
  history: "ok" | "incomplete" | "unavailable";
  status: BrokerStatus;
}

export interface BrokerSyncResult {
  symbol: string;
  result: "added" | "updated" | "replayed" | "unchanged" | "error";
  /** Số lệnh đã ghi khi result là replayed */
  steps?: number;
  message?: string;
}

// Đặt lệnh qua DNSE (#20, wyckoff/dnse_trading.py, docs/broker-dnse.md#đặt-lệnh-20) -----------------------------

export interface TradingStatus {
  /** Chỉ admin, máy chủ đặt WYCKOFF_DNSE_TRADING=1 (ngoài Sandbox cần thêm cờ live) */
  enabled: boolean;
  /** Máy chủ DNSE Sandbox: tiền và lệnh giả lập */
  sandbox: boolean;
  connected: boolean;
  account_no: string | null;
  /** Giờ hết hạn phiên đặt lệnh (trading token, 8 giờ); null: cần nhập OTP */
  token_expires: string | null;
}

export type OrderSide = "buy" | "sell";

export interface OrderInput {
  symbol: string;
  side: OrderSide;
  /** Nghìn đồng */
  price: number;
  quantity: number;
}

export interface OrderCheckItem {
  /** order_cap, daily_cap: giới hạn an toàn (#76) */
  name: "lot" | "tick" | "band" | "power" | "order_cap" | "daily_cap";
  label: string;
  /** fail: chặn gửi; unknown: không có dữ liệu để kiểm tra, DNSE kiểm tra lần cuối */
  status: "ok" | "fail" | "unknown";
  detail: string;
}

/** Giới hạn an toàn khi đặt lệnh (#76), đồng; null là chưa đặt. */
export interface TradingLimits {
  order_max_vnd: number | null;
  daily_max_vnd: number | null;
  updated_at: string | null;
  /** Giá trị lệnh đã dùng hôm nay theo sổ lệnh DNSE; null khi chưa đặt trần ngày hoặc không đọc được */
  used_today_vnd: number | null;
  /** Ngoài Sandbox: chưa đặt đủ hai trần thì mọi lệnh bị chặn */
  required: boolean;
  complete: boolean;
}

export interface OrderCheck extends OrderInput {
  /** Giá trị lệnh, nghìn đồng */
  value: number;
  checks: OrderCheckItem[];
  blocked: boolean;
  exchange: string | null;
  reference: number | null;
  ceiling: number | null;
  floor: number | null;
  loan_package: { id: number; name: string };
  account_no: string;
  sandbox: boolean;
}

export interface BrokerOrder {
  id: string;
  symbol: string;
  side: OrderSide | string;
  order_type: string;
  status: string;
  status_label: string;
  /** Còn sửa, hủy được */
  open: boolean;
  price: number | null;
  average_price: number | null;
  quantity: number;
  filled: number;
  remaining: number;
  canceled: number;
  created: string;
  modified: string;
  /** Số cổ phiếu đã khớp mà chưa đồng bộ vào Nắm giữ (#74) */
  unsynced: number;
}

export interface OrderLogEntry {
  id: number;
  account_no: string;
  action: "place" | "replace" | "cancel";
  order_id: string | null;
  symbol: string;
  side: OrderSide | null;
  price: number | null;
  quantity: number | null;
  result: "ok" | "error";
  message: string | null;
  sandbox: boolean;
  at: string;
}

export interface OrderBook {
  orders: BrokerOrder[];
  /** Số lệnh có `unsynced` > 0 (#74) */
  unsynced_count: number;
  log: OrderLogEntry[];
  status: TradingStatus;
}

export interface OrderResult {
  order: BrokerOrder | null;
  log: OrderLogEntry[];
  status: TradingStatus;
}

// Nến realtime (#70, wyckoff/realtime.py, docs/broker-dnse.md#nến-realtime-70) ----------------------------------

export interface RealtimeStatus {
  /** Chỉ admin, máy chủ đặt WYCKOFF_REALTIME=1 và có khóa market data */
  enabled: boolean;
  /** Đang trong 09:00–15:05 giờ Việt Nam */
  market_open: boolean;
}

export interface RealtimeCandle {
  t: string; // YYYY-MM-DD (khung 1W: ngày hôm nay, nến gộp cả tuần)
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface RealtimeBar {
  /** live: đang khớp lệnh; waiting: chưa có lệnh khớp; closed: ngoài giờ hoặc cache đã có nến hôm nay; held: giá đã điều chỉnh, chờ đồng bộ */
  status: "live" | "waiting" | "closed" | "held";
  bar: RealtimeCandle | null;
  /** Giờ lệnh khớp gần nhất (ISO, giờ Việt Nam) */
  updated: string | null;
  note: string | null;
  /** Dòng giá trực tiếp (#89), có khi status là live hoặc held */
  quote: RealtimeQuote | null;
}

/** Giá khớp gần nhất so với tham chiếu và khối lượng trong ngày. Giá nghìn đồng, khối lượng cổ phiếu, giá trị đồng. */
export interface RealtimeQuote {
  price: number;
  ref: number | null;
  ceiling: number | null;
  floor: number | null;
  change: number | null;
  change_pct: number | null;
  /** KL lệnh khớp gần nhất; null khi chưa có lệnh khớp trên luồng */
  qty: number | null;
  side: "buy" | "sell" | null;
  volume: number | null;
  value: number | null;
  updated: string;
}

// Bước giá realtime (#89, GET /api/realtime/{mã}/depth, docs/paper-trading.md#bước-giá) ------------------------------

export interface DepthLevel {
  /** Nghìn đồng */
  price: number;
  /** Cổ phiếu */
  qty: number;
}

export interface DepthTrade {
  price: number;
  qty: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  /** Giá khớp trung bình trong ngày; null khi chưa có lệnh khớp trên luồng (số lấy từ nến 1 phút) */
  avg: number | null;
  /** Tổng khối lượng khớp từ đầu ngày, cổ phiếu */
  volume: number | null;
  /** Tổng giá trị khớp từ đầu ngày, đồng */
  value: number | null;
  side: "buy" | "sell" | null;
}

export interface RealtimeDepth {
  /** live: có bước giá trong phiên; waiting: trong phiên nhưng chưa có dữ liệu; closed: ngoài giờ, ảnh chụp cuối ngày */
  status: "live" | "waiting" | "closed";
  updated: string | null;
  exchange: string | null;
  ref: number | null;
  ceiling: number | null;
  floor: number | null;
  /** HOSE 3 mức, HNX và UPCoM 10 mức, tốt nhất trước */
  bid: DepthLevel[];
  offer: DepthLevel[];
  total_bid: number | null;
  total_offer: number | null;
  /** HOSE không gửi dư mua, dư bán: số là tổng các mức đang hiện */
  totals_from_levels: boolean;
  trade: DepthTrade | null;
  /** Nước ngoài mua, bán trong ngày và room còn lại, cổ phiếu; null khi DNSE chưa gửi */
  foreign: { buy: number | null; sell: number | null; room: number | null } | null;
  /** Lệnh khớp đã lưu của phiên (#89), mới nhất trước, 50 lệnh; trang cũ hơn ở `/api/realtime/{mã}/trades` */
  trades: DepthTick[];
  /** Khối lượng khớp theo mức giá, giá cao xuống thấp (cổ phiếu) */
  price_levels: DepthPriceLevel[];
  /** Tổng mua, bán chủ động (cổ phiếu); null khi chưa có lệnh khớp */
  active: { buy: number; sell: number } | null;
  /** Giờ bắt đầu nghe mã trong phiên: danh sách và tổng chỉ tính từ đây (ISO) */
  since: string | null;
  /** Số lệnh khớp đã lưu của phiên */
  count: number;
  /** Các khoảng máy chủ nghe liên tục; giữa hai khoảng là phần hở không có lệnh khớp */
  coverage: { from: string; to: string }[];
  /** Phiên của số liệu (YYYY-MM-DD): hôm nay, hoặc phiên gần nhất có ảnh chụp cuối phiên khi ngoài giờ; null khi chưa có */
  session_day: string | null;
}

export interface DepthTick {
  time: string;
  price: number;
  qty: number;
  side: "buy" | "sell" | null;
  /** KL cộng dồn trong ngày tới lệnh này: thứ tự lệnh khớp, con trỏ trang `before` */
  seq: number;
  /** Giá khớp trừ giá tham chiếu, nghìn đồng */
  change: number | null;
}

export interface DepthPriceLevel {
  price: number;
  qty: number;
  buy: number;
  sell: number;
}

// ------------------------------------------------------------------ Đầu tư giả lập (#85, /api/paper*)

export type PaperSide = "buy" | "sell";
export type PaperKind = "LO" | "MTL" | "ATO" | "ATC";
export type PaperOrderStatus = "pending" | "filled" | "partial" | "expired" | "canceled";

export interface PaperOrder {
  id: number;
  symbol: string;
  exchange: string;
  side: PaperSide;
  kind: PaperKind;
  /** Giá đặt, nghìn đồng; MTL, ATO, ATC là null */
  price: number | null;
  /** Lệnh MTL đã gặp giá thị trường: phần còn lại chờ như lệnh LO ở giá này, nghìn đồng; chưa có hoặc loại khác là null */
  limit_price: number | null;
  /** Khối lượng đặt; lệnh đã sửa thì là tổng muốn có, gồm phần các lệnh trước trong chuỗi sửa đã khớp */
  quantity: number;
  /** Lệnh này đã khớp (phí, thuế, giá khớp bình quân tính trên phần này) */
  filled: number;
  /** Phần các lệnh trước trong chuỗi sửa đã khớp, 0 khi lệnh chưa sửa */
  prior_filled: number;
  /** Đã khớp của cả chuỗi sửa: `prior_filled` + `filled` */
  done: number;
  /** Còn khớp được: `quantity` − `done` */
  remaining: number;
  status: PaperOrderStatus;
  /** canceled, locked, expired, no_data, modified, filled_before_modify */
  reason: string | null;
  ref_price: number;
  floor_price: number;
  ceiling_price: number;
  session_date: string;
  not_before: string;
  placed_at: string;
  canceled_at: string | null;
  closed_at: string | null;
  /** Lý do vào lệnh người dùng chọn (`config.reason_tags`), không ghi là null */
  tag: string | null;
  tag_label: string | null;
  /** Lệnh bị sửa mà lệnh này thay thế (sửa lệnh); KL của lệnh này là tổng, trừ phần lệnh cũ đã khớp */
  replaces: number | null;
  /** Khớp trong phiên (#85 giai đoạn 2): luồng tick đã xét lệnh liên tục tới mốc này */
  live_until: string | null;
  /** Lệnh mua dùng Margin: khớp vượt tiền khả dụng thì giải ngân phần thiếu, ghi vào dư nợ của mã */
  use_margin: boolean;
  /** Thị giá hiện tại của mã (nghìn đồng, giá khớp trực tiếp hoặc đóng cửa gần nhất); chỉ có ở lệnh chờ trong /api/paper */
  market_price?: number | null;
  /** Tiền còn phong tỏa của lệnh mua chờ (đồng), hoàn lại khi hủy; 0 khi lệnh đã đóng hoặc là lệnh bán */
  lock_vnd: number;
  /** Cổ phiếu còn phong tỏa của lệnh bán chờ, trả lại khả dụng khi hủy */
  lock_shares: number;
  /** Lệnh mới thay lệnh này khi đã sửa */
  replaced_by: number | null;
  /** Tổng của các lần khớp (đồng): giá trị, phí, thuế bán; giá khớp bình quân nghìn đồng (null khi chưa khớp) */
  fill_value?: number;
  fill_fee?: number;
  fill_tax?: number;
  avg_fill_price?: number | null;
}

/** Kết quả kiểm tra sửa lệnh (POST /api/paper/orders/{id}/modify/check) */
export interface PaperModifyCheck {
  checks: PaperCheck["checks"];
  ok: boolean;
  lock_vnd: number;
  lock_shares: number;
}

/** Một nhãn lý do vào lệnh (`wyckoff/paper/reasons.py`) */
export interface PaperReasonTag {
  id: string;
  label: string;
}

/** Lãi lỗ đã chốt theo lý do của lệnh mua, khớp FIFO (tab Lịch sử) */
export interface PaperReasonStats {
  rows: { tag: string; label: string; orders: number; closed: number; wins: number; realized_vnd: number; realized_pct: number | null }[];
  realized_total: number;
  /** % so với giá vốn của phần đã bán */
  realized_total_pct: number | null;
  /** Ít hơn số lệnh đã chốt này thì ghi chưa đủ để kết luận */
  min_closed: number;
}

export interface PaperPosition {
  symbol: string;
  quantity: number;
  available: number;
  pending: number;
  locked: number;
  /** Giá vốn bình quân gồm phí mua, nghìn đồng */
  avg_cost: number | null;
  cost_vnd: number;
  /** Đóng cửa gần nhất trong cache, nghìn đồng */
  close: number | null;
  /** Giá dùng để tính giá trị: giá khớp trực tiếp hôm nay khi có, không thì đóng cửa gần nhất */
  price: number | null;
  /** live: giá khớp trực tiếp; saved: giá trực tiếp đã lưu của phiên mà cache chưa có nến; close: đóng cửa trong cache */
  price_source: "live" | "saved" | "close";
  /** Tham chiếu, sàn, trần của phiên của giá (nghìn đồng); sàn, trần null khi chưa biết sàn giao dịch */
  ref: number | null;
  floor: number | null;
  ceiling: number | null;
  /** Giá so với tham chiếu, cho màu bảng điện */
  price_state: PaperPriceState | null;
  price_at: string | null;
  market_value: number;
  /** Tỷ trọng của mã trong tổng tài sản, %; null khi không giữ */
  weight_pct: number | null;
  /** Dư nợ Margin gốc gắn với mã, đồng (0 khi không vay) */
  margin_debt: number;
  unrealized_vnd: number | null;
  /** % lãi lỗ chưa chốt so với giá vốn còn lại */
  unrealized_pct: number | null;
  realized_vnd: number;
  /** % lãi lỗ đã chốt so với giá vốn của phần đã bán */
  realized_pct: number | null;
  /** Lãi lỗ trong phiên của mã (so với giá tham chiếu và lệnh khớp hôm nay); null khi không có giá trực tiếp */
  day_pnl_vnd: number | null;
  /** % trong phiên so với giá trị đầu phiên theo giá tham chiếu cộng tiền mua hôm nay */
  day_pnl_pct: number | null;
  /** Phiên của lãi lỗ trong phiên (ISO), null khi chưa tính được */
  day_session: string | null;
  /** Số quy tắc bán của mã (#85 bước 6) và nhãn Chốt lãi / Chốt lỗ theo phiên mới nhất */
  rule_count: number;
  exit: PaperExit;
  /** Quy tắc đang đạt hoặc gần đạt của mã (tooltip nhãn Chốt lãi / Chốt lỗ); ngưỡng như RuleItem */
  exit_rules?: PaperExitRule[];
}

export type PaperExitRule = Pick<RuleItem, "side" | "label" | "met" | "near" | "threshold" | "trigger" | "threshold_text" | "now_type">;

export type PaperExit = Record<"profit" | "loss", { ready: boolean; near: boolean }>;

/** Quy tắc bán của một mã trong tài khoản ảo (`/api/paper/rules/{symbol}`). Chưa giữ cổ phiếu thì quy tắc chưa đạt. */
export interface PaperRules {
  symbol: string;
  rules: RuleItem[];
  exit: PaperExit;
  as_of: string | null;
  held: boolean;
  max: number;
  catalog: RuleCatalogGroup[];
}

/** Một mã trong tab Quy tắc bán (`/api/paper/rules`): vị thế của chính người dùng và trạng thái quy tắc. */
export interface PaperRulesPosition extends Omit<PaperRules, "symbol" | "max" | "catalog"> {
  symbol: string;
  /** Tên công ty, null khi chưa có */
  name: string | null;
  quantity: number;
  available: number;
  /** Giá vốn bình quân gồm phí mua, nghìn đồng */
  avg_cost: number | null;
  /** Giá đóng cửa gần nhất trong cache, nghìn đồng */
  close: number | null;
  opened: string | null;
  /** Lãi lỗ tạm tính theo giá đóng cửa gần nhất, đồng; % do server tính */
  pnl_vnd: number | null;
  pnl_pct: number | null;
}

export interface PaperRulesOverview {
  positions: PaperRulesPosition[];
  /** Mã có quy tắc đặt trước nhưng chưa giữ */
  pending: (Omit<PaperRules, "max" | "catalog">)[];
  max: number;
  /** Ngưỡng gần đạt (`NEAR_RULE_PCT`), chỉ để ghi chú */
  near_pct: number;
  /** Tài khoản giải đã đóng: chỉ xem */
  closed: boolean;
  catalog: RuleCatalogGroup[];
}

export type PaperPriceState = "ceiling" | "floor" | "ref" | "up" | "down";

/** Margin của tài khoản (#85, docs/paper-trading.md#margin): chỉ tài khoản Tập luyện bật được */
export interface PaperMargin {
  /** Tài khoản Tập luyện (công tắc Dùng Margin ở khung Đặt lệnh); tài khoản giải luôn false */
  allowed: boolean;
  /** Dư nợ gốc, đồng */
  debt: number;
  /** Lãi tạm tính một ngày lịch trên dư nợ hiện tại (dư nợ × lãi suất năm / 365), đồng */
  daily_interest: number;
  /** Giá trị cổ phiếu được cấp margin theo giá đóng cửa gần nhất, đồng */
  margin_value: number;
  nav: number;
  /** Tỷ lệ ký quỹ NAV / giá trị ký quỹ; null khi không có dư nợ */
  rtt_pct: number | null;
  status: "safe" | "call" | "force_sell" | null;
  /** Sức mua khi lệnh mua mã được cấp margin bật Dùng Margin (2 lần tiền khả dụng), đồng */
  power_marginable: number;
  /** Sức mua mã ngoài rổ (tiền khả dụng), đồng */
  power_cash: number;
  ratio_pct: number;
  rate_pct: number;
  call_pct: number;
  force_pct: number;
}

export interface PaperOverview {
  capital: number;
  cash: number;
  locked: number;
  pending_cash: number;
  /** Sức mua tiền mặt, gồm tiền bán chờ về T+2 */
  available_cash: number;
  /** Tiền rút được: không gồm tiền bán chờ về */
  withdrawable_cash: number;
  stock_value: number;
  /** NAV: tiền mặt + giá trị cổ phiếu − dư nợ Margin */
  total: number;
  /** Dư nợ Margin, đồng */
  debt: number;
  margin: PaperMargin;
  pnl_vnd: number;
  pnl_pct: number | null;
  /** Lãi lỗ tạm tính của mọi mã đang giữ, % so với tổng giá vốn */
  unrealized_vnd: number;
  unrealized_pct: number | null;
  positions: PaperPosition[];
  account: { id: number; capital: number; created: string; contest_id: number | null; closed_at: string | null };
  resets: number;
  /** Tài khoản giải (#86) khi xem với `?tai-khoan=<mã giải>`; tài khoản tập luyện là null */
  contest: PaperAccountOption | null;
  /** Lệnh chờ và lệnh đặt, chốt hôm nay */
  orders: PaperOrder[];
  as_of: string;
  /** Lệnh LO khớp trong phiên qua WebSocket (#85 giai đoạn 2); false thì mọi lệnh khớp sau phiên */
  live_matching: boolean;
  /** Giá danh mục đang theo giá khớp trực tiếp trong phiên: trang tải lại thường xuyên */
  live_prices: boolean;
  /** Lãi lỗ trong phiên của cả danh mục; null khi không có giá trực tiếp */
  day_pnl_vnd: number | null;
  /** % trong phiên so với tổng tài sản đầu phiên */
  day_pnl_pct: number | null;
  /** Phiên của lãi lỗ trong phiên (ISO) */
  day_session: string | null;
  config: { fee_pct: number; sell_tax_pct: number; liquidity_pct: number; max_open_orders: number; settle_days: number; settle_time: string; capital_vnd: number;
    reason_tags: Record<PaperSide, PaperReasonTag[]> };
}

/** Một mã cho ô tìm cổ phiếu (`/api/symbols`, #90); mã chưa có trong `config/symbols.csv` thì tên, sàn là null */
export interface SymbolItem {
  symbol: string;
  exchange: string | null;
  name: string | null;
  /** Tên thường gọi: Vinamilk, Vietcombank... */
  alias: string | null;
}

export interface PaperQuote {
  symbol: string;
  exchange: string;
  session_day: string;
  not_before: string;
  ref: number;
  floor: number;
  ceiling: number;
  ref_source: "secdef" | "close";
  last_close: number | null;
  last_date: string | null;
  kinds: PaperKind[];
  /** Vì sao lúc này sàn chưa nhận loại lệnh đang hỏi (chỉ MTL ngoài đợt khớp lệnh liên tục), nhận được là null;
   *  chỉ có ở `/api/paper/quote` */
  kind_issue?: string | null;
  /** Bậc bước giá của sàn [[giá từ, bước], ...], nghìn đồng (wyckoff/indicators/ticks.py) */
  tick_bands: [number, number][];
  /** Tỷ lệ cho vay Margin của mã (50 với rổ VN30, 0 là không được cấp margin) */
  margin_ratio_pct: number;
}

export interface PaperOrderInput {
  symbol: string;
  side: PaperSide;
  kind: PaperKind;
  price: number | null;
  quantity: number;
  tag?: string | null;
  /** Lệnh mua dùng Margin (tài khoản Tập luyện, mã được cấp margin) */
  margin?: boolean;
}

export interface PaperCheck {
  checks: { name: string; label: string; status: "ok" | "fail"; detail: string }[];
  ok: boolean;
  lock_vnd: number;
  lock_shares: number;
  /** Phần vay Margin dự kiến của lệnh mua (phong tỏa vượt tiền khả dụng), đồng */
  margin_vnd: number;
  quote: PaperQuote;
  /** Tài khoản trước và sau lệnh, như thể lệnh khớp hết ở giá tính tiền; null khi lệnh LO thiếu giá */
  impact: PaperImpact | null;
}

/** Lệnh gửi đi kiểm tra: kèm mức quy tắc bán định đặt để server tính giá kích hoạt và lãi lỗ dự kiến */
export interface PaperCheckInput extends PaperOrderInput {
  loss_pct?: number | null;
  profit_pct?: number | null;
}

/** Mức kích hoạt của quy tắc bán định đặt kèm lệnh mua; lãi lỗ đã trừ phí, thuế nếu bán hết ở mức đó */
export interface PaperImpactExit {
  pct: number;
  trigger: number;
  pnl_vnd: number;
  /** % trên tổng tài sản */
  nav_pct: number | null;
}

/** Ảnh hưởng của lệnh lên tài khoản (docs/paper-trading.md#ảnh-hưởng-của-lệnh); giá nghìn đồng, tiền đồng */
export interface PaperImpact {
  price: number;
  nav_vnd: number;
  cash_before: number;
  cash_after: number;
  /** Số cổ phiếu của mã bán được ngay, trước và sau lệnh (không phải tiền) */
  available_before: number;
  available_after: number;
  weight_before: number | null;
  weight_after: number | null;
  avg_cost_before: number | null;
  avg_cost_after: number | null;
  /** Giá hợp lệ thấp nhất bán hết không lỗ sau phí, thuế (chỉ lệnh mua) */
  breakeven: number | null;
  /** Lãi lỗ chốt dự kiến (chỉ lệnh bán) */
  realized_vnd: number | null;
  realized_pct: number | null;
  loss: PaperImpactExit | null;
  profit: PaperImpactExit | null;
}

export interface PaperFill {
  id: number;
  order_id: number;
  symbol: string;
  side: PaperSide;
  quantity: number;
  price: number;
  value: number;
  fee: number;
  tax: number;
  filled_at: string;
  session_date: string;
  available_at: string;
}

export interface PaperLedgerRow {
  at: string;
  kind: "capital" | "buy" | "sell" | "fee" | "tax" | "rights" | "margin_draw" | "margin_repay" | "margin_interest";
  amount: number;
  order_id: number | null;
  fill_id: number | null;
  symbol: string | null;
  side: PaperSide | null;
  quantity: number | null;
  price: number | null;
  /** Giải ngân, trả nợ Margin: mã của khoản nợ (null là nợ chung, vay để trả lãi) */
  margin_symbol?: string | null;
}

export interface PaperHistory {
  account: { id: number; capital: number; created: string };
  /** Sổ cái tiền; dòng mua, bán, phí, thuế kèm mã, chiều, KL, giá của lần khớp; dòng điều chỉnh quyền kèm mã */
  ledger: PaperLedgerRow[];
  fills: PaperFill[];
  realized: { symbol: string; realized_vnd: number; realized_pct: number | null; sold_cost_vnd: number }[];
  realized_total: number;
  realized_total_pct: number | null;
  reasons: PaperReasonStats;
  /** Lãi vay Margin năm (config), cho dòng Lãi vay Margin của sổ cái */
  margin_rate_pct: number;
  /** Số liệu và thương vụ theo kỳ, mã đang chọn (wyckoff/paper/trades.py) */
  review: PaperReview;
  /** Sổ cái dạng sao kê, mới nhất trước: phí, thuế gộp vào dòng mua, bán, kèm số dư sau từng dòng */
  statement: PaperStatementRow[];
  as_of: string;
}

/** Kỳ của tab Lịch sử: 1 tháng, 3 tháng, từ đầu quý, từ lúc mở tài khoản. */
export type PaperHistoryPeriod = "1m" | "3m" | "quarter" | "all";

export interface PaperTradeSale { date: string; at: string; price: number; quantity: number; value: number; fee: number; tax: number; realized: number; reason: string }

/** Một thương vụ: một lệnh mua và các phần đã bán khớp vào nó (FIFO). Tiền bằng đồng, giá bằng nghìn đồng. */
export interface PaperTrade {
  id: number;
  symbol: string;
  status: "open" | "partial" | "closed";
  quantity: number;
  sold_quantity: number;
  buy_date: string;
  buy_at: string;
  buy_price: number;
  buy_value: number;
  buy_fee: number;
  sell_date: string | null;
  sell_price: number | null;
  /** Số phiên từ lúc mua tới lần bán gần nhất (đang giữ thì tới nay) */
  held: number;
  realized_vnd: number | null;
  realized_pct: number | null;
  cost_vnd: number;
  /** Đang giữ: % tạm tính theo giá đóng cửa gần nhất */
  open_pct: number | null;
  /** % so với giá vốn sau từng phiên, từ phiên mua; null khi không so được (xem `path_note`) */
  path: number[] | null;
  path_note: "adjusted" | "no_price" | null;
  high_pct: number | null;
  low_pct: number | null;
  reason: string;
  sells: PaperTradeSale[];
  /** Các khoản của phần đã bán, cộng lại bằng `realized_vnd` */
  money: { buy: number; buy_fee: number; sell: number; sell_fee: number; tax: number; rights: number } | null;
  note: string | null;
}

export interface PaperTradeDetail extends PaperTrade {
  prices: { date: string; close: number }[];
  unit_cost: number;
  after: { sessions: number; pct: number } | null;
}

export interface PaperTradeSide {
  count: number; avg_vnd: number | null; avg_pct: number | null; max_vnd: number | null;
  avg_held: number | null; avg_high_pct: number | null; avg_low_pct: number | null;
}

export interface PaperTradeGroup { label: string; count: number; wins: number; realized_vnd: number; realized_pct: number | null }

export interface PaperReview {
  period: PaperHistoryPeriod;
  symbol: string | null;
  from: string;
  to: string;
  symbols: string[];
  traded: boolean;
  /** Theo giá vốn bình quân, khớp tab Tài sản */
  total: { realized_vnd: number; realized_pct: number | null; gross_vnd: number; fee_vnd: number; tax_vnd: number; sells: number };
  /** Các lần bán của kỳ: tính theo FIFO trừ theo giá vốn bình quân; 0 khi hai cách bằng nhau */
  fifo_gap: number;
  /** Lãi lỗ của phần đã bán trước kỳ trong các thương vụ của kỳ */
  earlier_vnd: number;
  stats: { count: number; min_closed: number; win: PaperTradeSide; loss: PaperTradeSide; payoff: number | null; breakeven_win_pct: number | null; win_pct: number | null };
  cumulative: { date: string; change: number; total: number; symbols: string[] }[];
  trades: PaperTrade[];
  by_reason: PaperTradeGroup[];
  by_hold: PaperTradeGroup[];
}

export interface PaperStatementRow {
  at: string; kind: PaperLedgerRow["kind"]; amount: number; costs: number; balance: number;
  symbol: string | null; quantity: number | null; price: number | null; margin_symbol: string | null;
  /** Lãi vay Margin gộp các ngày liền nhau: ngày đầu và số ngày */
  since: string; days: number;
}

/** Kỳ của tab Tài sản: 7 ngày, 1 tháng, 3 tháng, từ đầu quý, từ lúc mở tài khoản. */
export type PaperAssetPeriod = "7d" | "1m" | "3m" | "quarter" | "all";

/** Một điểm trên biểu đồ tab Tài sản: `pct`, `index_pct` từ đầu kỳ; `drawdown_pct` so với đỉnh trước đó trong kỳ. */
export interface PaperAssetPoint {
  date: string;
  nav: number;
  vnindex: number | null;
  pct: number | null;
  index_pct: number | null;
  drawdown_pct: number;
  index_drawdown_pct: number | null;
}

/** Thay đổi của một phiên; `index_change_pct` null khi VN-Index chưa có nến phiên đó. */
export interface PaperAssetDay {
  date: string;
  nav: number;
  change: number;
  change_pct: number | null;
  index_change_pct: number | null;
}

/** GET /api/paper/assets (#85, tab Tài sản): mọi con số tính ở server (wyckoff/paper/assets.py). */
/** Mức giá chốt của một bên; phần trăm và lãi lỗ do server tính. */
export interface PaperLevel {
  /** Mức kích hoạt đã làm tròn theo bước giá, nghìn đồng */
  trigger: number;
  label: string;
  met: boolean;
  near: boolean;
  /** So với giá vốn, % */
  pct: number | null;
  /** So với giá hiện tại, % */
  gap_pct: number | null;
  /** Lãi lỗ sau phí, thuế nếu bán hết ở mức này */
  pnl_vnd: number;
  pnl_pct: number | null;
}

/** Một mã đang giữ ở tab Danh mục (`/api/paper/portfolio`). `weight_pct` tính trên tổng tài sản trước nợ. */
export interface PaperHolding extends PaperPosition {
  name: string | null;
  exchange: string | null;
  rules: RuleItem[];
  exit_rules: RuleItem[];
  /** Phiên gần nhất đã chấm quy tắc; null khi chưa chấm được */
  rules_as_of: string | null;
  loss: PaperLevel | null;
  profit: PaperLevel | null;
  /** Phiên mua đầu của lần nắm giữ hiện tại; `sessions`: số phiên đã giữ */
  opened: string | null;
  sessions: number | null;
  /** Lúc phần chờ về cuối cùng về tài khoản */
  arrives_at: string | null;
  /** Độ nhạy với VN-Index, 120 phiên gần nhất; null khi chưa đủ dữ liệu */
  beta: number | null;
  /** Đóng cửa tối đa 90 phiên, nghìn đồng; phiên chưa có nến ngày thì điểm cuối là giá đang dùng, `volume` và `up` null.
   *  `up`: đóng cửa không thấp hơn mở cửa (màu cột khối lượng) */
  chart: { date: string; close: number; volume: number | null; up: boolean | null }[];
  marks: PaperAssets["trades"];
}

export interface PaperReviewItem {
  kind: "loss_met" | "profit_met" | "loss_near" | "profit_near" | "unchecked" | "no_loss";
  symbols: string[];
  label: string | null;
  trigger: number | null;
  value: number;
}

export interface PaperPortfolio extends Pick<PaperOverview, "total" | "capital" | "pnl_vnd" | "pnl_pct" | "pending_cash" | "stock_value" | "available_cash" | "locked" | "debt" | "unrealized_vnd" | "unrealized_pct" | "day_pnl_vnd" | "day_pnl_pct" | "day_session" | "as_of" | "live_prices"> {
  cash_pct: number | null;
  /** Cổ phiếu trong tổng tài sản trước nợ, % */
  stock_pct: number | null;
  /** Tổng tài sản ròng cuối từng phiên, tối đa 30 phiên gần nhất */
  nav: { date: string; nav: number }[];
  by_symbol: PaperAssets["allocation"]["by_symbol"];
  review: PaperReviewItem[];
  positions: PaperHolding[];
  /** Tài khoản giải đã đóng: chỉ xem */
  closed: boolean;
  max_rules: number;
  /** Ngưỡng gần đạt, phí mỗi chiều, thuế bán (%), để ghi ở Cách tính và giả định */
  near_pct: number;
  fee_pct: number;
  sell_tax_pct: number;
}

/** Lệnh cần đặt cho một mã ở phần Cân tỷ trọng (`wyckoff/paper/rebalance.py`); % trên tổng tài sản trước nợ */
export interface PaperRebalanceRow {
  symbol: string;
  current_pct: number | null;
  /** null khi chưa đặt tỷ trọng cho mã này */
  target_pct: number | null;
  /** Số cổ phiếu ròng đang nằm trong lệnh chờ khớp (mua dương, bán âm) */
  waiting: number;
  side: PaperSide | null;
  quantity: number;
  /** Giá điền sẵn vào phiếu lệnh, nghìn đồng */
  price: number | null;
  value: number;
  cost: number;
  status: "none" | "small" | "not_arrived" | "no_price" | "order";
  /** Chỉ bán được một phần vì cổ phiếu chưa về hoặc đang nằm trong lệnh bán */
  limited: boolean;
  after_pct: number | null;
}

export interface PaperRebalance {
  rows: PaperRebalanceRow[];
  buy_vnd: number;
  sell_vnd: number;
  cost_vnd: number;
  /** Phần tiền bán trả dư nợ Margin trước khi dùng để mua */
  repay_vnd: number;
  /** Tiền khả dụng hiện có; tiền dự kiến về từ lệnh bán đang chờ khớp (sau phí, thuế) */
  cash_now: number;
  waiting_sell_vnd: number;
  cash_after: number;
  cash_after_pct: number | null;
  orders: number;
  target_sum: number;
  /** Tổng tỷ trọng mục tiêu vượt 100% */
  over: boolean;
  /** false khi phương án vượt quá tiền đang có */
  ok: boolean;
  /** Lệnh mua cần tiền từ lệnh bán */
  wait_sell: boolean;
  saved: Record<string, number>;
  as_of: string;
}

/** Thử kịch bản (`wyckoff/paper/scenario.py`): mỗi nấc VN-Index một dòng, `values` theo thứ tự `symbols` */
export interface PaperScenario {
  symbols: { symbol: string; value: number; beta: number }[];
  missing: string[];
  steps: { shock: number; values: number[]; total: number; total_pct: number | null; nav: number; index_level: number | null }[];
  correlation: { symbols: string[]; matrix: (number | null)[][]; top: { a: string; b: string; value: number } | null };
  held: number;
  effective: number | null;
  as_of: string;
}

export interface PaperAssets {
  period: PaperAssetPeriod;
  from: string;
  to: string;
  /** Mã chỉ số so sánh (VNINDEX); null khi máy chủ chưa có dữ liệu chỉ số */
  index_symbol: string | null;
  /** NAV cuối phiên; điểm đầu là mốc trước kỳ. `vnindex`: NAV đầu kỳ × VN-Index(t) / VN-Index(đầu kỳ) */
  series: PaperAssetPoint[];
  /** Ngày mở tài khoản; `traded`: đã có lệnh khớp nào chưa */
  opened: string;
  traded: boolean;
  /** Lệnh khớp trong kỳ, gộp theo phiên, mã, chiều; giá bình quân (nghìn đồng) */
  trades: { date: string; symbol: string; side: PaperSide; quantity: number; price: number }[];
  /** Số ước lượng là null khi chưa đủ `min_sessions` phiên */
  risk: {
    sessions: number;
    min_sessions: number;
    volatility_pct: number | null;
    index_volatility_pct: number | null;
    beta: number | null;
    up: number;
    up_pct: number | null;
    best: { date: string; pct: number } | null;
    worst: { date: string; pct: number } | null;
  };
  /** Tiền bán, cổ phiếu mua chưa về tài khoản, sớm trước; `cash` null với lệnh mua */
  incoming: { at: string; symbol: string; side: PaperSide; quantity: number; cash: number | null }[];
  kpi: {
    nav: number;
    capital: number;
    change: number;
    change_pct: number | null;
    peak: number;
    peak_date: string;
    max_drawdown_pct: number | null;
    max_drawdown_date: string | null;
    index_change_pct: number | null;
    /** Tài khoản trừ VN-Index từ đầu kỳ tới `index_date` (phiên gần nhất chỉ số có nến), điểm % */
    gap_pct: number | null;
    index_date: string | null;
    /** Phiên mới nhất, không phụ thuộc kỳ */
    day: PaperAssetDay | null;
  };
  allocation: {
    /** Tỷ trọng ba mã lớn nhất trong tổng tài sản */
    top3_pct: number | null;
    /** Biểu đồ tròn theo từng mã: 6 mã lớn nhất, `other`, `cash`; cộng lại bằng `gross` */
    by_symbol: { key: string; label: string; value: number; pct: number | null }[];
    /** Tổng tài sản trước nợ = tổng các lát */
    gross: number;
    debt: number;
    nav: number;
    slices: { key: "stock" | "cash" | "pending" | "locked"; label: string; value: number; pct: number | null }[];
    holdings: { symbol: string; name: string | null; quantity: number; value: number; pct: number | null }[];
  };
  attribution: {
    /** NAV − vốn ban đầu; bằng tổng các dòng `rows` */
    total: number;
    total_pct: number | null;
    rows: { key: "realized" | "unrealized" | "fees" | "interest"; label: string; value: number }[];
    /** Lãi lỗ theo mã (đã chốt + tạm tính, sau phí thuế), lớn trước */
    by_symbol: { symbol: string; realized: number; unrealized: number; total: number; held: boolean }[];
  };
  /** Biến động theo phiên trong kỳ, mới nhất trước */
  daily: PaperAssetDay[];
  as_of: string;
}

/** Nhóm lọc của tab Bảng giá. */
export type PaperBoardGroup = "all" | "vn30" | "vn100" | "hose" | "upcom" | "held" | "list";

/** Danh mục ở thanh Bảng giá (`/api/paper/lists`): `held` là Nắm giữ của hệ thống (khóa), còn lại do người dùng tạo. */
export interface PaperBoardList {
  id: string;
  name: string;
  locked: boolean;
  count: number;
  symbols: string[];
}

export interface PaperBoardLists {
  lists: PaperBoardList[];
  limits: { lists: number; symbols: number; name: number };
}

/** GET /api/paper/board (#85, tab Bảng giá): giá cuối phiên từ cache/, tính ở wyckoff/paper/board.py. */
export interface PaperBoardRow {
  symbol: string;
  name: string | null;
  exchange: string | null;
  /** Phiên của giá khớp; khác `session_day` thì `stale` (mã tạm ngừng, chưa đồng bộ) */
  session: string;
  stale: boolean;
  /** Giá nghìn đồng: khớp (đóng cửa phiên), tham chiếu (đóng cửa phiên trước), trần, sàn */
  /** null: trong phiên mà mã chưa khớp lệnh nào (dòng trực tiếp, chỉ có bước giá) */
  price: number | null;
  ref: number | null;
  floor: number | null;
  ceiling: number | null;
  change: number | null;
  change_pct: number | null;
  volume: number;
  /** Cao, thấp của phiên; null khi trong phiên mã chưa khớp lệnh nào */
  high: number | null;
  low: number | null;
  price_state: PaperPriceState | null;
  high_state: PaperPriceState | null;
  low_state: PaperPriceState | null;
  /** 3 mức giá mua, bán tốt nhất (rỗng khi chưa có Bước giá của phiên này), giá nghìn đồng, KL cổ phiếu */
  bid: PaperBoardLevel[];
  offer: PaperBoardLevel[];
  /** KL lệnh khớp cuối; null khi chỉ có giá cuối phiên trong cache */
  last_qty: number | null;
  /** Nhà đầu tư nước ngoài trong phiên, cổ phiếu */
  foreign: { buy: number | null; sell: number | null; room: number | null } | null;
  /** Dữ liệu trực tiếp trong phiên (chỉ admin) */
  live: boolean;
  held: boolean;
  vn30: boolean;
  /** Tên ngành (config/sectors.yaml); null khi mã chưa phân ngành */
  sector: string | null;
  /** Tổng KL so với trung bình 20 phiên, %; null khi chưa đủ 20 phiên */
  volume_pct: number | null;
  /** Giá trị khớp ước tính (giá × Tổng KL), đồng */
  value: number | null;
  /** Tổng KL chờ mua, chờ bán ở 3 mức giá */
  bid_total: number | null;
  offer_total: number | null;
  /** Nước ngoài mua trừ bán, cổ phiếu */
  foreign_net: number | null;
}

/** Nến ngày của ngăn chi tiết ở Bảng giá (`/api/paper/candles/{mã}`): chỉ phiên đã đóng, giá nghìn đồng. */
export interface PaperCandles {
  symbol: string;
  candles: { t: string; o: number; h: number; l: number; c: number; v: number }[];
}

export interface PaperBoardLevel { price: number; qty: number; state: PaperPriceState | null }

export interface PaperBoard {
  group: PaperBoardGroup;
  /** Mã danh mục khi `group` là `list`. */
  list?: string | null;
  session_day: string | null;
  rows: PaperBoardRow[];
  counts: { held: number };
  as_of: string;
  /** Ngưỡng thanh khoản của nhóm chỉ đồng bộ mã đủ thanh khoản (UPCOM): trung vị giá trị khớp, tỷ đồng mỗi phiên. */
  liquidity?: { groups: PaperBoardGroup[]; min_value_bn: number; sessions: number };
}

/** Một thẻ chỉ số trên tab Bảng giá (`/api/market/indices-intraday`, wyckoff/market_indices.py). */
/** `/api/market/intraday-5d` (wyckoff/market_session.py::multi_day_view): nến `bucket_minutes` phút của VN-Index trong
 *  tối đa `requested` phiên gần nhất, cũ trước; `complete` false khi nguồn thiếu phiên (không tự điền). */
export interface MarketIntraday5D {
  symbol: string;
  bucket_minutes: number;
  requested: number;
  complete: boolean;
  session_status: "live" | "closed";
  as_of: string;
  sessions: { day: string; points: { t: string; open: number; high: number; low: number; close: number; volume: number }[] }[];
}

export interface MarketIndexCard {
  id: "VNINDEX" | "VN30" | "VN100" | "UPCOMINDEX";
  group: PaperBoardGroup;            // nhóm lọc Bảng giá khi bấm tên chỉ số
  ref_index: number | null;          // đóng cửa phiên trước
  current_index: number | null;
  change: number | null;
  change_pct: number | null;
  total_volume: number | null;       // cổ phiếu, theo DNSE
  total_value: number | null;        // đồng, ước tính từ giá cuối phiên các mã trong rổ; null khi khác phiên
  value_estimated: boolean;
  /** Mở, cao, thấp của phiên `points_day` (nến phút REST và luồng realtime); null khi chưa có */
  day_ohlc?: { open: number; high: number; low: number } | null;
  breadth: { advances: number; ceilings: number; unchanged: number; declines: number; floors: number };
  breadth_session: string | null;
  breadth_basket: string;
  session_status: "live" | "closed";
  stale: boolean;
  /** t: "HH:MM" đầu khung `bucket_minutes` phút; `index` là đóng cửa khung (đường điểm vẽ chuỗi này); `open`, `high`,
   *  `low` của khung (nến 5 phút), thiếu ở số đệm cũ */
  points: { t: string; index: number; volume: number; open?: number; high?: number; low?: number }[];
  /** Cao, thấp thật của phiên (= `day_ohlc`) kèm khung 5 phút đầu tiên chạm mức đó; `t` null khi mức đó chỉ có trong số
   *  của sàn (không có nến phút nào chạm tới, ví dụ trước 09:15): không đặt điểm đánh dấu ở giờ đoán */
  extremes?: { high: { value: number; t: string | null }; low: { value: number; t: string | null } } | null;
  /** Phiên của đường điểm; khác `session_day` khi hôm nay chưa có nến (đầu phiên DNSE trễ) và thẻ vẽ phiên liền trước */
  points_day: string;
  previous_session: boolean;
  /** `realtime`: số trong phiên từ kênh `market_index` của WebSocket DNSE (giá trị thật, độ rộng trong phiên); `rest`: nến phút REST (trễ) */
  source: "realtime" | "rest";
  /** Giờ của ảnh chụp `market_index` mới nhất (chỉ khi `source` là `realtime`) */
  updated?: string | null;
}

export interface MarketIndices {
  session_day: string;
  session_status: "live" | "closed";
  bucket_minutes: number;
  as_of: string;
  indices: MarketIndexCard[];
}

/** Nến ngày một chỉ số trên thẻ chế độ Ngày (`/api/market/indices-daily`, wyckoff/market_indices.py). */
export interface MarketIndexDailyCandle {
  date: string;      // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;    // cổ phiếu, theo DNSE
}

export interface MarketIndexDaily {
  session_day: string;
  session_status: "live" | "closed";
  as_of: string;
  indices: { id: MarketIndexCard["id"]; stale: boolean; candles: MarketIndexDailyCandle[] }[];
}

export interface PaperChartData {
  symbol: string;
  bars: { t: string; o: number; h: number; l: number; c: number; v: number }[];
  fills: { session_date: string; side: PaperSide; price: number; quantity: number; filled_at: string }[];
  /** `quantity`: phần còn chờ khớp */
  pending: { id: number; side: PaperSide; kind: PaperKind; price: number; quantity: number }[];
  /** Đường trung bình EMA theo giá đóng cửa, cùng số phần tử với `bars`; phiên đầu chưa đủ dữ liệu là null */
  ema: { period: number; values: (number | null)[] }[];
  avg_cost: number | null;
  quote: PaperQuote | null;
  /** Trần, sàn, tăng, giảm của phiên cuối trong `bars` để tô màu % (`lib/dayTone.ts`) */
  day_state?: BreadthState | null;
}

// ------------------------------------------------------------------ Giải đấu (#86, /api/contests*)

export type ContestStatus = "upcoming" | "running" | "review" | "awarded";

/** Một tài khoản giải trong ô chọn tài khoản của Đầu tư giả lập (`/api/paper/accounts`). */
export interface PaperAccountOption {
  code: string;
  name: string;
  status: ContestStatus;
  closed: boolean;
  /** Phiên đầu của giải; `status` "upcoming" thì nhãn, thanh báo "Sắp diễn ra · Mở từ" dùng ngày này */
  start_day: string;
  end_day: string;
  /** Vốn cấp cho mỗi người, đồng */
  capital: number;
  /** Nhắc thiếu phiên có lệnh khớp; null khi không cần */
  warning?: ContestSessionWarning | null;
  /** monthly: giải tháng (#86), league: giải nhóm (#102) */
  kind?: "monthly" | "league";
}

/** Giải nhóm (#102, docs/private-league.md#api). */
export type LeagueStatus = "upcoming" | "running" | "ended" | "canceled";
export type LeagueFormat = "roi" | "score";
export type LeagueDuration = "week" | "month" | "quarter";

export interface LeagueItem {
  code: string;
  name: string;
  description: string | null;
  status: LeagueStatus;
  /** Biệt danh chủ giải */
  owner: string;
  is_owner: boolean;
  start_day: string;
  end_day: string;
  /** Vốn mỗi người, đồng */
  capital: number;
  format: LeagueFormat;
  /** Tỷ trọng tối đa một mã, % tổng tài sản; null là không giới hạn */
  max_weight_pct: number | null;
  /** Vào muộn được tới hết phiên thứ mấy (0: chỉ trước phiên đầu) */
  late_join_sessions: number;
  max_members: number;
  sessions: number;
  rules_version: number;
  /** Huy hiệu nhóm 0 – 7 (LEAGUE_CRESTS); null ở giải tạo trước khi có huy hiệu */
  crest: number | null;
  /** Số thành viên đang ở giải */
  members: number;
  /** Phiên thứ mấy của giải (0 khi chưa bắt đầu) */
  session_no: number;
  /** Mã mời MML-XXXXXX, chỉ chủ giải */
  invite_code?: string;
  /** Hạng của mình ở phiên đã xếp mới nhất; chỉ có ở danh sách `/api/leagues`, null khi chưa xếp phiên nào */
  my_rank?: number | null;
  /** Số người trên bảng của phiên đó */
  ranked?: number | null;
}

export interface LeagueMember {
  nickname: string;
  owner: boolean;
  you: boolean;
  /** Đã đồng ý luật hiện hành */
  agreed: boolean;
}

export interface LeagueDetail extends LeagueItem {
  agreed: boolean;
  late_join: boolean;
  duration: LeagueDuration;
  member_list: LeagueMember[];
}

export interface LeagueInvite extends LeagueItem {
  joined: boolean;
  can_join: boolean;
  /** Lý do chưa vào được (đã đủ người, qua thời gian vào muộn...); null khi vào được */
  join_issue: string | null;
}

export interface LeagueOptions {
  durations: { value: LeagueDuration; sessions: number }[];
  capitals: number[];
  weights: (number | null)[];
  /** [tối thiểu, tối đa] thành viên */
  members: [number, number];
  name_len: [number, number];
  description_max: number;
  /** Ngày bắt đầu chọn được (ISO), ngày đầu là mặc định */
  start_days: string[];
  /** Theo ngày bắt đầu và thời lượng: ngày kết thúc, ngày cuối còn vào muộn được */
  schedule: Record<string, Record<LeagueDuration, { end: string; late: string }>>;
  /** Lý do đã hết lượt tạo giải; null khi còn tạo được */
  blocked: string | null;
  max_owned: number;
  max_joined: number;
}

export interface LeaguesOverview {
  leagues: LeagueItem[];
  /** Biệt danh đang dùng; null khi chưa đặt */
  nickname: string | null;
  options: LeagueOptions;
}

export interface LeagueInput {
  name: string;
  description?: string | null;
  duration: LeagueDuration;
  start?: string | null;
  capital: number;
  format: LeagueFormat;
  max_weight_pct: number | null;
  late_join: boolean;
  max_members: number;
  crest?: number | null;
  /** Mã giải đã kết thúc: thành viên cũ nhận thông báo mời vào giải mới (#102 bước 5) */
  rematch?: string | null;
}

/** Đường đua giải nhóm (GET /api/leagues/{mã}/race, docs/private-league.md#đường-đua). `s`: số thứ tự phiên từ 1. */
export type LeaguePart = "return" | "risk" | "discipline";
export interface LeagueRacePoint {
  s: number;
  rank: number;
  /** Số bậc tăng (dương) hoặc giảm so với phiên đã xếp trước đó */
  moved: number | null;
  roi_pct: number;
  max_drawdown_pct: number;
  active: number;
  badges: string[];
  /** Hai trường dưới chỉ có ở thể thức Wyckoff và Kỷ luật */
  score?: number | null;
  parts?: Record<LeaguePart, number> | null;
}
/** `gap`: khoảng cách theo điểm (thể thức Kỷ luật) hoặc điểm % ROI (Lợi nhuận) */
export type LeagueNeighbour = RacePerson & { rank: number; gap: number };
export interface LeagueRace {
  format: LeagueFormat;
  sessions: string[];
  public_to: number;
  last: number;
  freeze_from: null;
  runners: (RacePerson & { /** Danh hiệu, khung đang trang bị (mã món ở wyckoff/arcade.py) */ honor: string | null; frame: string | null; points: LeagueRacePoint[] })[];
  /** Các phiên đã xếp hạng */
  frames: { s: number; entrants: number }[];
  mine: {
    s: number;
    roi_pct: number;
    vs_index_pct: number | null;
    above: LeagueNeighbour | null;
    below: LeagueNeighbour | null;
    /** Phần điểm đang kém người đứng trên nhiều nhất */
    lagging: { part: LeaguePart; points: number } | null;
  }[];
  index: { s: number; roi_pct: number }[];
}

/** Tin của bảng tin giải nhóm (#102 bước 4): sinh từ sự kiện, không có mã, giá, khối lượng. */
export interface LeagueFeedItem {
  /** Khóa ổn định của tin, gửi kèm khi thả cảm xúc */
  key: string;
  kind: "join" | "fill" | "rank" | "badge" | "duel";
  /** Tin thách đấu 1v1 Đấu Trường Nến Mù (#103): đường dẫn tới phòng */
  link?: string;
  /** Thời điểm (ISO, giờ Việt Nam) */
  at: string;
  nickname: string;
  /** Tin về chính mình */
  you: boolean;
  text: string;
  reactions: Record<string, { count: number; mine: boolean }>;
  /** Câu chọn sẵn của thành viên, cũ trước */
  replies: { nickname: string; text: string; kind: string; you: boolean }[];
}

export interface LeagueFeed {
  items: LeagueFeedItem[];
  /** Mã cảm xúc -> nhãn */
  reactions: Record<string, string>;
  phrases: { kind: string; text: string }[];
}

/** Tổng kết giải nhóm sau khi giải đóng (#102 bước 5, docs/private-league.md#tổng-kết-giải). Mọi con số do server tính. */
export interface LeagueSummary {
  code: string;
  name: string;
  format: LeagueFormat;
  /** Phiên cuối đã xếp hạng */
  day: string;
  start_day: string;
  end_day: string;
  sessions: number;
  index_roi_pct: number | null;
  rows: { rank: number; nickname: string; you: boolean; roi_pct: number; max_drawdown_pct: number; active_sessions: number;
    score: number | null; badges: string[] }[];
  /** Lô mua đã bán có % lãi cao nhất (FIFO); mã chỉ có khi người đó bật cho nhóm xem danh mục hoặc là chính mình */
  best_trade: { nickname: string; you: boolean; pct: number; sessions_held: number; reason: string; symbol: string | null } | null;
  /** Bài học của nhóm, không nêu tên; `enough` false khi chưa đủ dữ liệu để so sánh */
  lessons: { key: string; enough: boolean; text: string }[];
  /** Danh mục cuối giải của người tự bật: mã và tỷ trọng % tổng tài sản, không khối lượng hay giá vốn */
  portfolios: { nickname: string; you: boolean; rank: number; items: { symbol: string; weight_pct: number | null }[]; cash_pct: number }[];
  show_portfolio: boolean;
  shares: ShareCardOwn[];
}

/** Dòng của chính mình ở phiên mới nhất đã xếp. `top_pct` chỉ có khi giải từ 50 người trở lên. */
export interface ContestMine {
  /** null khi bảng đang đóng băng mà chưa có hạng ở phiên trước đóng băng */
  rank: number | null;
  entrants: number;
  roi_pct: number;
  max_drawdown_pct: number;
  active_sessions: number;
  top_pct: number | null;
  /** Bảng đang đóng băng (#86 bước 7c): hạng, phân vị là của phiên trước đóng băng; ROI vẫn của phiên mới nhất */
  rank_frozen: boolean;
}

/** Lễ trao giải (#86 bước 7c, docs/contests.md#lịch-lễ) */
export type CeremonyStatus = "scheduled" | "live" | "ended" | "canceled";
export type CeremonyPalette = "tim-hong" | "do-vang" | "xanh";

export interface Ceremony {
  code: string;
  name: string;
  status: CeremonyStatus;
  status_label: string;
  starts_at: string;
  ends_at: string;
  remind_at: string;
  palette: CeremonyPalette;
  palette_label: string;
  title: string;
  subtitle: string;
  /** Người sẽ được nhắc: bấm Nhắc tôi và người thắng */
  rsvp_count: number;
  rsvp: boolean;
  winner: boolean;
  /** Admin đang tạm dừng kịch bản (#86 bước 7d) */
  paused: boolean;
  /** Độ dài kịch bản (giây, tối đa 10 phút), theo số người nhận giải */
  duration_s: number;
  /** Tên file nhạc admin chọn; rỗng: không có nhạc đó */
  music: CeremonyMusic;
}

export interface CeremonyMusic { bg: string; award: string }

// Hội trường lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường): kịch bản do server tính
/** Câu thuyết minh: `t` giây kể từ đầu đoạn; `audio` là mã file giọng đọc, null khi chưa dựng (chỉ hiện chữ) */
export interface HostLine { t: number; text: string; voice: "host" | "guest"; audio: string | null }
/** Huy chương: cúp cho Hạng 1, bạc, đồng, Vinh danh cho các giải còn lại */
export type MedalKind = "cup" | "silver" | "bronze" | "honor";

export interface ShowIntro { title: string; subtitle: string; host: HostLine[] }
export interface ShowWinner {
  label: string;
  medal: MedalKind;
  nickname: string;
  /** Mã ghế: trùng `HallSeat.id` khi người thắng đang ngồi trong hội trường */
  seat: string;
  avatar: Avatar | null;
  /** Đang mặc Áo Dài Trao Giải (đổi ở Sảnh Gieo Hạt) */
  gown?: boolean;
  roi_pct: number | null;
  prize: string;
}
export interface ShowPrize extends ShowWinner {
  /** Giải cao nhất (hạng 1) */
  top: boolean;
  /** Giây công bố (không nhạc) trước khi người thắng lên nhận giải */
  announce_s: number;
  host: HostLine[];
}
/** Phần phát biểu của 3 hạng đầu: `text` null khi không có lời đã duyệt (người dẫn nói thay) */
export interface ShowSpeech { label: string; medal: MedalKind; nickname: string; seat: string; avatar: Avatar | null; gown?: boolean; text: string | null; host: HostLine[] }
/** Các giải thấp gộp chung một đoạn khi lễ sẽ quá 10 phút */
export interface ShowGroup { rows: ShowWinner[]; announce_s: number; host: HostLine[] }
export interface ShowBoard { rows: { rank: number; nickname: string; roi_pct: number }[]; entrants: number; host: HostLine[] }
export interface ShowOutro { host: HostLine[] }

interface SegBase { i: number; at: number; dur: number }
/** `data` null: đoạn chưa tới, server chưa gửi nội dung (không lộ người thắng) */
export type ShowSegment =
  | (SegBase & { kind: "intro"; data: ShowIntro | null })
  | (SegBase & { kind: "group"; data: ShowGroup | null })
  | (SegBase & { kind: "prize"; data: ShowPrize | null })
  | (SegBase & { kind: "speech"; data: ShowSpeech | null })
  | (SegBase & { kind: "board"; data: ShowBoard | null })
  | (SegBase & { kind: "outro"; data: ShowOutro | null });

export interface CeremonyShow {
  timeline: ShowSegment[];
  /** Giây kịch bản đã chạy lúc server trả lời */
  elapsed_s: number;
  paused: boolean;
  duration_s: number;
  /** Lễ đã kết thúc: đủ nội dung để xem lại */
  replay: boolean;
  music: CeremonyMusic;
}

export type CeremonyReaction = "clap" | "heart" | "party" | "wow" | "laugh" | "fire";

export interface HallSeat {
  id: string;
  nickname: string;
  avatar: Avatar | null;
  gown?: boolean;
  clap_ms: number | null;
  /** Icon cảm xúc vừa gửi và cách đây bao lâu (ms); null khi đã quá 4 giây */
  reaction: CeremonyReaction | null;
  reaction_ms: number | null;
  you: boolean;
}
export interface Hall { present: number; seats: HallSeat[]; others: number; claps: number; you_present: boolean }

export type SpeechStatus = "pending" | "approved" | "hidden";
/** Lời phát biểu của mình (3 hạng đầu), viết trước giờ lễ, admin duyệt */
export interface CeremonySpeech { label: string; text: string; status: SpeechStatus | null; updated: string | null; max: number }

export interface CeremonyState { ceremony: Ceremony | null; show: CeremonyShow | null; hall: Hall | null }

/** Bảng xếp hạng đang đóng băng: từ phiên `from_day`, bảng công khai hiện phiên `as_of` (null là chưa có) */
export interface ContestFrozen { from_day: string; as_of: string | null }

export interface ContestInfo {
  code: string;
  name: string;
  open_day: string;
  start_day: string;
  end_day: string;
  capital: number;
  status: ContestStatus;
  status_label: string;
  registration_open: boolean;
  sessions: number;
  sessions_done: number;
  entrants: number;
  joined: boolean;
  left: boolean;
}

export interface ContestPrize { label: string; plan: string; days: number }
export interface ContestProfile { id: number; nickname: string; hidden: boolean; display: string }

/** Người đã ghi danh giải Sắp mở: tên công khai, màu nhân vật (null là chưa tạo, giao diện dùng nhân vật mặc định) */
export interface ContestRosterItem { nickname: string; you: boolean; avatar: Pick<Avatar, "skin" | "hair" | "cloth"> | null }

/** Bảng rút gọn của giải Đang diễn ra ở trang /giai-dau: top 10 và dòng của mình, cùng quy tắc đóng băng với trang chi tiết */
export interface ContestBoardPreview {
  rows: ContestRow[];
  me: ContestDetail["me"];
  as_of: string | null;
  frozen: ContestFrozen | null;
}

/** Giải đã qua, bảng đã công khai: quán quân (người nhận giải Hạng 1, null khi chưa có) và ROI cao nhất của phiên cuối */
export interface ContestChampion { nickname: string | null; roi_pct: number | null; top_nickname: string; top_roi_pct: number }

export interface ContestOverviewItem extends ContestInfo {
  me: ContestMine | null;
  /** Chỉ giải Sắp mở */
  roster?: ContestRosterItem[];
  /** Chỉ giải Đang diễn ra */
  board?: ContestBoardPreview;
  /** Chỉ giải đã qua; null khi đang đóng băng hoặc chưa xếp phiên cuối */
  champion?: ContestChampion | null;
  /** Chỉ giải Đang diễn ra; null khi không cần nhắc */
  warning?: ContestSessionWarning | null;
  /** Chỉ giải đã qua: lễ trao giải đã kết thúc (không hủy) nên xem lại được */
  ceremony_replay?: boolean;
}

/** Nhắc thiếu phiên có lệnh khớp (`ContestStore.session_warning`): chỉ có khi giải Đang diễn ra còn không quá 5 phiên mà
 *  người tham gia chưa đủ số phiên tối thiểu */
export interface ContestSessionWarning {
  /** Số phiên có lệnh khớp tới phiên mới nhất đã xếp hạng */
  active_sessions: number;
  required: number;
  /** Phiên còn đặt lệnh được, tính cả hôm nay nếu chưa qua 15:00 */
  sessions_left: number;
  /** Có lệnh khớp ở mọi phiên còn lại thì còn kịp đủ không */
  reachable: boolean;
}

export interface ContestsOverview {
  contests: ContestOverviewItem[];
  /** Hiện mục menu Giải đấu */
  menu: boolean;
  profile: ContestProfile | null;
  /** Nhân vật ở lễ trao giải (#86 bước 7b); null là chưa tạo */
  avatar: Avatar | null;
  /** Lễ sắp hoặc đang diễn ra (#86 bước 7c), sớm nhất trước */
  ceremonies: Ceremony[];
  prizes: ContestPrize[];
  min_active_sessions: number;
  /** Số của thể lệ: vốn tài khoản giải (đồng), hết phiên thứ mấy còn vào muộn được, số phiên cuối đóng băng bảng (0: tắt) */
  capital_vnd: number;
  late_join_sessions: number;
  freeze_sessions: number;
  rules_version: number;
}

/** Một dòng bảng xếp hạng: không có tổng tài sản, mã, lệnh */
/** Giải thưởng theo dòng: người thắng đã ghi (bảng phiên cuối đã công khai) hoặc dự kiến (`projected`) theo số phiên có
 *  lệnh, giải đôn xuống người kế tiếp khi người xếp trên chưa đủ điều kiện */
export interface ContestRowPrize {
  kind: "rank" | "stable";
  /** "Hạng 1", "Hạng 2"... theo thứ tự nhận giải, hoặc "Giải Ổn định" */
  label: string;
  plan: string;
  days: number;
  medal: MedalKind;
  projected: boolean;
}

export interface ContestRow {
  rank: number;
  nickname: string;
  roi_pct: number;
  active_sessions: number;
  eligible_sessions: boolean;
  top_pct: number | null;
  prize?: ContestRowPrize | null;
  /** Màu nhân vật; null là chưa tạo */
  avatar?: Pick<Avatar, "skin" | "hair" | "cloth"> | null;
}

export interface ContestDetail extends ContestInfo {
  /** Phiên của bảng công khai: phiên mới nhất đã xếp, hoặc phiên cuối trước đóng băng */
  as_of: string | null;
  frozen: ContestFrozen | null;
  ceremony: Ceremony | null;
  rows: ContestRow[];
  /** Đóng băng: `rank`, `top_pct` của phiên trước đóng băng (null nếu chưa có), ROI của phiên mới nhất */
  me: (Omit<ContestRow, "rank"> & { rank: number | null; max_drawdown_pct: number; you: true; rank_frozen: boolean }) | null;
  /** `rank` null ở các phiên đang đóng băng */
  history: { day: string; roi_pct: number; max_drawdown_pct: number; rank: number | null }[];
  prizes: ContestPrize[];
  min_active_sessions: number;
  profile: ContestProfile | null;
  rules_version: number;
  /** Thẻ chia sẻ chưa thu hồi của mình (#86 bước 6), mới nhất trước */
  shares: ShareCardOwn[];
}

/** Thẻ chia sẻ công khai (#86 bước 6): số liệu chụp lúc tạo, không có mã, số lượng, giá vốn, tổng tài sản */
export interface ShareCard {
  token: string;
  nickname: string;
  contest: string;
  day: string;
  roi_pct: number;
  rank: number;
  entrants: number;
  /** Chỉ có khi giải có từ 50 người */
  top_pct: number | null;
  sessions: number;
  created: string;
  /** Huy chương nhận ở giải này (chỉ ở trang công khai, tính lúc xem); null khi không nhận giải */
  medal?: MedalKind | null;
  /** monthly: giải tháng (#86); league: giải nhóm (#102) */
  kind?: "monthly" | "league";
  /** Nền thẻ chủ thẻ đang trang bị (mã món ở wyckoff/arcade.py); null là nền mặc định */
  background?: string | null;
}

/** Thẻ của chính mình: thêm lượt mở link và lượt đăng ký từ link */
export interface ShareCardOwn extends ShareCard { views: number; signups: number }

/** Đường đua của giải tháng (GET /api/contests/{mã}/race, docs/contests.md#đường-đua). `s`: số thứ tự phiên từ 1. Dữ liệu
 *  của người khác chỉ tới phiên `public_to`; khi bảng đóng băng, `mine` và `index` đi tiếp tới phiên `last`. */
export interface RacePerson {
  nickname: string;
  avatar: Pick<Avatar, "skin" | "hair" | "cloth"> | null;
  you: boolean;
  /** Vị trí trong `runners`; null khi người này ngoài top bảng nên không có đường */
  runner: number | null;
}
export interface RacePoint { s: number; roi_pct: number; rank: number; active: number }
export interface RaceRunner extends RacePerson { points: RacePoint[] }
export type RaceNeighbour = RacePerson & { rank: number; gap_pct: number };
export interface RaceMine {
  s: number;
  roi_pct: number;
  max_drawdown_pct: number;
  active: number;
  /** null ở các phiên đang đóng băng */
  rank: number | null;
  /** Số bậc tăng (dương) hoặc giảm so với phiên đã xếp trước đó */
  moved: number | null;
  above: RaceNeighbour | null;
  below: RaceNeighbour | null;
  vs_index_pct: number | null;
}
export type RaceEvent = RacePerson & ({ kind: "lead"; from: string; from_you: boolean } | { kind: "climb"; places: number; rank: number });
export interface RaceHist { from_pct: number; step_pct: number; bins: number[]; mine: number | null }
export interface RaceFrame {
  s: number;
  jerseys: {
    lead: (RacePerson & { roi_pct: number }) | null;
    /** `max_drawdown_pct` chỉ có khi mình giữ áo: thể lệ không cho hiện sụt giảm của người khác */
    steady: (RacePerson & { roi_pct: number; max_drawdown_pct?: number }) | null;
    climb: (RacePerson & { places: number }) | null;
  };
  events: RaceEvent[];
  /** null khi giải có dưới 10 người */
  hist: RaceHist | null;
  in_profit: number;
  entrants: number;
}
export interface ContestRace {
  sessions: string[];
  public_to: number;
  last: number;
  runners: RaceRunner[];
  frames: RaceFrame[];
  mine: RaceMine[];
  index: { s: number; roi_pct: number }[];
  min_active_sessions: number;
  climb_window: number;
  /** Phiên đầu của khoảng đóng băng; null khi bảng đã công bố */
  freeze_from: number | null;
}

export interface ContestRules { title: string; version: number; updated: string; body: string }

// Trao thưởng giải đấu phía admin (#86 bước 7a, docs/contests.md#giải-thưởng)
export interface AdminContest extends Omit<ContestInfo, "joined" | "left"> {
  closed: boolean;
  /** Số người thắng đã ghi lúc kết thúc giải, số đã cộng gói */
  winners: number;
  granted: number;
}

export interface AdminContestPrize {
  label: string;
  kind: "rank" | "stable";
  plan_id: string;
  plan_name: string;
  days: number;
  granted_at: string | null;
  notified_at: string | null;
}

export interface AdminContestRow {
  rank: number;
  login: string;
  nickname: string;
  roi_pct: number;
  max_drawdown_pct: number;
  active_sessions: number;
  disqualified: string | null;
  /** Lý do không nhận giải (chưa đủ phiên, bị loại, tài khoản); null là đủ điều kiện */
  issue: string | null;
  prize: AdminContestPrize | null;
}

export interface AdminContestReview extends Omit<ContestInfo, "joined" | "left"> {
  closed: boolean;
  final_ranked: boolean;
  min_active_sessions: number;
  prizes_table: ContestPrize[];
  rows: AdminContestRow[];
  can_award: boolean;
  award_blocker: string | null;
  /** Lịch lễ (#86 bước 7c); `reminded`: số lời nhắc đã gửi theo giờ hiện tại */
  ceremony: (Ceremony & { reminded: number }) | null;
  frozen: ContestFrozen | null;
  board_revealed_at: string | null;
  palettes: { id: CeremonyPalette; label: string }[];
  /** File nhạc có trong thư mục nhạc của lễ trên server */
  music_files: string[];
  speeches: AdminCeremonySpeech[];
}

export interface AdminCeremonySpeech {
  login: string;
  nickname: string | null;
  label: string | null;
  text: string;
  status: SpeechStatus;
  updated: string;
  reviewed_at: string | null;
}

export interface AdminContestOrders {
  login: string;
  orders: { id: number; placed_at: string; session_date: string; symbol: string; side: PaperSide; kind: PaperKind;
    price: number | null; quantity: number; filled: number; status: PaperOrderStatus; reason: string | null }[];
  fills: { session_date: string; symbol: string; side: PaperSide; quantity: number; price: number; value: number }[];
  limit: number;
}

/** `/api/stocks/{mã}/summary` (tab Thông tin): giá nghìn đồng, tiền đồng, % đã nhân 100; thiếu số liệu thì null. */
export interface StockSummary {
  symbol: string;
  name: string | null;
  exchange: string | null;
  industry: string | null;
  shares: number | null;
  market_cap: number | null;
  eps_ttm: number | null;
  eps_period: string | null;
  pe: number | null;
  fundamentals_updated: string | null;
  price: number;
  as_of: string;
  /** Giá đóng cửa phiên trước (nghìn đồng), null khi mới có một nến */
  prev_close: number | null;
  /** Khối lượng phiên cuối (cổ phiếu) và giá trị ước tính = khối lượng × giá đóng cửa (đồng) */
  last_volume: number;
  last_value: number;
  low_52w: number;
  high_52w: number;
  avg_vol_20d: number | null;
  /** ATR 14 phiên, nghìn đồng */
  atr: number | null;
  atr_pct: number | null;
  perf_1m: number | null;
  perf_3m: number | null;
  /** Tỷ lệ Margin của Đầu tư giả lập (% giá trị lệnh được vay); 0 = mã không được cấp margin */
  margin_ratio_pct: number;
  /** Room ngoại còn lại (cổ phiếu) và so với cổ phiếu lưu hành (%) theo ảnh chụp Bước giá gần nhất; null khi chưa có */
  foreign_room: number | null;
  foreign_room_pct: number | null;
  foreign_room_day: string | null;
  /** Tab Tổng quan của Phân tích cơ bản: giá đóng cửa so với phiên trước (nghìn đồng, %), null khi mới có một nến */
  change: number | null;
  change_pct: number | null;
  /** Trần, sàn, tăng, giảm của phiên để tô màu % (`lib/dayTone.ts`) */
  day_state?: BreadthState | null;
  /** Vốn chủ công ty mẹ kỳ báo cáo gần nhất chia cổ phiếu lưu hành (đồng) và P/B; null khi chưa có báo cáo hoặc vốn chủ âm */
  book_value_per_share: number | null;
  pb: number | null;
}

// ------------------------------------------------------------------ Mở tài khoản thật qua link giới thiệu (#87, /api/partners)

/** Công ty chứng khoán đối tác đang bật. Không có link: nút mở `/api/partners/go/<code>`, server chuyển hướng. */
export interface Partner {
  code: string;
  /** Tên ngắn, một dòng */
  name: string;
  /** Tên đầy đủ (tooltip), rỗng khi config không ghi */
  legal_name: string;
  description: string;
  /** Màu ô biểu tượng theo thương hiệu (#RRGGBB hoặc #RRGGBBAA) từ config/partners.yaml; null thì dùng token mặc định */
  brand: { bg?: string; fg?: string; border?: string } | null;
  /** Ứng dụng đồng bộ được danh mục từ CTCK này (hiện chỉ DNSE, #19) */
  syncs: boolean;
}

export interface PartnersInfo {
  /** Xếp theo tên; rỗng khi admin tắt link giới thiệu */
  partners: Partner[];
  /** Đã kết nối DNSE: không hiện lời mời mở tài khoản */
  connected: boolean;
  /** Chỉ admin: hiện phần kết nối, đồng bộ danh mục DNSE (người dùng khác chờ đối tác có OAuth) */
  can_connect: boolean;
  /** Đã dùng Đầu tư giả lập đều đặn (đủ ngày mở trang và có lệnh khớp, config `referral.eligibility`) hoặc là admin; false thì ẩn mọi lời mời */
  eligible: boolean;
  /** Banner trên trang Đầu tư giả lập: đủ 20 lệnh khớp ở tài khoản tập luyện, chưa đóng trong 30 ngày */
  banner: boolean;
}

// Hành trình đầu tư (#95, docs/journey.md) ----------------------------------------

export type JourneyStatus = "done" | "current" | "locked";

export interface JourneyMission {
  id: string;
  title: string;
  target: number;
  /** Đã làm được, chặn ở `target` */
  count: number;
  done: boolean;
  /** Trang của tính năng để làm nhiệm vụ */
  href: string;
  action: string;
  /** Một câu vì sao nên làm */
  why: string;
}

export interface JourneyStage {
  id: string;
  number: number;
  title: string;
  goal: string;
  /** Phần thưởng của chặng, đã gồm thưởng giữa đường nhận cùng lúc (`bonus_gems`) */
  xp: number;
  gems: number;
  bonus_gems: number;
  status: JourneyStatus;
  claimed: boolean;
  /** Đã xong mọi nhiệm vụ, chưa bấm Nhận thưởng */
  claimable: boolean;
  claimed_at: string | null;
  done_count: number;
  missions: JourneyMission[];
}

/** Thưởng giữa đường: nhận cùng chặng `after`. Chỉ nhận riêng khi chặng đó đã nhận trước 23/12/2026. */
export interface JourneyChest {
  id: string;
  title: string;
  after: string;
  xp: number;
  gems: number;
  status: "done" | "locked";
  claimed: boolean;
  claimable: boolean;
  claimed_at: string | null;
}

/** Lịch Nhịp học: `counts[i]` là số hoạt động học của ngày thứ i kể từ `start` (thứ Hai), phần tử cuối là hôm nay */
export interface JourneyRhythm {
  start: string;
  counts: number[];
  active_days: number;
  best_streak: number;
}

export interface Journey {
  /** Sao kinh nghiệm và Ngọc đã nhận (chỉ hiển thị, không đổi ra gói hay tiền) */
  xp: number;
  gems: number;
  xp_total: number;
  gems_total: number;
  /** Chuỗi ngày học liên tục (học xong bài hoặc làm quiz), tính tới hôm nay hoặc hôm qua */
  streak: number;
  rhythm: JourneyRhythm;
  stages: JourneyStage[];
  chests: JourneyChest[];
}

// ------------------------------------------------------------------ báo cáo tài chính (trang Phân tích cơ bản, docs/financials.md)
// Tiền bằng đồng (số nguyên), tỷ lệ % hai chữ số thập phân; mọi con số do `wyckoff/financials.py::financial_view` tính.

export type FinancialMode = "quarter" | "year";
export interface FinancialPeriod { period: string; label: string }
/** Một bước của thác lợi nhuận hay cầu dòng tiền: `total` là mốc (cột từ 0), `step` là phần cộng trừ. */
export interface FinancialStep { key: string; label: string; value: number; kind: "total" | "step"; per100?: number }
export interface FinancialPart { key: string; label: string; value: number; pct: number | null }
export interface IncomePoint {
  period: string; label: string; revenue: number | null; gross_profit: number | null; net_profit: number | null;
  gross_margin: number | null; net_margin: number | null; revenue_yoy: number | null; profit_yoy: number | null;
}
export interface BalancePoint {
  period: string; label: string; total_assets: number | null; liabilities: number | null; equity: number | null;
  liabilities_to_equity: number | null; current_ratio: number | null;
  /** Tài sản ngắn hạn, nợ ngắn hạn (đồng) cho biểu đồ khả năng trả nợ ngắn hạn */
  short_assets?: number | null; short_liabilities?: number | null;
}
export interface BalanceChange { key: string; label: string; value: number; base: number; change: number }
export interface CashPoint {
  period: string; label: string; net_profit: number | null; operating: number | null; investing: number | null;
  financing: number | null; after_investing: number | null;
  /** Tiền kinh doanh / lợi nhuận sau thuế, cùng 12 tháng tới hết kỳ (lợi nhuận không dương thì null) */
  cfo_to_profit_ttm?: number | null;
}
export interface FinancialSignal {
  key: string; label: string; status: "flag" | "ok" | "na"; rule: string; lesson: string;
  /** Tên bài học của `lesson`; dấu hiệu nói gì; mục cần đọc thêm ở thuyết minh báo cáo tài chính (mở rộng dòng) */
  lesson_label?: string; meaning?: string; check?: string;
  metrics: { label: string; value: number | null; unit: "change" | "pct" | "times" | "vnd" }[];
}
export interface StatementRow {
  id: string; name: string; level: number; values: (number | null)[];
  /** Thứ tự trong nhóm dòng chính hiện sẵn (null: dòng chi tiết); `short` tên ngắn; `total` dòng tổng in đậm */
  core: number | null; short: string; total: boolean;
  /** % doanh thu hoặc % tổng tài sản; % so cùng kỳ (theo độ lớn); cộng 12 tháng (chỉ lưu chuyển tiền tệ, chế độ quý) */
  pct?: (number | null)[]; yoy?: (number | null)[]; ttm?: (number | null)[];
}

/** Bốn tab báo cáo theo từng kỳ (wyckoff/fin_periods.py): câu chữ và số do server soạn, tiền bằng đồng. */
export interface ReportFact { value: string; text: string; change: number | null; after: string }
export interface ReportCaption { title: string; text: string }
export interface ReportFlow { key: string; label: string; value: number }
export interface ReportPart { key: string; label: string; short: string; value: number; pct: number | null; change: number | null; near: boolean }
export interface IncomeDetail {
  title: string; lead: string; facts: ReportFact[]; revenue: number; net_profit: number; mix_title: string;
  /** Nơi 100 đồng doanh thu đi tới, dòng cuối `net` là phần giữ lại; `value` âm là khoản thu thêm */
  costs: { key: string; label: string; short: string; value: number; per100: number; per100_ago: number | null; change: number | null }[];
  /** Thu ngoài bán hàng (tài chính, khác) khi lớn hơn chi */
  extra_income: number;
  bridge: { base: number; base_label: string; now: number; delta: number; steps: ReportFlow[]; up: number; down: number } | null;
  captions: ReportCaption[];
}
export interface BalanceDetail {
  title: string; lead: string; facts: ReportFact[]; total: number; liabilities: number; equity: number;
  short_assets: number | null; short_liabilities: number | null; working_capital: number | null;
  assets: ReportPart[]; sources: ReportPart[];
  coverage: {
    title: string; enough: string | null; debt: number; current_ratio_ago: number | null;
    steps: { key: string; label: string; value: number; ratio: number; covered: boolean; left: number }[];
  } | null;
  funds: { title: string; total: number; sources: ReportFlow[]; uses: ReportFlow[] } | null;
  captions: ReportCaption[];
}
export interface CashWindow {
  begin: number; end: number; net_profit: number | null; other: number;
  flows: ReportFlow[]; inflows: ReportFlow[]; outflows: ReportFlow[]; captions: ReportCaption[];
}
export interface CashDetail { title: string; lead: string; facts: ReportFact[]; year: CashWindow | null; single: CashWindow | null }
export interface FinancialDetail {
  periods: { period: string; label: string; base_label: string; income: IncomeDetail | null; balance: BalanceDetail | null; cash: CashDetail | null }[];
  margins: { period: string; label: string; title: string; gross: number | null; operating: number | null; net: number | null }[];
  cash_series: {
    rows: { period: string; label: string; net_profit: number | null; operating: number | null; investing: number | null; financing: number | null }[];
    profit_title: string; flows_title: string;
  };
  signals: {
    key: string; label: string; rule: string; lesson: string; lesson_label: string; meaning: string; check: string;
    cells: { period: string; status: "flag" | "ok" | "na"; metrics: FinancialSignal["metrics"]; streak: number }[];
  }[];
  ratios: {
    key: string; group: string; label: string; unit: "pct" | "times" | "days"; note: string; lesson: string; reference: number | null;
    values: (number | null)[]; changes: (number | null)[]; positions: (number | null)[];
  }[];
}
export interface FinancialOverview {
  period: string; label: string;
  revenue_ttm: number | null; revenue_ttm_yoy: number | null;
  profit_ttm: number | null; profit_ttm_yoy: number | null;
  gross_margin_ttm: number | null; gross_margin_ttm_year_ago: number | null; net_margin_ttm: number | null;
  roe: number | null; roa: number | null;
  liabilities_to_equity: number | null; current_ratio: number | null;
  /** Nhãn các dấu hiệu cần đọc kỹ đang bật (tab Sức khỏe) */
  flagged: string[];
  /** Mỗi kỳ: doanh thu, biên gộp riêng của kỳ, ROE như tab Sức khỏe, nợ trên vốn chủ */
  spark: { period: string; revenue: number | null; gross_margin: number | null; roe: number | null; liabilities_to_equity: number | null }[];
}

/** Bản đọc nhanh của tab Tổng quan (wyckoff/fin_brief.py): câu chữ và số do server soạn theo mẫu từ báo cáo quý. */
export interface RoeFactors { roe: number; net_margin: number; turnover: number; leverage: number }
export interface FinancialBrief {
  period: string; label: string;
  story: { title: string; lead: string; facts: { key: string; value: string; text: string; lesson: string }[] };
  /** ROE = biên ròng × vòng quay tài sản × đòn bẩy; null khi thiếu vốn chủ, tài sản */
  dupont: { title: string; now: RoeFactors; year_ago: RoeFactors | null } | null;
  quality: {
    title: string; net_profit: number | null; cfo: number | null; after_investing: number | null;
    receivable_days: number | null; receivable_days_year_ago: number | null;
    inventory_days: number | null; inventory_days_year_ago: number | null;
  };
}

/** Định giá ngược (wyckoff/implied_growth.py): `grid[số năm][mức lãi][P/E bán]` là % lợi nhuận phải tăng mỗi năm. */
export type ImpliedGrowth = { available: false; reason: "missing" | "loss" } | {
  available: true; price: number; as_of: string; eps_ttm: number; eps_period: string | null; pe: number;
  /** Lợi nhuận 12 tháng qua so với năm trước, %; null khi năm trước lỗ hoặc thiếu số */
  past_growth: number | null;
  returns: number[]; pes: number[]; years: number[]; grid: Record<string, number[][]>;
  defaults: { ret: number; pe: number; years: number }; table_returns: number[]; table_pes: number[];
};

/** Luận điểm của bạn (wyckoff/theses.py), dữ liệu riêng theo tài khoản. */
export interface ThesisCondition { metric: string; op: "gte" | "lte"; value: number }
export interface Thesis { note: string; conditions: ThesisCondition[]; saved: string }
export interface ThesisMetric { key: string; label: string; unit: "%" | "lần"; value: number | null }
export interface ThesisView {
  period: string | null; label: string | null; metrics: ThesisMetric[]; max_conditions: number; max_note: number; thesis: Thesis | null;
}

export interface Financials {
  available: boolean;
  symbol?: string; template?: string; taxonomy?: string; fetched_at?: string; mode?: FinancialMode;
  /** Mẫu doanh nghiệp thường (DN); ngân hàng, chứng khoán, bảo hiểm chưa dựng hình */
  supported?: boolean;
  periods?: FinancialPeriod[];
  income?: {
    period: string | null; label: string | null; waterfall: FinancialStep[]; series: IncomePoint[];
    /** Kỳ gần nhất so với cùng kỳ năm trước; tiền bằng đồng */
    kpis: {
      revenue: number | null; revenue_year_ago: number | null; revenue_yoy: number | null;
      net_profit: number | null; net_profit_year_ago: number | null; profit_yoy: number | null;
      gross_margin: number | null; gross_margin_year_ago: number | null; net_margin: number | null; net_margin_year_ago: number | null;
    };
    /** Cơ cấu chi phí sau lợi nhuận gộp của kỳ gần nhất (bán hàng, quản lý, chi phí tài chính, thuế TNDN): đồng (số dương)
     *  và % doanh thu thuần; khoản hoàn nhập bị bỏ; null khi thiếu doanh thu hoặc không có khoản nào */
    costs?: {
      period: string; label: string; total: number; total_pct_revenue: number | null;
      parts: { key: "selling" | "admin" | "financial" | "tax"; label: string; value: number; pct_revenue: number | null }[];
    } | null;
    /** Nhận xét nhanh: một câu mô tả theo mẫu do server soạn, kèm mã bài khóa Phân tích cơ bản (`2-2`); null khi thiếu số */
    insight: { text: string; lesson: string; lesson_label: string } | null;
  };
  balance?: {
    period: string | null; label: string | null; total: number | null; assets: FinancialPart[]; sources: FinancialPart[];
    series: BalancePoint[]; history: { period: string; label: string; assets: FinancialPart[]; sources: FinancialPart[] }[];
    /** Kỳ gần nhất: so cùng kỳ năm trước (%) và nhãn mô tả mức theo mốc tham khảo chung (không đánh giá tốt xấu) */
    kpis?: {
      total_assets: number | null; total_assets_year_ago: number | null; total_assets_yoy: number | null;
      equity: number | null; equity_year_ago: number | null; equity_yoy: number | null;
      liabilities_to_equity: number | null; current_ratio: number | null;
      leverage: { level: "low" | "mid" | "high"; text: string } | null;
      liquidity: { level: "covered" | "short"; text: string } | null;
    };
    /** Từng khoản tài sản, nguồn vốn kỳ gần nhất so với cùng kỳ năm trước (đồng); null khi thiếu kỳ cùng kỳ */
    changes?: {
      period: string; label: string; base_period: string; base_label: string; total_change: number;
      assets: BalanceChange[]; sources: BalanceChange[];
    } | null;
    /** Nhận xét nhanh: câu theo mẫu do server soạn (tổng tài sản, khoản đổi nhiều nhất, nợ, thanh toán), kèm bài chương 3 */
    insight?: { text: string; lesson: string; lesson_label: string } | null;
  };
  cashflow?: {
    period: string | null; label: string | null; bridge: FinancialStep[]; series: CashPoint[];
    cfo_ttm: number | null; net_profit_ttm: number | null; cfo_to_profit: number | null;
    /** 12 tháng tới hết kỳ gần nhất; `conversion` là nhãn mô tả tiền kinh doanh / lợi nhuận (mốc 1 và 0,5 lần) */
    kpis?: {
      cfo_ttm: number | null; cfo_ttm_year_ago: number | null; cfo_ttm_yoy: number | null; net_profit_ttm: number | null;
      cfo_to_profit: number | null; conversion: { level: "cash" | "partial" | "low"; text: string } | null;
      after_investing_ttm: number | null; investing_ttm: number | null; financing_ttm: number | null;
    };
    /** Mẫu hình dấu ba dòng tiền 12 tháng (`+--`...), chỉ mô tả tiền vào, tiền ra; null khi thiếu một dòng */
    pattern?: {
      code: string; title: string; text: string; lesson: string; lesson_label: string;
      flows: { key: "operating" | "investing" | "financing"; label: string; value: number }[];
    } | null;
    /** Nhận xét nhanh: câu theo mẫu do server soạn, kèm bài khóa Phân tích cơ bản (`4-2`) */
    insight?: { text: string; lesson: string; lesson_label: string } | null;
  };
  /** ROE, ROA 12 tháng; hệ số thanh toán hiện hành, nhanh ((tài sản ngắn hạn − tồn kho) / nợ ngắn hạn) cuối kỳ */
  ratios?: { period: string; label: string; roe: number | null; roa: number | null; current_ratio?: number | null; quick_ratio?: number | null }[];
  signals?: FinancialSignal[];
  /** Thẻ Bức tranh nhanh ở tab Tổng quan: 12 tháng tới kỳ gần nhất so với 12 tháng trước; null khi không có kỳ nào */
  overview?: FinancialOverview | null;
  /** Chỉ có ở chế độ quý */
  brief?: FinancialBrief | null;
  detail?: FinancialDetail | null;
  tables?: { income_statement: StatementRow[]; balance_sheet: StatementRow[]; cash_flow: StatementRow[] };
}

// Chuông thông báo (docs/notifications.md) ---------------------------------------------------

export type NotificationCategory = "trade" | "risk" | "contest" | "journey" | "account";

export interface NotificationItem {
  id: number;
  category: NotificationCategory;
  /** trade: placed, modified, canceled, partial, partial_closed, filled, expired, force_sell; risk: rule_profit,
   *  rule_loss, rule_near, margin_call, wyplan_confirm, wyplan_stop, wyplan_change, thesis_broken, thesis_met, screener_match, ltsr_*; contest: ranked, sessions_warning, league_ranked, league_ended, league_joined, league_rules, league_kicked, league_canceled, league_rematch, duel_challenge, duel_result; journey: stage_done, chest; account: activated,
   *  plan_granted, plan_expiring, plan_expired */
  kind: string;
  title: string;
  /** Một dòng do server soạn (số đã định dạng kiểu Việt Nam) */
  body: string;
  link: string | null;
  created: string;
  read: boolean;
  /** Mức độ theo loại tin (`SEVERITY` ở wyckoff/notifications.py): `high` khẩn, `warn` cần chú ý, null tin thường */
  severity: "high" | "warn" | null;
  /** Mã cổ phiếu của tin (lệnh, quy tắc bán...), null khi tin không gắn mã */
  symbol: string | null;
}

/** Chi tiết: thêm `data` theo loại tin (lệnh: mã, chiều, KL, giá TB, phí, thuế, lãi lỗ đã chốt; giải: ROI, hạng...). */
export interface NotificationDetail extends NotificationItem {
  data: Record<string, unknown>;
}

export interface NotificationSummary {
  unread: number;
  categories: { key: NotificationCategory; label: string; unread: number; latest: NotificationItem | null }[];
}

export interface NotificationPage {
  items: NotificationItem[];
  /** con trỏ trang sau (`truoc`, hoặc `sau` khi cũ trước), null khi hết */
  next: number | null;
  /** số tin khớp bộ lọc */
  total: number;
}

// Giấy chứng nhận đầu tư (#104, wyckoff/certificates.py, docs/certificates.md) ----------------------------------------

export interface CertCriterion {
  id: string;
  label: string;
  /** chữ đã định dạng ở server: "4/5 chương", "72% / 80%", "Cao nhất 31,0%" */
  value: string;
  done: boolean;
  /** 0–100, độ dài thanh tiến độ */
  pct: number;
  /** trang để luyện tập tiếp */
  path: string;
}

export interface CertGroup {
  title: string;
  criteria: CertCriterion[];
}

export interface CertStat {
  label: string;
  value: string;
}

export interface Certificate {
  level: number;
  code: string;
  issued_at: string;
  exam_score: number;
  stats: CertStat[];
  print_name: string;
  show_name: boolean;
  /** chứng nhận mẫu của chế độ xem trước, không có thật */
  preview?: boolean;
}

export interface CertExamState {
  rule: string;
  content: string;
  minutes: number;
  questions: number;
  pass_score: number;
  best: number | null;
  /** thời điểm được thi lại sau lần trượt, null khi không phải chờ */
  retry_at: string | null;
  attempts_left: number;
  open: boolean;
  can_start: boolean;
}

export interface CertTier {
  level: number;
  name: string;
  en: string;
  groups: CertGroup[];
  ready: boolean;
  remaining: number;
  exam: CertExamState;
  certificate: Certificate | null;
}

export type CertPreview = "ready" | "issued";

export interface CertificatesView {
  tiers: CertTier[];
  issued: number;
  seeds_total: number;
  next: { level: number; label: string; path: string } | null;
  preview: CertPreview | null;
  can_preview: boolean;
  rules: { retry_hours: number; week_attempts: number };
}

export interface CertExamQuestion {
  n: number;
  section: string;
  question: string;
  options: string[];
}

export interface CertExam {
  id: number;
  level: number;
  preview: boolean;
  started_at: string;
  deadline: string;
  status: "open" | "passed" | "failed" | "expired";
  pass_score: number;
  minutes: number;
  /** giờ server lúc trả, để đồng hồ đếm ngược không lệch theo giờ máy */
  now: string;
  questions: CertExamQuestion[];
}

export interface CertExamResult {
  id: number;
  level: number;
  preview: boolean;
  status: "passed" | "failed" | "expired";
  late: boolean;
  score: number;
  correct: number;
  total: number;
  pass_score: number;
  passed: boolean;
  certificate: Certificate | null;
  retry_hours: number;
  review: { n: number; question: string; correct: boolean; chosen: string | null; answer: string; explain: string }[];
}

export interface CertVerify {
  level: number;
  name: string;
  en: string;
  code: string;
  issued_at: string;
  exam_score: number;
  stats: CertStat[];
  /** họ tên, chỉ khi người nhận tự bật hiện ở trang xác minh */
  holder: string | null;
}

/** Nhãn khối lượng VSA của một nến (Hấp thụ cung, Cạn cung...), do engine tính, không look-ahead. */
export type VolumeNoteKind = "selling_climax" | "buying_climax" | "absorption" | "selling_pressure" | "spike" | "no_supply" | "no_demand";
export interface VolumeNote {
  i: number;
  t: string;
  kind: VolumeNoteKind;
  label: string;
  tone: "pos" | "neg" | "event";
  strong: boolean; // nhãn khối lượng lớn; xem nhiều nến thì chỉ hiện nhãn mạnh
  text: string;
}
