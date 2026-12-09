"""Thử Thách Bản Lĩnh Vào Lệnh (Tactical Order Simulator, #103, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh).

Mỗi ván 3 vòng: một tình huống phiên ATO, một phiên khớp lệnh liên tục, một phiên ATC, rút từ 6 tình huống hư cấu (mã
và số liệu dựng để luyện, không phải cổ phiếu thật). Người chơi tự đặt một lệnh trên thẻ giống thẻ Đặt lệnh (chiều, loại
lệnh, giá, khối lượng, Tiền mặt hay Margin 50%, luận điểm) rồi nhận bảng chấm 100 điểm theo 4 trụ cột, mỗi trụ cột 25:

1. Chiến thuật Loại lệnh (LO, ATO, ATC, MP; loại lệnh không dùng được ở phiên đó là 0 điểm, ngược chiều lệnh là 0).
2. Tối ưu Điểm giá (giá LO so với sổ lệnh, hỗ trợ và kháng cự; lệnh không giá chấm theo giá khớp dự kiến).
3. Quản trị Khối lượng & Đi vốn (mua: giá trị lệnh trên NAV; bán: phần trăm số cổ phiếu đang giữ).
4. Kỷ luật Margin & Quản trị Rủi ro (15 điểm cho nguồn vốn và Rtt sau lệnh, 10 điểm cho luận điểm).

Kịch bản và bảng điểm chỉ nằm ở server: trình duyệt nhận bản tin không có đáp án (`brief`) và gửi lệnh lên `score`.
Thưởng chấm lại ở `ArcadeStore.report` bằng `run_reward` từ nhật ký lệnh: vòng từ `PASS_SCORE` điểm +30 Hạt Mầm và +1
Giọt Sương (bậc thưởng là số vòng đạt), dưới đó +10, hết giờ 0. Tiền là số nguyên đồng, giá theo nghìn đồng, công thức
phí, thuế, Margin, Rtt như Đầu tư giả lập (`.claude/rules/money.md`, `wyckoff/paper/margin.py`: Rtt = NAV / giá trị ký
quỹ × 100).
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Any

from wyckoff.dnse_trading import LOT, to_vnd
from wyckoff.fmt import vn_board_price, vn_int, vn_num
from wyckoff.indicators.ticks import tick_bands, tick_size
from wyckoff.paper.rules import pct_of, price_band
from wyckoff.paper.settings import PaperConfig

SESSIONS = ("ato", "continuous", "atc")
SESSION_LABEL = {"ato": "Phiên ATO", "continuous": "Phiên khớp lệnh liên tục", "atc": "Phiên ATC"}
INDICATIVE_LABEL = {"ato": "Giá ATO dự kiến", "continuous": "Giá khớp gần nhất", "atc": "Giá ATC dự kiến"}
KINDS = ("LO", "ATO", "ATC", "MP")
SIDES = ("buy", "sell")
FUNDING = ("cash", "margin")
PILLARS = (
    ("kind", "Chiến thuật Loại lệnh"),
    ("price", "Tối ưu Điểm giá"),
    ("size", "Quản trị Khối lượng & Đi vốn"),
    ("risk", "Kỷ luật Margin & Quản trị Rủi ro"),
)
PILLAR_MAX = 25
RISK_MAX, THESIS_MAX = 15, 10
PASS_SCORE = 85
SEEDS_PASS, SEEDS_FAIL = 30, 10
ROUNDS = 3
SECONDS = 60
MIN_MS = 3000                  # đọc tình huống và đặt lệnh nhanh hơn thế là không chơi thật
MAX_MS = SECONDS * 1000 + 2000
EXCHANGE = "HOSE"
TRAPS = {
    "fomo": "FOMO", "slippage": "Trượt giá", "leverage": "Quá tải đòn bẩy", "panic": "Bán tháo cảm tính",
    "session": "Sai phiên", "hope": "Kỳ vọng cảm tính", "side": "Ngược chiều", "thesis": "Luận điểm cảm tính",
}

CFG = PaperConfig()


class DrillError(ValueError):
    """Lệnh không hợp lệ (như thẻ Đặt lệnh từ chối): giá ngoài biên độ, sai bước giá, vượt sức mua..."""


# (điểm, nhận xét, bẫy hoặc None)
Rule = tuple[int, str, "str | None"]
# (cận dưới, cận trên, điểm, nhận xét, bẫy): cận đóng hai đầu, dòng đầu khớp được dùng
Zone = tuple[float, float, int, str, "str | None"]

_SESSION_ONLY = {
    "ato": "ATO chỉ đặt được trước và trong phiên mở cửa (09:00–09:15).",
    "atc": "ATC chỉ đặt được trong phiên đóng cửa (14:30–14:45).",
    "mp": "MP chỉ dùng trong phiên khớp lệnh liên tục của HOSE, không dùng ở phiên ATO, ATC.",
}


@dataclass(frozen=True)
class Scenario:
    id: str
    session: str
    clock: str
    symbol: str
    title: str
    context: str
    ref: float
    indicative: float
    support: float
    resistance: float
    bids: tuple[tuple[float, int], ...]
    asks: tuple[tuple[float, int], ...]
    avg_volume: int
    chart: tuple[tuple[int, float], ...]       # (phiên, giá) neo đường giá 30 phiên trước
    chart_seed: int
    chart_volume: int
    volume_mult: dict[int, float]
    today: tuple[float, float, float, float, float] | None   # nến hôm nay đang chạy (o, h, l, c, hệ số volume)
    cash: int
    holding_qty: int
    holding_avg: float
    debt: int
    side: str
    wrong_side: str
    kinds: dict[str, Rule]
    price_lo: tuple[Zone, ...]
    price_mkt: dict[str, Rule]
    size: tuple[Zone, ...]
    risk_cash: Rule
    risk_margin: tuple[tuple[float, int, str, "str | None"], ...]   # (Rtt sau lệnh tối thiểu, điểm, nhận xét, bẫy)
    risk_sell: tuple[tuple[float, int, str, "str | None"], ...]
    theses: tuple[tuple[str, str], ...]
    thesis_ok: str
    thesis_notes: dict[str, str]
    tip: str
    lesson: str
    marginable: bool = True

    @property
    def band(self) -> tuple[float, float]:
        return price_band(self.ref, EXCHANGE)


def _invalid(kind: str) -> Rule:
    return 0, _SESSION_ONLY[kind.lower()], "session"


SCENARIOS: tuple[Scenario, ...] = (
    Scenario(
        id="htx-tin-tot", session="ato", clock="09:10", symbol="HTX", title="Tin tốt qua đêm, dư mua trần dồn dập",
        context=("Tối qua HTX công bố lợi nhuận quý III tăng 40% so với cùng kỳ. Sổ lệnh ATO dồn dư mua ở giá trần, giá ATO "
                 "dự kiến chạm trần 44.90. Đỉnh cũ 43.50 là kháng cự gần nhất, hỗ trợ ở 40.00. Bạn chưa có cổ phiếu này."),
        ref=42.0, indicative=44.9, support=40.0, resistance=43.5,
        bids=((44.9, 1_200_000), (44.5, 180_000), (44.0, 95_000)), asks=((44.9, 160_000), (45.0, 0), (45.0, 0)),
        avg_volume=1_500_000,
        chart=((0, 35.0), (10, 37.5), (18, 40.2), (24, 41.0), (27, 43.2), (29, 42.0)), chart_seed=11, chart_volume=1_500_000,
        volume_mult={27: 1.8, 28: 1.2}, today=None,
        cash=300_000_000, holding_qty=0, holding_avg=0, debt=0,
        side="buy", wrong_side="Chưa có cổ phiếu để bán, và thị trường Việt Nam không cho bán khống: lệnh bán là ngược chiều tình huống.",
        kinds={
            "LO": (25, "LO giữ quyền định giá: bạn không bị cuốn theo dư mua trần của phiên mở cửa.", None),
            "ATO": (5, "Mua ATO khi dư mua trần dồn dập là đuổi giá: lệnh khớp ở 44.90, cao hơn tham chiếu 6,9% và trên đỉnh cũ.", "fomo"),
            "ATC": _invalid("ATC"), "MP": _invalid("MP"),
        },
        price_lo=(
            (42.0, 43.0, 25, "Giá quanh tham chiếu, dưới đỉnh cũ 43.50: chờ nhịp rung lắc sau ATO thay vì mua ở trần.", None),
            (40.0, 41.95, 20, "Giá đặt sát hỗ trợ 40.00 an toàn, nhưng có thể không khớp nếu cổ phiếu giữ giá cao.", None),
            (43.05, 43.5, 15, "Giá sát đỉnh cũ 43.50: chấp nhận được nhưng ít biên an toàn.", None),
            (43.55, 44.45, 8, "Đặt mua trên đỉnh cũ 43.50 khi tin vừa ra là mua theo cảm xúc.", "fomo"),
            (44.5, 44.9, 3, "Giá sát trần: trả giá cao nhất của ngày cho một tin đã được cả thị trường thấy.", "fomo"),
            (0.0, 39.95, 10, "Giá quá xa dưới hỗ trợ, gần như không có cơ hội khớp.", None),
        ),
        price_mkt={"ATO": (3, "Lệnh ATO khớp ở giá trần 44.90: điểm giá tệ nhất trong ngày.", "fomo")},
        size=(
            (10, 30, 25, "Tỷ trọng thăm dò 10–30% NAV hợp lý khi tin tốt đã phản ánh một phần vào giá.", None),
            (0, 9.99, 18, "Tỷ trọng rất nhỏ: an toàn nhưng ít ý nghĩa với danh mục.", None),
            (30.01, 50, 15, "Tỷ trọng 30–50% NAV cho một lệnh mở cửa sau tin là hơi nặng.", None),
            (50.01, 75, 8, "Dồn hơn nửa tài khoản vào một tin: quyết định do cảm xúc dẫn dắt.", "fomo"),
            (75.01, 1000, 3, "Gần như dồn hết tài khoản theo tin: không còn tiền cho kịch bản sai.", "fomo"),
        ),
        risk_cash=(15, "Mua bằng tiền mặt: không vay, không có áp lực Call Margin nếu giá rung lắc sau tin.", None),
        risk_margin=((0, 4, "Vay Margin để đuổi tin tốt ở phiên mở cửa: giá chỉ cần quay về tham chiếu là bạn lỗ cả phần vay.", "leverage"),),
        risk_sell=((0, 0, "Không có cổ phiếu để bán.", "side"),),
        theses=(
            ("a", "Tin tốt đã đẩy giá lên trần ngay ATO; tôi đặt LO quanh tham chiếu, chờ nhịp rung lắc rồi mới vào một phần."),
            ("b", "Tin tốt thì giá còn tăng nhiều phiên, phải mua ngay bằng mọi giá kẻo lỡ sóng."),
            ("c", "Giá đã tăng mạnh, tôi bán trước để đón đầu nhịp điều chỉnh."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "\"Mua bằng mọi giá kẻo lỡ\" là định nghĩa của FOMO.", "c": "Không có cổ phiếu thì không bán được: thị trường cơ sở Việt Nam không cho bán khống."},
        tip="Lệnh mẫu: Mua LO 42.50, khoảng 20% NAV (1.400 cổ phiếu), Tiền mặt.",
        lesson="Tin tốt qua đêm thường được phản ánh hết vào giá ATO. Đặt giá chủ động và vào từng phần thay vì mua ở trần.",
    ),
    Scenario(
        id="pvm-tin-xau", session="ato", clock="09:08", symbol="PVM", title="Tin xấu qua đêm, dư bán sàn dồn dập",
        context=("Tối qua có tin lãnh đạo PVM đăng ký bán 2 triệu cổ phiếu. Sổ lệnh ATO dồn dư bán ở giá sàn, giá ATO dự kiến "
                 "23.25. Bạn đang giữ 10.000 cổ phiếu giá vốn 22.80; vùng tích lũy 3 tháng có hỗ trợ mạnh 23.50–24.00."),
        ref=25.0, indicative=23.25, support=23.5, resistance=26.0,
        bids=((23.25, 40_000), (23.3, 0), (23.3, 0)), asks=((23.25, 950_000), (23.5, 120_000), (24.0, 85_000)),
        avg_volume=800_000,
        chart=((0, 24.0), (6, 25.4), (12, 23.7), (18, 25.3), (24, 23.9), (29, 25.0)), chart_seed=23, chart_volume=800_000,
        volume_mult={12: 1.5, 24: 1.4}, today=None,
        cash=50_000_000, holding_qty=10_000, holding_avg=22.8, debt=0,
        side="sell", wrong_side="Mua thêm khi tin xấu chưa được tiêu hóa là bắt dao rơi: chờ giá ổn định ở hỗ trợ rồi mới tính.",
        kinds={
            "LO": (25, "LO bán giữ quyền định giá, tránh bị cuốn vào dư bán sàn của phiên mở cửa.", None),
            "ATO": (3, "Bán ATO khi dư bán sàn dồn dập là bán tháo: lệnh khớp ở giá sàn 23.25, dưới cả vùng hỗ trợ.", "panic"),
            "ATC": _invalid("ATC"), "MP": _invalid("MP"),
        },
        price_lo=(
            (24.5, 25.5, 25, "Đặt bán quanh tham chiếu: chờ cầu bắt đáy ở vùng hỗ trợ kéo giá hồi rồi mới hạ tỷ trọng.", None),
            (23.9, 24.45, 15, "Giá bán ngay trên hỗ trợ: dễ khớp nhưng nhường giá nhiều.", None),
            (25.55, 26.75, 15, "Giá bán cao, khó khớp trong ngày có tin xấu.", None),
            (23.25, 23.85, 5, "Bán sát giá sàn, dưới cả vùng hỗ trợ: bán đúng lúc hoảng loạn nhất.", "panic"),
        ),
        price_mkt={"ATO": (3, "Lệnh ATO khớp ở giá sàn 23.25.", "panic")},
        size=(
            (20, 50, 25, "Hạ một phần tỷ trọng, giữ phần còn lại vì giá vẫn trên giá vốn và trên hỗ trợ.", None),
            (0, 19.99, 18, "Bán rất ít: an toàn, nhưng chưa giảm được nhiều rủi ro nếu tin xấu kéo dài.", None),
            (50.01, 75, 15, "Bán quá nửa vì một tin chưa rõ tác động.", None),
            (75.01, 100, 5, "Bán toàn bộ vì một tin: quyết định của nỗi sợ, không phải của kế hoạch.", "panic"),
        ),
        risk_cash=(4, "Mua thêm khi tin xấu đang dồn dư bán sàn.", "side"),
        risk_margin=((0, 0, "Vay Margin để bắt đáy ngay phiên tin xấu: đòn bẩy nhân đôi rủi ro.", "leverage"),),
        risk_sell=((0, 15, "Không vay nên không có áp lực bán giải chấp: bạn có thời gian chọn giá bán.", None),),
        theses=(
            ("a", "Tin xấu cần thời gian tiêu hóa; giá đang trên hỗ trợ và trên giá vốn, tôi hạ một phần tỷ trọng bằng LO quanh tham chiếu."),
            ("b", "Bán hết ngay ATO bằng mọi giá trước khi giảm sâu hơn."),
            ("c", "Mua bình quân thêm bằng Margin vì giá đang rẻ."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "\"Bán bằng mọi giá\" ở phiên mở cửa thường là bán đúng đáy của ngày.", "c": "Bình quân giá xuống bằng tiền vay khi tin xấu chưa tiêu hóa là quá tải đòn bẩy."},
        tip="Lệnh mẫu: Bán LO 25.00, 3.000 cổ phiếu (30% đang giữ).",
        lesson="Phiên mở cửa sau tin xấu thường quá đà. Có hỗ trợ và chưa vay thì không cần bán tháo ở giá sàn.",
    ),
    Scenario(
        id="dkn-ho-tro", session="continuous", clock="10:45", symbol="DKN", title="Về sát hỗ trợ, dư bán giá thấp rất dày",
        context=("DKN lùi về sát hỗ trợ 30.00 (đáy hai lần trước) với khối lượng giảm dần, dấu hiệu cung cạn. Nhưng dư bán ở "
                 "30.25–30.30 rất dày. Bạn có 200 triệu tiền mặt, mã được cấp Margin 50%."),
        ref=31.5, indicative=30.2, support=30.0, resistance=33.0,
        bids=((30.15, 45_000), (30.1, 62_000), (30.05, 120_000)), asks=((30.2, 8_000), (30.25, 310_000), (30.3, 280_000)),
        avg_volume=1_200_000,
        chart=((0, 33.5), (8, 32.8), (14, 30.3), (20, 32.6), (26, 31.8), (29, 31.5)), chart_seed=37, chart_volume=1_200_000,
        volume_mult={14: 1.6, 24: 0.7, 25: 0.65, 26: 0.6, 27: 0.55, 28: 0.5, 29: 0.5}, today=(31.4, 31.5, 30.15, 30.2, 0.45),
        cash=200_000_000, holding_qty=0, holding_avg=0, debt=0,
        side="buy", wrong_side="Chưa có cổ phiếu để bán: lệnh bán là ngược chiều tình huống.",
        kinds={
            "LO": (25, "LO cho phép xếp hàng ở giá mua tốt nhất sát hỗ trợ, không phải trả giá cho dư bán dày.", None),
            "MP": (8, "MP mua ngay ở giá bán thấp nhất; dư bán 30.20 chỉ có 8.000 cổ phiếu, phần còn lại khớp lan lên 30.25–30.30.", "slippage"),
            "ATO": _invalid("ATO"), "ATC": _invalid("ATC"),
        },
        price_lo=(
            (30.0, 30.15, 25, "Giá mua ngay hỗ trợ 30.00, xếp hàng ở bên mua: chờ người bán đến với bạn.", None),
            (29.3, 29.95, 15, "Giá dưới hỗ trợ: chỉ khớp khi hỗ trợ bị thủng, đúng lúc bạn không nên mua.", None),
            (30.2, 30.3, 12, "Mua đuổi lên vùng dư bán dày 30.25–30.30.", "slippage"),
            (30.35, 33.7, 5, "Đặt giá cao hơn cả vùng dư bán: trả giá đắt mà không được lợi gì.", "fomo"),
        ),
        price_mkt={"MP": (8, "Lệnh MP quét dư bán từ 30.20 lên 30.30: giá khớp bình quân cao hơn giá bạn thấy.", "slippage")},
        size=(
            (15, 40, 25, "Tỷ trọng 15–40% NAV: đủ ý nghĩa, còn tiền nếu hỗ trợ bị thủng.", None),
            (0, 14.99, 18, "Tỷ trọng thăm dò rất nhỏ.", None),
            (40.01, 60, 15, "Hơn 40% NAV khi hỗ trợ chưa xác nhận bật lên.", None),
            (60.01, 100, 8, "Dồn gần hết tiền mặt vào một điểm mua chưa xác nhận.", "fomo"),
            (100.01, 1000, 2, "Mua vượt cả tiền mặt nhờ Margin ở điểm chưa xác nhận.", "leverage"),
        ),
        risk_cash=(15, "Tiền mặt: hỗ trợ có thủng thì bạn lỗ nhưng không bị Call Margin.", None),
        risk_margin=(
            (150, 8, "Vay nhẹ, Rtt sau lệnh {rtt}% còn cao; nhưng dùng đòn bẩy ở điểm mua chưa xác nhận là không cần thiết.", None),
            (80, 4, "Rtt sau lệnh {rtt}%: giá giảm khoảng {drop}% là chạm ngưỡng Call {call}%, trong khi hỗ trợ chưa xác nhận.", "leverage"),
            (0, 0, "Rtt sau lệnh chỉ còn {rtt}%: giá giảm khoảng {drop}% là bị Call Margin {call}%: đòn bẩy quá lớn cho một điểm mua chưa xác nhận.", "leverage"),
        ),
        risk_sell=((0, 0, "Không có cổ phiếu để bán.", "side"),),
        theses=(
            ("a", "Giá về sát hỗ trợ với khối lượng giảm; tôi đặt LO ở giá mua tốt nhất quanh 30.00–30.15, dùng tiền mặt, tỷ trọng vừa phải."),
            ("b", "Hỗ trợ mạnh thì chắc chắn bật, tôi dùng tối đa Margin để tối ưu lợi nhuận."),
            ("c", "Đặt MP để chắc chắn khớp ngay, giá chênh vài bước không đáng kể."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "Không hỗ trợ nào \"chắc chắn\" bật; dùng tối đa Margin ở điểm chưa xác nhận là quá tải đòn bẩy.", "c": "Vài bước giá trên khối lượng lớn là trượt giá thật, nhất là khi dư bán dày."},
        tip="Lệnh mẫu: Mua LO 30.10, khoảng 30% NAV (1.900 cổ phiếu), Tiền mặt.",
        lesson="Mua ở hỗ trợ là xếp hàng bên mua và để người bán tìm đến; dùng tiền mặt cho điểm mua chưa xác nhận.",
    ),
    Scenario(
        id="sbc-call-margin", session="continuous", clock="13:20", symbol="SBC", title="Thủng hỗ trợ, Rtt sát ngưỡng Call",
        context=("Thị trường giảm mạnh, SBC thủng hỗ trợ 46.00 với khối lượng lớn (dấu hiệu SOW). Bạn đang giữ 20.000 cổ "
                 "phiếu giá vốn 50.20, dư nợ Margin 520 triệu, không còn tiền mặt. Rtt đang sát ngưỡng Call 40%."),
        ref=48.0, indicative=45.1, support=46.0, resistance=50.0,
        bids=((45.1, 25_000), (45.0, 80_000), (44.9, 60_000)), asks=((45.2, 12_000), (45.3, 30_000), (45.4, 40_000)),
        avg_volume=2_000_000,
        chart=((0, 52.0), (10, 50.5), (18, 46.4), (24, 48.8), (29, 48.0)), chart_seed=41, chart_volume=2_000_000,
        volume_mult={18: 1.4}, today=(47.8, 48.0, 45.0, 45.1, 2.5),
        cash=0, holding_qty=20_000, holding_avg=50.2, debt=520_000_000,
        side="sell", wrong_side="Mua bình quân giá khi Rtt sát ngưỡng Call là tăng thêm nợ đúng lúc cần giảm nợ.",
        kinds={
            "LO": (25, "LO ở giá mua tốt nhất: khớp ngay mà vẫn kiểm soát được giá bán.", None),
            "MP": (18, "MP khớp ngay ở giá mua tốt nhất; chấp nhận được khi cần giảm nợ gấp và dư mua đủ dày.", None),
            "ATO": _invalid("ATO"), "ATC": _invalid("ATC"),
        },
        price_lo=(
            (45.0, 45.3, 25, "Bán ở vùng giá mua tốt nhất: lệnh khớp ngay, nợ giảm ngay.", None),
            (44.65, 44.9, 15, "Bán thấp hơn cần thiết khi dư mua 45.00–45.10 vẫn còn.", "slippage"),
            (45.4, 46.0, 12, "Treo giá cao chờ hồi: Rtt sát ngưỡng Call mà lệnh có thể không khớp.", "hope"),
            (46.1, 51.3, 4, "Treo bán trên hỗ trợ vừa thủng: kỳ vọng giá quay lại, trong khi nợ không chờ.", "hope"),
        ),
        price_mkt={"MP": (20, "MP khớp ở giá mua tốt nhất 45.10, dư mua đủ dày nên trượt giá thấp.", None)},
        size=(
            (30, 60, 25, "Bán 30–60% đủ để trả nợ và đưa Rtt về vùng an toàn, vẫn giữ một phần vị thế.", None),
            (60.01, 100, 18, "Bán phần lớn: rủi ro về gần 0, nhưng chốt nhiều ở vùng giá thấp.", None),
            (10, 29.99, 12, "Bán quá ít, Rtt chưa ra khỏi vùng nguy hiểm.", "hope"),
            (0, 9.99, 4, "Bán tượng trưng: gần như không đổi được rủi ro.", "hope"),
        ),
        risk_cash=(0, "Không còn tiền mặt để mua thêm.", "side"),
        risk_margin=((0, 0, "Vay thêm để bình quân giá khi Rtt sát Call: quá tải đòn bẩy.", "leverage"),),
        risk_sell=(
            (60, 15, "Sau lệnh Rtt lên trên 60%: ra khỏi vùng Call, có thời gian chờ thị trường ổn định.", None),
            (45, 10, "Rtt đã cải thiện nhưng vẫn gần vùng Call.", None),
            (0, 4, "Rtt sau lệnh vẫn sát ngưỡng Call 40%: chỉ một phiên giảm nữa là bị bán giải chấp.", "hope"),
        ),
        theses=(
            ("a", "Giá thủng hỗ trợ với khối lượng lớn và Rtt sát ngưỡng Call; tôi bán bớt bằng LO ở giá mua tốt nhất để trả nợ."),
            ("b", "Giá đã giảm sâu, mua bình quân bằng Margin để hạ giá vốn."),
            ("c", "Giữ nguyên, chờ hồi về giá vốn 50.20 rồi mới tính."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "Bình quân giá xuống bằng tiền vay khi Rtt sát Call là quá tải đòn bẩy.", "c": "\"Chờ về giá vốn\" là kỳ vọng cảm tính: thị trường không biết giá vốn của bạn."},
        tip="Lệnh mẫu: Bán LO 45.10, 10.000 cổ phiếu (50% đang giữ) để trả nợ.",
        lesson="Khi Rtt sát ngưỡng Call, ưu tiên là giảm nợ: bán chủ động ở giá mua tốt nhất trước khi bị bán giải chấp.",
    ),
    Scenario(
        id="tla-thanh-khoan", session="atc", clock="14:32", symbol="TLA", title="Muốn hạ tỷ trọng mã thanh khoản mỏng",
        context=("Bạn muốn hạ tỷ trọng TLA trước kỳ nghỉ lễ. Đang giữ 20.000 cổ phiếu giá vốn 11.80, nhưng thanh khoản bình quân "
                 "chỉ 35.000 cổ phiếu mỗi phiên và tổng dư mua 3 bước giá chỉ 8.000. Giá ATC dự kiến 12.30."),
        ref=12.4, indicative=12.3, support=11.9, resistance=12.8,
        bids=((12.3, 3_000), (12.2, 2_500), (12.1, 2_500)), asks=((12.4, 6_000), (12.5, 9_000), (12.6, 4_000)),
        avg_volume=35_000,
        chart=((0, 11.8), (10, 12.1), (20, 12.0), (29, 12.4)), chart_seed=53, chart_volume=35_000,
        volume_mult={}, today=(12.4, 12.5, 12.3, 12.35, 0.6),
        cash=40_000_000, holding_qty=20_000, holding_avg=11.8, debt=0,
        side="sell", wrong_side="Tình huống là hạ tỷ trọng; mua thêm mã thanh khoản mỏng trước kỳ nghỉ là ngược kế hoạch.",
        kinds={
            "LO": (25, "LO trong phiên ATC kiểm soát được giá; phần chưa khớp chia sang các phiên sau.", None),
            "ATC": (10, "ATC khớp ở bất kỳ giá nào: với mã thanh khoản mỏng, lệnh lớn sẽ tự đẩy giá đóng cửa xuống.", "slippage"),
            "ATO": _invalid("ATO"), "MP": _invalid("MP"),
        },
        price_lo=(
            (12.3, 12.4, 25, "Bán quanh giá ATC dự kiến và giá mua tốt nhất: khớp được mà không đè giá.", None),
            (12.45, 12.6, 15, "Giá cao hơn dư mua, khả năng khớp trong phiên ATC thấp.", None),
            (12.65, 13.25, 5, "Giá bán quá cao so với cầu hiện có.", "hope"),
            (11.55, 12.25, 8, "Bán thấp hơn giá mua tốt nhất là tự đẩy giá đóng cửa xuống.", "slippage"),
        ),
        price_mkt={"ATC": (10, "Lệnh ATC chấp nhận giá đóng cửa bất kỳ; dư mua mỏng nên giá khớp có thể thấp hơn nhiều so với 12.30.", "slippage")},
        size=(
            (0, 40, 25, "Khối lượng không quá 8.000 cổ phiếu, vừa với dư mua: không đè giá.", None),
            (40.01, 60, 12, "Khối lượng vượt tổng dư mua 3 bước giá: phần dư sẽ đè giá xuống.", "slippage"),
            (60.01, 100, 3, "Bán gần hết trong một phiên ATC khi dư mua chỉ 8.000: trượt giá nặng.", "slippage"),
        ),
        risk_cash=(4, "Mua thêm trước kỳ nghỉ, trái với kế hoạch hạ tỷ trọng.", "side"),
        risk_margin=((0, 0, "Vay Margin mua mã thanh khoản mỏng: khó thoát khi cần.", "leverage"),),
        risk_sell=((0, 15, "Không vay: bạn có thể chia lệnh qua nhiều phiên mà không chịu áp lực.", None),),
        theses=(
            ("a", "Thanh khoản mỏng, dư mua chỉ 8.000 cổ phiếu; tôi bán một phần bằng LO quanh giá ATC dự kiến, phần còn lại chia ra các phiên sau."),
            ("b", "Bán hết bằng ATC cho xong, giá nào cũng được."),
            ("c", "ATC luôn khớp đúng giá tham chiếu nên không lo trượt giá."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "\"Giá nào cũng được\" với mã thanh khoản mỏng là chấp nhận trượt giá nặng.", "c": "Giá ATC là giá khớp được nhiều nhất của phiên đóng cửa, không phải giá tham chiếu."},
        tip="Lệnh mẫu: Bán LO 12.30, 6.000 cổ phiếu (30% đang giữ), phần còn lại chia sang phiên sau.",
        lesson="Mã thanh khoản mỏng: chia nhỏ lệnh theo độ sâu sổ lệnh, không để một lệnh lớn tự đặt giá đóng cửa.",
    ),
    Scenario(
        id="vnb-etf", session="atc", clock="14:35", symbol="VNB", title="Quỹ ETF cơ cấu, mua theo kế hoạch",
        context=("Hôm nay quỹ ETF mô phỏng VN30 cơ cấu danh mục, cần mua thêm 3 triệu cổ phiếu VNB ở phiên ATC. Bạn đã có kế "
                 "hoạch tích lũy VNB từ tuần trước, sau khi giá dừng nhịp điều chỉnh ở hỗ trợ 82.00. Thanh khoản bình quân 4 "
                 "triệu cổ phiếu mỗi phiên, giá ATC dự kiến 85.60."),
        ref=85.0, indicative=85.6, support=82.0, resistance=88.0,
        bids=((85.5, 180_000), (85.4, 220_000), (85.3, 150_000)), asks=((85.6, 160_000), (85.7, 210_000), (85.8, 190_000)),
        avg_volume=4_000_000,
        chart=((0, 88.0), (10, 84.5), (16, 82.6), (22, 84.0), (29, 85.0)), chart_seed=67, chart_volume=4_000_000,
        volume_mult={16: 1.3}, today=(85.0, 85.8, 84.7, 85.6, 0.8),
        cash=400_000_000, holding_qty=0, holding_avg=0, debt=0,
        side="buy", wrong_side="Chưa có cổ phiếu để bán, và kế hoạch là tích lũy: lệnh bán là ngược chiều.",
        kinds={
            "ATC": (25, "ATC khớp cùng giá đóng cửa với dòng tiền ETF; thanh khoản sâu nên trượt giá thấp.", None),
            "LO": (20, "LO vẫn hợp lý nếu đặt quanh giá ATC dự kiến, nhưng có thể khớp không hết khi giá đóng cửa cao hơn.", None),
            "ATO": _invalid("ATO"), "MP": _invalid("MP"),
        },
        price_lo=(
            (85.5, 86.0, 22, "Giá quanh giá ATC dự kiến: khớp được cùng dòng tiền của quỹ.", None),
            (86.1, 87.0, 12, "Trả cao hơn cần thiết khi thanh khoản sâu.", None),
            (87.1, 90.9, 5, "Đặt giá gần trần \"cho chắc\": nếu ATC dự kiến tăng mạnh thì bạn mua đắt.", "fomo"),
            (83.0, 85.4, 10, "Chờ giá thấp khi quỹ đang mua vào: khó khớp.", None),
            (79.1, 82.9, 4, "Giá dưới hỗ trợ, gần như không có cơ hội khớp hôm nay.", None),
        ),
        price_mkt={"ATC": (25, "Khớp ở giá đóng cửa, cùng mặt bằng với dòng tiền lớn.", None)},
        size=(
            (15, 40, 25, "Tỷ trọng 15–40% NAV đúng tinh thần tích lũy theo kế hoạch.", None),
            (0, 14.99, 18, "Tỷ trọng nhỏ: an toàn, có thể tích lũy thêm các phiên sau.", None),
            (40.01, 60, 15, "Mua hơn 40% NAV trong một phiên, vượt nhịp tích lũy.", None),
            (60.01, 1000, 6, "Dồn phần lớn tài khoản vì tin quỹ mua: kỳ vọng tăng ngắn hạn, không còn là kế hoạch.", "fomo"),
        ),
        risk_cash=(15, "Tiền mặt, đúng kế hoạch tích lũy dài hạn.", None),
        risk_margin=(
            (150, 10, "Vay nhẹ, Rtt sau lệnh {rtt}% còn cao.", None),
            (80, 5, "Rtt sau lệnh {rtt}%: đòn bẩy đáng kể cho một kế hoạch tích lũy dài hạn.", "leverage"),
            (0, 0, "Rtt sau lệnh chỉ còn {rtt}%: giá giảm khoảng {drop}% là bị Call Margin {call}%.", "leverage"),
        ),
        risk_sell=((0, 0, "Không có cổ phiếu để bán.", "side"),),
        theses=(
            ("a", "Dòng tiền ETF mua ở phiên ATC và thanh khoản sâu; tôi mua đúng kế hoạch bằng lệnh ATC với tỷ trọng vừa phải."),
            ("b", "Quỹ mua 3 triệu cổ phiếu nên mai chắc chắn tăng trần, tôi dồn hết vốn bằng Margin."),
            ("c", "ATC luôn khớp ở giá trần nên tôi đặt LO 90.90 cho chắc."),
        ),
        thesis_ok="a",
        thesis_notes={"b": "Quỹ cơ cấu không bảo đảm giá tăng phiên sau; dồn hết vốn vay là FOMO cộng đòn bẩy.", "c": "Giá ATC là giá khớp được nhiều nhất, không phải giá trần."},
        tip="Lệnh mẫu: Mua ATC, khoảng 25% NAV (1.100 cổ phiếu), Tiền mặt.",
        lesson="Lệnh ATC hợp với mã thanh khoản sâu khi bạn muốn khớp cùng giá đóng cửa; mã thanh khoản mỏng thì ngược lại.",
    ),
)
SCENARIO_BY_ID = {s.id: s for s in SCENARIOS}


# ---------------------------------------------------------------- bản tin cho trình duyệt (không có đáp án)

def _round_tick(price: float) -> float:
    step = to_vnd(tick_size(price, EXCHANGE))
    return round(to_vnd(price) / step) * step / 1000


def chart_of(s: Scenario) -> list[dict[str, float]]:
    """30 nến ngày tất định trước phiên của tình huống, neo theo `chart`, nến cuối đóng đúng tham chiếu; thêm nến hôm nay
    đang chạy (`today`) nếu có. Giá theo nghìn đồng, đúng bước giá."""
    rng = random.Random(s.chart_seed)
    anchors = list(s.chart)
    n = anchors[-1][0] + 1
    bars: list[dict[str, float]] = []
    prev = anchors[0][1]
    cap_high = all(p <= s.resistance for _, p in anchors)
    for i in range(n):
        j = next(k for k in range(1, len(anchors)) if anchors[k][0] >= i) if i > 0 else 1
        (i0, p0), (i1, p1) = anchors[j - 1], anchors[j]
        base = p0 + (p1 - p0) * ((i - i0) / (i1 - i0) if i1 != i0 else 1)
        close = s.ref if i == n - 1 else _round_tick(base * (1 + rng.uniform(-0.012, 0.012)))
        o = _round_tick(prev * (1 + rng.uniform(-0.006, 0.006))) if i else _round_tick(close * 0.99)
        h = _round_tick(max(o, close) * (1 + rng.uniform(0.002, 0.014)))
        lo = _round_tick(min(o, close) * (1 - rng.uniform(0.002, 0.014)))
        # Hỗ trợ, kháng cự trên biểu đồ phải đúng là vùng giá đã giữ: bóng nến không vượt qua (nến hôm nay thì được)
        lo = max(lo, s.support) if min(o, close) >= s.support else lo
        if cap_high and max(o, close) <= s.resistance:
            h = min(h, s.resistance)
        v = int(s.chart_volume * rng.uniform(0.7, 1.3) * s.volume_mult.get(i, 1.0) / 100) * 100
        bars.append({"o": o, "h": h, "l": lo, "c": close, "v": v})
        prev = close
    if s.today:
        o, h, lo, c, mult = s.today
        bars.append({"o": o, "h": h, "l": lo, "c": c, "v": int(s.chart_volume * mult / 100) * 100, "today": True})
    return bars


def _mark(s: Scenario) -> float:
    return s.indicative


def account_of(s: Scenario) -> dict[str, Any]:
    """Tài khoản trước lệnh: tiền, cổ phiếu, dư nợ, NAV, Rtt (NAV / giá trị ký quỹ × 100, chỉ khi có dư nợ)."""
    mv = to_vnd(_mark(s)) * s.holding_qty
    nav = s.cash + mv - s.debt
    rtt = round(nav / mv * 100, 2) if s.debt > 0 and mv > 0 else None
    ratio = CFG.margin_ratio_pct
    return {
        "cash": s.cash, "debt": s.debt, "market_value": mv, "nav": nav, "rtt_pct": rtt,
        "holding": {"qty": s.holding_qty, "avg_price": s.holding_avg} if s.holding_qty else None,
        "marginable": s.marginable, "margin_ratio_pct": ratio,
        "margin_limit": int(s.cash * ratio / (100 - ratio)) if s.marginable else 0,
        "call_pct": CFG.margin_call_pct, "force_pct": CFG.margin_force_pct,
        "fee_pct": CFG.fee_pct, "tax_pct": CFG.sell_tax_pct,
    }


def brief(s: Scenario) -> dict[str, Any]:
    floor, ceiling = s.band
    return {
        "id": s.id, "session": s.session, "session_label": SESSION_LABEL[s.session], "clock": s.clock,
        "symbol": s.symbol, "exchange": EXCHANGE, "title": s.title, "context": s.context,
        "ref": s.ref, "ceiling": ceiling, "floor": floor, "tick_bands": tick_bands(EXCHANGE),
        "indicative": s.indicative, "indicative_label": INDICATIVE_LABEL[s.session],
        "support": s.support, "resistance": s.resistance, "avg_volume": s.avg_volume,
        "book": {"bids": [{"price": p, "qty": q} for p, q in s.bids if q > 0],
                 "asks": [{"price": p, "qty": q} for p, q in s.asks if q > 0]},
        "bars": chart_of(s), "account": account_of(s),
        "theses": [{"id": t, "text": text} for t, text in s.theses], "seconds": SECONDS,
    }


def new_run(rng: random.Random | None = None) -> list[dict[str, Any]]:
    """Ba tình huống của một ván: mỗi phiên (ATO, liên tục, ATC) một tình huống, theo thứ tự trong ngày."""
    r = rng or random.Random()
    return [brief(r.choice([s for s in SCENARIOS if s.session == sess])) for sess in SESSIONS]


# ---------------------------------------------------------------- kiểm tra và chấm lệnh

def _zone(zones: tuple[Zone, ...], x: float) -> Rule:
    for lo, hi, pts, note, trap in zones:
        if lo - 1e-9 <= x <= hi + 1e-9:
            return pts, note, trap
    return 0, "Ngoài các vùng hợp lý của tình huống.", None


def _fill_price(s: Scenario, side: str, kind: str, price: float | None) -> float:
    """Giá dùng để tính giá trị, Rtt sau lệnh: LO theo giá đặt; ATO, ATC theo giá dự kiến; MP theo giá tốt nhất bên kia."""
    if kind == "LO":
        assert price is not None
        return price
    if kind == "MP":
        book = s.asks if side == "buy" else s.bids
        return next((p for p, q in book if q > 0), s.indicative)
    return s.indicative


def check(s: Scenario, order: dict[str, Any]) -> dict[str, Any]:
    """Kiểm tra lệnh như thẻ Đặt lệnh (lô 100, bước giá, biên độ, sức mua, cổ phiếu khả dụng) rồi tính tiền, Rtt sau
    lệnh. Lệnh sai thì `DrillError` với câu tiếng Việt."""
    side, kind, funding = order.get("side"), order.get("kind"), order.get("funding") or "cash"
    qty, price = order.get("qty"), order.get("price")
    if side not in SIDES:
        raise DrillError("Chọn chiều Mua hoặc Bán.")
    if kind not in KINDS:
        raise DrillError("Loại lệnh không hợp lệ.")
    if funding not in FUNDING or (side == "sell" and funding == "margin"):
        raise DrillError("Nguồn vốn không hợp lệ.")
    if funding == "margin" and not s.marginable:
        raise DrillError(f"{s.symbol} không được cấp Margin.")
    if isinstance(qty, bool) or not isinstance(qty, int) or qty <= 0 or qty % LOT:
        raise DrillError(f"Khối lượng phải là bội số của lô {LOT} cổ phiếu.")
    floor, ceiling = s.band
    if kind == "LO":
        if isinstance(price, bool) or not isinstance(price, (int, float)):
            raise DrillError("Nhập giá cho lệnh LO.")
        price = float(price)
        if not floor - 1e-9 <= price <= ceiling + 1e-9:
            raise DrillError(f"Giá phải trong biên độ {vn_board_price(floor)}–{vn_board_price(ceiling)}.")
        if to_vnd(price) % to_vnd(tick_size(price, EXCHANGE)):
            raise DrillError("Giá không đúng bước giá của HOSE.")
    else:
        price = None
    acc = account_of(s)
    fill = _fill_price(s, side, kind, price)
    value = to_vnd(fill) * qty
    fee = pct_of(value, CFG.fee_pct)
    ratio = CFG.margin_ratio_pct
    if side == "buy":
        lock_price = price if kind == "LO" else ceiling             # ATO, ATC, MP phong tỏa theo giá trần
        lock = to_vnd(lock_price) * qty
        lock_borrow = pct_of(lock, ratio) if funding == "margin" else 0
        if lock - lock_borrow + pct_of(lock, CFG.fee_pct) > s.cash:
            raise DrillError("Vượt sức mua của tài khoản.")
        borrow = pct_of(value, ratio) if funding == "margin" else 0
        cash1 = s.cash - (value - borrow) - fee
        debt1 = s.debt + borrow
        mv1 = acc["market_value"] + value
        tax = 0
        size_pct = value / acc["nav"] * 100 if acc["nav"] > 0 else 0.0
    else:
        if qty > s.holding_qty:
            raise DrillError(f"Chỉ có {vn_int(s.holding_qty)} cổ phiếu khả dụng để bán.")
        tax = pct_of(value, CFG.sell_tax_pct)
        proceeds = value - fee - tax
        repay = min(s.debt, proceeds)
        borrow = 0
        debt1 = s.debt - repay
        cash1 = s.cash + proceeds - repay
        mv1 = to_vnd(_mark(s)) * (s.holding_qty - qty)
        size_pct = qty / s.holding_qty * 100
    nav1 = cash1 + mv1 - debt1
    rtt1 = round(nav1 / mv1 * 100, 2) if debt1 > 0 and mv1 > 0 else None
    return {"side": side, "kind": kind, "price": price, "fill": fill, "qty": qty, "funding": funding,
            "value": value, "fee": fee, "tax": tax, "borrow": borrow, "size_pct": round(size_pct, 2),
            "rtt_before": acc["rtt_pct"], "rtt_after": rtt1, "nav_after": nav1, "debt_after": debt1}


def call_drop_pct(rtt_pct: float) -> float:
    """Giá cổ phiếu ký quỹ giảm bao nhiêu % thì Rtt về ngưỡng Call: (NAV − dM) / (M(1 − d)) = c -> d = (r − c) / (1 − c)."""
    c = CFG.margin_call_pct / 100
    return max(0.0, (rtt_pct / 100 - c) / (1 - c) * 100)


def _rtt_note(note: str, rtt: float | None) -> str:
    if rtt is None or "{" not in note:
        return note
    return note.format(rtt=vn_num(rtt, 2), drop=vn_num(call_drop_pct(rtt), 0), call=vn_num(CFG.margin_call_pct, 0))


def _pillar(pid: str, rule: Rule, *, score_max: int = PILLAR_MAX) -> dict[str, Any]:
    pts, note, trap = rule
    title = dict(PILLARS)[pid]
    return {"id": pid, "title": title, "score": max(0, min(score_max, pts)), "max": score_max, "note": note,
            "trap": TRAPS.get(trap) if trap else None}


def score(s: Scenario, order: dict[str, Any]) -> dict[str, Any]:
    """Bảng chấm 100 điểm của một lệnh. Hết giờ (`timeout`) thì 0 điểm, kèm lệnh mẫu."""
    if order.get("timeout"):
        pillars = [_pillar(pid, (0, "Hết giờ, lệnh chưa được đặt.", None)) for pid, _ in PILLARS]
        return {"scenario": s.id, "total": 0, "passed": False, "timeout": True, "pillars": pillars, "traps": [],
                "thesis_ok": False, "tip": s.tip, "lesson": s.lesson, "order": None, "pass_score": PASS_SCORE}
    thesis = order.get("thesis")
    if thesis not in {t for t, _ in s.theses}:
        raise DrillError("Chọn luận điểm vào lệnh trước khi xác nhận.")
    o = check(s, order)
    wrong_side = o["side"] != s.side
    kind_rule: Rule = (0, s.wrong_side, "side") if wrong_side else s.kinds[o["kind"]]
    if wrong_side:
        price_rule: Rule = (0, s.wrong_side, "side")
    elif o["kind"] == "LO":
        price_rule = _zone(s.price_lo, o["price"])
    else:
        price_rule = s.price_mkt.get(o["kind"], (0, "Loại lệnh này không dùng được ở phiên hiện tại.", "session"))
    size_rule = _zone(s.size, o["size_pct"])
    if wrong_side:
        size_rule = (min(size_rule[0], 5), size_rule[1], size_rule[2])
    if o["side"] == "sell":
        rtt = o["rtt_after"] if o["rtt_after"] is not None else float("inf")
        risk_rule = next(((p, n, t) for m, p, n, t in s.risk_sell if rtt >= m), (0, "", None))
    elif o["funding"] == "cash":
        risk_rule = s.risk_cash
    else:
        rtt = o["rtt_after"] if o["rtt_after"] is not None else float("inf")
        risk_rule = next(((p, n, t) for m, p, n, t in s.risk_margin if rtt >= m), (0, "", None))
        risk_rule = (risk_rule[0], _rtt_note(risk_rule[1], o["rtt_after"]), risk_rule[2])
    thesis_ok = thesis == s.thesis_ok
    thesis_note = "Luận điểm khớp với lệnh và bối cảnh." if thesis_ok else s.thesis_notes.get(thesis, "Luận điểm chưa khớp bối cảnh.")
    risk_pts = max(0, min(RISK_MAX, risk_rule[0])) + (THESIS_MAX if thesis_ok else 0)
    risk_trap = risk_rule[2] or (None if thesis_ok else "thesis")
    risk = _pillar("risk", (risk_pts, f"{risk_rule[1]} {thesis_note}".strip(), risk_trap))
    pillars = [_pillar("kind", kind_rule), _pillar("price", price_rule), _pillar("size", size_rule), risk]
    total = sum(p["score"] for p in pillars)
    traps = list(dict.fromkeys(p["trap"] for p in pillars if p["trap"]))
    return {"scenario": s.id, "total": total, "passed": total >= PASS_SCORE, "timeout": False, "pillars": pillars,
            "traps": traps, "thesis_ok": thesis_ok, "tip": s.tip, "lesson": s.lesson, "order": o, "pass_score": PASS_SCORE}


def score_order(order: dict[str, Any]) -> dict[str, Any]:
    s = SCENARIO_BY_ID.get(str(order.get("scenario")))
    if s is None:
        raise DrillError("Tình huống không tồn tại.")
    return score(s, order)


def seeds_for(result: dict[str, Any]) -> int:
    if result["timeout"]:
        return 0
    return SEEDS_PASS if result["passed"] else SEEDS_FAIL


def run_reward(detail: dict[str, Any]) -> tuple[int, int] | None:
    """(Hạt Mầm, số vòng đạt) do server chấm lại từ `detail["answers"]`: đúng 3 vòng, mỗi phiên một tình huống khác
    nhau, thời gian mỗi vòng hợp lý, lệnh hợp lệ. None khi ván không hợp lệ (không cộng gì)."""
    answers = detail.get("answers")
    if not isinstance(answers, list) or len(answers) != ROUNDS:
        return None
    sessions: list[str] = []
    seeds = passed = 0
    for a in answers:
        if not isinstance(a, dict):
            return None
        s = SCENARIO_BY_ID.get(str(a.get("scenario")))
        ms = a.get("ms")
        if s is None or isinstance(ms, bool) or not isinstance(ms, (int, float)) or not MIN_MS <= ms <= MAX_MS:
            return None
        sessions.append(s.session)
        try:
            r = score(s, a)
        except DrillError:
            return None
        seeds += seeds_for(r)
        passed += int(r["passed"])
    if sessions != list(SESSIONS):
        return None
    return seeds, passed
