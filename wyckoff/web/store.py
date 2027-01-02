"""Phần tính toán dùng chung cho API và job cảnh báo: cấu hình, cache phân tích, danh mục.
Tách khỏi app.py để dùng được mà không phải dựng ứng dụng web."""
from __future__ import annotations

import hashlib
import logging
import os
import threading
import time
from dataclasses import asdict, dataclass, field, replace
from datetime import date
from pathlib import Path
from typing import Any, Callable

import pandas as pd

from wyckoff.agent.explain import ExplainResult, explain
from wyckoff.agent.llm import DEFAULT_MODEL, AnthropicClient, LLMClient, LLMError
from wyckoff.agent.payload import build_payload
from wyckoff.config import Config, load_config
from wyckoff.data.cache import cache_path
from wyckoff.db import Database, open_database
from wyckoff.ltsr import load_ltsr_config, run_ltsr
from wyckoff.ltsr.view import build_ltsr, scan_fields
from wyckoff.market import relative_strength
from wyckoff.momentum import build_momentum
from wyckoff.pipeline import analyze
from wyckoff.r2 import R2Config
from wyckoff.r2 import make_config as make_r2_config
from wyckoff.forward_test import ForwardTester, bars_for
from wyckoff.indicators.core import add_indicators
from wyckoff.portfolio import Holding, PortfolioStore, Rule, RuleSet, error_row, holding_row, portfolio_view, rule_catalog
from wyckoff.watchlist import Watch, error_watch_row, watch_row
from wyckoff.scanner import ScanProgress, engine_id, scan_row
from wyckoff.volume_marks import build_volume_marks
from wyckoff.stage_breadth import StageTally
from wyckoff.service import (DEFAULT_START, DEMO_SYMBOL, DataUnavailable, analyze_loaded, cached_symbols, is_index, load_market,
                             load_market_overview, load_ohlcv, prepare_index, run_analysis, update_symbol)
from wyckoff.web.viewmodel import build_view
from wyckoff.web.wyckoff_pro import LoggedEvent, box_exit, event_log

logger = logging.getLogger(__name__)
TF_LABEL = {"1D": "Ngày", "1W": "Tuần"}


def _env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes"}


def _auth_env(name: str) -> str:
    """Biến đăng nhập: ưu tiên biến môi trường có giá trị, rồi file khóa trong /run/secrets (Key Vault, #21),
    không có thì đọc file .env ở gốc repo (như token Telegram)."""
    if os.environ.get(name):
        return os.environ[name]
    from wyckoff.secret_files import read_secret
    secret = read_secret(name)
    if secret:
        return secret
    if name in os.environ:
        return os.environ[name]
    from wyckoff.alerts import read_env_file
    return read_env_file(Path(__file__).resolve().parents[2] / ".env").get(name, "")


@dataclass
class Settings:
    # Mặc định config/v3.yaml; WYCKOFF_CONFIG rỗng: dùng Config() (như backtest)
    config_path: str | None = field(default_factory=lambda: os.environ.get(
        "WYCKOFF_CONFIG", str(Path(__file__).resolve().parents[2] / "config" / "v3.yaml")) or None)
    cache_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_CACHE_DIR", "cache"))
    out_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_OUT_DIR", "output"))
    model: str = field(default_factory=lambda: os.environ.get("WYCKOFF_MODEL", DEFAULT_MODEL))
    no_llm: bool = field(default_factory=lambda: _env_flag("WYCKOFF_NO_LLM"))
    no_market: bool = field(default_factory=lambda: _env_flag("WYCKOFF_NO_MARKET"))
    offline: bool = field(default_factory=lambda: _env_flag("WYCKOFF_OFFLINE"))
    # Postgres chứa mọi dữ liệu người dùng (roadmap #39, #49, docs/database.md). Bắt buộc với API và script dùng dữ liệu
    database_url: str = field(default_factory=lambda: _auth_env("WYCKOFF_DATABASE_URL").strip())
    # Khóa học (wyckoff/course.py): tài liệu Markdown và slide đã sinh, cả hai không commit
    course_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_COURSE_DIR", "docs/wyckoff"))
    course_slides_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_COURSE_SLIDES_DIR", "data/course"))
    # Khóa Nhập môn chứng khoán (micro-learning): tài liệu commit được; slide, quiz ở <course_slides_dir>/nhap-mon
    intro_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_INTRO_DIR", "docs/intro"))
    # Khóa Phân tích cơ bản doanh nghiệp (micro-learning): tài liệu commit được; quiz ở <course_slides_dir>/co-ban
    fundamental_dir: str = field(default_factory=lambda: os.environ.get("WYCKOFF_FUNDAMENTAL_DIR", "docs/fundamental"))
    # Video bài học trên Cloudflare R2 (wyckoff/r2.py, docs/course.md#video-trên-r2). Thiếu một trong bốn giá trị thì
    # trả mp4 từ đĩa như cũ. Account ID, bucket không bí mật (.env); hai khóa ở Key Vault trên Azure
    r2_account_id: str = field(default_factory=lambda: _auth_env("WYCKOFF_R2_ACCOUNT_ID").strip())
    r2_bucket: str = field(default_factory=lambda: _auth_env("WYCKOFF_R2_BUCKET").strip())
    r2_access_key_id: str = field(default_factory=lambda: _auth_env("WYCKOFF_R2_ACCESS_KEY_ID").strip(), repr=False)
    r2_secret_access_key: str = field(default_factory=lambda: _auth_env("WYCKOFF_R2_SECRET_ACCESS_KEY").strip(), repr=False)
    ttl_s: float = field(default_factory=lambda: float(os.environ.get("WYCKOFF_TTL_S", "300")))
    default_symbol: str = field(default_factory=lambda: os.environ.get("WYCKOFF_DEFAULT_SYMBOL", "HPG"))
    # Đăng nhập (wyckoff/web/auth.py). Để trống cả hai: không bật đăng nhập, chỉ dùng khi lắng nghe 127.0.0.1
    auth_user: str = field(default_factory=lambda: _auth_env("WYCKOFF_AUTH_USER"))
    auth_password_hash: str = field(default_factory=lambda: _auth_env("WYCKOFF_AUTH_PASSWORD_HASH"))
    # serve.py bật khi --host không phải loopback: thiếu tài khoản thì không khởi động
    auth_required: bool = field(default_factory=lambda: _env_flag("WYCKOFF_AUTH_REQUIRED"))
    # Cookie chỉ gửi qua HTTPS; bật khi triển khai sau Cloudflare Tunnel
    auth_cookie_secure: bool = field(default_factory=lambda: _env_flag("WYCKOFF_AUTH_COOKIE_SECURE"))
    auth_session_days: float = field(default_factory=lambda: float(os.environ.get("WYCKOFF_AUTH_SESSION_DAYS", "30")))
    # Đăng ký tài khoản (#34, docs/accounts.md): invite (cần mã mời) | open | off
    signup_mode: str = field(default_factory=lambda: (os.environ.get("WYCKOFF_SIGNUP", "invite").strip().lower() or "invite"))
    # #98 (docs/accounts.md#kích-hoạt-bằng-mã-mời): ở chế độ invite, số tài khoản tối đa được kích hoạt bằng mã mời
    # (nhóm thử nghiệm xem dữ liệu realtime theo phạm vi DNSE cho phép); 0 là không giới hạn
    invite_cap: int = field(default_factory=lambda: int(_auth_env("WYCKOFF_INVITE_CAP") or 100))
    # Chơi thử không cần đăng ký (#88, docs/trial.md): mặc định tắt; giới hạn số phiên theo IP và cả ngày.
    # Đọc cả file .env như các biến đăng nhập, để bật trên máy phát triển không phải đặt biến môi trường
    trial_enabled: bool = field(default_factory=lambda: _auth_env("WYCKOFF_TRIAL").strip() == "1")
    # Cổ phiếu, Lọc cổ phiếu, Danh mục chưa mở cho người dùng (chỉ admin): menu ghi "Sắp ra mắt", trang chuyển về Bảng
    # giá. Mặc định bật; `WYCKOFF_SOON_PAGES=0` mở lại (test giao diện dùng các trang này)
    soon_pages: bool = field(default_factory=lambda: _auth_env("WYCKOFF_SOON_PAGES").strip() != "0")
    # Phân tích cổ phiếu chỉ cho mã DEMO với người dùng không phải admin khi chưa có hợp đồng nguồn dữ liệu: trang
    # Phân tích cổ phiếu mở (không còn "Sắp ra mắt"), mã khác trả 403 `demo_only`. Mặc định bật; `0` mở mọi mã
    analysis_demo_only: bool = field(default_factory=lambda: _auth_env("WYCKOFF_ANALYSIS_DEMO_ONLY").strip() != "0")
    # Mở bán gói dịch vụ cho người dùng thường (docs/subscription.md#mở-bán): mặc định tắt, giao diện ghi "Sắp ra mắt";
    # admin luôn dùng được đầy đủ để kiểm thử. Bật bằng WYCKOFF_SALES_OPEN=1
    sales_open: bool = field(default_factory=lambda: _auth_env("WYCKOFF_SALES_OPEN").strip() == "1")
    # Hộp Mở tài khoản thật qua link giới thiệu (#87) cho người dùng thường: mặc định tắt tới khi đăng ký link với đối tác
    # (#97), admin vẫn thấy. Bật bằng WYCKOFF_REFERRAL_OPEN=1
    referral_open: bool = field(default_factory=lambda: _auth_env("WYCKOFF_REFERRAL_OPEN").strip() == "1")
    # Hỗ trợ và góp ý (docs/feedback.md): webhook báo admin khi có góp ý, người dùng mới (Telegram Bot API sendMessage kèm chat_id,
    # hoặc Discord, Slack); để trống thì chỉ lưu vào database. URL chứa token nên đọc như khóa (Key Vault trên VM)
    feedback_webhook_url: str = field(default_factory=lambda: _auth_env("WYCKOFF_FEEDBACK_WEBHOOK_URL").strip(), repr=False)
    # Đăng nhập bằng Google (#34, docs/accounts.md#đăng-nhập-bằng-google): OAuth client loại Web application, địa chỉ
    # callback <WYCKOFF_PUBLIC_URL>/api/auth/google/callback. Thiếu một trong hai thì ẩn nút. Trên VM lấy từ Key Vault
    google_client_id: str = field(default_factory=lambda: _auth_env("WYCKOFF_GOOGLE_CLIENT_ID").strip())
    google_client_secret: str = field(default_factory=lambda: _auth_env("WYCKOFF_GOOGLE_CLIENT_SECRET").strip(), repr=False)
    # Đăng nhập bằng Facebook (docs/accounts.md#đăng-nhập-bằng-facebook): app loại Consumer, callback
    # <WYCKOFF_PUBLIC_URL>/api/auth/facebook/callback. Thiếu một trong hai thì ẩn nút. Trên VM lấy từ Key Vault
    facebook_app_id: str = field(default_factory=lambda: _auth_env("WYCKOFF_FACEBOOK_APP_ID").strip())
    facebook_app_secret: str = field(default_factory=lambda: _auth_env("WYCKOFF_FACEBOOK_APP_SECRET").strip(), repr=False)
    trial_per_ip: int = field(default_factory=lambda: int(_auth_env("WYCKOFF_TRIAL_PER_IP") or 10))
    trial_per_day: int = field(default_factory=lambda: int(_auth_env("WYCKOFF_TRIAL_PER_DAY") or 2000))
    # Gửi email xác minh và đặt lại mật khẩu. Không đặt host: in email ra log (chỉ dùng khi phát triển)
    smtp_host: str = field(default_factory=lambda: _auth_env("WYCKOFF_SMTP_HOST"))
    smtp_port: int = field(default_factory=lambda: int(_auth_env("WYCKOFF_SMTP_PORT") or "587"))
    smtp_user: str = field(default_factory=lambda: _auth_env("WYCKOFF_SMTP_USER"))
    smtp_password: str = field(default_factory=lambda: _auth_env("WYCKOFF_SMTP_PASSWORD"))
    smtp_from: str = field(default_factory=lambda: _auth_env("WYCKOFF_SMTP_FROM"))
    smtp_security: str = field(default_factory=lambda: (_auth_env("WYCKOFF_SMTP_SECURITY") or "starttls").strip().lower())
    # Điều khoản, quyền riêng tư (#40, docs/legal.md): tên đơn vị vận hành và email liên hệ ghi vào văn bản
    legal_operator: str = field(default_factory=lambda: _auth_env("WYCKOFF_LEGAL_OPERATOR"))
    legal_contact: str = field(default_factory=lambda: _auth_env("WYCKOFF_LEGAL_CONTACT"))
    # Gói đăng ký (#35, docs/subscription.md). Giai đoạn 1 chỉ chạy cổng giả lập `sandbox`
    plans_path: str | None = field(default_factory=lambda: os.environ.get("WYCKOFF_PLANS") or None)
    # Đối tác mở tài khoản qua link giới thiệu (#87, docs/referral.md); trống: config/partners.yaml
    partners_path: str | None = field(default_factory=lambda: os.environ.get("WYCKOFF_PARTNERS") or None)
    payment_gateway: str = field(default_factory=lambda: os.environ.get("WYCKOFF_PAYMENT_GATEWAY", "sandbox").strip().lower())
    # Thu tiền thật qua PayOS: cần cờ xác nhận và ba khóa của kênh thanh toán (trên VM lấy từ Key Vault)
    payments_live: bool = field(default_factory=lambda: os.environ.get("WYCKOFF_PAYMENTS_LIVE", "").strip() == "1")
    payos_client_id: str = field(default_factory=lambda: _auth_env("WYCKOFF_PAYOS_CLIENT_ID"))
    payos_api_key: str = field(default_factory=lambda: _auth_env("WYCKOFF_PAYOS_API_KEY"))
    payos_checksum_key: str = field(default_factory=lambda: _auth_env("WYCKOFF_PAYOS_CHECKSUM_KEY"))
    # Địa chỉ giao diện người dùng mở được, để cổng thanh toán chuyển về sau khi trả tiền
    public_url: str = field(default_factory=lambda: os.environ.get("WYCKOFF_PUBLIC_URL", "http://localhost:3000").rstrip("/"))
    # Chi phí LLM (#41, docs/llm-usage.md): bảng giá, và trần chi phí toàn hệ thống mỗi ngày (USD, 0 là không đặt)
    llm_prices_path: str | None = field(default_factory=lambda: os.environ.get("WYCKOFF_LLM_PRICES") or None)
    llm_daily_budget_usd: float = field(default_factory=lambda: float(_auth_env("WYCKOFF_LLM_DAILY_BUDGET_USD") or "0"))
    # Kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md); đổi sang https://sb-openapi.dnse.com.vn để thử bằng khóa Sandbox
    # Đọc cả .env như biến đăng nhập: serve.py không nạp .env vào os.environ, khóa Sandbox cần đổi URL trên máy phát triển
    dnse_base_url: str = field(default_factory=lambda: (_auth_env("WYCKOFF_DNSE_BASE_URL").strip()
                                                        or "https://openapi.dnse.com.vn").rstrip("/"))
    # Đặt lệnh qua DNSE (#20): chỉ admin, tắt mặc định. Ngoài Sandbox (sb-openapi) phải có thêm WYCKOFF_DNSE_TRADING_LIVE=1
    dnse_trading: bool = field(default_factory=lambda: _auth_env("WYCKOFF_DNSE_TRADING").strip() == "1")
    dnse_trading_live: bool = field(default_factory=lambda: _auth_env("WYCKOFF_DNSE_TRADING_LIVE").strip() == "1")
    # Bắt buộc xác thực hai lớp (#78, docs/accounts.md#xác-thực-hai-lớp) với admin và với mọi route DNSE. Bật mặc định;
    # WYCKOFF_MFA_ENFORCE=0 chỉ dùng cho môi trường test
    mfa_enforce: bool = field(default_factory=lambda: _auth_env("WYCKOFF_MFA_ENFORCE").strip() != "0")
    # Nến realtime (#70, docs/broker-dnse.md#nến-realtime-70): chỉ admin, tắt mặc định. Khóa production của chủ hệ thống
    # chỉ để stream market data, tách khỏi khóa Sandbox của người dùng; repr=False để khóa không lọt vào log
    realtime: bool = field(default_factory=lambda: _auth_env("WYCKOFF_REALTIME").strip() == "1")
    # Cho phiên chơi thử (#88) xem Bước giá realtime (chỉ /depth, /trades, không có nến): phân phối lại dữ liệu DNSE nên tắt
    # mặc định tới khi có thỏa thuận (#48); cần thêm WYCKOFF_REALTIME=1 (docs/trial.md#bước-giá)
    realtime_trial: bool = field(default_factory=lambda: _auth_env("WYCKOFF_REALTIME_TRIAL").strip() == "1")
    # Dự Đoán Phiên Mai (#103, docs/games.md#dự-đoán-phiên-mai): số liệu mẫu và nút giả lập trả thưởng, chỉ máy phát triển
    pulse_dev: bool = field(default_factory=lambda: _auth_env("WYCKOFF_PULSE_DEV").strip() == "1")
    # Người chơi máy có nhãn "Máy" lấp chỗ trống ở bảng xếp hạng Sảnh Gieo Hạt (#103, docs/games.md#người-chơi-máy):
    # mặc định bật, WYCKOFF_ARCADE_MACHINES=0 tắt
    arcade_machines: bool = field(default_factory=lambda: _auth_env("WYCKOFF_ARCADE_MACHINES").strip() != "0")
    # Giấy chứng nhận (#104, docs/certificates.md#xem-trước): nút [Test] Mở khóa toàn bộ và thi thử cho admin, chỉ máy
    # phát triển; không cấp chứng nhận thật
    cert_dev: bool = field(default_factory=lambda: _auth_env("WYCKOFF_CERT_DEV").strip() == "1")
    cert_scenarios: str = field(default_factory=lambda: os.environ.get("WYCKOFF_CERT_SCENARIOS", "config/cert_scenarios.json"))
    # Khớp lệnh Đầu tư giả lập trong phiên qua WebSocket (#85 giai đoạn 2,docs/paper-trading.md#khớp-trong-phiên): tắt
    # mặc định vì chưa có thỏa thuận phân phối dữ liệu với DNSE; cần thêm WYCKOFF_REALTIME=1 và khóa market data
    paper_live: bool = field(default_factory=lambda: _auth_env("WYCKOFF_PAPER_LIVE").strip() == "1")
    dnse_md_api_key: str = field(default_factory=lambda: _auth_env("WYCKOFF_DNSE_MD_API_KEY").strip(), repr=False)
    dnse_md_api_secret: str = field(default_factory=lambda: _auth_env("WYCKOFF_DNSE_MD_API_SECRET").strip(), repr=False)
    dnse_md_ws_url: str = field(default_factory=lambda: _auth_env("WYCKOFF_DNSE_MD_WS_URL").strip()
                                or "wss://ws-openapi.dnse.com.vn/v1/stream?encoding=json")
    dnse_md_base_url: str = field(default_factory=lambda: (_auth_env("WYCKOFF_DNSE_MD_BASE_URL").strip()
                                                           or "https://openapi.dnse.com.vn").rstrip("/"))

    def r2(self) -> R2Config | None:
        """Cấu hình R2 cho video bài học; None khi thiếu một giá trị (trả mp4 từ đĩa như cũ)."""
        return make_r2_config(self.r2_account_id, self.r2_bucket, self.r2_access_key_id, self.r2_secret_access_key)


def database(settings: Settings) -> Database:
    """Postgres dùng chung theo WYCKOFF_DATABASE_URL; chưa đặt thì ném DatabaseConfigError."""
    return open_database(settings.database_url)


def load_app_config(settings: Settings) -> Config:
    cfg = load_config(settings.config_path)
    return replace(cfg, data=replace(cfg.data, offline=True)) if settings.offline else cfg


@dataclass
class Entry:
    created: float
    view: dict[str, Any]
    payload: dict[str, Any]
    explanation: dict[str, Any] | None = None
    # Dùng lại khi hết `ttl_s` mà dữ liệu nguồn không đổi (AnalysisStore._reuse_or_build)
    stamp: tuple[Any, ...] | None = None   # ngày và (mtime, cỡ) các file CSV đã đọc; chỉ khi máy chủ offline
    fingerprint: str | None = None          # băm OHLCV (và chỉ số) đã phân tích
    log: list[LoggedEvent] = field(default_factory=list)   # nhật ký sự kiện cho Kiểm chứng lịch sử (wyckoff_pro.after_events)
    ltsr: dict[str, Any] | None = None      # mẫu hình LTSR (wyckoff/ltsr), chỉ khung ngày; None khi không tính được
    momentum: dict[str, Any] | None = None  # RSI, MACD để đối chiếu (wyckoff/momentum.py); None khi không tính được
    volume_marks: dict[str, Any] | None = None  # ký hiệu trên cột khối lượng (wyckoff/volume_marks.py); None khi không tính được
    closes: list[float] = field(default_factory=list)   # giá đóng cửa chưa làm tròn, cho chỉ báo người dùng chọn
    box_exit: dict[str, Any] | None = None  # phiên giá thoát khỏi khung đang vẽ (wyckoff_pro.box_exit); None khi chưa thoát


def momentum_view(result: Any, symbol: str, tf: str) -> dict[str, Any] | None:
    """Khối Động lượng của trang Phương pháp Wyckoff. Lớp chỉ ghi nhận: lỗi ở đây không được làm hỏng phần phân tích."""
    try:
        return build_momentum(result.df["close"], tf)
    except Exception:  # noqa: BLE001
        logger.exception("Không tính được RSI, MACD của %s", symbol)
        return None


def box_exit_view(result: Any, view: dict[str, Any], symbol: str) -> dict[str, Any] | None:
    """Phiên thoát của khung đang vẽ. Lớp chỉ ghi nhận: lỗi ở đây không được làm hỏng phần phân tích."""
    try:
        return box_exit(result, view)
    except Exception:  # noqa: BLE001
        logger.exception("Không tính được phiên thoát khung của %s", symbol)
        return None


def volume_marks_view(result: Any, symbol: str, tf: str) -> dict[str, Any] | None:
    """Ký hiệu trên cột khối lượng. Lớp chỉ ghi nhận: lỗi ở đây không được làm hỏng phần phân tích."""
    try:
        return build_volume_marks(result.df, tf)
    except Exception:  # noqa: BLE001
        logger.exception("Không tính được ký hiệu khối lượng của %s", symbol)
        return None


def ltsr_view(result: Any, symbol: str) -> dict[str, Any] | None:
    """Khối LTSR của trang Phương pháp Wyckoff. Lớp chỉ ghi nhận: lỗi ở đây không được làm hỏng phần phân tích."""
    try:
        return build_ltsr(run_ltsr(result, load_ltsr_config()), demo=symbol == DEMO_SYMBOL)
    except Exception:  # noqa: BLE001
        logger.exception("Không tính được mẫu hình LTSR của %s", symbol)
        return None


def frame_fingerprint(*frames: pd.DataFrame | None) -> str:
    """Băm nội dung (chỉ mục, cột, giá trị) của các bảng đầu vào: trùng băm thì pipeline cho cùng kết quả (tất định)."""
    h = hashlib.blake2b(digest_size=16)
    for df in frames:
        if df is None:
            h.update(b"\x00none")
            continue
        h.update(",".join(map(str, df.columns)).encode())
        h.update(pd.util.hash_pandas_object(df, index=True).to_numpy().tobytes())
    return h.hexdigest()


MarketIndex = tuple[pd.DataFrame, Any, str]   # như `prepare_index`: (OHLCV chỉ số, kết quả phân tích, mã chỉ số)


class AnalysisStore:
    """Cache trong bộ nhớ theo (mã, khung), có khóa riêng từng khóa để không tải trùng.

    Bản cũ hơn `ttl_s` không bị phân tích lại nếu dữ liệu nguồn không đổi: máy chủ offline so ngày và (mtime, cỡ) file CSV
    (không đọc file), còn lại đọc OHLCV rồi so băm nội dung. Pipeline tất định theo OHLCV và cấu hình (cấu hình không đổi
    trong một tiến trình) nên dùng lại cho đúng kết quả như phân tích lại. Chỉ số so sánh (VN-Index) được phân tích một lần
    cho mọi mã, phân tích lại khi dữ liệu chỉ số đổi (trước đây `load_market` chạy lại cho từng mã)."""

    def __init__(self, settings: Settings, cfg: Config, client_factory: Callable[[], tuple[LLMClient | None, str]]):
        self.settings, self.cfg = settings, cfg
        self._entries: dict[tuple[str, str], Entry] = {}
        self._locks: dict[tuple[str, str], threading.Lock] = {}
        self._guard = threading.Lock()
        self._index_lock = threading.Lock()
        self._index: tuple[tuple[str, str], MarketIndex] | None = None   # ((start, băm), chỉ số đã phân tích)
        self._client_factory = client_factory
        self._client: tuple[LLMClient | None, str] | None = None

    def client(self) -> tuple[LLMClient | None, str]:
        if self._client is None:
            self._client = self._client_factory()
        return self._client

    def _lock(self, key: tuple[str, str]) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def _cached(self, key: tuple[str, str], refresh: bool, build: Callable[[], Entry]) -> Entry:
        with self._lock(key):
            e = self._entries.get(key)
            if e is not None and not refresh and time.monotonic() - e.created < self.settings.ttl_s:
                return e
            e = build()
            self._entries[key] = e
            return e

    def _stamp(self, symbols: tuple[str, ...]) -> tuple[Any, ...] | None:
        """Dấu dữ liệu nguồn không cần đọc file: chỉ khi offline (`get_ohlcv` chỉ đọc CSV, cắt tới hôm nay). Mã DEMO
        hoặc thiếu file -> None (so băm nội dung)."""
        if not self.cfg.data.offline or DEMO_SYMBOL in symbols:
            return None
        parts: list[Any] = [date.today().isoformat()]
        for s in symbols:
            try:
                info = os.stat(cache_path(self.settings.cache_dir, s))
            except OSError:
                return None
            parts.append((s, info.st_mtime_ns, info.st_size))
        return tuple(parts)

    def _reuse_or_build(self, key: tuple[str, str], refresh: bool, sources: tuple[str, ...],
                        load: Callable[[], tuple[Any, str | None]], build: Callable[[Any], Entry]) -> Entry:
        """Còn trong `ttl_s` thì trả ngay; hết hạn mà dấu file (offline) hoặc băm dữ liệu vừa đọc trùng bản cũ thì gia hạn
        bản cũ (giữ cả diễn giải); khác thì phân tích lại. `load` trả (đầu vào, băm hoặc None khi không so được)."""
        with self._lock(key):
            e = self._entries.get(key)
            now = time.monotonic()
            if e is not None and not refresh and now - e.created < self.settings.ttl_s:
                return e
            stamp = self._stamp(sources)   # lấy trước khi đọc: file đổi giữa chừng thì lần sau thấy dấu khác
            if e is not None and not refresh and stamp is not None and stamp == e.stamp:
                e.created = now
                return e
            inputs, fp = load()
            if e is not None and not refresh and fp is not None and fp == e.fingerprint:
                e.created, e.stamp = now, stamp
                return e
            e = build(inputs)
            e.stamp, e.fingerprint = (stamp, fp) if fp is not None else (None, None)
            self._entries[key] = e
            return e

    def _uses_market(self, symbol: str, tf: str) -> bool:
        return tf == "1D" and not self.settings.no_market and self.cfg.market.enabled

    def _market_index(self, start: str) -> MarketIndex | None:
        """Chỉ số so sánh đã phân tích, dùng chung cho mọi mã; như `load_market` tự tải (cùng `load_index`, `analyze`).
        Lỗi -> None, `load_market` tự tải lại và xử lý lỗi như trước."""
        from wyckoff.market import benchmark_for
        from wyckoff.service import load_index

        try:
            with self._index_lock:
                bench = benchmark_for(self.cfg.data.exchange, self.cfg.market)
                idx = load_index(bench, self.cfg, start=start, cache_dir=self.settings.cache_dir)
                key = (start, frame_fingerprint(idx))
                if self._index is not None and self._index[0] == key:
                    return self._index[1]
                value: MarketIndex = (idx, analyze(idx, self.cfg), bench)
                self._index = (key, value)
                return value
        except Exception as exc:  # noqa: BLE001 - để load_market báo lỗi theo cách cũ
            logger.debug("Không chuẩn bị được chỉ số so sánh: %s", exc)
            return None

    def get(self, symbol: str, tf: str, refresh: bool = False) -> Entry:
        start = DEFAULT_START[tf]
        uses_market = self._uses_market(symbol, tf)
        sources = (symbol, self._benchmark()) if uses_market and symbol != DEMO_SYMBOL else (symbol,)

        def load() -> tuple[Any, str | None]:
            ohlcv = load_ohlcv(symbol, tf, self.cfg, start=start, cache_dir=self.settings.cache_dir)
            index = self._market_index(start) if uses_market and symbol != DEMO_SYMBOL else None
            return (ohlcv, index), frame_fingerprint(ohlcv, index[0] if index else None) + f"|{uses_market}"

        return self._reuse_or_build((symbol, tf), refresh, sources, load, lambda inp: self._build(symbol, tf, *inp))

    def _benchmark(self) -> str:
        from wyckoff.market import benchmark_for
        try:
            return benchmark_for(self.cfg.data.exchange, self.cfg.market)
        except ValueError:
            return ""

    def market(self, refresh: bool = False, tail: Callable[[str], list[dict[str, Any]]] | None = None) -> dict[str, Any]:
        """Số liệu trang thị trường. Khóa cache không trùng mã nào vì mã không chứa dấu gạch dưới. `tail`: nến ngày DNSE
        của các phiên đã đóng, nối khi cache/ chậm (`load_market_overview`)."""
        return self._cached(("_market", "1D"), refresh, lambda: self._build_market(refresh, tail)).view

    def _build_market(self, refresh: bool, tail: Callable[[str], list[dict[str, Any]]] | None = None) -> Entry:
        st = self.settings
        if st.no_market or not self.cfg.market.enabled:
            raise DataUnavailable("Dữ liệu chỉ số đang tắt trong cấu hình máy chủ.", status=404)
        view = load_market_overview(self.cfg, cache_dir=st.cache_dir, refresh=refresh, tail=tail)
        notices = []
        if view.get("extended_days"):
            days = view["extended_days"]
            span = f"{pd.Timestamp(days[0]):%d/%m}" + (f"–{pd.Timestamp(days[-1]):%d/%m/%Y}" if len(days) > 1 else f"/{pd.Timestamp(days[0]):%Y}")
            notices.append(f"Dữ liệu đồng bộ của máy chủ dừng ở phiên {pd.Timestamp(view['cache_as_of']):%d/%m/%Y}; "
                           f"phiên {span} lấy từ nến ngày DNSE để biểu đồ và xu hướng khớp với thanh chỉ số.")
        return Entry(time.monotonic(), {**view, "notices": notices}, {})

    def _build(self, symbol: str, tf: str, ohlcv: pd.DataFrame, prepared: MarketIndex | None) -> Entry:
        st = self.settings
        start = DEFAULT_START[tf]
        result = analyze_loaded(symbol, tf, ohlcv, self.cfg)
        notices: list[str] = []
        market = rs = None
        if tf != "1D":
            notices.append(f"Khung {TF_LABEL[tf].lower()}: ngưỡng detector được hiệu chỉnh cho khung ngày, kết quả chỉ để tham khảo.")
        elif not st.no_market and self.cfg.market.enabled:
            market, index, _ = load_market(result, symbol, self.cfg, start=start, cache_dir=st.cache_dir,
                                           demo=symbol == DEMO_SYMBOL, index=prepared)
            if market is None:
                notices.append("Không tải được dữ liệu chỉ số: bỏ qua bối cảnh thị trường.")
            else:   # chuỗi RS cho quy tắc RS yếu; chỉ số sau phiên cuối của mã bị bỏ
                try:
                    rs = relative_strength(result.df, index.loc[:result.df.index[-1]], self.cfg.market)
                except Exception as exc:  # noqa: BLE001 - thiếu RS chỉ làm quy tắc RS yếu báo chưa có dữ liệu
                    logger.warning("Không tính được RS của %s: %s", symbol, exc)
        if symbol == DEMO_SYMBOL:
            notices.append("Dữ liệu tổng hợp (DEMO), không phải giá thật.")
        elif self.cfg.data.offline:
            notices.append(f"Dữ liệu đồng bộ đến phiên {result.df.index[-1]:%d/%m/%Y}; máy chủ không tự cập nhật giá.")
        payload = build_payload(result, symbol, market)
        view = build_view(result, payload, symbol, tf, notices, rs)
        return Entry(time.monotonic(), view, payload, log=event_log(result),
                     ltsr=ltsr_view(result, symbol) if tf == "1D" else None, momentum=momentum_view(result, symbol, tf),
                     volume_marks=volume_marks_view(result, symbol, tf), box_exit=box_exit_view(result, view, symbol),
                     closes=[float(x) for x in result.df["close"]])

    def previous_view(self, symbol: str) -> dict[str, Any] | None:
        """View model tính đến phiên liền trước, để so sánh. Lỗi hoặc thiếu nến -> None (không so được)."""
        def load() -> tuple[Any, str | None]:
            try:
                ohlcv = load_ohlcv(symbol, "1D", self.cfg, start=DEFAULT_START["1D"], cache_dir=self.settings.cache_dir)
            except Exception as exc:  # noqa: BLE001 - thiếu phần so sánh không được làm hỏng cả danh mục
                return exc, None
            return ohlcv, frame_fingerprint(ohlcv)

        def build(ohlcv: Any) -> Entry:
            try:
                if isinstance(ohlcv, Exception):
                    raise ohlcv
                res = analyze(ohlcv.iloc[:-1], self.cfg)
                view = build_view(res, build_payload(res, symbol, None), symbol, "1D")
            except Exception as exc:  # noqa: BLE001 - thiếu phần so sánh không được làm hỏng cả danh mục
                logger.warning("Không so được %s với phiên trước: %s", symbol, exc)
                view = {}
            return Entry(time.monotonic(), view, {})
        e = self._reuse_or_build((symbol, "_previous"), False, (symbol,), load, build)
        if not e.view:   # lỗi không giữ dấu: lần sau (hết TTL) thử lại
            e.stamp = e.fingerprint = None
        return e.view or None

    @property
    def sma_periods(self) -> tuple[int, int]:
        return self.cfg.market.sma_fast, self.cfg.market.sma_slow

    def rule_catalog(self) -> list[dict[str, Any]]:
        ind = self.cfg.indicators
        return rule_catalog(self.sma_periods, (ind.ema_fast, ind.ema_slow))

    def forward_tester(self) -> ForwardTester:
        """Giả lập mua bán (#60): nến 1D từ 420 ngày trước ngày mua (đủ cho SMA tự chọn) tới phiên mới nhất trong cache.
        Dùng chung cho API và `scripts/send_alerts.py` (#64)."""
        def load(symbol: str, buy_date: str) -> list[dict[str, Any]]:
            start = (pd.Timestamp(buy_date) - pd.Timedelta(days=420)).strftime("%Y-%m-%d")
            df = load_ohlcv(symbol, "1D", self.cfg, start=start, cache_dir=self.settings.cache_dir)
            return bars_for(add_indicators(df, self.cfg.indicators))
        return ForwardTester(load, self.rule_catalog(), self.cfg.backtest.cost_pct, self.sma_periods)

    def holding_row(self, h: Holding, rules: list[Rule], rule_sets: list[RuleSet] | None = None) -> dict[str, Any]:
        catalog = self.rule_catalog()
        rule_sets = rule_sets or []
        try:
            return holding_row(h, self.get(h.symbol, "1D").view, self.previous_view(h.symbol), rules, catalog, self.sma_periods,
                               rule_sets)
        except DataUnavailable as exc:
            return error_row(h, str(exc), rules, catalog, rule_sets)

    def watch_row(self, w: Watch) -> dict[str, Any]:
        """Một dòng của danh sách theo dõi (#43), cùng nguồn phân tích với danh mục."""
        try:
            return watch_row(w, self.get(w.symbol, "1D").view, self.previous_view(w.symbol))
        except DataUnavailable as exc:
            return error_watch_row(w, str(exc))

    def portfolio(self, holdings: PortfolioStore) -> dict[str, Any]:
        """Toàn bộ danh mục, gồm trạng thái quy tắc bán. API và job cảnh báo cùng dùng hàm này."""
        notices = ["Dữ liệu đồng bộ theo lần gần nhất; máy chủ không tự cập nhật giá."] if self.cfg.data.offline else []
        rules = holdings.rules()
        sets = holdings.rule_sets()
        buys = holdings.buys()
        rows = [self.holding_row(h, rules.get(h.symbol, []), [s for s in sets if h.symbol in s.symbols]) for h in holdings.list()]
        for r in rows:   # lệnh mua thêm (#65), mới trước
            r["buys"] = [asdict(b) for b in buys.get(r["symbol"], [])]
        view = portfolio_view(rows, notices, self.rule_catalog())
        view["rule_sets"] = [{"id": s.id, "name": s.name, "count": len(s.rules)} for s in sets]   # cho nút Gắn bộ quy tắc
        return view

    def explanation(self, symbol: str, tf: str, *, blocked: Callable[[], str | None] | None = None,
                    record: Callable[[ExplainResult], None] | None = None) -> dict[str, Any]:
        """Diễn giải dùng chung cho mọi người (giữ trong bộ nhớ theo mã và khung).

        `blocked()` trả lý do thì không gọi LLM (trần chi phí, #41); `record` nhận kết quả để ghi token và chi phí.
        """
        e = self.get(symbol, tf)
        if e.explanation is None:
            reason_blocked = blocked() if blocked else None
            client, reason = (None, reason_blocked) if reason_blocked else self.client()
            res = explain(e.payload, client, cache_dir=Path(self.settings.out_dir) / "llm_cache", no_llm_reason=reason)
            if record:
                record(res)
            e.explanation = {"source": res.source, "model": res.model, "attempts": res.attempts,
                             "errors": res.errors if res.source == "template" else [], **res.explanation}
        return e.explanation


ScanRunner = tuple[list[str], Callable[[str], dict[str, Any]], Callable[[str], None] | None]


def scan_runner(settings: Settings, cfg: Config, *, update_prices: bool = True,
                symbols: list[str] | None = None, tally: StageTally | None = None) -> Callable[[ScanProgress], ScanRunner]:
    """Chuẩn bị một lượt quét: danh sách mã (mặc định mọi cổ phiếu trong cache), hàm cập nhật giá, hàm phân tích.
    Máy chủ chạy offline thì không tải giá. Chỉ số so sánh được cập nhật và phân tích một lần cho cả lượt.
    `tally`: gom nhật ký giai đoạn của từng mã cho lịch sử tỷ lệ giai đoạn (wyckoff/stage_breadth.py)."""
    def make(progress: ScanProgress) -> ScanRunner:
        progress.engine = engine_id(cfg)
        if tally is not None:
            tally.clear()
        online = update_prices and not cfg.data.offline

        def on_wait(attempt: int, wait_s: float, exc: Exception) -> None:
            progress.waiting = f"Nguồn dữ liệu báo hết hạn mức theo phút, chờ {wait_s:.0f} giây (lần {attempt})"

        universe = symbols or [s for s in cached_symbols(settings.cache_dir) if not is_index(s, cfg)]
        offline_cfg = replace(cfg, data=replace(cfg.data, offline=True))
        start = DEFAULT_START["1D"]
        index = None
        if not settings.no_market and cfg.market.enabled:
            from wyckoff.market import benchmark_for

            if online:
                try:
                    update_symbol(benchmark_for(cfg.data.exchange, cfg.market), cfg, cache_dir=settings.cache_dir, on_wait=on_wait)
                except Exception as exc:  # noqa: BLE001 - vẫn quét được với dữ liệu chỉ số đang có
                    logger.warning("Không cập nhật được chỉ số: %s", exc)
            try:
                index = prepare_index(offline_cfg, start=start, cache_dir=settings.cache_dir)
            except Exception as exc:  # noqa: BLE001 - thiếu chỉ số chỉ làm mất cột RS
                logger.warning("Không tải được chỉ số so sánh: %s", exc)
        sma_periods = (cfg.market.sma_fast, cfg.market.sma_slow)

        def analyze_one(symbol: str) -> dict[str, Any]:
            result = run_analysis(symbol, "1D", offline_cfg, start=start, cache_dir=settings.cache_dir)
            market = None
            if index is not None:
                market, _, _ = load_market(result, symbol, offline_cfg, start=start, index=index)
            payload = build_payload(result, symbol, market)
            row = scan_row(build_view(result, payload, symbol, "1D"), market, sma_periods)
            try:
                row.update(scan_fields(run_ltsr(result, load_ltsr_config())))
            except Exception:   # noqa: BLE001 - thiếu mẫu hình LTSR của một mã, dòng quét của mã đó vẫn giữ
                logger.exception("Không tính được mẫu hình LTSR của %s", symbol)
            if tally is not None:
                try:
                    tally.add(symbol, result)
                except Exception:   # noqa: BLE001 - lịch sử tỷ lệ thiếu một mã, dòng quét của mã đó vẫn giữ
                    logger.exception("Không gom được nhật ký giai đoạn của %s", symbol)
            return row

        def update(symbol: str) -> None:
            update_symbol(symbol, cfg, cache_dir=settings.cache_dir, on_wait=on_wait)

        return universe, analyze_one, update if online else None
    return make


def default_client_factory(settings: Settings) -> Callable[[], tuple[LLMClient | None, str]]:
    def make() -> tuple[LLMClient | None, str]:
        if settings.no_llm:
            return None, "tắt LLM (WYCKOFF_NO_LLM)"
        try:
            return AnthropicClient(model=settings.model), ""
        except LLMError as exc:
            logger.warning("Không dùng được LLM: %s", exc)
            return None, str(exc)
    return make
