"""Giám sát bằng Azure Application Insights (lộ trình ra mắt 1.4, docs/monitoring.md).

Chỉ bật khi có `APPLICATIONINSIGHTS_CONNECTION_STRING` (Key Vault -> /run/secrets trên VM). Không có thì mọi hàm ở đây
không làm gì và không nạp thư viện OpenTelemetry, nên máy phát triển và test không tốn RAM hay gọi mạng.

Pipeline:

- `configure_azure_monitor` của distro lo Live Metrics, bộ đếm hiệu năng, log và metric; phần tracing tự dựng ở đây
  để lọc trước khi gửi (distro không cho gắn bộ lấy mẫu riêng).
- Mọi span được ghi (Live Metrics và metric chuẩn đếm đủ), `ExportFilter` quyết định span nào gửi lên:
  request lỗi (5xx, 429, có exception) gửi hết; request thành công lấy mẫu theo nhóm route (`sample_ratio`), route
  gọi lặp vài giây một lần chỉ giữ `POLL_RATIO`. Span con (gọi ra ngoài) chỉ gửi khi lỗi.
- Trước khi gửi, bỏ IP, user agent, query string; đường dẫn thay bằng mẫu route (`/api/portfolio/{symbol}`), nên mã cổ
  phiếu, mã giải hay token trong đường dẫn không ra khỏi server. Người dùng chỉ có ID băm HMAC (`anon_id`).
- Mỗi request có nhóm `mamola.api_group`: learning, paper, portfolio, contest, other (`api_group`).
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import urllib.request
from collections.abc import Callable, Mapping
from datetime import datetime, timedelta, timezone
from typing import Any

from wyckoff.logredact import redact

CONNECTION_ENV = "APPLICATIONINSIGHTS_CONNECTION_STRING"
GROUP_ATTR = "mamola.api_group"
SAMPLE_RATE_ATTR = "_MS.sampleRate"        # Application Insights nhân số đếm theo tỷ lệ này (100 = không lấy mẫu)
EVENT_NAME_ATTR = "microsoft.custom_event.name"
EVENT_LOGGER = "wyckoff.events"
CLOUD_ROLE = "mamola-api"
JOB_ROLE = "mamola-job"                     # sự kiện gửi thẳng từ script, job (không qua pipeline OpenTelemetry)
VN_TZ = timezone(timedelta(hours=7))
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")

# Tỷ lệ gửi request thành công; đổi được bằng biến môi trường (docs/monitoring.md#lấy-mẫu)
DEFAULT_RATIO = 0.2
POLL_RATIO = 0.01

# Nhóm route theo tiền tố đường dẫn, xét theo thứ tự (tiền tố dài trước)
GROUPS: tuple[tuple[str, str], ...] = (
    ("/api/admin/contests", "contest"),
    ("/api/contests", "contest"),
    ("/api/share", "contest"),
    ("/api/courses", "learning"),
    ("/api/journey", "learning"),
    ("/api/paper", "paper"),
    ("/api/realtime", "paper"),
    ("/api/market", "paper"),
    ("/api/quote", "paper"),
    ("/api/trial", "paper"),
    ("/api/stocks", "paper"),
    ("/api/portfolio", "portfolio"),
    ("/api/watchlist", "portfolio"),
    ("/api/forward-test", "portfolio"),
    ("/api/broker", "portfolio"),
    ("/api/orders", "portfolio"),
    ("/api/rules", "portfolio"),
    ("/api/rule-sets", "portfolio"),
)

# Route giao diện gọi lặp (Bước giá 2 giây, nến realtime 3 giây, Bảng giá, thẻ chỉ số, chuông, trang Hôm nay, người có mặt ở lễ)
POLLING = re.compile(
    r"^/api/(realtime(/|$)|paper/board$|market/indices-intraday$|notifications/summary$|today$"
    r"|contests/[^/]+/ceremony/presence$|courses/[^/]+/[^/]+/video\.(mp4|vtt)$)")

# Docker gọi /api/health vài giây một lần: không ghi span
EXCLUDED_URLS = "/api/health"

# Thuộc tính có dữ liệu định danh hoặc đường dẫn thật: bỏ trước khi gửi
DROP_ATTRS = frozenset({
    "url.full", "http.url", "url.query", "http.target", "client.address", "http.client_ip", "net.peer.ip",
    "net.sock.peer.addr", "net.sock.peer.port", "network.peer.address", "network.peer.port", "user_agent.original",
    "http.user_agent", "net.peer.port", "client.port",
})

_state: dict[str, Any] = {"enabled": False, "key": None, "conn": None, "active": {}}
logger = logging.getLogger(__name__)


def api_group(path: str) -> str:
    for prefix, group in GROUPS:
        if path == prefix or path.startswith(prefix + "/"):
            return group
    return "other"


def _ratio_env(name: str, default: float) -> float:
    try:
        value = float(os.environ.get(name) or default)
    except ValueError:
        return default
    return min(max(value, 0.0), 1.0)


def sample_ratio(path: str, default: float = DEFAULT_RATIO, poll: float = POLL_RATIO) -> float:
    return poll if POLLING.match(path) else default


def keep_trace(trace_id: int, ratio: float) -> bool:
    """Tất định theo trace id: cùng một request luôn cùng quyết định; 64 bit thấp chia đều trong [0, 1)."""
    return (trace_id & 0xFFFFFFFFFFFFFFFF) < ratio * 2 ** 64


def _status_code(attrs: Mapping[str, Any]) -> int | None:
    code = attrs.get("http.response.status_code", attrs.get("http.status_code"))
    try:
        return int(code) if code is not None else None
    except (TypeError, ValueError):
        return None


def is_failure(attrs: Mapping[str, Any], status_error: bool, events: Any = ()) -> bool:
    """Lỗi cần giữ hết: 5xx, 429 (chạm giới hạn tần suất), span báo lỗi hoặc có exception. 4xx khác là luồng thường
    (401 chưa đăng nhập, 403 plan_required / consent_required) nên lấy mẫu như request thành công."""
    code = _status_code(attrs)
    if code is not None and (code >= 500 or code == 429):
        return True
    return status_error or any(getattr(e, "name", "") == "exception" for e in events)


def anon_id(login: str | None, key: bytes | None = None) -> str | None:
    """ID ẩn danh ổn định của người dùng: HMAC-SHA256 với khóa suy từ WYCKOFF_DATA_KEY, 16 ký tự hex.

    Không có khóa thì không gắn ID (trả None) thay vì băm không khóa: login là email, băm trần đoán ngược được."""
    key = key if key is not None else _state["key"]
    if not login or not key:
        return None
    return hmac.new(key, login.encode("utf-8"), hashlib.sha256).hexdigest()[:16]


def derive_key(data_key: str | None) -> bytes | None:
    if not data_key:
        return None
    return hmac.new(data_key.encode("utf-8"), b"mamola-telemetry-v1", hashlib.sha256).digest()


def enabled() -> bool:
    return bool(_state["enabled"])


def browser_config(login: str | None) -> dict[str, str | None]:
    """Cấu hình cho SDK trình duyệt (GET /api/telemetry): connection string và ID ẩn danh của người đang dùng.

    Connection string không phải bí mật (SDK trình duyệt nào cũng lộ nó), chỉ cho phép ghi vào Application Insights.
    Chưa bật thì trả dict rỗng: giao diện không nạp SDK."""
    if not _state["enabled"] or not _state["conn"]:
        return {}
    return {"connection_string": _state["conn"], "user": anon_id(login)}


def set_user(login: str | None) -> None:
    """Gắn ID ẩn danh vào span request hiện tại (middleware gọi sau khi biết tài khoản)."""
    if not _state["enabled"] or not login:
        return
    uid = anon_id(login)
    if uid is None:
        return
    from opentelemetry import trace
    span = trace.get_current_span()
    if span.is_recording():
        span.set_attribute("enduser.id", uid)            # user_AuthenticatedId
        span.set_attribute("enduser.pseudo.id", uid)     # user_Id: metric users/count của Application Insights


def track_event(name: str, login: str | None = None, **props: str | int | float | bool) -> None:
    """Sự kiện nghiệp vụ vào bảng customEvents, không lấy mẫu. Chỉ số đếm và nhãn: không mã cổ phiếu, giá, số lượng,
    chiều mua bán (dữ liệu riêng của người dùng, CLAUDE.md bất biến 4); số (chi phí, thời gian) nằm trong
    customDimensions, đọc bằng `todouble()`.

    Trong API (đã `setup`): đi qua logger `wyckoff.events`, gửi theo lô. Trong script, job (có connection string trong
    môi trường nhưng không dựng pipeline): gửi thẳng một bản ghi bằng HTTP (`send_direct`). Không có thì không làm gì."""
    if _state["enabled"]:
        extra: dict[str, Any] = {EVENT_NAME_ATTR: name, **props}
        uid = anon_id(login)
        if uid:
            extra["enduser.id"] = uid
            extra["enduser.pseudo.id"] = uid
        logging.getLogger(EVENT_LOGGER).info(name, extra=extra)
        return
    conn = (os.environ.get(CONNECTION_ENV) or "").strip()
    if conn:
        key = _state["key"] or derive_key(os.environ.get("WYCKOFF_DATA_KEY"))
        send_direct(conn, name, props, user=anon_id(login, key or b""))


def mark_active(login: str | None, kind: str, now: datetime | None = None) -> None:
    """Sự kiện `user_active` mỗi người dùng một lần mỗi ngày (giờ Việt Nam), cho cohort D1, D7, D30. Middleware gọi
    sau khi biết tài khoản; nhớ trong RAM nên khởi động lại tiến trình có thể gửi thêm một lần trong ngày (KQL đếm
    theo ngày nên không sai)."""
    if not _state["enabled"] or not login:
        return
    day = (now or datetime.now(VN_TZ)).astimezone(VN_TZ).date().isoformat()
    seen: dict[str, str] = _state["active"]
    if seen.get(login) == day:
        return
    if len(seen) > 50_000:      # ngày mới hoặc quá nhiều khóa: làm lại từ đầu
        seen.clear()
    seen[login] = day
    track_event("user_active", login, kind=kind)


def mask_emails(text: str) -> str:
    """Che địa chỉ email trong log gửi lên Azure: `a***@vidu.vn`."""
    return EMAIL_RE.sub(lambda m: m.group(0)[0] + "***@" + m.group(0).split("@", 1)[1], text)


def parse_connection(conn: str) -> dict[str, str]:
    """`InstrumentationKey=...;IngestionEndpoint=https://...` -> {"instrumentationkey": ..., "ingestionendpoint": ...}."""
    out: dict[str, str] = {}
    for part in conn.split(";"):
        if "=" in part:
            k, v = part.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


def event_envelope(ikey: str, name: str, props: Mapping[str, Any], *, user: str | None = None, role: str = JOB_ROLE,
                   now: datetime | None = None) -> dict[str, Any]:
    """Bản ghi EventData theo định dạng ingestion của Application Insights (v2.1/track)."""
    when = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    tags = {"ai.cloud.role": role, "ai.internal.sdkVersion": "mamola-direct:1"}
    if user:
        tags["ai.user.id"] = user
        tags["ai.user.authUserId"] = user
    return {"name": "Microsoft.ApplicationInsights.Event", "time": when.isoformat().replace("+00:00", "Z"), "iKey": ikey,
            "tags": tags, "data": {"baseType": "EventData", "baseData": {
                "ver": 2, "name": name, "properties": {k: str(v) for k, v in props.items()}}}}


def send_direct(conn: str, name: str, props: Mapping[str, Any], *, user: str | None = None, role: str = JOB_ROLE,
                timeout: float = 5.0, opener: Callable[..., Any] | None = None) -> bool:
    """Gửi ngay một sự kiện bằng HTTP, không cần OpenTelemetry (script trong container, `scripts/job_heartbeat.py` trên
    VM chỉ có thư viện chuẩn). Lỗi mạng chỉ trả False: giám sát không được làm hỏng job."""
    cfg = parse_connection(conn)
    ikey = cfg.get("instrumentationkey")
    endpoint = cfg.get("ingestionendpoint") or "https://dc.services.visualstudio.com/"
    if not ikey:
        return False
    body = json.dumps([event_envelope(ikey, name, props, user=user, role=role)]).encode("utf-8")
    req = urllib.request.Request(endpoint.rstrip("/") + "/v2.1/track", data=body, method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with (opener or urllib.request.urlopen)(req, timeout=timeout) as resp:
            return 200 <= getattr(resp, "status", 200) < 300
    except Exception:   # noqa: BLE001 - mọi lỗi mạng, DNS, timeout
        return False


def _make_filter_classes() -> tuple[type, type]:
    """Tạo lớp lọc khi bật (cần opentelemetry-sdk); test gọi trực tiếp."""
    from opentelemetry.sdk.trace import ReadableSpan, SpanProcessor
    from opentelemetry.trace import SpanContext, SpanKind, StatusCode, TraceFlags

    class ExportFilter(SpanProcessor):
        """Bọc processor gửi đi (BatchSpanProcessor): gắn nhóm lúc bắt đầu, lọc và làm sạch lúc kết thúc."""

        def __init__(self, inner: Any, default: float, poll: float) -> None:
            self.inner, self.default, self.poll = inner, default, poll

        def on_start(self, span: Any, parent_context: Any = None) -> None:
            if span.kind == SpanKind.SERVER:
                attrs = span.attributes or {}
                path = str(attrs.get("http.route") or attrs.get("url.path") or attrs.get("http.target") or "")
                span.set_attribute(GROUP_ATTR, api_group(path))

        def decide(self, span: Any) -> float | None:
            """Tỷ lệ mẫu (phần trăm) khi gửi, None khi bỏ."""
            attrs = span.attributes or {}
            failed = is_failure(attrs, span.status.status_code == StatusCode.ERROR, span.events)
            if failed:
                return 100.0
            if span.kind != SpanKind.SERVER:
                return None
            path = str(attrs.get("http.route") or attrs.get("url.path") or "")
            ratio = sample_ratio(path, self.default, self.poll)
            if ratio <= 0 or not keep_trace(span.context.trace_id, ratio):
                return None
            return round(ratio * 100, 4)

        def on_end(self, span: Any) -> None:
            rate = self.decide(span)
            if rate is not None:
                self.inner.on_end(sanitize(span, rate))

        def shutdown(self) -> None:
            self.inner.shutdown()

        def force_flush(self, timeout_millis: int = 30000) -> bool:
            return bool(self.inner.force_flush(timeout_millis))

    def sanitize(span: Any, rate: float) -> Any:
        attrs = {k: v for k, v in (span.attributes or {}).items() if k not in DROP_ATTRS}
        route = attrs.get("http.route")
        name = span.name
        if span.kind == SpanKind.SERVER:
            attrs["url.path"] = route or "(khong-khop-route)"
            if not route:                         # 404 đường lạ: tên span có thể chứa đường dẫn thật
                name = str(attrs.get("http.request.method") or attrs.get("http.method") or "HTTP")
        attrs[SAMPLE_RATE_ATTR] = rate
        events = [_clean_event(e) for e in span.events]
        ctx = span.context
        context = SpanContext(ctx.trace_id, ctx.span_id, ctx.is_remote, TraceFlags(TraceFlags.SAMPLED), ctx.trace_state)
        return ReadableSpan(name=name, context=context, parent=span.parent, resource=span.resource, attributes=attrs,
                            events=events, links=span.links, kind=span.kind, status=span.status,
                            start_time=span.start_time, end_time=span.end_time,
                            instrumentation_scope=span.instrumentation_scope)

    def _clean_event(event: Any) -> Any:
        if event.name != "exception" or not event.attributes:
            return event
        from opentelemetry.sdk.trace import Event
        attrs = {k: redact(v) if isinstance(v, str) else v for k, v in event.attributes.items()}
        return Event(event.name, attrs, event.timestamp)

    ExportFilter.sanitize = staticmethod(sanitize)    # type: ignore[attr-defined]
    return ExportFilter, ReadableSpan


class _AzureLogFilter(logging.Filter):
    """Log gửi lên Azure: cảnh báo, lỗi của `wyckoff.*` và sự kiện nghiệp vụ; bỏ INFO thường (serve.py đặt INFO)."""

    def filter(self, record: logging.LogRecord) -> bool | logging.LogRecord:
        if record.name == EVENT_LOGGER:
            return True
        if record.levelno < logging.WARNING:
            return False
        # Bản sao chỉ cho Azure (Python 3.12: filter của handler trả bản ghi thay thế): che khóa và email, log Docker giữ nguyên
        copy = logging.makeLogRecord(record.__dict__)
        copy.msg, copy.args = mask_emails(redact(record.getMessage())), None
        return copy


def setup(app: Any, environ: Mapping[str, str] | None = None) -> bool:
    """Bật giám sát cho app FastAPI. Trả False (không làm gì) khi thiếu connection string hoặc thiếu thư viện."""
    env = os.environ if environ is None else environ
    conn = (env.get(CONNECTION_ENV) or "").strip()
    if not conn:
        return False
    if _state["enabled"]:                     # đã dựng pipeline trong tiến trình này: chỉ gắn thêm app
        _instrument(app)
        return True
    try:
        from azure.monitor.opentelemetry import configure_azure_monitor
        from azure.monitor.opentelemetry.exporter import AzureMonitorTraceExporter
        from opentelemetry import trace
        from opentelemetry.instrumentation.logging.handler import LoggingHandler
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor
    except ImportError as exc:
        logger.warning("Có %s nhưng thiếu thư viện Azure Monitor (%s): không bật giám sát", CONNECTION_ENV, exc)
        return False

    default = _ratio_env("WYCKOFF_TELEMETRY_SAMPLE", DEFAULT_RATIO)
    poll = _ratio_env("WYCKOFF_TELEMETRY_POLL_SAMPLE", POLL_RATIO)
    resource = Resource.create({"service.name": CLOUD_ROLE, "service.namespace": "mamola"})
    provider = TracerProvider(resource=resource)
    try:   # Live Metrics đếm request từ span; lớp này nội bộ trong exporter nên thiếu thì bỏ qua
        from azure.monitor.opentelemetry.exporter._quickpulse._processor import _QuickpulseSpanProcessor
        provider.add_span_processor(_QuickpulseSpanProcessor())
    except ImportError:
        logger.warning("Không có bộ đếm span của Live Metrics: Live Metrics chỉ có CPU, RAM")
    export_filter, _ = _make_filter_classes()
    exporter = AzureMonitorTraceExporter(connection_string=conn, disable_offline_storage=True)
    provider.add_span_processor(export_filter(BatchSpanProcessor(exporter), default, poll))
    trace.set_tracer_provider(provider)

    off = {"enabled": False}
    # Distro 1.8 bỏ qua tham số disable_tracing, chỉ đọc biến này: thiếu thì nó dựng TracerProvider thứ hai không lọc
    os.environ["OTEL_TRACES_EXPORTER"] = "none"
    configure_azure_monitor(
        connection_string=conn, resource=resource, disable_tracing=True, logger_name="wyckoff",
        enable_live_metrics=True, disable_offline_storage=True,
        instrumentation_options={"azure_sdk": off, "django": off, "flask": off, "fastapi": off, "psycopg2": off,
                                 "urllib": off})
    for handler in logging.getLogger("wyckoff").handlers:
        if isinstance(handler, LoggingHandler):
            handler.addFilter(_AzureLogFilter())
    logging.getLogger(EVENT_LOGGER).setLevel(logging.INFO)
    # serve.py đặt INFO cho root: thư viện Azure ghi mỗi lần gửi kèm header HTTP vào log Docker, chỉ giữ cảnh báo
    logging.getLogger("azure").setLevel(logging.WARNING)

    _state["key"] = derive_key(env.get("WYCKOFF_DATA_KEY"))
    _state["conn"] = conn
    _state["enabled"] = True
    _instrument(app)
    logger.info("Bật Application Insights: mẫu %.0f%%, route gọi lặp %.0f%%", default * 100, poll * 100)
    return True


def _instrument(app: Any) -> None:
    from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
    FastAPIInstrumentor.instrument_app(app, excluded_urls=EXCLUDED_URLS, exclude_spans=["receive", "send"])
