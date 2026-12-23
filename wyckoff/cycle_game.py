"""Vòng Quay Khủng Hoảng (Market Cycle Survivor, #103, docs/games.md#vòng-quay-khủng-hoảng), luật bản 2 (`RULES`).

Mỗi ván là 8 quý của một chu kỳ kinh tế hư cấu: Phục hồi -> Bùng nổ -> Lạm phát -> Khủng hoảng -> Tạo đáy. Server bốc cả
ván lúc bắt đầu và giữ kín: 8 sự kiện theo thứ tự pha (mỗi pha 1 hoặc 2 quý, không lặp), quý nào đi ngược kịch bản
(`REVERSE_P`), manh mối của quý (đúng `TIP_ACCURACY`), hai cú sốc giữa quý và lợi suất thật đã cộng nhiễu.

Trình duyệt chỉ nhận tiêu đề tin, ba mức (lãi suất, giá cả, hưng phấn) và manh mối. Tên pha, mã sự kiện, quý có cú sốc hay
không và lợi suất chỉ trả về sau khi chốt. Quý có cú sốc thì chốt xong server ghi tỷ trọng đang chờ kèm giờ hiện, người
chơi có `SHOCK_SECONDS` giây để chọn; quá giờ (cộng `SHOCK_GRACE` giây độ trễ mạng) thì server coi là giữ nguyên.

Tiền là số nguyên đồng (.claude/rules/money.md): vốn 1.000.000.000 đ, tiền từng lớp = NAV × tỷ trọng (lớp cuối nhận phần
dư), lãi lỗ làm tròn tới đồng ROUND_HALF_UP. Đổi tỷ trọng tốn `FEE_PCT` trên phần vốn chuyển lớp (quý 1 lập danh mục
không tính). Max Drawdown đo trên NAV cuối mỗi quý. Mốc so sánh là Chia đều 25% cân bằng lại mỗi quý, không tính phí.

Hết 8 quý thì xếp danh hiệu theo mức hơn Chia đều và sụt giảm, ghi Hạt Mầm vào sổ chung `game_seeds` (của
`wyckoff/pulse.py`, chỉ thêm dòng, `ref` duy nhất theo ván), tối đa `DAILY_REWARDS` ván được thưởng mỗi ngày (giờ Việt
Nam). Trò chơi mô phỏng, chỉ mô tả kết quả, không khuyến nghị mua bán (bất biến 6).
"""
from __future__ import annotations

import json
import random
import secrets
from dataclasses import dataclass
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Callable

from wyckoff import arcade, pulse
from wyckoff.db import Database, add_column_step, sql_step

RULES = arcade.CYCLE_RULES      # bản luật ghi vào ván và lượt chơi; bản cũ không vào kỷ lục, bảng xếp hạng
CAPITAL_VND = 1_000_000_000
QUARTERS = 8
ASSETS = ("growth", "defensive", "haven", "cash")
DIVIDEND_PCT = 1.5
WEIGHT_STEP = 5
DAILY_REWARDS = 3
SOURCE = "cycle"
PHASES = ("recovery", "boom", "inflation", "crisis", "bottom")
PHASE_LABEL = {"recovery": "Phục hồi", "boom": "Bùng nổ", "inflation": "Lạm phát", "crisis": "Khủng hoảng", "bottom": "Tạo đáy"}
DOWN_PHASES = ("inflation", "crisis")
# Biên độ nhiễu (điểm %) cộng vào lợi suất cơ sở của từng lớp; tiền mặt không có nhiễu
NOISE = {"growth": 3.0, "defensive": 1.5, "haven": 2.0}

REVERSE_P = 0.32            # xác suất một quý đi ngược kịch bản của pha
TIP_ACCURACY = 0.8          # manh mối nói đúng quý đi thuận hay ngược
FEE_PCT = Decimal("0.3")    # phí trên phần vốn chuyển từ lớp này sang lớp khác
# Lợi suất cơ sở khi đi ngược (phòng thủ đã gồm cổ tức): pha thuận lợi mà giảm, pha khó khăn mà hồi
REVERSED = {False: {"growth": -11.0, "defensive": -1.5, "haven": 4.0}, True: {"growth": 9.0, "defensive": 2.5, "haven": -7.0}}
# (pha khó khăn, đi ngược) -> manh mối
TIPS = {(False, False): "Dòng tiền vẫn vào đều", (False, True): "Quỹ lớn đang lặng lẽ bán ra",
        (True, False): "Lực bán vẫn còn mạnh", (True, True): "Lực bán đang cạn dần"}

SHOCK_SECONDS = 10
SHOCK_GRACE = 3
SHOCK_REAL_PCT = -14.0      # cú sốc có thật: Tăng trưởng mất thêm
SHOCK_RUMOR_PCT = 12.0      # chỉ là tin đồn: Tăng trưởng bật lại
SHOCK_ACCURACY = 0.85       # tin chính thức thì cú sốc có thật, tin đồn thì không
SHOCK_BUY = 20              # Mua thêm: chuyển tối đa 20% từ Tiền mặt sang Tăng trưởng
CHOICES = ("cut", "hold", "buy")
SHOCKS = {
    True: ("Một ngân hàng lớn chính thức xin hoãn trả nợ", "Sàn công bố hàng loạt tài khoản vay bị bán giải chấp",
           "Cơ quan quản lý xác nhận khởi tố lãnh đạo một tập đoàn lớn"),
    False: ("Tin đồn bán tháo lan khắp mạng, chưa ai xác nhận", "Tài khoản ẩn danh tung tin một quỹ lớn sắp đóng cửa",
            "Ảnh chụp văn bản lạ lan truyền trong các nhóm chat"),
}

MASTER_EDGE, MASTER_MAX_DD, MASTER_MAX_WEIGHT = 20.0, 7.0, 60
MANAGER_EDGE, MANAGER_MAX_DD = 8.0, 15.0
SURVIVOR_EDGE = -3.0
TITLES = (
    # (mã, tên, Hạt Mầm, mô tả điều kiện)
    ("master", "Bậc Thầy Chu Kỳ", 25, "Hơn Chia đều từ 20 điểm %, sụt giảm không quá 7%, không dồn quá 60% vào một lớp"),
    ("manager", "Nhà Quản Lý Quỹ Bản Lĩnh", 15, "Hơn Chia đều từ 8 điểm %, sụt giảm không quá 15%"),
    ("survivor", "Người Sống Sót Qua Bão", 10, "Không lỗ và không kém Chia đều quá 3 điểm %"),
    ("lesson", "Bài Học Quản Trị Rủi Ro", 5, "Lỗ vốn, hoặc kém Chia đều quá 3 điểm %"),
)


@dataclass(frozen=True)
class Event:
    id: str
    phase: str
    title: str
    rate: int              # mức lãi suất 1 thấp, 2 vừa, 3 cao
    price: int             # mức giá cả (lạm phát) 1..3
    mood: int              # mức hưng phấn của đám đông 1..3
    deposit_rate: float    # lãi tiết kiệm ngắn hạn, %/năm (tiền mặt nhận 1/4 mỗi quý)
    note: str              # bài học của sự kiện, chỉ hiện sau khi chốt
    growth: float          # lợi suất cơ sở của quý khi đi thuận, %
    defensive: float       # giá cổ phiếu phòng thủ, chưa gồm cổ tức
    haven: float


EVENTS: tuple[Event, ...] = (
    Event("ha-lai-suat", "recovery", "Ngân hàng Trung ương hạ mạnh lãi suất", 1, 1, 2, 4.0,
          "Khi tiền rẻ quay lại, nhóm tăng trưởng thường hồi phục sớm và mạnh nhất.", 22, 8, 2),
    Event("goi-tai-khoa", "recovery", "Hàng loạt dự án hạ tầng khởi công", 1, 1, 2, 4.4,
          "Đầu tư công thường lan tỏa dần từ xây dựng sang tiêu dùng.", 14, 2, -3),
    Event("loi-nhuan-bung-no", "boom", "Doanh nghiệp báo lãi kỷ lục, vốn ngoại đổ vào", 1, 2, 3, 4.4,
          "Giai đoạn bùng nổ, tài sản an toàn thường bị bỏ quên.", 16, 1, -5),
    Event("sot-cong-nghe", "boom", "Nhà nhà mở tài khoản, cổ phiếu công nghệ lên cơn sốt", 1, 2, 3, 4.0,
          "Khi đám đông hưng phấn tột độ, rủi ro điều chỉnh thường đã tích tụ.", 20, -1, -6),
    Event("tin-dung-nong", "boom", "Nhà đất sôi động, tín dụng tăng nhanh nhất 5 năm", 2, 2, 3, 4.8,
          "Tín dụng tăng quá nóng thường kéo theo áp lực giá cả ở các quý sau.", 14, 1, -3),
    Event("lam-phat-dinh", "inflation", "Giá xăng, thép, phân bón cùng lập đỉnh", 2, 3, 2, 6.0,
          "Giá cả leo thang thường làm vàng sáng giá, còn cổ phiếu định giá cao bị bán ra.", -12, 3, 16),
    Event("soc-gia-dau", "inflation", "Xung đột làm giá dầu tăng vọt, thiếu hàng khắp nơi", 2, 3, 1, 5.6,
          "Bất ổn địa chính trị thường đẩy dòng tiền tìm tới kênh trú ẩn.", -8, -1, 10),
    Event("tang-lai-suat", "crisis", "Lãi suất tăng sốc, doanh nghiệp vay đắt hẳn lên", 3, 3, 1, 8.0,
          "Khi lãi suất đảo chiều tăng, dòng tiền thường rút khỏi nhóm định giá cao.", -15, -5, 4),
    Event("soc-thanh-khoan", "crisis", "Công ty lớn chậm trả nợ trái phiếu, ngân hàng siết vay", 3, 2, 1, 10.0,
          "Trong khủng hoảng niềm tin, tiền mặt và tài sản an toàn thường giữ giá tốt nhất.", -25, -6, 10),
    Event("suy-thoai-xuat-khau", "crisis", "Xuất khẩu giảm ba quý liền, nhà máy cắt việc", 3, 2, 1, 8.4,
          "Khi kinh tế suy thoái, cổ phiếu phòng thủ thường giữ giá tốt hơn nhóm tăng trưởng.", -14, -3, 6),
    Event("lam-phat-ha-nhiet", "bottom", "Giá cả hạ nhiệt, tin xấu vẫn còn", 3, 1, 1, 7.2,
          "Thị trường thường tạo đáy trước khi tin tốt xuất hiện rõ ràng.", 11, 2, -2),
    Event("dinh-gia-day", "bottom", "Cổ phiếu rẻ nhất 10 năm, chẳng ai còn muốn nhắc", 2, 1, 1, 6.8,
          "Sợ hãi tột độ và nguồn cung cạn kiệt thường là dấu hiệu giai đoạn tích lũy.", 14, 1, -3),
)
EVENT_BY_ID = {e.id: e for e in EVENTS}

MIGRATIONS = [
    sql_step(1, "ván Vòng Quay Khủng Hoảng",
             """CREATE TABLE IF NOT EXISTS cycle_runs (
                 id TEXT PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 plan TEXT NOT NULL,
                 allocs TEXT NOT NULL DEFAULT '[]',
                 quarter INTEGER NOT NULL DEFAULT 0,
                 final_nav BIGINT,
                 return_pct DOUBLE PRECISION,
                 max_dd_pct DOUBLE PRECISION,
                 title TEXT,
                 seeds INTEGER,
                 created TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 finished TEXT)""",
             "CREATE INDEX IF NOT EXISTS cycle_runs_user ON cycle_runs (user_key, created)"),
    # Ván của luật cũ giữ nguyên với rules = 1: không chơi tiếp, không tính kỷ lục, chỉ tính lượt thưởng trong ngày
    add_column_step(2, "bản luật của ván Vòng Quay", "cycle_runs", "rules", "INTEGER NOT NULL DEFAULT 1"),
    # {"weights", "guess", "shown"}: tỷ trọng đã chốt, đang chờ chọn cách xử lý cú sốc
    add_column_step(3, "cú sốc đang chờ chọn của Vòng Quay", "cycle_runs", "pending", "TEXT"),
]


def ensure(db: Database) -> None:
    pulse.ensure(db)            # bảng game_seeds dùng chung
    arcade.ensure(db)           # game_plays của Sảnh Gieo Hạt
    db.migrate("cycle", MIGRATIONS)


class CycleError(ValueError):
    """Tỷ trọng sai, ván không có hoặc đã xong: 422 / 404."""


class CycleConflict(RuntimeError):
    """Gửi lại tỷ trọng của quý đã chốt (bấm hai lần, hai tab): 409."""


# ------------------------------------------------------------------ chuỗi sự kiện và lợi suất


def phase_counts(rng: random.Random) -> list[int]:
    """Số quý của 5 pha, mỗi pha 1 hoặc 2, tổng 8: ba pha 2 quý, hai pha 1 quý. Pha chỉ có 2 sự kiện thì tối đa 2."""
    two = set(rng.sample(range(len(PHASES)), QUARTERS - len(PHASES)))
    return [2 if i in two else 1 for i in range(len(PHASES))]


def draw_plan(rng: random.Random) -> list[dict[str, Any]]:
    """8 quý theo thứ tự pha: sự kiện, đi ngược hay không, manh mối, cú sốc (một ở quý 2-3, một ở quý 5-6) và lợi suất
    thật của từng lớp (%, đã cộng nhiễu và tác động của cú sốc)."""
    shocks = {rng.randint(2, 3), rng.randint(5, 6)}
    plan: list[dict[str, Any]] = []
    for phase, n in zip(PHASES, phase_counts(rng)):
        down = phase in DOWN_PHASES
        for e in rng.sample([e for e in EVENTS if e.phase == phase], n):
            rev = rng.random() < REVERSE_P
            base = REVERSED[down] if rev else {"growth": e.growth, "defensive": e.defensive + DIVIDEND_PCT, "haven": e.haven}
            returns = {k: round(base[k] + rng.uniform(-NOISE[k], NOISE[k]), 1) for k in NOISE}
            returns["cash"] = round(e.deposit_rate / 4, 2)
            honest = rng.random() < TIP_ACCURACY
            shock = None
            if len(plan) + 1 in shocks:
                real = rng.random() < 0.5
                official = real if rng.random() < SHOCK_ACCURACY else not real
                shock = {"real": real, "title": rng.choice(SHOCKS[official])}
                returns["growth"] = round(returns["growth"] + (SHOCK_REAL_PCT if real else SHOCK_RUMOR_PCT), 1)
            plan.append({"event": e.id, "reversed": rev, "tip": TIPS[(down, rev if honest else not rev)],
                         "shock": shock, "returns": returns})
    return plan


def _round_vnd(x: Decimal) -> int:
    return int(x.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def split(nav: int, weights: dict[str, int]) -> dict[str, int]:
    """Tiền từng lớp theo tỷ trọng (đồng), lớp cuối có tỷ trọng nhận phần dư để tổng đúng bằng NAV."""
    out = {k: nav * weights[k] // 100 for k in ASSETS}
    last = [k for k in ASSETS if weights[k] > 0][-1]
    out[last] += nav - sum(out.values())
    return out


def apply_quarter(nav: int, weights: dict[str, int], returns: dict[str, float]) -> tuple[dict[str, int], dict[str, int], int]:
    """(tiền từng lớp đầu quý, lãi lỗ từng lớp, NAV cuối quý), số nguyên đồng."""
    amounts = split(nav, weights)
    pnl = {k: _round_vnd(Decimal(amounts[k]) * Decimal(str(returns[k])) / 100) for k in ASSETS}
    return amounts, pnl, nav + sum(pnl.values())


def pct(a: int, base: int) -> float:
    return round((a - base) / base * 100, 2)


def max_drawdown(navs: list[int]) -> float:
    """Sụt giảm lớn nhất từ đỉnh, % (số dương), trên NAV cuối mỗi quý kể cả vốn ban đầu."""
    peak, worst = navs[0], 0.0
    for v in navs:
        peak = max(peak, v)
        worst = max(worst, (peak - v) / peak * 100)
    return round(worst, 2)


def benchmark(plan: list[dict[str, Any]], weights: dict[str, int], upto: int) -> list[int]:
    """NAV của danh mục tỷ trọng cố định (cân bằng lại mỗi quý, không tính phí) qua `upto` quý đầu."""
    navs = [CAPITAL_VND]
    for q in plan[:upto]:
        navs.append(apply_quarter(navs[-1], weights, q["returns"])[2])
    return navs


EQUAL = {k: 25 for k in ASSETS}


def turnover(a: dict[str, int], b: dict[str, int]) -> int:
    """Phần vốn chuyển lớp, % NAV (mỗi đồng bán ra và mua vào chỉ tính một lần)."""
    return sum(abs(a[k] - b[k]) for k in ASSETS) // 2


def fee_of(nav: int, moved_pct: int) -> int:
    return _round_vnd(Decimal(nav) * moved_pct / 100 * FEE_PCT / 100)


def after_shock(weights: dict[str, int], choice: str) -> dict[str, int]:
    """Tỷ trọng sau khi xử lý cú sốc: bán nửa Tăng trưởng (làm tròn lên bước 5%), giữ nguyên, hoặc mua thêm bằng tiền mặt."""
    w = dict(weights)
    if choice == "cut":
        move = -(-w["growth"] // (2 * WEIGHT_STEP)) * WEIGHT_STEP
        w["growth"] -= move
        w["cash"] += move
    elif choice == "buy":
        move = min(SHOCK_BUY, w["cash"])
        w["cash"] -= move
        w["growth"] += move
    return w


def title_of(edge: float, return_pct: float, max_dd_pct: float, top_weight: int) -> tuple[str, str, int, str]:
    """Danh hiệu theo mức hơn Chia đều (điểm %), lợi nhuận, sụt giảm và tỷ trọng lớn nhất từng dồn vào một lớp."""
    if edge >= MASTER_EDGE and max_dd_pct <= MASTER_MAX_DD and top_weight <= MASTER_MAX_WEIGHT:
        return TITLES[0]
    if edge >= MANAGER_EDGE and max_dd_pct <= MANAGER_MAX_DD:
        return TITLES[1]
    if return_pct >= 0 and edge >= SURVIVOR_EDGE:
        return TITLES[2]
    return TITLES[3]


def check_weights(raw: dict[str, Any]) -> dict[str, int]:
    try:
        w = {k: int(raw[k]) for k in ASSETS}
    except (KeyError, TypeError, ValueError):
        raise CycleError("Cần tỷ trọng của đủ 4 lớp tài sản.") from None
    if any(v < 0 or v > 100 or v % WEIGHT_STEP for v in w.values()):
        raise CycleError(f"Tỷ trọng mỗi lớp từ 0% tới 100%, bước {WEIGHT_STEP}%.")
    if sum(w.values()) != 100:
        raise CycleError("Tổng tỷ trọng phải đúng bằng 100%.")
    return w


def play(plan: list[dict[str, Any]], allocs: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[int], list[int]]:
    """Tính lại các quý đã chơi: (kết quả từng quý, NAV, NAV Chia đều), số nguyên đồng.

    Mỗi phần tử của `allocs`: `weights` lúc chốt, `guess` pha người chơi đoán, `choice` cách xử lý cú sốc (nếu có)."""
    navs, equal = [CAPITAL_VND], benchmark(plan, EQUAL, len(allocs))
    history: list[dict[str, Any]] = []
    prev: dict[str, int] | None = None
    for i, a in enumerate(allocs):
        q, e, before = plan[i], EVENT_BY_ID[plan[i]["event"]], navs[-1]
        w = after_shock(a["weights"], a.get("choice") or "hold")
        moved = turnover(a["weights"], w) + (turnover(prev, a["weights"]) if prev else 0)
        fee = fee_of(before, moved)
        amounts, pnl, nav = apply_quarter(before - fee, w, q["returns"])
        shock = q["shock"] and {**q["shock"], "choice": a["choice"], "growth_pct": SHOCK_REAL_PCT if q["shock"]["real"] else SHOCK_RUMOR_PCT}
        mine, base = pct(nav, before), pct(equal[i + 1], equal[i])
        history.append({
            "quarter": i + 1, "title": e.title, "phase": e.phase, "phase_label": PHASE_LABEL[e.phase], "note": e.note,
            "reversed": q["reversed"], "shock": shock, "guess": a.get("guess"),
            "guess_ok": None if a.get("guess") is None else a["guess"] == e.phase,
            "weights": w, "top_weight": max(a["weights"].values()), "returns": q["returns"], "amounts": amounts,
            "pnl": pnl, "fee": fee, "pnl_total": nav - before, "nav_before": before, "nav": nav,
            "quarter_pct": mine, "equal_pct": base, "edge_pct": round(mine - base, 2),
        })
        navs.append(nav)
        prev = w
    return history, navs, equal


# ------------------------------------------------------------------ store


def _news(q: dict[str, Any], quarter: int) -> dict[str, Any]:
    """Bản tin trước khi chốt: không có mã sự kiện, pha, cú sốc hay lợi suất."""
    e = EVENT_BY_ID[q["event"]]
    return {"quarter": quarter, "title": e.title, "rate": e.rate, "price": e.price, "mood": e.mood, "tip": q["tip"]}


class CycleStore:
    def __init__(self, db: Database, now: Callable[[], datetime], *, rng: Callable[[], random.Random] | None = None) -> None:
        self.db = db
        self.now = now
        self.rng = rng or (lambda: random.Random(secrets.randbits(64)))

    def _conn(self) -> Any:
        ensure(self.db)
        return self.db.connect()

    # -------------------------------------------------------------- đọc

    def _row(self, c: Any, user: str, run_id: str) -> dict[str, Any]:
        r = c.execute("SELECT id, plan, allocs, quarter, finished, title, seeds, pending FROM cycle_runs "
                      "WHERE id = ? AND user_key = ? AND rules = ?", (run_id, user, RULES)).fetchone()
        if r is None:
            raise CycleError("Không tìm thấy ván chơi.")
        return {"id": r[0], "plan": json.loads(r[1]), "allocs": json.loads(r[2]), "quarter": int(r[3]),
                "finished": r[4], "title": r[5], "seeds": r[6], "pending": json.loads(r[7]) if r[7] else None}

    def seeds(self, user: str) -> int:
        with self._conn() as c:
            r = c.execute("SELECT COALESCE(SUM(amount), 0) FROM game_seeds WHERE user_key = ?", (user,)).fetchone()
        return int(r[0])

    def _rewarded_today(self, c: Any, user: str) -> int:
        today = self.now().date().isoformat()
        r = c.execute("SELECT COUNT(*) FROM cycle_runs WHERE user_key = ? AND seeds > 0 AND finished >= ?",
                      (user, today)).fetchone()
        return int(r[0])

    def home(self, user: str) -> dict[str, Any]:
        """Sảnh: Hạt Mầm, lượt thưởng còn trong ngày, kỷ lục, ván đang dở (nếu có)."""
        with self._conn() as c:
            left = max(0, DAILY_REWARDS - self._rewarded_today(c, user))
            best = c.execute("SELECT MAX(return_pct) FROM cycle_runs WHERE user_key = ? AND finished IS NOT NULL AND rules = ?",
                             (user, RULES)).fetchone()[0]
            active = c.execute("SELECT id FROM cycle_runs WHERE user_key = ? AND finished IS NULL AND rules = ? "
                               "ORDER BY created DESC LIMIT 1", (user, RULES)).fetchone()
            run = self._row(c, user, active[0]) if active else None
        return {"seeds": self.seeds(user), "rewards_left": left, "daily_rewards": DAILY_REWARDS,
                "best_pct": None if best is None else float(best), "active": self.view(run) if run else None,
                "rules": self.rules()}

    @staticmethod
    def rules() -> dict[str, Any]:
        return {"capital": CAPITAL_VND, "quarters": QUARTERS, "step": WEIGHT_STEP, "fee_pct": float(FEE_PCT),
                "titles": [{"id": t[0], "label": t[1], "seeds": t[2], "rule": t[3]} for t in TITLES]}

    def _shock_left(self, pending: dict[str, Any]) -> float:
        """Số giây còn lại để chọn, theo giờ server (âm khi đã quá giờ)."""
        return SHOCK_SECONDS - (self.now() - datetime.fromisoformat(pending["shown"])).total_seconds()

    def view(self, run: dict[str, Any]) -> dict[str, Any]:
        """Trạng thái ván: quý đã chơi (đủ lợi suất), bản tin quý đang chơi (không lợi suất), hai đường NAV."""
        plan, q, pending = run["plan"], run["quarter"], run.get("pending")
        history, navs, equal = play(plan, run["allocs"])
        nav, dd = navs[-1], max_drawdown(navs)
        out: dict[str, Any] = {
            "id": run["id"], "quarter": q, "quarters": QUARTERS, "capital": CAPITAL_VND, "nav": nav,
            "return_pct": pct(nav, CAPITAL_VND), "max_dd_pct": dd,
            "weights": pending["weights"] if pending else history[-1]["weights"] if history else EQUAL, "history": history,
            # % so với vốn ban đầu của từng đường, cho biểu đồ (giao diện không tự chia)
            "series": {"nav_pct": [pct(v, CAPITAL_VND) for v in navs], "equal_pct": [pct(v, CAPITAL_VND) for v in equal]},
            "news": None if q >= QUARTERS else _news(plan[q], q + 1),
            "shock": None if not pending else {"title": plan[q]["shock"]["title"], "guess": pending["guess"], "seconds": SHOCK_SECONDS,
                                               "left": round(min(SHOCK_SECONDS, max(0.0, self._shock_left(pending))), 1)},
            "finished": None,
        }
        if q >= QUARTERS:
            equal_pct = pct(equal[-1], CAPITAL_VND)
            edge = round(out["return_pct"] - equal_pct, 2)
            t = title_of(edge, out["return_pct"], dd, max(h["top_weight"] for h in history))
            out["finished"] = {"title_id": t[0], "title": t[1], "title_rule": t[3], "seeds": run["seeds"] or 0,
                               "rewarded": bool(run["seeds"]), "equal_pct": equal_pct, "edge_pct": edge, "nav": nav,
                               "guessed": sum(1 for h in history if h["guess_ok"])}
        return out

    # -------------------------------------------------------------- ghi

    def start(self, user: str) -> dict[str, Any]:
        """Ván mới; ván đang dở (nếu có) bị bỏ, không thưởng."""
        now = self.now().isoformat(timespec="seconds")
        run = {"id": secrets.token_urlsafe(12), "plan": draw_plan(self.rng()), "allocs": [], "quarter": 0,
               "finished": None, "title": None, "seeds": None, "pending": None}
        with self._conn() as c:
            c.execute("UPDATE cycle_runs SET finished = ?, updated = ?, seeds = 0 WHERE user_key = ? AND finished IS NULL",
                      (now, now, user))
            c.execute("INSERT INTO cycle_runs (id, user_key, plan, rules, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
                      (run["id"], user, json.dumps(run["plan"]), RULES, now, now))
        return self.view(run)

    def _open(self, c: Any, user: str, run_id: str, quarter: int) -> dict[str, Any]:
        c.lock(f"cycle:{run_id}")
        run = self._row(c, user, run_id)
        if run["finished"]:
            raise CycleConflict("Ván này đã kết thúc.")
        if quarter != run["quarter"] + 1:
            raise CycleConflict("Quý này đã được chốt, tải lại ván để tiếp tục.")
        return run

    def allocate(self, user: str, run_id: str, quarter: int, raw: dict[str, Any], guess: str | None = None) -> dict[str, Any]:
        """Chốt tỷ trọng quý `quarter` (1..8) kèm pha đoán. Quý có cú sốc thì chưa có kết quả: trả `shock`, chờ `resolve`."""
        weights = check_weights(raw)
        if guess is not None and guess not in PHASES:
            raise CycleError("Pha dự đoán không hợp lệ.")
        with self._conn() as c:
            run = self._open(c, user, run_id, quarter)
            if run["pending"]:
                raise CycleConflict("Quý này đã được chốt, tải lại ván để tiếp tục.")
            if run["plan"][run["quarter"]]["shock"]:
                now = self.now()
                run["pending"] = {"weights": weights, "guess": guess, "shown": now.isoformat()}
                c.execute("UPDATE cycle_runs SET pending = ?, updated = ? WHERE id = ?",
                          (json.dumps(run["pending"]), now.isoformat(timespec="seconds"), run_id))
                return self.view(run)
            extra = self._settle(c, user, run, {"weights": weights, "guess": guess, "choice": None})
        return self._result(user, run, extra)

    def resolve(self, user: str, run_id: str, quarter: int, choice: str) -> dict[str, Any]:
        """Chọn cách xử lý cú sốc rồi tính kết quả quý; quá giờ theo đồng hồ server thì coi là giữ nguyên."""
        if choice not in CHOICES:
            raise CycleError("Lựa chọn không hợp lệ.")
        with self._conn() as c:
            run = self._open(c, user, run_id, quarter)
            pending = run["pending"]
            if not pending:
                raise CycleConflict("Quý này không có cú sốc đang chờ, tải lại ván để tiếp tục.")
            if self._shock_left(pending) < -SHOCK_GRACE:
                choice = "hold"
            extra = self._settle(c, user, run, {"weights": pending["weights"], "guess": pending["guess"], "choice": choice})
        return self._result(user, run, extra)

    def _result(self, user: str, run: dict[str, Any], extra: dict[str, Any]) -> dict[str, Any]:
        return {**self.view(run), **extra, "seeds_total": self.seeds(user)}

    def _settle(self, c: Any, user: str, run: dict[str, Any], alloc: dict[str, Any]) -> dict[str, Any]:
        """Ghi quý vừa chốt trong giao dịch đang mở. Quý cuối: xếp danh hiệu, ghi Hạt Mầm nếu còn lượt thưởng, Giọt Sương."""
        now, run_id = self.now().isoformat(timespec="seconds"), run["id"]
        run["allocs"].append(alloc)
        run["quarter"] += 1
        run["pending"] = None
        c.execute("UPDATE cycle_runs SET allocs = ?, quarter = ?, pending = NULL, updated = ? WHERE id = ?",
                  (json.dumps(run["allocs"]), run["quarter"], now, run_id))
        if run["quarter"] < QUARTERS:
            return {"dew": 0, "dew_note": None}
        v = self.view(run)
        f = v["finished"]
        tier = next(t for t in TITLES if t[0] == f["title_id"])
        # Khóa theo người dùng trước khi đếm lượt thưởng: hai ván kết thúc cùng lúc không vượt trần ngày
        c.lock(f"arcade:{user}")
        seeds = tier[2] if self._rewarded_today(c, user) < DAILY_REWARDS else 0
        ref = f"cycle:{run_id}"
        if seeds:
            c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, ?) "
                      "ON CONFLICT (user_key, ref) DO NOTHING", (user, SOURCE, ref, seeds, now))
            arcade.seed_bonus(c, user, ref, seeds, self.now())
        arcade.record_play(c, user, "cycle", ref, score=v["return_pct"], won=tier[0] in ("master", "manager"), seeds=seeds,
                           detail={"title": tier[0], "max_dd_pct": v["max_dd_pct"], "edge_pct": f["edge_pct"], "rules": RULES}, now=now)
        c.execute("UPDATE cycle_runs SET finished = ?, final_nav = ?, return_pct = ?, max_dd_pct = ?, title = ?, "
                  "seeds = ? WHERE id = ?", (now, v["nav"], v["return_pct"], v["max_dd_pct"], tier[0], seeds, run_id))
        run.update(finished=now, title=tier[0], seeds=seeds)
        dew, note = arcade.grant_dew(c, user, "cycle", ref, arcade.DEW_CYCLE_TIER.get(tier[0], 0), now=self.now())
        return {"dew": dew, "dew_note": note}
