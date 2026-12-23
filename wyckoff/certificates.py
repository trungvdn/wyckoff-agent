"""Giấy chứng nhận đầu tư (#104, docs/certificates.md): ba cấp, mỗi cấp gồm tiêu chí luyện tập và bài thi tổng hợp.

Tiêu chí tính tất định từ dữ liệu của chính người dùng (`for_user`), không ghi gì khi người dùng học hay chơi: bài đã
học (`course_progress`), kiểm tra cuối chương (`quiz_attempts`), thực hành trên số liệu thật (`practice_attempts`), bài
tập đánh dấu sự kiện (`exercise_attempts`), lượt chơi Sảnh Gieo Hạt (`game_plays`, `game_seeds`), tài khoản Tập luyện
của Đầu tư giả lập (`paper_orders`, `paper_fills`, `paper_ledger`, `paper_rules`, `paper_rule_hits`).

Đủ tiêu chí thì mở bài thi tổng hợp của cấp đó. Đề rút ngẫu nhiên từ ngân hàng quiz khóa học (và bộ tình huống
`config/cert_scenarios.json` ở Cấp 3), đáp án và thứ tự lựa chọn chỉ lưu ở server (`cert_exam_attempts`), chấm khi nộp.
Đạt điểm thì cấp chứng nhận (`user_certificates`, mã `MMA-<năm>-<số>`), ghi kèm chỉ số tại lúc cấp; chứng nhận đã cấp
không bị thu hồi khi dữ liệu về sau thay đổi (đặt lại vốn, tiêu Hạt Mầm).

Không xếp hạng, không thưởng theo lãi lỗ: tiêu chí đầu tư giả lập đo quy trình (lý do vào lệnh, giới hạn tỷ trọng, Chốt
lỗ đúng hẹn, sụt giảm), không đo ROI. Họ tên in trên bằng là dữ liệu riêng: trang xác minh công khai chỉ hiện khi người
dùng tự bật `show_name`.
"""
from __future__ import annotations

import json
import random
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Iterable, Iterator

from wyckoff import arcade
from wyckoff import notifications as nt
from wyckoff.course_progress import MIGRATIONS as COURSE_MIGRATIONS
from wyckoff.db import ID, Conn, Database, sql_step
from wyckoff.fmt import vn_int, vn_num
from wyckoff.paper.assets import max_drawdown_pct
from wyckoff.paper.calendar import is_trading_day, next_trading_day
from wyckoff.paper.margin import DEBT_KINDS
from wyckoff.paper.store import MIGRATIONS as PAPER_MIGRATIONS

MIGRATIONS = [
    sql_step(1, "giấy chứng nhận và lượt thi tổng hợp (#104)",
             f"""CREATE TABLE IF NOT EXISTS user_certificates (
                 id {ID},
                 user_key TEXT NOT NULL,
                 level INTEGER NOT NULL,
                 code TEXT NOT NULL UNIQUE,
                 issued_at TEXT NOT NULL,
                 exam_score INTEGER NOT NULL,
                 stats TEXT NOT NULL,
                 print_name TEXT NOT NULL DEFAULT '',
                 show_name BOOLEAN NOT NULL DEFAULT FALSE,
                 UNIQUE (user_key, level))""",
             f"""CREATE TABLE IF NOT EXISTS cert_exam_attempts (
                 id {ID},
                 user_key TEXT NOT NULL,
                 level INTEGER NOT NULL,
                 preview BOOLEAN NOT NULL DEFAULT FALSE,
                 started_at TEXT NOT NULL,
                 deadline TEXT NOT NULL,
                 items TEXT NOT NULL,
                 status TEXT NOT NULL,
                 submitted_at TEXT,
                 answers TEXT,
                 score INTEGER,
                 correct INTEGER,
                 total INTEGER)""",
             "CREATE INDEX IF NOT EXISTS cert_exam_attempts_user ON cert_exam_attempts (user_key, level, started_at)"),
]

LEVELS = (1, 2, 3)
TIERS = {
    1: ("Nền Tảng Tài Chính Vững Vàng", "Foundation Investor"),
    2: ("Thực Hành Sóng Wyckoff", "Wyckoff Practitioner"),
    3: ("Nhà Đầu Tư Sẵn Sàng Thực Chiến", "Market-Ready Investor"),
}
QUIZ_PASS_PCT = 80            # kiểm tra cuối chương đạt từ 80% số câu
PRACTICE_TARGET = 8           # số bài thực hành trên số liệu thật đạt (khóa Cơ bản)
REDFLAG_SOLVED, REDFLAG_PLAYS = 3, 5        # phá ≥ 3 vụ trong một ván, ở 5 ván khác nhau
VALUATION_CORRECT, VALUATION_PLAYS = 4, 3   # đúng ≥ 4/5 công ty, ở 3 ván
REPLAY_ROUNDS, REPLAY_LAST, REPLAY_PCT = 5, 5, 60   # mỗi lượt 5 sóng; trung bình 5 lượt gần nhất từ 60% (chờ đủ 3 nến đúng cỡ 75%)
DUEL_WINS, DUEL_LAST, DUEL_RATE = 5, 10, 60          # thắng bot 5 trận; thắng từ 60% trong 10 trận gần nhất
EXERCISES_TARGET = 10         # bài tập đánh dấu sự kiện làm đúng (không sót, không thừa)
SESSIONS_TARGET = 40          # số phiên khác nhau có lệnh khớp
FILLED_TARGET = 40            # số lệnh khớp
FILL_RATE_PCT = 70            # tỷ lệ khớp: lệnh có khớp / (lệnh có khớp + lệnh hết hạn); lệnh tự hủy không tính
CEILING_MAX_PCT = 5           # lệnh mua khớp ở giá trần tối đa 5% số lệnh mua khớp
DRAWDOWN_MAX_PCT = 10         # Max Drawdown của tài khoản Tập luyện dưới 10%
WEIGHT_MAX_PCT = 25           # không mã nào vượt 25% tổng tài sản cuối phiên
STOP_ON_TIME_PCT = 90         # bán trong phiên kế tiếp sau khi quy tắc Chốt lỗ đạt, từ 90% số lần
SEEDS_TARGET = 1000           # Hạt Mầm tích lũy
RETRY_HOURS = 24              # trượt thì thi lại sau 24 giờ
WEEK_ATTEMPTS = 3             # tối đa 3 lượt thi mỗi cấp trong 7 ngày
LATE_GRACE = timedelta(minutes=2)   # nộp trễ hơn hạn quá 2 phút thì tính hết giờ
MIN_BANK = 10                 # ngân hàng câu ít hơn thì chưa mở thi
NAME_MAX = 40
PREVIEW_MODES = ("ready", "issued")


@dataclass(frozen=True)
class ExamSpec:
    courses: tuple[str, ...]
    questions: int
    scenarios: int
    minutes: int
    pass_score: int
    content: str


EXAMS = {
    1: ExamSpec(("co-ban",), 35, 0, 45, 80, "35 câu trắc nghiệm từ ngân hàng câu hỏi khóa Phân tích cơ bản"),
    2: ExamSpec(("wyckoff",), 35, 0, 50, 80, "35 câu trắc nghiệm từ ngân hàng câu hỏi khóa Phương pháp Wyckoff"),
    3: ExamSpec(("nhap-mon", "co-ban", "wyckoff"), 20, 4, 60, 85,
                "20 câu trắc nghiệm từ ba khóa học và 4 tình huống đặt lệnh, phân bổ vốn, Chốt lỗ, Margin"),
}


class CertError(ValueError):
    """Dữ liệu gửi lên sai: 422."""


class CertConflict(RuntimeError):
    """Chưa đủ điều kiện thi, đang chờ thi lại, hết lượt, đã có chứng nhận: 409."""


class CertNotFound(LookupError):
    """Không có chứng nhận, lượt thi: 404."""


# --------------------------------------------------------------------------- ngân hàng câu hỏi

def _clean_question(q: Any, qid: str) -> dict[str, Any] | None:
    if not isinstance(q, dict):
        return None
    text, options, answer = q.get("question"), q.get("options"), q.get("answer")
    if not isinstance(text, str) or not text.strip() or not isinstance(options, list) or not 2 <= len(options) <= 6:
        return None
    if not all(isinstance(o, str) and o.strip() for o in options) or not isinstance(answer, int) \
            or isinstance(answer, bool) or not 0 <= answer < len(options):
        return None
    explain = q.get("explain") if isinstance(q.get("explain"), str) else ""
    return {"id": qid, "question": text.strip(), "options": [o.strip() for o in options], "answer": answer,
            "explain": explain.strip()}


def quiz_bank(course: str, slides_dir: str | Path) -> list[dict[str, Any]]:
    """Mọi câu quiz theo bài và kiểm tra cuối chương của một khóa (`<slides_dir>/quiz/*.json`); câu sai dạng bỏ qua."""
    out: list[dict[str, Any]] = []
    folder = Path(slides_dir) / "quiz"
    if not folder.is_dir():
        return out
    for p in sorted(folder.glob("*.json")):
        try:
            doc = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        for i, q in enumerate(doc.get("questions") or [] if isinstance(doc, dict) else []):
            clean = _clean_question(q, f"{course}/{p.stem}#{i}")
            if clean:
                out.append(clean)
    return out


def load_scenarios(path: str | Path) -> list[dict[str, Any]]:
    """Tình huống của Cấp 3 (`config/cert_scenarios.json`)."""
    try:
        doc = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    out = []
    for q in doc.get("questions") or []:
        clean = _clean_question(q, f"scenario/{q.get('id', len(out))}") if isinstance(q, dict) else None
        if clean:
            out.append(clean)
    return out


# --------------------------------------------------------------------------- số liệu đầu vào

@dataclass
class PaperFacts:
    sessions: int = 0
    filled_orders: int = 0
    fill_rate: float | None = None        # %
    reason_rate: float | None = None      # % lệnh mua khớp có lý do vào lệnh
    ceiling_rate: float | None = None     # % lệnh mua khớp ở giá trần
    drawdown: float | None = None         # % dương: mức sụt giảm lớn nhất
    max_weight: float | None = None       # % tỷ trọng một mã lớn nhất cuối phiên
    positions: int = 0
    covered: int = 0                      # vị thế đang giữ có quy tắc Chốt lỗ
    stop_hits: int = 0
    stop_on_time: int = 0
    forced: int = 0                       # lệnh bán giải chấp


@dataclass
class Facts:
    chapters: dict[str, tuple[int, int]] = field(default_factory=dict)      # khóa -> (chương học xong, số chương)
    chapter_quiz: dict[str, tuple[int, int]] = field(default_factory=dict)  # khóa -> (chương đạt, chương có kiểm tra)
    practice: int = 0
    redflag_good: int = 0
    redflag_solved: int = 0
    valuation_good: int = 0
    replay_recent: list[float] = field(default_factory=list)   # % mỗi ván, mới nhất trước
    duel_wins: int = 0
    duel_recent: list[bool] = field(default_factory=list)
    exercises: int = 0
    seeds_total: int = 0
    paper: PaperFacts = field(default_factory=PaperFacts)
    issued: dict[int, dict[str, Any]] = field(default_factory=dict)
    exams: dict[int, dict[str, Any]] = field(default_factory=dict)   # cấp -> {best, last_failed, week, open}


Chapters = Callable[[str], list[tuple[int, set[str], bool]]]   # khóa -> [(số chương, mã bài, có kiểm tra cuối chương)]
Closes = Callable[[str], list[tuple[date, float]]]


def _pct(a: int, b: int) -> float | None:
    return a / b * 100 if b else None


def _detail(raw: Any) -> dict[str, Any]:
    try:
        d = json.loads(raw) if isinstance(raw, str) else {}
    except json.JSONDecodeError:
        return {}
    return d if isinstance(d, dict) else {}


def _num(x: Any) -> float:
    return float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else 0.0


def _price_at(series: list[tuple[date, float]], d: date) -> float | None:
    best = None
    for day, px in series:
        if day > d:
            break
        best = px
    return best


def portfolio_path(ledger: list[tuple[str, int, str]], fills: list[tuple[str, str, str, int, float]],
                   sessions: list[date], closes: Closes) -> tuple[list[int], float | None]:
    """NAV cuối từng phiên và tỷ trọng một mã lớn nhất (%) của tài khoản. `ledger`: (ngày, số tiền, loại); `fills`:
    (phiên, mã, chiều, khối lượng, giá nghìn đồng), đã xếp theo thứ tự khớp. Cùng cách tính với tab Tài sản
    (`paper/assets.nav_series`): mã chưa có giá tới ngày đó thì dùng giá khớp gần nhất."""
    prices: dict[str, list[tuple[date, float]]] = {}
    for sym in sorted({f[1] for f in fills}):
        try:
            prices[sym] = sorted(closes(sym))
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: dùng giá khớp
            prices[sym] = []
    cash_rows = sorted(ledger)
    cash = debt = 0
    shares: dict[str, int] = {}
    last_fill: dict[str, float] = {}
    ci = fi = 0
    navs: list[int] = []
    worst: float | None = None
    for d in sessions:
        iso = d.isoformat()
        while ci < len(cash_rows) and cash_rows[ci][0] <= iso:
            cash += cash_rows[ci][1]
            if cash_rows[ci][2] in DEBT_KINDS:
                debt += cash_rows[ci][1]
            ci += 1
        while fi < len(fills) and fills[fi][0] <= iso:
            _, sym, side, qty, px = fills[fi]
            shares[sym] = shares.get(sym, 0) + (qty if side == "buy" else -qty)
            last_fill[sym] = px
            fi += 1
        values = {s: round(q * (_price_at(prices.get(s, []), d) or last_fill.get(s, 0.0)) * 1000)
                  for s, q in shares.items() if q}
        nav = cash + sum(values.values()) - max(0, debt)
        navs.append(nav)
        if values and nav > 0:
            w = max(values.values()) / nav * 100
            worst = w if worst is None else max(worst, w)
    return navs, worst


# --------------------------------------------------------------------------- tiêu chí

def _crit(cid: str, label: str, value: str, done: bool, pct: float, path: str) -> dict[str, Any]:
    return {"id": cid, "label": label, "value": value, "done": bool(done),
            "pct": round(100.0 if done else max(0.0, min(100.0, pct)), 1), "path": path}


def _count(cid: str, label: str, cur: int, target: int, unit: str, path: str) -> dict[str, Any]:
    if target <= 0:
        return _crit(cid, label, "Chưa có nội dung", False, 0, path)
    return _crit(cid, label, f"{vn_int(min(cur, target) if cur > target else cur)}/{vn_int(target)} {unit}".strip(),
                 cur >= target, cur / target * 100, path)


def _at_least(cid: str, label: str, value: float | None, target: float, path: str, *, need: str = "") -> dict[str, Any]:
    if value is None:
        return _crit(cid, label, need or "Chưa có dữ liệu", False, 0, path)
    ok = value >= target
    text = f"{vn_num(value, 0)}%" if ok else f"{vn_num(value, 0)}% / {vn_num(target, 0)}%"
    return _crit(cid, label, text, ok, value / target * 100, path)


def _at_most(cid: str, label: str, value: float | None, limit: float, path: str, *, strict: bool = False,
             none_ok: str | None = None, prefix: str = "") -> dict[str, Any]:
    if value is None:
        return _crit(cid, label, none_ok or "Chưa có dữ liệu", none_ok is not None, 100 if none_ok else 0, path)
    ok = value < limit if strict else value <= limit
    pct = 100.0 if ok else limit / value * 100 if value else 0.0
    return _crit(cid, label, f"{prefix}{vn_num(value, 1)}%", ok, pct, path)


def _recent_avg(xs: list[float], n: int) -> float | None:
    return sum(xs[:n]) / n if len(xs) >= n else None


def criteria(level: int, f: Facts) -> list[dict[str, Any]]:
    """Nhóm tiêu chí của một cấp: [{title, criteria}]."""
    if level == 1:
        ch, qz = f.chapters.get("co-ban", (0, 0)), f.chapter_quiz.get("co-ban", (0, 0))
        return [
            {"title": "Học", "criteria": [
                _count("co-ban-chapters", "Học xong cả các chương khóa Phân tích cơ bản", ch[0], ch[1], "chương",
                       "/khoa-hoc/co-ban"),
                _count("co-ban-quiz", f"Kiểm tra cuối chương đạt từ {QUIZ_PASS_PCT}% ở mọi chương", qz[0], qz[1],
                       "chương", "/khoa-hoc/co-ban/kiem-tra"),
                _count("practice", f"Thực hành trên số liệu thật đạt ở {PRACTICE_TARGET} bài", f.practice,
                       PRACTICE_TARGET, "bài", "/khoa-hoc/co-ban")]},
            {"title": "Trò chơi", "criteria": [
                _count("redflag", f"Thám Tử BCTC: phá ≥ {REDFLAG_SOLVED} vụ trong một ván, ở {REDFLAG_PLAYS} ván",
                       f.redflag_good, REDFLAG_PLAYS, "ván", "/tro-choi/tham-tu-bctc"),
                _count("valuation", f"Cân Định Giá: đúng ≥ {VALUATION_CORRECT}/5 công ty, ở {VALUATION_PLAYS} ván",
                       f.valuation_good, VALUATION_PLAYS, "ván", "/tro-choi/can-dinh-gia")]},
        ]
    if level == 2:
        ch, qz = f.chapters.get("wyckoff", (0, 0)), f.chapter_quiz.get("wyckoff", (0, 0))
        duel_rate = _pct(sum(f.duel_recent[:DUEL_LAST]), DUEL_LAST) if len(f.duel_recent) >= DUEL_LAST else None
        return [
            {"title": "Học", "criteria": [
                _count("wyckoff-chapters", "Học xong cả các chương khóa Phương pháp Wyckoff", ch[0], ch[1], "chương",
                       "/khoa-hoc/wyckoff"),
                _count("wyckoff-quiz", f"Kiểm tra cuối chương đạt từ {QUIZ_PASS_PCT}% ở mọi chương", qz[0], qz[1],
                       "chương", "/khoa-hoc/wyckoff/kiem-tra"),
                _count("exercises", f"Bài tập đánh dấu sự kiện trên biểu đồ thật: đúng {EXERCISES_TARGET} đề",
                       f.exercises, EXERCISES_TARGET, "đề", "/khoa-hoc/wyckoff/bai-tap")]},
            {"title": "Trò chơi", "criteria": [
                _at_least("replay", f"Bắt Nhịp Sóng: trung bình {REPLAY_LAST} ván gần nhất từ {REPLAY_PCT}%",
                          _recent_avg(f.replay_recent, REPLAY_LAST), REPLAY_PCT, "/tro-choi/bat-nhip-song",
                          need=f"{len(f.replay_recent)}/{REPLAY_LAST} ván"),
                _count("duel-wins", f"Đấu Trường Nến Mù: thắng bot {DUEL_WINS} trận", f.duel_wins, DUEL_WINS, "trận",
                       "/tro-choi/dau-truong-nen-mu"),
                _at_least("duel-rate", f"Đấu Trường: thắng từ {DUEL_RATE}% trong {DUEL_LAST} trận gần nhất",
                          duel_rate, DUEL_RATE, "/tro-choi/dau-truong-nen-mu",
                          need=f"{len(f.duel_recent)}/{DUEL_LAST} trận")]},
        ]
    p = f.paper
    stop_rate = _pct(p.stop_on_time, p.stop_hits)
    return [
        {"title": "Điều kiện nền", "criteria": [
            _count("levels", "Có chứng nhận Cấp 1 và Cấp 2", len([x for x in (1, 2) if x in f.issued]), 2, "cấp",
                   "/hanh-trinh/chung-nhan"),
            _count("sessions", f"Có lệnh khớp ở {SESSIONS_TARGET} phiên khác nhau", p.sessions, SESSIONS_TARGET,
                   "phiên", "/dau-tu-gia-lap"),
            _count("seeds", "Hạt Mầm tích lũy", f.seeds_total, SEEDS_TARGET, "", "/tro-choi")]},
        {"title": "Đặt lệnh hiệu quả", "criteria": [
            _count("filled", f"Có {FILLED_TARGET} lệnh khớp ở tài khoản Tập luyện", p.filled_orders, FILLED_TARGET,
                   "lệnh", "/dau-tu-gia-lap"),
            _at_least("fill-rate", f"Tỷ lệ khớp từ {FILL_RATE_PCT}% số lệnh đã đặt", p.fill_rate, FILL_RATE_PCT,
                      "/dau-tu-gia-lap/so-lenh"),
            _at_least("reason", "Ghi lý do vào lệnh cho mọi lệnh mua", p.reason_rate, 100, "/dau-tu-gia-lap"),
            _at_most("ceiling", f"Lệnh mua ở giá trần không quá {CEILING_MAX_PCT}%", p.ceiling_rate, CEILING_MAX_PCT,
                     "/dau-tu-gia-lap/lich-su")]},
        {"title": "Quản trị danh mục và rủi ro", "criteria": [
            _at_most("drawdown", f"Max Drawdown dưới {DRAWDOWN_MAX_PCT}%", p.drawdown, DRAWDOWN_MAX_PCT,
                     "/dau-tu-gia-lap/tai-san", strict=True),
            _at_most("weight", f"Không mã nào vượt {WEIGHT_MAX_PCT}% tổng tài sản", p.max_weight, WEIGHT_MAX_PCT,
                     "/dau-tu-gia-lap/tai-san", prefix="Cao nhất "),
            _count("covered", "Mọi vị thế đang giữ có quy tắc Chốt lỗ", p.covered, p.positions, "vị thế",
                   "/dau-tu-gia-lap") if p.positions else _crit("covered", "Mọi vị thế đang giữ có quy tắc Chốt lỗ",
                                                                  "Không có vị thế", True, 100, "/dau-tu-gia-lap"),
            _at_least("stop", f"Bán trong phiên kế tiếp khi Chốt lỗ đạt, từ {STOP_ON_TIME_PCT}%", stop_rate,
                      STOP_ON_TIME_PCT, "/dau-tu-gia-lap/lich-su") if p.stop_hits else _crit(
                "stop", f"Bán trong phiên kế tiếp khi Chốt lỗ đạt, từ {STOP_ON_TIME_PCT}%", "Chưa có lần đạt", True, 100,
                "/dau-tu-gia-lap/lich-su"),
            _crit("forced", "Chưa từng bị bán giải chấp", "Chưa có" if not p.forced else f"{p.forced} lệnh",
                  not p.forced, 100 if not p.forced else 0, "/dau-tu-gia-lap/tai-san")]},
    ]


def discipline_score(p: PaperFacts) -> int:
    """Điểm kỷ luật đặt lệnh /100 in trên bằng Cấp 3: nửa theo tỷ lệ lệnh mua có lý do, nửa theo tỷ lệ bán đúng hẹn khi
    Chốt lỗ đạt (chưa có lần đạt thì tính đủ)."""
    reason = (p.reason_rate or 0) / 100
    stop = p.stop_on_time / p.stop_hits if p.stop_hits else 1.0
    return round(50 * reason + 50 * stop)


def stats_of(level: int, f: Facts, score: int) -> list[dict[str, str]]:
    """Ba chỉ số in trên bằng, chụp lúc cấp."""
    exam = {"label": "Bài thi tổng hợp", "value": f"{score}/100"}
    if level == 1:
        return [exam, {"label": "Thám Tử BCTC đã phá", "value": f"{vn_int(f.redflag_solved)} vụ"},
                {"label": "Thực hành số liệu thật", "value": f"{vn_int(f.practice)} bài"}]
    if level == 2:
        avg = _recent_avg(f.replay_recent, REPLAY_LAST)
        wins = sum(f.duel_recent[:DUEL_LAST])
        return [exam, {"label": "Tỷ lệ đọc vị Wyckoff", "value": f"{vn_num(avg or 0, 0)}%"},
                {"label": "Trận thắng Đấu Trường gần nhất", "value": f"{wins}/{min(DUEL_LAST, len(f.duel_recent))}"}]
    return [exam, {"label": "Max Drawdown lớn nhất", "value": f"{vn_num(f.paper.drawdown or 0, 1)}%"},
            {"label": "Điểm kỷ luật đặt lệnh", "value": f"{discipline_score(f.paper)}/100"}]


def _rule_text(spec: ExamSpec) -> str:
    total = spec.questions + spec.scenarios
    return f"{total} câu · {spec.minutes} phút · đạt từ {spec.pass_score}/100"


# --------------------------------------------------------------------------- store

def _iso(t: datetime) -> str:
    return t.isoformat(timespec="seconds")


class CertificateStore:
    """Chứng nhận và bài thi của một người dùng; `for_user(key)` trả store cùng database cho người khác. `chapters`,
    `bank`, `closes`, `holidays` do app truyền vào (đọc tài liệu khóa học, quiz, giá đóng cửa trong `cache/`)."""

    def __init__(self, db: Database, now: Callable[[], datetime], *, chapters: Chapters,
                 bank: Callable[[int], list[dict[str, Any]]], closes: Closes,
                 holidays: Iterable[date] = (), user: str = "", rng: random.Random | None = None) -> None:
        self.db, self.now, self.user = db, now, user
        self.chapters, self.bank, self.closes = chapters, bank, closes
        self.holidays = frozenset(holidays)
        self.rng = rng or random.SystemRandom()
        if not user:
            for area, steps in (("course", COURSE_MIGRATIONS), ("paper", PAPER_MIGRATIONS), ("certificates", MIGRATIONS)):
                db.migrate(area, steps)
            arcade.ensure(db)
            nt.ensure(db)

    def for_user(self, user: str) -> CertificateStore:
        return CertificateStore(self.db, self.now, chapters=self.chapters, bank=self.bank, closes=self.closes,
                                holidays=self.holidays, user=user, rng=self.rng)

    @contextmanager
    def _conn(self, write: bool = False) -> Iterator[Conn]:
        if not self.user:
            raise ValueError("CertificateStore cần for_user trước khi đọc, ghi")
        with self.db.connect(write=write) as c:
            yield c

    # ----------------------------------------------------------- số liệu

    def _courses(self, c: Conn, f: Facts) -> None:
        for course in ("co-ban", "wyckoff"):
            done = {r[0] for r in c.execute("SELECT lesson FROM course_progress WHERE user_key = ? AND course = ?",
                                            (self.user, course)).fetchall()}
            passed = {r[0] for r in c.execute(
                "SELECT DISTINCT lesson FROM quiz_attempts WHERE user_key = ? AND course = ? AND total > 0 "
                "AND score * 100 >= total * ?", (self.user, course, QUIZ_PASS_PCT)).fetchall()}
            try:
                chapters = self.chapters(course)
            except Exception:  # noqa: BLE001 - thiếu tài liệu: tiêu chí chưa có nội dung
                chapters = []
            real = [(n, ids, q) for n, ids, q in chapters if ids]
            f.chapters[course] = (sum(1 for _, ids, _ in real if ids <= done), len(real))
            quizzed = [n for n, _, q in real if q]
            f.chapter_quiz[course] = (sum(1 for n in quizzed if f"chuong-{n}" in passed), len(quizzed))
        f.practice = int(c.execute("SELECT COUNT(DISTINCT lesson) FROM practice_attempts WHERE user_key = ? "
                                   "AND course = 'co-ban' AND passed", (self.user,)).fetchone()[0])
        f.exercises = int(c.execute("SELECT COUNT(DISTINCT exercise) FROM exercise_attempts WHERE user_key = ? "
                                    "AND course = 'wyckoff' AND matched > 0 AND missed = 0 AND extra = 0",
                                    (self.user,)).fetchone()[0])

    def _games(self, c: Conn, f: Facts) -> None:
        rows = c.execute("SELECT game, won, detail FROM game_plays WHERE user_key = ? "
                         "AND game IN ('redflag', 'valuation', 'replay', 'duel') ORDER BY created DESC, id DESC",
                         (self.user,)).fetchall()
        for game, won, raw in rows:
            d = _detail(raw)
            if d.get("practice"):
                continue
            if game == "redflag":
                solved = _num(d.get("solved"))
                f.redflag_solved += int(solved)
                f.redflag_good += solved >= REDFLAG_SOLVED
            elif game == "valuation":
                f.valuation_good += _num(d.get("correct")) >= VALUATION_CORRECT
            elif game == "replay":
                f.replay_recent.append(min(100.0, _num(d.get("wins")) / REPLAY_ROUNDS * 100))
            else:
                f.duel_wins += bool(won)
                f.duel_recent.append(bool(won))
        f.seeds_total = int(c.execute("SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) "
                                      "FROM game_seeds WHERE user_key = ?", (self.user,)).fetchone()[0])

    def _paper(self, c: Conn, f: Facts) -> None:
        acc = c.execute("SELECT id, created FROM paper_accounts WHERE user_key = ? AND contest_id IS NULL "
                        "AND closed_at IS NULL ORDER BY id DESC LIMIT 1", (self.user,)).fetchone()
        if not acc:
            return
        aid, opened = int(acc[0]), datetime.fromisoformat(acc[1]).date()
        p = f.paper
        fills = [(r[0], r[1], r[2], int(r[3]), float(r[4]), int(r[5])) for r in c.execute(
            "SELECT session_date, symbol, side, quantity, price, order_id FROM paper_fills WHERE account_id = ? "
            "ORDER BY session_date, id", (aid,)).fetchall()]
        p.sessions = len({x[0] for x in fills})
        p.filled_orders = len({x[5] for x in fills})
        r = c.execute("SELECT COUNT(*) FILTER (WHERE filled > 0), COUNT(*) FILTER (WHERE filled = 0 AND status = 'expired' "
                      "AND COALESCE(reason, '') <> 'no_data') FROM paper_orders WHERE account_id = ? "
                      "AND COALESCE(reason, '') <> 'force_sell'", (aid,)).fetchone()
        p.fill_rate = _pct(int(r[0]), int(r[0]) + int(r[1]))
        r = c.execute("SELECT COUNT(*), COUNT(reason_tag) FROM paper_orders WHERE account_id = ? AND side = 'buy' "
                      "AND filled > 0", (aid,)).fetchone()
        p.reason_rate = _pct(int(r[1]), int(r[0]))
        r = c.execute("SELECT COUNT(DISTINCT o.id), COUNT(DISTINCT o.id) FILTER (WHERE f.price >= o.ceiling_price) "
                      "FROM paper_fills f JOIN paper_orders o ON o.id = f.order_id WHERE f.account_id = ? "
                      "AND f.side = 'buy'", (aid,)).fetchone()
        p.ceiling_rate = _pct(int(r[1]), int(r[0]))
        p.forced = int(c.execute("SELECT COUNT(*) FROM paper_orders WHERE account_id = ? AND reason = 'force_sell'",
                                 (aid,)).fetchone()[0])
        held: dict[str, int] = {}
        for _, sym, side, qty, _, _ in fills:
            held[sym] = held.get(sym, 0) + (qty if side == "buy" else -qty)
        holding = {s for s, q in held.items() if q > 0}
        ruled = {r[0] for r in c.execute("SELECT DISTINCT symbol FROM paper_rules WHERE account_id = ? AND side = 'loss'",
                                         (aid,)).fetchall()}
        p.positions, p.covered = len(holding), len(holding & ruled)
        sells: dict[str, list[str]] = {}
        for day, sym, side, *_ in fills:
            if side == "sell":
                sells.setdefault(sym, []).append(day)
        hits = c.execute("SELECT symbol, met_day FROM paper_rule_hits WHERE account_id = ? AND side = 'loss'",
                         (aid,)).fetchall()
        for sym, met in hits:
            p.stop_hits += 1
            limit = next_trading_day(date.fromisoformat(met), self.holidays).isoformat()
            p.stop_on_time += any(met <= d <= limit for d in sells.get(sym, []))
        ledger = [(r[0][:10], int(r[1]), r[2]) for r in c.execute(
            "SELECT at, amount, kind FROM paper_ledger WHERE account_id = ? ORDER BY id", (aid,)).fetchall()]
        today = self.now().date()
        sessions = [opened + timedelta(days=i) for i in range((today - opened).days + 1)]
        sessions = [d for d in sessions if is_trading_day(d, self.holidays)] or [today]
        navs, worst = portfolio_path(ledger, [x[:5] for x in fills], sessions, self.closes)
        mdd = max_drawdown_pct(navs)
        p.drawdown = None if mdd is None else abs(mdd)
        p.max_weight = None if worst is None else round(worst, 1)

    def _exams(self, c: Conn, f: Facts) -> None:
        since = _iso(self.now() - timedelta(days=7))
        for level, status, started, score in c.execute(
                "SELECT level, status, started_at, score FROM cert_exam_attempts WHERE user_key = ? AND NOT preview "
                "ORDER BY started_at", (self.user,)).fetchall():
            e = f.exams.setdefault(int(level), {"best": None, "last_failed": None, "week": 0, "open": False})
            if started >= since:
                e["week"] += 1
            if status == "open":
                e["open"] = True
            if status in ("failed", "expired"):
                e["last_failed"] = started
            if score is not None:
                e["best"] = max(e["best"] or 0, int(score))
        for level, code, issued, score, stats, name, show in c.execute(
                "SELECT level, code, issued_at, exam_score, stats, print_name, show_name FROM user_certificates "
                "WHERE user_key = ?", (self.user,)).fetchall():
            f.issued[int(level)] = {"level": int(level), "code": code, "issued_at": issued, "exam_score": int(score),
                                    "stats": json.loads(stats), "print_name": name, "show_name": bool(show)}

    def facts(self, c: Conn) -> Facts:
        f = Facts()
        self._courses(c, f)
        self._games(c, f)
        self._paper(c, f)
        self._exams(c, f)
        return f

    # ----------------------------------------------------------- xem

    def _exam_state(self, level: int, f: Facts, ready: bool) -> dict[str, Any]:
        spec, e = EXAMS[level], f.exams.get(level, {})
        retry_at = None
        if e.get("last_failed"):
            t = datetime.fromisoformat(e["last_failed"]) + timedelta(hours=RETRY_HOURS)
            if t > self.now():
                retry_at = _iso(t)
        left = max(0, WEEK_ATTEMPTS - int(e.get("week", 0)))
        return {"rule": _rule_text(spec), "content": spec.content, "minutes": spec.minutes,
                "questions": spec.questions + spec.scenarios, "pass_score": spec.pass_score,
                "best": e.get("best"), "retry_at": retry_at, "attempts_left": left, "open": bool(e.get("open")),
                "can_start": ready and level not in f.issued and (retry_at is None and left > 0 or bool(e.get("open")))}

    def _tier(self, level: int, f: Facts) -> dict[str, Any]:
        groups = criteria(level, f)
        ready = all(c["done"] for g in groups for c in g["criteria"])
        name, en = TIERS[level]
        return {"level": level, "name": name, "en": en, "groups": groups, "ready": ready,
                "remaining": sum(1 for g in groups for c in g["criteria"] if not c["done"]),
                "exam": self._exam_state(level, f, ready), "certificate": f.issued.get(level)}

    def view(self, preview: str | None = None) -> dict[str, Any]:
        """Trang Chứng nhận. `preview` (`ready` / `issued`, chỉ admin khi bật WYCKOFF_CERT_DEV): xem trước giao diện
        khi đủ tiêu chí hoặc đã có đủ chứng nhận, không ghi gì."""
        with self._conn() as c:
            f = self.facts(c)
        tiers = [self._tier(n, f) for n in LEVELS]
        if preview in PREVIEW_MODES:
            tiers = [self._preview_tier(t, preview) for t in tiers]
        todo = next(({"level": t["level"], "label": c["label"], "path": c["path"]}
                     for t in tiers if not t["certificate"] for g in t["groups"] for c in g["criteria"] if not c["done"]),
                    None)
        if todo is None:
            todo = next(({"level": t["level"], "label": f"Làm bài thi tổng hợp Cấp {t['level']}",
                          "path": f"/hanh-trinh/chung-nhan/thi/{t['level']}"} for t in tiers if not t["certificate"]), None)
        return {"tiers": tiers, "issued": sum(1 for t in tiers if t["certificate"]), "seeds_total": f.seeds_total,
                "next": todo, "preview": preview if preview in PREVIEW_MODES else None,
                "rules": {"retry_hours": RETRY_HOURS, "week_attempts": WEEK_ATTEMPTS}}

    def _preview_tier(self, t: dict[str, Any], mode: str) -> dict[str, Any]:
        groups = [{**g, "criteria": [{**c, "done": True, "pct": 100.0, "value": "Đạt (mẫu)"} for c in g["criteria"]]} for g in t["groups"]]
        exam = {**t["exam"], "can_start": mode == "ready", "retry_at": None, "attempts_left": WEEK_ATTEMPTS}
        cert = t["certificate"]
        if mode == "issued" and not cert:
            cert = {"level": t["level"], "code": f"MMA-XEM-TRUOC-{t['level']}", "issued_at": _iso(self.now()),
                    "exam_score": 90, "print_name": "", "show_name": False, "preview": True,
                    "stats": [{"label": "Bài thi tổng hợp", "value": "90/100"},
                              {"label": "Chỉ số mẫu", "value": "82%"}, {"label": "Chỉ số mẫu", "value": "6,4%"}]}
        if mode == "ready":
            cert = None
        return {**t, "groups": groups, "ready": True, "remaining": 0, "exam": exam, "certificate": cert}

    # ----------------------------------------------------------- thi

    def _public_exam(self, row: Any) -> dict[str, Any]:
        aid, level, preview, started, deadline, items, status = row[:7]
        qs = json.loads(items)
        spec = EXAMS[int(level)]
        return {"id": int(aid), "level": int(level), "preview": bool(preview), "started_at": started,
                "deadline": deadline, "status": status, "pass_score": spec.pass_score, "minutes": spec.minutes,
                "now": _iso(self.now()),
                "questions": [{"n": i + 1, "section": q.get("section", ""), "question": q["question"],
                               "options": [q["options"][k] for k in q["perm"]]} for i, q in enumerate(qs)]}

    def _draw(self, level: int) -> list[dict[str, Any]]:
        spec = EXAMS[level]
        pool = [q for q in self.bank(level) if not q["id"].startswith("scenario/")]
        scen = [q for q in self.bank(level) if q["id"].startswith("scenario/")] if spec.scenarios else []
        if len(pool) < MIN_BANK or (spec.scenarios and len(scen) < spec.scenarios):
            raise CertConflict("Ngân hàng câu hỏi của cấp này chưa đủ để ra đề. Vui lòng quay lại sau.")
        picked = [(q, "Trắc nghiệm") for q in self.rng.sample(pool, min(spec.questions, len(pool)))]
        picked += [(q, "Tình huống") for q in self.rng.sample(scen, spec.scenarios)] if spec.scenarios else []
        out = []
        for q, section in picked:
            perm = list(range(len(q["options"])))
            self.rng.shuffle(perm)
            out.append({**q, "perm": perm, "section": section})
        return out

    def start_exam(self, level: int, *, preview: bool = False) -> dict[str, Any]:
        """Bắt đầu (hoặc mở lại lượt đang làm) bài thi của cấp `level`. `preview` (admin, WYCKOFF_CERT_DEV): bỏ qua
        tiêu chí và giới hạn lượt, không cấp chứng nhận."""
        if level not in LEVELS:
            raise CertNotFound("Không có cấp này.")
        now = self.now()
        with self._conn(write=True) as c:
            c.lock(f"cert:{self.user}")
            self._expire(c, now)
            row = c.execute("SELECT id, level, preview, started_at, deadline, items, status FROM cert_exam_attempts "
                            "WHERE user_key = ? AND level = ? AND status = 'open' ORDER BY id DESC LIMIT 1",
                            (self.user, level)).fetchone()
            if row and bool(row[2]) == preview:
                return self._public_exam(row)
            if not preview:
                f = self.facts(c)
                st = self._tier(level, f)
                if level in f.issued:
                    raise CertConflict("Bạn đã có chứng nhận cấp này.")
                if not st["ready"]:
                    raise CertConflict("Bạn chưa đạt đủ tiêu chí luyện tập để thi cấp này.")
                if st["exam"]["retry_at"]:
                    raise CertConflict(f"Bạn có thể thi lại sau {RETRY_HOURS} giờ kể từ lần trượt trước.")
                if st["exam"]["attempts_left"] <= 0:
                    raise CertConflict(f"Mỗi cấp được thi tối đa {WEEK_ATTEMPTS} lần trong 7 ngày.")
            items = self._draw(level)
            deadline = now + timedelta(minutes=EXAMS[level].minutes)
            aid = c.insert("INSERT INTO cert_exam_attempts (user_key, level, preview, started_at, deadline, items, status) "
                           "VALUES (?, ?, ?, ?, ?, ?, 'open')",
                           (self.user, level, preview, _iso(now), _iso(deadline), json.dumps(items, ensure_ascii=False)))
            row = c.execute("SELECT id, level, preview, started_at, deadline, items, status FROM cert_exam_attempts "
                            "WHERE id = ?", (aid,)).fetchone()
        return self._public_exam(row)

    def _expire(self, c: Conn, now: datetime) -> None:
        """Lượt đang làm đã quá hạn nộp: tính hết giờ (trượt), không chấm."""
        c.execute("UPDATE cert_exam_attempts SET status = 'expired', submitted_at = ? WHERE user_key = ? "
                  "AND status = 'open' AND deadline < ?", (_iso(now), self.user, _iso(now - LATE_GRACE)))

    def submit_exam(self, attempt_id: int, answers: list[int | None]) -> dict[str, Any]:
        """Nộp bài: chấm theo đáp án lưu ở server, đạt thì cấp chứng nhận trong cùng giao dịch. Trả kết quả kèm giải
        thích từng câu."""
        now = self.now()
        with self._conn(write=True) as c:
            c.lock(f"cert:{self.user}")
            row = c.execute("SELECT id, level, preview, started_at, deadline, items, status FROM cert_exam_attempts "
                            "WHERE id = ? AND user_key = ?", (attempt_id, self.user)).fetchone()
            if not row:
                raise CertNotFound("Không có lượt thi này.")
            if row[6] != "open":
                raise CertConflict("Lượt thi này đã nộp hoặc đã hết giờ.")
            level, preview, items = int(row[1]), bool(row[2]), json.loads(row[5])
            if len(answers) != len(items):
                raise CertError("Số câu trả lời không khớp với đề.")
            late = now > datetime.fromisoformat(row[4]) + LATE_GRACE
            review, correct = [], 0
            for i, (q, a) in enumerate(zip(items, answers)):
                if a is not None and (not isinstance(a, int) or not 0 <= a < len(q["perm"])):
                    raise CertError("Câu trả lời không hợp lệ.")
                chosen = None if a is None else q["perm"][a]
                ok = chosen == q["answer"]
                correct += ok
                review.append({"n": i + 1, "question": q["question"], "correct": ok,
                               "chosen": None if chosen is None else q["options"][chosen],
                               "answer": q["options"][q["answer"]], "explain": q.get("explain", "")})
            total = len(items)
            score = round(correct * 100 / total) if total else 0
            spec = EXAMS[level]
            passed = not late and score >= spec.pass_score
            status = "expired" if late else "passed" if passed else "failed"
            c.execute("UPDATE cert_exam_attempts SET status = ?, submitted_at = ?, answers = ?, score = ?, correct = ?, "
                      "total = ? WHERE id = ?", (status, _iso(now), json.dumps(answers), score, correct, total, attempt_id))
            cert = None
            if passed and not preview:
                cert = self._issue(c, level, score, now)
        return {"id": attempt_id, "level": level, "preview": preview, "status": status, "late": late, "score": score,
                "correct": correct, "total": total, "pass_score": spec.pass_score, "passed": passed,
                "certificate": cert, "retry_hours": RETRY_HOURS, "review": review}

    def _issue(self, c: Conn, level: int, score: int, now: datetime) -> dict[str, Any]:
        f = self.facts(c)
        if level in f.issued:
            return f.issued[level]
        stats = stats_of(level, f, score)
        cid = c.insert("INSERT INTO user_certificates (user_key, level, code, issued_at, exam_score, stats) "
                       "VALUES (?, ?, ?, ?, ?, ?)", (self.user, level, f"tam-{self.user}-{level}", _iso(now), score,
                                                     json.dumps(stats, ensure_ascii=False)))
        code = f"MMA-{now.year}-{cid:05d}"
        c.execute("UPDATE user_certificates SET code = ? WHERE id = ?", (code, cid))
        name = TIERS[level][0]
        nt.push(c, self.user, "journey", "certificate", f"Bạn đạt chứng nhận Cấp {level}",
                f"{name}: bài thi tổng hợp {score}/100. Xem và tải bằng ở trang Chứng nhận.",
                key=f"certificate:{level}", at=now, data={"level": level, "code": code, "score": score},
                link="/hanh-trinh/chung-nhan")
        return {"level": level, "code": code, "issued_at": _iso(now), "exam_score": score, "stats": stats,
                "print_name": "", "show_name": False}

    def exam_result(self, attempt_id: int) -> dict[str, Any]:
        """Trạng thái một lượt thi (để mở lại trang thi sau khi tải lại trình duyệt)."""
        now = self.now()
        with self._conn(write=True) as c:
            self._expire(c, now)
            row = c.execute("SELECT id, level, preview, started_at, deadline, items, status FROM cert_exam_attempts "
                            "WHERE id = ? AND user_key = ?", (attempt_id, self.user)).fetchone()
        if not row:
            raise CertNotFound("Không có lượt thi này.")
        return self._public_exam(row)

    # ----------------------------------------------------------- chứng nhận

    def update(self, level: int, *, print_name: str | None = None, show_name: bool | None = None) -> dict[str, Any]:
        """Sửa họ tên in trên bằng và lựa chọn hiện tên ở trang xác minh công khai."""
        name = None
        if print_name is not None:
            name = " ".join(print_name.split())
            if len(name) > NAME_MAX:
                raise CertError(f"Họ tên tối đa {NAME_MAX} ký tự.")
            if any(ch in name for ch in "<>{}[]\\/@#$%^*=|~`\""):
                raise CertError("Họ tên chỉ gồm chữ, khoảng trắng và dấu chấm, gạch ngang.")
        with self._conn(write=True) as c:
            row = c.execute("SELECT id FROM user_certificates WHERE user_key = ? AND level = ?",
                            (self.user, level)).fetchone()
            if not row:
                raise CertNotFound("Bạn chưa có chứng nhận cấp này.")
            if name is not None:
                c.execute("UPDATE user_certificates SET print_name = ? WHERE id = ?", (name, row[0]))
            if show_name is not None:
                c.execute("UPDATE user_certificates SET show_name = ? WHERE id = ?", (bool(show_name), row[0]))
            f = Facts()
            self._exams(c, f)
        return f.issued[level]


def verify(db: Database, code: str) -> dict[str, Any] | None:
    """Trang xác minh công khai (mã QR trên bằng): cấp, ngày cấp, chỉ số; họ tên chỉ khi người nhận tự bật."""
    code = code.strip().upper()
    if not code.startswith("MMA-") or len(code) > 24:
        return None
    with db.connect() as c:
        r = c.execute("SELECT level, code, issued_at, exam_score, stats, print_name, show_name FROM user_certificates "
                      "WHERE code = ?", (code,)).fetchone()
    if not r:
        return None
    name, en = TIERS[int(r[0])]
    return {"level": int(r[0]), "name": name, "en": en, "code": r[1], "issued_at": r[2], "exam_score": int(r[3]),
            "stats": json.loads(r[4]), "holder": r[5] if r[6] and r[5] else None}
