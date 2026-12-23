"""Sảnh Gieo Hạt (Paper2Pro Arcade, #103, docs/games.md#sảnh-gieo-hạt).

Hai chỉ số của mục Trò chơi, tách bạch như XP và Gems:

- **Hạt Mầm** (kinh nghiệm, chỉ tăng không giảm): tổng các dòng dương của sổ chỉ thêm dòng `game_seeds` (bảng của
  `wyckoff/pulse.py`), dùng để xếp 5 cấp bậc `LEVELS`, Cây Hạt Mầm, Bảng Vàng. Đổi quà không trừ Hạt Mầm (các dòng âm
  `source = 'store'` của bản cũ bị bỏ qua). Người chơi mới nhận `WELCOME_SEEDS` một lần (`ref = 'welcome'`).
- **Giọt Sương** (tài nguyên quý hiếm để đổi quà): sổ riêng `game_dew` (dương: nhận, âm: đổi quà), chỉ nhận được từ
  **Thử thách Thực chiến** (`DEW_GAMES`: Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng, Thám Tử Báo Cáo Tài Chính, Bản Lĩnh Vào Lệnh chấm ở
  `wyckoff/order_drill.py`) và do server chấm
  lại: mỗi trò +1 tới +3 theo bậc kết quả (`DEW_TIERS`), tối đa một lần có thưởng mỗi trò mỗi ngày và `DEW_DAILY_CAP`
  Giọt Sương mỗi ngày. Tưới cây, nhiệm vụ, Rương Quà, quà khởi nghiệp và các trò luyện tập chỉ cho Hạt Mầm. Người chơi có
  từ trước ngày ra mắt nhận `LEGACY_DEW` Giọt Sương một lần (migration 3).
- **Lượt chơi** (`game_plays`): mỗi ván của các trò chạy ở trình duyệt (Bắt Nhịp Sóng, Thám Tử, Đấu Trường, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô, Bản Lĩnh Vào Lệnh) gửi kết quả
  lên `POST /api/games/plays`; server kẹp Hạt Mầm theo trần mỗi ván `PLAY_MAX` và số ván có thưởng mỗi ngày
  `DAILY_PLAYS`, `ref` của ván do trình duyệt sinh nên gửi lại không cộng hai lần. Vòng Quay ghi lượt chơi ở server
  (`record_play` trong giao dịch của `CycleStore`). Kết quả các trò chạy ở trình duyệt là tự báo, nên trần thưởng là
  giới hạn duy nhất; trò cần chống gian lận thật (Dự Đoán Phiên Mai, Vòng Quay) do server chấm.
- **Rương Quà** (`CHEST_SEEDS`, mã `chest` trong `game_quest_claims`): nhận thưởng đủ mọi nhiệm vụ trong ngày thì mở rương nhận thêm một lần mỗi ngày (`chest` trong `/api/games/lobby`).
- **Nhiệm vụ hôm nay** (`QUESTS`, bảng `game_quest_claims`): server tự xét đã làm chưa từ `pulse_votes`, `game_plays`
  trong ngày (giờ Việt Nam); nhận thưởng một lần mỗi ngày.
- **Cửa hàng** (`STORE`, bảng `game_items`): đổi Giọt Sương lấy vật phẩm chỉ có tác dụng trong trò chơi (kính lúp, huy hiệu
  ở bảng giải nhóm, khung avatar ở Bảng Vàng). Không đổi ra gói, tiền hay quyền gì khác (docs/journey.md). Món `soon` chưa đổi được.
- **Túi đồ** (`inventory`): món đã đổi, chia nhóm `ITEM_GROUP`, cách dùng `ITEM_KIND`:
  - Khiên Bảo Vệ Chuỗi (bị động): hôm qua không chơi, hôm kia có chơi (hoặc đã được giữ) thì lần mở ví kế tiếp tự trừ một
    khiên, ghi `game_items` `ref = 'freeze:<ngày lỡ>'`; ngày đó tính như có chơi trong chuỗi (`_activity_days`). Lỡ từ
    hai ngày liên tiếp thì khiên không cứu, không bị trừ.
  - Món có thời hạn (`TIMED_HOURS`: Thẻ Nhân Đôi 24 giờ, Radar 7 ngày): bấm Kích hoạt trừ một món, ghi
    `ref = 'activate:<hết hạn>'`; đang hiệu lực thì không kích hoạt chồng. Thẻ Nhân Đôi đang hiệu lực thì mỗi lần cộng
    Hạt Mầm từ trò chơi, nhiệm vụ, Rương Quà, Dự Đoán Phiên Mai có thêm một dòng bằng số đó (`seed_bonus`, `source =
    'double'`), tính vào cấp bậc nhưng không tính vào Bảng Vàng tuần; tưới cây và quà khởi nghiệp không nhân.
  - Huy hiệu, khung (trang bị): mặc định đang trang bị; tháo, gắn lại lưu ở `game_equips`.
- **Chuỗi ngày chơi**: số ngày liên tiếp tới hôm nay (hoặc hôm qua nếu hôm nay chưa chơi) có lượt chơi hay phiếu dự đoán.
- **Tưới Cây Hạt Vàng** (`WATER_SEEDS`): mỗi ngày (giờ Việt Nam) tưới một lần được `WATER_SEEDS` Hạt Mầm, dòng sổ
  `source = 'water'`, `ref = 'water:<ngày>'` nên bấm lại không cộng hai lần. Tính vào tổng tích lũy (cấp bậc), không tính vào
  Bảng Vàng tuần và chuỗi ngày chơi (chuỗi chỉ tính lượt chơi, phiếu dự đoán).
- **Nhắc tôi** (`SOON_GAMES`, bảng `game_waitlist`): người chơi bấm Nhắc tôi ở thẻ trò sắp ra mắt; khi trò ra mắt,
  `scripts/game_waitlist.py launch` gọi `notify_launch` ghi một tin chuông cho mỗi người đăng ký (một lần, `notified_at`).
- **Bảng Vàng tuần**: tổng Hạt Mầm nhận từ thứ Hai (không tính quà khởi nghiệp, đổi quà), tên là biệt danh của mục
  Giải đấu, chưa có biệt danh thì "Nhà đầu tư"; không lộ email, tên đăng nhập.
"""
from __future__ import annotations

import json
import secrets
from datetime import date, datetime, timedelta
from typing import Any, Callable

from wyckoff import pulse
from wyckoff.db import Database, sql_step
from wyckoff.order_drill import run_reward as order_reward

WELCOME_SEEDS = 50
LEGACY_DEW = 3              # quà chuyển đổi một lần cho người đã chơi trước khi có Giọt Sương
DEW_DAILY_CAP = 3           # Giọt Sương nhận tối đa mỗi ngày (giờ Việt Nam)
DEW_GAMES = ("duel", "cycle", "order")     # Thám Tử chỉ cho Hạt Mầm (người dùng chốt 09/12/2026)
DEW_BOT_TIER = {"novice": 1, "disciplined": 2, "composite": 3}      # thắng bot nào thì được bấy nhiêu Giọt Sương
DEW_CYCLE_TIER = {"master": 3, "manager": 2, "survivor": 1}         # danh hiệu Vòng Quay (title_of), "lesson" không có
CYCLE_RULES = 2             # bản luật của Vòng Quay (cycle_game.RULES), ghi ở `detail` của lượt chơi
REPLAY_RULES = 2            # bản luật của Bắt Nhịp Sóng (replay_bank.RULES); luật 1 chấm tối đa 50 điểm, luật 2 tính bằng mét
DUEL_RULES = 2              # bản luật của Đấu Trường Nến Mù (duel_net.RULES); luật 1 là tất tay nên % không so được
REDFLAG_RULES = 2           # bản luật của Thám Tử (RULES ở web/lib/games/redflag.ts); luật 2 ghim bằng chứng, khó hơn luật 1
SIGNAL_RULES = 2            # bản luật của Tín Hiệu Vĩ Mô (RULES ở web/lib/games/macroSignal.ts)
# Lượt theo luật cũ (Vòng Quay gần như ván nào cũng lãi trên 100%; Tín Hiệu Vĩ Mô tính điểm tới hơn 1.000, luật mới tối đa 45)
# không tính vào kỷ lục, bảng xếp hạng; dòng cũ giữ nguyên
COMPARABLE = (f"((game <> 'cycle' OR strpos(detail, '\"rules\": {CYCLE_RULES}') > 0) "
              f"AND (game <> 'replay' OR strpos(detail, '\"rules\": {REPLAY_RULES}') > 0) "
              f"AND (game <> 'duel' OR strpos(detail, '\"rules\": {DUEL_RULES}') > 0) "
              f"AND (game <> 'redflag' OR strpos(detail, '\"rules\": {REDFLAG_RULES}') > 0) "
              f"AND (game <> 'signal' OR strpos(detail, '\"rules\": {SIGNAL_RULES}') > 0))")
WATER_SEEDS = 5             # Tưới Cây Hạt Vàng, một lần mỗi ngày
LEVELS = (
    # (cấp, ngưỡng tổng tích lũy, tên, biểu tượng)
    (1, 0, "Hạt Giống Mới Gieo", "seed"),
    (2, 400, "Mầm Xanh Tập Sự", "sprout"),
    (3, 1200, "Cây Non Vững Vàng", "sapling"),
    (4, 3000, "Nhà Đầu Tư Bản Lĩnh", "tree"),
    (5, 7000, "Cổ Thụ Thị Trường", "oak"),
)
GAMES = ("pulse", "replay", "redflag", "duel", "cycle", "valuation", "governor", "signal", "order")
# Trò chạy ở trình duyệt: trần Hạt Mầm mỗi ván và số ván có thưởng mỗi ngày
PLAY_MAX = {"replay": 50, "redflag": 75, "duel": 20, "valuation": 60, "governor": 50, "signal": 45, "order": 90}
DAILY_PLAYS = {"replay": 10, "redflag": 10, "duel": 20, "valuation": 10, "governor": 10, "signal": 10, "order": 10}
CHEST_ID = "chest"
CHEST_SEEDS = 20            # Rương Quà: nhận tất cả nhiệm vụ trong ngày thì mở rương, một lần mỗi ngày
QUESTS = (
    # (mã, tên, Hạt Mầm, trò, đường dẫn)
    ("pulse", "Chốt phiếu Dự Đoán Phiên Mai", 10, "pulse", "/tro-choi/du-doan-phien-mai"),
    ("replay", "Hoàn thành 1 lượt Bắt Nhịp Sóng Wyckoff", 15, "replay", "/tro-choi/bat-nhip-song"),
    ("redflag", "Phá 1 vụ án Thám Tử Báo Cáo Tài Chính", 15, "redflag", "/tro-choi/tham-tu-bctc"),
)
STORE = (
    # (mã, tên, mô tả, giá bằng Giọt Sương, số lượng mỗi lần đổi, chỉ một lần, sắp có)
    ("magnifier", "Gói 5 Kính Lúp Thám Tử", "Dùng kính lúp ở Thám Tử Báo Cáo Tài Chính mà không bị trừ điểm vụ án.", 2, 5, False, False),
    ("vip_ticket", "Vé Tạo Giải Đấu VIP", "Giải nhóm tối đa 100 người.", 5, 1, False, True),
    ("founder_badge", "Huy Hiệu \"Nhà Tạo Lập\"", "Gắn cạnh biệt danh trên bảng xếp hạng giải nhóm.", 10, 1, True, False),
    ("case_study", "Bộ Case Study Wyckoff Chuyên Sâu", "Các ca phân tích Wyckoff trên biểu đồ thật.", 15, 1, True, True),
    # Khiên, Thẻ Nhân Đôi mở bán từ 10/12/2026; Radar chưa có tác dụng nên "Sắp có", chỉ mô tả trạng thái dòng tiền
    ("streak_freeze", "Khiên Bảo Vệ Chuỗi", "Tự động giữ nguyên chuỗi ngày chơi nếu bạn lỡ bỏ 1 ngày.", 3, 1, False, False),
    ("double_seeds", "Thẻ Nhân Đôi Hạt Mầm (24h)",
     "Nhân đôi Hạt Mầm nhận được từ mọi trò chơi và nhiệm vụ trong 24 giờ kể từ khi kích hoạt.", 6, 1, False, False),
    ("whale_radar", "Radar Dòng Tiền Cá Mập (7 ngày)",
     "Xem trạng thái dòng tiền lớn trong Đầu tư giả lập suốt 7 ngày. Chỉ mô tả, không gợi ý mua bán.", 8, 1, False, True),
    ("bull_frame", "Khung Avatar \"Bò Tót Phố Wall\"", "Khung viền phát sáng độc quyền quanh ảnh đại diện trên Bảng Vàng và bảng giải nhóm.",
     12, 1, True, False),
)
STORE_BY_ID = {s[0]: s for s in STORE}
# Cách dùng trong Túi đồ: dùng trong trò chơi, bị động, kích hoạt có thời hạn, trang bị
ITEM_KIND = {"magnifier": "consumable", "vip_ticket": "consumable", "case_study": "consumable", "streak_freeze": "passive",
             "double_seeds": "timed", "whale_radar": "timed", "founder_badge": "equip", "bull_frame": "equip"}
# Nhóm công năng: trợ giúp trò chơi, tăng cường và phân tích, huy hiệu và khung
ITEM_GROUP = {"magnifier": "game", "vip_ticket": "game", "streak_freeze": "game", "double_seeds": "boost",
              "whale_radar": "boost", "case_study": "boost", "founder_badge": "cosmetic", "bull_frame": "cosmetic"}
TIMED_HOURS = {"double_seeds": 24, "whale_radar": 24 * 7}
SOON_GAMES = {
    # mã -> tên của trò sắp ra mắt (thẻ úp ở Sảnh chơi, nút Nhắc tôi)
    "composite-man": "Thám tử Composite Man",
    "doc-vi-dong-tien": "Đọc vị dòng tiền",
    "giu-vung-tay-cheo": "Giữ vững tay chèo",
}
EXCLUDED_FROM_BOARD = ("welcome", "store", "water", "double")
BOARD_SIZE = 20
BOARD_GAMES = (
    # (trò, tên, đơn vị của số xếp hạng)
    ("replay", "Bắt Nhịp Sóng Wyckoff", "m"),
    ("redflag", "Thám Tử Báo Cáo Tài Chính", "điểm"),
    ("duel", "Đấu Trường Nến Mù", "%"),
    ("cycle", "Vòng Quay Khủng Hoảng", "%"),
    ("valuation", "Cân Định Giá", "điểm"),
    ("governor", "Thống Đốc Ngân Hàng", "điểm"),
    ("signal", "Tín Hiệu Vĩ Mô", "Hạt Mầm"),
    ("order", "Thử Thách Bản Lĩnh Vào Lệnh", "điểm"),
    ("pulse", "Dự Đoán Phiên Mai", "Hạt Mầm"),
)

MIGRATIONS = [
    sql_step(1, "lượt chơi, nhiệm vụ, vật phẩm của Sảnh Gieo Hạt",
             """CREATE TABLE IF NOT EXISTS game_plays (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 game TEXT NOT NULL,
                 ref TEXT NOT NULL,
                 score DOUBLE PRECISION,
                 won INTEGER NOT NULL DEFAULT 0,
                 seeds INTEGER NOT NULL DEFAULT 0,
                 detail TEXT NOT NULL DEFAULT '{}',
                 created TEXT NOT NULL,
                 UNIQUE (user_key, ref))""",
             "CREATE INDEX IF NOT EXISTS game_plays_user ON game_plays (user_key, game, created)",
             """CREATE TABLE IF NOT EXISTS game_quest_claims (
                 user_key TEXT NOT NULL,
                 day TEXT NOT NULL,
                 quest TEXT NOT NULL,
                 amount INTEGER NOT NULL,
                 created TEXT NOT NULL,
                 PRIMARY KEY (user_key, day, quest))""",
             """CREATE TABLE IF NOT EXISTS game_items (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 item TEXT NOT NULL,
                 qty INTEGER NOT NULL,
                 ref TEXT NOT NULL,
                 created TEXT NOT NULL)""",
             "CREATE INDEX IF NOT EXISTS game_items_user ON game_items (user_key, item)"),
    sql_step(2, "danh sách chờ trò sắp ra mắt (Nhắc tôi)",
             """CREATE TABLE IF NOT EXISTS game_waitlist (
                 user_key TEXT NOT NULL,
                 game TEXT NOT NULL,
                 created TEXT NOT NULL,
                 notified_at TEXT,
                 PRIMARY KEY (user_key, game))"""),
    sql_step(3, "sổ Giọt Sương (đổi quà) và quà chuyển đổi cho người chơi cũ",
             """CREATE TABLE IF NOT EXISTS game_dew (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 source TEXT NOT NULL,
                 ref TEXT NOT NULL,
                 amount INTEGER NOT NULL,
                 created TEXT NOT NULL,
                 UNIQUE (user_key, ref))""",
             "CREATE INDEX IF NOT EXISTS game_dew_user ON game_dew (user_key, created)",
             f"""INSERT INTO game_dew (user_key, source, ref, amount, created)
                 SELECT DISTINCT user_key, 'legacy', 'legacy', {LEGACY_DEW},
                        to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS')
                 FROM game_seeds WHERE source <> 'welcome' AND amount > 0
                 ON CONFLICT (user_key, ref) DO NOTHING"""),
    sql_step(4, "trạng thái trang bị huy hiệu, khung avatar (Túi đồ)",
             """CREATE TABLE IF NOT EXISTS game_equips (
                 user_key TEXT NOT NULL,
                 item TEXT NOT NULL,
                 equipped INTEGER NOT NULL,
                 updated TEXT NOT NULL,
                 PRIMARY KEY (user_key, item))"""),
]


def ensure(db: Database) -> None:
    pulse.ensure(db)            # bảng game_seeds dùng chung
    db.migrate("arcade", MIGRATIONS)


class ArcadeError(ValueError):
    """Dữ liệu gửi lên sai, món không có: 422."""


class ArcadeConflict(RuntimeError):
    """Không đủ Hạt Mầm, đã nhận, chưa làm nhiệm vụ, hết kính lúp: 409."""


def level_of(total: int) -> dict[str, Any]:
    """Cấp bậc theo tổng Hạt Mầm tích lũy, kèm cấp kế tiếp và số còn thiếu."""
    cur = [lv for lv in LEVELS if total >= lv[1]][-1]
    nxt = next((lv for lv in LEVELS if lv[1] > total), None)
    out: dict[str, Any] = {"level": cur[0], "title": cur[2], "icon": cur[3], "floor": cur[1],
                           "next": None, "next_title": None, "missing": 0, "progress_pct": 100.0}
    if nxt:
        out.update(next=nxt[1], next_title=nxt[2], missing=nxt[1] - total,
                   progress_pct=round((total - cur[1]) / (nxt[1] - cur[1]) * 100, 1))
    return out


def streak_of(days: set[date], today: date) -> int:
    """Số ngày liên tiếp có hoạt động, tính tới hôm nay; hôm nay chưa chơi thì tính tới hôm qua."""
    d = today if today in days else today - timedelta(days=1)
    n = 0
    while d in days:
        n += 1
        d -= timedelta(days=1)
    return n


def double_until(c: Any, user: str) -> datetime | None:
    """Hết hạn của Thẻ Nhân Đôi Hạt Mầm kích hoạt gần nhất (có thể đã qua)."""
    return _active_until(c, user, "double_seeds")


def _active_until(c: Any, user: str, item: str) -> datetime | None:
    rows = c.execute("SELECT ref FROM game_items WHERE user_key = ? AND item = ? AND ref LIKE 'activate:%'",
                     (user, item)).fetchall()
    ends = [datetime.fromisoformat(r[0].split(":", 1)[1]) for r in rows]
    return max(ends) if ends else None


def seed_bonus(c: Any, user: str, ref: str, amount: int, at: datetime) -> int:
    """Thẻ Nhân Đôi đang hiệu lực lúc `at`: ghi thêm `amount` Hạt Mầm (`source = 'double'`, `ref = 'double:<ref>'`) trong
    giao dịch đang mở. Gọi ngay sau khi cộng Hạt Mầm của trò chơi, nhiệm vụ; trả số cộng thêm (0 khi không có thẻ)."""
    if amount <= 0:
        return 0
    until = double_until(c, user)
    if until is None or at >= until:
        return 0
    r = c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, 'double', ?, ?, ?) "
                  "ON CONFLICT (user_key, ref) DO NOTHING RETURNING id",
                  (user, f"double:{ref}", amount, at.isoformat(timespec="seconds"))).fetchone()
    return amount if r is not None else 0


def _day_range(d: date) -> tuple[str, str]:
    return d.isoformat(), (d + timedelta(days=1)).isoformat()


def record_play(c: Any, user: str, game: str, ref: str, *, score: float | None, won: bool, seeds: int,
                detail: dict[str, Any], now: str) -> bool:
    """Ghi một lượt chơi trong giao dịch đang mở (Vòng Quay gọi từ `CycleStore`). Trả False nếu `ref` đã ghi."""
    r = c.execute("INSERT INTO game_plays (user_key, game, ref, score, won, seeds, detail, created) "
                  "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_key, ref) DO NOTHING RETURNING id",
                  (user, game, ref, score, int(won), seeds, json.dumps(detail), now)).fetchone()
    return r is not None


def grant_dew(c: Any, user: str, game: str, ref: str, tier: int, *, now: datetime) -> tuple[int, str | None]:
    """Cấp `tier` Giọt Sương cho thử thách `game` trong giao dịch đang mở (Vòng Quay gọi từ `CycleStore`).
    Trả (số nhận, lý do không nhận hoặc nhận ít). Mỗi trò một lần có thưởng mỗi ngày, tổng `DEW_DAILY_CAP` mỗi ngày;
    `ref` đã ghi thì không cộng lại. Gọi sau `c.lock(f"arcade:{user}")` hoặc trong giao dịch đã khóa theo người dùng."""
    if game not in DEW_GAMES or tier <= 0:
        return 0, None
    lo, hi = _day_range(now.date())
    key = f"dew:{ref}"
    if c.execute("SELECT 1 FROM game_dew WHERE user_key = ? AND ref = ?", (user, key)).fetchone() is not None:
        return 0, "duplicate"
    rows = c.execute("SELECT source, amount FROM game_dew WHERE user_key = ? AND amount > 0 AND source <> 'legacy' "
                     "AND created >= ? AND created < ?", (user, lo, hi)).fetchall()
    if any(r[0] == game for r in rows):
        return 0, "game_done"
    left = DEW_DAILY_CAP - sum(int(r[1]) for r in rows)
    amount = min(tier, left)
    if amount <= 0:
        return 0, "day_cap"
    c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, ?) "
              "ON CONFLICT (user_key, ref) DO NOTHING", (user, game, key, amount, now.isoformat(timespec="seconds")))
    return amount, ("day_cap" if amount < tier else None)


class ArcadeStore:
    def __init__(self, db: Database, now: Callable[[], datetime], *,
                 names: Callable[[list[str]], dict[str, str]] | None = None,
                 duel_bank: Any = None, duel_rules: Callable[[], Any] | None = None,
                 replay_bank: Any = None) -> None:
        self.db = db
        self.now = now
        self.names = names or (lambda users: {})
        self.duel_bank = duel_bank          # DuelBank, để chấm lại trận Đấu Trường khi cấp Giọt Sương
        self.duel_rules = duel_rules        # () -> DuelRules
        self.replay_bank = replay_bank      # ReplayBank, để chấm lại lượt Bắt Nhịp Sóng

    def _conn(self) -> Any:
        ensure(self.db)
        return self.db.connect()

    def _stamp(self) -> str:
        return self.now().isoformat(timespec="seconds")

    # -------------------------------------------------------------- ví

    def _welcome(self, c: Any, user: str) -> None:
        c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, 'welcome', 'welcome', ?, ?) "
                  "ON CONFLICT (user_key, ref) DO NOTHING", (user, WELCOME_SEEDS, self._stamp()))

    @staticmethod
    def _balance(c: Any, user: str) -> tuple[int, int]:
        """(Hạt Mầm, tổng tích lũy): bằng nhau vì Hạt Mầm chỉ tăng, dòng âm của bản cũ (đổi quà) không tính."""
        r = c.execute("SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) "
                      "FROM game_seeds WHERE user_key = ?", (user,)).fetchone()
        total = int(r[0])
        return total, total

    @staticmethod
    def _dew(c: Any, user: str) -> tuple[int, int]:
        """(Giọt Sương khả dụng, tổng đã nhận)."""
        r = c.execute("SELECT COALESCE(SUM(amount), 0), COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) "
                      "FROM game_dew WHERE user_key = ?", (user,)).fetchone()
        return int(r[0]), int(r[1])

    def _dew_today(self, c: Any, user: str) -> int:
        lo, hi = _day_range(self.now().date())
        r = c.execute("SELECT COALESCE(SUM(amount), 0) FROM game_dew WHERE user_key = ? AND amount > 0 AND source <> 'legacy' "
                      "AND created >= ? AND created < ?", (user, lo, hi)).fetchone()
        return int(r[0])

    def _activity_days(self, c: Any, users: list[str], since: date) -> dict[str, set[date]]:
        out: dict[str, set[date]] = {u: set() for u in users}
        if not users:
            return out
        marks = ", ".join("?" * len(users))
        for table in ("game_plays", "pulse_votes"):
            rows = c.execute(f"SELECT user_key, SUBSTRING(created, 1, 10) FROM {table} WHERE user_key IN ({marks}) "
                             "AND created >= ? GROUP BY 1, 2", (*users, since.isoformat())).fetchall()
            for u, d in rows:
                out[u].add(date.fromisoformat(d))
        # Ngày được Khiên Bảo Vệ Chuỗi giữ tính như có chơi
        rows = c.execute(f"SELECT user_key, ref FROM game_items WHERE item = 'streak_freeze' AND ref LIKE 'freeze:%' "
                         f"AND user_key IN ({marks})", tuple(users)).fetchall()
        for u, ref in rows:
            out[u].add(date.fromisoformat(ref.split(":", 1)[1]))
        return out

    def _auto_freeze(self, c: Any, user: str, today: date) -> None:
        """Hôm qua lỡ, hôm kia có chơi (hoặc đã được giữ) và còn khiên: trừ một khiên để giữ chuỗi. Gọi sau `c.lock`."""
        missed = today - timedelta(days=1)
        days = self._activity_days(c, [user], today - timedelta(days=3))[user]
        if missed in days or missed - timedelta(days=1) not in days:
            return
        if self._inventory(c, user).get("streak_freeze", 0) <= 0:
            return
        c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, 'streak_freeze', -1, ?, ?)",
                  (user, f"freeze:{missed.isoformat()}", self._stamp()))

    def _inventory(self, c: Any, user: str) -> dict[str, int]:
        rows = c.execute("SELECT item, COALESCE(SUM(qty), 0) FROM game_items WHERE user_key = ? GROUP BY item",
                         (user,)).fetchall()
        return {r[0]: int(r[1]) for r in rows}

    def wallet(self, user: str) -> dict[str, Any]:
        """Hạt Mầm (`balance` = `total`, chỉ tăng), Giọt Sương, cấp bậc, chuỗi ngày chơi, vật phẩm. Lần đầu gọi thì tặng quà khởi nghiệp."""
        today = self.now().date()
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            self._welcome(c, user)
            self._auto_freeze(c, user, today)
            balance, total = self._balance(c, user)
            dew, dew_total = self._dew(c, user)
            dew_today = self._dew_today(c, user)
            days = self._activity_days(c, [user], today - timedelta(days=400))[user]
            items = self._inventory(c, user)
            watered = c.execute("SELECT 1 FROM game_seeds WHERE user_key = ? AND ref = ?",
                                (user, f"water:{today.isoformat()}")).fetchone() is not None
        return {"balance": balance, "total": total, **level_of(total), "streak": streak_of(days, today),
                "dew": dew, "dew_total": dew_total, "dew_today": dew_today, "dew_cap": DEW_DAILY_CAP,
                "played_today": today in days, "items": items, "welcome": WELCOME_SEEDS,
                "watered_today": watered, "water_seeds": WATER_SEEDS,
                "levels": [{"level": lv[0], "floor": lv[1], "title": lv[2], "icon": lv[3]} for lv in LEVELS]}

    # -------------------------------------------------------------- lượt chơi

    def report(self, user: str, game: str, ref: str, *, score: float | None, won: bool, seeds: int,
               detail: dict[str, Any]) -> dict[str, Any]:
        """Kết quả một ván của trò chạy ở trình duyệt. Hạt Mầm kẹp theo trần mỗi ván và số ván có thưởng trong ngày."""
        if game not in PLAY_MAX:
            raise ArcadeError("Trò chơi không hợp lệ.")
        if not ref or len(ref) > 64:
            raise ArcadeError("Mã ván không hợp lệ.")
        if game == "replay":
            score, won, seeds, detail = self._replay_judge(score, won, seeds, detail)
        today = self.now().date()
        lo, hi = _day_range(today)
        now = self._stamp()
        granted = bonus = 0
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            self._welcome(c, user)
            n = c.execute("SELECT COUNT(*) FROM game_plays WHERE user_key = ? AND game = ? AND seeds > 0 "
                          "AND created >= ? AND created < ?", (user, game, lo, hi)).fetchone()[0]
            if game == "order":
                # Bản Lĩnh Vào Lệnh: Hạt Mầm do server chấm lại từ nhật ký lệnh, không tin số trình duyệt gửi
                reward = order_reward(detail)
                seeds = reward[0] if reward else 0
            duel_out = None
            if game == "duel" and "picks" in detail:
                # Trận với bot theo luật 2: thắng thua, Hạt Mầm chấm lại từ 10 lựa chọn
                duel_out, seeds = self._duel_judge(detail)
                won = duel_out == "win"
            want = max(0, min(int(seeds), PLAY_MAX[game]))
            amount = want if int(n) < DAILY_PLAYS[game] else 0
            fresh = record_play(c, user, game, f"{game}:{ref}", score=score, won=won, seeds=amount,
                                detail=detail, now=now)
            if fresh and amount:
                c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, ?) "
                          "ON CONFLICT (user_key, ref) DO NOTHING", (user, game, f"play:{game}:{ref}", amount, now))
                granted = amount
                bonus = seed_bonus(c, user, f"play:{game}:{ref}", amount, self.now())
            capped = fresh and want > 0 and amount == 0
            dew, dew_note = 0, None
            if fresh and game in DEW_GAMES and not detail.get("practice"):
                tier = DEW_BOT_TIER.get(str(detail.get("bot")), 0) if duel_out == "win" else self._dew_tier(game, detail)
                dew, dew_note = grant_dew(c, user, game, f"{game}:{ref}", tier, now=self.now())
                dew_note = dew_note or ("not_met" if tier == 0 else None)
        return {"seeds": granted, "bonus": bonus, "capped": capped, "duplicate": not fresh, "daily_plays": DAILY_PLAYS[game],
                "dew": dew, "dew_note": dew_note, "wallet": self.wallet(user)}

    def _replay_judge(self, score: float | None, won: bool, seeds: int,
                      detail: dict[str, Any]) -> tuple[float | None, bool, int, dict[str, Any]]:
        """Bắt Nhịp Sóng: điểm, số sóng đúng, Hạt Mầm chấm lại từ 5 lời gọi `detail.calls`. Lượt không có lời gọi (trang
        còn mở bản cũ) giữ số tự báo nhưng không mang bản luật 2 nên không vào kỷ lục."""
        from wyckoff.replay_bank import WINS_TO_WIN, judge
        if "calls" not in detail:
            return score, won, seeds, {k: v for k, v in detail.items() if k != "rules"}
        r = judge(self.replay_bank.find, detail["calls"]) if self.replay_bank is not None else None
        if r is None:
            raise ArcadeError("Không chấm lại được lượt này: biểu đồ đã đổi, hãy chơi lượt mới.")
        return r["score"], r["wins"] >= WINS_TO_WIN, r["seeds"], {"rules": REPLAY_RULES, "wins": r["wins"], "calls": detail["calls"]}

    def _dew_tier(self, game: str, detail: dict[str, Any]) -> int:
        """Bậc Giọt Sương (0 tới 3) do server chấm lại từ chi tiết ván, không tin điểm trình duyệt tự báo."""
        if game == "order":
            reward = order_reward(detail)
            return reward[1] if reward else 0
        return 0

    def _duel_judge(self, detail: dict[str, Any]) -> tuple[str | None, int]:
        """(kết quả, Hạt Mầm) của trận với bot `bot` ở kịch bản `scenarioId` từ 10 lựa chọn `picks`; không chấm được thì
        (None, 0): không thưởng."""
        from wyckoff.duel import OrderError
        from wyckoff.duel_net import judge
        bot, sid = detail.get("bot"), detail.get("scenarioId")
        if self.duel_bank is None or self.duel_rules is None or bot not in DEW_BOT_TIER or not isinstance(sid, str):
            return None, 0
        scenario = self.duel_bank.find(sid[:64])
        if scenario is None:
            return None, 0
        try:
            return judge(scenario, bot, self.duel_rules(), detail.get("picks"))
        except OrderError:
            return None, 0

    def stats(self, c: Any, user: str) -> dict[str, dict[str, Any]]:
        rows = c.execute(f"SELECT game, COUNT(*), MAX(CASE WHEN {COMPARABLE} THEN score END), SUM(won), SUM(seeds) FROM game_plays WHERE user_key = ? "
                         "GROUP BY game", (user,)).fetchall()
        out = {g: {"plays": 0, "best": None, "wins": 0, "seeds": 0} for g in GAMES}
        for g, n, best, won, seeds in rows:
            if g in out:
                out[g] = {"plays": int(n), "best": None if best is None else float(best), "wins": int(won or 0),
                          "seeds": int(seeds or 0)}
        r = c.execute("SELECT COUNT(*), COALESCE(SUM(correct), 0), COALESCE(SUM(seeds), 0) FROM pulse_votes "
                      "WHERE user_key = ?", (user,)).fetchone()
        out["pulse"] = {"plays": int(r[0]), "best": None, "wins": int(r[1]), "seeds": int(r[2])}
        return out

    # -------------------------------------------------------------- nhiệm vụ

    def _quest_done(self, c: Any, user: str, quest: str, today: date) -> bool:
        lo, hi = _day_range(today)
        if quest == "pulse":
            r = c.execute("SELECT 1 FROM pulse_votes WHERE user_key = ? AND created >= ? AND created < ? LIMIT 1",
                          (user, lo, hi)).fetchone()
        elif quest == "replay":
            r = c.execute("SELECT 1 FROM game_plays WHERE user_key = ? AND game = 'replay' AND created >= ? "
                          "AND created < ? LIMIT 1", (user, lo, hi)).fetchone()
        else:   # redflag: phá được ít nhất một vụ
            r = c.execute("SELECT 1 FROM game_plays WHERE user_key = ? AND game = 'redflag' AND won = 1 AND created >= ? "
                          "AND created < ? LIMIT 1", (user, lo, hi)).fetchone()
        return r is not None

    def quests(self, c: Any, user: str) -> list[dict[str, Any]]:
        today = self.now().date()
        claimed = {r[0] for r in c.execute("SELECT quest FROM game_quest_claims WHERE user_key = ? AND day = ?",
                                           (user, today.isoformat())).fetchall()}
        return [{"id": q[0], "title": q[1], "seeds": q[2], "game": q[3], "href": q[4],
                 "done": self._quest_done(c, user, q[0], today), "claimed": q[0] in claimed} for q in QUESTS]

    def chest(self, c: Any, user: str) -> dict[str, Any]:
        """Rương Quà hôm nay: mở được khi đã nhận thưởng mọi nhiệm vụ trong ngày (`ready`), nhận một lần (`claimed`)."""
        today = self.now().date().isoformat()
        got = {r[0] for r in c.execute("SELECT quest FROM game_quest_claims WHERE user_key = ? AND day = ?", (user, today)).fetchall()}
        return {"seeds": CHEST_SEEDS, "ready": all(q[0] in got for q in QUESTS) and CHEST_ID not in got, "claimed": CHEST_ID in got}

    def claim(self, user: str, quest: str) -> dict[str, Any]:
        is_chest = quest == CHEST_ID
        q = (CHEST_ID, "Rương Quà", CHEST_SEEDS) if is_chest else next((x for x in QUESTS if x[0] == quest), None)
        if q is None:
            raise ArcadeError("Nhiệm vụ không có.")
        today = self.now().date().isoformat()
        now = self._stamp()
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            if is_chest:
                ch = self.chest(c, user)
                if not ch["ready"] and not ch["claimed"]:   # đã nhận thì rơi xuống INSERT và báo "đã nhận"
                    raise ArcadeConflict("Nhận hết thưởng nhiệm vụ hôm nay để mở rương.")
            elif not self._quest_done(c, user, quest, self.now().date()):
                raise ArcadeConflict("Nhiệm vụ chưa hoàn thành.")
            r = c.execute("INSERT INTO game_quest_claims (user_key, day, quest, amount, created) VALUES (?, ?, ?, ?, ?) "
                          "ON CONFLICT DO NOTHING RETURNING day", (user, today, quest, q[2], now)).fetchone()
            if r is None:
                raise ArcadeConflict("Đã nhận thưởng nhiệm vụ này hôm nay.")
            c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, 'quest', ?, ?, ?)",
                      (user, f"quest:{today}:{quest}", q[2], now))
            bonus = seed_bonus(c, user, f"quest:{today}:{quest}", q[2], self.now())
        return {"seeds": q[2], "bonus": bonus, "wallet": self.wallet(user)}

    def water(self, user: str) -> dict[str, Any]:
        """Tưới Cây Hạt Vàng: +WATER_SEEDS Hạt Mầm, một lần mỗi ngày (409 khi đã tưới)."""
        today = self.now().date().isoformat()
        with self._conn() as c:
            self._welcome(c, user)
            r = c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, 'water', ?, ?, ?) "
                          "ON CONFLICT (user_key, ref) DO NOTHING RETURNING id",
                          (user, f"water:{today}", WATER_SEEDS, self._stamp())).fetchone()
            if r is None:
                raise ArcadeConflict("Hôm nay bạn đã tưới cây rồi, mai quay lại nhé.")
        return {"seeds": WATER_SEEDS, "wallet": self.wallet(user)}

    # -------------------------------------------------------------- cửa hàng

    def store(self, items: dict[str, int]) -> list[dict[str, Any]]:
        return [{"id": s[0], "title": s[1], "body": s[2], "price": s[3], "qty": s[4], "once": s[5], "soon": s[6],
                 "owned": items.get(s[0], 0)} for s in STORE]

    def buy(self, user: str, item: str) -> dict[str, Any]:
        s = STORE_BY_ID.get(item)
        if s is None:
            raise ArcadeError("Món không có trong cửa hàng.")
        if s[6]:
            raise ArcadeConflict("Món này sắp có, chưa đổi được.")
        now = self._stamp()
        ref = secrets.token_urlsafe(9)
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            self._welcome(c, user)
            if s[5] and self._inventory(c, user).get(item, 0) > 0:
                raise ArcadeConflict("Bạn đã có món này.")
            dew, _ = self._dew(c, user)
            if dew < s[3]:
                raise ArcadeConflict(f"Chưa đủ Giọt Sương: cần {s[3]}, đang có {dew}.")
            c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, 'store', ?, ?, ?)",
                      (user, f"store:{ref}", -s[3], now))
            c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, ?, ?, ?, ?)",
                      (user, item, s[4], f"buy:{ref}", now))
        return {"item": item, "wallet": self.wallet(user), "inventory": self._bag(user)}

    def use_magnifier(self, user: str) -> dict[str, Any]:
        """Dùng một kính lúp đã đổi (Thám Tử): trừ một khỏi kho. Hết thì 409, trò chơi dùng luật trừ điểm cũ."""
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            if self._inventory(c, user).get("magnifier", 0) <= 0:
                raise ArcadeConflict("Hết kính lúp.")
            c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, 'magnifier', -1, 'use', ?)",
                      (user, self._stamp()))
            left = self._inventory(c, user).get("magnifier", 0)
        return {"magnifier": left}

    @staticmethod
    def _holders(c: Any, item: str, users: list[str]) -> set[str]:
        """Người trong `users` đang có món `item` (món một lần như huy hiệu, khung avatar)."""
        if not users:
            return set()
        marks = ", ".join("?" * len(users))
        rows = c.execute(f"SELECT user_key FROM game_items WHERE item = ? AND user_key IN ({marks}) "
                         f"GROUP BY user_key HAVING SUM(qty) > 0", (item, *users)).fetchall()
        off = {r[0] for r in c.execute(f"SELECT user_key FROM game_equips WHERE item = ? AND equipped = 0 "
                                       f"AND user_key IN ({marks})", (item, *users)).fetchall()}
        return {r[0] for r in rows} - off

    def inventory(self, c: Any, user: str) -> list[dict[str, Any]]:
        """Túi đồ: món đã từng đổi (theo thứ tự cửa hàng), còn bao nhiêu, đã dùng bao nhiêu, trạng thái `ready` (còn dùng
        được), `active` (đang hiệu lực, đang trang bị) hoặc `depleted` (đã dùng hết)."""
        rows = c.execute("SELECT item, COALESCE(SUM(qty), 0), COALESCE(SUM(CASE WHEN qty > 0 THEN qty ELSE 0 END), 0) "
                         "FROM game_items WHERE user_key = ? GROUP BY item", (user,)).fetchall()
        have = {r[0]: (int(r[1]), int(r[2])) for r in rows}
        off = {r[0] for r in c.execute("SELECT item FROM game_equips WHERE user_key = ? AND equipped = 0", (user,)).fetchall()}
        now = self.now()
        out = []
        for s in STORE:
            owned, got = have.get(s[0], (0, 0))
            if got <= 0:
                continue
            kind = ITEM_KIND.get(s[0], "consumable")
            until = _active_until(c, user, s[0]) if kind == "timed" else None
            live = until is not None and until > now
            equipped = (owned > 0 and s[0] not in off) if kind == "equip" else None
            status = ("active" if live or equipped else "ready" if owned > 0 else "depleted")
            out.append({"id": s[0], "title": s[1], "body": s[2], "kind": kind, "group": ITEM_GROUP.get(s[0], "game"),
                        "owned": owned, "used": got - owned, "status": status, "equipped": equipped,
                        "active_until": until.isoformat(timespec="seconds") if live else None,
                        "hours": TIMED_HOURS.get(s[0])})
        return out

    def _bag(self, user: str) -> list[dict[str, Any]]:
        with self._conn() as c:
            return self.inventory(c, user)

    def activate(self, user: str, item: str) -> dict[str, Any]:
        """Kích hoạt một món có thời hạn (Thẻ Nhân Đôi 24 giờ): trừ một món, hiệu lực từ bây giờ. Đang hiệu lực: 409."""
        if item not in TIMED_HOURS or item not in STORE_BY_ID:
            raise ArcadeError("Món này không kích hoạt được.")
        now = self.now()
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            until = _active_until(c, user, item)
            if until is not None and until > now:
                raise ArcadeConflict("Món này đang có hiệu lực, chờ hết hạn rồi kích hoạt tiếp.")
            if self._inventory(c, user).get(item, 0) <= 0:
                raise ArcadeConflict("Bạn chưa có món này trong Túi đồ.")
            end = now + timedelta(hours=TIMED_HOURS[item])
            c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, ?, -1, ?, ?)",
                      (user, item, f"activate:{end.isoformat(timespec='seconds')}", self._stamp()))
        return {"item": item, "active_until": end.isoformat(timespec="seconds"), "inventory": self._bag(user),
                "wallet": self.wallet(user)}

    def equip(self, user: str, item: str, on: bool) -> dict[str, Any]:
        """Trang bị / tháo huy hiệu, khung avatar đã đổi (ẩn hoặc hiện trên bảng xếp hạng)."""
        if ITEM_KIND.get(item) != "equip":
            raise ArcadeError("Món này không trang bị được.")
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            if self._inventory(c, user).get(item, 0) <= 0:
                raise ArcadeConflict("Bạn chưa có món này trong Túi đồ.")
            c.execute("INSERT INTO game_equips (user_key, item, equipped, updated) VALUES (?, ?, ?, ?) "
                      "ON CONFLICT (user_key, item) DO UPDATE SET equipped = EXCLUDED.equipped, updated = EXCLUDED.updated",
                      (user, item, int(on), self._stamp()))
            return {"item": item, "equipped": on, "inventory": self.inventory(c, user)}

    def founders(self, users: list[str]) -> set[str]:
        """Người dùng có Huy hiệu Nhà Tạo Lập (bảng giải nhóm)."""
        if not users:
            return set()
        with self._conn() as c:
            return self._holders(c, "founder_badge", users)

    def framed(self, users: list[str]) -> set[str]:
        """Người dùng có Khung Avatar "Bò Tót Phố Wall" (Bảng Vàng, bảng từng trò, bảng giải nhóm)."""
        if not users:
            return set()
        with self._conn() as c:
            return self._holders(c, "bull_frame", users)

    # -------------------------------------------------------------- bảng vàng

    def board(self, c: Any, user: str) -> dict[str, Any]:
        today = self.now().date()
        monday = today - timedelta(days=today.weekday())
        marks = ", ".join("?" * len(EXCLUDED_FROM_BOARD))
        rows = c.execute(f"SELECT user_key, SUM(amount) AS s FROM game_seeds WHERE amount > 0 AND created >= ? "
                         f"AND source NOT IN ({marks}) GROUP BY user_key ORDER BY s DESC, MIN(created) LIMIT 5",
                         (monday.isoformat(), *EXCLUDED_FROM_BOARD)).fetchall()
        users = [r[0] for r in rows]
        names = self.names(users)
        days = self._activity_days(c, users, today - timedelta(days=400))
        totals = {u: self._balance(c, u)[1] for u in users}
        framed = self._holders(c, "bull_frame", users)
        out = [{"rank": i + 1, "name": names.get(u, "Nhà đầu tư"), "me": u == user, "seeds": int(s),
                "level": level_of(totals[u])["level"], "title": level_of(totals[u])["title"],
                "streak": streak_of(days[u], today), "frame": u in framed} for i, (u, s) in enumerate(rows)]
        return {"from": monday.isoformat(), "rows": out}

    # -------------------------------------------------------------- bảng theo từng trò chơi

    def game_boards(self, c: Any) -> list[dict[str, Any]]:
        """Danh sách loại bảng theo trò chơi cho màn đầu của tab Bảng xếp hạng: mã, tên, đơn vị, số người chơi."""
        counts = {r[0]: int(r[1]) for r in c.execute(
            f"SELECT game, COUNT(DISTINCT user_key) FROM game_plays WHERE score IS NOT NULL AND {COMPARABLE} GROUP BY game").fetchall()}
        counts["pulse"] = int(c.execute("SELECT COUNT(DISTINCT user_key) FROM pulse_votes").fetchone()[0])
        return [{"game": g, "name": name, "unit": unit, "players": counts.get(g, 0)} for g, name, unit in BOARD_GAMES]

    def game_board(self, user: str, game: str) -> dict[str, Any]:
        """Bảng xếp hạng một trò chơi: top `BOARD_SIZE`, cộng dòng của người xem nếu nằm ngoài top (kèm hạng thật).

        Trò chạy ở trình duyệt, Vòng Quay, Đấu Trường: điểm cao nhất của từng người (càng cao càng tốt, hòa thì nhiều ván hơn
        rồi người chơi sớm hơn). Dự Đoán Phiên Mai: tổng Hạt Mầm đã hái. Tên là biệt danh của mục Giải đấu, không lộ email."""
        meta = next((b for b in BOARD_GAMES if b[0] == game), None)
        if meta is None:
            raise ArcadeError("Trò chơi không có bảng xếp hạng.")
        with self._conn() as c:
            if game == "pulse":
                rows = c.execute("SELECT user_key, COALESCE(SUM(seeds), 0), COUNT(*), COALESCE(SUM(correct), 0) FROM pulse_votes "
                                 "GROUP BY user_key ORDER BY 2 DESC, 3 DESC, MIN(created)").fetchall()
            else:
                rows = c.execute("SELECT user_key, MAX(score), COUNT(*), COALESCE(SUM(won), 0) FROM game_plays "
                                 f"WHERE game = ? AND score IS NOT NULL AND {COMPARABLE} GROUP BY user_key "
                                 "ORDER BY 2 DESC, 3 DESC, MIN(created)", (game,)).fetchall()
            keep = rows[:BOARD_SIZE]
            mine = next((i for i, r in enumerate(rows) if r[0] == user), None)
            if mine is not None and mine >= BOARD_SIZE:
                keep = keep + [rows[mine]]
            users = [r[0] for r in keep]
            names = self.names(users)
            days = self._activity_days(c, users, self.now().date() - timedelta(days=400))
            totals = {u: self._balance(c, u)[1] for u in users}
            framed = self._holders(c, "bull_frame", users)
        today = self.now().date()
        out = []
        for u, best, plays, wins in keep:
            lv = level_of(totals[u])
            out.append({"rank": rows.index(next(r for r in rows if r[0] == u)) + 1, "name": names.get(u, "Nhà đầu tư"),
                        "me": u == user, "best": float(best), "plays": int(plays), "wins": int(wins or 0),
                        "level": lv["level"], "title": lv["title"], "streak": streak_of(days[u], today),
                        "frame": u in framed})
        return {"game": game, "name": meta[1], "unit": meta[2], "players": len(rows), "rows": out}

    # -------------------------------------------------------------- nhắc khi trò ra mắt

    @staticmethod
    def _reminders(c: Any, user: str) -> list[str]:
        rows = c.execute("SELECT game FROM game_waitlist WHERE user_key = ? AND notified_at IS NULL ORDER BY game",
                         (user,)).fetchall()
        return [r[0] for r in rows]

    def remind(self, user: str, game: str, on: bool) -> dict[str, Any]:
        """Bật / tắt Nhắc tôi cho một trò sắp ra mắt; trả danh sách trò đang chờ nhắc của người dùng."""
        if game not in SOON_GAMES:
            raise ArcadeError("Không có trò sắp ra mắt này.")
        with self._conn() as c:
            if on:
                c.execute("INSERT INTO game_waitlist (user_key, game, created) VALUES (?, ?, ?) "
                          "ON CONFLICT (user_key, game) DO NOTHING", (user, game, self._stamp()))
            else:
                c.execute("DELETE FROM game_waitlist WHERE user_key = ? AND game = ? AND notified_at IS NULL", (user, game))
            return {"reminders": self._reminders(c, user)}

    def waitlist_counts(self) -> dict[str, int]:
        """Số người đang chờ nhắc theo trò (cho script, không có danh tính)."""
        with self._conn() as c:
            rows = c.execute("SELECT game, COUNT(*) FROM game_waitlist WHERE notified_at IS NULL GROUP BY game").fetchall()
        return {g: int(n) for g, n in rows}

    def notify_launch(self, game: str, href: str, *, dry_run: bool = False) -> int:
        """Trò `game` đã ra mắt: ghi tin chuông cho mỗi người đang chờ, đánh dấu đã nhắc. Trả số người được nhắc."""
        if game not in SOON_GAMES:
            raise ArcadeError("Không có trò sắp ra mắt này.")
        if not href.startswith("/"):
            raise ArcadeError("Đường dẫn trò chơi phải bắt đầu bằng /.")
        from wyckoff import notifications as nt
        nt.ensure(self.db)
        with self._conn() as c:
            users = [r[0] for r in c.execute("SELECT user_key FROM game_waitlist WHERE game = ? AND notified_at IS NULL "
                                              "ORDER BY created", (game,)).fetchall()]
            if dry_run:
                return len(users)
            now = self.now()
            name = SOON_GAMES[game]
            for u in users:
                nt.push(c, u, "contest", "game_launch", f"{name} đã ra mắt",
                        "Trò chơi bạn chờ đã mở ở Sảnh Gieo Hạt. Vào chơi thử ngay.",
                        key=f"game-launch:{game}", at=now, data={"game": game}, link=href)
                c.execute("UPDATE game_waitlist SET notified_at = ? WHERE user_key = ? AND game = ?",
                          (self._stamp(), u, game))
            return len(users)

    # -------------------------------------------------------------- sảnh

    def lobby(self, user: str) -> dict[str, Any]:
        wallet = self.wallet(user)
        with self._conn() as c:
            return {"wallet": wallet, "quests": self.quests(c, user), "chest": self.chest(c, user), "stats": self.stats(c, user),
                    "store": self.store(wallet["items"]), "inventory": self.inventory(c, user), "board": self.board(c, user),
                    "game_boards": self.game_boards(c), "reminders": self._reminders(c, user)}
