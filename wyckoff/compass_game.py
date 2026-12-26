"""La Bàn Dòng Tiền (Money Flow Compass, #103, docs/games.md#la-bàn-dòng-tiền), luật bản 1 (`RULES`).

Người chơi giữ một quỹ 10 đồng xu (mỗi xu 10% vốn) qua 4 pha của một chu kỳ kinh tế hư cấu: Phục hồi -> Tăng trưởng -> Tạo
đỉnh -> Suy thoái. Mỗi pha có hai tin nền giống nhau ở mọi ván và một **tin nóng** bốc trong `HOTS`: tin nóng mới quyết định
hai nhóm tiền chảy về, nên thuộc lòng "pha nào nhóm nấy" không đủ. Người chơi đặt xu lên 6 nhóm (tối đa `CAP` xu một nhóm),
sang pha mới xu vẫn nằm ở chỗ cũ.

Server bốc cả ván lúc bắt đầu và giữ kín. Trình duyệt chỉ nhận tên pha, hai nhóm pha đó thường đẩy, tin nền và tin nóng; lợi
suất, nhóm dẫn dắt và bài học chỉ trả về sau khi chốt. Tin nóng của `RECENT_RUNS` ván gần nhất không bốc lại.

Chấm một pha, tối đa 100 điểm (`judge`, tính bằng số nguyên):

- Hơn chỉ số chung, 50 điểm: phần đi được từ chỉ số chung tới mức trung bình của hai nhóm mạnh nhất.
- Đúng nơi tiền tới, 30 điểm: 3 điểm mỗi xu nằm ở hai nhóm mạnh nhất.
- Giữ vốn, 20 điểm: trừ 4 điểm mỗi xu nằm ở nhóm giảm từ 10% trở lên.

Điểm của ván là trung bình 4 pha, cũng là số Hạt Mầm (tối đa 100), tối đa `DAILY_REWARDS` ván có thưởng mỗi ngày (giờ Việt
Nam). Là Thử thách Thực chiến: danh hiệu quyết định 1 tới 3 Giọt Sương (`arcade.DEW_COMPASS_TIER`). Trò chơi mô phỏng, chỉ
giải thích dòng tiền, không khuyến nghị mua bán (bất biến 6).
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

RULES = arcade.COMPASS_RULES    # bản luật ghi vào ván và lượt chơi
COINS = 10
CAP = 5
DAILY_REWARDS = 3
RECENT_RUNS = 3                 # tin nóng của chừng này ván gần nhất không bốc lại (mỗi pha có 8 tin)
NOISE = 10                      # nhiễu mỗi nhóm, phần mười điểm % (±1,0)
DEEP = -100                     # nhóm giảm từ 10% trở lên thì mất điểm Giữ vốn (phần mười điểm %)
SOURCE = "compass"
GROUPS = ("fin_sec", "real_estate", "materials", "retail", "defensive", "cash_gold")
INDEX = (40, 20, 15, 15, 10, 0)  # chỉ số chung mô phỏng: % của năm nhóm cổ phiếu, không có tiền và vàng


@dataclass(frozen=True)
class Phase:
    id: str
    name: str
    base: tuple[int, ...]           # lợi suất nền của 6 nhóm, %
    usual: tuple[str, str]          # hai nhóm pha này thường đẩy
    signs: tuple[tuple[str, str], tuple[str, str]]


@dataclass(frozen=True)
class Hot:
    """Một tin nóng: `push` cộng vào lợi suất nền của pha (điểm %), `lesson` hiện sau khi chốt."""
    id: str
    phase: str
    title: str
    body: str
    push: tuple[int, ...]
    lesson: str


PHASES = (
    Phase("recovery", "Phục hồi", (14, 6, 6, 9, 3, 1), ("fin_sec", "retail"),
          (("Lãi suất điều hành vừa hạ", "Vay mượn dễ thở hơn"), ("Lợi nhuận chạm đáy", "Doanh nghiệp thôi báo lỗ thêm"))),
    Phase("growth", "Tăng trưởng", (7, 13, 12, 8, 2, 0), ("real_estate", "materials"),
          (("Nhà máy thêm ca, PMI 53,1", "Đơn hàng dồn về"), ("Tín dụng tăng nhanh nhất ba năm", "Ngân hàng mời vay"))),
    Phase("peak", "Tạo đỉnh", (-8, -12, 6, -5, 3, 6), ("materials", "cash_gold"),
          (("Giá cả vượt mục tiêu cả năm", "Đi chợ thấy đắt hẳn"), ("Lãi suất bắt đầu nhích lên", "Người vay tính lại"))),
    Phase("recession", "Suy thoái", (-16, -20, -14, -10, 0, 5), ("cash_gold", "defensive"),
          (("Lãi suất neo cao, nợ xấu tăng", "Ngân hàng ngại cho vay"), ("Dân thắt chặt chi tiêu", "Cửa hàng treo biển sang nhượng"))),
)
ROUNDS = len(PHASES)

# Thứ tự `push`: Chứng khoán, Nhà đất, Vật liệu, Bán lẻ, Điện nước, Tiền và vàng. Test giữ khoảng cách giữa nhóm thứ hai và thứ ba
# đủ xa để nhiễu không đổi được đáp án.
HOTS = (
    Hot("deposit-out", "recovery", "Tiền gửi rời ngân hàng", "Dân tìm kênh sinh lời và mua sắm trở lại", (6, 0, 0, 4, 0, 0),
        "Lãi suất hạ thì nhóm nhạy lãi suất thường đi trước, khi lợi nhuận còn chưa hồi."),
    Hot("public-works", "recovery", "Đầu tư công giải ngân kỷ lục", "Công trường sáng đèn, cửa hàng vẫn vắng", (0, 0, 12, -6, 0, 0),
        "Tiền công trình tới thép, xi măng trước khi tới túi người mua sắm."),
    Hot("vat-cut", "recovery", "Giảm thuế bán hàng tới hết năm", "Kệ hàng vơi nhanh, sàn chứng khoán vẫn đông", (2, 0, 0, 9, 0, 0),
        "Giảm thuế đi thẳng vào giá hàng nên người bán lẻ hưởng sớm nhất."),
    Hot("housing-unlock", "recovery", "Gỡ vướng hàng loạt dự án nhà ở", "Khách xếp hàng đặt cọc, bớt tiền mua sắm", (0, 13, 0, -6, 0, 0),
        "Tiền rẻ chỉ vào được nhà đất khi dự án đủ điều kiện bán."),
    Hot("bad-debt", "recovery", "Ngân hàng lộ thêm nợ xấu", "Dân chuộng hàng thiết yếu, cửa hàng vẫn đều khách", (-15, 0, 0, 3, 10, 0),
        "Lãi suất hạ chưa cứu ngay được ngân hàng còn vướng nợ xấu."),
    Hot("heat-wave", "recovery", "Nắng nóng kỷ lục, điện chạy hết công suất", "Trung tâm thương mại ế khách", (0, 0, 0, -6, 15, 0),
        "Nhu cầu điện tăng vọt kéo nhóm phòng thủ lên mà không cần chờ chu kỳ."),
    Hot("tourists", "recovery", "Khách quốc tế đông trở lại", "Phố mua sắm chật người, sàn chứng khoán vẫn đông", (1, 0, 0, 8, 0, 0),
        "Du khách tiêu tiền thẳng ở cửa hàng. Quầy hàng có doanh thu trước khi lương trong nước tăng."),
    Hot("industrial-park", "recovery", "Vốn ngoại đổ vào khu công nghiệp", "Đất cho thuê kín chỗ, xưởng mới xây dồn dập", (0, 14, 13, 0, 0, 0),
        "Vốn vào sản xuất thì chủ đất và bên bán vật liệu xây xưởng có tiền trước."),

    Hot("mortgage-boom", "growth", "Cho vay mua nhà bung mạnh", "Công trường mọc khắp nơi", (0, 6, 3, 0, 0, 0),
        "Vốn rẻ kéo theo cả chuỗi, từ chủ đầu tư tới người bán thép."),
    Hot("mortgage-tight", "growth", "Siết cho vay mua nhà", "Khách hoãn mua nhà, chuyển sang sắm đồ", (0, -19, 0, 8, 0, 0),
        "Kinh tế nóng không kéo mọi nhóm cùng lên. Nhà đất sống nhờ vốn vay nên hụt trước."),
    Hot("cheap-steel", "growth", "Thép ngoại giá rẻ tràn vào", "Lò trong nước tắt bớt, cửa hàng vẫn đông", (0, 0, -18, 5, 0, 0),
        "Công trình nhiều mà hàng ngoại rẻ hơn thì nhà máy trong nước vẫn khó."),
    Hot("tet-bonus", "growth", "Thưởng Tết cao kỷ lục", "Công trường nghỉ dài ngày", (0, 0, -8, 12, 0, 0),
        "Thu nhập tăng thì tiền tới quầy hàng nhanh hơn tới công trường."),
    Hot("new-accounts", "growth", "Tài khoản chứng khoán mở mới kỷ lục", "Người mua nhà rút cọc sang mua cổ phiếu", (14, -9, 0, 0, 0, 0),
        "Giao dịch sôi động thì công ty chứng khoán thu phí trước tiên."),
    Hot("cheap-ore", "growth", "Quặng và than đầu vào rẻ đi", "Giá nhà vẫn tăng đều", (0, 0, 8, 0, 0, 0),
        "Bán ra còn đắt mà đầu vào rẻ đi thì lãi của nhà máy dày lên."),
    Hot("power-short", "growth", "Điện không đủ cho nhà máy", "Lò thép phải giãn ca, nhà đất vẫn hút khách", (0, 3, -10, 0, 15, 0),
        "Kinh tế chạy nhanh hơn nguồn điện thì bên bán điện có lợi, nhà máy tốn điện chịu thiệt."),
    Hot("expressway", "growth", "Cao tốc mới thông xe", "Đất dọc tuyến tăng giá, hàng quán chật khách", (0, 6, 0, 10, 0, 0),
        "Đường mới rút ngắn quãng đi, đất hai bên và hàng quán dọc tuyến hưởng trước."),

    Hot("price-peak", "peak", "Giá thép, phân bón neo đỉnh", "Dân tìm mua vàng giữ giá", (0, 0, 6, 0, 0, 3),
        "Bên bán hàng hóa hưởng lợi khi giá còn cao, người giữ tiền tìm tới vàng."),
    Hot("price-turn", "peak", "Giá hàng hóa quay đầu giảm", "Tiền tìm về hóa đơn điện nước đều đặn", (0, 0, -16, 0, 7, 0),
        "Giá hàng gãy thì vật liệu mất lợi thế trước, nhóm thu tiền đều được tìm tới."),
    Hot("power-price", "peak", "Điện được tăng giá bán", "Vàng hạ nhiệt, thép còn đắt", (0, 0, 0, 0, 11, -6),
        "Khi được tăng giá bán, nhóm điện nước bù lại được chi phí leo thang."),
    Hot("gold-peak", "peak", "Vàng lập đỉnh mới", "Nhà máy thép hết đơn, dân chỉ trả tiền điện nước", (0, 0, -13, 0, 2, 9),
        "Giá cả leo thang làm vàng sáng giá, còn vật liệu cần có người mua mới giữ được giá."),
    Hot("shops-hold", "peak", "Cửa hàng bán chạy dù giá tăng", "Thép hạ giá, dân vẫn giữ vàng", (0, 0, -13, 17, 0, 1),
        "Người bán chuyển được giá tăng sang người mua thì vẫn lãi trong lúc lạm phát."),
    Hot("gold-drop", "peak", "Vàng rớt giá mạnh", "Thép xuất khẩu đắt hàng, tiền điện thu đều", (0, 0, 3, 0, 4, -14),
        "Trú ẩn cũng có lúc lỗ. Nơi giữ được doanh thu thật mới là chỗ đứng."),
    Hot("freight", "peak", "Cước tàu biển tăng gấp đôi", "Thép nhập về chậm, dân gom thêm vàng", (0, 0, 9, 0, 0, 3),
        "Hàng nhập về chậm thì nhà máy trong nước bán được giá hơn."),
    Hot("deposit-rate", "peak", "Lãi suất tiền gửi vượt 7%", "Thép ế đầy kho, hóa đơn điện nước vẫn thu đều", (0, 0, -14, 0, 2, 6),
        "Tiền gửi trả lãi cao thì đứng ngoài cũng có lợi suất, không phải bỏ lỡ."),

    Hot("dry-cash", "recession", "Thanh khoản cạn kiệt", "Ai cũng cần tiền mặt, hóa đơn điện vẫn phải trả", (0, 0, 0, 0, 2, 2),
        "Lúc thiếu tiền, giữ được vốn quan trọng hơn kiếm thêm lãi."),
    Hot("first-cut", "recession", "Lãi suất hạ lần đầu tiên", "Sàn chứng khoán bật trước, tiền gửi còn lãi cao", (25, 0, 0, 0, 0, 0),
        "Thị trường thường quay đầu trước nền kinh tế, khi tin xấu vẫn còn đầy."),
    Hot("road-package", "recession", "Gói xây cao tốc khẩn cấp", "Thép có đơn lớn, tiền gửi còn lãi cao", (0, 0, 23, 0, 0, 0),
        "Đầu tư công thường được dùng để đỡ kinh tế, vật liệu nhận đơn đầu tiên."),
    Hot("dry-lake", "recession", "Hồ cạn, thủy điện giảm phát", "Cửa hàng xả hàng, khách quay lại, dân vẫn giữ tiền", (0, 0, 0, 18, -13, 0),
        "Nhóm phòng thủ vẫn có rủi ro riêng, như thủy điện phụ thuộc vào nước."),
    Hot("gold-dump", "recession", "Vàng bị bán tháo để trả nợ", "Cửa hàng giá rẻ đông khách, tiền điện thu đều", (0, 0, 0, 17, 4, -13),
        "Khi cần tiền gấp, người ta bán cả thứ an toàn nhất."),
    Hot("social-housing", "recession", "Rót vốn cho nhà ở xã hội", "Người thuê nhà đổ đi đặt mua, tiền gửi còn lãi cao", (0, 29, 0, 0, 0, 0),
        "Ngay trong suy thoái, phân khúc có nhu cầu thật và có vốn vẫn chạy được."),
    Hot("power-line", "recession", "Đẩy nhanh đường dây điện cao thế", "Thép làm cột có đơn, vàng hạ giá", (0, 0, 21, 0, 6, -9),
        "Dự án điện nuôi cả bên bán thép lẫn bên bán điện, kể cả khi dân thắt chặt chi tiêu."),
    Hot("bank-rescue", "recession", "Ngân hàng được bơm vốn cứu trợ", "Sàn chứng khoán hồi lại, vàng bị bán, tiền điện thu đều", (23, 0, 0, 0, 4, -9),
        "Khi ngân hàng được cứu, nỗi sợ giảm trước, lợi nhuận hồi sau."),
)
HOT_BY_ID = {h.id: h for h in HOTS}
HOTS_OF = {p.id: [h for h in HOTS if h.phase == p.id] for p in PHASES}
TITLES = (
    # (mã, danh hiệu, điểm trung bình từ, lời)
    ("master", "Bậc Thầy Luân Chuyển", 85, "Bạn đọc đúng tin nóng và rời đi trước khi dòng tiền đổi hướng."),
    ("leader", "Người Dẫn Dòng", 75, "Bạn đứng đúng chỗ ở phần lớn các pha, còn vài xu ở lại hơi lâu."),
    ("follower", "Người Theo Kịp Dòng", 65, "Bạn nắm được nhịp của chu kỳ. Đọc kỹ tin nóng hơn sẽ thêm nhiều điểm."),
    ("missed", "Người Lỡ Dòng", 0, "Dòng tiền đã đi trước bạn. Xem lại tin nóng của từng pha rồi thử ván mới."),
)

MIGRATIONS = [
    sql_step(1, "ván La Bàn Dòng Tiền",
             """CREATE TABLE IF NOT EXISTS compass_runs (
                 id TEXT PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 rules INTEGER NOT NULL,
                 plan TEXT NOT NULL,
                 allocs TEXT NOT NULL DEFAULT '[]',
                 score INTEGER,
                 title TEXT,
                 seeds INTEGER,
                 created TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 finished TEXT)""",
             "CREATE INDEX IF NOT EXISTS compass_runs_user ON compass_runs (user_key, created)"),
]


def ensure(db: Database) -> None:
    pulse.ensure(db)            # bảng game_seeds dùng chung
    arcade.ensure(db)           # game_plays, game_dew của Sảnh Gieo Hạt
    db.migrate("compass", MIGRATIONS)


class CompassError(ValueError):
    """Số xu sai, ván không có: 422."""


class CompassConflict(RuntimeError):
    """Gửi lại pha đã chốt (bấm hai lần, hai tab), ván đã xong: 409."""


# ------------------------------------------------------------------ luật, tính bằng số nguyên


def _half_up(num: int, den: int) -> int:
    """num / den làm tròn nửa lên (num, den không âm)."""
    return (2 * num + den) // (2 * den)


def returns_of(hot: Hot, noise: tuple[int, ...] = (0,) * len(GROUPS)) -> list[int]:
    """Lợi suất 6 nhóm của pha, phần mười điểm %."""
    base = next(p.base for p in PHASES if p.id == hot.phase)
    return [(b + p) * 10 + n for b, p, n in zip(base, hot.push, noise)]


def draw_plan(rng: random.Random, recent: set[str] | frozenset[str] = frozenset()) -> list[dict[str, Any]]:
    """Tin nóng và lợi suất của 4 pha; tin trong `recent` chỉ bốc lại khi pha không còn tin nào khác."""
    plan = []
    for p in PHASES:
        fresh = [h for h in HOTS_OF[p.id] if h.id not in recent] or HOTS_OF[p.id]
        hot = rng.choice(fresh)
        plan.append({"hot": hot.id, "returns": returns_of(hot, tuple(rng.randint(-NOISE, NOISE) for _ in GROUPS))})
    return plan


def leaders(returns: list[int]) -> list[int]:
    """Vị trí hai nhóm mạnh nhất."""
    return sorted(range(len(GROUPS)), key=lambda i: (-returns[i], i))[:2]


def judge(coins: list[int], returns: list[int]) -> dict[str, Any]:
    """Chấm một pha. `fund`, `index` là phần nghìn điểm % để không chia lẻ."""
    top = leaders(returns)
    fund = 10 * sum(c * r for c, r in zip(coins, returns))
    index = sum(w * r for w, r in zip(INDEX, returns))
    best = 50 * (returns[top[0]] + returns[top[1]])
    alpha = _half_up(50 * min(max(fund - index, 0), best - index), best - index) if best > index else 0
    hit = 3 * (coins[top[0]] + coins[top[1]])
    keep = 20 - 4 * min(5, sum(c for c, r in zip(coins, returns) if r <= DEEP))
    return {"top": top, "fund": fund, "index": index, "alpha": alpha, "hit": hit, "keep": keep, "score": alpha + hit + keep}


def grow(moves: list[int]) -> tuple[float, float]:
    """(% cuối cùng, sụt giảm lớn nhất từ đỉnh đo cuối mỗi pha) khi nối các mức tăng giảm (phần nghìn điểm %)."""
    nav, peak, worst = Decimal(1), Decimal(1), Decimal(0)
    for m in moves:
        nav *= 1 + Decimal(m) / 100_000
        peak = max(peak, nav)
        worst = max(worst, (peak - nav) / peak)
    one = Decimal("0.1")
    return (float(((nav - 1) * 100).quantize(one, rounding=ROUND_HALF_UP)) + 0.0, float((worst * 100).quantize(one, rounding=ROUND_HALF_UP)))


def title_of(score: int) -> tuple[str, str, int, str]:
    return next(t for t in TITLES if score >= t[2])


def check_coins(raw: Any) -> list[int]:
    if not isinstance(raw, dict) or set(raw) - set(GROUPS):
        raise CompassError("Nhóm tài sản không hợp lệ.")
    coins = [raw.get(g, 0) for g in GROUPS]
    if any(isinstance(c, bool) or not isinstance(c, int) or c < 0 or c > CAP for c in coins):
        raise CompassError(f"Mỗi nhóm nhận từ 0 tới {CAP} đồng xu.")
    if sum(coins) != COINS:
        raise CompassError(f"Cần đặt đủ {COINS} đồng xu.")
    return coins


def _pct(thousandths: int) -> float:
    """Phần nghìn điểm % -> % một chữ số lẻ."""
    return float((Decimal(thousandths) / 1000).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)) + 0.0      # +0.0: không ra "-0,0"


def _by_group(values: list[Any]) -> dict[str, Any]:
    return dict(zip(GROUPS, values))


def _news(i: int, hot_id: str) -> dict[str, Any]:
    """Thẻ tin trước khi chốt: không có mã tin, lợi suất, nhóm dẫn dắt hay bài học."""
    p, h = PHASES[i], HOT_BY_ID[hot_id]
    return {"round": i + 1, "phase": p.id, "name": p.name, "usual": list(p.usual), "hot": {"title": h.title, "body": h.body},
            "signs": [{"title": a, "body": b} for a, b in p.signs]}


# ------------------------------------------------------------------ store


class CompassStore:
    def __init__(self, db: Database, now: Callable[[], datetime], *, rng: Callable[[], random.Random] | None = None) -> None:
        self.db = db
        self.now = now
        self.rng = rng or (lambda: random.Random(secrets.randbits(64)))

    def _conn(self) -> Any:
        ensure(self.db)
        return self.db.connect()

    # -------------------------------------------------------------- đọc

    def _row(self, c: Any, user: str, run_id: str) -> dict[str, Any]:
        r = c.execute("SELECT id, plan, allocs, finished, seeds FROM compass_runs WHERE id = ? AND user_key = ? AND rules = ?",
                      (run_id, user, RULES)).fetchone()
        if r is None:
            raise CompassError("Không tìm thấy ván chơi.")
        return {"id": r[0], "plan": json.loads(r[1]), "allocs": json.loads(r[2]), "finished": r[3], "seeds": r[4]}

    def _rewarded_today(self, c: Any, user: str) -> int:
        r = c.execute("SELECT COUNT(*) FROM compass_runs WHERE user_key = ? AND seeds > 0 AND finished >= ?",
                      (user, self.now().date().isoformat())).fetchone()
        return int(r[0])

    def home(self, user: str) -> dict[str, Any]:
        """Màn mở đầu: lượt thưởng còn trong ngày, kỷ lục, ván đang dở (nếu có), các mốc danh hiệu."""
        with self._conn() as c:
            left = max(0, DAILY_REWARDS - self._rewarded_today(c, user))
            best = c.execute("SELECT MAX(score) FROM compass_runs WHERE user_key = ? AND finished IS NOT NULL AND rules = ?",
                             (user, RULES)).fetchone()[0]
            active = c.execute("SELECT id FROM compass_runs WHERE user_key = ? AND finished IS NULL AND rules = ? "
                               "ORDER BY created DESC LIMIT 1", (user, RULES)).fetchone()
            run = self._row(c, user, active[0]) if active else None
        return {"rewards_left": left, "daily_rewards": DAILY_REWARDS, "best": None if best is None else int(best),
                "active": self.view(run) if run else None,
                "titles": [{"id": t[0], "label": t[1], "score": t[2], "dew": arcade.DEW_COMPASS_TIER.get(t[0], 0)} for t in TITLES]}

    def view(self, run: dict[str, Any]) -> dict[str, Any]:
        """Trạng thái ván: các pha đã chốt (đủ lợi suất, bài học), thẻ tin của pha đang chơi (không lộ đáp án)."""
        plan, allocs = run["plan"], run["allocs"]
        history, scores = [], []
        funds: list[int] = []
        indexes: list[int] = []
        for i, coins in enumerate(allocs):
            j, h = judge(coins, plan[i]["returns"]), HOT_BY_ID[plan[i]["hot"]]
            r = plan[i]["returns"]
            history.append({**_news(i, h.id), "coins": _by_group(coins), "returns": _by_group([x / 10 for x in r]),
                            "top": [GROUPS[k] for k in j["top"]], "bottom": [GROUPS[k] for k in sorted(range(len(GROUPS)), key=lambda k: (r[k], k))[:2]],
                            "deep": [g for g, x in zip(GROUPS, r) if x <= DEEP],
                            "fund_pct": _pct(j["fund"]), "index_pct": _pct(j["index"]),
                            "alpha": j["alpha"], "hit": j["hit"], "keep": j["keep"], "score": j["score"], "lesson": h.lesson})
            scores.append(j["score"])
            funds.append(j["fund"])
            indexes.append(j["index"])
        n = len(allocs)
        out: dict[str, Any] = {"id": run["id"], "round": n, "rounds": ROUNDS, "coins_total": COINS, "cap": CAP,
                               "coins": _by_group(allocs[-1] if allocs else [0] * len(GROUPS)), "history": history,
                               "news": None if n >= ROUNDS else _news(n, plan[n]["hot"]), "finished": None}
        if n >= ROUNDS:
            score = _half_up(sum(scores), ROUNDS)
            t = title_of(score)
            fund, drawdown = grow(funds)
            out["finished"] = {"score": score, "title_id": t[0], "title": t[1], "body": t[3], "seeds": run["seeds"] or 0,
                               "rewarded": bool(run["seeds"]), "fund_pct": fund, "index_pct": grow(indexes)[0], "max_dd_pct": drawdown,
                               "weakest": min(range(ROUNDS), key=lambda i: scores[i]) + 1}
        return out

    # -------------------------------------------------------------- ghi

    def start(self, user: str) -> dict[str, Any]:
        """Ván mới; ván đang dở (nếu có) bị bỏ, không thưởng."""
        now = self.now().isoformat(timespec="seconds")
        with self._conn() as c:
            c.lock(f"compass:{user}")           # cùng khóa với `place`: ván vừa bị bỏ thì không chốt được nữa
            rows = c.execute("SELECT plan FROM compass_runs WHERE user_key = ? AND rules = ? ORDER BY created DESC, id LIMIT ?",
                             (user, RULES, RECENT_RUNS)).fetchall()
            recent = {q["hot"] for r in rows for q in json.loads(r[0])}
            run = {"id": secrets.token_urlsafe(12), "plan": draw_plan(self.rng(), recent), "allocs": [], "finished": None, "seeds": None}
            # Ván bỏ dở: đóng lại, không có điểm nên không vào kỷ lục
            c.execute("UPDATE compass_runs SET finished = ?, updated = ?, seeds = 0 WHERE user_key = ? AND finished IS NULL", (now, now, user))
            c.execute("INSERT INTO compass_runs (id, user_key, rules, plan, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
                      (run["id"], user, RULES, json.dumps(run["plan"]), now, now))
        return self.view(run)

    def place(self, user: str, run_id: str, round_no: int, raw: Any) -> dict[str, Any]:
        """Chốt xu của pha `round_no` (1..4), trả kết quả pha và thẻ tin pha sau. Pha cuối: danh hiệu, Hạt Mầm, Giọt Sương."""
        coins = check_coins(raw)
        now = self.now().isoformat(timespec="seconds")
        with self._conn() as c:
            c.lock(f"compass:{user}")
            run = self._row(c, user, run_id)
            if run["finished"]:
                raise CompassConflict("Ván này đã kết thúc.")
            if round_no != len(run["allocs"]) + 1:
                raise CompassConflict("Pha này đã được chốt, tải lại ván để tiếp tục.")
            run["allocs"].append(coins)
            c.execute("UPDATE compass_runs SET allocs = ?, updated = ? WHERE id = ?", (json.dumps(run["allocs"]), now, run_id))
            if round_no < ROUNDS:
                return {**self.view(run), "dew": 0, "dew_note": None, "bonus": 0}
            dew, note, bonus = self._finish(c, user, run, now)
        return {**self.view(run), "dew": dew, "dew_note": note, "bonus": bonus}

    def _finish(self, c: Any, user: str, run: dict[str, Any], now: str) -> tuple[int, str | None, int]:
        """Ghi điểm, Hạt Mầm (nếu còn lượt thưởng) và Giọt Sương trong giao dịch đang mở. Trả (Giọt Sương, lý do không nhận,
        Hạt Mầm thêm nhờ Thẻ Nhân Đôi)."""
        f = self.view(run)["finished"]
        # Khóa theo người dùng trước khi đếm lượt thưởng: hai ván kết thúc cùng lúc không vượt trần ngày
        c.lock(f"arcade:{user}")
        seeds = f["score"] if self._rewarded_today(c, user) < DAILY_REWARDS else 0
        ref, bonus = f"compass:{run['id']}", 0
        if seeds:
            c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, ?) "
                      "ON CONFLICT (user_key, ref) DO NOTHING", (user, SOURCE, ref, seeds, now))
            bonus = arcade.seed_bonus(c, user, ref, seeds, self.now())
        arcade.record_play(c, user, "compass", ref, score=f["score"], won=f["title_id"] in ("master", "leader"), seeds=seeds,
                           detail={"title": f["title_id"], "fund_pct": f["fund_pct"], "index_pct": f["index_pct"], "rules": RULES}, now=now)
        c.execute("UPDATE compass_runs SET finished = ?, score = ?, title = ?, seeds = ? WHERE id = ?",
                  (now, f["score"], f["title_id"], seeds, run["id"]))
        run.update(finished=now, seeds=seeds)
        return (*arcade.grant_dew(c, user, "compass", ref, arcade.DEW_COMPASS_TIER.get(f["title_id"], 0), now=self.now()), bonus)
