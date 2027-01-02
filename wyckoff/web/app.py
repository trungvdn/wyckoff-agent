"""API JSON cho dashboard (giao diện Next.js ở web/ gọi qua /api/*).

    python serve.py                      # http://127.0.0.1:8000/api/docs
    uvicorn --factory wyckoff.web.app:create_app   # dùng biến môi trường WYCKOFF_* (xem Settings)

App dựng bằng create_app() khi chạy, không dựng lúc import: cần Postgres (WYCKOFF_DATABASE_URL, #49).
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import math
import re
import secrets
import time
import urllib.parse
from contextlib import asynccontextmanager
from contextvars import ContextVar
from dataclasses import asdict, replace
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Any, AsyncIterator, Callable, Literal
from zoneinfo import ZoneInfo

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from pydantic import AwareDatetime, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, field_validator, model_validator

from wyckoff.admin import AdminStore
from wyckoff.agent.ask import (MAX_ANSWER_CHARS, MAX_HISTORY, MAX_QUESTION_CHARS, MAX_SYMBOLS, Turn, answer_question,
                               build_ask_payload, find_symbols)
from wyckoff.agent.llm import LLMClient, Usage
from wyckoff.alert_channels import LINK_TTL_S, ChannelStore, sync_telegram_links, user_channels
from wyckoff.alerts import AlertSendError, current_summary, deliver, near_default, telegram_bot_from_env, telegram_from_env
from wyckoff.chart_drawings import PAGE_MAX as DRAW_PAGE_MAX, TEXT_MAX as DRAW_TEXT_MAX, USER_MAX as DRAW_USER_MAX, ChartDrawingStore, DrawingLimit
from wyckoff.chart_notes import IMPORT_MAX as NOTE_IMPORT_MAX, NOTE_MAX, TEXT_MAX_CHARS as NOTE_TEXT_MAX, ChartNoteStore, NoteLimit
from wyckoff.fmt import vn_num
from wyckoff.cycle_map import index_view, overview, state_text
from wyckoff.course import (FUNDAMENTAL_COURSE, CourseNotFound, CourseStore, chapter_quiz_key, chapter_quiz_path, grade_quiz, practice_target,
                            quiz_public)
from wyckoff.course_progress import CourseProgressStore
from wyckoff.exercises import (DISTRIBUTION, SETS, ExerciseBank, ExerciseNotFound, clean_marks, demo_exercise,
                               exercise_title, grade, public_view, reveal, set_info, set_of)
from wyckoff.access import COURSE, FEATURES, FREE, FREE_COURSES, PLAN_REQUIRED, AccessPolicy, load_tiers, requirement
from wyckoff.broker import BrokerStore, apply_sync, build_preview, open_fills, with_unsynced
from wyckoff.billing import LOCAL_USER, BillingError, BillingStore, load_guest_plan, load_plans, order_view, plan_rows
from wyckoff.llm_usage import AskQuota, QuotaExceeded, UsageStore, load_prices
from wyckoff import (macro_agenda, macro_calendar, macro_heat, macro_impact, macro_insights, macro_lab, macro_story, macro_view,
                     macro_world)
from wyckoff.fin_brief import build_brief
from wyckoff.fin_periods import build_detail
from wyckoff.fin_practice import PracticeUnavailable, build_exam, grade_exam, has_practice, public_exam, valid_answers
from wyckoff.fin_practice import valuation as practice_valuation
from wyckoff.financials import DEMO_SHARES, FinancialStore, book_value, demo_fundamental, financial_view
from wyckoff.dividend_compare import MAX_RATE_PCT, YEARS, DividendDataError, ShortHistory, StaleDividends, compare_view, default_data, first_day, longest_years
from wyckoff.holding_test import HORIZONS, holding_view
from wyckoff.implied_growth import growth_view
from wyckoff.macro import MacroStore
from wyckoff.legal import DOC_ORDER, ConsentStore, LegalError, load_docs
from wyckoff.payments import GatewayError, InvalidSignature, SandboxGateway, make_gateway
from wyckoff.portfolio import (MAX_RULE_SETS, MAX_SET_RULES, RULE_SET_NAME_MAX, BadBuyDate, BadQuantity, DuplicateHolding,
                               DuplicateRule, DuplicateRuleSet, Holding, HoldingChanged, HoldingGone, PortfolioFull, PortfolioStore, Rule, RuleSet, RuleSetsFull,
                               UnknownRuleSet, NOTE_MAX_CHARS, clean_note, evaluate_rule, normalize_rule_side, normalize_rule_value,
                               rule_label, validate_rule)
from wyckoff.export_csv import closed_csv, forward_csv, holdings_csv
from wyckoff.ltsr.config import load_ltsr_config
from wyckoff.ltsr.view import lock_ltsr
from wyckoff.reading_plans import PLAN_MAX, PlanLimit, ReadingPlanStore, plan_state
from wyckoff.filter_alerts import FilterAlertStore
from wyckoff.scan_history import MAX_CANDLE_SYMBOLS, HistoryCache, candles
from wyckoff.scanner import DuplicateFilter, ScanJob, ScanStore, engine_id
from wyckoff.pipeline import analyze
from wyckoff.service import (DEFAULT_START, DEMO_SYMBOL, TIMEFRAMES, DataUnavailable, cached_symbols, is_index,
                             load_ohlcv, run_analysis)
from wyckoff.symbols import load_symbols, symbol_rows
from wyckoff.theses import CONDITION_MAX, NOTE_MAX_CHARS as THESIS_NOTE_MAX, THESIS_MAX, ThesisLimit, ThesisStore, metrics_view
from wyckoff.synthetic import make_market_index, make_wyckoff_distribution
from wyckoff.logredact import install as redact_logs
from wyckoff.mailer import LogMailer, Mailer, make_mailer
from wyckoff.web.auth import (valid_email, ACTIVATE_TTL, COOKIE_NAME, AuthConfigError, LOCK_SECONDS, MAX_EMAIL_CHARS, MAX_FAILURES,
                              MAX_PASSWORD_CHARS, MFA_TTL, PENDING_TTL, REQUEST_INVITE_HOURS, Account, ActivationError, Auth,
                              IdentityError, InviteRequest, SignupError, has_password, normalize_email,
                              INVALID_INVITE, check_signup)
from wyckoff import email_templates
from wyckoff.chart_indicators import build_indicators
from wyckoff import facebook_oauth, google_oauth
from wyckoff import mfa as mfa_lib
from wyckoff.web.quick import fundamental_quick, wyckoff_quick
from wyckoff.web.reading import build_reading, lock_reading
from wyckoff.market_breadth import day_state
from wyckoff.web.wyckoff_pro import DEFAULT_HORIZON, EVENT_HORIZONS, after_events, build_frames, build_pro
from wyckoff.web.ratelimit import RateLimiter
from wyckoff.symbol_views import SymbolViewStore, ViewLimitReached
from wyckoff.paper.lists import ListStore
from wyckoff.feedback import FeedbackStore, make_notifier as make_feedback_notifier
from wyckoff.signup_notice import signup_text
from wyckoff.journey import JourneyStore
from wyckoff.notifications import NotificationStore
from wyckoff.watch_lists import ListItems, list_groups, list_view
from wyckoff.watchlist import DuplicateWatch, WatchlistFull, WatchlistStore, locked_watch_row
from wyckoff.user_settings import (AVATAR_MAX_BYTES, AVATAR_PRESETS, DISPLAY_NAME_MAX, THEME_COOKIE, THEME_COOKIE_MAX_AGE,
                                   THEMES, Profile, SettingsStore)
from wyckoff.dnse import (HISTORY_DAYS, DnseAuthError, DnseClient, DnseError, Fill, RemoteHolding, parse_accounts,
                          parse_balances, parse_fills, parse_positions, position_price)
from wyckoff.realtime import RealtimeHub, RealtimeLog, in_session, realtime_bar
from wyckoff.paper.exits import preview_extra
from wyckoff.data.cache import cache_path, load_cache
from wyckoff.data.fetcher import drop_incomplete_today
from wyckoff import foreign_flow, fundamentals
from wyckoff.foreign_flow import ForeignStore
from wyckoff import telemetry
from wyckoff import r2
from wyckoff.paper.calendar import is_trading_day, load_holidays, previous_trading_day
from wyckoff.paper.live import LeaderLock, PaperLive
from wyckoff.ticks import TickRecorder, TickStore
from wyckoff.data.dnse_ohlc import dnse_ohlcv
from wyckoff.market_live import LiveBoard
from wyckoff.market_indices import FINAL_AFTER, INDICES, IndexDaily, IndexIntraday, daily_view, indices_view, session_day
from wyckoff.paper.minutes import MinuteSource, dnse_minutes
from wyckoff.paper.metrics import weekly as paper_weekly
from wyckoff.paper.quotes import SecdefSource, dnse_secdef, view_closes
from wyckoff.position_size import position_size
from wyckoff.paper.settings import load_paper_config
from wyckoff.paper.store import PaperStore
from wyckoff.partners import BANNER_MIN_FILLED_ORDERS, PartnerCatalog, Placement, ReferralStore
from wyckoff.contest_awards import ContestAwards
from wyckoff.contests import ContestStore, load_contest_config, load_rules
from wyckoff.share_cards import ShareStore
from wyckoff.trial import COOKIE as TRIAL_COOKIE, Trial, TrialError, TrialStore, end_of_day
from wyckoff.ceremonies import CeremonyStore
from wyckoff.leagues import LeagueStore
from wyckoff.web.league_routes import league_router
from wyckoff.web.contest_routes import contest_admin_router, contest_router, share_router
from wyckoff.web.feedback_routes import feedback_router
from wyckoff.web.game_routes import game_router
from wyckoff.web.pulse_routes import pulse_router
from wyckoff.web.cycle_routes import cycle_router
from wyckoff.web.order_routes import order_router
from wyckoff.web.compass_routes import compass_router
from wyckoff.web.arcade_routes import arcade_router
from wyckoff.replay_bank import ReplayBank
from wyckoff.duel import DuelRules
from wyckoff.duel_bank import DuelBank
from wyckoff.duel_rooms import DuelRoomStore
from wyckoff.arcade import ArcadeStore
from wyckoff.cycle_game import CycleStore
from wyckoff.compass_game import CompassStore
from wyckoff.order_drill import OrderStore
from wyckoff.certificates import EXAMS, CertificateStore, load_scenarios, quiz_bank
from wyckoff.pulse import MarketReader, PulseStore
from wyckoff.pulse import load_config as load_pulse_config
from wyckoff.web.journey_routes import journey_router
from wyckoff.web.certificate_routes import certificate_router
from wyckoff.web.notification_routes import notification_router
from wyckoff.web.paper_routes import paper_router, price_state
from wyckoff.web.today_routes import today_router
from wyckoff.dnse_trading import (OTP_TYPES, SIDES, TOKEN_HOURS, DnseTradingClient, blocked, cash_package, check_order,
                                  day_value_vnd, exchange_of, is_sandbox, limit_checks, parse_order,
                                  parse_orders, to_vnd)
from wyckoff.sealed import DataKeyMissing, SecretStore, SecretUnreadable
from wyckoff.forward_test import (MANUAL_RULE, MAX_POSITIONS, MAX_RULES, PRICE_KINDS, ForwardTester, ForwardTestStore, Position,
                                  PositionsFull, Sale, SaleError, Signal, price_rules_only, scan as ft_scan,
                                  summary as forward_summary)
from wyckoff.stage_breadth import RecordingScanStore, StageHistoryStore, StageTally
from wyckoff.stage_breadth import breadth_view as stage_breadth_view
from wyckoff.web.status import system_status
from wyckoff.web.store import AnalysisStore, Settings, database, default_client_factory, load_app_config, scan_runner

SYMBOL_RE = re.compile(r"^[A-Z0-9]{3,10}$")
UNSUPPORTED_TF = {"15m": "15 phút", "1H": "Giờ"}


# Mở khi chưa đăng nhập: kiểm tra sức khỏe (Docker) và chính các route đăng nhập
# Webhook thanh toán do cổng gọi (không có cookie); chỉ nhận thông báo có chữ ký hợp lệ và không trả dữ liệu
WEBHOOK_PATH = "/api/payments/webhook"
# Văn bản điều khoản đọc được trước khi đăng nhập (chỉ là văn bản, không có dữ liệu người dùng)
LEGAL_PATHS = frozenset({"/api/legal", *(f"/api/legal/{slug}" for slug in DOC_ORDER)})
# Đăng ký, xác minh email, quên mật khẩu (#34): mở khi chưa đăng nhập, có giới hạn tần suất, không trả dữ liệu người dùng
ACCOUNT_PATHS = frozenset({"/api/auth/signup", "/api/auth/verify", "/api/auth/resend", "/api/auth/forgot",
                           "/api/auth/reset", "/api/auth/reset/info", "/api/auth/invite-request",
                           # Đăng nhập bằng Google (#34 phần 2): chuyển hướng, nhận callback, đăng ký chờ đồng ý điều khoản
                           "/api/auth/google/start", "/api/auth/google/callback", "/api/auth/google/pending",
                           "/api/auth/google/signup",
                           # Đăng nhập bằng Facebook: như Google, thêm lệnh xóa dữ liệu do Facebook gọi (có chữ ký)
                           "/api/auth/facebook/start", "/api/auth/facebook/callback", "/api/auth/facebook/pending",
                           "/api/auth/facebook/signup", "/api/auth/facebook/deletion",
                           # Kích hoạt bằng mã mời tự gửi (#98): cookie riêng, chưa có phiên đăng nhập
                           "/api/auth/activate", "/api/auth/activate/resend"})
PUBLIC_PATHS = frozenset({"/api/health", "/api/status", "/api/auth/login", "/api/auth/login/mfa", "/api/auth/logout", "/api/auth/session",
                          "/api/telemetry",
                          WEBHOOK_PATH, "/api/trial/start", *LEGAL_PATHS, *ACCOUNT_PATHS})
# Thẻ chia sẻ thành tích giải đấu (#86 bước 6): link công khai, mọi route dưới tiền tố này không cần đăng nhập
PUBLIC_PREFIXES = ("/api/share/",)


def is_public_path(path: str) -> bool:
    return path in PUBLIC_PATHS or (path.startswith(PUBLIC_PREFIXES) and ".." not in path)


logger = logging.getLogger(__name__)
# Tài khoản của yêu cầu đang xử lý (middleware đặt), để route đọc mà không phải truyền Request
_CURRENT_LOGIN: ContextVar[str | None] = ContextVar("current_login", default=None)
# Dùng được khi đã đăng nhập mà chưa đồng ý điều khoản bản hiện hành
CONSENT_FREE_PATHS = PUBLIC_PATHS | {"/api/legal/consent"}
CONSENT_REQUIRED = "consent_required"
# Hai lớp (#78): cookie giữ bước hai của đăng nhập (đã đúng mật khẩu, chờ mã), chỉ gửi kèm /api/auth/*
MFA_COOKIE = "wyckoff_mfa"
# Đăng nhập bằng Google (#34): state, nonce, PKCE verifier giữ trong cookie tới lúc Google gọi lại; cookie thứ hai giữ token
# đăng ký chờ. Cả hai chỉ gửi kèm /api/auth/google/*
GOOGLE_COOKIE = "wyckoff_google"
GOOGLE_SIGNUP_COOKIE = "wyckoff_google_signup"
GOOGLE_PATH = "/api/auth/google"
GOOGLE_INTENTS = ("login", "link", "reauth")
GOOGLE_SIGNUP_HREF = "/dang-ky/google"
# Đăng nhập bằng Facebook (docs/accounts.md#đăng-nhập-bằng-facebook): cùng cách với Google, cookie chỉ gửi kèm /api/auth/facebook/*
FACEBOOK_COOKIE = "wyckoff_facebook"
FACEBOOK_SIGNUP_COOKIE = "wyckoff_facebook_signup"
FACEBOOK_PATH = "/api/auth/facebook"
FACEBOOK_SIGNUP_HREF = "/dang-ky/facebook"
# Kích hoạt bằng mã mời (#98, docs/accounts.md#kích-hoạt-bằng-mã-mời): cookie giữ tài khoản đang chờ mã (token băm trong
# auth_tokens, loại `activate`), chỉ gửi kèm /api/auth/activate*; trang giao diện nhập mã
ACTIVATE_COOKIE = "wyckoff_activate"
ACTIVATE_PATH = "/api/auth/activate"
ACTIVATE_HREF = "/kich-hoat"
DEFAULT_HOME = "/dau-tu-gia-lap/bang-gia"   # trang mặc định sau khi đăng nhập: Đầu tư giả lập, tab Bảng giá (PAPER_BOARD_HREF)
ACTIVATION_REQUIRED = "activation_required"


def safe_next(raw: str | None) -> str:
    """Đường dẫn trong trang để chuyển tới sau đăng nhập; giá trị lạ (địa chỉ ngoài, `//host`) thì về `/`."""
    value = (raw or "").strip()
    if (not value.startswith("/") or value.startswith("//") or "\\" in value or len(value) > 500
            or any(ch in value for ch in "\r\n\t") or value.startswith("/api/")):
        return "/"
    return value


def with_param(path: str, key: str, value: str) -> str:
    return f"{path}{'&' if '?' in path else '?'}{key}={value}"
MFA_SETUP_REQUIRED = "mfa_setup_required"
# Dùng được khi bắt buộc hai lớp mà tài khoản chưa bật: xem tài khoản, cài hai lớp, xác nhận lại, cài đặt giao diện
# Chơi thử không cần đăng ký (#88, docs/trial.md): phiên chơi thử chỉ dùng được Đầu tư giả lập
TRIAL_START_PATH = "/api/trial/start"
TRIAL_PREFIXES = ("/api/paper", "/api/notifications")   # chuông thông báo: lệnh giả lập của phiên chơi thử
# Hai route chỉ số là thẻ chỉ số ở Bảng giá; trang Thị trường (/api/market, /api/macro*) cần tài khoản
TRIAL_READ = frozenset({"/api/market/indices-intraday", "/api/market/indices-daily", "/api/symbols"})
STOCK_SUMMARY_RE = re.compile(r"^/api/stocks/[A-Za-z0-9]{1,10}/summary$")   # tab Thông tin của Đầu tư giả lập
TRIAL_LIMITED = "trial_limited"
TRIAL_WRITE = frozenset({"/api/feedback"})   # nút Hỗ trợ và góp ý: người chơi thử cũng gửi được


TRIAL_DEPTH_RE = re.compile(r"^/api/realtime/[A-Za-z0-9]{1,10}/(depth|trades)$")   # Bước giá, không có nến realtime
TRIAL_DEPTH_STATUS = "/api/realtime"
TRIAL_DEPTH_MAX_SYMBOLS = 30   # số mã Bước giá đang nghe tối đa khi một phiên chơi thử mở thêm mã mới


def trial_allows(method: str, path: str, realtime: bool = False) -> bool:
    """`realtime`: máy chủ bật `WYCKOFF_REALTIME_TRIAL=1`, phiên chơi thử được GET trạng thái và Bước giá realtime."""
    if any(path == p or path.startswith(p + "/") for p in TRIAL_PREFIXES):
        return True
    if method == "POST" and path in TRIAL_WRITE:
        return True
    if method == "GET" and realtime and (path == TRIAL_DEPTH_STATUS or TRIAL_DEPTH_RE.match(path)):
        return True
    return method == "GET" and (path in TRIAL_READ or bool(STOCK_SUMMARY_RE.match(path)))


MFA_FREE_PATHS = CONSENT_FREE_PATHS | {"/api/account", "/api/account/settings", "/api/account/mfa",
                                       "/api/account/mfa/setup", "/api/account/mfa/enable", "/api/auth/reauth",
                                       "/api/subscription", "/api/usage"}   # hai route sau: trang Tài khoản, thanh bên


def _finite(v: Any) -> Any:
    """NaN, Infinity trong JSON thành None để trả 422; phản hồi lỗi không ghi được hai giá trị này."""
    return None if isinstance(v, float) and not math.isfinite(v) else v


Finite = Annotated[float, BeforeValidator(_finite)]


class PositionSizeBody(BaseModel):
    """Kế hoạch của bạn ở trang Phương pháp Wyckoff: giá nghìn đồng, vốn đồng. Gửi bằng thân JSON để vốn không nằm trong URL."""
    entry: Finite = Field(ge=0.01, le=100_000)
    stop: Finite = Field(ge=0.01, le=100_000)
    capital_vnd: Annotated[int, BeforeValidator(_finite)] = Field(gt=0, le=10**13)
    risk_pct: Finite = Field(gt=0, le=100)


class ReadingPlanBody(BaseModel):
    """Lưu Kế hoạch của bạn. Không có trường vốn: vốn chỉ dùng để tính, không lưu."""
    model_config = ConfigDict(extra="forbid")
    entry: Finite = Field(ge=0.01, le=100_000)
    stop: Finite = Field(ge=0.01, le=100_000)
    risk_pct: Finite = Field(gt=0, le=100)
    notify_confirm: bool = True
    notify_stop: bool = True
    notify_change: bool = True


class NoteSpot(BaseModel):
    """Chỗ đặt ghi chú so với nến của phiên (wyckoff/chart_notes.py)."""
    model_config = ConfigDict(extra="forbid")
    bars: Finite = Field(ge=-20_000, le=20_000)
    ratio: Finite = Field(ge=-1_000, le=1_000)


DrawText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=DRAW_TEXT_MAX)]
DrawId = Annotated[str, Field(pattern=r"^[A-Za-z0-9-]{6,40}$")]
NoteText = Annotated[str, Field(max_length=NOTE_TEXT_MAX)]
NoteSpots = dict[Literal["1D", "1W"], NoteSpot]


class NewChartNote(BaseModel):
    model_config = ConfigDict(extra="forbid")
    day: date
    text: NoteText
    pos: NoteSpots = Field(default_factory=dict)
    collapsed: bool = False
    created: AwareDatetime | None = None    # giờ viết ban đầu, khi hoàn tác việc xóa


class ChartNotePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    day: date | None = None
    text: NoteText | None = None
    pos: NoteSpots | None = None
    collapsed: bool | None = None


class NotesCollapsed(BaseModel):
    model_config = ConfigDict(extra="forbid")
    collapsed: bool


class LocalNote(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str
    day: date
    text: NoteText


class ImportNotes(BaseModel):
    """Ghi chú bản cũ chỉ lưu ở trình duyệt, chuyển lên tài khoản."""
    model_config = ConfigDict(extra="forbid")
    notes: list[LocalNote] = Field(min_length=1, max_length=NOTE_IMPORT_MAX)


class DrawRef(BaseModel):
    """Giá đóng cửa của một phiên đã xong lúc vẽ, để nhận ra giá cũ bị điều chỉnh."""
    model_config = ConfigDict(extra="forbid")
    t: date
    c: Finite = Field(gt=0, le=1_000_000)


class DrawPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    t: date
    price: Finite = Field(gt=0, le=1_000_000)
    ref: DrawRef | None = None


class DrawingItem(BaseModel):
    """Một nét vẽ (wyckoff/chart_drawings.py); trình duyệt đặt `id`."""
    model_config = ConfigDict(extra="forbid")
    id: DrawId
    kind: Literal["hline", "slope", "ruler", "range", "text"]
    a: DrawPoint
    b: DrawPoint | None = None
    plain: Literal[True] | None = None      # khung Trading Range tắt nhãn số liệu
    # Chữ trên biểu đồ: `a` là góc trên bên trái, `dx` là khoảng lệch khỏi nến tính bằng số nến; không có size, color là cỡ vừa, màu chữ thường
    text: DrawText | None = None
    dx: Finite | None = Field(default=None, ge=-500, le=500)
    size: Literal["s", "m", "l"] | None = None
    color: Literal["fg", "gold", "blue", "green", "red"] | None = None
    box: Literal[True] | None = None

    @model_validator(mode="after")
    def _points(self) -> "DrawingItem":
        if (self.b is None) != (self.kind in ("hline", "text")):
            raise ValueError("Đường ngang và chữ có một điểm, nét khác có hai điểm.")
        if (self.text is None) != (self.kind != "text"):
            raise ValueError("Chỉ nét kiểu chữ có nội dung, và phải có nội dung.")
        return self


class DrawingChanges(BaseModel):
    """Phần thay đổi của nét vẽ ở một mã, một khung thời gian."""
    model_config = ConfigDict(extra="forbid")
    tf: Literal["1D", "1W"]
    put: list[DrawingItem] = Field(default_factory=list, max_length=DRAW_PAGE_MAX)
    remove: list[DrawId] = Field(default_factory=list, max_length=4 * DRAW_PAGE_MAX)


class ThesisCondition(BaseModel):
    model_config = ConfigDict(extra="forbid")
    metric: Literal["gross_margin", "revenue_yoy", "profit_yoy", "roe", "cfo_to_profit", "liabilities_to_equity"]   # METRICS
    op: Literal["gte", "lte"]
    value: Finite = Field(ge=-10_000, le=10_000)


class ThesisBody(BaseModel):
    """Luận điểm của bạn ở trang Phân tích cơ bản (wyckoff/theses.py)."""
    model_config = ConfigDict(extra="forbid")
    note: str = Field(default="", max_length=THESIS_NOTE_MAX)
    conditions: list[ThesisCondition] = Field(default_factory=list, max_length=CONDITION_MAX)


class SettingsBody(BaseModel):
    theme: Literal["dark", "light", "system"]   # THEMES; Tối, Sáng, Theo hệ thống (#73)


class DisplayNameBody(BaseModel):
    display_name: str | None = Field(default=None, max_length=200)   # gọn lại và kiểm 40 ký tự ở SettingsStore


class AvatarBody(BaseModel):
    # Một trong hai: `preset` (mã trong bộ có sẵn, null là chữ cái đầu) hoặc `image` (base64 của ảnh đã thu nhỏ)
    preset: str | None = Field(default=None, max_length=40)
    image: str | None = Field(default=None, max_length=140_000)


class CourseWaitlistBody(BaseModel):
    course: str = Field(max_length=40)
    on: bool


class QuizCheckBody(BaseModel):
    question: int = Field(ge=0, le=100)   # thứ tự câu trong đề
    choice: int = Field(ge=0, le=20)      # thứ tự phương án


class MacroLayoutBody(BaseModel):
    region: str
    cards: list[str] | None = Field(default=None, max_length=40)   # None: về bố cục mặc định (#83)


class LoginBody(BaseModel):
    username: str = Field(min_length=1, max_length=MAX_EMAIL_CHARS)   # email, hoặc tên của admin trong .env
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_CHARS)


class SignupBody(BaseModel):
    email: str = Field(min_length=3, max_length=MAX_EMAIL_CHARS)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_CHARS)
    invite: str = Field(default="", max_length=40)
    versions: dict[str, int]          # phiên bản điều khoản người dùng đồng ý khi đăng ký (#40)
    share: str = Field(default="", max_length=64)   # token thẻ chia sẻ dẫn tới trang đăng ký (#86), chỉ để đếm
    confirm: Literal[True]


class GoogleSignupBody(BaseModel):
    """Hoàn tất đăng ký bằng Google (#34): email lấy từ Google, chỉ cần đồng ý điều khoản; không cần mã mời."""
    versions: dict[str, int]
    share: str = Field(default="", max_length=64)
    confirm: Literal[True]


class FacebookSignupBody(BaseModel):
    """Hoàn tất đăng ký bằng Facebook: email Facebook chưa xác minh (và có thể trống) nên người dùng nhập email, đồng ý
    điều khoản rồi xác nhận qua link gửi tới email đó."""
    email: str = Field(min_length=3, max_length=254)
    versions: dict[str, int]
    share: str = Field(default="", max_length=64)
    confirm: Literal[True]


class ActivateBody(BaseModel):
    """Mã mời dán vào trang Kích hoạt (#98). Tài khoản tạo thẳng từ Google chưa đồng ý điều khoản thì gửi kèm
    `versions` (phiên bản các văn bản đã đọc) và `share` (thẻ chia sẻ đã dẫn tới đăng ký, #86)."""
    code: str = Field(min_length=1, max_length=40)
    versions: dict[str, int] | None = None
    share: str = Field(default="", max_length=64)


class TrialStart(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    confirm: Literal[True]


class EmailBody(BaseModel):
    email: str = Field(min_length=3, max_length=MAX_EMAIL_CHARS)


class InviteRequestBody(BaseModel):
    email: str = Field(min_length=3, max_length=MAX_EMAIL_CHARS)
    confirm: Literal[True]


class TokenBody(BaseModel):
    token: str = Field(min_length=10, max_length=200)


class ResetBody(TokenBody):
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_CHARS)


class PasswordBody(BaseModel):
    """Đổi mật khẩu khi đang đăng nhập (#50)."""
    current: str = Field(min_length=1, max_length=MAX_PASSWORD_CHARS)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_CHARS)


class CodeBody(BaseModel):
    """Mã 6 số trong ứng dụng xác thực, hoặc mã khôi phục (#78)."""
    code: str = Field(min_length=1, max_length=32)


class ReauthBody(BaseModel):
    """Xác nhận lại trước thao tác nhạy cảm (#78): mã hai lớp khi đã bật, không thì mật khẩu."""
    code: str | None = Field(default=None, max_length=32)
    password: str | None = Field(default=None, max_length=MAX_PASSWORD_CHARS)


class ConfirmBody(BaseModel):
    confirm: Literal[True]


class DnseConnectBody(BaseModel):
    """Kết nối DNSE chỉ đọc (#19): key, secret của chính người dùng; kiểm tra với DNSE trước khi lưu (mã hóa)."""
    api_key: str = Field(min_length=8, max_length=200)
    api_secret: str = Field(min_length=8, max_length=400)
    account_no: str | None = Field(default=None, max_length=40)
    confirm: Literal[True]


class DnseAccountBody(BaseModel):
    account_no: str = Field(min_length=1, max_length=40)


class DnseTokenBody(BaseModel):
    """Đổi OTP lấy trading token (#20). Mã OTP chỉ đi qua một lần: không lưu, không ghi log."""
    otp_type: Literal["email", "smart"]
    passcode: str = Field(min_length=4, max_length=12, pattern=r"^[0-9A-Za-z]+$")
    confirm: Literal[True]


class DnseOrderBody(BaseModel):
    """Lệnh LO cổ phiếu (#20). Giá nghìn đồng như phần còn lại của app; đổi ra đồng khi gửi DNSE."""
    symbol: str = Field(min_length=3, max_length=10)
    side: Literal["buy", "sell"]
    price: float = Field(gt=0, le=10_000)
    quantity: int = Field(gt=0, le=10_000_000)


class DnsePlaceBody(DnseOrderBody):
    confirm: Literal[True]


class DnseLimitsBody(BaseModel):
    """Giới hạn an toàn (#76), đồng; null là bỏ trần. Tăng hoặc bỏ trần cần xác nhận lại (#78)."""
    order_max_vnd: int | None = Field(default=None, gt=0, le=1_000_000_000_000)
    daily_max_vnd: int | None = Field(default=None, gt=0, le=1_000_000_000_000)
    confirm: Literal[True]


class DnseReplaceBody(BaseModel):
    """Sửa giá, khối lượng; mã và chiều lệnh lấy lại từ sổ lệnh DNSE, không nhận từ trình duyệt."""
    price: float = Field(gt=0, le=10_000)
    quantity: int = Field(gt=0, le=10_000_000)
    confirm: Literal[True]


class BrokerSyncBody(BaseModel):
    """Mã được chọn ở bước xem trước; số lượng, giá vốn lấy lại từ ảnh chụp DNSE ở server, không nhận từ trình duyệt."""
    symbols: list[str] = Field(min_length=1, max_length=200)
    confirm: Literal[True]


class AskTurn(BaseModel):
    """Một lượt hỏi–đáp trước đó (#8). Trình duyệt giữ lịch sử, server không lưu."""
    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    answer: str = Field(min_length=1, max_length=MAX_ANSWER_CHARS)


class AskBody(BaseModel):
    symbol: str = Field(min_length=1, max_length=10)
    timeframe: str = "1D"
    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    # Nhận tới 20 lượt để client cũ không lỗi; chỉ MAX_HISTORY lượt gần nhất được dùng
    history: list[AskTurn] = Field(default_factory=list, max_length=20)


class HoldingFields(BaseModel):
    quantity: int = Field(gt=0, le=1_000_000_000)
    cost: float = Field(gt=0, le=100_000)      # nghìn đồng
    bought_on: date


class NewHolding(HoldingFields):
    symbol: str = Field(min_length=1, max_length=10)


class WatchBody(BaseModel):
    symbol: str = Field(min_length=1, max_length=10)


class ForwardRule(BaseModel):
    kind: str = Field(max_length=32)
    period: int = Field(default=0, ge=0)   # chỉ với `below_sma_n`: chu kỳ SMA tự chọn

    @field_validator("period", mode="before")
    @classmethod
    def _no_period(cls, v: Any) -> Any:
        return 0 if v is None else v   # loại khác không có chu kỳ: null như 0
    value: float | None = None
    side: Literal["profit", "loss"] | None = None
    vol_min: float = Field(default=0.0, ge=0)
    min_sessions: int = Field(default=1, ge=1)


class NewForwardPosition(BaseModel):
    """Vị thế giả định (#60): quy tắc nhập tay và/hoặc chép từ một bộ quy tắc của trang Danh mục."""
    symbol: str = Field(min_length=1, max_length=10)
    quantity: int = Field(gt=0, le=1_000_000_000)
    buy_price: float = Field(gt=0, le=100_000)   # nghìn đồng
    buy_date: date
    rules: list[ForwardRule] = Field(default_factory=list, max_length=MAX_RULES)
    rule_set_id: int | None = None


class ManualSale(BaseModel):
    """Chốt lãi hoặc chốt lỗ vị thế giả định bằng tay (#60). Bỏ trống ngày, giá: phiên mới nhất, giá đóng cửa."""
    side: Literal["profit", "loss"]
    sell_date: date | None = None
    sell_price: float | None = Field(default=None, gt=0, le=100_000)   # nghìn đồng
    note: str | None = Field(default=None, max_length=NOTE_MAX_CHARS)   # lý do chốt (#66), dữ liệu riêng


class SaleNote(BaseModel):
    """Sửa hoặc xóa ghi chú lý do chốt (#66); null hoặc chuỗi rỗng là xóa."""
    note: str | None = Field(default=None, max_length=NOTE_MAX_CHARS)


class BuyMore(BaseModel):
    """Mua thêm một mã đang giữ (#65): giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên."""
    buy_date: date
    quantity: int = Field(ge=1, le=1_000_000_000)
    price: float = Field(gt=0, le=100_000)      # nghìn đồng


class CloseHolding(ManualSale):
    """Chốt lãi hoặc chốt lỗ một mã ở Nắm giữ (#61); `quantity` bỏ trống là bán toàn bộ, nhỏ hơn là bán một phần (#63)."""
    quantity: int | None = Field(default=None, ge=1, le=1_000_000_000)


class AlertToggle(BaseModel):
    enabled: bool


class SendAlert(BaseModel):
    # Bắt buộc có thân JSON: trang web khác không gửi được yêu cầu này nếu không qua kiểm tra CORS
    confirm: Literal[True]


class AlertSettingsBody(BaseModel):
    # Công tắc không gửi lên thì giữ nguyên
    telegram_enabled: bool | None = None
    email_enabled: bool | None = None
    near_enabled: bool | None = None
    forward_enabled: bool | None = None   # #64: vị thế giả định đạt quy tắc
    fills_enabled: bool | None = None     # #75: báo lệnh DNSE khớp


class FilterFields(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    filters: dict[str, Any]
    notify: bool | None = None      # báo ở chuông khi có mã mới khớp; bỏ trống: bộ lọc mới tắt, bộ lọc cũ giữ nguyên


class FilterNotify(BaseModel):
    notify: bool


class StartScan(BaseModel):
    confirm: Literal[True]


class Confirm(BaseModel):
    confirm: Literal[True]


class FeedbackStatusBody(BaseModel):
    status: Literal["new", "ack", "fixed", "wontfix"]
    confirm: Literal[True]


class ConsentBody(BaseModel):
    confirm: Literal[True]
    versions: dict[str, int]


class NewOrder(BaseModel):
    plan_id: str = Field(min_length=1, max_length=32)
    confirm: Literal[True]


class GrantBody(BaseModel):
    plan_id: str = Field(min_length=1, max_length=32)
    days: int | None = Field(default=None, ge=1, le=3650)   # để trống: số ngày của gói
    confirm: Literal[True]


MAX_FILTER_JSON = 4000
MAX_SLIDE_INDEX = 99          # slide đang xem tính từ 0; một bài tối đa 14 slide (course.MAX_SLIDES)
MAX_IMPORT_LESSONS = 1000


class LessonPosition(BaseModel):
    id: str = Field(min_length=1, max_length=16)
    slide: int = Field(ge=0, le=MAX_SLIDE_INDEX)


class ProgressBody(BaseModel):
    lesson_id: str = Field(min_length=1, max_length=16)
    slide: int = Field(ge=0, le=MAX_SLIDE_INDEX)
    finished: bool = False


class ExerciseMark(BaseModel):
    i: int = Field(ge=0, le=10_000)
    kind: str = Field(min_length=1, max_length=16)


class ExerciseAttempt(BaseModel):
    marks: list[ExerciseMark] = Field(default_factory=list, max_length=200)


class QuizAnswers(BaseModel):
    """Chỉ số lựa chọn của từng câu, theo thứ tự câu hỏi (course.MAX_QUESTIONS = 5, MAX_OPTIONS = 4)."""
    answers: list[int] = Field(max_length=20)


class PracticeAnswers(BaseModel):
    """Bài thực hành trên số liệu thật (#100): mã, `key` của đề đã nhận và chỉ số lựa chọn từng câu."""
    symbol: str = Field(max_length=10)
    key: str = Field(max_length=32)
    answers: list[int] = Field(max_length=10)


class ProgressImport(BaseModel):
    """Tiến độ cũ ở localStorage của trình duyệt (trước #45)."""
    done: list[str] = Field(default_factory=list, max_length=MAX_IMPORT_LESSONS)
    last: LessonPosition | None = None


class RuleFields(BaseModel):
    kind: str = Field(max_length=32)
    value: float | None = None
    side: Literal["profit", "loss"] | None = None   # None: theo loại quy tắc
    sufficient: bool = False                        # "đạt là đủ"
    vol_min: float = Field(default=0.0, ge=0)       # quy tắc "đóng cửa dưới": khối lượng phiên xuống dưới mức (#38)
    min_sessions: int = Field(default=1, ge=1)      # quy tắc "đóng cửa dưới": số phiên nằm dưới liên tục
    period: int = Field(default=0, ge=0)            # chỉ với `below_sma_n`: chu kỳ SMA tự chọn


class NewRule(RuleFields):
    symbol: str = Field(min_length=1, max_length=10)


class RuleSetName(BaseModel):
    name: str = Field(min_length=1, max_length=RULE_SET_NAME_MAX)


class SymbolRuleSets(BaseModel):
    set_ids: list[int] = Field(default_factory=list, max_length=MAX_RULE_SETS)


# Phân tích cổ phiếu chỉ mở mã DEMO (`Settings.analysis_demo_only`): câu báo cho mã khác, giao diện hiện nguyên văn
DEMO_ONLY_MESSAGE = "Đang đàm phán nguồn dữ liệu, vui lòng thử lại sau!"


class CodedError(Exception):
    """Lỗi có mã máy đọc được: trả `{detail, code}` để giao diện xử lý riêng (chưa xác minh email, link hết hạn...)."""

    def __init__(self, status: int, detail: str, code: str) -> None:
        super().__init__(detail)
        self.status, self.detail, self.code = status, detail, code


def _symbol(raw: str) -> str:
    s = raw.strip().upper()
    if not SYMBOL_RE.match(s):
        raise HTTPException(422, "Mã cổ phiếu gồm 3–10 ký tự chữ hoặc số, ví dụ HPG.")
    return s


def _tf(raw: str) -> str:
    if raw in UNSUPPORTED_TF:
        raise HTTPException(422, f"Khung {UNSUPPORTED_TF[raw]} chưa được hỗ trợ: chưa có dữ liệu trong ngày và ngưỡng hiệu chỉnh.")
    if raw not in TIMEFRAMES:
        raise HTTPException(422, f"Khung thời gian không hợp lệ: {raw}. Chọn {', '.join(TIMEFRAMES)}.")
    return raw


def create_app(settings: Settings | None = None,
               client_factory: Callable[[], tuple[LLMClient | None, str]] | None = None,
               mailer_override: Mailer | None = None) -> FastAPI:
    settings = settings or Settings()
    redact_logs()   # cả khi uvicorn dựng app trong tiến trình con (--reload), #21
    cfg = load_app_config(settings)
    load_ltsr_config()   # khóa sai trong config/ltsr.yaml thì dừng ngay lúc khởi động
    store = AnalysisStore(settings, cfg, client_factory or default_client_factory(settings))
    symbol_names = load_symbols()     # tên công ty cho ô tìm cổ phiếu (#90), đọc một lần lúc dựng app
    @asynccontextmanager
    async def lifespan(app_: FastAPI) -> AsyncIterator[None]:
        # Khớp trong phiên (#85 giai đoạn 2): vòng chạy nền khi bật WYCKOFF_PAPER_LIVE; test dùng TestClient không `with`
        live = getattr(app_.state, "paper_live", None)
        task = asyncio.create_task(live.run()) if live is not None else None
        # Lệnh khớp cả ngày cho Bước giá (#89): nghe và ghi từ 09:00 khi bật nến realtime
        recorder = getattr(app_.state, "tick_recorder", None)
        tick_task = asyncio.create_task(recorder.run()) if recorder is not None else None
        try:
            yield
        finally:
            for t in (task, tick_task):
                if t is not None:
                    t.cancel()

    app = FastAPI(title="Paper2Pro", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None,
                  lifespan=lifespan)
    app.state.store = store
    telemetry.setup(app)   # Application Insights khi có APPLICATIONINSIGHTS_CONNECTION_STRING (docs/monitoring.md)
    # Thứ tự là thứ tự thẻ ở /khoa-hoc: Nhập môn trước, Wyckoff sau
    # Video trên R2 (docs/course.md#video-trên-r2): None khi chưa đủ cấu hình, mp4 trả từ đĩa như cũ
    r2_config = settings.r2()
    remote = r2_config is not None
    courses = {"nhap-mon": CourseStore(settings.intro_dir, Path(settings.course_slides_dir) / "nhap-mon", "nhap-mon",
                                       remote_video=remote),
               "co-ban": CourseStore(settings.fundamental_dir, Path(settings.course_slides_dir) / "co-ban", "co-ban",
                                     remote_video=remote),
               "wyckoff": CourseStore(settings.course_dir, settings.course_slides_dir, "wyckoff", remote_video=remote)}
    db = database(settings)   # Postgres (#49); thiếu WYCKOFF_DATABASE_URL thì không dựng app
    auth = Auth(settings.auth_user, settings.auth_password_hash, db,
                session_days=settings.auth_session_days, required=settings.auth_required)
    app.state.auth = auth
    # Đăng nhập bằng Google (#34): None khi chưa đặt khóa; test thay bằng client giả (không gọi mạng)
    app.state.google = google_oauth.make_client(settings.google_client_id, settings.google_client_secret,
                                                settings.public_url)
    # Đăng nhập bằng Facebook: None khi chưa đặt khóa; test thay bằng client giả
    app.state.facebook = facebook_oauth.make_client(settings.facebook_app_id, settings.facebook_app_secret,
                                                    settings.public_url)
    # Chủ dữ liệu một người dùng có từ trước #34: admin trong .env, hoặc `local` khi chưa bật đăng nhập
    if settings.signup_mode not in {"invite", "open", "off"}:
        raise AuthConfigError("WYCKOFF_SIGNUP phải là invite, open hoặc off.")
    owner = auth.user if auth.enabled else LOCAL_USER
    portfolios = PortfolioStore(db, owner, owner)
    stage_tally = StageTally()      # nút Quét lại cũng ghi lịch sử tỷ lệ giai đoạn (wyckoff/stage_breadth.py)
    scans = RecordingScanStore(db, owner, owner, stage_tally)
    scan_job = ScanJob(scans, scan_runner(settings, cfg, tally=stage_tally))
    app.state.scan_job = scan_job
    plans = load_plans(settings.plans_path)
    gateway = make_gateway(settings.payment_gateway, live=settings.payments_live,
                           payos=(settings.payos_client_id, settings.payos_api_key, settings.payos_checksum_key))
    tz = ZoneInfo(cfg.data.timezone)
    billing = BillingStore(db, now=lambda: datetime.now(tz))
    app.state.billing = billing
    course_progress = CourseProgressStore(db, now=lambda: datetime.now(tz))
    # Chi phí LLM và hạn mức hỏi Agent (#41, docs/llm-usage.md)
    llm_usage = UsageStore(db, now=lambda: datetime.now(tz), prices=load_prices(settings.llm_prices_path))
    app.state.llm_usage = llm_usage
    admin_store = AdminStore(db, now=lambda: datetime.now(tz))   # trang quản trị (#42, docs/admin.md)
    app.state.admin = admin_store

    def demo_exercises() -> list[dict[str, Any]]:
        """Đề mẫu tích lũy (DEMO) và phân phối (dữ liệu tổng hợp phía phân phối); đề nào lỗi thì bỏ, trang vẫn chạy."""
        out = []
        makers = [lambda: demo_exercise(run_analysis("DEMO", "1D", cfg, start=DEFAULT_START["1D"])),
                  lambda: demo_exercise(analyze(make_wyckoff_distribution(), cfg), DISTRIBUTION)]
        for make in makers:
            try:
                out.append(make())
            except Exception:  # noqa: BLE001
                logging.getLogger(__name__).exception("Không dựng được bài tập mẫu")
        return out

    # Bài tập đánh dấu sự kiện (#45, #55): đề mẫu và đề dựng bằng scripts/build_exercises.py
    exercise_banks = {"wyckoff": ExerciseBank(Path(settings.course_slides_dir) / "exercises.json", demo_exercises)}
    app.state.exercises = exercise_banks
    legal_docs = load_docs(settings.legal_operator, settings.legal_contact)
    consents = ConsentStore(db, legal_docs, now=lambda: datetime.now(tz))
    trials = TrialStore(db, lambda: datetime.now(tz), per_ip=settings.trial_per_ip, per_day=settings.trial_per_day)

    def trial_of(request: Request) -> Trial | None:
        """Phiên chơi thử còn hạn của yêu cầu; None khi máy chủ không bật chơi thử hoặc chưa bật đăng nhập."""
        if not (auth.enabled and settings.trial_enabled):
            return None
        return trials.get(request.cookies.get(TRIAL_COOKIE))

    def announce_signup(tasks: BackgroundTasks, account: Account, request: Request) -> None:
        """Báo admin có người dùng mới, chung kênh với góp ý (docs/accounts.md#báo-admin-khi-có-người-dùng-mới). Gọi ngay sau
        bước chứng minh email, trước khi nhận dữ liệu chơi thử. Gửi ở nền, lỗi không ảnh hưởng đăng ký."""
        hook = app.state.feedback_notifier
        if hook is None or not account.just_verified:
            return
        method = next((label for provider, label in ((google_oauth.PROVIDER, "Google"), (facebook_oauth.PROVIDER, "Facebook"))
                       if auth.identity(account, provider) is not None), "email")
        from_trial = trials.pending_for(account.login) is not None or trial_of(request) is not None
        tasks.add_task(hook.send, signup_text(account.email or account.login, account.created, account.status, tz,
                                              method=method, from_trial=from_trial))

    app.state.consents = consents
    app.state.gateway = gateway
    mailer: Mailer = mailer_override or make_mailer(settings.smtp_host, settings.smtp_port, settings.smtp_user,
                                                   settings.smtp_password, settings.smtp_from, settings.smtp_security)
    app.state.mailer = mailer
    limiter = RateLimiter()
    app.state.limiter = limiter

    def current_user() -> str:
        """Tài khoản của yêu cầu đang xử lý; chưa bật đăng nhập thì là `local`."""
        return (_CURRENT_LOGIN.get() or LOCAL_USER) if auth.enabled else LOCAL_USER

    def my_portfolio() -> PortfolioStore:
        return portfolios.for_user(current_user())

    reading_plans = ReadingPlanStore(db, owner)   # Kế hoạch của bạn (#106, docs/wyckoff-reading.md)
    chart_notes = ChartNoteStore(db, owner)  # ghi chú trên biểu đồ Phương pháp Wyckoff (#113)
    chart_drawings = ChartDrawingStore(db, owner)  # nét vẽ trên biểu đồ Phương pháp Wyckoff (#106)
    theses = ThesisStore(db, owner)          # luận điểm ở trang Phân tích cơ bản (#100, docs/financials.md)
    watchlists = WatchlistStore(db, owner)   # danh sách theo dõi (#43, docs/watchlist.md)
    paper_lists = ListStore(db, owner)       # danh mục tự tạo ở Bảng giá (#85)

    def my_reading_plans() -> ReadingPlanStore:
        return reading_plans.for_user(current_user())

    def my_watchlist() -> WatchlistStore:
        return watchlists.for_user(current_user())

    user_settings = SettingsStore(db, owner)   # cài đặt cá nhân (#73): giao diện

    def my_settings() -> SettingsStore:
        return user_settings.for_user(current_user())

    forward_tests = ForwardTestStore(db, owner)   # kiểm tra quy tắc bán (#60, docs/forward-test.md)

    def forward_store() -> ForwardTestStore:
        return forward_tests.for_user(current_user())

    def my_scans() -> ScanStore:
        return scans.for_user(current_user())

    def my_filter_alerts() -> FilterAlertStore:
        return FilterAlertStore(my_scans())

    channels = ChannelStore(db, owner, default_near=near_default())
    # Chưa cấu hình SMTP thì LogMailer in email ra log: không dùng cho cảnh báo (nội dung danh mục không vào log)
    alert_mailer: Mailer | None = None if isinstance(mailer, LogMailer) else mailer

    def my_channels() -> ChannelStore:
        return channels.for_user(current_user())

    def my_email() -> str | None:
        """Email đã xác minh của tài khoản đang đăng nhập; admin trong .env và chế độ không đăng nhập thì không có."""
        if not auth.enabled:
            return None
        account = auth.account_by_login(current_user())
        return account.email if account and account.active and account.email and account.verified_at else None

    def is_admin(user: str) -> bool:
        """Admin trong .env, tài khoản role admin, hoặc máy chủ chưa bật đăng nhập (chỉ chạy trên 127.0.0.1)."""
        if not auth.enabled or user == owner:
            return True
        account = auth.account_by_login(user)
        return account is not None and account.role == "admin"

    def require_admin() -> str:
        user = current_user()
        if not is_admin(user):
            raise CodedError(403, "Trang quản trị chỉ dành cho admin.", "admin_required")
        return user

    # Phân quyền theo hạng gói (#36, wyckoff/access.py): tính năng, chương khóa học, hạn mức hỏi Agent
    tiers = load_tiers(settings.plans_path)
    # Gói khách mời (#59): không bán nên không có trong `plans`, nhưng cần hạng quyền như mọi gói
    guest_plan = load_guest_plan(settings.plans_path)
    access = AccessPolicy(tiers, [*load_plans(settings.plans_path, include_disabled=True), *([guest_plan] if guest_plan else [])],
                          billing, is_admin)
    app.state.access = access

    # Số mã xem phân tích mỗi ngày (`analysis_max`, wyckoff/symbol_views.py): chỉ ghi với hạng có giới hạn
    symbol_views = SymbolViewStore(db, owner)

    def view_day() -> str:
        return datetime.now(ZoneInfo(cfg.data.timezone)).date().isoformat()

    def analysis_today(user: str) -> list[str] | None:
        """Mã đã xem phân tích hôm nay; None khi hạng không giới hạn."""
        if access.tier(user).analysis_max is None:
            return None
        return symbol_views.for_user(user).today(view_day())

    def claim_analysis(symbols: list[str]) -> None:
        """Ghi các mã sắp trả phân tích; vượt `analysis_max` thì 403 `view_limit`. DEMO và chỉ số không tính."""
        user = current_user()
        limit = access.tier(user).analysis_max
        counted = [s for s in dict.fromkeys(symbols) if s != DEMO_SYMBOL and not is_index(s, store.cfg)]
        if limit is None or not counted:
            return
        try:
            symbol_views.for_user(user).claim(counted, view_day(), datetime.now(ZoneInfo(cfg.data.timezone)).isoformat(), limit)
        except ViewLimitReached as exc:
            raise CodedError(403, access.view_limit_message(user, exc.viewed, plans), "view_limit") from exc

    def demo_only(user: str | None = None) -> bool:
        """Phân tích cổ phiếu chỉ cho mã DEMO với tài khoản này (`WYCKOFF_ANALYSIS_DEMO_ONLY`, admin được miễn)."""
        return bool(auth.enabled and settings.analysis_demo_only and not is_admin(user or current_user()))

    def shown_symbols(user: str, symbols: list[str] | tuple[str, ...]) -> set[str] | None:
        """Mã trong `symbols` được hiện giai đoạn, pha ở các danh sách theo dõi; None khi không giới hạn. DEMO luôn hiện; chỉ số và
        mã đã xem hôm nay chỉ hiện khi tài khoản không bị giới hạn ở mã DEMO."""
        if demo_only(user):
            return {DEMO_SYMBOL}
        viewed = analysis_today(user)
        return None if viewed is None else {DEMO_SYMBOL, *viewed, *(s for s in symbols if is_index(s, store.cfg))}

    def require_demo(symbols: list[str]) -> None:
        """Mã khác DEMO (kể cả chỉ số) trả 403 `demo_only` khi chỉ mở mã DEMO; gọi trước khi phân tích, không tốn công."""
        if any(s != DEMO_SYMBOL for s in symbols) and demo_only():
            raise CodedError(403, DEMO_ONLY_MESSAGE, "demo_only")

    def access_view(user: str) -> dict[str, Any]:
        """Quyền của người dùng kèm các mã đã xem phân tích hôm nay (`analysis_today`)."""
        return {**access.view(user), "analysis_today": analysis_today(user)}

    def ask_tier(user: str) -> tuple[str, AskQuota | None]:
        """Hạng hạn mức hỏi Agent: admin (không giới hạn) hoặc hạng của gói còn hạn (`free` khi không có gói)."""
        tier = access.tier(user)
        return tier.id, tier.ask_quota

    def budget_blocked() -> str | None:
        """Lý do không gọi LLM khi tổng chi phí hôm nay đã chạm trần WYCKOFF_LLM_DAILY_BUDGET_USD."""
        budget = settings.llm_daily_budget_usd
        if budget > 0:
            spent = llm_usage.spent_today()
            if spent >= budget:
                logger.warning("Chi phí LLM hôm nay %.4f USD đã chạm trần %.2f USD: dùng trả lời theo mẫu", spent, budget)
                return "đã chạm trần chi phí LLM trong ngày"
        return None

    def env_sender():
        """Chat trong .env (TELEGRAM_CHAT_ID) chỉ thuộc về chủ hệ thống, không bao giờ dùng cho người khác."""
        return telegram_from_env() if current_user() == owner else None

    def my_alert_channels():
        return user_channels(my_channels().settings(), bot=telegram_bot_from_env(), env_sender=env_sender(),
                             mailer=alert_mailer, email=my_email())

    def alert_settings_view() -> dict[str, Any]:
        cfg, bot, env, email = my_channels().settings(), telegram_bot_from_env(), env_sender(), my_email()
        return {"telegram": {"can_link": bot is not None, "linked": bool(cfg.telegram_chat_id), "name": cfg.telegram_name,
                             "linked_at": cfg.telegram_linked_at, "enabled": cfg.telegram_enabled,
                             # Chủ hệ thống chưa tự liên kết: vẫn nhận ở chat đặt trong .env như trước #44
                             "via_env": not cfg.telegram_chat_id and env is not None},
                "email": {"address": email, "available": bool(email) and alert_mailer is not None, "enabled": cfg.email_enabled,
                          "smtp": alert_mailer is not None},
                "near_enabled": cfg.near_enabled, "forward_enabled": cfg.forward_enabled,
                "fills": fills_view(cfg)}

    def fills_view(cfg: Any) -> dict[str, Any]:
        """Báo lệnh DNSE khớp (#75): bật được khi gói có tính năng `broker` và đã kết nối DNSE."""
        allowed = access.allows(current_user(), "broker")
        connected = allowed and my_broker().link() is not None
        return {"enabled": cfg.fills_enabled, "since": cfg.fills_since, "allowed": allowed, "connected": connected}

    def holding(symbol: str, body: HoldingFields) -> Holding:
        if body.bought_on > datetime.now(ZoneInfo(cfg.data.timezone)).date():
            raise HTTPException(422, "Ngày mua không được sau hôm nay.")
        return Holding(symbol, body.quantity, body.cost, body.bought_on.isoformat())

    def checked_rule(kind: str, value: float | None, vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> float | None:
        if (value is not None and not math.isfinite(value)) or not math.isfinite(vol_min):
            raise HTTPException(422, "Giá trị của quy tắc không hợp lệ.")
        error = validate_rule(kind, value, vol_min, min_sessions, period)
        if error:
            raise HTTPException(422, error)
        return normalize_rule_value(kind, value)

    def held(symbol: str) -> Holding:
        h = next((x for x in my_portfolio().list() if x.symbol == symbol), None)
        if h is None:
            raise HTTPException(404, f"{symbol} không có trong danh mục.")
        return h

    # Khai báo trước security_headers để phản hồi 401 cũng có các header bảo mật
    @app.middleware("http")
    async def require_login(request: Request, call_next):
        path = request.url.path
        if auth.enabled and not is_public_path(path):
            account = auth.session_account(request.cookies.get(COOKIE_NAME))
            if account is None:
                trial = trial_of(request)
                if trial is None:
                    return JSONResponse({"detail": "Chưa đăng nhập hoặc phiên đã hết hạn."}, status_code=401)
                if not trial_allows(request.method, path, settings.realtime and settings.realtime_trial):
                    return JSONResponse({"detail": "Đăng ký tài khoản miễn phí để dùng mục này.", "code": TRIAL_LIMITED},
                                        status_code=401)
                _CURRENT_LOGIN.set(trial.user_key)   # chơi thử: không cần đồng ý văn bản, không có gói
                telemetry.set_user(trial.user_key)
                telemetry.mark_active(trial.user_key, "trial")
                return await call_next(request)
            _CURRENT_LOGIN.set(account.login)
            telemetry.set_user(account.login)   # ID băm HMAC vào span request (docs/monitoring.md)
            telemetry.mark_active(account.login, "account")   # cohort D1, D7, D30 (docs/monitoring.md#sự-kiện-nghiệp-vụ)
            # Đã đăng nhập nhưng chưa đồng ý điều khoản bản hiện hành: chỉ mở các route văn bản và đồng ý
            if path not in CONSENT_FREE_PATHS and consents.pending(account.login):
                return JSONResponse({"detail": "Cần đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư.",
                                     "code": CONSENT_REQUIRED}, status_code=403)
            # Hai lớp (#78): khi máy chủ bắt buộc, admin và mọi route DNSE cần tài khoản đã bật
            if (settings.mfa_enforce and not account.mfa and path not in MFA_FREE_PATHS
                    and (path.startswith("/api/broker/") or is_admin(account.login))):
                return JSONResponse({"detail": "Cần bật xác thực hai lớp ở trang Tài khoản trước.",
                                     "code": MFA_SETUP_REQUIRED}, status_code=403)
            # Tính năng cần gói (#36): dữ liệu vẫn giữ, chỉ chặn đọc và sửa tới khi có gói phù hợp
            need = requirement(path)
            if need and not access.allows(account.login, *need):
                feature, chapter = need
                return JSONResponse({"detail": access.message(feature, chapter, plans), "code": PLAN_REQUIRED,
                                     "feature": feature, "chapter": chapter}, status_code=403)
        return await call_next(request)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        if not request.url.path.startswith("/api/docs"):
            resp.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        return resp

    @app.exception_handler(CodedError)
    async def coded_error(_: Request, exc: CodedError) -> JSONResponse:
        return JSONResponse({"detail": exc.detail, "code": exc.code}, status_code=exc.status)

    @app.exception_handler(DataUnavailable)
    async def data_unavailable(_: Request, exc: DataUnavailable) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=exc.status)

    @app.get("/", include_in_schema=False)
    def index() -> RedirectResponse:
        return RedirectResponse("/api/docs")

    @app.get("/api/status")
    def system_status_route(response: Response) -> dict[str, Any]:
        """Công khai: chỉ nhãn ok từng thành phần (database, dữ liệu giá). 503 khi database không trả lời."""
        res = system_status(db, settings.cache_dir, datetime.now())
        if res["status"] == "down":
            response.status_code = 503
        return res

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        client, reason = store.client()
        return {"status": "ok", "llm": client is not None, "llm_reason": reason or None,
                "default_symbol": settings.default_symbol, "timeframes": list(TIMEFRAMES)}

    def session_view(account: Account | None, trial: Trial | None = None) -> dict[str, Any]:
        return {"enabled": auth.enabled, "authenticated": account is not None or not auth.enabled,
                "trial": {"name": trial.name, "expires": trial.expires} if trial and account is None else None,
                "trial_enabled": auth.enabled and settings.trial_enabled,
                # Cổ phiếu, Lọc cổ phiếu, Danh mục còn "Sắp ra mắt" với tài khoản này (giao diện khóa menu và trang)
                "soon_pages": bool(auth.enabled and settings.soon_pages and account and account.role != "admin"),
                # Phân tích cổ phiếu mở nhưng chỉ có mã DEMO (chờ hợp đồng nguồn dữ liệu); admin không bị giới hạn
                "analysis_demo_only": bool(auth.enabled and settings.analysis_demo_only and account and account.role != "admin"),
                # Vốn ảo cho trang Bắt đầu (#88); paper_cfg khai báo ở phần Đầu tư giả lập bên dưới
                "trial_capital": paper_cfg.capital_vnd if auth.enabled and settings.trial_enabled else None,
                "username": account.login if account else None,
                "email": account.email if account else None,
                "role": account.role if account else None,
                "signup": settings.signup_mode if auth.enabled else "off",
                "consent_pending": bool(account and consents.pending(account.login)),
                "mfa": bool(account and account.mfa),
                # Đăng nhập bằng Google (#34): máy chủ đã đặt OAuth client; tài khoản đã có mật khẩu chưa (chỉ có Google
                # thì hộp Xác nhận lại dùng Google thay mật khẩu)
                "google": auth.enabled and app.state.google is not None,
                "facebook": auth.enabled and app.state.facebook is not None,
                "has_password": bool(account and has_password(account)),
                # Giao diện chuyển về trang Tài khoản để bật hai lớp (#78); API vẫn tự chặn bằng 403
                "mfa_setup_required": bool(account and settings.mfa_enforce and not account.mfa and is_admin(account.login)),
                # Tên hiển thị và ảnh đại diện cho thanh trên cùng; chơi thử không có hồ sơ
                "profile": profile_view(user_settings.for_user(account.login).profile()) if account
                else profile_view(user_settings.profile()) if not auth.enabled else None}

    def profile_view(p: Profile) -> dict[str, Any]:
        """Hồ sơ hiển thị cho giao diện; ảnh tải lên đọc qua /api/account/avatar, `v` đổi khi đổi ảnh."""
        preset = p.avatar[7:] if p.avatar and p.avatar.startswith("preset:") else None
        kind = "image" if p.avatar == "image" else "preset" if preset else "initials"
        version = urllib.parse.quote(p.updated or "")
        return {"display_name": p.display_name,
                "avatar": {"kind": kind, "preset": preset,
                           "url": f"/api/account/avatar?v={version}" if kind == "image" else None}}

    def set_theme_cookie(response: Response, theme: str) -> None:
        # Giao diện web đọc cookie này ở server để đặt <html data-theme> trước khi vẽ (#73); chỉ có tên giao diện
        response.set_cookie(THEME_COOKIE, theme, max_age=THEME_COOKIE_MAX_AGE, path="/", httponly=True,
                            samesite="lax", secure=settings.auth_cookie_secure)

    def set_session_cookie(response: Response, account: Account, *, mfa: bool = False) -> None:
        response.set_cookie(COOKIE_NAME, auth.create_session(account, mfa=mfa), max_age=auth.max_age, path="/",
                            httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
        set_theme_cookie(response, user_settings.for_user(account.login).get().theme)   # máy mới nhận giao diện đã lưu

    def client_ip(request: Request) -> str:
        # Mọi lưu lượng đi qua Cloudflare Tunnel rồi Next.js (không cổng nào mở ra ngoài, docker-compose.azure.yml).
        # Cloudflare luôn ghi đè CF-Connecting-IP bằng địa chỉ thật nên người gọi không giả được; X-Forwarded-For
        # thì phần đầu do người gọi tự điền, chỉ dùng khi chạy không có Cloudflare (máy phát triển).
        cf = request.headers.get("cf-connecting-ip", "").strip()
        if cf:
            return cf
        forwarded = request.headers.get("x-forwarded-for", "")
        return (forwarded.split(",")[0].strip() or (request.client.host if request.client else "")) or "?"

    def throttle(key: str, limit: int, window: float, message: str = "Thử quá nhiều lần.") -> None:
        wait = limiter.hit(key, limit, window)
        if wait:
            raise HTTPException(429, f"{message} Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})

    def require_accounts() -> None:
        if not auth.enabled:
            raise HTTPException(409, "Máy chủ chưa bật đăng nhập (chưa đặt WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH).")

    # Xác thực hai lớp (#78, docs/accounts.md#xác-thực-hai-lớp). Khóa TOTP mã hóa bằng WYCKOFF_DATA_KEY (sealed.py)
    mfa_secrets = SecretStore(db, owner)
    app.state.mfa_clock = time.time   # test thay để điều khiển bước TOTP

    def secret_call(fn: Callable[[], Any]) -> Any:
        try:
            return fn()
        except DataKeyMissing as exc:
            raise CodedError(503, "Máy chủ chưa đặt khóa dữ liệu (WYCKOFF_DATA_KEY) nên chưa bật được xác thực hai lớp.",
                             "data_key_missing") from exc
        except SecretUnreadable as exc:
            raise CodedError(409, "Không đọc được khóa hai lớp đã lưu. Liên hệ admin để đặt lại.", "mfa_unreadable") from exc

    def second_factor(account: Account, code: str) -> str:
        """Kiểm mã TOTP (mỗi mã dùng một lần) hoặc mã khôi phục; sai thì 400, sai 5 lần trong 5 phút thì khóa tạm.
        Trả `totp` hoặc `recovery`."""
        key = f"mfa-fail:{account.login}"
        wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 5)
        if wait:
            raise HTTPException(429, f"Sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
        if mfa_lib.is_totp_code(code):
            kind = "totp"
            secret = secret_call(lambda: mfa_secrets.for_user(account.login).get(mfa_lib.SECRET_KIND))
            step = mfa_lib.match_step(secret.reveal(), code, app.state.mfa_clock()) if secret else None
            ok = step is not None and auth.mfa_use_step(account.id, step)
        else:
            kind = "recovery"
            ok = auth.mfa_use_recovery(account.id, mfa_lib.hash_recovery(code))
        if not ok:
            limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 5)
            raise CodedError(400, "Mã không đúng hoặc đã được dùng.", "mfa_code_invalid")
        limiter.reset(key)
        return kind

    def require_recent(request: Request) -> None:
        """Thao tác nhạy cảm (#78): phải nhập mật khẩu hoặc mã hai lớp trong 10 phút qua (đăng nhập cũng tính)."""
        if auth.enabled and not auth.recent(request.cookies.get(COOKIE_NAME), mfa_lib.REAUTH_SECONDS):
            raise CodedError(403, "Xác nhận lại bằng mã hai lớp hoặc mật khẩu để tiếp tục.", "reauth_required")

    def mfa_required_for(account: Account) -> bool:
        """Tài khoản không được tắt hai lớp khi máy chủ bắt buộc: admin, hoặc đang kết nối DNSE."""
        return settings.mfa_enforce and (is_admin(account.login) or brokers.for_user(account.login).link() is not None)

    def mfa_view(account: Account) -> dict[str, Any]:
        return {"available": True, **auth.mfa_status(account), "required": mfa_required_for(account),
                "enforced": settings.mfa_enforce}

    def clear_mfa_cookie(response: Response) -> None:
        response.delete_cookie(MFA_COOKIE, path="/api/auth", httponly=True, samesite="lax",
                               secure=settings.auth_cookie_secure)

    def link(path: str, token: str) -> str:
        return f"{settings.public_url}{path}?token={token}"

    def mail(tasks: BackgroundTasks, to: str, email: email_templates.Email) -> None:
        """Email tài khoản (#98): hai phần chữ thường và HTML, gửi ở nền."""
        tasks.add_task(mailer.send, to, email.subject, email.text, email.html)

    def send_verify(tasks: BackgroundTasks, account: Account) -> None:
        url = link("/xac-minh-email", auth.issue_token(account, "verify"))
        mail(tasks, account.email or account.login, email_templates.verify_email(settings.public_url, url))

    def send_exists(tasks: BackgroundTasks, account: Account) -> None:
        mail(tasks, account.email or account.login, email_templates.account_exists(settings.public_url))

    def send_reset(tasks: BackgroundTasks, account: Account) -> None:
        url = link("/dat-lai-mat-khau", auth.issue_token(account, "reset"))
        mail(tasks, account.email or account.login, email_templates.reset_password(settings.public_url, url))

    def guest_line() -> str | None:
        return (f"Tài khoản được dùng thử gói {guest_plan.name} {guest_plan.days} ngày kể từ khi kích hoạt."
                if guest_plan else None)

    def send_invite(tasks: BackgroundTasks, email: str, code: str) -> None:
        mail(tasks, email, email_templates.invite_approved(settings.public_url, code, REQUEST_INVITE_HOURS, guest_line()))

    # Kích hoạt bằng mã mời tự gửi (#98, docs/accounts.md#kích-hoạt-bằng-mã-mời) ---------------------------------

    def invite_gate() -> bool:
        """Chế độ mã mời: tài khoản mới phải nhập mã tự gửi tới email đã xác minh mới vào được hệ thống."""
        return settings.signup_mode == "invite"

    def invite_full() -> bool:
        return bool(settings.invite_cap) and auth.activated_count() >= settings.invite_cap

    def send_activation(tasks: BackgroundTasks, account: Account) -> str:
        """Gửi mã mời mới tới email của tài khoản đang chờ. Trả `sent`, `full` (đủ chỗ: không tạo mã, ghi danh sách
        chờ) hoặc `wait` (vừa gửi, chưa được gửi lại; mã cũ vẫn dùng được)."""
        if invite_full():
            auth.join_waitlist(account.email or account.login)
            return "full"
        if limiter.blocked(f"activate-mail:{account.login}", 1, 60) or limiter.blocked(
                f"activate-mail-h:{account.login}", 5, 3600):
            return "wait"
        code = auth.issue_activation_code(account, cap=settings.invite_cap, guest_days=guest_plan.days if guest_plan else 0)
        if code is None:
            auth.join_waitlist(account.email or account.login)
            return "full"
        limiter.hit(f"activate-mail:{account.login}", 1, 60)
        limiter.hit(f"activate-mail-h:{account.login}", 5, 3600)
        mail(tasks, account.email or account.login,
             email_templates.activation_code(settings.public_url, code, ACTIVATE_TTL // 3600, guest_line()))
        return "sent"

    def set_activate_cookie(response: Response, token: str) -> None:
        response.set_cookie(ACTIVATE_COOKIE, token, max_age=ACTIVATE_TTL, path=ACTIVATE_PATH, httponly=True,
                            samesite="lax", secure=settings.auth_cookie_secure)

    def send_decoy(tasks: BackgroundTasks, account: Account) -> str:
        """Như `send_activation` cho email đã có tài khoản: cùng kết quả, cùng nhịp chờ, nhưng gửi thư báo đã có tài khoản."""
        full = invite_full()
        if limiter.blocked(f"decoy-mail:{account.login}", 1, 60) or limiter.blocked(f"decoy-mail-h:{account.login}", 5, 3600):
            return "full" if full else "wait"
        limiter.hit(f"decoy-mail:{account.login}", 1, 60)
        limiter.hit(f"decoy-mail-h:{account.login}", 5, 3600)
        send_exists(tasks, account)
        return "full" if full else "sent"

    def decoy_account(request: Request) -> Account | None:
        """Cookie kích hoạt của lần đăng ký bằng email đã có tài khoản: trang nhập mã trả lời y như email mới để không lộ
        email nào đã đăng ký, nhưng không mã nào đúng."""
        return auth.peek_token(request.cookies.get(ACTIVATE_COOKIE) or "", "activate_decoy")

    def start_activation(response: Response, tasks: BackgroundTasks, account: Account) -> dict[str, Any]:
        """Tài khoản chờ mã mời: đặt cookie cho trang /kich-hoat và gửi mã."""
        set_activate_cookie(response, auth.issue_token(account, "activate"))
        outcome = send_activation(tasks, account)
        return {**session_view(None), "authenticated": False, ACTIVATION_REQUIRED: True, "full": outcome == "full"}

    def mask_email(email: str) -> str:
        name, _, domain = email.partition("@")
        return f"{name[:1]}***@{domain}" if domain else "***"

    def activation_account(request: Request) -> tuple[Account, str]:
        token = request.cookies.get(ACTIVATE_COOKIE) or ""
        account = auth.peek_token(token, "activate")
        if account is None or not account.awaiting_invite:
            raise CodedError(401, "Phiên kích hoạt đã hết hạn. Đăng nhập lại để nhận mã mới.", "activation_expired")
        return account, token

    def clear_activate_cookie(response: Response) -> None:
        response.delete_cookie(ACTIVATE_COOKIE, path=ACTIVATE_PATH, httponly=True, samesite="lax",
                               secure=settings.auth_cookie_secure)

    @app.get(ACTIVATE_PATH)
    def activate_info(request: Request) -> dict[str, Any]:
        """Trang Kích hoạt: email (che bớt) đã nhận mã, đã đủ chỗ chưa. Không có cookie hay hết hạn thì 401."""
        require_accounts()
        throttle(f"token-ip:{client_ip(request)}", 30, 900)
        decoy = decoy_account(request)
        if decoy is not None:
            return {"email": mask_email(decoy.email or decoy.login), "full": invite_full(), "hours": ACTIVATE_TTL // 3600,
                    "consent": False}
        account, _ = activation_account(request)
        return {"email": mask_email(account.email or ""), "full": invite_full(), "hours": ACTIVATE_TTL // 3600,
                "consent": bool(consents.pending(account.login))}

    @app.post(f"{ACTIVATE_PATH}/resend")
    def activate_resend(body: ConfirmBody, request: Request, tasks: BackgroundTasks) -> dict[str, Any]:
        require_accounts()
        throttle(f"resend-ip:{client_ip(request)}", 10, 3600)
        decoy = decoy_account(request)
        if decoy is not None:
            outcome = send_decoy(tasks, decoy)
        else:
            account, _ = activation_account(request)
            outcome = send_activation(tasks, account)
        if outcome == "wait":
            raise HTTPException(429, "Mã vừa được gửi. Chờ một phút rồi thử lại, và kiểm tra cả hộp thư Spam.")
        return {"sent": outcome == "sent", "full": outcome == "full"}

    @app.post(ACTIVATE_PATH)
    def activate(body: ActivateBody, request: Request, response: Response, tasks: BackgroundTasks) -> dict[str, Any]:
        """Nhập mã mời: đúng thì tài khoản vào nhóm thử nghiệm (#98) và đăng nhập luôn."""
        require_accounts()
        throttle(f"activate-ip:{client_ip(request)}", 30, 900)
        decoy = decoy_account(request)
        if decoy is not None:
            key = f"decoy-fail:{decoy.login}"
            wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 15)
            if wait:
                raise HTTPException(429, f"Nhập sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
            limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 15)
            raise CodedError(400, INVALID_INVITE, "invite_invalid")
        account, token = activation_account(request)
        proven = account.verified_at is not None
        need_consent = bool(consents.pending(account.login))
        if need_consent and body.versions != {d.slug: d.version for d in legal_docs.values()}:
            raise CodedError(409, "Đọc và đồng ý điều khoản trước khi kích hoạt. Tải lại trang nếu văn bản vừa có bản mới.",
                             "consent_required")
        key = f"activate-fail:{account.login}"
        wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 15)
        if wait:
            raise HTTPException(429, f"Nhập sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
        try:
            account = auth.activate(account, body.code, cap=settings.invite_cap, token=token)
        except ActivationError as exc:
            if exc.code == "invalid":
                limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 15)
                raise CodedError(400, str(exc), "invite_invalid") from None
            if exc.code == "full":
                auth.join_waitlist(account.email or account.login)
                raise CodedError(409, str(exc), "invite_cap_full") from None
            raise CodedError(401, str(exc), "activation_expired") from None
        limiter.reset(key)
        if need_consent and body.versions is not None:
            consents.accept(account.login, body.versions)
            if body.share:
                shares.signed_up(body.share)
        auth.consume_token(token, "activate")
        if not proven:   # mã gửi tới email vừa chứng minh email
            telemetry.track_event("email_verified", account.login, method="code")
            announce_signup(tasks, account, request)
        telemetry.track_event("account_activated", account.login)
        clear_activate_cookie(response)
        grant_guest(account)
        pending = trials.pending_for(account.login)   # đăng ký từ phiên chơi thử (#88): nhận dữ liệu lúc kích hoạt
        claimed = take_trial(pending, account.login) if pending is not None else None
        clear_trial_cookie(response)
        set_session_cookie(response, account)
        return {**session_view(account), "trial_claimed": claimed}

    def grant_guest(account: Account) -> None:
        """Tài khoản đăng ký bằng mã mời vừa kích hoạt: cộng gói khách mời một lần (#59)."""
        days = auth.claim_guest_days(account) if guest_plan else 0
        if days and guest_plan:
            billing.grant(account.login, guest_plan, days, source="guest")

    @app.get("/api/auth/session")
    def auth_session(request: Request) -> dict[str, Any]:
        account = auth.session_account(request.cookies.get(COOKIE_NAME))
        return session_view(account, None if account else trial_of(request))

    @app.get("/api/telemetry")
    def telemetry_config(request: Request) -> dict[str, Any]:
        """SDK Application Insights của trình duyệt (docs/monitoring.md#trình-duyệt): rỗng khi máy chủ chưa bật.
        Không cần đăng nhập để bắt cả lỗi ở trang đăng nhập; ID ẩn danh chỉ có khi đã đăng nhập hoặc đang chơi thử."""
        account = auth.session_account(request.cookies.get(COOKIE_NAME))
        trial = None if account else trial_of(request)
        return telemetry.browser_config(account.login if account else trial.user_key if trial else None)

    def clear_trial_cookie(response: Response) -> None:
        response.delete_cookie(TRIAL_COOKIE, path="/", httponly=True, samesite="lax", secure=settings.auth_cookie_secure)

    def take_trial(trial: Trial, login: str) -> bool:
        """Chuyển dữ liệu Đầu tư giả lập của phiên chơi thử sang `login` (chỉ khi tài khoản ảo của người đó chưa có lệnh)."""
        now = datetime.now(tz)
        mine = papers.for_user(login)
        if not mine.claim(trial.user_key, now):
            return False
        trials.mark_claimed(trial, login)
        mine.log_event("claim", now)
        telemetry.track_event("trial_claimed", login)
        return True

    def claim_on_login(request: Request, response: Response, account: Account) -> dict[str, Any]:
        """Đăng nhập từ phiên chơi thử: nhận dữ liệu nếu được; phiên chơi thử kết thúc dù nhận được hay không."""
        trial = trial_of(request)
        if trial is None:
            return {}
        clear_trial_cookie(response)
        return {"trial_claimed": take_trial(trial, account.login)}

    @app.post(TRIAL_START_PATH)
    def trial_start(body: TrialStart, request: Request, response: Response) -> dict[str, Any]:
        """Bắt đầu chơi thử (#88): chỉ cần tên hiển thị. Phiên hết hạn lúc 23:59:59 hôm nay (giờ Việt Nam)."""
        if not (auth.enabled and settings.trial_enabled):
            raise HTTPException(404, "Máy chủ chưa mở chơi thử.")
        if auth.session_account(request.cookies.get(COOKIE_NAME)) is not None:
            raise HTTPException(409, "Bạn đã đăng nhập.")
        throttle(f"trial-ip:{client_ip(request)}", 20, 3600, "Thử quá nhiều lần, chờ một lúc rồi thử lại.")
        try:
            token, trial = trials.start(body.name, client_ip(request))
        except TrialError as exc:
            raise HTTPException(422, str(exc)) from None
        now = datetime.now(tz)
        response.set_cookie(TRIAL_COOKIE, token, max_age=max(60, int((end_of_day(now) - now).total_seconds())), path="/",
                            httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
        papers.for_user(trial.user_key).log_event("trial", now)
        telemetry.track_event("trial_started", trial.user_key)
        return {"name": trial.name, "expires": trial.expires}

    @app.post("/api/auth/login")
    def auth_login(body: LoginBody, request: Request, response: Response, tasks: BackgroundTasks) -> dict[str, Any]:
        require_accounts()
        key = f"login-fail:{normalize_email(body.username)}"
        wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS)
        if wait:
            raise HTTPException(429, f"Sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
        throttle(f"login-ip:{client_ip(request)}", 30, 300)
        account = auth.authenticate(body.username, body.password)
        if account is None or account.status == "locked":
            limiter.hit(key, MAX_FAILURES, LOCK_SECONDS)
            raise HTTPException(401, "Email hoặc mật khẩu không đúng.")
        if account.status == "pending":   # đúng mật khẩu nên báo được lý do
            raise CodedError(403, "Email chưa được xác minh. Mở link trong email hoặc gửi lại link.", "email_unverified")
        limiter.reset(key)
        if account.awaiting_invite:   # #98: đúng mật khẩu nhưng chưa nhập mã mời: gửi mã, sang trang Kích hoạt
            return start_activation(response, tasks, account)
        if account.mfa:   # bước hai (#78): chưa tạo phiên, chỉ đặt cookie chờ mã trong MFA_TTL giây
            response.set_cookie(MFA_COOKIE, auth.issue_token(account, "mfa"), max_age=MFA_TTL, path="/api/auth",
                                httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
            return {**session_view(None), "authenticated": False, "mfa_required": True}
        set_session_cookie(response, account)
        return {**session_view(account), **claim_on_login(request, response, account)}

    @app.post("/api/auth/login/mfa")
    def auth_login_mfa(body: CodeBody, request: Request, response: Response) -> dict[str, Any]:
        """Bước hai của đăng nhập: mã 6 số hoặc mã khôi phục. Cookie chờ mã dùng một lần."""
        require_accounts()
        throttle(f"mfa-ip:{client_ip(request)}", 30, 300)
        token = request.cookies.get(MFA_COOKIE) or ""
        account = auth.peek_token(token, "mfa")
        if account is None or not account.active or not account.mfa:
            raise CodedError(401, "Bước đăng nhập đã hết hạn. Nhập lại email và mật khẩu.", "mfa_challenge_expired")
        second_factor(account, body.code)
        if auth.consume_token(token, "mfa") is None:
            raise CodedError(401, "Bước đăng nhập đã hết hạn. Nhập lại email và mật khẩu.", "mfa_challenge_expired")
        clear_mfa_cookie(response)
        set_session_cookie(response, account, mfa=True)
        return {**session_view(account), **claim_on_login(request, response, account)}

    @app.post("/api/auth/reauth")
    def auth_reauth(body: ReauthBody, request: Request) -> dict[str, Any]:
        """Xác nhận lại (#78): mã hai lớp khi đã bật, không thì mật khẩu. Có hiệu lực REAUTH_SECONDS giây."""
        require_accounts()
        account, token = session_or_401(request)
        if account.mfa:
            if not body.code:
                raise CodedError(400, "Nhập mã trong ứng dụng xác thực.", "mfa_code_required")
            second_factor(account, body.code)
        else:
            key = f"reauth-fail:{account.login}"
            wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 5)
            if wait:
                raise HTTPException(429, f"Sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
            if not body.password or auth.authenticate(account.login, body.password) is None:
                limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 5)
                raise CodedError(400, "Mật khẩu không đúng.", "wrong_password")
            limiter.reset(key)
        at = auth.mark_reauth(token, mfa=account.mfa)
        until = datetime.fromtimestamp(at + mfa_lib.REAUTH_SECONDS, tz).isoformat(timespec="seconds")
        return {"reauth_until": until}

    @app.post("/api/auth/logout", status_code=204)
    def auth_logout(request: Request, response: Response) -> None:
        auth.logout(request.cookies.get(COOKIE_NAME))
        clear_mfa_cookie(response)
        clear_trial_cookie(response)
        response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=settings.auth_cookie_secure)

    # Đăng ký tài khoản (#34) ----------------------------------------------------

    @app.post("/api/auth/signup", status_code=202)
    def auth_signup(body: SignupBody, request: Request, response: Response, tasks: BackgroundTasks) -> dict[str, Any]:
        """Luôn trả cùng một kết quả dù email đã có tài khoản hay chưa; email đã có thì gửi thư báo thay vì tạo mới. Chế độ
        mã mời: gửi thẳng mã mời tới email và sang trang nhập mã, nhập đúng thì email coi như đã xác minh."""
        require_accounts()
        if settings.signup_mode == "off":
            raise HTTPException(403, "Đăng ký đang tạm đóng.")
        throttle(f"signup-ip:{client_ip(request)}", 5, 3600)
        if body.versions != {d.slug: d.version for d in legal_docs.values()}:
            raise HTTPException(409, "Văn bản điều khoản đã có bản mới. Tải lại trang để đọc bản hiện hành.")
        trial = trial_of(request)   # đăng ký từ phiên chơi thử (#88): không cần mã mời
        try:
            check_signup(body.email, body.password)
            # Trước khi ghi: đăng ký lại một email chưa xác minh thay mật khẩu của lần trước
            throttle(f"mail:{normalize_email(body.email)}", 3, 900, "Đã gửi nhiều email tới địa chỉ này.")
            account, existed = auth.signup(body.email, body.password, None, awaiting=invite_gate())
        except SignupError as exc:
            raise HTTPException(422, str(exc)) from None
        if invite_gate():
            if not account.unproven:
                set_activate_cookie(response, auth.issue_token(account, "activate_decoy"))
                return {"sent": True, ACTIVATION_REQUIRED: True, "full": send_decoy(tasks, account) == "full"}
            if not existed:
                telemetry.track_event("signup", account.login, method="email", from_trial=trial is not None)
                if body.share:
                    shares.signed_up(body.share)
            consents.accept(account.login, body.versions)
            if trial is not None:
                trials.mark_signup(trial, account.login)   # nhận dữ liệu chơi thử khi nhập đúng mã
            return {"sent": True, ACTIVATION_REQUIRED: True, "full": start_activation(response, tasks, account)["full"]}
        if not existed:
            telemetry.track_event("signup", account.login, method="email", from_trial=trial is not None)
            consents.accept(account.login, body.versions)
            if body.share:
                shares.signed_up(body.share)
            if trial is not None:
                trials.mark_signup(trial, account.login)   # nhận dữ liệu chơi thử khi xác minh email
            send_verify(tasks, account)
        elif account.status == "pending":
            send_verify(tasks, account)
        else:
            send_exists(tasks, account)
        return {"sent": True}

    @app.post("/api/auth/verify")
    def auth_verify(body: TokenBody, request: Request, response: Response, tasks: BackgroundTasks) -> dict[str, Any]:
        require_accounts()
        throttle(f"token-ip:{client_ip(request)}", 20, 900)
        account = auth.verify_email(body.token, awaiting=invite_gate())
        if account is None:
            raise CodedError(400, "Link không còn hiệu lực.", "invalid_token")
        telemetry.track_event("email_verified", account.login, method="email")
        announce_signup(tasks, account, request)
        if account.awaiting_invite:   # #98: email đã xác minh, gửi mã mời; dữ liệu chơi thử nhận lúc kích hoạt
            return start_activation(response, tasks, account)
        grant_guest(account)
        pending = trials.pending_for(account.login)
        claimed = take_trial(pending, account.login) if pending is not None else None
        set_session_cookie(response, account)
        clear_trial_cookie(response)
        return {**session_view(account), "trial_claimed": claimed}

    @app.post("/api/auth/resend", status_code=202)
    def auth_resend(body: EmailBody, request: Request, tasks: BackgroundTasks) -> dict[str, Any]:
        require_accounts()
        throttle(f"resend-ip:{client_ip(request)}", 10, 3600)
        account = auth.account_by_email(body.email)
        if account is not None and account.status == "pending":
            throttle(f"mail:{account.login}", 3, 900, "Đã gửi nhiều email tới địa chỉ này.")
            send_verify(tasks, account)
        return {"sent": True}

    @app.post("/api/auth/forgot", status_code=202)
    def auth_forgot(body: EmailBody, request: Request, tasks: BackgroundTasks) -> dict[str, Any]:
        """Luôn trả cùng một kết quả để không lộ email nào có tài khoản."""
        require_accounts()
        throttle(f"forgot-ip:{client_ip(request)}", 10, 3600)
        account = auth.account_by_email(body.email)
        if account is not None and account.status != "locked" and account.login != auth.user:
            if not limiter.hit(f"mail:{account.login}", 3, 900):
                send_reset(tasks, account)
        return {"sent": True}

    @app.post("/api/auth/reset/info")
    def auth_reset_info(body: TokenBody, request: Request) -> dict[str, Any]:
        require_accounts()
        throttle(f"token-ip:{client_ip(request)}", 20, 900)
        account = auth.peek_token(body.token, "reset")
        if account is None:
            raise CodedError(400, "Link không còn hiệu lực.", "invalid_token")
        return {"email": account.email}

    @app.post("/api/auth/reset")
    def auth_reset(body: ResetBody, request: Request, response: Response, tasks: BackgroundTasks) -> dict[str, Any]:
        require_accounts()
        throttle(f"token-ip:{client_ip(request)}", 20, 900)
        try:
            account = auth.reset_password(body.token, body.password, awaiting=invite_gate())
        except SignupError as exc:
            raise HTTPException(422, str(exc)) from None
        if account is None:
            raise CodedError(400, "Link không còn hiệu lực.", "invalid_token")
        announce_signup(tasks, account, request)   # link đặt lại cũng xác minh email
        if account.awaiting_invite:   # #98: mật khẩu mới đã lưu, còn bước nhập mã mời
            return start_activation(response, tasks, account)
        grant_guest(account)   # mở link đặt lại cũng kích hoạt tài khoản chưa xác minh
        if account.mfa:   # link trong email không thay được bước hai (#78): đăng nhập lại kèm mã
            return {**session_view(None), "authenticated": False, "mfa_login": True}
        set_session_cookie(response, account)
        return session_view(account)

    @app.post("/api/auth/invite-request", status_code=202)
    def auth_invite_request(body: InviteRequestBody, request: Request, tasks: BackgroundTasks) -> dict[str, Any]:
        """Xin mã mời (#59): ghi yêu cầu chờ admin duyệt; duyệt xong mã mới gửi qua email. Luôn trả cùng một kết quả;
        email đã có tài khoản thì gửi thư báo "đã có tài khoản" như khi đăng ký."""
        require_accounts()
        if settings.signup_mode != "invite":
            raise HTTPException(403, "Không cần xin mã mời." if settings.signup_mode == "open" else "Đăng ký đang tạm đóng.")
        throttle(f"invite-req-ip:{client_ip(request)}", 5, 3600)
        try:
            outcome = auth.request_invite(body.email)
        except SignupError as exc:
            raise HTTPException(422, str(exc)) from None
        if outcome == "exists":
            account = auth.account_by_email(body.email)
            if account is not None and not limiter.hit(f"mail:{account.login}", 3, 900):
                send_exists(tasks, account)
        return {"sent": True}

    # Đăng nhập bằng Google (#34 phần 2, docs/accounts.md#đăng-nhập-bằng-google) -------------------------
    # Trình duyệt mở /api/auth/google/start (điều hướng cả trang, qua rewrite của Next), Google gọi lại /callback;
    # cả hai trả 302 về trang giao diện, lỗi thì kèm `?google=<mã>` để trang hiện thông báo.

    def google_client() -> google_oauth.GoogleClient:
        client = app.state.google
        if not auth.enabled or client is None:
            raise HTTPException(404, "Máy chủ chưa bật đăng nhập bằng Google.")
        return client

    def google_cookie(response: Response, name: str, value: str | None, max_age: int = 0) -> None:
        if value is None:
            response.delete_cookie(name, path=GOOGLE_PATH, httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
        else:
            response.set_cookie(name, value, max_age=max_age, path=GOOGLE_PATH, httponly=True, samesite="lax",
                                secure=settings.auth_cookie_secure)

    def read_flow(raw: str | None) -> dict[str, str] | None:
        if not raw or len(raw) > 2000:
            return None
        try:
            data = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
        except ValueError:
            return None
        keys = ("state", "nonce", "verifier", "intent", "next", "at")
        if not isinstance(data, dict) or any(not isinstance(data.get(k), (str, int, float)) for k in keys):
            return None
        if data["intent"] not in GOOGLE_INTENTS or time.time() - float(data["at"]) > google_oauth.STATE_TTL:
            return None
        return data

    def google_back(intent: str, nxt: str, code: str) -> RedirectResponse:
        """Trang giao diện nhận kết quả lỗi: đăng nhập về /dang-nhap, liên kết và xác nhận lại về trang đang dùng."""
        if intent == "login":
            target = with_param("/dang-nhap", "google", code)
            return RedirectResponse(target if nxt == "/" else with_param(target, "next", urllib.parse.quote(nxt, safe="/")),
                                    status_code=302)
        return RedirectResponse(with_param(nxt if intent == "reauth" else "/tai-khoan", "google", code), status_code=302)

    @app.get(f"{GOOGLE_PATH}/start")
    def google_start(request: Request, intent: str = Query("login", max_length=10),
                     next: str = Query("/", max_length=500)) -> RedirectResponse:   # noqa: A002 - tên tham số trên URL
        """Bắt đầu: `intent` login (đăng nhập, đăng ký), link (gắn vào tài khoản đang đăng nhập), reauth (xác nhận lại
        cho tài khoản chưa có mật khẩu). `next`: trang chuyển tới sau khi xong."""
        client = google_client()
        throttle(f"google-ip:{client_ip(request)}", 30, 300)
        if intent not in GOOGLE_INTENTS:
            raise HTTPException(422, "intent phải là login, link hoặc reauth.")
        nxt = safe_next(next)
        account = auth.session_account(request.cookies.get(COOKIE_NAME))
        if intent != "login" and account is None:
            return RedirectResponse(with_param("/dang-nhap", "next", urllib.parse.quote(nxt, safe="/")), status_code=302)
        state, nonce = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        verifier, challenge = google_oauth.pkce_pair()
        flow = {"state": state, "nonce": nonce, "verifier": verifier, "intent": intent, "next": nxt, "at": time.time()}
        hint = account.email if account is not None and intent == "reauth" else None
        response = RedirectResponse(client.login_url(state=state, nonce=nonce, challenge=challenge, login_hint=hint),
                                    status_code=302)
        google_cookie(response, GOOGLE_COOKIE, base64.urlsafe_b64encode(json.dumps(flow).encode()).decode().rstrip("="),
                      google_oauth.STATE_TTL)
        return response

    @app.get(f"{GOOGLE_PATH}/callback")
    def google_callback(request: Request, tasks: BackgroundTasks, code: str = Query("", max_length=2000),
                        state: str = Query("", max_length=200), error: str = Query("", max_length=200)) -> RedirectResponse:
        client = google_client()
        throttle(f"google-ip:{client_ip(request)}", 30, 300)
        flow = read_flow(request.cookies.get(GOOGLE_COOKIE))
        if flow is None:   # cookie hết hạn, mở callback trực tiếp, hoặc trình duyệt khác: bắt đầu lại
            response = google_back("login", "/", "het-han")
        else:
            response = google_finish(request, tasks, client, flow, code, state, error)
        response.background = tasks
        google_cookie(response, GOOGLE_COOKIE, None)
        return response

    def google_finish(request: Request, tasks: BackgroundTasks, client: google_oauth.GoogleClient, flow: dict[str, str],
                      code: str, state: str, error: str) -> RedirectResponse:
        intent, nxt = flow["intent"], flow["next"]
        if error:
            return google_back(intent, nxt, "huy")
        if not code or not state or not secrets.compare_digest(state, flow["state"]):
            return google_back(intent, nxt, "het-han")
        try:
            who = client.identity(code, verifier=flow["verifier"], nonce=flow["nonce"], now=time.time())
        except google_oauth.GoogleError as exc:
            logger.warning("Đăng nhập Google không thành công: %s", exc.code)
            return google_back(intent, nxt, "loi" if exc.code != "unavailable" else "khong-ket-noi")
        if not who.email_verified:
            return google_back(intent, nxt, "chua-xac-minh")
        token = request.cookies.get(COOKIE_NAME)
        if intent == "link":
            account = auth.session_account(token)
            if account is None:
                return google_back("login", nxt, "het-han")
            try:
                auth.link_identity(account, google_oauth.PROVIDER, who.subject, who.email)
            except IdentityError as exc:
                return google_back(intent, nxt, exc.code)
            return RedirectResponse(with_param("/tai-khoan", "google", "da-lien-ket"), status_code=302)
        if intent == "reauth":
            account = auth.session_account(token)
            if account is None:
                return google_back("login", nxt, "het-han")
            if account.mfa:   # đã bật hai lớp thì xác nhận lại bằng mã, Google không thay được
                return google_back(intent, nxt, "can-ma")
            if not auth.owns_identity(account, google_oauth.PROVIDER, who.subject):
                return google_back(intent, nxt, "khac-tai-khoan")
            auth.mark_reauth(token or "")
            return RedirectResponse(with_param(nxt, "google", "da-xac-nhan"), status_code=302)
        try:
            account = auth.login_identity(google_oauth.PROVIDER, who.subject, who.email, awaiting=invite_gate())
        except IdentityError as exc:
            return google_back(intent, nxt, exc.code)
        if account is None and settings.signup_mode == "off":
            return google_back(intent, nxt, "dong")
        if account is None and invite_gate():
            # #98: email Google đã xác minh: tạo tài khoản chờ mã mời, gửi mã, sang thẳng /kich-hoat; đồng ý điều
            # khoản ở bước nhập mã
            try:
                account = auth.create_identity_account(google_oauth.PROVIDER, who.subject, who.email)
            except IdentityError as exc:
                return google_back(intent, nxt, exc.code)
            trial = trial_of(request)
            if trial is not None:
                trials.mark_signup(trial, account.login)   # nhận dữ liệu chơi thử khi kích hoạt
        if account is None:   # chế độ mở: sang bước đồng ý điều khoản
            response = RedirectResponse(GOOGLE_SIGNUP_HREF, status_code=302)
            google_cookie(response, GOOGLE_SIGNUP_COOKIE,
                          auth.create_pending(google_oauth.PROVIDER, who.subject, who.email), PENDING_TTL)
            return response
        if account.status == "locked":
            return google_back(intent, nxt, "khoa")
        announce_signup(tasks, account, request)
        if account.awaiting_invite:   # #98: chưa nhập mã mời: gửi mã tới email Google, sang trang Kích hoạt
            response = RedirectResponse(ACTIVATE_HREF, status_code=302)
            start_activation(response, tasks, account)
            return response
        grant_guest(account)   # tài khoản mã mời chưa xác minh vừa được kích hoạt qua Google
        if account.mfa:   # bước hai như đăng nhập bằng mật khẩu (#78)
            response = RedirectResponse(with_param("/dang-nhap", "buoc", "ma") + (
                "" if nxt == "/" else f"&next={urllib.parse.quote(nxt, safe='/')}"), status_code=302)
            response.set_cookie(MFA_COOKIE, auth.issue_token(account, "mfa"), max_age=MFA_TTL, path="/api/auth",
                                httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
            return response
        response = RedirectResponse(DEFAULT_HOME if nxt == "/" else nxt, status_code=302)
        set_session_cookie(response, account)
        pending = trials.pending_for(account.login)   # đăng ký từ chơi thử bằng email rồi vào bằng Google
        if pending is not None:
            take_trial(pending, account.login)
        claim_on_login(request, response, account)
        return response

    @app.get(f"{GOOGLE_PATH}/pending")
    def google_pending(request: Request) -> dict[str, Any]:
        """Email Google của lần đăng ký đang chờ, để trang /dang-ky/google hiện. Không có hoặc hết hạn thì 404."""
        google_client()
        throttle(f"token-ip:{client_ip(request)}", 20, 900)
        pending = auth.peek_pending(request.cookies.get(GOOGLE_SIGNUP_COOKIE) or "")
        if pending is None:
            raise CodedError(404, "Phiên đăng ký bằng Google đã hết hạn. Bấm Đăng nhập bằng Google lại.", "google_expired")
        return {"email": pending[2], "trial": trial_of(request) is not None}

    @app.post(f"{GOOGLE_PATH}/signup")
    def google_signup(body: GoogleSignupBody, request: Request, response: Response,
                      tasks: BackgroundTasks) -> dict[str, Any]:
        """Tạo tài khoản từ danh tính Google đang chờ: đã xác minh email. Chế độ mã mời (#98): chờ nhập mã tự gửi tới
        email đó; không thì đăng nhập luôn."""
        google_client()
        if settings.signup_mode == "off":
            raise HTTPException(403, "Đăng ký đang tạm đóng.")
        throttle(f"signup-ip:{client_ip(request)}", 5, 3600)
        if body.versions != {d.slug: d.version for d in legal_docs.values()}:
            raise HTTPException(409, "Văn bản điều khoản đã có bản mới. Tải lại trang để đọc bản hiện hành.")
        try:
            account = auth.signup_identity(request.cookies.get(GOOGLE_SIGNUP_COOKIE) or "", awaiting=invite_gate())
        except IdentityError as exc:
            google_cookie(response, GOOGLE_SIGNUP_COOKIE, None)
            raise CodedError(409 if exc.code == "exists" else 400, str(exc), f"google_{exc.code}") from None
        # Google đã xác minh email: tính luôn bước xác minh của phễu
        telemetry.track_event("signup", account.login, method="google", from_trial=trial_of(request) is not None)
        telemetry.track_event("email_verified", account.login, method="google")
        announce_signup(tasks, account, request)
        consents.accept(account.login, body.versions)
        if body.share:
            shares.signed_up(body.share)
        google_cookie(response, GOOGLE_SIGNUP_COOKIE, None)
        if account.awaiting_invite:
            trial = trial_of(request)
            if trial is not None:
                trials.mark_signup(trial, account.login)   # nhận dữ liệu chơi thử khi kích hoạt
            return start_activation(response, tasks, account)
        set_session_cookie(response, account)
        return {**session_view(account), **claim_on_login(request, response, account)}

    # Đăng nhập bằng Facebook (docs/accounts.md#đăng-nhập-bằng-facebook) ----------------------------------
    # Cùng khung với Google. Khác: email Facebook chưa xác minh nên không tự gắn vào tài khoản có sẵn và không tạo tài khoản
    # ngay; người dùng mới nhập email, đồng ý điều khoản rồi xác nhận qua link gửi tới email đó.

    def facebook_client() -> facebook_oauth.FacebookClient:
        client = app.state.facebook
        if not auth.enabled or client is None:
            raise HTTPException(404, "Máy chủ chưa bật đăng nhập bằng Facebook.")
        return client

    def facebook_cookie(response: Response, name: str, value: str | None, max_age: int = 0) -> None:
        if value is None:
            response.delete_cookie(name, path=FACEBOOK_PATH, httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
        else:
            response.set_cookie(name, value, max_age=max_age, path=FACEBOOK_PATH, httponly=True, samesite="lax",
                                secure=settings.auth_cookie_secure)

    def facebook_back(intent: str, nxt: str, code: str) -> RedirectResponse:
        if intent == "login":
            target = with_param("/dang-nhap", "facebook", code)
            return RedirectResponse(target if nxt == "/" else with_param(target, "next", urllib.parse.quote(nxt, safe="/")),
                                    status_code=302)
        return RedirectResponse(with_param("/tai-khoan", "facebook", code), status_code=302)

    @app.get(f"{FACEBOOK_PATH}/start")
    def facebook_start(request: Request, intent: str = Query("login", max_length=10),
                       next: str = Query("/", max_length=500)) -> RedirectResponse:   # noqa: A002 - tên tham số trên URL
        """`intent`: login (đăng nhập, đăng ký) hoặc link (gắn vào tài khoản đang đăng nhập)."""
        client = facebook_client()
        throttle(f"facebook-ip:{client_ip(request)}", 30, 300)
        if intent not in ("login", "link"):
            raise HTTPException(422, "intent phải là login hoặc link.")
        nxt = safe_next(next)
        if intent == "link" and auth.session_account(request.cookies.get(COOKIE_NAME)) is None:
            return RedirectResponse(with_param("/dang-nhap", "next", urllib.parse.quote(nxt, safe="/")), status_code=302)
        state = secrets.token_urlsafe(24)
        verifier, challenge = facebook_oauth.pkce_pair()
        flow = {"state": state, "nonce": "", "verifier": verifier, "intent": intent, "next": nxt, "at": time.time()}
        response = RedirectResponse(client.login_url(state=state, challenge=challenge), status_code=302)
        facebook_cookie(response, FACEBOOK_COOKIE, base64.urlsafe_b64encode(json.dumps(flow).encode()).decode().rstrip("="),
                        facebook_oauth.STATE_TTL)
        return response

    @app.get(f"{FACEBOOK_PATH}/callback")
    def facebook_callback(request: Request, code: str = Query("", max_length=2000), state: str = Query("", max_length=200),
                          error: str = Query("", max_length=200)) -> RedirectResponse:
        client = facebook_client()
        throttle(f"facebook-ip:{client_ip(request)}", 30, 300)
        flow = read_flow(request.cookies.get(FACEBOOK_COOKIE))
        if flow is None:
            response = facebook_back("login", "/", "het-han")
        else:
            response = facebook_finish(request, client, flow, code, state, error)
        facebook_cookie(response, FACEBOOK_COOKIE, None)
        return response

    def facebook_finish(request: Request, client: facebook_oauth.FacebookClient, flow: dict[str, str], code: str,
                        state: str, error: str) -> RedirectResponse:
        intent, nxt = flow["intent"], flow["next"]
        if error:
            return facebook_back(intent, nxt, "huy")
        if not code or not state or not secrets.compare_digest(state, flow["state"]):
            return facebook_back(intent, nxt, "het-han")
        try:
            who = client.identity(code, verifier=flow["verifier"])
        except facebook_oauth.FacebookError as exc:
            logger.warning("Đăng nhập Facebook không thành công: %s", exc.code)
            return facebook_back(intent, nxt, "loi" if exc.code != "unavailable" else "khong-ket-noi")
        if intent == "link":
            account = auth.session_account(request.cookies.get(COOKIE_NAME))
            if account is None:
                return facebook_back("login", nxt, "het-han")
            try:
                auth.link_identity(account, facebook_oauth.PROVIDER, who.subject, who.email)
            except IdentityError as exc:
                return facebook_back(intent, nxt, exc.code)
            return RedirectResponse(with_param("/tai-khoan", "facebook", "da-lien-ket"), status_code=302)
        try:   # không gắn theo email: Facebook không xác nhận email
            account = auth.login_identity(facebook_oauth.PROVIDER, who.subject, who.email, awaiting=invite_gate(),
                                          link_by_email=False)
        except IdentityError as exc:
            return facebook_back(intent, nxt, exc.code)
        if account is None and settings.signup_mode == "off":
            return facebook_back(intent, nxt, "dong")
        if account is None and invite_gate() and valid_email(who.email):
            # Chế độ mã mời: không gửi link xác nhận riêng, mã mời gửi tới email đó chứng minh luôn (chưa nhập thì email
            # vẫn tính là chưa xác minh). Email đã có tài khoản thì không gắn gì, sang form như người tự nhập email
            try:
                account = auth.create_identity_account(facebook_oauth.PROVIDER, who.subject, who.email, verified=False)
            except IdentityError:
                pass
            else:
                trial = trial_of(request)
                telemetry.track_event("signup", account.login, method="facebook", from_trial=trial is not None)
                if trial is not None:
                    trials.mark_signup(trial, account.login)   # nhận dữ liệu chơi thử khi kích hoạt
        if account is None:
            response = RedirectResponse(FACEBOOK_SIGNUP_HREF, status_code=302)
            facebook_cookie(response, FACEBOOK_SIGNUP_COOKIE,
                            auth.create_pending(facebook_oauth.PROVIDER, who.subject, who.email), PENDING_TTL)
            return response
        if account.status == "locked":
            return facebook_back(intent, nxt, "khoa")
        if account.awaiting_invite:
            response = RedirectResponse(ACTIVATE_HREF, status_code=302)
            tasks = BackgroundTasks()
            response.background = tasks
            start_activation(response, tasks, account)
            return response
        grant_guest(account)
        if account.mfa:
            response = RedirectResponse(with_param("/dang-nhap", "buoc", "ma") + (
                "" if nxt == "/" else f"&next={urllib.parse.quote(nxt, safe='/')}"), status_code=302)
            response.set_cookie(MFA_COOKIE, auth.issue_token(account, "mfa"), max_age=MFA_TTL, path="/api/auth",
                                httponly=True, samesite="lax", secure=settings.auth_cookie_secure)
            return response
        response = RedirectResponse(DEFAULT_HOME if nxt == "/" else nxt, status_code=302)
        set_session_cookie(response, account)
        pending = trials.pending_for(account.login)
        if pending is not None:
            take_trial(pending, account.login)
        claim_on_login(request, response, account)
        return response

    @app.get(f"{FACEBOOK_PATH}/pending")
    def facebook_pending(request: Request) -> dict[str, Any]:
        """Email Facebook gợi ý (có thể trống, chưa xác minh) của lần đăng ký đang chờ, để trang /dang-ky/facebook hiện."""
        facebook_client()
        throttle(f"token-ip:{client_ip(request)}", 20, 900)
        pending = auth.peek_pending(request.cookies.get(FACEBOOK_SIGNUP_COOKIE) or "")
        if pending is None:
            raise CodedError(404, "Phiên đăng ký bằng Facebook đã hết hạn. Bấm Đăng nhập bằng Facebook lại.",
                             "facebook_expired")
        return {"email": pending[2], "trial": trial_of(request) is not None}

    @app.post(f"{FACEBOOK_PATH}/signup", status_code=202)
    def facebook_signup(body: FacebookSignupBody, request: Request, response: Response,
                        tasks: BackgroundTasks) -> dict[str, Any]:
        """Gửi link xác nhận tới email người dùng nhập. Luôn trả cùng một kết quả dù email đã có tài khoản hay chưa; tài
        khoản chỉ được tạo, và Facebook chỉ được gắn, khi chủ email bấm link."""
        facebook_client()
        if settings.signup_mode == "off":
            raise HTTPException(403, "Đăng ký đang tạm đóng.")
        throttle(f"signup-ip:{client_ip(request)}", 5, 3600)
        if body.versions != {d.slug: d.version for d in legal_docs.values()}:
            raise HTTPException(409, "Văn bản điều khoản đã có bản mới. Tải lại trang để đọc bản hiện hành.")
        trial = trial_of(request)
        try:
            account, existed, token = auth.start_identity_signup(request.cookies.get(FACEBOOK_SIGNUP_COOKIE) or "",
                                                                 body.email)
        except IdentityError as exc:
            if exc.code != "email":   # sai email thì giữ phiên để nhập lại
                facebook_cookie(response, FACEBOOK_SIGNUP_COOKIE, None)
            raise CodedError(409 if exc.code == "exists" else 400 if exc.code == "email" else 404, str(exc),
                             f"facebook_{exc.code}") from None
        throttle(f"mail:{account.login}", 3, 900, "Đã gửi nhiều email tới địa chỉ này.")
        if not existed and token is not None:
            telemetry.track_event("signup", account.login, method="facebook", from_trial=trial is not None)
            consents.accept(account.login, body.versions)
            if body.share:
                shares.signed_up(body.share)
            if trial is not None:
                trials.mark_signup(trial, account.login)
            mail(tasks, account.email or account.login,
                 email_templates.verify_email(settings.public_url, link("/xac-minh-email", token), via="Facebook"))
        elif account.status == "pending":
            send_verify(tasks, account)
        else:
            send_exists(tasks, account)
        facebook_cookie(response, FACEBOOK_SIGNUP_COOKIE, None)
        return {"sent": True}

    @app.post(f"{FACEBOOK_PATH}/deletion")
    async def facebook_deletion(request: Request) -> dict[str, Any]:
        """Lệnh xóa dữ liệu do Facebook gọi (bắt buộc với ứng dụng Facebook Login): gỡ liên kết Facebook của người đó.
        Không xóa tài khoản Paper2Pro; chữ ký `signed_request` sai thì 400."""
        client = facebook_client()
        throttle(f"facebook-ip:{client_ip(request)}", 30, 300)
        raw = (await request.body())[:5000].decode("utf-8", "ignore")
        subject = facebook_oauth.parse_signed_request(urllib.parse.parse_qs(raw).get("signed_request", [""])[0],
                                                      client.app_secret)
        if subject is None:
            raise HTTPException(400, "signed_request không hợp lệ.")
        auth.delete_identity(facebook_oauth.PROVIDER, subject)
        code = secrets.token_urlsafe(12)
        return {"url": f"{settings.public_url.rstrip('/')}/quyen-rieng-tu?xoa-facebook={code}", "confirmation_code": code}

    # Trang Tài khoản (#50, docs/accounts.md#trang-tài-khoản) ------------------------

    def session_or_401(request: Request) -> tuple[Account, str]:
        token = request.cookies.get(COOKIE_NAME) or ""
        account = auth.session_account(token)
        if account is None:
            raise HTTPException(401, "Chưa đăng nhập hoặc phiên đã hết hạn.")
        return account, token

    @app.get("/api/account")
    def account_info(request: Request) -> dict[str, Any]:
        """Thông tin của chính tài khoản đang đăng nhập; không trả chuỗi băm, token hay dữ liệu danh mục (chỉ số mã)."""
        counts = {"holdings": len(my_portfolio().list()), "watchlist": len(my_watchlist().list())}
        if not auth.enabled:
            return {"enabled": False, "login": LOCAL_USER, "email": None, "role": "admin", "status": "active",
                    "verified_at": None, "created": None, "can_change_password": False, "has_password": True,
                    "google": None, "facebook": None, "sessions": None, **counts}
        account, token = session_or_401(request)
        return {"enabled": True, "login": account.login, "email": account.email, "role": account.role,
                "status": account.status, "verified_at": account.verified_at, "created": account.created,
                "can_change_password": auth.can_change_password(account) and has_password(account),
                "has_password": has_password(account),
                # Đăng nhập bằng Google (#34): `available` máy chủ đã bật; `linked` email Google và ngày liên kết
                "google": {"available": app.state.google is not None and account.role != "admin",
                           "linked": auth.identity(account, google_oauth.PROVIDER)},
                "facebook": {"available": app.state.facebook is not None and account.role != "admin",
                             "linked": auth.identity(account, facebook_oauth.PROVIDER)},
                "sessions": auth.session_summary(account, token), **counts}

    @app.post("/api/account/google/unlink")
    def account_google_unlink(body: ConfirmBody, request: Request) -> dict[str, Any]:
        """Hủy liên kết Google; chỉ khi tài khoản đã có mật khẩu (không thì không còn cách đăng nhập)."""
        require_accounts()
        account, _ = session_or_401(request)
        throttle(f"google-unlink:{account.login}", 10, 3600)
        try:
            removed = auth.unlink_identity(account, google_oauth.PROVIDER)
        except IdentityError as exc:
            raise CodedError(409, str(exc), exc.code) from None
        return {"unlinked": removed}

    @app.post("/api/account/facebook/unlink")
    def account_facebook_unlink(body: ConfirmBody, request: Request) -> dict[str, Any]:
        """Hủy liên kết Facebook; chỉ khi tài khoản đã có mật khẩu (không thì không còn cách đăng nhập)."""
        require_accounts()
        account, _ = session_or_401(request)
        throttle(f"facebook-unlink:{account.login}", 10, 3600)
        try:
            removed = auth.unlink_identity(account, facebook_oauth.PROVIDER)
        except IdentityError as exc:
            raise CodedError(409, str(exc), exc.code) from None
        return {"unlinked": removed}

    # Cài đặt cá nhân (#73): mọi tài khoản dùng được, không phân gói; lưu xong chép giao diện vào cookie
    @app.get("/api/account/settings")
    def account_settings() -> dict[str, Any]:
        return {"theme": my_settings().get().theme, "themes": list(THEMES)}

    @app.put("/api/account/settings")
    def account_settings_update(body: SettingsBody, response: Response) -> dict[str, Any]:
        saved = my_settings().set_theme(body.theme)
        set_theme_cookie(response, saved.theme)
        return {"theme": saved.theme, "themes": list(THEMES)}

    # Hồ sơ hiển thị (trang /tai-khoan): tên hiển thị và ảnh đại diện, lưu cùng cài đặt cá nhân
    def profile_response(p: Profile) -> dict[str, Any]:
        return {**profile_view(p), "presets": list(AVATAR_PRESETS), "name_max": DISPLAY_NAME_MAX}

    @app.get("/api/account/profile")
    def account_profile() -> dict[str, Any]:
        return profile_response(my_settings().profile())

    @app.put("/api/account/profile")
    def account_profile_update(body: DisplayNameBody) -> dict[str, Any]:
        try:
            return profile_response(my_settings().set_display_name(body.display_name))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    @app.put("/api/account/avatar")
    def account_avatar_update(body: AvatarBody) -> dict[str, Any]:
        """Chọn ảnh trong bộ có sẵn (`preset`, null là chữ cái đầu) hoặc tải ảnh đã thu nhỏ ở trình duyệt (`image`)."""
        store = my_settings()
        throttle(f"avatar:{store.user}", 30, 3600, "Đổi ảnh đại diện quá nhiều lần.")
        try:
            if body.image is not None:
                try:
                    data = base64.b64decode(body.image, validate=True)
                except ValueError:
                    raise ValueError("Ảnh không đọc được.") from None
                if len(data) > AVATAR_MAX_BYTES:
                    raise ValueError("Ảnh quá lớn, tối đa 96 KB sau khi thu nhỏ.")
                return profile_response(store.set_avatar_image(data))
            return profile_response(store.set_avatar_preset(body.preset))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    @app.get("/api/account/avatar")
    def account_avatar() -> Response:
        """Ảnh tải lên của chính tài khoản; giao diện thêm `?v=` nên lưu đệm lâu được."""
        found = my_settings().avatar_image()
        if found is None:
            raise HTTPException(404, "Chưa có ảnh đại diện tải lên.")
        mime, data = found
        return Response(data, media_type=mime, headers={"Cache-Control": "private, max-age=31536000, immutable",
                                                         "X-Content-Type-Options": "nosniff"})

    # Nhận thông báo khi mở lớp (khóa sắp ra mắt ở /khoa-hoc): chỉ ghi lựa chọn của tài khoản, chưa gửi tin nào
    @app.get("/api/account/course-waitlist")
    def course_waitlist() -> dict[str, Any]:
        return {"courses": my_settings().course_waitlist()}

    @app.put("/api/account/course-waitlist")
    def course_waitlist_update(body: CourseWaitlistBody) -> dict[str, Any]:
        try:
            return {"courses": my_settings().set_course_waitlist(body.course, body.on)}
        except ValueError:
            raise HTTPException(404, "Không có khóa sắp ra mắt này.") from None

    @app.post("/api/account/password")
    def account_password(body: PasswordBody, request: Request, response: Response) -> dict[str, Any]:
        """Cần mật khẩu hiện tại. Mọi phiên cũ (kể cả thiết bị khác) hết hiệu lực; thiết bị này nhận phiên mới."""
        require_accounts()
        account, _ = session_or_401(request)
        if not auth.can_change_password(account):
            raise CodedError(403, "Mật khẩu admin đặt bằng scripts/set_password.py.", "admin_env_password")
        if account.mfa:   # mật khẩu hiện tại chưa đủ khi đã bật hai lớp (#78)
            require_recent(request)
        key = f"password-fail:{account.login}"
        wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 5)
        if wait:
            raise HTTPException(429, f"Sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
        try:
            updated = auth.change_password(account, body.current, body.password)
        except SignupError as exc:
            raise HTTPException(422, str(exc)) from None
        if updated is None:
            limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 5)
            raise CodedError(400, "Mật khẩu hiện tại không đúng.", "wrong_password")
        limiter.reset(key)
        set_session_cookie(response, updated, mfa=updated.mfa)
        return session_view(updated)

    @app.post("/api/account/logout-others")
    def account_logout_others(body: ConfirmBody, request: Request) -> dict[str, Any]:
        require_accounts()
        account, token = session_or_401(request)
        throttle(f"logout-others:{account.login}", 10, 3600)
        return {"closed": auth.logout_others(account, token), "sessions": auth.session_summary(account, token)}

    # Xác thực hai lớp (#78) ------------------------------------------------------

    @app.get("/api/account/mfa")
    def account_mfa(request: Request) -> dict[str, Any]:
        if not auth.enabled:
            return {"available": False, "enabled": False, "enabled_at": None, "recovery_left": 0, "required": False,
                    "enforced": False}
        account, _ = session_or_401(request)
        return mfa_view(account)

    @app.post("/api/account/mfa/setup")
    def account_mfa_setup(body: ConfirmBody, request: Request) -> dict[str, Any]:
        """Tạo khóa mới chờ xác nhận. Khóa chỉ trả ở bước này để người dùng quét QR hoặc nhập tay; sau đó không route
        nào trả lại."""
        require_accounts()
        account, _ = session_or_401(request)
        if account.mfa:
            raise CodedError(409, "Xác thực hai lớp đã bật.", "mfa_already_enabled")
        require_recent(request)
        throttle(f"mfa-setup:{account.login}", 10, 3600, "Tạo khóa quá nhiều lần.")
        secret = mfa_lib.new_secret()
        secret_call(lambda: mfa_secrets.for_user(account.login).put(mfa_lib.PENDING_KIND, secret))
        uri = mfa_lib.otpauth_uri(secret, account.email or account.login)
        return {"secret": mfa_lib.group_secret(secret), "uri": uri, "qr_svg": mfa_lib.qr_svg(uri)}

    @app.post("/api/account/mfa/enable")
    def account_mfa_enable(body: CodeBody, request: Request) -> dict[str, Any]:
        """Nhập mã đầu tiên để bật. Trả 10 mã khôi phục đúng một lần; các phiên khác bị đăng xuất."""
        require_accounts()
        account, token = session_or_401(request)
        if account.mfa:
            raise CodedError(409, "Xác thực hai lớp đã bật.", "mfa_already_enabled")
        store_ = mfa_secrets.for_user(account.login)
        pending = secret_call(lambda: store_.get(mfa_lib.PENDING_KIND))
        if pending is None:
            raise CodedError(409, "Chưa tạo khóa hoặc khóa đã hết hiệu lực. Bắt đầu bật lại từ đầu.", "mfa_setup_missing")
        key = f"mfa-fail:{account.login}"
        wait = limiter.blocked(key, MAX_FAILURES, LOCK_SECONDS * 5)
        if wait:
            raise HTTPException(429, f"Sai quá nhiều lần. Thử lại sau {wait} giây.", headers={"Retry-After": str(wait)})
        step = mfa_lib.match_step(pending.reveal(), body.code, app.state.mfa_clock())
        if step is None:
            limiter.hit(key, MAX_FAILURES, LOCK_SECONDS * 5)
            raise CodedError(400, "Mã không đúng. Kiểm tra giờ trên điện thoại rồi nhập mã mới.", "mfa_code_invalid")
        limiter.reset(key)
        codes = mfa_lib.new_recovery_codes()
        secret_call(lambda: store_.put(mfa_lib.SECRET_KIND, pending.reveal()))
        store_.delete(mfa_lib.PENDING_KIND)
        auth.mark_reauth(token, mfa=True)
        updated = auth.mfa_enable(account, step, [mfa_lib.hash_recovery(x) for x in codes])
        auth.logout_others(updated, token)
        return {**mfa_view(updated), "recovery_codes": codes}

    @app.post("/api/account/mfa/disable")
    def account_mfa_disable(body: ConfirmBody, request: Request) -> dict[str, Any]:
        require_accounts()
        account, _ = session_or_401(request)
        if not account.mfa:
            return mfa_view(account)
        if mfa_required_for(account):
            raise CodedError(409, "Tài khoản admin hoặc đang kết nối DNSE phải giữ xác thực hai lớp.", "mfa_required")
        require_recent(request)
        auth.mfa_disable(account.id)
        mfa_secrets.for_user(account.login).delete(mfa_lib.SECRET_KIND)
        return mfa_view(auth.account_by_login(account.login) or account)

    @app.post("/api/account/mfa/recovery")
    def account_mfa_recovery(body: ConfirmBody, request: Request) -> dict[str, Any]:
        """Tạo 10 mã khôi phục mới; mã cũ hết hiệu lực."""
        require_accounts()
        account, _ = session_or_401(request)
        if not account.mfa:
            raise CodedError(409, "Chưa bật xác thực hai lớp.", "mfa_not_enabled")
        require_recent(request)
        throttle(f"mfa-recovery:{account.login}", 5, 3600, "Tạo mã khôi phục quá nhiều lần.")
        codes = mfa_lib.new_recovery_codes()
        auth.mfa_replace_recovery(account.id, [mfa_lib.hash_recovery(x) for x in codes])
        return {**mfa_view(account), "recovery_codes": codes}

    # Điều khoản, quyền riêng tư, miễn trừ (#40) --------------------------------

    @app.get("/api/legal")
    def legal_list() -> list[dict[str, Any]]:
        return [d.summary() for d in legal_docs.values()]

    def legal_doc_route(slug: str) -> None:
        @app.get(f"/api/legal/{slug}", name=f"legal_{slug}")
        def legal_doc() -> dict[str, Any]:
            d = legal_docs[slug]
            return {**d.summary(), "markdown": d.body, "draft": False, "missing_contact": d.missing_contact}

    for slug in DOC_ORDER:
        legal_doc_route(slug)

    @app.get("/api/legal/consent")
    def consent_status() -> dict[str, Any]:
        user = current_user()
        pending = consents.pending(user)
        return {"required": auth.enabled, "pending": [d.summary() for d in pending],
                "docs": [d.summary() for d in legal_docs.values()], "history": consents.history(user)}

    @app.post("/api/legal/consent")
    def consent_accept(body: ConsentBody) -> dict[str, Any]:
        try:
            consents.accept(current_user(), body.versions)
        except LegalError as exc:
            raise HTTPException(409, str(exc)) from None
        return {"pending": []}

    def closed_index_tail(bench: str) -> list[dict[str, Any]]:
        """Nến ngày DNSE của các phiên đã đóng (bỏ phiên hôm nay trước 15:05) cho `/api/market`, khi cache/ chậm hơn thanh
        chỉ số. Không có khóa market data DNSE (test, máy phát triển) thì rỗng, không gọi mạng."""
        spec = next((s for s in INDICES if s.id == bench), None)
        if spec is None or not settings.dnse_md_api_key:
            return []
        now = paper_clock()
        day = session_day(now, paper_holidays)
        local = now.astimezone(tz)
        if local.date() == day and local.time() < FINAL_AFTER:
            day = previous_trading_day(day, paper_holidays)
        rows, _ = index_daily().candles(spec.dnse, day, now, None)
        return rows

    @app.get("/api/market")
    def market(refresh: bool = False) -> dict[str, Any]:
        return store.market(refresh=refresh, tail=closed_index_tail)

    @app.get("/api/market/profile")
    def market_profile(start: date = Query(alias="from"), end: date = Query(alias="to")) -> dict[str, Any]:
        """Khối lượng theo vùng điểm của VN-Index trong khoảng đang xem trên biểu đồ kỹ thuật (nến ngày đã đóng, ước tính)."""
        from wyckoff.market import volume_profile

        bars = store.market(tail=closed_index_tail)["bars"]
        view = volume_profile(bars, start.isoformat(), end.isoformat())
        if view is None:
            raise HTTPException(404, "Không có phiên nào trong khoảng này.")
        return view

    breadth_cache: dict[str, Any] = {}

    @app.get("/api/market/breadth")
    def market_breadth() -> dict[str, Any]:
        """Độ rộng, bản đồ nhiệt, đóng góp điểm, ngành, sức khỏe thị trường của phiên đã đóng mới nhất trong cache/
        (wyckoff/market_breadth.py). Đệm theo thời điểm sửa file nến; không có dữ liệu người dùng."""
        from wyckoff.fundamentals import load_cache as load_fundamentals
        from wyckoff.market import benchmark_for
        from wyckoff.market_breadth import breadth_view, load_panel, load_sectors

        syms = [s for s in cached_symbols(settings.cache_dir) if not is_index(s, store.cfg)]
        close, volume = load_panel(settings.cache_dir, syms)
        bench = benchmark_for(store.cfg.data.exchange, store.cfg.market)
        key = (id(close), bench)
        if breadth_cache.get("key") == key:
            return breadth_cache["view"]
        index = None
        try:
            import pandas as pd

            from wyckoff.data.cache import cache_path
            idx = pd.read_csv(cache_path(settings.cache_dir, bench), parse_dates=["date"], index_col="date")
            index = idx.loc[: close.index.max()] if not close.empty else idx
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Không đọc được %s cho độ rộng thị trường: %s", bench, exc)
        fund = load_fundamentals(settings.cache_dir)
        view = breadth_view(close, volume, {s: i.exchange for s, i in symbol_names.items()},
                            {s: i.name for s, i in symbol_names.items()}, {s: f.shares for s, f in fund.items()},
                            paper_cfg.margin_symbols, index, load_sectors())
        breadth_cache.update(key=key, view=view)
        return view

    foreign_store = ForeignStore(db)     # khối ngoại (#11, docs/data-source.md#khối-ngoại): chỉ đọc, scripts/sync_foreign.py ghi
    foreign_cache: dict[str, Any] = {}

    @app.get("/api/market/foreign")
    def market_foreign() -> dict[str, Any]:
        """Khối ngoại mua, bán toàn HOSE theo phiên (đồng, gồm thỏa thuận) và 5 mã mua ròng, bán ròng nhiều nhất phiên cuối.
        Chỉ lấy phiên đã tải đủ mã. Đệm theo lần đồng bộ; không có dữ liệu người dùng."""
        version = foreign_store.version()
        if foreign_cache.get("key") != version:
            days = foreign_store.market_days()
            rows = foreign_store.day_rows(days[-1]["day"]) if days else []
            gap = foreign_flow.latest_gap([d["day"] for d in days], paper_holidays)
            foreign_cache.update(key=version, view=foreign_flow.market_view(days, rows, {s: i.name for s, i in symbol_names.items()}, gap))
        return foreign_cache["view"]

    @app.get("/api/stocks/{symbol}/foreign")
    def stock_foreign(symbol: str) -> dict[str, Any]:
        """Khối ngoại của một mã: số ròng 1, 5, 20, 60 phiên, chuỗi phiên cùng chiều, từng phiên. DEMO dùng số tổng hợp."""
        sym = _symbol(symbol)
        require_demo([sym])
        if sym == DEMO_SYMBOL:
            df = load_ohlcv(sym, "1D", store.cfg).iloc[-foreign_flow.SESSIONS_SHOWN:]
            days = foreign_flow.demo_days((f"{t:%Y-%m-%d}", c, v) for t, c, v in zip(df.index, df["close"], df["volume"], strict=True))
            return {**foreign_flow.stock_view(sym, days, days[0].day if days else None), "synthetic": True}
        df = None if is_index(sym, store.cfg) else load_cache(cache_path(settings.cache_dir, sym))
        if df is None or df.empty:
            raise HTTPException(404, f"Mã {sym} chưa có trong dữ liệu.")
        days, since = foreign_store.days(sym, first_day=f"{df.index[0]:%Y-%m-%d}")
        gap = foreign_flow.latest_gap([d.day for d in days], paper_holidays)
        return {**foreign_flow.stock_view(sym, days, since, gap), "synthetic": False}

    structure_cache: dict[str, Any] = {}

    @app.get("/api/market/structure")
    def market_structure() -> dict[str, Any]:
        """Chỉ số so với cổ phiếu trung vị, phân bố, sức mạnh ngành, các đợt giảm (wyckoff/market_structure.py), từ phiên đã
        đóng trong cache/. Đệm theo thời điểm sửa file nến; không có dữ liệu người dùng."""
        from wyckoff.fundamentals import load_cache as load_fundamentals
        from wyckoff.market import benchmark_for
        from wyckoff.market_breadth import load_panel, load_sectors
        from wyckoff.market_structure import structure_view

        syms = [s for s in cached_symbols(settings.cache_dir) if not is_index(s, store.cfg)]
        close, _ = load_panel(settings.cache_dir, syms)
        path = cache_path(settings.cache_dir, benchmark_for(store.cfg.data.exchange, store.cfg.market))
        key = (id(close), str(path), path.stat().st_mtime if path.exists() else None)
        if structure_cache.get("key") == key:
            return structure_cache["view"]
        index = None
        try:
            import pandas as pd

            index = pd.read_csv(path, parse_dates=["date"], index_col="date")
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Không đọc được %s cho cấu trúc thị trường: %s", path.name, exc)
        fund = load_fundamentals(settings.cache_dir)
        view = structure_view(close, {s: f.shares for s, f in fund.items()},
                              {s: i.exchange for s, i in symbol_names.items()}, index, load_sectors())
        structure_cache.update(key=key, view=view)
        return view

    macro_store = MacroStore(db)   # vĩ mô (#83, docs/macro.md): chỉ đọc, số do scripts/sync_macro.py ghi

    def macro_day() -> str:
        return datetime.now(ZoneInfo(cfg.data.timezone)).date().isoformat()

    def macro_region(region: str) -> str:
        if region not in macro_view.REGIONS:
            raise HTTPException(422, f"Vùng không hợp lệ: {region}. Chọn {', '.join(macro_view.REGIONS)}.")
        return region

    def macro_page(region: str, cards: list[str] | None) -> dict[str, Any]:
        """Thẻ, tóm tắt và lịch công bố (docs/macro.md#lịch-công-bố) của một vùng tại hôm nay."""
        day = macro_day()
        page = macro_view.overview(macro_store, region, day, cards)
        # Thế giới: lịch dài hơn (90 ngày tới, 45 ngày qua) cho bộ lọc Tuần này, Tuần tới, Tùy chỉnh
        cal = (macro_calendar.calendar(macro_store, region, day, ahead=macro_calendar.WORLD_AHEAD,
                                        back=macro_calendar.WORLD_BACK) if region == "world"
               else macro_calendar.calendar(macro_store, region, day))
        every = page["indicators"] + page["extra"]
        macro_calendar.mark_late(every, cal)
        # Bức tranh vĩ mô, Điểm nhấn, Kênh tác động (wyckoff/macro_insights.py): hiện chỉ trang Việt Nam
        insights = macro_insights.build(every, day, page["summary"]) if region == "vn" else None
        world = None
        if region == "world":
            # Thế giới V1.0 (wyckoff/macro_world.py): mô hình thống nhất của từng chỉ số, Bức tranh vĩ mô toàn cầu, Tác
            # động tới Việt Nam, Heatmap; thẻ Việt Nam đối chiếu đọc cùng ngày
            vn_cards = {k: macro_view.card(macro_store, k, day) for k in macro_world.VN_REFS}
            macro_world.enrich_calendar(macro_store, cal, day)   # số từng chỉ số của mỗi lần công bố
            world = {**macro_world.page(macro_store, page, day, vn_cards, cal), "sources": macro_world.sources()}
        # Vĩ mô 2.0 (wyckoff/macro_story.py): câu kết luận và biểu đồ của Tổng quan, tính bằng quy tắc cố định
        by_key = {c["key"]: c for c in every}
        story = (macro_story.vietnam if region == "vn" else macro_story.world)(macro_store, by_key, day)
        return {**page, "calendar": cal, "insights": insights, "world": world, "story": story,
                "lab": macro_lab.page(region, every, macro_lab.comparable(macro_store))}

    def vnindex_monthly() -> list[dict]:
        """VN-Index đóng cửa cuối tháng từ cache/ (phiên đã đóng), để đặt cạnh chỉ số vĩ mô."""
        path = cache_path(settings.cache_dir, "VNINDEX")
        if not path.exists():
            return []
        import pandas as pd
        df = pd.read_csv(path, usecols=["date", "close"])
        return macro_view.monthly_close([(str(d)[:10], float(v)) for d, v in zip(df["date"], df["close"])])

    def vnindex_daily() -> list[dict]:
        """VN-Index đóng cửa từng phiên từ cache/ (phiên đã đóng), cho so sánh ở trang Thế giới."""
        path = cache_path(settings.cache_dir, "VNINDEX")
        if not path.exists():
            return []
        import pandas as pd
        df = pd.read_csv(path, usecols=["date", "close"])
        return [{"period": str(d)[:10], "value": round(float(v), 2)} for d, v in zip(df["date"], df["close"])]

    @app.get("/api/macro/world/series")
    def macro_world_series(keys: str, start: str | None = None, end: str | None = None, res: str = "day",
                           base100: bool = False) -> dict[str, Any]:
        """Chuỗi cho tab Chỉ số trang Thế giới (wyckoff/macro_world.py `series`): tối đa 4 chuỗi, chuỗi đầu là chính;
        `vnindex` là VN-Index theo phiên; mỗi chuỗi giữ ngày quan sát thật, không nội suy."""
        wanted = [k for k in keys.split(",") if k][:4]
        if not wanted:
            raise HTTPException(422, "Cần ít nhất một chỉ số.")
        for k in wanted:
            if k != "vnindex" and k not in macro_view.INDICATORS:
                raise HTTPException(404, f"Không có chỉ số {k}.")
        for v in (start, end):
            if v is not None and not macro_world.valid_day(v):
                raise HTTPException(422, "Ngày có dạng YYYY-MM-DD, ví dụ 2026-10-31.")
        day = macro_day()
        try:
            return macro_world.series(macro_store, wanted, day, start=start, end=end, res=res, base100=base100,
                                      extra=lambda k: vnindex_daily() if k == "vnindex" else None)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/api/macro")
    def macro(region: str = "vn") -> dict[str, Any]:
        region = macro_region(region)
        return macro_page(region, my_settings().macro_cards(region))

    @app.put("/api/macro/layout")
    def macro_layout(body: MacroLayoutBody) -> dict[str, Any]:
        """Bố cục thẻ của người dùng (#83): danh sách mã theo thứ tự; `cards: null` về mặc định."""
        region = macro_region(body.region)
        cards = None
        if body.cards is not None:
            try:
                cards = macro_view.valid_cards(region, body.cards)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            if cards == macro_view.DEFAULTS[region]:
                cards = None      # trùng mặc định: không lưu, sau này đổi mặc định thì người dùng nhận bản mới
        my_settings().set_macro_cards(region, cards)
        return macro_page(region, cards)

    @app.get("/api/macro/lab/{key}")
    def macro_lab_series(key: str) -> dict[str, Any]:
        """Tab Chỉ số (wyckoff/macro_lab.py): mọi kỳ, số đo từng khoảng, các kỳ gần nhất; `vnindex` để đặt cạnh."""
        if key == "vnindex":
            return macro_lab.vnindex(vnindex_monthly(), macro_day())
        if key not in macro_view.INDICATORS:
            raise HTTPException(404, f"Không có chỉ số {key}.")
        return macro_lab.series(macro_store, key, macro_day())

    @app.get("/api/macro/heat")
    def macro_heat_map(region: str = "vn") -> dict[str, Any]:
        """Bản đồ nhiệt của một vùng (wyckoff/macro_heat.py), tải khi mở."""
        return macro_heat.heat(macro_store, macro_region(region), macro_day())

    @app.get("/api/macro/impact")
    def macro_impact_matrix() -> dict[str, Any]:
        """Bảng yếu tố và nhóm ngành (wyckoff/macro_impact.py), chung cho hai trang."""
        day = macro_day()
        vn = {k: macro_view.card(macro_store, k, day) for k in ("vn_gdp_yoy", "vn_cpi_yoy", "vn_pmi", "vn_refi_rate", "vn_central_rate")}
        sync = macro_store.sync_status()
        leads = {s["lead"]: macro_view.card(macro_store, s["lead"], day) for s in macro_world.IMPACT}
        for c in leads.values():
            c["world"] = macro_world.metric(macro_store, c, day, sync)
        return macro_impact.matrix(vn, macro_insights.pillars(vn, day), macro_world.impact(leads, {}))

    @app.get("/api/macro/agenda")
    def macro_agenda_events() -> dict[str, Any]:
        """Lịch công bố của cả hai vùng trên một dòng thời gian (wyckoff/macro_agenda.py)."""
        return macro_agenda.agenda(macro_store, macro_day())

    @app.get("/api/macro/series/{key}")
    def macro_series(key: str, mode: str = "month", start: str | None = None, end: str | None = None,
                     overlay: str | None = None, base100: bool = False, align: str = "period",
                     transform: str = "none") -> dict[str, Any]:
        """Chuỗi cho biểu đồ; `overlay` là mã chỉ số khác hoặc `vnindex` để vẽ cạnh (theo tháng), `base100` đổi cả hai về
        100 tại tháng đầu cùng có số; `transform` là phép biến đổi (`macro_view.transforms`: so kỳ trước, cùng kỳ, từ
        đầu năm, trung bình trượt, mùa vụ)."""
        if key not in macro_view.INDICATORS:
            raise HTTPException(404, f"Không có chỉ số {key}.")
        if overlay is not None and overlay != "vnindex" and overlay not in macro_view.INDICATORS:
            raise HTTPException(422, f"Không có chỉ số so sánh {overlay}.")
        if mode not in ("month", "year"):
            raise HTTPException(422, "Cách xem là month hoặc year.")
        if align not in ("period", "published"):
            raise HTTPException(422, "Cách đặt kỳ là period hoặc published.")
        if not (macro_view.valid_month(start) and macro_view.valid_month(end)):
            raise HTTPException(422, "Tháng có dạng YYYY-MM, ví dụ 2026-10.")
        day = macro_day()
        over = None
        if overlay == "vnindex":
            over = {"key": "vnindex", "name": "VN-Index", "unit": "điểm", "points": vnindex_monthly(), "rebase": True,
                    "freq": "M"}
        elif overlay:
            o = macro_view.series(macro_store, overlay, day, mode="month")
            over = {"key": overlay, "name": o["name"], "unit": o["unit"], "points": o["points"], "rebase": o["rebase"],
                    "freq": o["freq"]}
        if base100 and transform != "none":
            raise HTTPException(422, "Base 100 dùng cho số gốc, không dùng cùng phép biến đổi.")
        if base100 and (not over or not macro_view.can_rebase(macro_view.INDICATORS[key]) or not over["rebase"]):
            raise HTTPException(422, "Base 100 chỉ dùng cho hai chuỗi mức (tỷ giá, kim ngạch, VN-Index), không cho tỷ lệ %, "
                                     "PMI hay cán cân.")
        try:
            return macro_view.series(macro_store, key, day, mode=mode, start=start, end=end, overlay=over,
                                     base100=base100, align=align, transform=transform)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/api/quote/{symbol}")
    def quote(symbol: str) -> dict[str, Any]:
        view = store.get(_symbol(symbol), "1D").view
        return {"symbol": view["symbol"], "close": view["bars"][-1]["c"], "as_of": view["as_of"]}

    def portfolio_with_states() -> dict[str, Any]:
        """Danh mục của người đang đăng nhập, mỗi dòng kèm `day_state` (trần, sàn) để tô màu % trong phiên."""
        view = store.portfolio(my_portfolio())
        return {**view, "rows": [{**r, "day_state": day_state_of(r["symbol"], r.get("price"), r.get("day_pct"), r.get("as_of"))} for r in view["rows"]]}

    @app.get("/api/portfolio")
    def portfolio() -> dict[str, Any]:
        # `broker`: hiện nút Đồng bộ DNSE (tính năng `broker`, hiện chỉ admin)
        return {**portfolio_with_states(), "broker": access.allows(current_user(), "broker")}

    @app.post("/api/portfolio", status_code=201)
    def add_holding(body: NewHolding) -> dict[str, Any]:
        h = holding(_symbol(body.symbol), body)
        user = current_user()
        limit = access.tier(user).portfolio_max
        full = CodedError(409, access.limit_message("portfolio", user, plans), "portfolio_full")
        if limit is not None and len(my_portfolio().list()) >= limit:
            raise full   # báo ngay, trước khi tải dữ liệu của mã; `add` kiểm lại trong giao dịch
        store.get(h.symbol, "1D")   # mã không có dữ liệu -> báo lỗi, không lưu
        try:
            my_portfolio().add(h, limit)
        except DuplicateHolding as exc:
            raise HTTPException(409, f"{h.symbol} đã có trong danh mục. Dùng nút Mua thêm ở dòng của mã để cộng thêm, hoặc sửa dòng hiện có.") from exc
        except PortfolioFull as exc:
            raise full from exc
        return asdict(h)

    # Mua thêm ở Nắm giữ (#65): cộng số lượng, giá vốn bình quân gia quyền; ngày mua đầu, quy tắc, cảnh báo giữ nguyên
    @app.post("/api/portfolio/{symbol}/buy", status_code=201)
    def buy_more(symbol: str, body: BuyMore) -> dict[str, Any]:
        sym = _symbol(symbol)
        mine = my_portfolio()
        h = next((x for x in mine.list() if x.symbol == sym), None)
        if h is None:
            raise HTTPException(404, f"{sym} không có trong danh mục.")
        now = datetime.now(ZoneInfo(cfg.data.timezone))
        if body.buy_date > now.date():
            raise HTTPException(422, "Ngày mua không được sau hôm nay.")
        try:
            b = mine.buy(sym, body.buy_date.isoformat(), body.quantity, body.price, now.isoformat(timespec="seconds"))
        except BadBuyDate as exc:
            raise HTTPException(422, f"Ngày mua thêm không được trước ngày mua đầu ({date.fromisoformat(h.bought_on):%d/%m/%Y}).") from exc
        if b is None:
            raise HTTPException(404, f"{sym} không có trong danh mục.")
        return asdict(b)

    @app.delete("/api/portfolio/buys/{buy_id}", status_code=204)
    def undo_buy(buy_id: int) -> None:
        """Bỏ lệnh mua thêm: trả số lượng, giá vốn về trước lệnh; chỉ khi mã chưa đổi sau lệnh đó."""
        try:
            sym = my_portfolio().undo_buy(buy_id)
        except HoldingChanged as exc:
            raise HTTPException(409, f"{exc} đã thay đổi sau lệnh mua này (chốt, sửa hoặc mua thêm). "
                                     "Chỉ bỏ được lệnh mua gần nhất khi mã chưa đổi.") from exc
        if sym is None:
            raise HTTPException(404, "Lệnh mua không còn tồn tại.")

    # Chốt lãi, chốt lỗ ở Nắm giữ (#61): mã rời danh mục, lịch sử chốt so với giữ tiếp và với bán theo quy tắc như #60
    @app.post("/api/portfolio/{symbol}/close")
    def close_holding(symbol: str, body: CloseHolding) -> dict[str, Any]:
        sym = _symbol(symbol)
        mine = my_portfolio()
        h = next((x for x in mine.list() if x.symbol == sym), None)
        if h is None:
            raise HTTPException(404, f"{sym} không có trong danh mục.")
        today = datetime.now(ZoneInfo(cfg.data.timezone)).date()
        if body.sell_date is not None and body.sell_date > today:
            raise HTTPException(422, "Ngày bán không được sau hôm nay.")
        if body.quantity is not None and body.quantity > h.quantity:
            raise HTTPException(422, f"Số lượng bán không được lớn hơn số đang giữ ({h.quantity:,} cp).".replace(",", "."))
        cid, sale = close_with_signal(mine, h, body.side, body.sell_date.isoformat() if body.sell_date else None,
                                      body.sell_price, body.quantity, body.note)
        sold = body.quantity or h.quantity
        return {"id": cid, "symbol": sym, "sell_date": sale.sell_date, "sell_price": sale.sell_price, "side": body.side,
                "quantity": sold, "remaining": h.quantity - sold}

    def close_with_signal(mine: PortfolioStore, h: Holding, side: str, sell_date: str | None, sell_price: float | None,
                          quantity: int | None, note: str | None) -> tuple[int, Any]:
        """Ghi lệnh chốt kèm lần đầu quy tắc theo giá đạt tới ngày chốt; dùng chung cho nút Chốt và đồng bộ DNSE (#69)."""
        today = datetime.now(ZoneInfo(cfg.data.timezone)).date()
        linked = [s for s in mine.rule_sets() if h.symbol in s.symbols]
        rules = price_rules_only([*mine.rules().get(h.symbol, []), *(r for s in linked for r in s.rules)])
        tester = forward_tester()
        p = Position(0, h.symbol, h.quantity, h.cost, h.bought_on, today.isoformat(), rules=tuple(rules))
        try:
            sale = tester.manual_sale(p, side, sell_date, sell_price)
            bars = tester.load_bars(h.symbol, h.bought_on)
        except SaleError as exc:
            raise HTTPException(409, str(exc)) from exc
        except DataUnavailable as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        until = next((i for i, b in enumerate(bars) if b["t"] >= sale.sell_date), len(bars) - 1)
        signal = ft_scan(p, bars, tester.catalog, tester.sma_periods, until)[0]   # chỉ quy tắc theo giá, tới ngày chốt
        try:
            cid = mine.close(h.symbol, sale.sell_date, sale.sell_price, side,
                             (signal.date, signal.rule, signal.side) if signal else None, today.isoformat(), quantity, note)
        except BadQuantity as exc:   # số lượng đổi giữa lúc kiểm tra và lúc ghi
            raise HTTPException(422, "Số lượng bán không được lớn hơn số đang giữ.") from exc
        if cid is None:
            raise HTTPException(404, f"{h.symbol} không có trong danh mục.")
        return cid, sale

    def closed_rows() -> tuple[list[Any], list[dict[str, Any]]]:
        """Lệnh chốt đã lưu và dòng tính được (cùng thứ tự): so với giữ tiếp, với bán theo quy tắc như Giả lập mua bán."""
        mine = my_portfolio()
        sets = {x.id: x.rules for x in mine.rule_sets()}

        def rules_of(c: Any) -> tuple[Rule, ...]:   # quy tắc của mã và của bộ quy tắc còn tồn tại, chỉ loại theo giá
            return tuple(price_rules_only([*c.rules, *(r for sid in c.set_ids for r in sets.get(sid, ()))]))

        closed = mine.closed()
        positions = [Position(c.id, c.symbol, c.quantity, c.cost, c.bought_on, c.sell_date, checked_through=c.sell_date,
                              sale=Sale(c.sell_date, c.sell_date, c.sell_price, MANUAL_RULE, c.side, True, c.note),
                              rules=rules_of(c), signal=Signal(*c.signal) if c.signal else None)
                     for c in closed]
        partial = {c.id: {"sold": c.quantity, "before": c.quantity_before} for c in closed if c.partial}   # #63
        rows = [{**r, "partial": partial.get(r["id"])} for r in forward_tester().rows(positions)]
        return closed, rows

    @app.get("/api/portfolio/closed")
    def closed_holdings() -> dict[str, Any]:
        """Lịch sử chốt: cùng dạng dòng và tổng hợp với thẻ Đã chốt của Giả lập mua bán."""
        rows = closed_rows()[1]
        return {"rows": rows, "summary": forward_summary(rows), "cost_pct": cfg.backtest.cost_pct,
                "as_of": max((r["as_of"] for r in rows if r.get("as_of")), default=None)}

    @app.get("/api/portfolio/{symbol}/rules")
    def holding_rules(symbol: str) -> dict[str, Any]:
        """Trạng thái quy tắc bán của một mã đang nắm giữ cho form lệnh Bán (#77). Không có số lượng, giá vốn hay lãi lỗ;
        mã không có trong Nắm giữ thì `held` false. Chỉ để xem, không ảnh hưởng kiểm tra hay gửi lệnh."""
        sym = _symbol(symbol)
        mine = my_portfolio()
        h = next((x for x in mine.list() if x.symbol == sym), None)
        if h is None:
            return {"symbol": sym, "held": False, "as_of": None, "rules": [], "exit": None, "exit_groups": []}
        row = store.holding_row(h, mine.rules().get(sym, []), [s for s in mine.rule_sets() if sym in s.symbols])
        return {"symbol": sym, "held": True, "as_of": row.get("as_of"), "rules": row["rules"], "exit": row["exit"],
                "exit_groups": row["exit_groups"], "error": row.get("error")}

    @app.put("/api/portfolio/closed/{closed_id}/note")
    def closed_note(closed_id: int, body: SaleNote) -> dict[str, Any]:
        """Sửa hoặc xóa ghi chú lý do chốt (#66) mà không phải bỏ lệnh chốt."""
        if not my_portfolio().set_note(closed_id, body.note):
            raise HTTPException(404, "Lệnh chốt không còn tồn tại.")
        return {"id": closed_id, "note": clean_note(body.note)}

    def csv_file(content: bytes, name: str) -> Response:
        """File CSV tải về (#66): tên file chỉ có loại và ngày, không có dữ liệu danh mục; không lưu đệm."""
        today = datetime.now(ZoneInfo(cfg.data.timezone)).date().isoformat()
        return Response(content, media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{name}-{today}.csv"',
                                 "Cache-Control": "no-store"})

    @app.get("/api/portfolio/export/holdings")
    def export_holdings() -> Response:
        """Danh mục Nắm giữ ra CSV (#66), chỉ của người đang đăng nhập."""
        return csv_file(holdings_csv(store.portfolio(my_portfolio())["rows"]), "danh-muc")

    @app.get("/api/portfolio/export/closed")
    def export_closed() -> Response:
        """Lịch sử chốt của Nắm giữ ra CSV (#66), kèm ghi chú."""
        closed, rows = closed_rows()
        return csv_file(closed_csv(list(zip(closed, rows))), "lich-su-chot")

    @app.delete("/api/portfolio/closed/{closed_id}", status_code=204)
    def reopen_holding(closed_id: int) -> None:
        """Bỏ lệnh chốt: trả mã về Nắm giữ cùng quy tắc và bộ quy tắc; lệnh bán một phần thì cộng lại số lượng (#63)."""
        user = current_user()
        try:
            sym = my_portfolio().reopen(closed_id, access.tier(user).portfolio_max)
        except DuplicateHolding as exc:
            raise HTTPException(409, f"{exc} đang có trong danh mục. Xóa hoặc chốt mã đó trước khi bỏ lệnh chốt này.") from exc
        except PortfolioFull as exc:
            raise CodedError(409, access.limit_message("portfolio", user, plans), "portfolio_full") from exc
        except HoldingGone as exc:
            raise HTTPException(409, f"{exc} không còn trong danh mục. Bỏ lệnh chốt phần còn lại trước khi bỏ lệnh chốt một phần này.") from exc
        if sym is None:
            raise HTTPException(404, "Lệnh chốt không còn tồn tại.")

    def day_state_of(symbol: str, price: float | None, pct: float | None, day: str | None) -> str | None:
        """Trần, sàn, tăng, giảm của phiên `day` để giao diện tô màu như bảng điện (.claude/rules/money.md)."""
        info = symbol_names.get(symbol)
        return day_state(price, pct, "HOSE" if symbol == DEMO_SYMBOL else info.exchange_on(day) if info else None)

    # Danh sách theo dõi (#43): mọi hạng dùng được, số mã tối đa theo hạng (`watchlist_max`)
    @app.get("/api/watchlist")
    def watchlist() -> dict[str, Any]:
        user = current_user()
        held_symbols = {h.symbol for h in portfolios.for_user(user).list()}
        notices = ["Dữ liệu đồng bộ theo lần gần nhất; máy chủ không tự cập nhật giá."] if cfg.data.offline else []
        rows = [{**store.watch_row(w), "held": w.symbol in held_symbols} for w in my_watchlist().list()]
        open_ = shown_symbols(user, [r["symbol"] for r in rows])
        if open_ is not None:
            rows = [r if r.get("error") or r["symbol"] in open_ else locked_watch_row(r) for r in rows]
        rows = [{**r, "day_state": day_state_of(r["symbol"], r.get("price"), r.get("day_pct"), r.get("as_of"))} for r in rows]
        rows.sort(key=lambda r: not r["changes"])   # mã có thay đổi trong phiên lên trước, còn lại mới thêm trước
        return {"rows": rows, "count": len(rows), "limit": access.tier(user).watchlist_max,
                "as_of": max((r["as_of"] for r in rows if r.get("as_of")), default=None), "notices": notices}

    def symbol_lists() -> ListItems:
        """Mã của từng danh sách ở cột trái trang Phương pháp Wyckoff; chỉ đọc dữ liệu của người đang đăng nhập. Nắm giữ cần tính
        năng `portfolio` như `/api/portfolio`."""
        user = current_user()
        return ListItems(watch=[w.symbol for w in my_watchlist().list()],
                         held=[h.symbol for h in my_portfolio().list()] if access.allows(user, "portfolio") else None,
                         paper=papers.for_user(user).held(paper_clock(), create=False), mine=paper_lists.for_user(user).all(),
                         sectors=stock_sectors())

    def stock_sectors() -> tuple[Any, ...]:
        from wyckoff.market_breadth import load_sectors
        return load_sectors()

    @app.get("/api/watchlist/lists")
    def watchlist_lists() -> dict[str, Any]:
        """Các danh sách chọn được ở cột trái trang Phương pháp Wyckoff (wyckoff/watch_lists.py)."""
        user = current_user()
        return {"groups": list_groups(paper_lists.for_user(user).all(), stock_sectors(), held=access.allows(user, "portfolio"))}

    @app.get("/api/watchlist/lists/{list_id}")
    def watchlist_list(list_id: str) -> dict[str, Any]:
        """Mã của một danh sách theo lượt quét mới nhất, khóa giai đoạn và pha như danh sách theo dõi (`shown_symbols`)."""
        symbols = symbol_lists().symbols(list_id)
        if symbols is None:
            raise HTTPException(404, "Danh sách không còn tồn tại.")
        view = list_view(scans.scan(symbols=symbols), shown_symbols(current_user(), symbols), symbols)
        return {**view, "rows": [{**r, "day_state": day_state_of(r["symbol"], r.get("price"), r.get("day_pct"), r["as_of"])} for r in view["rows"]]}

    @app.get("/api/watchlist/symbols")
    def watchlist_symbols() -> dict[str, Any]:
        """Chỉ danh sách mã (không phân tích): cho nút ☆ Theo dõi ở trang cổ phiếu và Lọc cổ phiếu."""
        return {"symbols": [w.symbol for w in my_watchlist().list()], "limit": access.tier(current_user()).watchlist_max}

    @app.post("/api/watchlist", status_code=201)
    def add_watch(body: WatchBody) -> dict[str, Any]:
        s = _symbol(body.symbol)
        user = current_user()
        limit = access.tier(user).watchlist_max
        full = CodedError(409, access.limit_message("watchlist", user, plans), "watchlist_full")
        current = {w.symbol for w in my_watchlist().list()}
        if s in current:
            raise HTTPException(409, f"{s} đã có trong danh sách theo dõi.")
        if limit is not None and len(current) >= limit:
            raise full   # báo ngay, trước khi tải dữ liệu của mã; `add` kiểm lại trong giao dịch
        store.get(s, "1D")   # mã không có dữ liệu -> báo lỗi, không lưu
        try:
            w = my_watchlist().add(s, datetime.now(ZoneInfo(cfg.data.timezone)).date().isoformat(), limit)
        except DuplicateWatch as exc:
            raise HTTPException(409, f"{s} đã có trong danh sách theo dõi.") from exc
        except WatchlistFull as exc:
            raise full from exc
        return {"symbol": w.symbol, "added": w.added}

    @app.delete("/api/watchlist/{symbol}", status_code=204)
    def delete_watch(symbol: str) -> None:
        s = _symbol(symbol)
        if not my_watchlist().delete(s):
            raise HTTPException(404, f"{s} không có trong danh sách theo dõi.")

    # Mở tài khoản thật qua link giới thiệu (#87, docs/referral.md): đối tác từ config/partners.yaml, link thật chỉ
    # đi qua route chuyển hướng, sub ID là token ngẫu nhiên. Người chơi thử bị middleware chặn (chỉ /api/paper*).
    partner_catalog = PartnerCatalog(settings.partners_path)
    referrals = ReferralStore(db, owner, lambda: datetime.now(tz))

    @app.get("/api/partners")
    def partners() -> dict[str, Any]:
        """Đối tác đang bật (không có link), xếp theo tên; `connected`: đã kết nối DNSE thì giao diện ẩn lời mời.
        `can_connect`: hạng có tính năng `broker` (hiện chỉ admin, người dùng khác chờ đối tác có OAuth, #47, #91)."""
        user = current_user()
        if not referral_visible(user):   # chưa ký link giới thiệu với đối tác: người dùng thường không thấy lời mời
            return {"partners": [], "connected": False, "can_connect": False, "eligible": False, "banner": False}
        connected = my_broker().link() is not None
        listed = [p.public() for p in partner_catalog.partners()]
        can_connect = access.allows(user, "broker")
        eligible = can_connect or partner_eligible(user)
        return {"partners": listed, "connected": connected, "can_connect": can_connect, "eligible": eligible,
                "banner": eligible and paper_banner(user, connected, bool(listed))}

    def partner_eligible(user: str) -> bool:
        """Đã dùng Đầu tư giả lập đều đặn (`Eligibility`: đủ ngày mở trang trong cửa sổ và có lệnh khớp ở tài khoản tập
        luyện); người mới đăng ký chưa đạt nên không thấy lời mời."""
        rule = partner_catalog.eligibility()
        mine = papers.for_user(user)
        return (mine.practice_filled_orders() >= rule.min_filled_orders
                and mine.open_days(rule.window_days, datetime.now(tz)) >= rule.min_active_days)

    def paper_banner(user: str, connected: bool, listed: bool) -> bool:
        """Banner trên trang Đầu tư giả lập: đủ `BANNER_MIN_FILLED_ORDERS` lệnh khớp ở tài khoản tập luyện, chưa kết
        nối DNSE, chưa đóng banner trong `BANNER_SNOOZE_DAYS` ngày."""
        if connected or not listed or referrals.for_user(user).banner_snoozed():
            return False
        return papers.for_user(user).practice_filled_orders() >= BANNER_MIN_FILLED_ORDERS

    @app.post("/api/partners/banner/dismiss", status_code=204)
    def partner_banner_dismiss() -> None:
        referrals.for_user(current_user()).dismiss_banner()

    @app.get("/api/partners/go/{partner}")
    def partner_go(partner: str, placement: Placement = Query(alias="vi-tri")) -> RedirectResponse:
        p = partner_catalog.get(partner) if referral_visible(current_user()) else None
        if p is None:
            raise CodedError(404, "Không có đối tác này hoặc đối tác đang tắt.", "partner_not_found")
        click = referrals.for_user(current_user()).record_click(p, placement)
        return RedirectResponse(p.link(click.token), status_code=302, headers={"Cache-Control": "no-store"})

    # Kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md). Key, secret mã hóa bằng sealed.py, không route nào trả lại;
    # số dư, vị thế là dữ liệu riêng, không gửi LLM hay Telegram. Ảnh chụp vị thế giữ SNAPSHOT_TTL_S giây theo người
    # dùng: đồng bộ dùng lại đúng ảnh chụp vừa xem trước, không lấy số từ trình duyệt.
    brokers = BrokerStore(db, owner, SecretStore(db, owner))
    snapshots: dict[str, tuple[float, str, list[RemoteHolding], dict[str, Any], list[Fill], str]] = {}
    snapshot_ttl_s = 60.0
    app.state.dnse_transport = None   # test thay bằng hàm giả, không gọi mạng

    def my_broker() -> BrokerStore:
        return brokers.for_user(current_user())

    def dnse_client(api_key: str, api_secret: str) -> DnseClient:
        return DnseClient(api_key, api_secret, settings.dnse_base_url, app.state.dnse_transport)

    def dnse_call(fn: Callable[[], Any]) -> Any:
        try:
            return fn()
        except DataKeyMissing as exc:
            raise CodedError(503, "Máy chủ chưa đặt khóa dữ liệu (WYCKOFF_DATA_KEY) nên chưa lưu được khóa DNSE.",
                             "data_key_missing") from exc
        except SecretUnreadable as exc:
            raise CodedError(409, "Không đọc được khóa DNSE đã lưu. Ngắt kết nối rồi kết nối lại.", "dnse_reconnect") from exc
        except DnseAuthError as exc:
            raise CodedError(400, str(exc), exc.code) from exc
        except DnseError as exc:
            status = {"dnse_rate_limited": 429, "dnse_otp_required": 409, "dnse_otp_invalid": 400}.get(exc.code, 502)
            raise CodedError(status, str(exc), exc.code) from exc

    def broker_status() -> dict[str, Any]:
        link = my_broker().link()
        if link is None:
            return {"connected": False}
        return {"connected": True, "broker": link.broker, "account_no": link.account_no, "key_tail": link.key_tail,
                "connected_at": link.connected_at, "synced_at": link.synced_at}

    def dnse_creds() -> tuple[str, str]:
        creds = dnse_call(my_broker().credentials)
        if creds is None:
            raise CodedError(409, "Chưa kết nối DNSE.", "dnse_not_connected")
        return creds[0].reveal(), creds[1].reveal()

    def snapshot(refresh: bool = False) -> tuple[str, list[RemoteHolding], dict[str, Any], list[Fill], str]:
        """Vị thế, số dư và lệnh khớp (#69) của tiểu khoản. Trạng thái lịch sử lệnh: `ok`, `incomplete` (DNSE trả thiếu
        dòng) hoặc `unavailable` (lỗi khi đọc); hai trạng thái sau thì không khớp, đồng bộ sửa thẳng như #19."""
        user = current_user()
        link = my_broker().link()
        if link is None:
            raise CodedError(409, "Chưa kết nối DNSE.", "dnse_not_connected")
        cached = snapshots.get(user)
        if cached and cached[1] == link.account_no and time.monotonic() - cached[0] < snapshot_ttl_s and not refresh:
            return cached[1], cached[2], cached[3], cached[4], cached[5]
        throttle(f"dnse:{user}", 10, 60, "Gọi DNSE quá nhiều lần.")
        client = dnse_client(*dnse_creds())
        today = datetime.now(ZoneInfo(cfg.data.timezone)).date()
        remote = parse_positions(dnse_call(lambda: client.positions(link.account_no)), today)
        balances = parse_balances(dnse_call(lambda: client.balances(link.account_no)))
        # Lịch sử từ ngày mua sớm nhất (Nắm giữ hoặc DNSE), tối đa 1 năm theo đặc tả DNSE
        days = [h.bought_on for h in my_portfolio().list()] + [r.bought_on for r in remote]
        start = max([min(days, default=today.isoformat()), (today - timedelta(days=HISTORY_DAYS)).isoformat()])
        try:
            fills, complete = parse_fills(client.order_history(link.account_no, start, today.isoformat()), today)
            history = "ok" if complete else "incomplete"
        except DnseAuthError as exc:
            raise CodedError(400, str(exc), exc.code) from exc
        except DnseError:   # không đọc được lịch sử lệnh: vẫn xem trước, đồng bộ sửa thẳng
            fills, history = [], "unavailable"
        if history != "ok":
            fills = []
        snapshots[user] = (time.monotonic(), link.account_no, remote, balances, fills, history)
        return link.account_no, remote, balances, fills, history

    def account_rows(data: dict[str, Any]) -> list[dict[str, Any]]:
        return [{"id": a.id, "deal": a.deal} for a in parse_accounts(data)]

    @app.get("/api/broker/dnse")
    def dnse_status() -> dict[str, Any]:
        return broker_status()

    @app.put("/api/broker/dnse")
    def dnse_connect(body: DnseConnectBody, request: Request) -> dict[str, Any]:
        """Kiểm tra key bằng `GET /accounts` rồi mới lưu; key sai thì không ghi gì. Cần xác nhận lại (#78)."""
        require_recent(request)
        user = current_user()
        throttle(f"dnse-connect:{user}", 5, 300, "Kết nối DNSE quá nhiều lần.")
        key, secret = body.api_key.strip(), body.api_secret.strip()
        accounts = account_rows(dnse_call(lambda: dnse_client(key, secret).accounts()))
        if not accounts:
            raise CodedError(400, "Tài khoản DNSE này chưa có tiểu khoản nào.", "dnse_no_account")
        ids = [a["id"] for a in accounts]
        if body.account_no and body.account_no not in ids:
            raise CodedError(400, "Tiểu khoản không thuộc tài khoản DNSE này.", "dnse_bad_account")
        chosen = body.account_no or ids[0]
        at = datetime.now(ZoneInfo(cfg.data.timezone)).isoformat(timespec="seconds")
        dnse_call(lambda: my_broker().connect(key, secret, chosen, at))
        snapshots.pop(user, None)
        return {**broker_status(), "accounts": accounts}

    @app.get("/api/broker/dnse/accounts")
    def dnse_accounts() -> dict[str, Any]:
        key, secret = dnse_creds()
        throttle(f"dnse:{current_user()}", 10, 60, "Gọi DNSE quá nhiều lần.")
        return {"accounts": account_rows(dnse_call(lambda: dnse_client(key, secret).accounts()))}

    @app.put("/api/broker/dnse/account")
    def dnse_set_account(body: DnseAccountBody) -> dict[str, Any]:
        if body.account_no not in [a["id"] for a in dnse_accounts()["accounts"]]:
            raise CodedError(400, "Tiểu khoản không thuộc tài khoản DNSE này.", "dnse_bad_account")
        my_broker().set_account(body.account_no)
        snapshots.pop(current_user(), None)
        return broker_status()

    @app.delete("/api/broker/dnse", status_code=204)
    def dnse_disconnect(request: Request) -> None:
        """Xóa key, secret và tiểu khoản. Mã đã đồng bộ ở lại Nắm giữ như nhập tay. Cần xác nhận lại (#78)."""
        require_recent(request)
        snapshots.pop(current_user(), None)
        my_broker().disconnect()

    @app.get("/api/broker/dnse/preview")
    def dnse_preview(refresh: bool = False) -> dict[str, Any]:
        account_no, remote, balances, fills, history = snapshot(refresh)
        broker = my_broker()
        rows = build_preview(my_portfolio().list(), remote, broker.synced_symbols(), open_fills(fills, broker.used_fills()))
        return {"account_no": account_no, "rows": rows, "balances": balances, "history": history,
                "limit": access.tier(current_user()).portfolio_max, "status": broker_status()}

    @app.post("/api/broker/dnse/sync")
    def dnse_sync(body: BrokerSyncBody) -> dict[str, Any]:
        """Ghi các mã đã chọn từ ảnh chụp vừa xem trước: thêm mới, ghi lệnh Mua thêm, Chốt theo lịch sử lệnh khớp (#69)
        hoặc sửa thẳng khi không khớp được."""
        symbols = [_symbol(s) for s in body.symbols]
        _, remote, _, fills, _ = snapshot()
        mine, broker = my_portfolio(), my_broker()
        now = datetime.now(ZoneInfo(cfg.data.timezone)).isoformat(timespec="seconds")

        def close(sym: str, day: str, price: float, side: str, qty: int) -> int:
            h = next((x for x in mine.list() if x.symbol == sym), None)
            if h is None:
                raise HTTPException(404, f"{sym} không có trong danh mục.")
            return close_with_signal(mine, h, side, day, price, qty, None)[0]

        results, used = apply_sync(mine, remote, symbols, access.tier(current_user()).portfolio_max,
                                   lambda s: store.get(s, "1D"), fills=open_fills(fills, broker.used_fills()),
                                   close=close, created=now)
        broker.record_fills(used, now)
        done = [r["symbol"] for r in results if r["result"] in ("added", "updated", "replayed", "unchanged")]
        if done:
            broker.mark_synced(done, now)
        return {"results": results, "status": broker_status()}

    # Đặt lệnh qua DNSE (#20, docs/broker-dnse.md#đặt-lệnh-20): chỉ admin, tắt mặc định (WYCKOFF_DNSE_TRADING=1); ngoài
    # Sandbox cần thêm WYCKOFF_DNSE_TRADING_LIVE=1. Mã OTP không lưu, không ghi log; trading token mã hóa qua SecretStore,
    # không route nào trả lại. Hệ thống không tự đặt lệnh: mỗi lệnh do người dùng nhập và gửi kèm {confirm: true}.
    trading_sandbox = is_sandbox(settings.dnse_base_url)
    app.state.dnse_send = None   # test thay bằng hàm giả, không gọi mạng

    def trading_allowed() -> bool:
        return settings.dnse_trading and (trading_sandbox or settings.dnse_trading_live)

    def require_trading() -> str:
        user = current_user()
        if not trading_allowed():
            raise CodedError(403, "Máy chủ này chưa bật đặt lệnh qua DNSE.", "dnse_trading_disabled")
        if not is_admin(user):
            raise CodedError(403, "Đặt lệnh chỉ dành cho tài khoản chủ hệ thống.", "admin_required")
        return user

    def trading_client() -> DnseTradingClient:
        return DnseTradingClient(*dnse_creds(), settings.dnse_base_url, app.state.dnse_send)

    def trading_account() -> str:
        link = my_broker().link()
        if link is None:
            raise CodedError(409, "Chưa kết nối DNSE.", "dnse_not_connected")
        return link.account_no

    def vn_stamp() -> str:
        return datetime.now(ZoneInfo(cfg.data.timezone)).isoformat(timespec="seconds")

    def current_token() -> tuple[Any, datetime] | None:
        return dnse_call(lambda: my_broker().trading_token(datetime.now(timezone.utc), TOKEN_HOURS))

    def trading_call(fn: Callable[[], Any]) -> Any:
        """Như `dnse_call`; DNSE không nhận token thì xóa token đã lưu để giao diện xin OTP lại."""
        try:
            return dnse_call(fn)
        except CodedError as exc:
            if exc.code == "dnse_otp_required":
                my_broker().drop_trading_token()
            raise

    def token_value() -> str:
        token = current_token()
        if token is None:
            raise CodedError(409, "Cần nhập OTP để đặt lệnh (phiên đặt lệnh hiệu lực 8 giờ).", "dnse_otp_required")
        return token[0].reveal()

    def trading_status() -> dict[str, Any]:
        user = current_user()
        link = my_broker().link()
        enabled = trading_allowed() and is_admin(user)
        token = current_token() if enabled and link is not None else None
        return {"enabled": enabled, "sandbox": trading_sandbox, "connected": link is not None,
                "account_no": link.account_no if link else None,
                "token_expires": token[1].astimezone(ZoneInfo(cfg.data.timezone)).isoformat(timespec="seconds") if token else None}

    def used_today(client: DnseTradingClient, account_no: str, exclude_id: str | None = None) -> int | None:
        """Giá trị lệnh đã dùng hôm nay theo sổ lệnh DNSE (#76); không đọc được thì None (trần trong ngày chặn lệnh)."""
        try:
            return day_value_vnd(parse_orders(client.orders(account_no)), exclude_id)
        except DnseError:
            return None

    def order_check(client: DnseTradingClient, account_no: str, symbol: str, side: str, price: float,
                    quantity: int, replacing: str | None = None) -> dict[str, Any]:
        """Kiểm tra trước khi gửi: lô 100, bước giá, trần/sàn (khi DNSE có `secdef`), sức mua/bán; gói tiền mặt; giới hạn an
        toàn (#76): trần một lệnh, trần trong ngày, ngoài Sandbox bắt buộc đặt. `replacing`: lệnh đang sửa, không tính giá
        trị cũ của nó vào tổng ngày."""
        package = cash_package(trading_call(lambda: client.loan_packages(account_no, symbol)))
        if package is None:
            raise CodedError(409, f"Không tìm thấy gói giao dịch tiền mặt cho {symbol} trên DNSE.", "dnse_no_cash_package")
        secdef = trading_call(lambda: client.secdef(symbol))
        ppse = trading_call(lambda: client.ppse(account_no, symbol, int(package["id"]), to_vnd(price)))
        limits = my_broker().limits()
        used = used_today(client, account_no, replacing) if limits.daily_max_vnd is not None else 0
        checks = check_order(side, price, quantity, secdef=secdef, ppse=ppse) + limit_checks(
            to_vnd(price) * quantity, used, limits.order_max_vnd, limits.daily_max_vnd, required=not trading_sandbox)
        return {"symbol": symbol, "side": side, "price": price, "quantity": quantity, "value": round(price * quantity, 3),
                "checks": checks, "blocked": blocked(checks), "exchange": exchange_of(secdef),
                "reference": position_price(secdef.get("basicPrice")) if secdef else None,
                "ceiling": position_price(secdef.get("ceilingPrice")) if secdef else None,
                "floor": position_price(secdef.get("floorPrice")) if secdef else None,
                "loan_package": {"id": int(package["id"]), "name": str(package.get("name") or "")},
                "account_no": account_no, "sandbox": trading_sandbox}

    def log_rows() -> list[dict[str, Any]]:
        return [{"id": e.id, "account_no": e.account_no, "action": e.action, "order_id": e.order_id, "symbol": e.symbol,
                 "side": e.side, "price": e.price, "quantity": e.quantity, "result": e.result, "message": e.message,
                 "sandbox": e.sandbox, "at": e.at} for e in my_broker().order_log()]

    def find_open_order(client: DnseTradingClient, account_no: str, order_id: str) -> dict[str, Any]:
        if not re.fullmatch(r"[0-9A-Za-z_-]{1,40}", order_id):
            raise HTTPException(422, "Mã lệnh không hợp lệ.")
        row = next((o for o in parse_orders(trading_call(lambda: client.orders(account_no))) if o["id"] == order_id), None)
        if row is None:
            raise CodedError(404, "Không có lệnh này trong sổ lệnh hôm nay.", "dnse_order_not_found")
        if not row["open"]:
            raise CodedError(409, f"Lệnh đang ở trạng thái {row['status_label']}, không sửa hay hủy được.", "dnse_order_closed")
        return row

    def run_order(account_no: str, action: str, symbol: str, side: str | None, price: float | None,
                  quantity: int | None, order_id: str | None, fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        """Gửi một lệnh và ghi nhật ký, kể cả khi DNSE từ chối."""
        log = {"account_no": account_no, "action": action, "symbol": symbol, "side": side, "price": price,
               "quantity": quantity, "sandbox": trading_sandbox}
        try:
            result = trading_call(fn)
        except CodedError as exc:
            my_broker().log_order(**log, order_id=order_id, result="error", message=exc.detail, at=vn_stamp())
            raise
        order = parse_order(result) if result else None
        my_broker().log_order(**log, order_id=(order or {}).get("id") or order_id, result="ok",
                              message=(order or {}).get("status_label"), at=vn_stamp())
        return {"order": order, "log": log_rows(), "status": trading_status()}

    @app.get("/api/broker/dnse/trading")
    def dnse_trading_status() -> dict[str, Any]:
        return trading_status()

    def limits_view() -> dict[str, Any]:
        limits = my_broker().limits()
        used = None
        if my_broker().link() is not None and limits.daily_max_vnd is not None:
            used = used_today(trading_client(), trading_account())
        return {"order_max_vnd": limits.order_max_vnd, "daily_max_vnd": limits.daily_max_vnd, "updated_at": limits.updated_at,
                "used_today_vnd": used, "required": not trading_sandbox, "complete": limits.complete}

    @app.get("/api/broker/dnse/limits")
    def dnse_limits() -> dict[str, Any]:
        require_trading()
        return limits_view()

    @app.put("/api/broker/dnse/limits")
    def dnse_set_limits(body: DnseLimitsBody, request: Request) -> dict[str, Any]:
        """Giảm trần thì ghi ngay; tăng hoặc bỏ trần (null) cần xác nhận lại trong 10 phút qua (#78)."""
        user = require_trading()
        throttle(f"dnse-limits:{user}", 10, 300, "Đổi giới hạn quá nhiều lần.")
        old = my_broker().limits()

        def raises(before: int | None, after: int | None) -> bool:
            return before is not None and (after is None or after > before)
        if raises(old.order_max_vnd, body.order_max_vnd) or raises(old.daily_max_vnd, body.daily_max_vnd):
            require_recent(request)
        my_broker().set_limits(body.order_max_vnd, body.daily_max_vnd, vn_stamp())
        return limits_view()

    @app.post("/api/broker/dnse/otp")
    def dnse_send_otp(body: ConfirmBody) -> dict[str, Any]:
        """DNSE gửi mã OTP tới email của tài khoản (tài khoản dùng Smart OTP thì lấy mã trong app DNSE, không cần bước này)."""
        user = require_trading()
        throttle(f"dnse-otp:{user}", 3, 300, "Gửi OTP quá nhiều lần.")
        client = trading_client()
        trading_call(client.send_email_otp)
        return {"sent": True}

    @app.post("/api/broker/dnse/trading-token")
    def dnse_trading_token(body: DnseTokenBody, request: Request) -> dict[str, Any]:
        user = require_trading()
        require_recent(request)   # #78
        throttle(f"dnse-otp-verify:{user}", 5, 300, "Nhập OTP quá nhiều lần.")
        client = trading_client()
        token = trading_call(lambda: client.trading_token(OTP_TYPES[body.otp_type], body.passcode))
        dnse_call(lambda: my_broker().save_trading_token(token))
        return trading_status()

    @app.post("/api/broker/dnse/orders/check")
    def dnse_order_check(body: DnseOrderBody) -> dict[str, Any]:
        user = require_trading()
        throttle(f"dnse-order-check:{user}", 20, 60, "Kiểm tra lệnh quá nhiều lần.")
        return order_check(trading_client(), trading_account(), _symbol(body.symbol), body.side, body.price, body.quantity)

    @app.post("/api/broker/dnse/orders")
    def dnse_place_order(body: DnsePlaceBody) -> dict[str, Any]:
        """Kiểm tra lại ở server rồi mới gửi; mục nào `fail` thì không gửi. Không có đường nào đặt lệnh tự động."""
        user = require_trading()
        throttle(f"dnse-order:{user}", 10, 60, "Gửi lệnh quá nhiều lần.")
        symbol, account_no, client = _symbol(body.symbol), trading_account(), trading_client()
        token = token_value()
        check = order_check(client, account_no, symbol, body.side, body.price, body.quantity)
        if check["blocked"]:
            reasons = "; ".join(c["detail"] for c in check["checks"] if c["status"] == "fail")
            my_broker().log_order(account_no=account_no, action="place", symbol=symbol, side=body.side, price=body.price,
                                  quantity=body.quantity, result="error", message=reasons, sandbox=trading_sandbox, at=vn_stamp())
            raise CodedError(400, f"Lệnh chưa gửi: {reasons}", "dnse_order_blocked")
        package_id = check["loan_package"]["id"]
        return run_order(account_no, "place", symbol, body.side, body.price, body.quantity, None,
                         lambda: client.place(account_no, token, symbol=symbol, side=SIDES[body.side],
                                              price_vnd=to_vnd(body.price), quantity=body.quantity,
                                              loan_package_id=package_id))

    @app.get("/api/broker/dnse/orders")
    def dnse_orders() -> dict[str, Any]:
        user = require_trading()
        throttle(f"dnse-book:{user}", 20, 60, "Tải sổ lệnh quá nhiều lần.")
        client, account_no = trading_client(), trading_account()
        orders = with_unsynced(parse_orders(trading_call(lambda: client.orders(account_no))), my_broker().used_fills())
        return {"orders": orders, "unsynced_count": sum(1 for o in orders if o["unsynced"] > 0), "log": log_rows(),
                "status": trading_status()}

    @app.put("/api/broker/dnse/orders/{order_id}")
    def dnse_replace_order(order_id: str, body: DnseReplaceBody) -> dict[str, Any]:
        user = require_trading()
        throttle(f"dnse-order:{user}", 10, 60, "Gửi lệnh quá nhiều lần.")
        client, account_no = trading_client(), trading_account()
        token = token_value()
        row = find_open_order(client, account_no, order_id)
        side = row["side"] if row["side"] in SIDES else "buy"
        check = order_check(client, account_no, row["symbol"], side, body.price, body.quantity, replacing=order_id)
        failed = [c for c in check["checks"] if c["status"] == "fail" and c["name"] != "power"]   # sức mua đã giữ cho lệnh cũ
        if failed:
            reasons = "; ".join(c["detail"] for c in failed)
            raise CodedError(400, f"Lệnh chưa sửa: {reasons}", "dnse_order_blocked")
        return run_order(account_no, "replace", row["symbol"], row["side"], body.price, body.quantity, order_id,
                         lambda: client.replace(account_no, token, order_id, price_vnd=to_vnd(body.price),
                                                quantity=body.quantity))

    @app.post("/api/broker/dnse/orders/{order_id}/cancel")
    def dnse_cancel_order(order_id: str, body: ConfirmBody) -> dict[str, Any]:
        user = require_trading()
        throttle(f"dnse-order:{user}", 10, 60, "Gửi lệnh quá nhiều lần.")
        client, account_no = trading_client(), trading_account()
        token = token_value()
        row = find_open_order(client, account_no, order_id)
        return run_order(account_no, "cancel", row["symbol"], row["side"], row["price"], row["remaining"] or row["quantity"],
                         order_id, lambda: client.cancel(account_no, token, order_id))

    # Nến realtime (#70, docs/broker-dnse.md#nến-realtime-70): chỉ admin, tắt mặc định (WYCKOFF_REALTIME=1). Nến chỉ để
    # xem, không vào store/cache nên phân tích vẫn chạy trên nến đã đóng. Mỗi lần xem ghi vào realtime_sessions.
    app.state.realtime_connect = None     # test thay bằng kết nối giả, không gọi mạng
    app.state.realtime_transport = None   # test thay REST giả
    app.state.realtime_clock = None       # test cố định giờ
    app.state.realtime_autostart = True   # test tắt để không chạy vòng lặp WebSocket nền
    app.state.realtime_hub = None
    realtime_log = RealtimeLog(db)
    app.state.realtime_log = realtime_log

    def realtime_ready() -> bool:
        return settings.realtime and bool(settings.dnse_md_api_key and settings.dnse_md_api_secret)

    def realtime_hub() -> RealtimeHub:
        if app.state.realtime_hub is None:
            app.state.realtime_hub = RealtimeHub(
                settings.dnse_md_api_key, settings.dnse_md_api_secret, settings.dnse_md_ws_url, settings.dnse_md_base_url,
                connect=app.state.realtime_connect, transport=app.state.realtime_transport, clock=app.state.realtime_clock)
            live = getattr(app.state, "paper_live", None)
            if live is not None:      # khớp trong phiên (#85 giai đoạn 2) nhận mọi lệnh khớp của `tick_extra`
                app.state.realtime_hub.on_trade = live.on_trade
        return app.state.realtime_hub

    def realtime_admin(request: Request) -> str:
        """Nến realtime, Bước giá: admin, hoặc tài khoản trong nhóm thử nghiệm đã kích hoạt bằng mã mời (#98)."""
        user = current_user()
        if not is_admin(user):
            account = auth.account_by_login(user)
            if account is not None and account.member:
                return user
            raise CodedError(403, "Dữ liệu realtime dành cho tài khoản đã kích hoạt bằng mã mời.", "realtime_members_only")
        # Lớp 3 của #70: phiên phải qua bước hai khi máy chủ bắt buộc hai lớp (#78)
        if settings.mfa_enforce and auth.enabled and auth.session_auth(request.cookies.get(COOKIE_NAME)).mfa_at is None:
            raise CodedError(403, "Nến realtime cần phiên đăng nhập có xác thực hai lớp.", MFA_SETUP_REQUIRED)
        return user

    def realtime_viewer(request: Request) -> str:
        """Bước giá: admin như nến realtime; phiên chơi thử (#88) chỉ khi máy chủ bật `WYCKOFF_REALTIME_TRIAL=1`."""
        user = current_user()
        if user.startswith("trial:"):
            if not (settings.realtime and settings.realtime_trial):
                raise CodedError(403, "Bước giá realtime chưa mở cho phiên chơi thử.", "realtime_disabled")
            throttle(f"realtime-trial-ip:{client_ip(request)}", 240, 60, "Gọi bước giá quá nhiều lần.")
            return user
        return realtime_admin(request)

    def shared_viewer(user: str) -> bool:
        """Phiên chơi thử hoặc thành viên nhóm thử nghiệm (#98): không được mở thêm mã khi đã chạm trần kênh DNSE."""
        return user.startswith("trial:") or not is_admin(user)

    def touch_depth_capped(hub: Any, s: str, user: str) -> None:
        """Không mở thêm mã mới khi số mã Bước giá đang nghe đã chạm trần (giữ số kênh DNSE); admin không bị chặn."""
        if shared_viewer(user) and s not in hub.depth_leases and len(hub.depth_leases) >= TRIAL_DEPTH_MAX_SYMBOLS:
            return
        hub.touch_depth(s)

    def touch_capped(hub: Any, s: str, user: str) -> None:
        """Nến realtime (#98): thành viên không mở thêm mã khi số mã đang nghe đã chạm trần; admin không bị chặn."""
        if shared_viewer(user) and s not in hub.leases and len(hub.leases) >= TRIAL_DEPTH_MAX_SYMBOLS:
            return
        hub.touch(s)
        touch_depth_capped(hub, s, user)    # dòng giá trực tiếp (#89) cần KL lệnh khớp cuối, GT từ `tick_extra`

    ticks = TickStore(db)
    app.state.ticks = ticks

    def realtime_now() -> datetime:
        return app.state.realtime_clock() if app.state.realtime_clock else datetime.now(ZoneInfo(cfg.data.timezone))

    @app.get("/api/realtime")
    def realtime_status(request: Request) -> dict[str, Any]:
        realtime_viewer(request)
        now = realtime_now()
        return {"enabled": realtime_ready(), "market_open": in_session(now)}

    @app.get("/api/realtime/{symbol}")
    async def realtime_symbol(symbol: str, request: Request, tf: str = "1D") -> dict[str, Any]:
        user = realtime_admin(request)
        if not realtime_ready():
            raise CodedError(403, "Máy chủ này chưa bật nến realtime.", "realtime_disabled")
        throttle(f"realtime:{user}", 120, 60, "Gọi nến realtime quá nhiều lần.")
        s, t = _symbol(symbol), _tf(tf)
        hub = realtime_hub()
        now = hub.now()
        daily = await asyncio.to_thread(lambda: store.get(s, "1D").view)
        week = (await asyncio.to_thread(lambda: store.get(s, "1W").view)) if t == "1W" else None
        last_bar = daily["bars"][-1] if daily.get("bars") else None
        if in_session(now) and not (last_bar and str(last_bar["t"]) >= now.date().isoformat()):
            touch_capped(hub, s, user)
            if hub.needs_prime(s):
                await asyncio.to_thread(hub.prime, s)
            if app.state.realtime_autostart:
                hub.ensure_running()
            await asyncio.to_thread(realtime_log.seen, user, client_ip(request), s, now)
        week_bar = week["bars"][-1] if week and week.get("bars") else None
        out = realtime_bar(hub.candle(s), hub.info.get(s), last_bar, week_bar, t, now)
        out["quote"] = hub.quote(s) if out["status"] in ("live", "held") else None
        return out

    market_live = LiveBoard(realtime_hub, realtime_now)
    app.state.market_live = market_live

    @app.get("/api/realtime/market/stocks")
    async def realtime_market_stocks(request: Request, ds: str | None = None) -> dict[str, Any]:
        """Giá trong phiên của mọi mã HOSE cho mốc 1 phiên của trang Thị trường (wyckoff/market_live.py): cùng quyền với nến
        realtime, chỉ hỏi DNSE khi có người xem. `ds`: id danh sách đang mở ở cột trái trang Phương pháp Wyckoff, mã của
        danh sách đó được hỏi dày hơn. `off`: ngoài phiên, hoặc số cuối phiên của hôm nay đã có trong cache/."""
        user = realtime_admin(request)
        if not realtime_ready():
            raise CodedError(403, "Máy chủ này chưa bật dữ liệu realtime.", "realtime_disabled")
        throttle(f"realtime-market:{user}", 60, 60, "Gọi giá trong phiên quá nhiều lần.")
        now = realtime_now().astimezone(tz)
        today = now.date()
        base = await asyncio.to_thread(market_breadth)
        off = {"status": "off", "session_day": None, "updated": None, "loaded": 0, "total": 0, "stocks": {}, "distribution": None}
        if (not is_trading_day(today, paper_holidays) or now.hour < 9 or not base["session_day"]
                or base["session_day"] >= today.isoformat()):
            return off
        rows = sorted((x for x in base["stocks"] if x["ex"] == "HOSE" and x["cap"]), key=lambda x: -x["cap"])
        focus = (await asyncio.to_thread(lambda: symbol_lists().symbols(ds)) if ds else None) or ()
        market_live.touch({x["s"]: x["c"] for x in rows}, focus)
        hub = realtime_hub()
        if in_session(now):
            hub.touch_index()
        if app.state.realtime_autostart:
            market_live.ensure_running()
            if in_session(now):
                hub.ensure_running()
        await asyncio.to_thread(realtime_log.seen, user, client_ip(request), "HOSE", now)
        tick, _ = hub.index_live("VNINDEX", today)
        return market_live.view((tick.value / tick.prior - 1) * 100 if tick and tick.prior else None)

    async def depth_with_snapshot(hub: Any, s: str, now: datetime) -> tuple[dict[str, Any], date]:
        """Bước giá trong RAM; ngoài giờ giao dịch mà RAM không còn gì (khởi động lại, sang ngày mới) thì ảnh chụp cuối
        phiên gần nhất đã lưu (#89). `session_day` là phiên của số liệu, `None` khi chưa có gì."""
        out = hub.depth(s)
        day = now.astimezone(tz).date()
        has = lambda x: bool(x["bid"] or x["offer"] or x["trade"] is not None)   # noqa: E731
        if out["ref"] is None and has(out) and out["trade"] is not None and hasattr(hub, "fill_info"):
            # Có lệnh khớp hôm nay nhưng chưa có tham chiếu (mã chỉ được nghe cả phiên): hỏi secdef một lần rồi đọc lại
            if await asyncio.to_thread(hub.fill_info):
                out = hub.depth(s)
        if not has(out) and not in_session(now):
            snap = await asyncio.to_thread(ticks.snapshot, s, day)
            if snap:
                day, data = snap
                out.update(data)
        out["session_day"] = day.isoformat() if has(out) else None
        return out, day

    @app.get("/api/realtime/{symbol}/depth")
    async def realtime_depth(symbol: str, request: Request) -> dict[str, Any]:
        """Bước giá (#89, docs/paper-trading.md#bước-giá): mức giá mua, bán tốt nhất, lệnh khớp, nước ngoài của mã đang
        xem ở Đầu tư giả lập. Admin khi bật `WYCKOFF_REALTIME=1`; phiên chơi thử thêm `WYCKOFF_REALTIME_TRIAL=1`
        (giới hạn tần suất chặt hơn). Ghi nhật ký xem."""
        user = realtime_viewer(request)
        if not realtime_ready():
            raise CodedError(403, "Máy chủ này chưa bật dữ liệu realtime.", "realtime_disabled")
        throttle(f"realtime-depth:{user}", 60 if user.startswith("trial:") else 120, 60, "Gọi bước giá quá nhiều lần.")
        s = _symbol(symbol)
        hub = realtime_hub()
        now = hub.now()
        if in_session(now):
            touch_depth_capped(hub, s, user)
            if hub.needs_prime(s):
                await asyncio.to_thread(hub.prime, s)
            if app.state.realtime_autostart:
                hub.ensure_running()
            await asyncio.to_thread(realtime_log.seen, user, client_ip(request), s, now)
        out, day = await depth_with_snapshot(hub, s, now)
        # Lệnh khớp cả ngày đã lưu (#89) thay cho danh sách trong RAM từ lúc mở thẻ; ngoài giờ là của phiên ảnh chụp
        out.update(await asyncio.to_thread(ticks.tape, s, day, out["ref"]))
        return out

    @app.get("/api/realtime/{symbol}/trades")
    async def realtime_trades(symbol: str, request: Request, before: float | None = None,
                              limit: int = 100) -> dict[str, Any]:
        """Trang lệnh khớp cũ hơn của Bước giá (#89): `before` là `seq` (KL cộng dồn) của dòng cuối đang có."""
        user = realtime_viewer(request)
        throttle(f"realtime-trades:{user}", 60, 60, "Tải lệnh khớp quá nhiều lần.")
        s, now = _symbol(symbol), realtime_now()
        if realtime_ready():
            depth, day = await depth_with_snapshot(realtime_hub(), s, now)    # cùng phiên, tham chiếu với Bước giá
        else:
            depth, day = {"ref": None}, now.astimezone(tz).date()
        rows = await asyncio.to_thread(ticks.trades, s, day, depth["ref"], before=before, limit=limit)
        return {"trades": rows}

    @app.get("/api/paper/depth-snapshot/{symbol}")
    async def paper_depth_snapshot(symbol: str) -> dict[str, Any]:
        """Ảnh chụp Bước giá cuối phiên gần nhất của mã (3 mức giá mua, bán, dư mua, dư bán, Thấp/TB/Cao, nước ngoài), cho
        tài khoản không có nến realtime: tab Đặt lệnh vẫn có bảng 3 bước giá của phiên đã đóng. Cùng nguồn với Bảng giá
        (`TickStore.snapshot`), không có lệnh khớp; chưa có ảnh chụp thì `session_day` là `None` và các mức giá trống."""
        user = current_user()
        throttle(f"depth-snapshot:{user}", 120, 60, "Gọi bước giá quá nhiều lần.")
        s = _symbol(symbol)
        snap = await asyncio.to_thread(ticks.snapshot, s, paper_clock().date())
        empty: dict[str, Any] = {"status": "closed", "updated": None, "exchange": None, "ref": None, "ceiling": None,
                                 "floor": None, "bid": [], "offer": [], "total_bid": None, "total_offer": None,
                                 "totals_from_levels": False, "trade": None, "foreign": None}
        if not snap:
            return {**empty, "session_day": None}
        day, data = snap
        return {**empty, **{k: v for k, v in data.items() if k in empty}, "status": "closed", "session_day": day.isoformat()}

    # Giả lập mua bán (#60): vị thế giả định, mọi người dùng, không cần gói. Dữ liệu riêng, không gửi LLM hay Telegram.
    def forward_tester() -> ForwardTester:
        return store.forward_tester()

    def forward_catalog() -> list[dict[str, Any]]:
        out = []
        for g in store.rule_catalog():
            kinds = [k for k in g["kinds"] if k["kind"] in PRICE_KINDS]
            if kinds:
                out.append({**g, "kinds": kinds})
        return out

    @app.get("/api/forward-test")
    def forward_test() -> dict[str, Any]:
        mine = forward_store()
        rows = forward_tester().rows(mine.list(), mine)   # lưu đệm tiến độ quét và tín hiệu quy tắc
        notices = ["Dữ liệu đồng bộ theo lần gần nhất; máy chủ không tự cập nhật giá."] if cfg.data.offline else []
        return {"rows": rows, "summary": forward_summary(rows), "limit": MAX_POSITIONS, "rule_limit": MAX_RULES,
                "cost_pct": cfg.backtest.cost_pct, "rule_catalog": forward_catalog(),
                "rule_sets": [{"id": x.id, "name": x.name, "usable": len(price_rules_only(list(x.rules))), "total": len(x.rules)}
                              for x in my_portfolio().rule_sets()],
                "as_of": max((r["as_of"] for r in rows if r.get("as_of")), default=None), "notices": notices}

    @app.post("/api/forward-test", status_code=201)
    def add_forward_position(body: NewForwardPosition) -> dict[str, Any]:
        sym = _symbol(body.symbol)
        today = datetime.now(ZoneInfo(cfg.data.timezone)).date()
        if body.buy_date > today:
            raise HTTPException(422, "Ngày mua không được sau hôm nay.")
        rules: list[Rule] = []
        for r in body.rules:
            value = checked_rule(r.kind, r.value, r.vol_min, r.min_sessions, r.period)
            if r.kind not in PRICE_KINDS:
                raise HTTPException(422, "Loại quy tắc này chưa dùng được ở trang Giả lập mua bán (cần dữ liệu cấu trúc hoặc chỉ số).")
            rules.append(Rule(0, sym, r.kind, value, normalize_rule_side(r.kind, r.side), False, r.vol_min, r.min_sessions, r.period))
        if body.rule_set_id is not None:
            chosen = my_portfolio().rule_set(body.rule_set_id)
            if chosen is None:
                raise HTTPException(404, "Bộ quy tắc không còn tồn tại.")
            rules += [Rule(0, sym, r.kind, r.value, r.side, False, r.vol_min, r.min_sessions, r.period)
                      for r in price_rules_only(list(chosen.rules))]
        seen: set[tuple] = set()
        keyed = [(r, (r.kind, r.value, r.vol_min, r.min_sessions, r.period)) for r in rules]
        rules = [r for r, k in keyed if not (k in seen or seen.add(k))]
        if not rules:
            raise HTTPException(422, "Chọn ít nhất một quy tắc bán.")
        if len(rules) > MAX_RULES:
            raise HTTPException(422, f"Tối đa {MAX_RULES} quy tắc cho một vị thế.")
        try:
            forward_tester().load_bars(sym, body.buy_date.isoformat())   # mã không có dữ liệu -> báo lỗi, không lưu
        except DataUnavailable as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        try:
            p = forward_store().add(sym, body.quantity, body.buy_price, body.buy_date.isoformat(), today.isoformat(), rules)
        except PositionsFull as exc:
            raise CodedError(409, f"Tối đa {MAX_POSITIONS} vị thế giả định. Xóa bớt một vị thế để thêm mới.", "forward_full") from exc
        return {"id": p.id, "symbol": p.symbol}

    @app.delete("/api/forward-test/{position_id}", status_code=204)
    def delete_forward_position(position_id: int) -> None:
        if not forward_store().delete(position_id):
            raise HTTPException(404, "Vị thế không còn tồn tại.")

    @app.post("/api/forward-test/{position_id}/sell")
    def sell_forward_position(position_id: int, body: ManualSale) -> dict[str, Any]:
        """Bán thủ công một vị thế giả định (chốt lãi hoặc chốt lỗ): hệ thống không tự bán, người dùng quyết định."""
        p = next((x for x in forward_store().list() if x.id == position_id), None)
        if p is None:
            raise HTTPException(404, "Vị thế không còn tồn tại.")
        if body.sell_date is not None and body.sell_date > datetime.now(ZoneInfo(cfg.data.timezone)).date():
            raise HTTPException(422, "Ngày bán không được sau hôm nay.")
        try:
            sale = forward_tester().manual_sale(p, body.side, body.sell_date.isoformat() if body.sell_date else None, body.sell_price)
        except SaleError as exc:
            raise HTTPException(409, str(exc)) from exc
        except DataUnavailable as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        if not forward_store().sell_manually(position_id, replace(sale, note=body.note)):
            raise HTTPException(409, "Vị thế này đã có lệnh bán giả định.")
        return {"sell_date": sale.sell_date, "sell_price": sale.sell_price, "side": sale.side, "manual": True}

    @app.delete("/api/forward-test/{position_id}/sell", status_code=204)
    def undo_forward_sale(position_id: int) -> None:
        """Bỏ lệnh bán thủ công để vị thế được theo dõi tiếp."""
        if not forward_store().undo_manual_sale(position_id):
            raise HTTPException(404, "Vị thế không có lệnh bán thủ công.")

    @app.put("/api/forward-test/{position_id}/note")
    def forward_note(position_id: int, body: SaleNote) -> dict[str, Any]:
        """Sửa hoặc xóa ghi chú lý do chốt của vị thế giả định đã chốt (#66)."""
        if not forward_store().set_note(position_id, body.note):
            raise HTTPException(404, "Vị thế không có lệnh chốt.")
        return {"id": position_id, "note": clean_note(body.note)}

    @app.get("/api/forward-test/export")
    def export_forward() -> Response:
        """Vị thế giả định (đang giữ và đã chốt) ra CSV (#66), chỉ của người đang đăng nhập."""
        mine = forward_store()
        positions = mine.list()
        rows = forward_tester().rows(positions, mine)
        return csv_file(forward_csv(list(zip(positions, rows))), "gia-lap-mua-ban")

    # Đầu tư giả lập (#85, docs/paper-trading.md): mọi người dùng, không cần gói. Dữ liệu riêng, không gửi LLM hay Telegram.
    paper_cfg = load_paper_config()
    paper_holidays = load_holidays()
    papers = PaperStore(db, owner, paper_cfg, paper_holidays)
    app.state.paper_clock = None      # test cố định giờ
    app.state.paper_secdef = None     # test thay secdef giả, không gọi mạng

    def paper_secdef() -> SecdefSource:
        if app.state.paper_secdef is None:
            app.state.paper_secdef = dnse_secdef(settings.dnse_md_api_key, settings.dnse_md_api_secret,
                                                 settings.dnse_md_base_url)
        return app.state.paper_secdef

    def paper_bars(sym: str) -> list[dict[str, Any]]:
        return store.get(sym, "1D").view["bars"]

    def paper_index_closes() -> tuple[str | None, list[tuple[date, float]]]:
        """Đóng cửa chỉ số so sánh (HOSE -> VNINDEX) đọc thẳng từ cache/ cho tab Tài sản; chưa có file thì rỗng."""
        from wyckoff.data.cache import cache_path, load_cache
        from wyckoff.market import benchmark_for

        bench = benchmark_for(cfg.data.exchange, cfg.market)
        df = load_cache(cache_path(settings.cache_dir, bench))
        if df is None or df.empty:
            return None, []
        return bench, [(t.date(), float(c)) for t, c in df["close"].items()]

    # Bảng giá đọc lại 400+ file nến ngày mỗi lần mở; dữ liệu chỉ đổi khi script đồng bộ giá chạy (cuối phiên) nên giữ
    # kết quả vài giây dùng chung cho mọi người xem. Chỉ đọc: route sao chép từng dòng trước khi ghép Bước giá.
    app.state.board_ttl = 5.0       # giây; test đặt 0 để luôn đọc lại
    def paper_sparks(symbols: list[str]) -> dict[str, list[float]]:
        """Đóng cửa 30 phiên gần nhất trong cache/ cho đường giá nhỏ ở cột mã của trang Đặt lệnh."""
        from wyckoff.paper.board import sparks

        return sparks(settings.cache_dir, symbols)

    def paper_candles(symbol: str) -> list[dict[str, Any]]:
        """Nến ngày gần nhất trong cache/ cho ngăn chi tiết của Bảng giá."""
        from wyckoff.data.cache import cache_path
        from wyckoff.paper.board import read_candles

        return read_candles(cache_path(settings.cache_dir, symbol))

    board_cache: list[Any] = [0.0, None]     # [lúc tính (monotonic), kết quả]

    def paper_board_source() -> dict[str, Any]:
        """Giá cuối phiên mọi mã (không gồm chỉ số) trong cache/ cho tab Bảng giá (#85)."""
        from wyckoff.market_breadth import load_sectors
        from wyckoff.paper.board import board

        now = time.monotonic()
        if board_cache[1] is not None and now - board_cache[0] < app.state.board_ttl:
            return board_cache[1]
        syms = [s for s in cached_symbols(settings.cache_dir) if not is_index(s, store.cfg)]
        data = board(settings.cache_dir, syms, {s: i.exchange for s, i in symbol_names.items()},
                     {s: i.name for s, i in symbol_names.items()}, {s: x.label for x in load_sectors() for s in x.symbols},
                     lambda s, day: symbol_names[s].exchange_on(day) if s in symbol_names else None)
        board_cache[:] = [now, data]
        return data

    def paper_board_depth(rows: list[dict[str, Any]]) -> dict[str, tuple[dict[str, Any], bool]]:
        """3 bước giá và nước ngoài cho tab Bảng giá (#85, docs/paper-trading.md#bảng-giá). Trong phiên: dữ liệu trực tiếp
        trong RAM, chỉ admin (cùng quyền nến realtime). Còn lại: ảnh chụp cuối phiên đã lưu, chỉ khi cùng phiên với giá
        trong cache/ của dòng đó (cache chỉ có phiên đã đóng nên không lộ dữ liệu trong phiên). Phiên chơi thử (#88) xem
        được dữ liệu trực tiếp khi bật `WYCKOFF_REALTIME_TRIAL=1`."""
        out: dict[str, tuple[dict[str, Any], bool]] = {}
        hub = app.state.realtime_hub
        user = current_user()
        viewer = is_admin(user) or (user.startswith("trial:") and settings.realtime_trial)
        if not viewer and not user.startswith("trial:"):    # thành viên kích hoạt bằng mã mời (#98), như `realtime_admin`
            account = auth.account_by_login(user)
            viewer = account is not None and account.member
        if hub is not None and realtime_ready() and viewer:
            now = hub.now()
            if in_session(now):
                today = now.astimezone(tz).date().isoformat()
                for row in rows:
                    sym = row["symbol"]
                    if sym in hub.books or sym in hub.trades:
                        d = hub.depth(sym)
                        if d["bid"] or d["offer"] or d["trade"] is not None:
                            out[sym] = ({**d, "session": today}, True)
        # Ngoài phiên: ảnh chụp cuối phiên mới nhất của mã, không cũ hơn phiên của giá trong cache/ (sau 15:00 ảnh chụp
        # của phiên vừa đóng có thể mới hơn cache tới lúc đồng bộ giá cuối ngày)
        rest = [row for row in rows if row["symbol"] not in out]
        if rest:
            snaps = ticks.latest_snapshots(date.fromisoformat(min(row["session"] for row in rest)))
            for row in rest:
                snap = snaps.get(row["symbol"])
                if snap is not None and snap["snapshot_day"] >= row["session"]:
                    out[row["symbol"]] = (snap, False)
        return out

    def board_symbols() -> set[str]:
        """Mã nghe thêm 3 bước giá và nước ngoài cả phiên cho tab Bảng giá (#85): cấu hình, cả rổ VN30 (nhóm lọc VN30
        của Bảng giá đọc `margin_symbols`, sửa `tape_symbols` cũng không làm rổ thiếu mã) và mã đang giữ."""
        if not paper_cfg.board_depth:
            return set()
        return (set(paper_cfg.tape_symbols) | set(paper_cfg.margin_symbols) | set(papers.held_symbols())) - {"DEMO"}

    # Khớp trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên): WYCKOFF_PAPER_LIVE=1,
    # dùng chung kết nối của nến realtime; job sau phiên vẫn chạy để bù phần luồng tick chưa xét
    app.state.paper_minutes = None    # test thay nến phút giả, không gọi mạng

    def paper_minutes(sym: str, day: date) -> list[Any]:
        if app.state.paper_minutes is None:
            app.state.paper_minutes = dnse_minutes(environ={
                "WYCKOFF_DNSE_MD_API_KEY": settings.dnse_md_api_key,
                "WYCKOFF_DNSE_MD_API_SECRET": settings.dnse_md_api_secret,
                "WYCKOFF_DNSE_MD_BASE_URL": settings.dnse_md_base_url})
        fetch: MinuteSource = app.state.paper_minutes
        return fetch(sym, day)

    # Thẻ 4 chỉ số trên Bảng giá (#85, docs/paper-trading.md#thẻ-chỉ-số): nến phút chỉ số DNSE, đệm dùng chung mọi
    # người dùng; độ rộng thị trường đếm trên giá cuối phiên trong cache/
    app.state.index_intraday = None    # test thay IndexIntraday với nguồn giả, không gọi mạng

    def index_intraday() -> IndexIntraday:
        if app.state.index_intraday is None:
            env = {"WYCKOFF_DNSE_MD_API_KEY": settings.dnse_md_api_key,
                   "WYCKOFF_DNSE_MD_API_SECRET": settings.dnse_md_api_secret,
                   "WYCKOFF_DNSE_MD_BASE_URL": settings.dnse_md_base_url}
            daily = dnse_ohlcv("INDEX", environ=env)

            def prev_close(sym: str, day: date) -> float | None:
                df = daily(sym, (day - timedelta(days=20)).isoformat(), day.isoformat())
                prior = df[df["time"].dt.date < day]
                return float(prior["close"].iloc[-1]) if not prior.empty else None

            app.state.index_intraday = IndexIntraday(dnse_minutes(environ=env, kind="INDEX"), prev_close,
                                                     paper_holidays)
        return app.state.index_intraday

    # Khối lượng 5 phút của các phiên đã đóng cho thanh khoản cùng giờ (trang VN-Index); test thay nguồn giả
    app.state.market_volume = None

    def market_volume() -> Any:
        from wyckoff.market_session import VolumeHistory
        if app.state.market_volume is None:
            env = {"WYCKOFF_DNSE_MD_API_KEY": settings.dnse_md_api_key,
                   "WYCKOFF_DNSE_MD_API_SECRET": settings.dnse_md_api_secret,
                   "WYCKOFF_DNSE_MD_BASE_URL": settings.dnse_md_base_url}
            app.state.market_volume = VolumeHistory(dnse_minutes(environ=env, kind="INDEX"), paper_holidays)
        return app.state.market_volume

    # Chế độ Ngày của thẻ chỉ số (docs/paper-trading.md#thẻ-chỉ-số): nến ngày DNSE, đệm một giờ dùng chung mọi người dùng
    app.state.index_daily = None    # test thay IndexDaily với nguồn giả, không gọi mạng

    def index_daily() -> IndexDaily:
        if app.state.index_daily is None:
            env = {"WYCKOFF_DNSE_MD_API_KEY": settings.dnse_md_api_key,
                   "WYCKOFF_DNSE_MD_API_SECRET": settings.dnse_md_api_secret,
                   "WYCKOFF_DNSE_MD_BASE_URL": settings.dnse_md_base_url}
            fetch = dnse_ohlcv("INDEX", environ=env)

            def rows(sym: str, start: date, end: date) -> list[dict[str, Any]]:
                df = fetch(sym, start.isoformat(), end.isoformat())
                return [{"day": r.time.date(), "open": float(r.open), "high": float(r.high), "low": float(r.low),
                         "close": float(r.close), "volume": int(r.volume)} for r in df.itertuples()]

            app.state.index_daily = IndexDaily(rows)
        return app.state.index_daily

    @app.get("/api/market/indices-daily")
    async def market_indices_daily() -> dict[str, Any]:
        """Nến ngày 4 chỉ số cho chế độ Ngày của thẻ; phiên hôm nay gộp từ nến phút đã đệm (`index_intraday`)."""
        return await asyncio.to_thread(lambda: daily_view(index_daily(), index_intraday(), paper_clock()))

    @app.get("/api/market/session")
    async def market_session() -> dict[str, Any]:
        """Trang VN-Index: khối lượng lũy kế trong phiên so với phiên trước và trung bình 20 phiên cùng giờ, cùng nhận
        định trong phiên sinh từ thẻ VN-Index (wyckoff/market_session.py). Không có dữ liệu người dùng."""
        from wyckoff.market_session import live_brief, session_view

        live_source = None
        if realtime_ready():
            hub = realtime_hub()
            if in_session(hub.now()):
                hub.touch_index()
            live_source = hub.index_live

        def build() -> dict[str, Any]:
            now = paper_clock()
            view = session_view(index_intraday(), market_volume(), now, live_source)
            cards = indices_view(index_intraday(), paper_board_source(),
                                 {"vn30": paper_cfg.margin_symbols, "vn100": paper_cfg.vn100_symbols}, now, live_source)
            card = next((c for c in cards["indices"] if c["id"] == "VNINDEX"), None)
            same = card is not None and card["points_day"] == view["session_day"]
            # Sau đóng cửa vẫn trả nhận định của phiên vừa đóng: số toàn thị trường cuối ngày có thể chưa đồng bộ
            try:     # mốc kỹ thuật cho điểm cần theo dõi; thiếu thì bỏ qua
                levels = store.market(tail=closed_index_tail).get("levels")
            except DataUnavailable:
                levels = None
            view["brief"] = live_brief(card, view["liquidity"], levels) if same else None
            return view

        return await asyncio.to_thread(build)

    @app.get("/api/market/intraday-5d")
    async def market_intraday_5d() -> dict[str, Any]:
        """Khung 5D của biểu đồ VN-Index: nến 15 phút của 5 phiên gần nhất (wyckoff/market_session.py::multi_day_view),
        dùng chung đệm nến phút với thanh khoản cùng giờ. Không có dữ liệu người dùng."""
        from wyckoff.market_session import multi_day_view

        live_source = None
        if realtime_ready():
            hub = realtime_hub()
            if in_session(hub.now()):
                hub.touch_index()
            live_source = hub.index_live
        return await asyncio.to_thread(lambda: multi_day_view(index_intraday(), market_volume(), paper_clock(), live_source))

    @app.get("/api/market/indices-intraday")
    async def market_indices_intraday() -> dict[str, Any]:
        """Thẻ chỉ số. Máy chủ bật realtime (`WYCKOFF_REALTIME=1`) thì mỗi lần gọi trong giờ giao dịch gia hạn việc nghe
        kênh chỉ số của DNSE (`RealtimeHub.touch_index`), và số trong phiên lấy từ luồng; mọi người dùng xem được."""
        live_source = None
        if realtime_ready():
            hub = realtime_hub()
            if in_session(hub.now()):
                hub.touch_index()
                if app.state.realtime_autostart:
                    hub.ensure_running()
            live_source = hub.index_live
        return await asyncio.to_thread(lambda: indices_view(
            index_intraday(), paper_board_source(), {"vn30": paper_cfg.margin_symbols, "vn100": paper_cfg.vn100_symbols},
            paper_clock(), live_source))

    def tape_symbols() -> set[str]:
        """Mã lưu lệnh khớp cả phiên (#89): cấu hình, mã đang giữ và có lệnh chờ trong tài khoản giả lập."""
        today = paper_clock().date()
        return (set(paper_cfg.tape_symbols) | set(papers.held_symbols())
                | {o.symbol for o in papers.live_orders(today)}) - {"DEMO"}

    app.state.tick_recorder = (TickRecorder(ticks, realtime_hub, lambda: paper_clock(), tape_symbols, in_session,
                                            board=board_symbols)
                               if realtime_ready() else None)
    app.state.paper_live = (PaperLive(papers, realtime_hub, lambda: paper_clock(), paper_cfg, minutes=paper_minutes,
                                      in_session=in_session, leader=LeaderLock(db.url))
                            if settings.paper_live and realtime_ready() else None)

    # Giải đấu (#86, docs/contests.md): tài khoản giải dùng chung route /api/paper* qua ?account=<mã giải>
    contests = ContestStore(db, papers, load_contest_config(), paper_holidays)

    def last_close(sym: str) -> float | None:
        from wyckoff.data.cache import cache_path
        from wyckoff.paper.board import read_tail
        tail = read_tail(cache_path(settings.cache_dir, sym))
        return tail.last[1] if tail else None

    contests.last_close = last_close       # tỷ trọng một mã của giải nhóm tính theo giá đóng cửa gần nhất
    contest_rules = load_rules()
    app.state.contests = contests
    shares = ShareStore(db, contests)     # thẻ chia sẻ (#86 bước 6), cũng đếm lượt đăng ký ở /api/auth/signup

    def paper_clock() -> datetime:
        return app.state.paper_clock() if app.state.paper_clock else datetime.now(tz)

    def my_paper(account: str | None) -> PaperStore:
        if not account:
            return papers.for_user(current_user())
        if current_user().startswith("trial:"):
            raise HTTPException(404, "Không có tài khoản giải này.")
        try:
            return contests.account_store(account, current_user())
        except ValueError:
            raise HTTPException(404, "Không có tài khoản giải này.") from None

    def my_paper_accounts() -> list[dict[str, Any]]:
        user = current_user()
        return [] if user.startswith("trial:") else contests.accounts(user, paper_clock())

    ceremonies = CeremonyStore(db, contests)    # lịch lễ trao giải (#86 bước 7c)
    app.state.ceremonies = ceremonies
    app.include_router(contest_router(store=contests, shares=shares, ceremonies=ceremonies, rules=lambda: contest_rules,
                                      clock=paper_clock, current_user=current_user, throttle=throttle,
                                      is_admin=is_admin, index_closes=lambda: paper_index_closes()[1]))
    app.include_router(share_router(shares=shares, client_ip=client_ip, throttle=throttle))
    # Giải nhóm do người dùng tạo (#102, docs/private-league.md): mã mời, sảnh chờ, bảng của thành viên
    leagues = LeagueStore(contests)
    app.state.leagues = leagues
    from wyckoff.paper.rights import cache_closes
    app.include_router(league_router(store=leagues, clock=paper_clock, current_user=current_user, throttle=throttle,
                                     shares=shares,
                                     # đọc file mỗi lần gọi: giá trong cache/ đổi sau mỗi lần đồng bộ
                                     closes=lambda sym: cache_closes(settings.cache_dir)(sym)))
    # Hành trình đầu tư (#95, docs/journey.md): tiến độ 5 chặng từ dữ liệu sẵn có, nhận thưởng XP, Ngọc
    journeys = JourneyStore(db, lambda: datetime.now(tz))
    app.include_router(journey_router(store=journeys, current_user=current_user))
    # Giấy chứng nhận đầu tư (#104, wyckoff/certificates.py): tiêu chí từ tiến độ học, Sảnh Gieo Hạt, tài khoản Tập
    # luyện; bài thi tổng hợp rút từ ngân hàng quiz khóa học và tình huống config/cert_scenarios.json
    def cert_chapters(course_id: str) -> list[tuple[int, set[str], bool]]:
        cs = courses[course_id]
        return [(ch.number, {x.id for x in ch.lessons}, chapter_quiz_path(cs.slides_dir, ch.number).is_file())
                for ch in cs.chapters()]

    def cert_bank(level: int) -> list[dict[str, Any]]:
        spec = EXAMS[level]
        out = [q for cid in spec.courses for q in quiz_bank(cid, courses[cid].slides_dir)]
        return out + (load_scenarios(settings.cert_scenarios) if spec.scenarios else [])

    certificates = CertificateStore(db, lambda: datetime.now(tz), chapters=cert_chapters, bank=cert_bank,
                                    closes=lambda s: view_closes(paper_bars(s)), holidays=paper_holidays)
    app.include_router(certificate_router(store=certificates, db=db, current_user=current_user, throttle=throttle,
                                          can_preview=lambda u: settings.cert_dev and is_admin(u)))
    # Chuông thông báo (docs/notifications.md): tin của người gọi. Tin Hành trình tính khi hỏi số chưa đọc (tiến độ tất
    # định từ dữ liệu sẵn có, không có sự kiện riêng), tối đa mỗi phút một lần cho một người; phiên chơi thử không có
    journey_checked: dict[str, float] = {}

    def journey_notices(user: str) -> None:
        now = time.monotonic()
        if user.startswith("trial:") or now - journey_checked.get(user, -1e9) < 60:
            return
        journey_checked[user] = now
        try:
            journeys.for_user(user).notify()
        except Exception:  # noqa: BLE001 - lỗi tính hành trình không làm hỏng chuông
            logger.exception("Không tính được tin Hành trình")

    app.include_router(notification_router(store=NotificationStore(db, now=lambda: datetime.now(tz)),
                                           current_user=current_user, on_summary=journey_notices))
    # Hỗ trợ và góp ý (docs/feedback.md): lưu vào bảng feedback, báo admin qua webhook nếu có; test thay notifier giả
    app.state.feedback_notifier = make_feedback_notifier(settings.feedback_webhook_url)
    app.state.feedback = FeedbackStore(db, lambda: datetime.now(tz))
    # Trò chơi (#103, docs/games.md#api): sóng từ biểu đồ thật của Bắt Nhịp Sóng Wyckoff, file do
    # scripts/build_replay_bank.py ghi cạnh slide khóa học (sync_course.py đẩy lên server), nạp lại khi file đổi
    app.state.replay_bank = ReplayBank(Path(settings.course_slides_dir) / "replay_bank.json")
    # Đấu Trường Nến Mù (#103): 80 phiên biểu đồ thật do scripts/build_duel_bank.py ghi cùng chỗ, chưa có thì kịch bản
    # tổng hợp; luật phí, thuế, vốn theo config/paper.yaml
    app.state.duel_bank = DuelBank(Path(settings.course_slides_dir) / "duel_bank.json",
                                   lambda: DuelRules.from_paper(paper_cfg))
    # Thách đấu bạn bè (#103 giai đoạn 2, wyckoff/duel_rooms.py): phòng DUEL-XXXXX, gắn giải nhóm thì báo thành viên
    app.state.duel_rooms = DuelRoomStore(db, app.state.duel_bank, lambda: DuelRules.from_paper(paper_cfg),
                                         lambda: datetime.now(tz), leagues=leagues)
    app.include_router(game_router(bank=app.state.replay_bank, duel_bank=app.state.duel_bank,
                                   rooms=app.state.duel_rooms, current_user=current_user, throttle=throttle))
    # Dự Đoán Phiên Mai (#103, wyckoff/pulse.py): gieo hạt mỗi phiên, chấm từ cache/, sổ Hạt Mầm game_seeds
    pulse_cfg = load_pulse_config()
    app.state.pulse = PulseStore(db, lambda: pulse_cfg, MarketReader(settings.cache_dir), lambda: datetime.now(tz),
                                 holidays=paper_holidays, names=contests.displays, dev=settings.pulse_dev)
    app.include_router(pulse_router(store=app.state.pulse, current_user=current_user, throttle=throttle))
    # Vòng Quay Khủng Hoảng (#103, wyckoff/cycle_game.py): 8 quý phân bổ tài sản, server giữ lợi suất, Hạt Mầm game_seeds
    app.state.cycle = CycleStore(db, lambda: datetime.now(tz))
    app.include_router(cycle_router(store=app.state.cycle, current_user=current_user, throttle=throttle))
    # Bản Lĩnh Vào Lệnh (#103, wyckoff/order_drill.py): cầu thang giá, server giữ diễn biến và khớp từng nhịp
    app.state.order_drill = OrderStore(db, lambda: datetime.now(tz))
    app.include_router(order_router(store=app.state.order_drill, current_user=current_user, throttle=throttle))
    # La Bàn Dòng Tiền (#103): server bốc tin nóng và lợi suất 4 pha, chấm chỗ đặt xu, ghi thưởng (docs/games.md)
    app.state.compass = CompassStore(db, lambda: datetime.now(tz))
    app.include_router(compass_router(store=app.state.compass, current_user=current_user, throttle=throttle))
    # Sảnh Gieo Hạt (#103, wyckoff/arcade.py): ví Hạt Mầm dùng chung, nhiệm vụ hôm nay, cửa hàng, Bảng Vàng tuần
    app.state.arcade = ArcadeStore(db, lambda: datetime.now(tz), names=contests.displays, duel_bank=app.state.duel_bank,
                                   duel_rules=lambda: DuelRules.from_paper(paper_cfg), replay_bank=app.state.replay_bank,
                                   machines=settings.arcade_machines)
    app.state.contest_shares = shares
    leagues.worn = shares.worn = contests.worn = app.state.arcade.worn      # khung, danh hiệu, câu cổ vũ, nền thẻ, áo dài đang trang bị
    app.include_router(arcade_router(store=app.state.arcade, current_user=current_user, throttle=throttle))
    app.include_router(feedback_router(store=app.state.feedback, current_user=current_user,
                                       notifier=lambda: app.state.feedback_notifier, throttle=throttle,
                                       client_ip=client_ip))
    # Trao thưởng phía admin (#86 bước 7a): cộng gói qua BillingStore.grant, ghi admin_log, email người thắng
    contest_awards = ContestAwards(contests, billing, plans, auth, settings.public_url)
    app.include_router(contest_admin_router(awards=contest_awards, ceremonies=ceremonies, clock=paper_clock,
                                            require_admin=require_admin,
                                            add_log=admin_store.add_log, send_mail=mailer.send))
    paper_api = paper_router(
        my_store=my_paper, accounts=my_paper_accounts, cfg=paper_cfg,
        clock=paper_clock,
        holidays=paper_holidays, bars=paper_bars, closes=lambda s: view_closes(paper_bars(s)), secdef=paper_secdef,
        minutes=paper_minutes,
        throttle=throttle, current_user=current_user, clean_symbol=_symbol,
        rule_bars=lambda s, d: store.forward_tester().load_bars(s, d), catalog=store.rule_catalog,
        sma_periods=store.sma_periods, check_rule=checked_rule, rule_side=normalize_rule_side, csv_file=csv_file,
        live=lambda: app.state.paper_live, index_closes=paper_index_closes, board_source=paper_board_source,
        board_depth=paper_board_depth, sparks=paper_sparks, candles=paper_candles, lists=lambda: paper_lists.for_user(current_user()),
        exchange_of=lambda s, day=None: "HOSE" if s == DEMO_SYMBOL else (symbol_names[s].exchange_on(day) if s in symbol_names else None),
        name_of=lambda s: (symbol_names[s].name or None) if s in symbol_names else None)
    app.include_router(paper_api)

    @app.put("/api/portfolio/{symbol}")
    def update_holding(symbol: str, body: HoldingFields) -> dict[str, Any]:
        h = holding(_symbol(symbol), body)
        if not my_portfolio().update(h):
            raise HTTPException(404, f"{h.symbol} không có trong danh mục.")
        return asdict(h)

    @app.delete("/api/portfolio/{symbol}", status_code=204)
    def delete_holding(symbol: str) -> None:
        s = _symbol(symbol)
        if not my_portfolio().delete(s):
            raise HTTPException(404, f"{s} không có trong danh mục.")

    @app.put("/api/portfolio/{symbol}/alerts")
    def set_holding_alerts(symbol: str, body: AlertToggle) -> dict[str, Any]:
        s = _symbol(symbol)
        if not my_portfolio().set_alerts(s, body.enabled):
            raise HTTPException(404, f"{s} không có trong danh mục.")
        return {"symbol": s, "alerts_enabled": body.enabled}

    @app.get("/api/alerts/preview")
    def preview_alert() -> dict[str, Any]:
        names = [ch.name for ch in my_alert_channels()]
        summary = current_summary(store.portfolio(my_portfolio()), my_channels().settings().near_enabled)
        return {**summary, "configured": bool(names), "channels": names}

    @app.post("/api/alerts/send")
    def send_alert(body: SendAlert) -> dict[str, Any]:
        """Gửi tay tình trạng hiện tại tới các kênh của chính người đang đăng nhập."""
        targets = my_alert_channels()
        if not targets:
            raise HTTPException(503, "Chưa có nơi nhận: liên kết Telegram hoặc bật email trong Cài đặt thông báo.")
        summary = current_summary(store.portfolio(my_portfolio()), my_channels().settings().near_enabled)
        if not summary["enabled_count"]:
            raise HTTPException(422, "Không có mã nào đang bật thông báo.")
        try:
            sent_to = deliver(summary["text"], targets)
        except AlertSendError as exc:
            raise HTTPException(502, str(exc)) from None
        my_portfolio().log_alert(summary["as_of"], summary["text"])
        return {"sent": True, "enabled_count": summary["enabled_count"], "channels": sent_to}

    @app.get("/api/alerts/settings")
    def get_alert_settings() -> dict[str, Any]:
        return alert_settings_view()

    @app.put("/api/alerts/settings")
    def put_alert_settings(body: AlertSettingsBody) -> dict[str, Any]:
        if body.email_enabled:
            if alert_mailer is None:
                raise HTTPException(422, "Máy chủ chưa cấu hình gửi email.")
            if not my_email():
                raise HTTPException(422, "Tài khoản chưa có email đã xác minh.")
        if body.fills_enabled and not fills_view(my_channels().settings())["connected"]:
            raise HTTPException(422, "Cần kết nối DNSE trước khi bật báo lệnh khớp.")
        my_channels().update(telegram_enabled=body.telegram_enabled, email_enabled=body.email_enabled,
                             near_enabled=body.near_enabled, forward_enabled=body.forward_enabled,
                             fills_enabled=body.fills_enabled)
        return alert_settings_view()

    @app.post("/api/alerts/telegram/link")
    def link_telegram(body: Confirm) -> dict[str, Any]:
        """Phát mã liên kết dùng một lần và trả link mở bot. Mã chỉ có trong phản hồi này, database giữ bản băm."""
        throttle(f"tg-link:{current_user()}", 5, 900, "Đã tạo nhiều link liên kết.")
        bot = telegram_bot_from_env()
        if bot is None:
            raise HTTPException(503, "Máy chủ chưa cấu hình bot Telegram (TELEGRAM_BOT_TOKEN).")
        try:
            name = bot.username()
        except AlertSendError as exc:
            raise HTTPException(502, str(exc)) from None
        return {"url": f"https://t.me/{name}?start={my_channels().issue_link_code()}", "expires_in": LINK_TTL_S}

    @app.post("/api/alerts/telegram/check")
    def check_telegram() -> dict[str, Any]:
        """Đọc tin mới của bot để hoàn tất các liên kết đang chờ, rồi trả cài đặt của người gọi."""
        throttle(f"tg-check:{current_user()}", 30, 300)
        bot = telegram_bot_from_env()
        if bot is None:
            raise HTTPException(503, "Máy chủ chưa cấu hình bot Telegram (TELEGRAM_BOT_TOKEN).")
        try:
            sync_telegram_links(bot, channels)
        except AlertSendError as exc:
            raise HTTPException(502, str(exc)) from None
        return alert_settings_view()

    @app.delete("/api/alerts/telegram")
    def unlink_telegram() -> dict[str, Any]:
        my_channels().unlink()
        return alert_settings_view()

    def filter_fields(body: FilterFields) -> tuple[str, dict[str, Any]]:
        name = " ".join(body.name.split())
        if not name:
            raise HTTPException(422, "Cần đặt tên cho bộ lọc.")
        if len(json.dumps(body.filters)) > MAX_FILTER_JSON:
            raise HTTPException(422, "Bộ lọc quá lớn.")
        return name, body.filters

    @app.get("/api/scan")
    def scan(as_of: date | None = None) -> dict[str, Any]:
        """Kết quả quét (mặc định phiên mới nhất). Lọc làm ở giao diện; `held` đánh dấu mã đang giữ."""
        from wyckoff.market_breadth import load_sectors
        from wyckoff.scan_listing import describe_rows, sector_options

        data = scans.scan(as_of.isoformat() if as_of else None)
        if data is None and as_of is not None:
            raise HTTPException(404, f"Không có lượt quét phiên {as_of:%d/%m/%Y}.")
        held_symbols = {h.symbol for h in my_portfolio().list()}
        notices = ["Máy chủ không tự cập nhật giá: quét trên dữ liệu đã đồng bộ."] if cfg.data.offline else []
        base = {"sessions": scans.sessions(), "held": sorted(held_symbols), "job": scan_job.progress.as_dict(),
                "notices": notices, "sma_periods": [cfg.market.sma_fast, cfg.market.sma_slow]}
        if data is None:
            return {**base, "as_of": None, "rows": [], "failed": [], "universe": 0, "finished": None, "sectors": []}
        # Tên, sàn, ngành, vốn hóa, đường giá nhỏ ghép ở đây, không lưu trong lượt quét (wyckoff/scan_listing.py)
        sectors = load_sectors()
        rows = describe_rows(({**r, "held": r["symbol"] in held_symbols, "day_state": day_state_of(r["symbol"], r.get("close"), r.get("day_pct"), r.get("as_of"))}
                              for r in data["rows"]), settings.cache_dir, symbol_names,
                             sectors, fundamentals.load_cache(settings.cache_dir))
        return {**base, **{k: v for k, v in data.items() if k != "engine"}, "rows": rows, "sectors": sector_options(rows, sectors)}

    scan_histories = HistoryCache(scans)

    @app.get("/api/scan/history")
    def scan_history() -> Response:
        """Số liệu dùng để lọc của các lượt quét gần nhất (wyckoff/scan_history.py): trình duyệt tự đếm số mã khớp từng phiên, tìm mã
        mới khớp. Dùng chung cho mọi người dùng, không có dữ liệu riêng."""
        from wyckoff.market_breadth import load_sectors

        return Response(scan_histories.json(symbol_names, load_sectors(), fundamentals.load_cache(settings.cache_dir)), media_type="application/json")

    @app.get("/api/scan/candles")
    def scan_candles(symbols: str = Query(max_length=1200), as_of: date | None = None) -> dict[str, Any]:
        """Nến ngày cho khung xem nhanh và lưới biểu đồ, tới hết phiên `as_of` (mặc định phiên quét mới nhất). `symbols` ngăn bằng dấu phẩy."""
        wanted = list(dict.fromkeys(_symbol(s) for s in symbols.split(",") if s.strip()))
        if not 0 < len(wanted) <= MAX_CANDLE_SYMBOLS:
            raise HTTPException(422, f"Mỗi lần tải nến cho 1 tới {MAX_CANDLE_SYMBOLS} mã.")
        day = as_of.isoformat() if as_of else next(iter(scans.sessions()), None)
        return {"as_of": day, "candles": candles(settings.cache_dir, wanted, day) if day else {}}

    @app.get("/api/wyckoff/overview")
    def wyckoff_overview() -> dict[str, Any]:
        """Toàn cảnh Wyckoff (wyckoff/cycle_map.py): mã theo vùng của chu kỳ từ lượt quét mới nhất. Hạng có `analysis_max` chỉ
        nhận số mã từng vùng và các mã đã xem hôm nay; không tính lượt xem."""
        user = current_user()
        if demo_only():
            raise CodedError(403, DEMO_ONLY_MESSAGE, "demo_only")
        viewed = analysis_today(user)
        latest, prev = scans.latest_two()
        index = index_view(load_cache(cache_path(settings.cache_dir, "VNINDEX")), latest["as_of"]) if latest else None
        mine = my_reading_plans().list()
        locked = not access.allows(user, "wyckoff_reading")   # hết hạn: giữ dữ liệu, chỉ báo số kế hoạch
        return {**overview(latest, prev, index, None if viewed is None else set(viewed),
                           lambda s: symbol_names[s].name or None if s in symbol_names else None, day_state_of),
                "plans": {"locked": locked, "count": len(mine), "rows": [] if locked else [p.view() for p in mine]}}

    stage_history = StageHistoryStore(db)

    @app.get("/api/wyckoff/breadth")
    def wyckoff_breadth() -> dict[str, Any]:
        """Tỷ lệ mã theo xu hướng qua 250 phiên và số mã từng giai đoạn theo ngành (wyckoff/stage_breadth.py). Hạng có
        `analysis_max` không nhận bảng ngành; chỉ có số đếm, không có tên mã."""
        from wyckoff.market_breadth import load_panel, load_sectors
        from wyckoff.market_structure import sector_rs

        if demo_only():
            raise CodedError(403, DEMO_ONLY_MESSAGE, "demo_only")
        locked = access.tier(current_user()).analysis_max is not None
        latest = scans.scan()
        index = load_cache(cache_path(settings.cache_dir, "VNINDEX"))
        sectors, rs = load_sectors(), {}
        if latest and not locked:
            close, _ = load_panel(settings.cache_dir, [s for s in cached_symbols(settings.cache_dir) if not is_index(s, store.cfg)])
            shares = {s: f.shares for s, f in fundamentals.load_cache(settings.cache_dir).items()}
            rs = sector_rs(close, shares, index, sectors, latest["as_of"])
        return stage_breadth_view(latest, stage_history.days(), None if index is None else index["close"], sectors, rs, locked=locked)

    @app.get("/api/stocks/{symbol}/holding")
    def stock_holding(symbol: str, sessions: int = Query(120)) -> dict[str, Any]:
        """Thử nắm giữ (wyckoff/holding_test.py): mua vào từng phiên trong lịch sử rồi giữ `sessions` phiên thì lãi lỗ ra sao. Chỉ
        đọc giá đã đóng cửa trong cache, không phân tích Wyckoff nên không tính lượt xem mã; số tiền không gửi lên đây."""
        s = _symbol(symbol)
        require_demo([s])
        if sessions not in HORIZONS:
            raise HTTPException(422, f"Thời gian giữ tính bằng phiên, chọn {', '.join(map(str, HORIZONS))}.")
        if s == DEMO_SYMBOL:
            bars = load_ohlcv(s, "1D", store.cfg)
            index = make_market_index(bars.index)
        else:
            raw = None if is_index(s, store.cfg) else load_cache(cache_path(settings.cache_dir, s))
            if raw is None or raw.empty:
                raise HTTPException(404, f"Chưa có dữ liệu giá của mã {s}.")
            bars, index = drop_incomplete_today(raw), load_cache(cache_path(settings.cache_dir, "VNINDEX"))
            index = None if index is None or index.empty else drop_incomplete_today(index)
        info = symbol_names.get(s)
        return holding_view(s, bars, index, sessions, name=info.name if info else "", exchange=info.exchange if info else "",
                            fee_pct=paper_cfg.fee_pct, sell_tax_pct=paper_cfg.sell_tax_pct, liquidity_pct=paper_cfg.liquidity_pct,
                            exchange_on=info.exchange_on if info else None)

    @app.get("/api/stocks/{symbol}/dividends-vs-deposit")
    def stock_dividends_vs_deposit(symbol: str, years: int = Query(5), reinvest: bool = Query(True), tax: bool = Query(True),
                                   rate: float | None = Query(None, ge=0, le=MAX_RATE_PCT)) -> dict[str, Any]:
        """Cổ tức hay gửi tiết kiệm (wyckoff/dividend_compare.py): mua một mã `years` năm trước rồi nhận cổ tức, so với gửi tiết kiệm
        12 tháng cùng số vốn. `rate`: lãi suất cố định %/năm; bỏ trống thì theo mức Big4 từng năm. Mọi số là tỷ lệ trên vốn, số vốn
        của người dùng không gửi lên đây."""
        s, data = _symbol(symbol), default_data()
        require_demo([s])
        if years not in YEARS:
            raise HTTPException(422, f"Thời gian nắm giữ tính bằng năm, chọn {', '.join(map(str, YEARS))}.")
        if s not in data.symbols():
            raise HTTPException(404, f"Chưa có dữ liệu cổ tức của mã {s}. Hiện có {', '.join(data.symbols())}.")
        raw = load_cache(cache_path(settings.cache_dir, s))
        if raw is None or raw.empty:
            raise HTTPException(404, f"Chưa có dữ liệu giá của mã {s}.")
        names = {k: symbol_names.get(k) for k in data.symbols()}
        try:
            view = compare_view(s, (drop_incomplete_today(raw)["close"] * 1000).round(), data, data, years=years, reinvest=reinvest, tax=tax, fixed_pct=rate,
                                fee_pct=paper_cfg.fee_pct, exchange=names[s].exchange if names[s] else "HOSE")
        except StaleDividends:
            raise CodedError(409, f"{s} vừa có đợt chia cổ tức chưa nhập vào hệ thống nên chưa tính được. Bạn chọn mã khác giúp nhé.", "dividends_stale") from None
        except ShortHistory as err:
            raise CodedError(404, f"{s}: {err}", "dividends_short") from None
        except DividendDataError as err:
            raise HTTPException(404, f"{s}: {err}") from None

        def longest(k: str) -> int:
            first, early = first_day(cache_path(settings.cache_dir, k)), data.early_closes(k)
            return longest_years(first if first is None or early is None else min(first, early.index[0]), view["to"])
        return {**view, "symbols": [{"symbol": k, "name": (n.alias or n.name) if n else "", "max_years": longest(k)} for k, n in names.items()]}

    # Trang Hôm nay (wyckoff/today.py, wyckoff/web/today_routes.py): gom số các route trên thành một phản hồi. Quyền theo gói
    # của từng phần kiểm ở đây vì middleware chỉ thấy đường dẫn /api/today
    paper_views = {route.path: route.endpoint for route in paper_api.routes if "GET" in route.methods}

    def today_portfolio() -> dict[str, Any]:
        if not access.allows(current_user(), "portfolio"):
            raise CodedError(403, access.message("portfolio", None, plans), "plan_required")
        return portfolio_with_states()

    def today_trend() -> dict[str, Any]:
        view = store.market(tail=closed_index_tail)
        return {**view["trend"], "sma_periods": view["sma_periods"]}

    def today_stages() -> Callable[[str], tuple[str | None, bool]]:
        """Giai đoạn từ lượt quét mới nhất. Hạng có `analysis_max` chỉ thấy mã đã xem phân tích hôm nay, như bảng Theo dõi."""
        user = current_user()
        latest = scans.latest_two()[0]
        found = {r["symbol"]: state_text(r) for r in latest["rows"]} if latest else {}
        viewed, only_demo = analysis_today(user), demo_only(user)

        def stage(sym: str) -> tuple[str | None, bool]:
            if sym != DEMO_SYMBOL and (only_demo or (viewed is not None and sym not in viewed)):
                return None, True
            return found.get(sym), False
        return stage

    app.include_router(today_router(
        clock=paper_clock, holidays=paper_holidays, indices=market_indices_intraday, session=market_session,
        trend=today_trend,
        paper=lambda: paper_views["/api/paper"](account=None),
        paper_portfolio=lambda: paper_views["/api/paper/portfolio"](account=None),
        paper_assets=lambda period: paper_views["/api/paper/assets"](period=period, account=None),
        portfolio=today_portfolio, watch=lambda: [w.symbol for w in my_watchlist().list()], board=paper_board_source,
        sparks=paper_sparks, stages=today_stages, cycle=wyckoff_overview, macro=macro_agenda_events,
        contests=lambda: contests.overview(current_user(), paper_clock()), journey=lambda: journeys.for_user(current_user()).view(),
        pulse=lambda: app.state.pulse.summary(current_user()), index_closes=paper_index_closes, price_state=price_state))

    @app.post("/api/scan", status_code=202)
    def start_scan(body: StartScan) -> dict[str, Any]:
        if not scan_job.start():
            raise HTTPException(409, "Đang có một lượt quét chạy.")
        return scan_job.progress.as_dict()

    @app.get("/api/scan/status")
    def scan_status() -> dict[str, Any]:
        return scan_job.progress.as_dict()

    @app.post("/api/scan/stop")
    def stop_scan() -> dict[str, Any]:
        if not scan_job.stop():
            raise HTTPException(409, "Không có lượt quét nào đang chạy.")
        return scan_job.progress.as_dict()

    @app.get("/api/filters")
    def list_filters() -> list[dict[str, Any]]:
        on = my_filter_alerts().enabled()
        return [{**asdict(f), "notify": f.id in on} for f in my_scans().filters()]

    @app.post("/api/filters", status_code=201)
    def add_filter(body: FilterFields) -> dict[str, Any]:
        name, filters = filter_fields(body)
        try:
            saved = my_scans().add_filter(name, filters)
        except DuplicateFilter as exc:
            raise HTTPException(409, str(exc)) from None
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        if body.notify:
            my_filter_alerts().set(saved.id, True)
        return {**asdict(saved), "notify": bool(body.notify)}

    @app.put("/api/filters/{filter_id}")
    def update_filter(filter_id: int, body: FilterFields) -> dict[str, Any]:
        name, filters = filter_fields(body)
        try:
            saved = my_scans().update_filter(filter_id, name, filters)
        except DuplicateFilter as exc:
            raise HTTPException(409, str(exc)) from None
        if saved is None:
            raise HTTPException(404, "Bộ lọc không còn tồn tại.")
        alerts = my_filter_alerts()
        on = filter_id in alerts.enabled() if body.notify is None else body.notify
        alerts.set(filter_id, on)       # đang bật thì tính lại từ phiên người dùng vừa thấy
        return {**asdict(saved), "notify": on}

    @app.put("/api/filters/{filter_id}/notify")
    def set_filter_notify(filter_id: int, body: FilterNotify) -> dict[str, Any]:
        """Bật, tắt báo ở chuông của một bộ lọc đã lưu (wyckoff/filter_alerts.py), không đổi điều kiện."""
        if not my_filter_alerts().set(filter_id, body.notify):
            raise HTTPException(404, "Bộ lọc không còn tồn tại.")
        return {"id": filter_id, "notify": body.notify}

    @app.delete("/api/filters/{filter_id}", status_code=204)
    def delete_filter(filter_id: int) -> None:
        if not my_scans().delete_filter(filter_id):
            raise HTTPException(404, "Bộ lọc không còn tồn tại.")

    @app.get("/api/rules/preview")
    def preview_rule(symbol: str, kind: str, value: float | None = None, side: Literal["profit", "loss"] | None = None,
                     vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> dict[str, Any]:
        """Xem trước trạng thái của một quy tắc, không lưu."""
        s = _symbol(symbol)
        value = checked_rule(kind, value, vol_min, min_sessions, period)
        h = held(s)
        view = store.get(s, "1D").view
        rule = Rule(0, s, kind, value, normalize_rule_side(kind, side), vol_min=vol_min, min_sessions=min_sessions, period=period)
        return {**evaluate_rule(rule, h, view, store.previous_view(s), store.rule_catalog(), store.sma_periods),
                **preview_extra(view["bars"])}

    @app.post("/api/rules", status_code=201)
    def add_rule(body: NewRule) -> dict[str, Any]:
        s = _symbol(body.symbol)
        value = checked_rule(body.kind, body.value, body.vol_min, body.min_sessions, body.period)
        held(s)
        try:
            return asdict(my_portfolio().add_rule(s, body.kind, value, normalize_rule_side(body.kind, body.side), body.sufficient,
                                                  body.vol_min, body.min_sessions, body.period))
        except DuplicateRule as exc:
            raise HTTPException(409, f"{s} đã có quy tắc này.") from exc

    @app.put("/api/rules/{rule_id}")
    def update_rule(rule_id: int, body: RuleFields) -> dict[str, Any]:
        value = checked_rule(body.kind, body.value, body.vol_min, body.min_sessions, body.period)
        current = my_portfolio().rule(rule_id)
        if current is None:
            raise HTTPException(404, "Quy tắc không còn tồn tại.")
        try:
            side = normalize_rule_side(body.kind, body.side)
            my_portfolio().update_rule(rule_id, body.kind, value, side, body.sufficient, body.vol_min, body.min_sessions, body.period)
        except DuplicateRule as exc:
            raise HTTPException(409, f"{current.symbol} đã có quy tắc này.") from exc
        return asdict(Rule(rule_id, current.symbol, body.kind, value, side, body.sufficient, body.vol_min, body.min_sessions,
                           body.period))

    @app.delete("/api/rules/{rule_id}", status_code=204)
    def delete_rule(rule_id: int) -> None:
        if not my_portfolio().delete_rule(rule_id):
            raise HTTPException(404, "Quy tắc không còn tồn tại.")

    # Bộ quy tắc dùng chung cho nhiều mã (#38). Mỗi bộ là một nhóm điều kiện riêng của mã được gắn.
    def set_name(raw: str) -> str:
        name = " ".join(raw.split())
        if not name:
            raise HTTPException(422, "Nhập tên bộ quy tắc.")
        return name

    def rule_set_json(s: RuleSet) -> dict[str, Any]:
        catalog = store.rule_catalog()
        return {"id": s.id, "name": s.name, "symbols": list(s.symbols),
                "rules": [{**asdict(r), "label": rule_label(r, catalog)} for r in s.rules]}

    def own_set(set_id: int) -> RuleSet:
        s = my_portfolio().rule_set(set_id)
        if s is None:
            raise HTTPException(404, "Bộ quy tắc không còn tồn tại.")
        return s

    @app.get("/api/rule-sets")
    def rule_sets() -> dict[str, Any]:
        return {"sets": [rule_set_json(s) for s in my_portfolio().rule_sets()], "limit": MAX_RULE_SETS,
                "rule_limit": MAX_SET_RULES, "rule_catalog": store.rule_catalog(),
                "symbols": [h.symbol for h in my_portfolio().list()]}

    @app.post("/api/rule-sets", status_code=201)
    def add_rule_set(body: RuleSetName) -> dict[str, Any]:
        name = set_name(body.name)
        try:
            return rule_set_json(my_portfolio().add_rule_set(name))
        except DuplicateRuleSet as exc:
            raise HTTPException(409, f"Đã có bộ quy tắc tên \"{name}\".") from exc
        except RuleSetsFull as exc:
            raise HTTPException(409, f"Đã đủ {MAX_RULE_SETS} bộ quy tắc. Xóa bớt bộ không dùng để tạo bộ mới.") from exc

    @app.put("/api/rule-sets/{set_id}")
    def rename_rule_set(set_id: int, body: RuleSetName) -> dict[str, Any]:
        name = set_name(body.name)
        try:
            if not my_portfolio().rename_rule_set(set_id, name):
                raise HTTPException(404, "Bộ quy tắc không còn tồn tại.")
        except DuplicateRuleSet as exc:
            raise HTTPException(409, f"Đã có bộ quy tắc tên \"{name}\".") from exc
        return rule_set_json(own_set(set_id))

    @app.delete("/api/rule-sets/{set_id}", status_code=204)
    def delete_rule_set(set_id: int) -> None:
        if not my_portfolio().delete_rule_set(set_id):
            raise HTTPException(404, "Bộ quy tắc không còn tồn tại.")

    @app.post("/api/rule-sets/{set_id}/rules", status_code=201)
    def add_set_rule(set_id: int, body: RuleFields) -> dict[str, Any]:
        value = checked_rule(body.kind, body.value, body.vol_min, body.min_sessions, body.period)
        try:
            r = my_portfolio().add_set_rule(set_id, body.kind, value, normalize_rule_side(body.kind, body.side), body.sufficient,
                                            body.vol_min, body.min_sessions, body.period)
        except UnknownRuleSet as exc:
            raise HTTPException(404, "Bộ quy tắc không còn tồn tại.") from exc
        except DuplicateRule as exc:
            raise HTTPException(409, "Bộ này đã có quy tắc này.") from exc
        except RuleSetsFull as exc:
            raise HTTPException(409, f"Mỗi bộ có tối đa {MAX_SET_RULES} quy tắc.") from exc
        return {**asdict(r), "label": rule_label(r, store.rule_catalog())}

    @app.put("/api/rule-sets/{set_id}/rules/{rule_id}")
    def update_set_rule(set_id: int, rule_id: int, body: RuleFields) -> dict[str, Any]:
        value = checked_rule(body.kind, body.value, body.vol_min, body.min_sessions, body.period)
        side = normalize_rule_side(body.kind, body.side)
        try:
            ok = my_portfolio().update_set_rule(set_id, rule_id, body.kind, value, side, body.sufficient, body.vol_min,
                                                body.min_sessions, body.period)
        except DuplicateRule as exc:
            raise HTTPException(409, "Bộ này đã có quy tắc này.") from exc
        if not ok:
            raise HTTPException(404, "Quy tắc không còn tồn tại.")
        r = Rule(rule_id, "", body.kind, value, side, body.sufficient, body.vol_min, body.min_sessions, body.period)
        return {**asdict(r), "label": rule_label(r, store.rule_catalog())}

    @app.delete("/api/rule-sets/{set_id}/rules/{rule_id}", status_code=204)
    def delete_set_rule(set_id: int, rule_id: int) -> None:
        if not my_portfolio().delete_set_rule(set_id, rule_id):
            raise HTTPException(404, "Quy tắc không còn tồn tại.")

    @app.put("/api/portfolio/{symbol}/rule-sets")
    def set_symbol_rule_sets(symbol: str, body: SymbolRuleSets) -> dict[str, Any]:
        s = _symbol(symbol)
        try:
            if not my_portfolio().set_symbol_rule_sets(s, body.set_ids):
                raise HTTPException(404, f"{s} không có trong danh mục.")
        except UnknownRuleSet as exc:
            raise HTTPException(404, "Bộ quy tắc không còn tồn tại.") from exc
        return {"symbol": s, "set_ids": sorted(set(body.set_ids))}

    def course_store(course_id: str) -> CourseStore:
        if course_id not in courses:
            raise HTTPException(404, "Không có khóa học này.")
        return courses[course_id]

    @app.get("/api/courses")
    def course_list() -> list[dict[str, Any]]:
        """Các khóa học đã có tài liệu trên máy chủ (trang /khoa-hoc); `locked`: gói hiện tại chưa mở chương (#36)."""
        tier = access.tier(current_user())
        out = [s for s in (c.summary() for c in courses.values()) if s["total_lessons"]]
        for s in out:
            for ch in s["chapter_list"]:
                ch["locked"] = s["id"] not in FREE_COURSES and not tier.allows(COURSE, ch["number"])
        return out

    @app.get("/api/courses/{course_id}")
    def course_outline(course_id: str) -> dict[str, Any]:
        """Mục lục một khóa: chương, Part, bài, số slide. Chưa có tài liệu thì `chapters` rỗng."""
        outline = course_store(course_id).outline()
        tier = access.tier(current_user())
        for ch in outline["chapters"]:   # chương ngoài hạng của gói: mục lục vẫn hiện, bài khóa (#36)
            ch["locked"] = course_id not in FREE_COURSES and not tier.allows(COURSE, ch["number"])
        return outline

    # Khai báo trước route bài học: "links", "progress" không phải mã bài
    @app.get("/api/courses/{course_id}/links")
    def course_links(course_id: str) -> dict[str, Any]:
        """Nhãn sự kiện, pha, loại cấu trúc trên dashboard -> bài học (#45). Chưa có tài liệu thì mọi nhóm rỗng."""
        return course_store(course_id).links()

    def my_progress(course_id: str) -> CourseProgressStore:
        course_store(course_id)   # 404 nếu không có khóa
        return course_progress.for_user(current_user())

    @app.get("/api/courses/{course_id}/progress")
    def progress_get(course_id: str) -> dict[str, Any]:
        return my_progress(course_id).get(course_id)

    @app.put("/api/courses/{course_id}/progress")
    def progress_record(course_id: str, body: ProgressBody) -> dict[str, Any]:
        store_ = my_progress(course_id)
        if body.lesson_id not in courses[course_id].lesson_ids():
            raise HTTPException(404, "Không có bài học này.")
        new = body.finished and body.lesson_id not in store_.get(course_id)["done"]
        out = store_.record(course_id, body.lesson_id, body.slide, body.finished)
        if new:   # bài học đầu tiên của phễu kích hoạt; mã khóa, mã bài là nội dung công khai
            telemetry.track_event("lesson_completed", current_user(), course=course_id, lesson=body.lesson_id,
                                  done=len(out["done"]))
        return out

    @app.post("/api/courses/{course_id}/progress/import")
    def progress_import(course_id: str, body: ProgressImport) -> dict[str, Any]:
        """Gộp tiến độ cũ ở trình duyệt; bài không còn trong tài liệu thì bỏ qua."""
        store_ = my_progress(course_id)
        known = courses[course_id].lesson_ids()
        last = body.last.model_dump() if body.last and body.last.id in known else None
        return store_.merge(course_id, [x for x in body.done if x in known], last)

    def exercise_bank(course_id: str) -> ExerciseBank:
        course_store(course_id)
        if course_id not in exercise_banks:
            raise HTTPException(404, "Khóa này chưa có bài tập.")
        return exercise_banks[course_id]

    def find_exercise(course_id: str, exercise_id: str) -> tuple[int, dict[str, Any]]:
        try:
            return exercise_bank(course_id).get(exercise_id)
        except ExerciseNotFound:
            raise HTTPException(404, "Không có bài tập này.") from None

    @app.get("/api/courses/{course_id}/exercises")
    def exercise_list(course_id: str) -> dict[str, Any]:
        """Danh sách đề (không có mã, ngày, đáp án) kèm kết quả lần nộp gần nhất của người dùng."""
        items = exercise_bank(course_id).numbered()
        done = course_progress.for_user(current_user()).attempts(course_id)
        course = {"id": course_id, "title": courses[course_id].meta["title"]}
        return {"course": course, "sets": [set_info(s) for s in SETS.values()],
                "exercises": [{"id": x["id"], "set": set_of(x).id, "title": exercise_title(n, x), "bars": len(x["bars"]),
                               "attempt": done.get(x["id"])} for n, x in items]}

    @app.get("/api/courses/{course_id}/exercises/{exercise_id}")
    def exercise_get(course_id: str, exercise_id: str) -> dict[str, Any]:
        n, x = find_exercise(course_id, exercise_id)
        attempt = course_progress.for_user(current_user()).attempts(course_id).get(exercise_id)
        return {**public_view(n, x), "course": {"id": course_id, "title": courses[course_id].meta["title"]}, "attempt": attempt}

    @app.post("/api/courses/{course_id}/exercises/{exercise_id}/attempts")
    def exercise_submit(course_id: str, exercise_id: str, body: ExerciseAttempt) -> dict[str, Any]:
        """Chấm bài: so với sự kiện engine trong đoạn; trả kết quả, mã và ngày của đoạn biểu đồ."""
        _, x = find_exercise(course_id, exercise_id)
        try:
            marks = clean_marks([m.model_dump() for m in body.marks], len(x["bars"]), set_of(x).kinds)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        result = grade(x["answers"], marks)
        attempt = course_progress.for_user(current_user()).add_attempt(course_id, exercise_id, marks, result["counts"])
        return {**result, "marks": marks, "reveal": reveal(x), "attempt": attempt}

    def find_chapter_quiz(course_id: str, number: int) -> tuple[Any, list[dict[str, Any]]]:
        try:
            return course_store(course_id).chapter_quiz(number)
        except CourseNotFound:
            raise HTTPException(404, "Chương này chưa có bài kiểm tra.") from None

    @app.get("/api/courses/{course_id}/chapters/{number}/quiz")
    def chapter_quiz_get(course_id: str, number: int) -> dict[str, Any]:
        """Bài kiểm tra cuối chương: câu hỏi (không có đáp án, không lộ bài nguồn) và kết quả lần nộp gần nhất."""
        chapter, questions = find_chapter_quiz(course_id, number)
        result = course_progress.for_user(current_user()).get(course_id)["quiz"].get(chapter_quiz_key(number))
        return {"course": {"id": course_id, "title": courses[course_id].meta["title"]},
                "chapter": {"number": chapter.number, "title": chapter.title, "lessons": len(chapter.lessons)},
                "questions": quiz_public(questions), "result": result}

    def check_one(questions: list[dict[str, Any]], body: QuizCheckBody) -> dict[str, Any]:
        """Chấm một câu để hiện phản hồi ngay: không lưu lượt làm, điểm chỉ ghi khi nộp cả đề."""
        if body.question >= len(questions) or body.choice >= len(questions[body.question]["options"]):
            raise HTTPException(422, "Câu hỏi hoặc đáp án không hợp lệ.")
        return grade_quiz([questions[body.question]], [body.choice])["results"][0]

    @app.post("/api/courses/{course_id}/chapters/{number}/quiz/check")
    def chapter_quiz_check(course_id: str, number: int, body: QuizCheckBody) -> dict[str, Any]:
        chapter, questions = find_chapter_quiz(course_id, number)
        out = check_one(questions, body)
        x = next(x for x in chapter.lessons if x.id == questions[body.question]["lesson"])
        return {**out, "lesson": {"id": x.id, "number": x.number, "title": x.title}}

    @app.post("/api/courses/{course_id}/chapters/{number}/quiz/attempts")
    def chapter_quiz_submit(course_id: str, number: int, body: QuizAnswers) -> dict[str, Any]:
        """Chấm bài kiểm tra cuối chương như quiz của bài; mỗi kết quả kèm bài nguồn để ôn lại."""
        chapter, questions = find_chapter_quiz(course_id, number)
        if len(body.answers) != len(questions) or any(not 0 <= a < len(q["options"]) for q, a in zip(questions, body.answers)):
            raise HTTPException(422, "Cần chọn một đáp án cho mỗi câu.")
        graded = grade_quiz(questions, body.answers)
        refs = {x.id: {"id": x.id, "number": x.number, "title": x.title} for x in chapter.lessons}
        for r, q in zip(graded["results"], questions):
            r["lesson"] = refs[q["lesson"]]
        result = course_progress.for_user(current_user()).add_quiz_attempt(
            course_id, chapter_quiz_key(number), body.answers, graded["score"], graded["total"])
        return {**graded, "result": result}

    def find_quiz(course_id: str, lesson_id: str) -> tuple[Any, list[dict[str, Any]]]:
        try:
            return course_store(course_id).quiz(lesson_id)
        except CourseNotFound:
            raise HTTPException(404, "Bài này chưa có quiz.") from None

    @app.get("/api/courses/{course_id}/{lesson_id}/quiz")
    def quiz_get(course_id: str, lesson_id: str) -> dict[str, Any]:
        """Câu hỏi quiz của bài (không có đáp án) và kết quả lần nộp gần nhất của người dùng."""
        lesson, questions = find_quiz(course_id, lesson_id)
        result = course_progress.for_user(current_user()).get(course_id)["quiz"].get(lesson_id)
        return {"lesson": {"id": lesson.id, "number": lesson.number, "title": lesson.title},
                "questions": quiz_public(questions), "result": result}

    @app.post("/api/courses/{course_id}/{lesson_id}/quiz/check")
    def quiz_check(course_id: str, lesson_id: str, body: QuizCheckBody) -> dict[str, Any]:
        return check_one(find_quiz(course_id, lesson_id)[1], body)

    @app.post("/api/courses/{course_id}/{lesson_id}/quiz/attempts")
    def quiz_submit(course_id: str, lesson_id: str, body: QuizAnswers) -> dict[str, Any]:
        """Chấm quiz: phải trả lời đủ mọi câu. Trả đáp án, giải thích, trích dẫn từ bài và lưu lượt làm."""
        _, questions = find_quiz(course_id, lesson_id)
        if len(body.answers) != len(questions) or any(not 0 <= a < len(q["options"]) for q, a in zip(questions, body.answers)):
            raise HTTPException(422, "Cần chọn một đáp án cho mỗi câu.")
        graded = grade_quiz(questions, body.answers)
        result = course_progress.for_user(current_user()).add_quiz_attempt(
            course_id, lesson_id, body.answers, graded["score"], graded["total"])
        return {**graded, "result": result}

    def practice_exam(course_id: str, lesson_id: str, raw_symbol: str) -> dict[str, Any]:
        """Đề thực hành đầy đủ (có đáp án) của bài trên mã; 404 khi bài không có thực hành hoặc mã chưa đủ số liệu."""
        course_store(course_id)
        if course_id != FUNDAMENTAL_COURSE or not has_practice(lesson_id):
            raise HTTPException(404, "Bài này chưa có thực hành trên số liệu thật.")
        sym = _symbol(raw_symbol)
        view = financial_view(financial_store.report(sym))
        val = None
        if lesson_id in ("5-2", "5-3"):   # bài định giá: giá đóng cửa gần nhất, EPS, giá trị sổ sách như tab Tổng quan
            try:
                summ = stock_summary(sym)
            except HTTPException:
                summ = {}
            eps, bvps = summ.get("eps_ttm"), summ.get("book_value_per_share")
            if sym == DEMO_SYMBOL:   # DEMO không có trong cache/fundamentals.csv: số cổ phiếu tổng hợp
                profit, bv = (view.get("overview") or {}).get("profit_ttm"), book_value(financial_store.report(sym))
                eps = round(profit / DEMO_SHARES) if profit is not None else None
                bvps = round(bv / DEMO_SHARES) if bv is not None else None
            val = practice_valuation(summ.get("price"), summ.get("as_of"), eps, bvps)
        try:
            return build_exam(lesson_id, view, val)
        except PracticeUnavailable as exc:
            raise HTTPException(404, str(exc)) from None

    @app.get("/api/courses/{course_id}/{lesson_id}/practice")
    def practice_get(course_id: str, lesson_id: str, ma: str = Query(..., max_length=10)) -> dict[str, Any]:
        """Thực hành trên số liệu thật (#100 giai đoạn 3): 2–3 câu sinh từ báo cáo tài chính của mã `ma`, không có đáp án,
        kèm kết quả lần nộp gần nhất của bài."""
        exam = practice_exam(course_id, lesson_id, ma)
        result = course_progress.for_user(current_user()).get(course_id)["practice"].get(lesson_id)
        return {**public_exam(exam), "result": result}

    @app.post("/api/courses/{course_id}/{lesson_id}/practice/attempts")
    def practice_submit(course_id: str, lesson_id: str, body: PracticeAnswers) -> dict[str, Any]:
        """Chấm: dựng lại đề từ cùng số liệu; `key` khác (số liệu vừa cập nhật) thì 409 để tải đề mới. Đạt từ 70% thì
        bài tính là đã học."""
        exam = practice_exam(course_id, lesson_id, body.symbol)
        if body.key != exam["key"]:
            raise HTTPException(409, "Số liệu của mã vừa cập nhật, hãy tải lại đề.")
        if not valid_answers(exam, body.answers):
            raise HTTPException(422, "Cần chọn một đáp án cho mỗi câu.")
        graded = grade_exam(exam, body.answers)
        result = course_progress.for_user(current_user()).add_practice_attempt(
            course_id, lesson_id, exam["symbol"], exam["period"], body.answers, graded["score"], graded["total"],
            graded["passed"])
        return {**graded, "result": result}

    def video_response(course_id: str, lesson_id: str, kind: Literal["mp4", "vtt"]) -> Response:
        store = course_store(course_id)
        try:
            path = store.video_file(lesson_id, kind)
        except CourseNotFound:
            raise HTTPException(404, "Bài này chưa có video.") from None
        key = store.video_key(lesson_id) if kind == "mp4" and r2_config is not None else None
        if key:
            # mp4 trên R2: chuyển hướng tới URL có chữ ký, hết hạn sau r2.URL_TTL_S; không cache để lần mở sau ký mới
            return RedirectResponse(r2.presign_get(r2_config, key), status_code=302,
                                    headers={"Cache-Control": "private, no-store"})
        if not path.is_file():
            raise HTTPException(404, "Bài này chưa có video.")
        media = "video/mp4" if kind == "mp4" else "text/vtt; charset=utf-8"
        return FileResponse(path, media_type=media, headers={"Cache-Control": "private, max-age=300"})

    @app.get("/api/courses/{course_id}/{lesson_id}/video.mp4")
    def course_video(course_id: str, lesson_id: str) -> Response:
        """Video bài giảng (#37), hỗ trợ tải từng đoạn (Range) để tua. Chỉ trả khi video còn khớp slide hiện tại.
        Bật R2 và bài đã tải lên thì chuyển hướng 302 tới URL có chữ ký trên R2 (docs/course.md#video-trên-r2)."""
        return video_response(course_id, lesson_id, "mp4")

    @app.get("/api/courses/{course_id}/{lesson_id}/video.vtt")
    def course_video_captions(course_id: str, lesson_id: str) -> FileResponse:
        """Phụ đề của video bài giảng."""
        return video_response(course_id, lesson_id, "vtt")

    @app.get("/api/courses/{course_id}/{lesson_id}")
    def course_lesson(course_id: str, lesson_id: str) -> dict[str, Any]:
        try:
            out = course_store(course_id).lesson(lesson_id)
        except CourseNotFound:
            raise HTTPException(404, "Không có bài học này.") from None
        # Khóa Cơ bản: hình để thực hành bài trên mã thật (#100 giai đoạn 2), kèm mã ví dụ đã có báo cáo
        target = practice_target(course_id, lesson_id)
        out["practice"] = {**target, "symbols": financial_store.practice_symbols()} if target else None
        return out
    # Gói đăng ký (#35) --------------------------------------------------------

    def tier_access(t: Any) -> dict[str, Any]:
        """Quyền của một hạng (#36) cho thẻ chọn gói: lượt hỏi Agent, tính năng, chương khóa học, số mã."""
        return {"tier_name": t.name, "ask_per_day": t.ask_quota.per_day if t.ask_quota else None,
                "features": [f for f in FEATURES if f in t.features],
                "course_chapters": None if t.chapters is None else sorted(t.chapters),
                "portfolio_max": t.portfolio_max, "watchlist_max": t.watchlist_max, "analysis_max": t.analysis_max}

    def plans_view(user: str) -> list[dict[str, Any]]:
        rows = plan_rows(plans, billing.current_end(user), billing.today())
        for row in rows:   # quyền của từng gói để thẻ chọn gói ghi rõ
            row["access"] = tier_access(tiers[row["tier"]])
        return rows

    def own_order(order_id: int) -> Any:
        order = billing.order(current_user(), order_id)
        if order is None:
            raise HTTPException(404, "Không tìm thấy đơn.")
        return order

    def can_simulate(user: str) -> bool:
        """Nút "Giả lập đã thanh toán" chỉ cho admin trên cổng giả lập: người dùng khác (kể cả khách mời) không tự cấp gói."""
        return isinstance(gateway, SandboxGateway) and is_admin(user)

    def sales_visible(user: str) -> bool:
        """Mua gói: admin luôn thấy, người dùng khác khi `WYCKOFF_SALES_OPEN=1`."""
        return settings.sales_open or is_admin(user)

    def referral_visible(user: str) -> bool:
        """Mở tài khoản thật qua link giới thiệu: admin luôn thấy, người dùng khác khi `WYCKOFF_REFERRAL_OPEN=1`."""
        return settings.referral_open or is_admin(user)

    @app.get("/api/billing")
    def billing_overview() -> dict[str, Any]:
        """Dữ liệu trang Gói dịch vụ: gói hiện tại, bảng giá, lịch sử đơn."""
        user = current_user()
        return {"sales_open": sales_visible(user),"user": user, "gateway": gateway.name, "sandbox": gateway.sandbox, "can_simulate": can_simulate(user),
                "today": billing.today().isoformat(),
                "subscription": billing.subscription(user), "access": access_view(user), "plans": plans_view(user),
                "free": {"name": tiers[FREE].name, "access": tier_access(tiers[FREE])},
                "orders": [order_view(o) for o in billing.orders(user)]}

    @app.get("/api/plans")
    def list_plans() -> list[dict[str, Any]]:
        return plans_view(current_user())

    @app.get("/api/subscription")
    def subscription() -> dict[str, Any]:
        user = current_user()
        return {**billing.subscription(user), "access": access_view(user), "sales_open": sales_visible(user)}

    @app.get("/api/orders")
    def list_orders() -> list[dict[str, Any]]:
        return [order_view(o) for o in billing.orders(current_user())]

    @app.post("/api/orders", status_code=201)
    def create_order(body: NewOrder) -> dict[str, Any]:
        if not sales_visible(current_user()):
            raise CodedError(403, "Gói dịch vụ sắp ra mắt.", "sales_closed")
        plan = next((p for p in plans if p.id == body.plan_id), None)
        if plan is None:
            raise HTTPException(422, "Gói không tồn tại hoặc đã ngừng bán.")
        try:
            order = billing.create_order(current_user(), plan, gateway.name)
        except BillingError as exc:
            raise HTTPException(409, str(exc)) from None
        try:
            checkout = gateway.create(order, f"{settings.public_url}/goi-dang-ky")
        except GatewayError as exc:
            billing.mark_failed(order.id)
            raise HTTPException(502, str(exc)) from None
        billing.set_checkout(order.id, checkout.checkout_url, checkout.qr)
        return order_view(own_order(order.id))

    @app.get("/api/orders/{order_id}")
    def get_order(order_id: int) -> dict[str, Any]:
        return order_view(own_order(order_id))

    @app.post("/api/orders/{order_id}/cancel")
    def cancel_order(order_id: int) -> dict[str, Any]:
        own_order(order_id)
        if not billing.cancel_order(current_user(), order_id):
            raise HTTPException(409, "Đơn không còn chờ thanh toán.")
        return order_view(own_order(order_id))

    def handle_notice(body: dict[str, Any]) -> str:
        try:
            notice = gateway.parse_webhook(body)
        except InvalidSignature:
            raise HTTPException(400, "Thông báo thanh toán không hợp lệ.") from None
        if notice is None:
            return "not_success"
        return billing.apply_payment(gateway.name, notice.order_code, notice.amount, notice.reference)

    @app.post("/api/orders/{order_id}/simulate-paid")
    def simulate_paid(order_id: int, body: Confirm) -> dict[str, Any]:
        """Chỉ có ở cổng giả lập: tạo thông báo "đã nhận tiền" có chữ ký rồi đi qua đúng đường xử lý webhook."""
        if not isinstance(gateway, SandboxGateway):
            raise HTTPException(404, "Chỉ dùng được với cổng giả lập.")
        if not can_simulate(current_user()):
            raise CodedError(403, "Giả lập thanh toán chỉ dành cho admin.", "admin_required")
        order = own_order(order_id)
        if order.status == "paid":
            raise HTTPException(409, "Đơn đã được thanh toán.")
        handle_notice(gateway.paid_notice(order, now=billing.now()))
        return order_view(own_order(order_id))

    @app.post(WEBHOOK_PATH)
    async def payment_webhook(request: Request) -> dict[str, Any]:
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(400, "Thông báo thanh toán không hợp lệ.") from None
        if not isinstance(body, dict):
            raise HTTPException(400, "Thông báo thanh toán không hợp lệ.")
        handle_notice(body)
        # Trả 200 cho mọi thông báo có chữ ký đúng (kể cả đơn lạ, như lần cổng thử địa chỉ webhook), không lộ dữ liệu
        return {"success": True}

    @app.get("/api/invoices/{invoice_id}")
    def get_invoice(invoice_id: int) -> dict[str, Any]:
        inv = billing.invoice(current_user(), invoice_id)
        if inv is None:
            raise HTTPException(404, "Không tìm thấy phiếu thu.")
        order = own_order(inv.order_id)
        return {**asdict(inv), "order_code": order.display_code, "sandbox": inv.gateway == "sandbox"}

    # Quản trị (#42, docs/admin.md) --------------------------------------------------------

    def admin_target(login: str) -> Account:
        account = auth.account_by_login(login) if auth.enabled else None
        if account is None:
            raise HTTPException(404, "Không có tài khoản này.")
        return account

    def request_view(r: InviteRequest) -> dict[str, Any]:
        # Không trả mã: mã chỉ đi qua email của người xin
        return {"id": r.id, "email": r.email, "status": r.status, "created": admin_store.local(r.created),
                "requested": admin_store.local(r.requested), "decided": admin_store.local(r.decided), "actor": r.actor}

    @app.get("/api/admin")
    def admin_overview() -> dict[str, Any]:
        require_admin()
        users = admin_store.users()
        revenue = admin_store.revenue()
        return {"today": admin_store.today().isoformat(), "auth_enabled": auth.enabled, "gateway": gateway.name,
                "overview": admin_store.overview(users, revenue), "users": users, "revenue": revenue,
                "usage": {"days": llm_usage.report(30, "day"), "models": llm_usage.report(30, "model")},
                "plans": [asdict(p) for p in plans], "log": admin_store.log(),
                "paper": paper_weekly(db, admin_store.today()),
                "invite_requests": [request_view(r) for r in auth.invite_requests()] if auth.enabled else [],
                "invites": {"activated": auth.activated_count(), "cap": settings.invite_cap} if auth.enabled else None,
                "guest": {"name": guest_plan.name, "days": guest_plan.days, "code_hours": REQUEST_INVITE_HOURS} if guest_plan else None,
                "feedback": app.state.feedback.admin_list()}

    @app.post("/api/admin/feedback/{feedback_id}/status")
    def admin_feedback_status(feedback_id: int, body: FeedbackStatusBody) -> dict[str, Any]:
        actor = require_admin()
        try:
            done = app.state.feedback.set_status(feedback_id, body.status)
        except LookupError:
            raise HTTPException(404, "Không có góp ý này.") from None
        admin_store.add_log(actor, "feedback_status", f"#{feedback_id}", {"status": body.status, "before": done["before"]})
        return {"id": done["id"], "status": done["status"], "answered_at": done["answered_at"]}

    def decide_request(request_id: int, approve: bool, tasks: BackgroundTasks) -> dict[str, Any]:
        actor = require_admin()
        require_accounts()
        try:
            req, code = auth.decide_invite_request(request_id, approve, actor, guest_days=guest_plan.days if guest_plan else 0)
        except LookupError:
            raise HTTPException(404, "Không có yêu cầu này.") from None
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from None
        if code:
            send_invite(tasks, req.email, code)
        admin_store.add_log(actor, "invite_approve" if approve else "invite_reject", req.email,
                            {"guest_days": guest_plan.days if approve and guest_plan else 0})
        return request_view(req)

    @app.post("/api/admin/invite-requests/{request_id}/approve")
    def admin_invite_approve(request_id: int, body: Confirm, tasks: BackgroundTasks) -> dict[str, Any]:
        return decide_request(request_id, True, tasks)

    @app.post("/api/admin/invite-requests/{request_id}/reject")
    def admin_invite_reject(request_id: int, body: Confirm, tasks: BackgroundTasks) -> dict[str, Any]:
        return decide_request(request_id, False, tasks)

    @app.get("/api/admin/users/{login}")
    def admin_user(login: str) -> dict[str, Any]:
        require_admin()
        account = admin_target(login)
        tier, quota = ask_tier(account.login)
        return {"login": account.login, "subscription": billing.subscription(account.login),
                "periods": [asdict(p) for p in reversed(billing.periods(account.login))],
                "orders": [order_view(o) for o in billing.orders(account.login)],
                "quota": llm_usage.ask_view(account.login, quota, tier),
                "usage": llm_usage.report(30, "day", user=account.login)}

    def set_locked(login: str, locked: bool) -> dict[str, Any]:
        actor = require_admin()
        account = admin_target(login)
        if account.login == actor:
            raise HTTPException(422, "Không tự khóa hay mở khóa tài khoản của chính mình.")
        try:
            updated = auth.set_locked(account.login, locked)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        admin_store.add_log(actor, "lock" if locked else "unlock", account.login, {"status": updated.status})
        return {"login": updated.login, "status": updated.status}

    @app.post("/api/admin/users/{login}/lock")
    def admin_lock(login: str, body: Confirm) -> dict[str, Any]:
        return set_locked(login, True)

    @app.post("/api/admin/users/{login}/unlock")
    def admin_unlock(login: str, body: Confirm) -> dict[str, Any]:
        return set_locked(login, False)

    @app.post("/api/admin/users/{login}/grant")
    def admin_grant(login: str, body: GrantBody) -> dict[str, Any]:
        actor = require_admin()
        account = admin_target(login)
        plan = next((p for p in plans if p.id == body.plan_id), None)
        if plan is None:
            raise HTTPException(422, "Không có gói này.")
        period = billing.grant(account.login, plan, body.days)
        admin_store.add_log(actor, "grant", account.login,
                            {"plan_name": plan.name, "days": body.days or plan.days, "start": period.start, "end": period.end})
        return {"period": asdict(period), "subscription": billing.subscription(account.login)}

    @app.get("/api/analysis/{symbol}")
    def analysis(symbol: str, tf: str = Query("1D"), refresh: bool = False) -> dict[str, Any]:
        s, t = _symbol(symbol), _tf(tf)
        require_demo([s])
        entry = store.get(s, t, refresh=refresh)   # mã không có dữ liệu: báo lỗi trước, không tính lượt xem
        claim_analysis([s])
        ltsr = entry.ltsr
        if ltsr is not None and s != DEMO_SYMBOL and not access.allows(current_user(), "wyckoff_reading"):
            ltsr = lock_ltsr(ltsr, access.message("wyckoff_reading", None, plans))
        pro = build_pro(entry.view)
        q = pro["quote"]
        # Biên độ chỉ áp cho một phiên: tuần giảm 7% không phải giá sàn
        q["state"] = day_state_of(s, q["price"], q["pct"], q["date"]) if t == "1D" else None
        return {**entry.view, "pro": {**pro, "box_exit": entry.box_exit}, "ltsr": ltsr, "momentum": entry.momentum, "volume_marks": entry.volume_marks}

    @app.get("/api/analysis/{symbol}/indicators")
    def analysis_indicators(symbol: str, ids: str = Query(max_length=200), tf: str = Query("1D")) -> dict[str, Any]:
        """Chỉ báo người dùng chọn trên biểu đồ trang Phương pháp Wyckoff (wyckoff/chart_indicators.py); tính lượt xem như
        `/api/analysis`. Chuỗi cùng thứ tự với `bars`."""
        s, t = _symbol(symbol), _tf(tf)
        require_demo([s])
        entry = store.get(s, t)
        bars = entry.view["bars"]
        try:
            series = build_indicators(entry.closes, ids, bars)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        claim_analysis([s])
        return {"last": bars[-1]["t"], "count": len(bars), "series": series}

    @app.get("/api/analysis/{symbol}/frames")
    def analysis_frames(symbol: str) -> dict[str, Any]:
        """Đa khung của trang Phương pháp Wyckoff: 30 nến ngày, tuần, tháng gộp từ nến ngày (wyckoff/web/wyckoff_pro.py)."""
        s = _symbol(symbol)
        require_demo([s])
        view = store.get(s, "1D").view
        claim_analysis([s])
        out = build_frames(view, paper_holidays)
        for f in out["frames"]:
            f["state"] = day_state_of(s, f["bars"][-1]["c"], f["change"], f["to"]) if f["tf"] == "1D" else None
        return out

    @app.get("/api/analysis/{symbol}/after-events")
    def analysis_after_events(symbol: str, kind: str | None = Query(None, max_length=12), sessions: int = Query(DEFAULT_HORIZON),
                              scope: Literal["symbol", "watchlist"] = "symbol") -> dict[str, Any]:
        """Kiểm chứng lịch sử: giá sau mỗi sự kiện trong nhật ký của engine, khung ngày. `scope=watchlist` tính trên các mã
        đang theo dõi, chỉ hạng không giới hạn số mã xem phân tích mỗi ngày."""
        if sessions not in EVENT_HORIZONS:
            raise HTTPException(422, f"Số phiên phải là một trong {', '.join(map(str, EVENT_HORIZONS))}.")
        user, s = current_user(), _symbol(symbol)
        limited = access.tier(user).analysis_max is not None or demo_only(user)
        if scope == "watchlist":
            if demo_only(user):
                raise CodedError(403, DEMO_ONLY_MESSAGE, "demo_only")
            if limited:
                raise CodedError(403, "Thống kê trên cả Watchlist cần gói xem phân tích không giới hạn số mã. Bạn vẫn xem được cho từng mã.", "plan_required")
            throttle(f"after-events:{user}", 30, 60, "Thống kê trên cả Watchlist cần nhiều thời gian tính.")
            symbols = [w.symbol for w in my_watchlist().list()]
        else:
            symbols = [s]
        require_demo(symbols)
        sources, failed = [], []
        for sym in symbols:
            try:
                entry = store.get(sym, "1D")
            except DataUnavailable:
                if scope == "symbol":
                    raise
                failed.append(sym)
                continue
            sources.append((sym, entry.view["bars"], entry.log))
        if scope == "symbol":
            claim_analysis([s])
        return {**after_events(sources, kind=kind, sessions=sessions), "scope": scope, "can_watchlist": not limited, "failed": failed}

    @app.get("/api/analysis/{symbol}/quick")
    def analysis_quick(symbol: str) -> dict[str, Any]:
        """Popup Phân tích Wyckoff trên biểu đồ Đặt lệnh, khung ngày. Tính lượt xem như `/api/analysis`; hạng không có
        `wyckoff_reading` chỉ nhận hai bước đầu, trừ mã DEMO."""
        user, s = current_user(), _symbol(symbol)
        require_demo([s])
        entry = store.get(s, "1D")
        claim_analysis([s])
        reading = build_reading(entry.view, entry.payload)
        if s != DEMO_SYMBOL and not access.allows(user, "wyckoff_reading"):
            reading = lock_reading(reading)
        # `metered`: hạng giới hạn số mã mỗi ngày, giao diện không tự tải mã khác khi người dùng chỉ đổi mã
        return {**wyckoff_quick(entry.view, reading), "metered": access.tier(user).analysis_max is not None}

    def _plan_symbol(symbol: str) -> str:
        """Mã được lập Kế hoạch của bạn: cần tính năng `wyckoff_reading`, trừ mã DEMO."""
        s = _symbol(symbol)
        require_demo([s])
        if s != DEMO_SYMBOL and not access.allows(current_user(), "wyckoff_reading"):
            raise CodedError(403, access.message("wyckoff_reading", None, plans), "plan_required")
        return s

    @app.get("/api/analysis/{symbol}/plan")
    def read_plan(symbol: str) -> dict[str, Any]:
        """Hộp Kế hoạch của bạn ở trang Phương pháp Wyckoff, khung ngày (docs/wyckoff-reading.md#kế-hoạch-của-bạn): kế hoạch đã lưu của
        người đang đăng nhập, giá đóng cửa để điền sẵn và mốc xác nhận của cấu trúc. Hạng chưa mở chỉ nhận `locked`."""
        s, user = _symbol(symbol), current_user()
        require_demo([s])
        if is_index(s, store.cfg):
            return {"symbol": s, "status": "index"}
        if s != DEMO_SYMBOL and not access.allows(user, "wyckoff_reading"):
            return {"symbol": s, "status": "locked"}
        entry = store.get(s, "1D")
        claim_analysis([s])
        mine = my_reading_plans().get(s)
        return {"symbol": s, "status": "open", "as_of": entry.view["as_of"], "close": entry.view["bars"][-1]["c"],
                "confirm": build_reading(entry.view, entry.payload)["decision"]["confirm"],
                "my_plan": mine.view(plan_state(mine, entry.view, engine_id(cfg))) if mine else None}

    @app.put("/api/analysis/{symbol}/plan")
    def save_reading_plan(symbol: str, body: ReadingPlanBody) -> dict[str, Any]:
        """Lưu Kế hoạch của bạn theo tài khoản, mỗi mã một kế hoạch. Mốc xác nhận lấy từ bước Quyết định lúc lưu."""
        s = _plan_symbol(symbol)
        if is_index(s, store.cfg):
            raise HTTPException(422, "Chỉ số không phải cổ phiếu mua được nên không lập kế hoạch.")
        if body.stop >= body.entry:
            raise HTTPException(422, "Mức cắt lỗ phải thấp hơn giá vào.")
        entry = store.get(s, "1D")
        claim_analysis([s])
        decision = build_reading(entry.view, entry.payload)["decision"]
        try:
            saved = my_reading_plans().save(s, entry=body.entry, stop=body.stop, risk_pct=body.risk_pct, confirm=decision["confirm"],
                                            notify={"confirm": body.notify_confirm, "stop": body.notify_stop, "change": body.notify_change},
                                            view=entry.view, engine=engine_id(cfg), now=datetime.now(ZoneInfo(cfg.data.timezone)))
        except PlanLimit:
            raise HTTPException(409, f"Mỗi tài khoản lưu tối đa {PLAN_MAX} kế hoạch. Xóa bớt kế hoạch cũ rồi lưu lại.") from None
        return saved.view()

    @app.delete("/api/analysis/{symbol}/plan", status_code=204)
    def delete_reading_plan(symbol: str) -> None:
        """Xóa kế hoạch của mình; hết hạn gói vẫn xóa được."""
        if not my_reading_plans().delete(_symbol(symbol)):
            raise HTTPException(404, "Mã này chưa có kế hoạch.")

    # Ghi chú trên biểu đồ (#113): dữ liệu riêng, mọi hạng gói; không tính là một lượt xem phân tích

    def _note_day(day: date) -> str:
        if not date(2000, 1, 1) <= day <= datetime.now(ZoneInfo(cfg.data.timezone)).date():
            raise HTTPException(422, "Phiên của ghi chú không được ở tương lai.")
        return day.isoformat()

    def _note_text(text: str) -> str:
        clean = text.replace("\x00", "").strip()
        if not clean:
            raise HTTPException(422, "Ghi chú chưa có nội dung.")
        return clean

    def _spots(pos: NoteSpots | None) -> dict[str, dict[str, float]] | None:
        return None if pos is None else {tf: spot.model_dump() for tf, spot in pos.items()}

    def _notes_full() -> HTTPException:
        return HTTPException(409, f"Mỗi tài khoản lưu tối đa {vn_num(NOTE_MAX, 0)} ghi chú. Xóa bớt ghi chú cũ rồi lưu lại.")

    @app.get("/api/analysis/{symbol}/notes")
    def list_chart_notes(symbol: str) -> dict[str, Any]:
        """Ghi chú của mình về một mã, phiên mới trước."""
        s = _symbol(symbol)
        return {"symbol": s, "notes": [n.view() for n in chart_notes.for_user(current_user()).list(s)]}

    @app.post("/api/analysis/{symbol}/notes", status_code=201)
    def add_chart_note(symbol: str, body: NewChartNote) -> dict[str, Any]:
        s, now = _symbol(symbol), datetime.now(ZoneInfo(cfg.data.timezone))
        created = body.created.astimezone(now.tzinfo) if body.created and body.created <= now else None
        try:
            return chart_notes.for_user(current_user()).add(s, _note_day(body.day), _note_text(body.text), now, pos=_spots(body.pos),
                                                            collapsed=body.collapsed, created=created).view()
        except NoteLimit:
            raise _notes_full() from None

    @app.put("/api/analysis/{symbol}/notes/collapsed", status_code=204)
    def collapse_chart_notes(symbol: str, body: NotesCollapsed) -> None:
        """Thu gọn hoặc mở mọi ghi chú của mã."""
        chart_notes.for_user(current_user()).collapse_all(_symbol(symbol), body.collapsed)

    @app.patch("/api/analysis/{symbol}/notes/{note_id}")
    def edit_chart_note(symbol: str, note_id: int, body: ChartNotePatch) -> dict[str, Any]:
        """Sửa nội dung, đổi phiên, kéo tới chỗ khác hoặc thu gọn; chỉ đổi phần có trong thân JSON."""
        note = chart_notes.for_user(current_user()).update(
            _symbol(symbol), note_id, datetime.now(ZoneInfo(cfg.data.timezone)), text=None if body.text is None else _note_text(body.text),
            day=None if body.day is None else _note_day(body.day), pos=_spots(body.pos), collapsed=body.collapsed)
        if note is None:
            raise HTTPException(404, "Ghi chú này không còn. Có thể bạn đã xóa ở máy khác.")
        return note.view()

    @app.delete("/api/analysis/{symbol}/notes/{note_id}", status_code=204)
    def delete_chart_note(symbol: str, note_id: int) -> None:
        if not chart_notes.for_user(current_user()).delete(_symbol(symbol), note_id):
            raise HTTPException(404, "Ghi chú này không còn. Có thể bạn đã xóa ở máy khác.")

    @app.post("/api/chart-notes/import")
    def import_chart_notes(body: ImportNotes) -> dict[str, int]:
        """Chuyển ghi chú cũ của trình duyệt lên tài khoản; gọi lại không tạo trùng."""
        items = [(_symbol(n.symbol), _note_day(n.day), _note_text(n.text)) for n in body.notes]
        try:
            return {"added": chart_notes.for_user(current_user()).import_local(items, datetime.now(ZoneInfo(cfg.data.timezone)))}
        except NoteLimit:
            raise _notes_full() from None

    # Nét vẽ trên biểu đồ (#106): dữ liệu riêng, mọi hạng gói; không tính là một lượt xem phân tích

    @app.get("/api/analysis/{symbol}/drawings")
    def list_chart_drawings(symbol: str, tf: Literal["1D", "1W"] = "1D") -> dict[str, Any]:
        """Nét vẽ của mình ở một mã, một khung thời gian, theo thứ tự vẽ."""
        s = _symbol(symbol)
        return {"symbol": s, "timeframe": tf, "drawings": chart_drawings.for_user(current_user()).list(s, tf)}

    @app.post("/api/analysis/{symbol}/drawings", status_code=204)
    def save_chart_drawings(symbol: str, body: DrawingChanges) -> None:
        """Thêm, sửa, xóa nét vẽ; gửi lại cùng nội dung không tạo trùng."""
        now = datetime.now(ZoneInfo(cfg.data.timezone))
        for item in body.put:
            for day in [p.t for p in (item.a, item.b) if p]:
                if not date(2000, 1, 1) <= day <= now.date():
                    raise HTTPException(422, "Phiên của nét vẽ không được ở tương lai.")
        try:
            chart_drawings.for_user(current_user()).apply(_symbol(symbol), body.tf, [x.model_dump(mode="json", exclude_none=True) for x in body.put], body.remove, now)
        except DrawingLimit as e:
            raise HTTPException(409, f"Mỗi mã, mỗi khung thời gian lưu tối đa {DRAW_PAGE_MAX} nét vẽ. Xóa bớt nét cũ rồi vẽ lại." if e.page else
                                f"Mỗi tài khoản lưu tối đa {vn_num(DRAW_USER_MAX, 0)} nét vẽ. Xóa bớt nét cũ rồi vẽ lại.") from None

    @app.post("/api/analysis/{symbol}/position-size")
    def analysis_position_size(symbol: str, body: PositionSizeBody) -> dict[str, Any]:
        """Khối lượng theo mức lỗ chịu được; chỉ tính, không lưu."""
        s = _symbol(symbol)
        require_demo([s])
        if s != DEMO_SYMBOL and not access.allows(current_user(), "wyckoff_reading"):
            raise CodedError(403, access.message("wyckoff_reading", None, plans), "plan_required")
        if body.stop >= body.entry:
            raise HTTPException(422, "Mức cắt lỗ phải thấp hơn giá vào.")
        info = symbol_names.get(s)
        return position_size(body.entry, body.stop, body.capital_vnd, body.risk_pct, exchange=(info.exchange if info else "") or cfg.data.exchange,
                             fee_pct=paper_cfg.fee_pct, sell_tax_pct=paper_cfg.sell_tax_pct)

    @app.get("/api/explanation/{symbol}")
    def explanation(symbol: str, tf: str = Query("1D")) -> dict[str, Any]:
        user = current_user()
        s, t = _symbol(symbol), _tf(tf)
        require_demo([s])
        store.get(s, t)
        claim_analysis([s])   # trước khi gọi LLM
        return store.explanation(s, t, blocked=budget_blocked,
                                 record=lambda r: llm_usage.record(user, "explain", r.model, r.usage, r.source))

    @app.get("/api/usage")
    def usage_view() -> dict[str, Any]:
        user = current_user()
        tier, quota = ask_tier(user)
        return llm_usage.ask_view(user, quota, tier)

    def known_symbols() -> set[str]:
        """Mã có dữ liệu trong cache (không gồm chỉ số), cộng mã DEMO; dùng để nhận ra mã trong câu hỏi (#8)."""
        return {s for s in cached_symbols(settings.cache_dir) if not is_index(s, store.cfg)} | {DEMO_SYMBOL}

    @app.get("/api/symbols")
    def symbols_view() -> dict[str, Any]:
        """Ô tìm cổ phiếu (#90): mã có dữ liệu giá kèm sàn, tên công ty, tên thường gọi từ `config/symbols.csv`.
        Trình duyệt lọc theo chữ người dùng gõ; mã chưa có tên vẫn tìm được theo mã."""
        return {"symbols": symbol_rows(known_symbols(), symbol_names)}

    financial_store = FinancialStore(db)   # báo cáo tài chính (docs/financials.md): chỉ đọc, scripts/sync_financials.py ghi

    @app.get("/api/stocks/{symbol}/summary")
    def stock_summary(symbol: str) -> dict[str, Any]:
        """Tab Thông tin của Đầu tư giả lập: tên, sàn, ngành, vốn hóa, EPS, P/E từ `cache/fundamentals.csv`, cùng biên
        độ 52 tuần, KLTB 20 phiên, ATR %, hiệu suất 1T/3T tính từ nến ngày đã đóng trong cache (không tải mạng)."""
        sym = _symbol(symbol)
        if sym == DEMO_SYMBOL:
            df = load_ohlcv(sym, "1D", store.cfg)
        else:
            df = load_cache(cache_path(settings.cache_dir, sym))
            if df is None or df.empty or is_index(sym, store.cfg):
                raise HTTPException(404, f"Mã {sym} chưa có trong dữ liệu đã đồng bộ lên máy chủ.")
            df = drop_incomplete_today(df)
        info = symbol_names.get(sym)
        fund = fundamentals.load_cache(settings.cache_dir).get(sym)
        if sym == DEMO_SYMBOL:   # DEMO không có trong cache/: vốn hóa, EPS, ngành lấy từ báo cáo tổng hợp
            fund = demo_fundamental((financial_view(financial_store.report(sym)).get("overview") or {}).get("profit_ttm"))
        out = fundamentals.stock_summary(sym, df, fund, info.name if info else "", info.exchange if info else "")
        # Tỷ lệ cho vay Margin của Đầu tư giả lập (0 = không hỗ trợ) và Room ngoại còn lại từ ảnh chụp Bước giá gần nhất
        out["margin_ratio_pct"] = paper_cfg.margin_ratio_pct if sym in paper_cfg.margin_symbols else 0.0
        snap = ticks.snapshot(sym, datetime.now(tz).date())
        room = ((snap[1].get("foreign") or {}).get("room") if snap else None)
        shares = out.get("shares")
        out["foreign_room"] = room
        out["foreign_room_pct"] = round(room / shares * 100, 2) if room is not None and shares else None
        out["foreign_room_day"] = snap[0].isoformat() if snap and room is not None else None
        # Tab Tổng quan của Phân tích cơ bản: thay đổi so với phiên trước, P/B từ vốn chủ công ty mẹ kỳ gần nhất
        price, prev = out.get("price"), out.get("prev_close")
        out["change"] = round(price - prev, 2) if price is not None and prev else None
        out["change_pct"] = round((price - prev) / prev * 100, 2) if price is not None and prev else None
        out["day_state"] = day_state_of(sym, price, out["change_pct"], out.get("as_of"))
        bv = book_value(financial_store.report(sym))
        bvps = bv / shares if bv is not None and shares else None
        out["book_value_per_share"] = round(bvps) if bvps is not None else None
        out["pb"] = round(price * 1000 / bvps, 2) if bvps and bvps > 0 and price is not None else None
        return out

    @app.get("/api/stocks/{symbol}/financials")
    def stock_financials(symbol: str, period: str = "quarter") -> dict[str, Any]:
        """Trang Phân tích cơ bản: ba báo cáo tài chính 8 quý (`period=quarter`) hoặc 5 năm (`period=year`) và số đo
        trực quan do `financial_view` tính. Mã chưa có báo cáo trả `available: false`."""
        sym = _symbol(symbol)
        require_demo([sym])
        if period not in ("quarter", "year"):
            raise HTTPException(422, "period phải là quarter hoặc year.")
        report = financial_store.report(sym)
        view = financial_view(report, annual=period == "year")
        return {**view, "brief": build_brief(report, view), "detail": build_detail(report, view)} if view["available"] else view

    @app.get("/api/stocks/{symbol}/implied-growth")
    def stock_implied_growth(symbol: str) -> dict[str, Any]:
        """Định giá ngược: lợi nhuận phải tăng bao nhiêu mỗi năm theo từng giả định của người dùng, từ giá và EPS của `/summary`."""
        sym = _symbol(symbol)
        require_demo([sym])
        s = stock_summary(sym)
        return growth_view(s.get("price"), s.get("eps_ttm"), s.get("eps_period"), s.get("as_of"), financial_view(financial_store.report(sym)))

    def _thesis_symbol(symbol: str) -> str:
        sym = _symbol(symbol)
        require_demo([sym])
        if is_index(sym, store.cfg) or sym not in known_symbols():
            raise HTTPException(404, f"Mã {sym} chưa có trong dữ liệu.")
        return sym

    @app.get("/api/stocks/{symbol}/thesis")
    def stock_thesis(symbol: str) -> dict[str, Any]:
        """Luận điểm của mình về mã và số hiện tại của các chỉ số đặt được điều kiện."""
        sym = _thesis_symbol(symbol)
        mine = theses.for_user(current_user()).get(sym)
        return {**metrics_view(financial_view(financial_store.report(sym))), "max_conditions": CONDITION_MAX, "max_note": THESIS_NOTE_MAX,
                "thesis": mine.view() if mine else None}

    @app.put("/api/stocks/{symbol}/thesis")
    def save_thesis(symbol: str, body: ThesisBody) -> dict[str, Any]:
        sym = _thesis_symbol(symbol)
        note = body.note.replace("\x00", "").strip()
        if not note and not body.conditions:
            raise HTTPException(422, "Viết luận điểm hoặc thêm ít nhất một điều kiện.")
        try:
            return theses.for_user(current_user()).save(sym, note, [c.model_dump() for c in body.conditions],
                                                        financial_view(financial_store.report(sym)), datetime.now(ZoneInfo(cfg.data.timezone))).view()
        except ThesisLimit:
            raise HTTPException(409, f"Mỗi tài khoản lưu tối đa {THESIS_MAX} luận điểm. Xóa bớt luận điểm cũ rồi lưu lại.") from None

    @app.delete("/api/stocks/{symbol}/thesis", status_code=204)
    def delete_thesis(symbol: str) -> None:
        """Xóa luận điểm của mình; mã không còn trong dữ liệu vẫn xóa được."""
        if not theses.for_user(current_user()).delete(_symbol(symbol)):
            raise HTTPException(404, "Mã này chưa có luận điểm.")

    @app.get("/api/stocks/{symbol}/financials/quick")
    def stock_financials_quick(symbol: str) -> dict[str, Any]:
        """Popup Phân tích cơ bản trên biểu đồ Đặt lệnh: rút gọn từ báo cáo quý và P/E của `/summary`."""
        sym = _symbol(symbol)
        require_demo([sym])
        try:
            summary = stock_summary(sym)
        except HTTPException:   # mã chưa có nến trong cache: vẫn xem được báo cáo, chỉ thiếu P/E
            summary = {}
        return {"symbol": sym, **fundamental_quick(financial_view(financial_store.report(sym)), summary)}

    @app.post("/api/ask")
    def ask(body: AskBody) -> dict[str, Any]:
        page, tf = _symbol(body.symbol), _tf(body.timeframe)
        require_demo([page])
        e = store.get(page, tf)
        history = [Turn(t.question, t.answer) for t in body.history][-MAX_HISTORY:]
        symbols, dropped = find_symbols(page, body.question, history, known_symbols())
        require_demo(symbols)   # câu hỏi nhắc mã khác để so sánh
        payloads = {page: e.payload}
        for sym in symbols[1:]:
            try:
                payloads[sym] = store.get(sym, tf).payload
            except DataUnavailable as exc:   # trước khi giữ lượt: lỗi dữ liệu không tính lượt
                raise CodedError(422, f"Không có dữ liệu mã {sym} để so sánh: {exc}", "unknown_symbol") from exc
        claim_analysis(list(payloads))   # mọi mã được hỏi; vượt số mã trong ngày thì 403, chưa giữ lượt hỏi
        ask_payload = build_ask_payload(payloads, symbols, tf)
        user = current_user()
        tier, quota = ask_tier(user)
        blocked = budget_blocked()
        client, reason = (None, blocked) if blocked else store.client()
        if client is None:
            # Trả lời theo mẫu, không gọi LLM: không tính lượt
            res = answer_question(ask_payload, body.question, None, no_llm_reason=reason)
        else:
            try:
                row_id = llm_usage.reserve_ask(user, quota)
            except QuotaExceeded as exc:
                raise CodedError(429, str(exc), "ask_quota_exceeded") from exc
            usage = Usage()
            res = None
            try:
                res = answer_question(ask_payload, body.question, client, history=history, usage=usage)
            finally:
                llm_usage.finish_ask(row_id, client.model, usage, res.source if res else "error")
        return {"answer": res.answer, "event_ids": res.event_ids, "source": res.source, "model": res.model,
                "errors": res.errors if res.source == "template" else [],
                "symbols": symbols, "dropped_symbols": dropped, "max_symbols": MAX_SYMBOLS,
                "history_used": len(history),
                "quota": llm_usage.ask_view(user, quota, tier)}

    return app

