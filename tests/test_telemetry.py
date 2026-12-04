"""Giám sát Application Insights (wyckoff/telemetry.py): nhóm route, lấy mẫu, làm sạch dữ liệu trước khi gửi.

Không gọi mạng: span đi vào InMemorySpanExporter thay cho exporter của Azure.
"""
from __future__ import annotations

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from wyckoff import telemetry

pytest.importorskip("opentelemetry.sdk")
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor  # noqa: E402
from opentelemetry.sdk.trace import TracerProvider  # noqa: E402
from opentelemetry.sdk.trace.export import SimpleSpanProcessor  # noqa: E402
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter  # noqa: E402


@pytest.mark.parametrize("path, group", [
    ("/api/courses/wyckoff/1-1", "learning"),
    ("/api/journey", "learning"),
    ("/api/paper/orders", "paper"),
    ("/api/realtime/{symbol}/depth", "paper"),
    ("/api/portfolio/{symbol}/close", "portfolio"),
    ("/api/watchlist", "portfolio"),
    ("/api/contests/{code}/join", "contest"),
    ("/api/admin/contests", "contest"),
    ("/api/share/{token}", "contest"),
    ("/api/admin", "other"),
    ("/api/papers", "other"),           # tiền tố phải trọn đoạn đường dẫn
])
def test_nhom_route(path, group):
    assert telemetry.api_group(path) == group


def test_route_goi_lap_dung_ty_le_thap():
    for path in ("/api/realtime/{symbol}/depth", "/api/realtime/{symbol}", "/api/paper/board",
                 "/api/market/indices-intraday", "/api/notifications/summary",
                 "/api/contests/{code}/ceremony/presence", "/api/courses/{course_id}/{lesson_id}/video.mp4"):
        assert telemetry.sample_ratio(path, 0.2, 0.01) == 0.01, path
    for path in ("/api/paper/orders", "/api/paper/board/x", "/api/notifications", "/api/market"):
        assert telemetry.sample_ratio(path, 0.2, 0.01) == 0.2, path


def test_lay_mau_tat_dinh_va_dung_ty_le():
    import random
    rnd = random.Random(1)
    ids = [rnd.getrandbits(128) for _ in range(20000)]
    kept = sum(telemetry.keep_trace(t, 0.2) for t in ids)
    assert 0.18 * len(ids) < kept < 0.22 * len(ids)
    assert all(telemetry.keep_trace(t, 0.2) == telemetry.keep_trace(t, 0.2) for t in ids[:100])
    assert not any(telemetry.keep_trace(t, 0.0) for t in ids[:100])
    assert all(telemetry.keep_trace(t, 1.0) for t in ids[:100])


@pytest.mark.parametrize("attrs, status_error, failed", [
    ({"http.response.status_code": 500}, False, True),
    ({"http.status_code": 503}, False, True),
    ({"http.response.status_code": 429}, False, True),
    ({"http.response.status_code": 401}, False, False),       # chưa đăng nhập: luồng thường
    ({"http.response.status_code": 403}, False, False),       # plan_required, consent_required
    ({"http.response.status_code": 200}, False, False),
    ({}, True, True),
])
def test_loi_can_giu_het(attrs, status_error, failed):
    assert telemetry.is_failure(attrs, status_error) is failed


def test_id_an_danh_can_khoa_va_on_dinh():
    key = telemetry.derive_key("k" * 32)
    a = telemetry.anon_id("nguoi@vidu.vn", key)
    assert a == telemetry.anon_id("nguoi@vidu.vn", key) and len(a) == 16
    assert a != telemetry.anon_id("khac@vidu.vn", key)
    assert "nguoi" not in a
    assert telemetry.anon_id("nguoi@vidu.vn", telemetry.derive_key("x" * 32)) != a
    assert telemetry.derive_key(None) is None
    assert telemetry.anon_id("nguoi@vidu.vn", b"") is None


def test_khong_co_connection_string_thi_tat():
    app = FastAPI()
    assert telemetry.setup(app, {}) is False
    assert telemetry.setup(app, {telemetry.CONNECTION_ENV: "  "}) is False
    assert not telemetry.enabled()
    telemetry.set_user("ai@vidu.vn")          # tắt thì không làm gì, không lỗi
    telemetry.track_event("lesson_completed", "ai@vidu.vn")


def _app(default: float, poll: float):
    exporter = InMemorySpanExporter()
    export_filter, _ = telemetry._make_filter_classes()
    provider = TracerProvider()
    provider.add_span_processor(export_filter(SimpleSpanProcessor(exporter), default, poll))
    app = FastAPI()

    @app.middleware("http")
    async def login(request, call_next):
        telemetry.set_user("nguoi@vidu.vn")
        return await call_next(request)

    @app.get("/api/portfolio/{symbol}/close")
    def close(symbol: str):
        return {"ok": symbol}

    @app.get("/api/paper/board")
    def board():
        return {}

    @app.get("/api/contests/{code}")
    def contest(code: str):
        raise HTTPException(503, "bảo trì")

    @app.get("/api/courses/{course_id}")
    def boom(course_id: str):
        raise RuntimeError("lỗi có sk-ant-abcdefghijklmnop12345 trong thông báo")

    FastAPIInstrumentor.instrument_app(app, tracer_provider=provider, excluded_urls=telemetry.EXCLUDED_URLS,
                                       exclude_spans=["receive", "send"])
    return TestClient(app, raise_server_exceptions=False), exporter


@pytest.fixture
def on(monkeypatch):
    monkeypatch.setitem(telemetry._state, "enabled", True)
    monkeypatch.setitem(telemetry._state, "key", telemetry.derive_key("k" * 32))


def test_request_gui_len_da_bo_ip_query_va_ma(on):
    client, exporter = _app(default=1.0, poll=0.0)
    assert client.get("/api/portfolio/HPG/close?ghi-chu=bi-mat", headers={"user-agent": "Trinh duyet"}).status_code == 200
    (span,) = exporter.get_finished_spans()
    attrs = dict(span.attributes)
    assert attrs[telemetry.GROUP_ATTR] == "portfolio"
    assert attrs["url.path"] == "/api/portfolio/{symbol}/close"
    assert attrs[telemetry.SAMPLE_RATE_ATTR] == 100.0
    assert attrs["enduser.id"] == telemetry.anon_id("nguoi@vidu.vn")
    assert attrs["enduser.pseudo.id"] == attrs["enduser.id"]
    blob = repr(attrs) + span.name
    for secret in ("HPG", "bi-mat", "testclient", "Trinh duyet", "nguoi@vidu.vn"):
        assert secret not in blob, secret
    for key in telemetry.DROP_ATTRS:
        assert key not in attrs


def test_request_thanh_cong_lay_mau_loi_giu_het(on):
    client, exporter = _app(default=0.0, poll=0.0)
    client.get("/api/portfolio/HPG/close")
    client.get("/api/paper/board")
    assert exporter.get_finished_spans() == ()

    assert client.get("/api/contests/MUA1").status_code == 503
    assert client.get("/api/courses/wyckoff").status_code == 500
    spans = {s.attributes[telemetry.GROUP_ATTR]: s for s in exporter.get_finished_spans()}
    assert set(spans) == {"contest", "learning"}
    assert all(s.attributes[telemetry.SAMPLE_RATE_ATTR] == 100.0 for s in spans.values())
    assert spans["contest"].attributes["url.path"] == "/api/contests/{code}"
    assert "MUA1" not in repr(dict(spans["contest"].attributes)) + spans["contest"].name
    # exception vẫn gửi để biết lỗi gì, nhưng khóa trong thông báo bị che
    (event,) = [e for e in spans["learning"].events if e.name == "exception"]
    assert "sk-ant-abcdefghijklmnop12345" not in repr(dict(event.attributes))
    assert "RuntimeError" in event.attributes["exception.type"]


def test_route_goi_lap_theo_ty_le_rieng(on):
    client, exporter = _app(default=0.0, poll=1.0)
    client.get("/api/paper/board")
    client.get("/api/portfolio/HPG/close")
    (span,) = exporter.get_finished_spans()
    assert span.attributes["url.path"] == "/api/paper/board"
    assert span.attributes[telemetry.SAMPLE_RATE_ATTR] == 100.0


def test_duong_la_khong_lo_duong_dan_that(on):
    client, exporter = _app(default=1.0, poll=1.0)
    client.get("/api/khong-co/HPG-bi-mat")
    for span in exporter.get_finished_spans():
        assert "HPG" not in repr(dict(span.attributes)) + span.name


def test_su_kien_co_ten_va_id_an_danh(on, caplog):
    import logging
    with caplog.at_level(logging.INFO, logger=telemetry.EVENT_LOGGER):
        telemetry.track_event("lesson_completed", "nguoi@vidu.vn", lesson_id="1-1")
    (record,) = [r for r in caplog.records if r.name == telemetry.EVENT_LOGGER]
    assert getattr(record, telemetry.EVENT_NAME_ATTR) == "lesson_completed"
    assert getattr(record, "enduser.id") == telemetry.anon_id("nguoi@vidu.vn")
    assert record.lesson_id == "1-1"


def test_log_gui_azure_chi_canh_bao_va_su_kien():
    import logging
    f = telemetry._AzureLogFilter()
    rec = lambda name, level: logging.LogRecord(name, level, __file__, 1, "x", None, None)  # noqa: E731
    assert f.filter(rec("wyckoff.web.app", logging.WARNING))
    assert not f.filter(rec("wyckoff.web.app", logging.INFO))
    assert f.filter(rec(telemetry.EVENT_LOGGER, logging.INFO))


def test_cau_hinh_trinh_duyet_chi_khi_bat(monkeypatch):
    assert telemetry.browser_config("ai@vidu.vn") == {}       # chưa bật: giao diện không nạp SDK
    conn = "InstrumentationKey=00000000-0000-0000-0000-000000000000;IngestionEndpoint=https://x/"
    monkeypatch.setitem(telemetry._state, "enabled", True)
    monkeypatch.setitem(telemetry._state, "conn", conn)
    monkeypatch.setitem(telemetry._state, "key", telemetry.derive_key("k" * 32))
    cfg = telemetry.browser_config("ai@vidu.vn")
    assert cfg == {"connection_string": conn, "user": telemetry.anon_id("ai@vidu.vn")}
    assert "ai" not in cfg["user"]
    assert telemetry.browser_config(None) == {"connection_string": conn, "user": None}
