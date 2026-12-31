"""Sảnh Gieo Hạt (Paper2Pro Arcade, #103, docs/games.md#sảnh-gieo-hạt).

Hai chỉ số của mục Trò chơi, tách bạch như XP và Gems:

- **Hạt Mầm** (kinh nghiệm, chỉ tăng không giảm): tổng các dòng dương của sổ chỉ thêm dòng `game_seeds` (bảng của
  `wyckoff/pulse.py`), dùng để xếp 5 cấp bậc `LEVELS`, Cây Hạt Mầm, Bảng Vàng. Đổi quà không trừ Hạt Mầm (các dòng âm
  `source = 'store'` của bản cũ bị bỏ qua). Người chơi mới nhận `WELCOME_SEEDS` một lần (`ref = 'welcome'`).
- **Giọt Sương** (tài nguyên quý hiếm để đổi quà): sổ riêng `game_dew` (dương: nhận, âm: đổi quà), chỉ nhận được từ
  **Thử thách Thực chiến** (`DEW_GAMES`: Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng, Bản Lĩnh Vào Lệnh chấm ở `wyckoff/order_drill.py`, La Bàn
  Dòng Tiền chấm ở `wyckoff/compass_game.py`) và do server chấm lại: mỗi trò +1 tới +3 theo bậc kết quả (`DEW_TIERS`), tối đa một lần có thưởng mỗi trò mỗi ngày và `DEW_DAILY_CAP`
  Giọt Sương mỗi ngày. Tưới cây, nhiệm vụ, Rương Quà, quà khởi nghiệp và các trò luyện tập chỉ cho Hạt Mầm. Người chơi có
  từ trước ngày ra mắt nhận `LEGACY_DEW` Giọt Sương một lần (migration 3).
- **Lượt chơi** (`game_plays`): mỗi ván của các trò chạy ở trình duyệt (Bắt Nhịp Sóng, Thám Tử, Đấu Trường, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô) gửi kết quả
  lên `POST /api/games/plays`; server kẹp Hạt Mầm theo trần mỗi ván `PLAY_MAX` và số ván có thưởng mỗi ngày
  `DAILY_PLAYS`, `ref` của ván do trình duyệt sinh nên gửi lại không cộng hai lần. Vòng Quay, Bản Lĩnh Vào Lệnh, La Bàn Dòng Tiền
  ghi lượt chơi ở server (`record_play` trong giao dịch của `CycleStore`, `OrderStore`, `CompassStore`). Kết quả các trò chạy ở trình duyệt là tự báo, nên trần thưởng là
  giới hạn duy nhất; trò cần chống gian lận thật (Dự Đoán Phiên Mai, Vòng Quay) do server chấm.
- **Rương Quà** (`CHEST_SEEDS`, mã `chest` trong `game_quest_claims`): nhận thưởng đủ mọi nhiệm vụ trong ngày thì mở rương nhận thêm một lần mỗi ngày (`chest` trong `/api/games/lobby`).
- **Nhiệm vụ hôm nay** (`QUESTS`, bảng `game_quest_claims`): server tự xét đã làm chưa từ `pulse_votes`, `game_plays`
  trong ngày (giờ Việt Nam); nhận thưởng một lần mỗi ngày.
- **Cửa hàng** (`STORE`, bảng `game_items`): đổi Giọt Sương lấy vật phẩm chỉ có tác dụng trong trò chơi (kính lúp, huy hiệu
  ở bảng giải nhóm, khung avatar ở Bảng Vàng). Không đổi ra gói, tiền hay quyền gì khác (docs/journey.md). Món `soon` chưa đổi được.
- **Túi đồ** (`inventory`): món đã đổi, cách dùng theo `Gift.kind`:
  - Khiên Bảo Vệ Chuỗi (bị động): hôm qua không chơi, hôm kia có chơi (hoặc đã được giữ) thì lần mở ví kế tiếp tự trừ một
    khiên, ghi `game_items` `ref = 'freeze:<ngày lỡ>'`; ngày đó tính như có chơi trong chuỗi (`_activity_days`). Lỡ từ
    hai ngày liên tiếp thì khiên không cứu, không bị trừ.
  - Món có thời hạn (`TIMED_HOURS`: Thẻ Nhân Đôi 24 giờ, Radar 7 ngày): bấm Kích hoạt trừ một món, ghi
    `ref = 'activate:<hết hạn>'`; đang hiệu lực thì không kích hoạt chồng. Thẻ Nhân Đôi đang hiệu lực thì mỗi lần cộng
    Hạt Mầm từ trò chơi, nhiệm vụ, Rương Quà, Dự Đoán Phiên Mai có thêm một dòng bằng số đó (`seed_bonus`, `source =
    'double'`), tính vào cấp bậc nhưng không tính vào Bảng Vàng tuần; tưới cây và quà khởi nghiệp không nhân.
  - Món trang bị (`slot`: khung, danh hiệu, nền thẻ, bộ câu cổ vũ, mười hai món bày trên ruộng, áo dài): mỗi ô một món một lúc, bật tắt lưu ở `game_equips`,
    mới đổi thì chưa trang bị. `worn(slot, users)` cho bảng giải nhóm, bảng tin (`league_feed`), thẻ chia sẻ (`share_cards`), lễ trao giải.
- **Quà theo mùa** (`Gift.until`): quá ngày thì không đổi được nữa và biến khỏi cửa hàng, người đã đổi giữ và dùng mãi.
- **Mục tiêu** (`game_goals`, mỗi người một món) và **Sổ Giọt Sương** (`dew_book`: mọi dòng của `game_dew` kèm số còn lại).
- **Chuỗi ngày chơi**: số ngày liên tiếp tới hôm nay (hoặc hôm qua nếu hôm nay chưa chơi) có lượt chơi hay phiếu dự đoán.
- **Tưới Cây Hạt Vàng** (`WATER_SEEDS`): mỗi ngày (giờ Việt Nam) tưới một lần được `WATER_SEEDS` Hạt Mầm, dòng sổ
  `source = 'water'`, `ref = 'water:<ngày>'` nên bấm lại không cộng hai lần. Tính vào tổng tích lũy (cấp bậc), không tính vào
  Bảng Vàng tuần và chuỗi ngày chơi (chuỗi chỉ tính lượt chơi, phiếu dự đoán).
- **Nhắc tôi** (`SOON_GAMES`, bảng `game_waitlist`): người chơi bấm Nhắc tôi ở thẻ trò sắp ra mắt; khi trò ra mắt,
  `scripts/game_waitlist.py launch` gọi `notify_launch` ghi một tin chuông cho mỗi người đăng ký (một lần, `notified_at`).
- **Bảng Vàng tuần**: tổng Hạt Mầm nhận từ thứ Hai (không tính quà khởi nghiệp, đổi quà), tên là biệt danh của mục
  Giải đấu, chưa có biệt danh thì "Nhà đầu tư"; không lộ email, tên đăng nhập. Còn chỗ trống thì thêm người chơi máy có
  nhãn "Máy", không hạng, không ghi database (`wyckoff/arcade_machines.py`, `machines=True`).
"""
from __future__ import annotations

import json
import secrets
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Callable

from wyckoff import arcade_machines, pulse
from wyckoff.db import Database, sql_step

WELCOME_SEEDS = 50
LEGACY_DEW = 3              # quà chuyển đổi một lần cho người đã chơi trước khi có Giọt Sương
DEW_DAILY_CAP = 3           # Giọt Sương nhận tối đa mỗi ngày (giờ Việt Nam)
DEW_GAMES = ("duel", "cycle", "order", "compass")     # Thám Tử chỉ cho Hạt Mầm (người dùng chốt 09/12/2026)
DEW_BOT_TIER = {"novice": 1, "disciplined": 2, "composite": 3}      # thắng bot nào thì được bấy nhiêu Giọt Sương
DEW_CYCLE_TIER = {"master": 3, "manager": 2, "survivor": 1}         # danh hiệu Vòng Quay (title_of), "lesson" không có
DEW_COMPASS_TIER = {"master": 3, "leader": 2, "follower": 1}        # danh hiệu La Bàn Dòng Tiền (điểm từ 85, 75, 65), "missed" không có
CYCLE_RULES = 2             # bản luật của Vòng Quay (cycle_game.RULES), ghi ở `detail` của lượt chơi
REPLAY_RULES = 2            # bản luật của Bắt Nhịp Sóng (replay_bank.RULES); luật 1 chấm tối đa 50 điểm, luật 2 tính bằng mét
DUEL_RULES = 2              # bản luật của Đấu Trường Nến Mù (duel_net.RULES); luật 1 là tất tay nên % không so được
REDFLAG_RULES = 2           # bản luật của Thám Tử (RULES ở web/lib/games/redflag.ts); luật 2 ghim bằng chứng, khó hơn luật 1
ORDER_RULES = 2             # bản luật của Bản Lĩnh Vào Lệnh (order_drill.RULES); luật 1 chấm lệnh theo 4 trụ cột
COMPASS_RULES = 1           # bản luật của La Bàn Dòng Tiền (compass_game.RULES)
SIGNAL_RULES = 2            # bản luật của Tín Hiệu Vĩ Mô (RULES ở web/lib/games/macroSignal.ts)
# Lượt theo luật cũ (Vòng Quay gần như ván nào cũng lãi trên 100%; Tín Hiệu Vĩ Mô tính điểm tới hơn 1.000, luật mới tối đa 45)
# không tính vào kỷ lục, bảng xếp hạng; dòng cũ giữ nguyên
COMPARABLE = (f"((game <> 'cycle' OR strpos(detail, '\"rules\": {CYCLE_RULES}') > 0) "
              f"AND (game <> 'replay' OR strpos(detail, '\"rules\": {REPLAY_RULES}') > 0) "
              f"AND (game <> 'duel' OR strpos(detail, '\"rules\": {DUEL_RULES}') > 0) "
              f"AND (game <> 'redflag' OR strpos(detail, '\"rules\": {REDFLAG_RULES}') > 0) "
              f"AND (game <> 'order' OR strpos(detail, '\"rules\": {ORDER_RULES}') > 0) "
              f"AND (game <> 'compass' OR strpos(detail, '\"rules\": {COMPASS_RULES}') > 0) "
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
GAMES = ("pulse", "replay", "redflag", "duel", "cycle", "valuation", "governor", "signal", "order", "composite", "compass")
# Trò chạy ở trình duyệt: trần Hạt Mầm mỗi ván và số ván có thưởng mỗi ngày
PLAY_MAX = {"replay": 50, "redflag": 75, "duel": 20, "valuation": 60, "governor": 50, "signal": 45, "composite": 50}
DAILY_PLAYS = {"replay": 10, "redflag": 10, "duel": 20, "valuation": 10, "governor": 10, "signal": 10, "composite": 10}
CHEST_ID = "chest"
CHEST_SEEDS = 20            # Rương Quà: nhận tất cả nhiệm vụ trong ngày thì mở rương, một lần mỗi ngày
QUESTS = (
    # (mã, tên, Hạt Mầm, trò, đường dẫn)
    ("pulse", "Chốt phiếu Dự Đoán Phiên Mai", 10, "pulse", "/tro-choi/du-doan-phien-mai"),
    ("replay", "Hoàn thành 1 lượt Bắt Nhịp Sóng Wyckoff", 15, "replay", "/tro-choi/bat-nhip-song"),
    ("redflag", "Phá 1 vụ án Thám Tử Báo Cáo Tài Chính", 15, "redflag", "/tro-choi/tham-tu-bctc"),
)
@dataclass(frozen=True)
class Gift:
    """Một món ở tab Đổi quà. `kind`: consumable (dùng trong trò chơi), passive (tự dùng), timed (kích hoạt có thời hạn), equip
    (trang bị). `slot`: ô trang bị, mỗi ô chỉ dùng một món một lúc. `until`: ngày cuối còn đổi được (quà theo mùa)."""
    id: str
    title: str
    body: str
    price: int                  # Giọt Sương
    group: str                  # use, tet, me, land, team: nhóm hiển thị
    kind: str = "equip"
    slot: str | None = None
    qty: int = 1                # số lượng mỗi lần đổi
    once: bool = True           # chỉ đổi một lần, giữ mãi
    soon: bool = False          # sắp mở, chưa đổi được
    until: date | None = None


TET_UNTIL = date(2027, 2, 21)   # Chủ nhật của tuần Rằm tháng Giêng Đinh Mùi (20/02): ngày cuối đổi quà Tết
STORE = (
    Gift("magnifier", "Gói 5 Kính Lúp Thám Tử", "Soi gợi ý ở Thám Tử Báo Cáo Tài Chính mà không bị trừ điểm.", 2, "use",
         "consumable", qty=5, once=False),
    Gift("streak_freeze", "Khiên Bảo Vệ Chuỗi", "Giữ nguyên chuỗi ngày chơi khi bạn lỡ một ngày.", 3, "use", "passive", once=False),
    Gift("double_seeds", "Thẻ Nhân Đôi Hạt Mầm", "Nhân đôi Hạt Mầm từ trò chơi và nhiệm vụ trong 24 giờ.", 6, "use", "timed", once=False),
    Gift("lixi_card", "Nền Thẻ Lì Xì", "Nền đỏ cho thẻ chia sẻ kết quả giải đấu.", 3, "tet", slot="card", until=TET_UNTIL),
    Gift("peach_frame", "Khung Hoa Đào", "Cành đào nở quanh ảnh đại diện của bạn.", 5, "tet", slot="frame", until=TET_UNTIL),
    Gift("neu", "Cây Nêu Ngày Tết", "Thân tre treo khánh, cá chép, cờ phướn, dựng trên ruộng.", 6, "tet", slot="neu", until=TET_UNTIL),
    Gift("lotus_frame", "Khung Sen Hồng", "Cánh sen xòe quanh ảnh đại diện của bạn.", 4, "me", slot="frame"),
    Gift("title_spring", "Danh Hiệu Thợ Săn Spring", "Hiện cạnh biệt danh trên bảng xếp hạng giải nhóm.", 6, "me", slot="title"),
    Gift("title_helm", "Danh Hiệu Tay Lái Vững", "Hiện cạnh biệt danh trên bảng xếp hạng giải nhóm.", 6, "me", slot="title"),
    Gift("drum_frame", "Khung Trống Đồng", "Hoa văn trống đồng quanh ảnh đại diện của bạn.", 9, "me", slot="frame"),
    Gift("founder_badge", "Huy Hiệu Nhà Tạo Lập", "Hiện cạnh biệt danh của bạn trên bảng xếp hạng giải nhóm.", 10, "me", slot="title"),
    Gift("bull_frame", "Khung Bò Tót Phố Wall", "Viền vàng quanh ảnh đại diện trên Bảng Vàng và bảng giải nhóm.", 12, "me", slot="frame"),
    Gift("lantern", "Dây Đèn Lồng", "Dây đèn bốn màu giăng ngang ruộng, sáng lên ở giao diện Tối.", 3, "land", slot="lantern"),
    Gift("storks", "Đàn Cò Trắng", "Ba cánh cò bay vòng trên ruộng.", 4, "land", slot="storks"),
    Gift("bridge", "Cầu Tre", "Nhịp cầu tre cong bắc ngang bậc ruộng.", 5, "land", slot="bridge"),
    Gift("buffalo", "Trâu Về Đồng", "Chú trâu đứng gặm cỏ, thỉnh thoảng ngẩng đầu và vẫy đuôi.", 8, "land", slot="buffalo"),
    Gift("watch_hut", "Chòi Canh Ruộng", "Chòi tre mái lá cọ trên sườn ruộng cao, có ghế tre nghỉ chân.", 6, "land", slot="watch_hut"),
    Gift("water_wheel", "Guồng Nước Tre", "Bánh xe tre quay bên khe suối, đưa nước lên ruộng.", 7, "land", slot="water_wheel"),
    Gift("scarecrow", "Bù Nhìn Rơm", "Đội nón lá, mặc áo bà ba giữ lúa, đung đưa theo gió.", 3, "land", slot="scarecrow"),
    Gift("haystack", "Đống Rơm Vàng", "Ụ rơm vàng óng sau mùa gặt, xếp gọn trên khoảng đất trống.", 4, "land", slot="haystack"),
    Gift("ban_flower", "Khóm Hoa Ban Trắng", "Hoa ban Tây Bắc nở trắng sườn đồi, vài cánh bay theo gió.", 5, "land", slot="ban_flower"),
    Gift("float_lanterns", "Đèn Lồng Hoa Đăng", "Đèn hoa sen trôi dọc mương nước, sáng dịu ở giao diện Tối.", 6, "land", slot="float_lanterns"),
    Gift("windmill", "Cối Xay Gió Tre", "Cối xay gió bằng tre nứa trên đỉnh đồi, cánh quay đón gió.", 8, "land", slot="windmill"),
    Gift("phrases", "Bộ Câu Cổ Vũ Nhà Nông", "Thêm sáu câu để thả vào bảng tin giải nhóm.", 1, "team", slot="phrases"),
    Gift("night_card", "Nền Thẻ Đêm Sao", "Nền trời đêm cho thẻ chia sẻ kết quả giải đấu.", 4, "team", slot="card"),
    Gift("ao_dai", "Áo Dài Trao Giải", "Nhân vật của bạn mặc áo dài gấm đỏ, đội khăn đóng ở lễ trao giải.", 7, "team", slot="outfit"),
    Gift("vip_ticket", "Vé Tạo Giải Đấu VIP", "Mở giải nhóm tối đa 100 người.", 5, "team", "consumable", once=False, soon=True),
    # Radar chưa có tác dụng: chỉ được mô tả trạng thái dòng tiền
    Gift("whale_radar", "Radar Dòng Tiền, 7 ngày",
         "Xem trạng thái dòng tiền lớn trong Đầu tư giả lập. Chỉ mô tả, không gợi ý mua bán.", 8, "use", "timed", once=False, soon=True),
    Gift("case_study", "Bộ Case Study Wyckoff", "Các ca phân tích trên biểu đồ thật.", 15, "use", "consumable", soon=True),
)
STORE_BY_ID = {g.id: g for g in STORE}
DEW_BOOK_ROWS = 200         # số dòng gần nhất của Sổ Giọt Sương trả về trong lobby
DEW_GAME_NAMES = {"duel": "Đấu Trường Nến Mù", "cycle": "Vòng Quay", "order": "Bản Lĩnh Vào Lệnh", "compass": "La Bàn Dòng Tiền", "redflag": "Thám Tử Báo Cáo Tài Chính"}
DEW_DETAIL = {
    # trò -> (khóa trong `detail` của lượt chơi, giá trị -> chữ ở Sổ Giọt Sương)
    "duel": ("bot", {"novice": "thắng bot Tập sự", "disciplined": "thắng bot Kỷ luật", "composite": "thắng Composite Man"}),
    "cycle": ("title", {"master": "Bậc Thầy Chu Kỳ", "manager": "Nhà Quản Lý Quỹ Bản Lĩnh", "survivor": "Người Sống Sót Qua Bão"}),
    "order": ("passed", {1: "đạt một phiên", 2: "đạt hai phiên", 3: "đạt cả ba phiên"}),
    "compass": ("title", {"master": "Bậc Thầy Luân Chuyển", "leader": "Người Dẫn Dòng", "follower": "Người Theo Kịp Dòng"}),
}
TIMED_HOURS = {"double_seeds": 24, "whale_radar": 24 * 7}
SOON_GAMES = {
    # mã -> tên của trò sắp ra mắt (thẻ úp ở Sảnh chơi, nút Nhắc tôi); trò đã ra mắt giữ mã để `launch` nhắc được người đang chờ
    "composite-man": "Thám tử Composite Man",
    "doc-vi-dong-tien": "Đọc vị dòng tiền",
    "giu-vung-tay-cheo": "Giữ vững tay chèo",
}
EXCLUDED_FROM_BOARD = ("welcome", "store", "water", "double")
BOARD_SIZE = 20
WEEK_SIZE = 5               # số dòng của Bảng Vàng tuần
BOARD_GAMES = (
    # (trò, tên, đơn vị của số xếp hạng)
    ("replay", "Bắt Nhịp Sóng Wyckoff", "m"),
    ("redflag", "Thám Tử Báo Cáo Tài Chính", "điểm"),
    ("duel", "Đấu Trường Nến Mù", "%"),
    ("cycle", "Vòng Quay Khủng Hoảng", "%"),
    ("valuation", "Cân Định Giá", "điểm"),
    ("governor", "Thống Đốc Ngân Hàng", "điểm"),
    ("signal", "Tín Hiệu Vĩ Mô", "Hạt Mầm"),
    ("composite", "Thám tử Composite Man", "Hạt Mầm"),
    ("order", "Thử Thách Bản Lĩnh Vào Lệnh", "điểm"),
    ("compass", "La Bàn Dòng Tiền", "điểm"),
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
    sql_step(5, "món đặt làm mục tiêu ở tab Đổi quà",
             """CREATE TABLE IF NOT EXISTS game_goals (
                 user_key TEXT PRIMARY KEY,
                 item TEXT NOT NULL,
                 updated TEXT NOT NULL)"""),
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


def _dew_text(source: str, ref: str, bought: dict[str, str], details: dict[str, dict[str, Any]]) -> str:
    """Một dòng của Sổ Giọt Sương: đổi món nào, nhận từ Thử thách nào với kết quả gì."""
    if source == "store":
        g = STORE_BY_ID.get(bought.get(ref, ""))
        return f"Đổi {g.title}" if g else "Đổi quà"
    if source == "legacy":
        return "Quà cho người chơi từ trước"
    name = DEW_GAME_NAMES.get(source)
    if name is None:
        return "Điều chỉnh"
    key, texts = DEW_DETAIL.get(source, ("", {}))
    result = texts.get(details.get(ref, {}).get(key))
    return f"{name}, {result}" if result else name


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
                 replay_bank: Any = None, machines: bool = False) -> None:
        self.db = db
        self.now = now
        self.names = names or (lambda users: {})
        self.duel_bank = duel_bank          # DuelBank, để chấm lại trận Đấu Trường khi cấp Giọt Sương
        self.duel_rules = duel_rules        # () -> DuelRules
        self.replay_bank = replay_bank      # ReplayBank, để chấm lại lượt Bắt Nhịp Sóng
        self.machines = machines            # người chơi máy lấp chỗ trống ở bảng xếp hạng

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
                tier = DEW_BOT_TIER.get(str(detail.get("bot")), 0) if duel_out == "win" else 0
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

    def _ended(self, g: Gift) -> bool:
        return g.until is not None and self.now().date() > g.until

    def store(self, items: dict[str, int]) -> list[dict[str, Any]]:
        """Mọi món, theo thứ tự `STORE`. Món theo mùa đã hết hạn đổi (`ended`) chỉ còn với người đã có."""
        return [{"id": g.id, "title": g.title, "body": g.body, "price": g.price, "qty": g.qty, "once": g.once, "soon": g.soon,
                 "group": g.group, "slot": g.slot, "until": g.until.isoformat() if g.until else None, "ended": self._ended(g),
                 "owned": items.get(g.id, 0)} for g in STORE if not self._ended(g) or items.get(g.id, 0) > 0]

    def _available(self, item: str) -> Gift:
        """Món còn đổi được; không thì lỗi nói rõ lý do."""
        g = STORE_BY_ID.get(item)
        if g is None:
            raise ArcadeError("Món không có trong cửa hàng.")
        if g.soon:
            raise ArcadeConflict("Món này sắp mở, chưa đổi được.")
        if self._ended(g):
            raise ArcadeConflict(f"Đã hết đợt đổi món này (tới hết ngày {g.until:%d/%m/%Y}).")
        return g

    def buy(self, user: str, item: str) -> dict[str, Any]:
        """Đổi Giọt Sương lấy món. Món trang bị mới đổi ở trạng thái chưa trang bị: người dùng tự bấm Trang bị."""
        g = self._available(item)
        now = self._stamp()
        ref = secrets.token_urlsafe(9)
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            self._welcome(c, user)
            if g.once and self._inventory(c, user).get(item, 0) > 0:
                raise ArcadeConflict("Bạn đã có món này.")
            dew, _ = self._dew(c, user)
            if dew < g.price:
                raise ArcadeConflict(f"Chưa đủ Giọt Sương: cần {g.price}, đang có {dew}.")
            c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, 'store', ?, ?, ?)",
                      (user, f"store:{ref}", -g.price, now))
            c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, ?, ?, ?, ?)",
                      (user, item, g.qty, f"buy:{ref}", now))
            if g.kind == "equip":
                self._set_worn(c, user, item, False, now)
            c.execute("DELETE FROM game_goals WHERE user_key = ? AND item = ?", (user, item))
        return {"item": item, "wallet": self.wallet(user), "inventory": self._bag(user)}

    # -------------------------------------------------------------- mục tiêu và sổ Giọt Sương

    def _goal(self, c: Any, user: str, items: dict[str, int]) -> str | None:
        """Món đang đặt làm mục tiêu; đã có (món một lần), hết đợt hay chưa mở thì coi như không đặt."""
        r = c.execute("SELECT item FROM game_goals WHERE user_key = ?", (user,)).fetchone()
        g = STORE_BY_ID.get(r[0]) if r else None
        if g is None or g.soon or self._ended(g) or (g.once and items.get(g.id, 0) > 0):
            return None
        return g.id

    def set_goal(self, user: str, item: str | None) -> dict[str, Any]:
        """Đặt món làm mục tiêu tích Giọt Sương, hoặc bỏ mục tiêu (`None`). Chỉ là ghi nhớ, không giữ chỗ hay trừ giọt."""
        if item is not None:
            g = self._available(item)
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            if item is None:
                c.execute("DELETE FROM game_goals WHERE user_key = ?", (user,))
            else:
                if g.once and self._inventory(c, user).get(item, 0) > 0:
                    raise ArcadeConflict("Bạn đã có món này.")
                c.execute("INSERT INTO game_goals (user_key, item, updated) VALUES (?, ?, ?) "
                          "ON CONFLICT (user_key) DO UPDATE SET item = EXCLUDED.item, updated = EXCLUDED.updated",
                          (user, item, self._stamp()))
        return {"goal": item}

    def dew_games_today(self, c: Any, user: str) -> dict[str, int]:
        """Giọt Sương mỗi Thử thách đã cho hôm nay (trò có mặt ở đây thì mai mới nhận tiếp)."""
        lo, hi = _day_range(self.now().date())
        rows = c.execute("SELECT source, SUM(amount) FROM game_dew WHERE user_key = ? AND amount > 0 AND created >= ? "
                         "AND created < ? GROUP BY source", (user, lo, hi)).fetchall()
        return {r[0]: int(r[1]) for r in rows if r[0] in DEW_GAMES}

    def dew_book(self, c: Any, user: str) -> dict[str, Any]:
        """Sổ Giọt Sương: mỗi lần nhận, mỗi lần đổi quà và số còn lại sau dòng đó, mới nhất trước. `count` là tổng số dòng,
        `rows` chỉ gồm `DEW_BOOK_ROWS` dòng gần nhất."""
        rows = c.execute("SELECT source, ref, amount, created, SUM(amount) OVER (ORDER BY created, id), COUNT(*) OVER () "
                         f"FROM game_dew WHERE user_key = ? ORDER BY created DESC, id DESC LIMIT {DEW_BOOK_ROWS}", (user,)).fetchall()
        bought = {r[0].split(":", 1)[1]: r[1] for r in c.execute(
            "SELECT ref, item FROM game_items WHERE user_key = ? AND ref LIKE 'buy:%'", (user,)).fetchall()}
        refs = [r[1].split(":", 1)[1] for r in rows if r[0] in DEW_DETAIL and ":" in r[1]]
        details = {}
        if refs:
            details = {r[0]: json.loads(r[1]) for r in c.execute(
                f"SELECT ref, detail FROM game_plays WHERE user_key = ? AND ref IN ({', '.join('?' * len(refs))})",
                (user, *refs)).fetchall()}
        return {"count": int(rows[0][5]) if rows else 0,
                "rows": [{"day": created[:10], "text": _dew_text(source, ref.split(":", 1)[-1], bought, details),
                          "amount": int(amount), "left": int(left)} for source, ref, amount, created, left, _ in rows]}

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
    def _set_worn(c: Any, user: str, item: str, on: bool, now: str) -> None:
        c.execute("INSERT INTO game_equips (user_key, item, equipped, updated) VALUES (?, ?, ?, ?) "
                  "ON CONFLICT (user_key, item) DO UPDATE SET equipped = EXCLUDED.equipped, updated = EXCLUDED.updated",
                  (user, item, int(on), now))

    @staticmethod
    def _worn(c: Any, slot: str, users: list[str]) -> dict[str, str]:
        """Món đang trang bị ở ô `slot` của từng người trong `users`. Món đổi trước 24/12/2026 không có dòng ở `game_equips`
        thì coi như đang trang bị (lúc đó đổi xong là hiện ngay)."""
        ids = [g.id for g in STORE if g.slot == slot]
        if not users or not ids:
            return {}
        rows = c.execute("SELECT i.user_key, i.item FROM game_items i LEFT JOIN game_equips e "
                         "ON e.user_key = i.user_key AND e.item = i.item "
                         f"WHERE i.item IN ({', '.join('?' * len(ids))}) AND i.user_key IN ({', '.join('?' * len(users))}) "
                         "AND COALESCE(e.equipped, 1) = 1 GROUP BY i.user_key, i.item HAVING SUM(i.qty) > 0",
                         (*ids, *users)).fetchall()
        return {u: item for u, item in sorted(rows, key=lambda r: ids.index(r[1]), reverse=True)}

    def worn(self, slot: str, users: list[str]) -> dict[str, str]:
        """Món đang trang bị ở một ô (`frame`, `title`, `card`, `phrases`, `outfit`) của từng người: tài khoản -> mã món. Người không
        trang bị thì không có mặt. Dùng cho bảng giải nhóm, bảng tin, thẻ chia sẻ, lễ trao giải."""
        if not users:
            return {}
        with self._conn() as c:
            return self._worn(c, slot, users)

    def inventory(self, c: Any, user: str) -> list[dict[str, Any]]:
        """Túi đồ: món đã từng đổi (theo thứ tự cửa hàng), còn bao nhiêu, đã dùng bao nhiêu, trạng thái `ready` (còn dùng
        được), `active` (đang hiệu lực, đang trang bị) hoặc `depleted` (đã dùng hết)."""
        rows = c.execute("SELECT item, COALESCE(SUM(qty), 0), COALESCE(SUM(CASE WHEN qty > 0 THEN qty ELSE 0 END), 0) "
                         "FROM game_items WHERE user_key = ? GROUP BY item", (user,)).fetchall()
        have = {r[0]: (int(r[1]), int(r[2])) for r in rows}
        worn = {slot: self._worn(c, slot, [user]).get(user) for slot in {g.slot for g in STORE if g.slot and g.id in have}}
        now = self.now()
        out = []
        for g in STORE:
            owned, got = have.get(g.id, (0, 0))
            if got <= 0:
                continue
            until = _active_until(c, user, g.id) if g.kind == "timed" else None
            live = until is not None and until > now
            equipped = (owned > 0 and worn.get(g.slot) == g.id) if g.kind == "equip" else None
            status = ("active" if live or equipped else "ready" if owned > 0 else "depleted")
            out.append({"id": g.id, "title": g.title, "body": g.body, "kind": g.kind, "slot": g.slot,
                        "owned": owned, "used": got - owned, "status": status, "equipped": equipped,
                        "active_until": until.isoformat(timespec="seconds") if live else None,
                        "hours": TIMED_HOURS.get(g.id)})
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
        """Trang bị / tháo một món. Mỗi ô (khung, danh hiệu, nền thẻ...) chỉ một món: trang bị món này thì món cùng ô được tháo."""
        g = STORE_BY_ID.get(item)
        if g is None or g.kind != "equip":
            raise ArcadeError("Món này không trang bị được.")
        now = self._stamp()
        with self._conn() as c:
            c.lock(f"arcade:{user}")
            have = self._inventory(c, user)
            if have.get(item, 0) <= 0:
                raise ArcadeConflict("Bạn chưa có món này trong Túi đồ.")
            if on:
                for other in STORE:
                    if other.slot == g.slot and other.id != item and have.get(other.id, 0) > 0:
                        self._set_worn(c, user, other.id, False, now)
            self._set_worn(c, user, item, on, now)
            return {"item": item, "equipped": on, "inventory": self.inventory(c, user)}

    # -------------------------------------------------------------- bảng vàng

    def board(self, c: Any, user: str) -> dict[str, Any]:
        today = self.now().date()
        monday = today - timedelta(days=today.weekday())
        marks = ", ".join("?" * len(EXCLUDED_FROM_BOARD))
        rows = c.execute(f"SELECT user_key, SUM(amount) AS s FROM game_seeds WHERE amount > 0 AND created >= ? "
                         f"AND source NOT IN ({marks}) GROUP BY user_key ORDER BY s DESC, MIN(created) LIMIT {WEEK_SIZE}",
                         (monday.isoformat(), *EXCLUDED_FROM_BOARD)).fetchall()
        users = [r[0] for r in rows]
        names = self.names(users)
        days = self._activity_days(c, users, today - timedelta(days=400))
        totals = {u: self._balance(c, u)[1] for u in users}
        frames = self._worn(c, "frame", users)
        out = [{"rank": i + 1, "name": names.get(u, "Nhà đầu tư"), "me": u == user, "machine": False, "seeds": int(s),
                "level": level_of(totals[u])["level"], "title": level_of(totals[u])["title"],
                "streak": streak_of(days[u], today), "frame": frames.get(u)} for i, (u, s) in enumerate(rows)]
        if self.machines:
            out += arcade_machines.week_rows(monday, today, WEEK_SIZE - len(out))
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
            frames = self._worn(c, "frame", users)
        today = self.now().date()
        out = []
        for u, best, plays, wins in keep:
            lv = level_of(totals[u])
            out.append({"rank": rows.index(next(r for r in rows if r[0] == u)) + 1, "name": names.get(u, "Nhà đầu tư"),
                        "me": u == user, "machine": False, "best": float(best), "plays": int(plays), "wins": int(wins or 0),
                        "level": lv["level"], "title": lv["title"], "streak": streak_of(days[u], today),
                        "frame": frames.get(u)})
        if self.machines:
            out += arcade_machines.game_rows(game, today - timedelta(days=today.weekday()), len(arcade_machines.NAMES) - len(out))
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
                    "store": self.store(wallet["items"]), "goal": self._goal(c, user, wallet["items"]),
                    "dew_book": self.dew_book(c, user), "dew_games_today": self.dew_games_today(c, user), "inventory": self.inventory(c, user), "board": self.board(c, user),
                    "game_boards": self.game_boards(c), "reminders": self._reminders(c, user)}
