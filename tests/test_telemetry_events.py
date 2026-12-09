"""Sự kiện nghiệp vụ cho phễu kích hoạt, cohort, chi phí (docs/monitoring.md#sự-kiện-nghiệp-vụ) và heartbeat job
(`scripts/job_heartbeat.py`). Không gọi mạng: gửi thẳng dùng opener giả, sự kiện trong app ghi vào danh sách."""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timedelta, timezone

import pytest

from scripts import job_heartbeat as hb
from tests.test_accounts import make, new_user
from tests.test_paper_api import NOW, demo_ref
from wyckoff import telemetry

CONN = "InstrumentationKey=11111111-2222-3333-4444-555555555555;IngestionEndpoint=https://vidu.in.applicationinsights.azure.com/"


class Opener:
    """urlopen giả: giữ request đã gửi."""

    def __init__(self, status: int = 200, fail: bool = False) -> None:
        self.requests: list = []
        self.status, self.fail = status, fail

    def __call__(self, req, timeout=None):
        if self.fail:
            raise OSError("mạng lỗi")
        self.requests.append(req)
        status = self.status

        class Resp:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

        r = Resp()
        r.status = status
        return r


@pytest.fixture
def events(monkeypatch):
    """Bật telemetry giả: mọi track_event ghi vào danh sách (tên, ID ẩn danh, thuộc tính)."""
    got: list[tuple[str, str | None, dict]] = []
    monkeypatch.setitem(telemetry._state, "enabled", True)
    monkeypatch.setitem(telemetry._state, "key", telemetry.derive_key("k" * 32))
    monkeypatch.setitem(telemetry._state, "active", {})
    monkeypatch.setattr(telemetry, "track_event", lambda name, login=None, **p: got.append((name, login, p)))
    return got


# ------------------------------------------------------------------ gửi thẳng (script, job)

def test_gui_thang_dung_dinh_dang_ingestion():
    op = Opener()
    assert telemetry.send_direct(CONN, "job_run", {"job": "scan", "duration_s": 12.5}, user="abc", opener=op)
    req = op.requests[0]
    assert req.full_url == "https://vidu.in.applicationinsights.azure.com/v2.1/track"
    env = json.loads(req.data)[0]
    assert env["iKey"] == "11111111-2222-3333-4444-555555555555" and env["name"] == "Microsoft.ApplicationInsights.Event"
    assert env["data"]["baseData"] == {"ver": 2, "name": "job_run", "properties": {"job": "scan", "duration_s": "12.5"}}
    assert env["tags"]["ai.cloud.role"] == telemetry.JOB_ROLE and env["tags"]["ai.user.authUserId"] == "abc"
    assert env["time"].endswith("Z")


def test_gui_thang_loi_mang_khong_nem_loi():
    assert telemetry.send_direct(CONN, "job_run", {}, opener=Opener(fail=True)) is False
    assert telemetry.send_direct(CONN, "job_run", {}, opener=Opener(status=500)) is False
    assert telemetry.send_direct("IngestionEndpoint=https://x/", "job_run", {}, opener=Opener()) is False   # thiếu iKey


def test_script_co_connection_string_thi_gui_thang(monkeypatch):
    """Script trong container (send_alerts, sync_macro) không dựng pipeline: sự kiện đi thẳng bằng HTTP."""
    sent: list = []
    monkeypatch.setitem(telemetry._state, "enabled", False)
    monkeypatch.setitem(telemetry._state, "key", None)
    monkeypatch.setattr(telemetry, "send_direct", lambda conn, name, props, user=None: sent.append((name, props, user)))
    monkeypatch.delenv(telemetry.CONNECTION_ENV, raising=False)
    telemetry.track_event("email_sent")
    assert sent == []                                            # không có connection string: không làm gì
    monkeypatch.setenv(telemetry.CONNECTION_ENV, CONN)
    monkeypatch.setenv("WYCKOFF_DATA_KEY", "k" * 32)
    telemetry.track_event("llm_call", "nguoi@vidu.vn", cost_usd=0.01)
    name, props, user = sent[0]
    assert (name, props) == ("llm_call", {"cost_usd": 0.01})
    assert user == telemetry.anon_id("nguoi@vidu.vn", telemetry.derive_key("k" * 32)) and "nguoi" not in user


def test_hoat_dong_moi_nguoi_mot_lan_moi_ngay(events):
    vn = timezone(timedelta(hours=7))
    day = datetime(2026, 12, 4, 9, 0, tzinfo=vn)
    for _ in range(3):
        telemetry.mark_active("a@vidu.vn", "account", day)
    telemetry.mark_active("b@vidu.vn", "account", day)
    telemetry.mark_active("a@vidu.vn", "account", day + timedelta(hours=16))    # 01:00 hôm sau giờ VN
    telemetry.mark_active(None, "account", day)
    assert [(e[0], e[1]) for e in events] == [("user_active", "a@vidu.vn"), ("user_active", "b@vidu.vn"),
                                              ("user_active", "a@vidu.vn")]


def test_log_gui_azure_che_email_log_docker_giu_nguyen():
    rec = logging.LogRecord("wyckoff.mailer", logging.ERROR, __file__, 1, "Không gửi được email tới %s (%s).",
                            ("lan.nguyen@vidu.vn", "SMTPException"), None)
    out = telemetry._AzureLogFilter().filter(rec)
    assert isinstance(out, logging.LogRecord) and out is not rec
    assert out.getMessage() == "Không gửi được email tới l***@vidu.vn (SMTPException)."
    assert rec.getMessage().startswith("Không gửi được email tới lan.nguyen@vidu.vn")
    info = logging.LogRecord("wyckoff.x", logging.INFO, __file__, 1, "x", None, None)
    assert telemetry._AzureLogFilter().filter(info) is False


# ------------------------------------------------------------------ phễu kích hoạt trong app

def test_phe_dang_ky_xac_minh_kich_hoat_hoc_bai(tmp_path, db_url, events):
    src = tmp_path / "course"
    src.mkdir()
    (src / "chapter-01-intro.md").write_text("# Chương 1 – Thử\n\n## 1. Một\n\n- a\n\n## 2. Hai\n\n- b\n", encoding="utf-8")
    c, mailer = make(tmp_path, db_url, course_dir=str(src), course_slides_dir=str(tmp_path / "slides"))
    new_user(c, mailer, "lan@vidu.vn")
    body = {"lesson_id": "1-2", "slide": 1, "finished": True}
    c.put("/api/courses/wyckoff/progress", json=body)
    c.put("/api/courses/wyckoff/progress", json=body)            # xem lại bài đã học: không đếm lại
    names = [e[0] for e in events]
    assert names[:2] == ["signup", "email_verified"]
    assert names.count("lesson_completed") == 1 and names.count("user_active") == 1
    assert "account_activated" in names
    lesson = next(e for e in events if e[0] == "lesson_completed")
    assert lesson[1] == "lan@vidu.vn" and lesson[2] == {"course": "wyckoff", "lesson": "1-2", "done": 1}
    signup = events[0]
    assert signup[1] == "lan@vidu.vn" and signup[2] == {"method": "email", "from_trial": False}
    assert all("vidu" not in json.dumps(e[2]) for e in events)   # email không nằm trong thuộc tính


def test_dat_lenh_gia_lap_khong_co_ma_gia_khoi_luong(tmp_path, db_url, events):
    c, mailer = make(tmp_path, db_url)
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    new_user(c, mailer, "lan@vidu.vn")
    ref = demo_ref(c)
    assert c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref,
                                             "quantity": 100}).status_code == 201
    order = [e for e in events if e[0] == "paper_order_placed"]
    assert order == [("paper_order_placed", "lan@vidu.vn", {"account": "practice", "trial": False})]


# ------------------------------------------------------------------ heartbeat job trên VM

def test_ten_job_tu_ten_unit():
    assert hb.job_name("wyckoff-contest-rank.service") == "contest-rank"
    assert hb.job_name("wyckoff-scan.service") == "scan"


def test_su_kien_job_co_ket_qua_va_tuoi_file_gia(tmp_path):
    cache = tmp_path / "cache"
    cache.mkdir()
    f = cache / "HPG.csv"
    f.write_text("x")
    now = f.stat().st_mtime + 5 * 3600
    env = {"SERVICE_RESULT": "exit-code", "EXIT_CODE": "exited", "EXIT_STATUS": "1"}
    props = hb.event_props("wyckoff-scan.service", env, cache, now, 42.0)
    assert props == {"job": "scan", "unit": "wyckoff-scan.service", "result": "exit-code", "exit_code": "exited",
                     "exit_status": "1", "duration_s": 42.0, "price_age_h": 5.0}
    assert "price_age_h" not in hb.event_props("wyckoff-scan.service", {}, tmp_path / "khong-co", now, None)


def test_thu_muc_gia_nhu_docker_compose(tmp_path):
    """VM để giá ở data/cache (mount vào container api), đổi được bằng WYCKOFF_CACHE_HOST_DIR trong .env."""
    assert hb.cache_dir(tmp_path, {}) == tmp_path / "data" / "cache"
    gia = tmp_path / "srv" / "gia"
    (tmp_path / ".env").write_text(f"A=1\nWYCKOFF_CACHE_HOST_DIR='{gia}'\n")
    assert hb.cache_dir(tmp_path, {}) == gia
    assert hb.cache_dir(tmp_path, {"WYCKOFF_CACHE_HOST_DIR": "gia"}) == tmp_path / "gia"


def test_heartbeat_doc_khoa_tu_file_va_luon_thoat_0(tmp_path, monkeypatch):
    secrets = tmp_path / "secrets"
    secrets.mkdir()
    monkeypatch.delenv(telemetry.CONNECTION_ENV, raising=False)
    monkeypatch.setenv("WYCKOFF_SECRETS_DIR", str(secrets))
    monkeypatch.setenv("SERVICE_RESULT", "success")
    monkeypatch.setattr(hb, "duration_seconds", lambda unit: 3.0)
    sent: list = []
    monkeypatch.setattr(hb, "send_direct", lambda conn, name, props: sent.append((conn, name, props)) or False)
    assert hb.main(["wyckoff-backup.service", "--cache-dir", str(tmp_path)]) == 0
    assert sent == []                                            # file khóa chưa có: không gửi
    (secrets / telemetry.CONNECTION_ENV).write_text(CONN + "\n")
    assert hb.main(["wyckoff-backup.service", "--cache-dir", str(tmp_path)]) == 0   # gửi lỗi vẫn thoát 0
    conn, name, props = sent[0]
    assert conn == CONN and name == "job_run" and props["job"] == "backup" and props["result"] == "success"


def test_heartbeat_khong_can_thu_vien_ngoai():
    """VM chạy bằng /usr/bin/python3 không có gói của dự án: script và wyckoff.telemetry chỉ import thư viện chuẩn."""
    import subprocess
    import sys
    code = ("import sys; sys.modules['opentelemetry'] = None; sys.modules['azure'] = None; "
            "import runpy; sys.argv = ['x', 'wyckoff-scan.service', '--dry-run']; "
            "runpy.run_path('scripts/job_heartbeat.py', run_name='__main__')")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = subprocess.run([sys.executable, "-c", code], cwd=root, capture_output=True, text=True, encoding="utf-8")
    assert out.returncode == 0, out.stderr
    assert json.loads(out.stdout)["properties"]["job"] == "scan"


def test_khop_xong_ghi_su_kien_paper_fill_khong_co_ma_gia_khoi_luong(db, events):
    from datetime import date
    from tests.test_paper_store import CFG, at, bars
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.store import PaperStore
    day = date(2026, 11, 23)
    lan = PaperStore(db, "lan", CFG, load_holidays())
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(day, 8, 30))
    lan.settle_session(day, "HPG", bars((27.2, 27.3, 26.9, 27.0, 50_000), day=day), now=at(day, 15, 30))
    assert [e for e in events if e[0] == "paper_fill"] == [("paper_fill", "lan", {"outcome": "filled"})]
