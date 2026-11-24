"""Kịch bản lễ trao giải ở hội trường 3D (#86 bước 7d, docs/contests.md#hội-trường).

Kịch bản tất định, tính từ người thắng đã ghi và bảng phiên cuối, không dùng LLM:

1. Mở màn (`INTRO_S` giây): màn LED chạy chữ, người dẫn chào.
2. Từng giải (`PRIZE_S` giây mỗi giải), giải Ổn định trước rồi tới hạng thấp, hạng 1 cuối: màn LED hiện tên giải, biệt
   danh, ROI, phần thưởng; nhân vật người thắng lên sân khấu nhận cúp (vắng mặt vẫn lên).
3. Bảng chung cuộc (`BOARD_S` giây): top 10 trên màn LED. Tới đoạn này thì bảng xếp hạng được công bố.
4. Giao lưu tới hết giờ lễ.

Trình duyệt nhận các mốc (giây kể từ đầu kịch bản) và số giây đã chạy, tự tính đoạn hiện tại nên vào muộn hay tải lại
vẫn khớp với mọi người. Trong lúc lễ diễn ra, nội dung của đoạn chưa tới để trống (trừ đoạn sắp tới trong `LOOKAHEAD_S`
giây) để không lộ người thắng trước. Hết lễ thì trả đủ để xem lại.

Không có tài khoản đăng nhập, mã, lệnh hay tổng tài sản; người thắng được nhận ra bằng mã ghế (`seat_id`) để giao diện
biết họ có đang ngồi trong hội trường không.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from wyckoff.ceremonies import DURATION_MIN, Ceremony, CeremonyStore, seat_id
from wyckoff.contest_awards import prize_labels
from wyckoff.contests import Award, Contest
from wyckoff.fmt import vn_num

INTRO_S = 120
PRIZE_S = 60
BOARD_S = 180
BOARD_TOP = 10
LOOKAHEAD_S = 8
PLAN_WORDS = {"year": "năm", "month": "tháng"}


def board_at(prizes: int) -> int:
    """Giây bắt đầu đoạn bảng chung cuộc khi có `prizes` giải."""
    return INTRO_S + PRIZE_S * prizes


def _pct(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, 2)}%"


def prize_order(awards: list[Award]) -> list[Award]:
    """Thứ tự công bố: giải Ổn định, rồi giải hạng từ thấp lên hạng 1."""
    stable = [a for a in awards if a.prize == "stable"]
    ranked = sorted((a for a in awards if a.prize == "rank"), key=lambda a: a.rank, reverse=True)
    return stable + ranked


def prize_text(a: Award) -> str:
    word = PLAN_WORDS.get(a.plan, a.plan)
    return "1 năm dùng gói năm" if a.plan == "year" and a.days == 365 else f"{a.days} ngày dùng gói {word}"


def build_timeline(ct: Contest, cer: Ceremony, store: CeremonyStore) -> list[dict[str, Any]]:
    """Mọi đoạn của kịch bản, đủ nội dung (chưa ẩn)."""
    contests = store.contests
    awards = [p.award for p in contests.prize_rows(ct.code)]
    labels = prize_labels(awards)
    final = contests.standings(ct.code, ct.end_day)
    users = [a.user_key for a in awards] + [s.user_key for s in final[:BOARD_TOP]]
    names, avatars = contests.displays(users), contests.avatars(users)
    roi = {s.user_key: s.roi_pct for s in final}
    entrants = final[0].entrants if final else 0

    segs: list[dict[str, Any]] = [{
        "kind": "intro", "dur": INTRO_S,
        "data": {"title": cer.title, "subtitle": cer.subtitle,
                 "host": [f"Chào mừng mọi người tới {cer.title} của {ct.name}!",
                          f"{entrants} nhà đầu tư đã thi đấu bằng tiền ảo suốt tháng. Đêm nay chúng ta vinh danh "
                          f"{len(awards)} người xuất sắc nhất.",
                          "Nhớ bấm Vỗ tay để cổ vũ nhé!"]}}]
    order = prize_order(awards)
    for i, a in enumerate(order):
        label = labels.get(a.user_key, "Giải thưởng")
        name = names.get(a.user_key, "Nhà đầu tư")
        last = i == len(order) - 1
        lead = ("Và giờ là giải cao nhất của đêm nay…" if last and a.prize == "rank"
                else "Giải dành cho người giữ tài khoản ổn định nhất: lãi mà sụt giảm thấp nhất." if a.prize == "stable"
                else f"Tiếp theo là {label.lower()}.")
        segs.append({"kind": "prize", "dur": PRIZE_S,
                     "data": {"label": label, "nickname": name, "seat": seat_id(ct.id, a.user_key),
                              "avatar": avatars.get(a.user_key), "roi_pct": roi.get(a.user_key),
                              "prize": prize_text(a), "top": last and a.prize == "rank",
                              "host": [lead, f"Xin chúc mừng {name}! ROI {_pct(roi.get(a.user_key, 0.0))}, "
                                             f"phần thưởng {prize_text(a)}."]}})
    segs.append({"kind": "board", "dur": BOARD_S,
                 "data": {"rows": [{"rank": s.rank, "nickname": names.get(s.user_key, "Nhà đầu tư"),
                                    "roi_pct": s.roi_pct} for s in final[:BOARD_TOP]],
                          "entrants": entrants,
                          "host": ["Và đây là bảng xếp hạng chung cuộc!",
                                   "Bảng đầy đủ đã mở ở trang giải. Cảm ơn mọi người đã tham gia."]}})
    used = sum(s["dur"] for s in segs)
    segs.append({"kind": "mingle", "dur": max(0, DURATION_MIN * 60 - used),
                 "data": {"host": ["Phần chính đã xong. Hội trường còn mở tới hết giờ để mọi người giao lưu, vỗ tay.",
                                   "Hẹn gặp lại ở giải tháng sau!"]}})
    at = 0
    for i, s in enumerate(segs):
        s["i"], s["at"] = i, at
        at += s["dur"]
    return segs


def show_view(store: CeremonyStore, code: str, now: datetime) -> dict[str, Any] | None:
    """Kịch bản cho trình duyệt: lễ đang diễn ra thì ẩn nội dung đoạn chưa tới; hết lễ thì đủ để xem lại; chưa diễn ra
    hoặc đã hủy thì None."""
    ct = store.contests.require(code)
    cer = store.get(code)
    if cer is None:
        return None
    status = cer.status(now)
    if status not in ("live", "ended"):
        return None
    segs = build_timeline(ct, cer, store)
    elapsed = cer.elapsed(now) if status == "live" else float(DURATION_MIN * 60)
    if status == "live":
        segs = [s if s["at"] <= elapsed + LOOKAHEAD_S else {**s, "data": None} for s in segs]
    return {"timeline": segs, "elapsed_s": round(elapsed, 2), "paused": bool(cer.paused_at) and status == "live",
            "duration_s": DURATION_MIN * 60, "replay": status == "ended"}
