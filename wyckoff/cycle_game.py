"""Vòng Quay Khủng Hoảng (Market Cycle Survivor, #103, docs/games.md#vòng-quay-khủng-hoảng).

Mỗi ván là 8 quý của một chu kỳ kinh tế hư cấu: Phục hồi -> Bùng nổ -> Lạm phát -> Thắt chặt / Khủng hoảng -> Tạo đáy.
Server bốc 8 sự kiện trong `EVENTS` theo đúng thứ tự pha (mỗi pha 1 hoặc 2 quý, không lặp sự kiện), rồi cộng nhiễu ngẫu
nhiên vào lợi suất cơ sở. Lợi suất thật của quý chỉ trả về sau khi người chơi chốt tỷ trọng quý đó, nên không xem
trước được; trình duyệt chỉ nhận bản tin (tiêu đề, lãi suất, CPI, tâm lý, lưu ý).

Tiền là số nguyên đồng (.claude/rules/money.md): vốn 1.000.000.000 đ, tiền từng lớp = NAV × tỷ trọng (lớp cuối nhận phần
dư), lãi lỗ làm tròn tới đồng ROUND_HALF_UP. Cổ phiếu phòng thủ cộng cổ tức `DIVIDEND_PCT` mỗi quý; tiền mặt hưởng lãi
tiết kiệm của quý (lãi suất năm / 4). Max Drawdown đo trên NAV cuối mỗi quý. Hai đường tham chiếu dùng cùng lợi suất:
gửi tiết kiệm thuần túy (100% tiền mặt) và chia đều 25% cân bằng lại mỗi quý.

Hết 8 quý thì xếp danh hiệu và ghi Hạt Mầm vào sổ chung `game_seeds` (của `wyckoff/pulse.py`, chỉ thêm dòng, `ref` duy
nhất theo ván), tối đa `DAILY_REWARDS` ván được thưởng mỗi ngày (giờ Việt Nam). Trò chơi mô phỏng, câu nhận xét của Cố
vấn Paper2Pro do code chọn theo số liệu của quý, không phải khuyến nghị mua bán (bất biến 6).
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
from wyckoff.db import Database, sql_step
from wyckoff.fmt import vn_num

CAPITAL_VND = 1_000_000_000
QUARTERS = 8
ASSETS = ("growth", "defensive", "haven", "cash")
ASSET_LABEL = {
    "growth": "Cổ phiếu Tăng trưởng",
    "defensive": "Cổ phiếu Phòng thủ & Cổ tức",
    "haven": "Vàng & Trái phiếu Chính phủ",
    "cash": "Tiền mặt (tiết kiệm)",
}
DIVIDEND_PCT = 1.5
WEIGHT_STEP = 5
DAILY_REWARDS = 3
SOURCE = "cycle"
PHASES = ("recovery", "boom", "inflation", "crisis", "bottom")
PHASE_LABEL = {"recovery": "Phục hồi", "boom": "Bùng nổ", "inflation": "Lạm phát", "crisis": "Thắt chặt / Khủng hoảng",
               "bottom": "Tạo đáy"}
# Biên độ nhiễu (điểm %) cộng vào lợi suất cơ sở của từng lớp; tiền mặt không có nhiễu
NOISE = {"growth": 3.0, "defensive": 1.5, "haven": 2.0}

TITLES = (
    # (mã, tên, Hạt Mầm, mô tả điều kiện)
    ("master", "Bậc Thầy Chu Kỳ", 25, "Lãi trên 40% và Max Drawdown không quá 10%"),
    ("manager", "Nhà Quản Lý Quỹ Bản Lĩnh", 15, "Lãi từ 10% trở lên"),
    ("survivor", "Người Sống Sót Qua Bão", 10, "Bảo toàn vốn, lãi từ 0% tới dưới 10%"),
    ("lesson", "Bài Học Quản Trị Rủi Ro", 5, "Âm vốn: Hạt Mầm khuyến khích"),
)
MASTER_RETURN_PCT = 40.0
MASTER_MAX_DD_PCT = 10.0


@dataclass(frozen=True)
class Event:
    id: str
    phase: str
    title: str
    body: str
    policy_rate: float     # lãi suất điều hành, %/năm
    deposit_rate: float    # lãi tiết kiệm ngắn hạn, %/năm (tiền mặt nhận 1/4 mỗi quý)
    cpi: float             # lạm phát so với cùng kỳ, %
    sentiment: int         # 0 sợ hãi tột độ .. 100 tham lam tột độ
    hint: str
    growth: float          # lợi suất cơ sở của quý, %
    defensive: float       # giá cổ phiếu phòng thủ, chưa gồm cổ tức
    haven: float


EVENTS: tuple[Event, ...] = (
    Event("ha-lai-suat", "recovery", "Ngân hàng Trung ương hạ lãi suất điều hành 1,5 điểm %, bơm thanh khoản hỗ trợ tăng trưởng",
          "Chi phí vốn giảm mạnh, ngân hàng thương mại đồng loạt hạ lãi suất cho vay. Doanh nghiệp bắt đầu tính chuyện mở rộng.",
          4.5, 4.0, 2.8, 42, "Khi tiền rẻ quay lại, nhóm tăng trưởng thường hồi phục sớm và mạnh nhất.", 22, 8, 2),
    Event("goi-tai-khoa", "recovery", "Gói hỗ trợ tài khóa 120.000 tỷ đồng, đầu tư công tăng tốc giải ngân",
          "Các dự án hạ tầng lớn được khởi công cùng lúc, đơn hàng vật liệu xây dựng tăng trở lại sau nhiều quý trầm lắng.",
          4.5, 4.4, 3.0, 55, "Tài khóa mở rộng thường lan tỏa dần từ xây dựng sang tiêu dùng.", 14, 5, -1),
    Event("loi-nhuan-bung-no", "boom", "Lợi nhuận doanh nghiệp niêm yết tăng 30%, dòng vốn ngoại mua ròng mạnh",
          "Mùa báo cáo kết quả kinh doanh vượt kỳ vọng ở hầu hết các ngành, khối ngoại mua ròng tháng thứ năm liên tiếp.",
          4.5, 4.4, 3.4, 70, "Giai đoạn bùng nổ, tài sản an toàn thường bị bỏ quên vì lợi suất kém hấp dẫn.", 16, 4, -3),
    Event("sot-cong-nghe", "boom", "Cơn sốt cổ phiếu công nghệ, số tài khoản mở mới lập kỷ lục",
          "Nhà đầu tư mới đổ vào thị trường, nhiều cổ phiếu tăng gấp đôi trong vài tuần. Diễn đàn bàn tán về đỉnh mới mỗi ngày.",
          4.5, 4.0, 3.6, 86, "Khi đám đông hưng phấn tột độ, rủi ro điều chỉnh thường đã tích tụ.", 20, 2, -4),
    Event("tin-dung-nong", "boom", "Bất động sản sôi động, tín dụng tăng nhanh nhất 5 năm",
          "Giá nhà đất tăng hai chữ số, tín dụng cho vay mua nhà và kinh doanh bất động sản tăng mạnh.",
          5.0, 4.8, 4.2, 78, "Tín dụng tăng quá nóng thường kéo theo áp lực lạm phát ở các quý sau.", 10, 3, 0),
    Event("lam-phat-dinh", "inflation", "Lạm phát vượt mốc 5,5%, giá hàng hóa và nguyên vật liệu toàn cầu lập đỉnh",
          "Giá xăng dầu, thép, phân bón đồng loạt tăng. Biên lợi nhuận của doanh nghiệp sản xuất bị bào mòn.",
          5.0, 6.0, 5.6, 40, "Lạm phát cao thường làm vàng sáng giá, còn cổ phiếu định giá cao bị bán ra.", -12, 3, 16),
    Event("soc-gia-dau", "inflation", "Giá dầu tăng vọt vì xung đột địa chính trị, chuỗi cung ứng đứt gãy",
          "Cước vận tải biển tăng gấp ba, nhiều nhà máy thiếu linh kiện. Thị trường toàn cầu chuyển sang trạng thái phòng thủ.",
          5.0, 5.6, 5.0, 34, "Bất ổn địa chính trị thường đẩy dòng tiền tìm tới kênh trú ẩn.", -8, 1, 12),
    Event("tang-lai-suat", "crisis", "Ngân hàng Trung ương tăng lãi suất điều hành 2 điểm % để kìm lạm phát",
          "Lãi suất huy động nhảy vọt, chi phí vay của doanh nghiệp tăng mạnh. Dòng tiền rời khỏi các tài sản rủi ro.",
          7.0, 8.0, 5.2, 28, "Khi lãi suất bắt đầu đảo chiều tăng, dòng tiền thường rút khỏi nhóm định giá cao.", -15, -3, 4),
    Event("soc-thanh-khoan", "crisis", "Cú sốc thanh khoản và siết tín dụng bất động sản (khủng hoảng niềm tin)",
          "Một số doanh nghiệp lớn chậm trả nợ trái phiếu, ngân hàng siết cho vay. Nhà đầu tư bán tháo bằng mọi giá.",
          7.0, 10.0, 4.6, 12, "Trong khủng hoảng niềm tin, tiền mặt và tài sản an toàn là phao cứu sinh.", -25, -6, 10),
    Event("suy-thoai-xuat-khau", "crisis", "Xuất khẩu giảm 3 quý liên tiếp, kinh tế toàn cầu suy thoái",
          "Đơn hàng dệt may, thủy sản, điện tử sụt mạnh. Doanh nghiệp cắt giảm lao động, tiêu dùng trong nước chững lại.",
          6.5, 8.4, 3.8, 22, "Khi kinh tế suy thoái, cổ phiếu phòng thủ thường giữ giá tốt hơn nhóm tăng trưởng.", -14, -2, 8),
    Event("lam-phat-ha-nhiet", "bottom", "Lạm phát hạ nhiệt về 3%, thị trường kỳ vọng sắp nới lỏng tiền tệ",
          "Giá hàng hóa giảm trở lại, lãi suất huy động bắt đầu nhích xuống. Tin xấu vẫn còn nhưng giá không giảm thêm nhiều.",
          6.0, 7.2, 3.0, 30, "Thị trường thường tạo đáy trước khi tin tốt xuất hiện rõ ràng.", 6, 4, 3),
    Event("dinh-gia-day", "bottom", "Định giá cổ phiếu về vùng thấp nhất 10 năm, dòng tiền lớn âm thầm gom hàng",
          "Khối lượng giao dịch cạn kiệt, nhà đầu tư nhỏ lẻ chán nản rời thị trường, trong khi quỹ lớn tăng dần tỷ trọng.",
          6.0, 6.8, 2.9, 18, "Sợ hãi tột độ và cung cạn kiệt thường là dấu hiệu giai đoạn tích lũy.", 9, 3, -1),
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
    """8 quý: sự kiện theo thứ tự pha, lợi suất thật của từng lớp (%, một chữ số thập phân)."""
    plan: list[dict[str, Any]] = []
    for phase, n in zip(PHASES, phase_counts(rng)):
        for e in rng.sample([e for e in EVENTS if e.phase == phase], n):
            noisy = {k: round(getattr(e, k) + rng.uniform(-NOISE[k], NOISE[k]), 1) for k in NOISE}
            returns = {
                "growth": noisy["growth"],
                "defensive": round(noisy["defensive"] + DIVIDEND_PCT, 1),
                "haven": noisy["haven"],
                "cash": round(e.deposit_rate / 4, 2),
            }
            plan.append({"event": e.id, "returns": returns, "price": noisy["defensive"]})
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
    """NAV của danh mục tỷ trọng cố định (cân bằng lại mỗi quý) qua `upto` quý đầu."""
    navs = [CAPITAL_VND]
    for q in plan[:upto]:
        navs.append(apply_quarter(navs[-1], weights, q["returns"])[2])
    return navs


SAVINGS = {"growth": 0, "defensive": 0, "haven": 0, "cash": 100}
EQUAL = {k: 25 for k in ASSETS}


def title_of(return_pct: float, max_dd_pct: float) -> tuple[str, str, int, str]:
    if return_pct > MASTER_RETURN_PCT and max_dd_pct <= MASTER_MAX_DD_PCT:
        return TITLES[0]
    if return_pct >= 10:
        return TITLES[1]
    if return_pct >= 0:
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


# ------------------------------------------------------------------ nhận xét của Cố vấn Paper2Pro


def _p(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, 1)}%"


def advisor(weights: dict[str, int], returns: dict[str, float], pnl_total: int, equal_pnl: int) -> str:
    """Một câu nhận xét chọn theo số liệu thật của quý; mô tả kết quả, không khuyến nghị mua bán."""
    g, h = returns["growth"], returns["haven"]
    safe = weights["haven"] + weights["cash"]
    if g <= -10 and weights["growth"] <= 20:
        return (f"Tuyệt vời! Giữ Tăng trưởng ở {weights['growth']}% và Vàng, Tiền mặt ở {safe}% đã giúp danh mục "
                f"tránh phần lớn cú giảm {_p(g)} của nhóm Tăng trưởng.")
    if g <= -10 and weights["growth"] >= 40:
        return (f"Cú giảm {_p(g)} của nhóm Tăng trưởng gây thiệt hại lớn vì {weights['growth']}% danh mục nằm ở lớp này: "
                "tỷ trọng càng tập trung, cú giảm càng tác động mạnh lên tổng tài sản.")
    if h >= 10 and weights["haven"] >= 30:
        return f"Kênh trú ẩn tăng {_p(h)} và bạn đã có {weights['haven']}% ở Vàng & Trái phiếu: một quý phòng thủ hiệu quả."
    if g >= 12 and weights["growth"] >= 40:
        return f"Bạn đã nắm bắt nhịp tăng {_p(g)} của nhóm Tăng trưởng với tỷ trọng {weights['growth']}%."
    if g >= 12 and weights["cash"] >= 50:
        return (f"Nhóm Tăng trưởng tăng {_p(g)} nhưng {weights['cash']}% danh mục nằm ở Tiền mặt: an toàn nhưng bỏ lỡ "
                "phần lớn nhịp hồi phục.")
    diff = pnl_total - equal_pnl
    if diff > 0:
        return f"Quý này danh mục của bạn tốt hơn chia đều 25% khoảng {vn_num(abs(diff) / 1e6, 1)} triệu đồng."
    if diff < 0:
        return f"Quý này danh mục của bạn kém chia đều 25% khoảng {vn_num(abs(diff) / 1e6, 1)} triệu đồng."
    return "Danh mục đi cùng nhịp thị trường trong quý này."


# ------------------------------------------------------------------ store


def _news(e: Event, quarter: int) -> dict[str, Any]:
    """Bản tin trước khi chốt: không có lợi suất."""
    return {"quarter": quarter, "id": e.id, "phase": e.phase, "phase_label": PHASE_LABEL[e.phase], "title": e.title,
            "body": e.body, "policy_rate": e.policy_rate, "deposit_rate": e.deposit_rate, "cpi": e.cpi,
            "sentiment": e.sentiment, "hint": e.hint}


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
        r = c.execute("SELECT id, plan, allocs, quarter, finished, title, seeds FROM cycle_runs WHERE id = ? AND user_key = ?",
                      (run_id, user)).fetchone()
        if r is None:
            raise CycleError("Không tìm thấy ván chơi.")
        return {"id": r[0], "plan": json.loads(r[1]), "allocs": json.loads(r[2]), "quarter": int(r[3]),
                "finished": r[4], "title": r[5], "seeds": r[6]}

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
            best = c.execute("SELECT MAX(return_pct) FROM cycle_runs WHERE user_key = ? AND finished IS NOT NULL",
                             (user,)).fetchone()[0]
            active = c.execute("SELECT id FROM cycle_runs WHERE user_key = ? AND finished IS NULL ORDER BY created DESC LIMIT 1",
                               (user,)).fetchone()
            run = self._row(c, user, active[0]) if active else None
        return {"seeds": self.seeds(user), "rewards_left": left, "daily_rewards": DAILY_REWARDS,
                "best_pct": None if best is None else float(best), "active": self.view(run) if run else None,
                "rules": self.rules()}

    @staticmethod
    def rules() -> dict[str, Any]:
        return {"capital": CAPITAL_VND, "quarters": QUARTERS, "step": WEIGHT_STEP, "dividend_pct": DIVIDEND_PCT,
                "assets": [{"id": k, "label": ASSET_LABEL[k]} for k in ASSETS],
                "titles": [{"id": t[0], "label": t[1], "seeds": t[2], "rule": t[3]} for t in TITLES]}

    def view(self, run: dict[str, Any]) -> dict[str, Any]:
        """Trạng thái ván: quý đã chơi (đủ lợi suất), bản tin quý đang chơi (không lợi suất), các đường NAV."""
        plan, allocs, q = run["plan"], run["allocs"], run["quarter"]
        navs = [CAPITAL_VND]
        history: list[dict[str, Any]] = []
        savings, equal = benchmark(plan, SAVINGS, q), benchmark(plan, EQUAL, q)
        for i in range(q):
            w, ret = allocs[i], plan[i]["returns"]
            amounts, pnl, nav = apply_quarter(navs[-1], w, ret)
            e = EVENT_BY_ID[plan[i]["event"]]
            total = nav - navs[-1]
            history.append({
                **_news(e, i + 1), "weights": w, "returns": ret, "dividend_pct": DIVIDEND_PCT, "price_pct": plan[i]["price"],
                "amounts": amounts, "pnl": pnl, "pnl_total": total, "nav_before": navs[-1], "nav": nav,
                "quarter_pct": pct(nav, navs[-1]),
                "advisor": advisor(w, ret, total, equal[i + 1] - equal[i]),
            })
            navs.append(nav)
        nav = navs[-1]
        out: dict[str, Any] = {
            "id": run["id"], "quarter": q, "quarters": QUARTERS, "capital": CAPITAL_VND, "nav": nav,
            "return_pct": pct(nav, CAPITAL_VND), "max_dd_pct": max_drawdown(navs),
            "weights": allocs[-1] if allocs else EQUAL, "history": history,
            "series": {"nav": navs, "savings": savings, "equal": equal,
                       # % so với vốn ban đầu của từng đường, cho biểu đồ (giao diện không tự chia)
                       "nav_pct": [pct(v, CAPITAL_VND) for v in navs],
                       "savings_pct": [pct(v, CAPITAL_VND) for v in savings],
                       "equal_pct": [pct(v, CAPITAL_VND) for v in equal]},
            "news": None if q >= QUARTERS else _news(EVENT_BY_ID[plan[q]["event"]], q + 1),
            "finished": None,
        }
        if q >= QUARTERS:
            t = title_of(out["return_pct"], out["max_dd_pct"])
            out["finished"] = {"title_id": t[0], "title": t[1], "title_rule": t[3], "seeds": run["seeds"] or 0,
                               "rewarded": bool(run["seeds"]), "savings_pct": pct(savings[-1], CAPITAL_VND),
                               "equal_pct": pct(equal[-1], CAPITAL_VND), "nav": nav}
        return out

    # -------------------------------------------------------------- ghi

    def start(self, user: str) -> dict[str, Any]:
        """Ván mới; ván đang dở (nếu có) bị bỏ, không thưởng."""
        now = self.now().isoformat(timespec="seconds")
        run = {"id": secrets.token_urlsafe(12), "plan": draw_plan(self.rng()), "allocs": [], "quarter": 0,
               "finished": None, "title": None, "seeds": None}
        with self._conn() as c:
            c.execute("UPDATE cycle_runs SET finished = ?, updated = ?, seeds = 0 WHERE user_key = ? AND finished IS NULL",
                      (now, now, user))
            c.execute("INSERT INTO cycle_runs (id, user_key, plan, created, updated) VALUES (?, ?, ?, ?, ?)",
                      (run["id"], user, json.dumps(run["plan"]), now, now))
        return self.view(run)

    def allocate(self, user: str, run_id: str, quarter: int, raw: dict[str, Any]) -> dict[str, Any]:
        """Chốt tỷ trọng quý `quarter` (1..8). Quý cuối: xếp danh hiệu, ghi Hạt Mầm nếu còn lượt thưởng trong ngày."""
        weights = check_weights(raw)
        now = self.now().isoformat(timespec="seconds")
        with self._conn() as c:
            c.lock(f"cycle:{run_id}")
            run = self._row(c, user, run_id)
            if run["finished"]:
                raise CycleConflict("Ván này đã kết thúc.")
            if quarter != run["quarter"] + 1:
                raise CycleConflict("Quý này đã được chốt, tải lại ván để tiếp tục.")
            run["allocs"].append(weights)
            run["quarter"] += 1
            c.execute("UPDATE cycle_runs SET allocs = ?, quarter = ?, updated = ? WHERE id = ?",
                      (json.dumps(run["allocs"]), run["quarter"], now, run_id))
            if run["quarter"] >= QUARTERS:
                v = self.view(run)
                t = title_of(v["return_pct"], v["max_dd_pct"])
                seeds = t[2] if self._rewarded_today(c, user) < DAILY_REWARDS else 0
                if seeds:
                    c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, ?) "
                              "ON CONFLICT (user_key, ref) DO NOTHING", (user, SOURCE, f"cycle:{run_id}", seeds, now))
                    arcade.seed_bonus(c, user, f"cycle:{run_id}", seeds, self.now())
                arcade.record_play(c, user, "cycle", f"cycle:{run_id}", score=v["return_pct"], won=v["return_pct"] >= 10,
                                   seeds=seeds, detail={"title": t[0], "max_dd_pct": v["max_dd_pct"]}, now=now)
                c.execute("UPDATE cycle_runs SET finished = ?, final_nav = ?, return_pct = ?, max_dd_pct = ?, title = ?, "
                          "seeds = ? WHERE id = ?", (now, v["nav"], v["return_pct"], v["max_dd_pct"], t[0], seeds, run_id))
                run.update(finished=now, title=t[0], seeds=seeds)
                c.lock(f"arcade:{user}")
                dew, dew_note = arcade.grant_dew(c, user, "cycle", f"cycle:{run_id}", arcade.DEW_CYCLE_TIER.get(t[0], 0),
                                                 now=self.now())
        out = self.view(run)
        out["dew"] = dew if run["finished"] else 0
        out["dew_note"] = dew_note if run["finished"] else None
        out["seeds_total"] = self.seeds(user)
        return out
