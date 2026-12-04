"""Thông báo nhóm Giải đấu (`wyckoff/notifications.py`, docs/notifications.md#giải-đấu).

`scripts/contest.py rank` gọi `ranked` sau khi xếp xong phiên mới nhất của một giải (không gọi cho từng phiên khi xếp
bù nhiều phiên, để không thành chuỗi tin). Mỗi người đang tham gia nhận:

- `contest:<id>:rank:<phiên>`: kết quả phiên: ROI, số phiên có lệnh khớp; hạng chỉ có khi bảng chưa đóng băng (5 phiên
  cuối, `freeze_sessions`), như trang giải;
- `contest:<id>:warn:<phiên>`: nhắc thiếu phiên có lệnh khớp, theo đúng điều kiện của `ContestStore.session_warning`.

Câu chữ chỉ mô tả số liệu, không gợi ý đặt lệnh hay mua bán mã nào.
"""
from __future__ import annotations

from datetime import date, datetime

from wyckoff import notifications as nt
from wyckoff.contests import ContestStore

CATEGORY = "contest"


def ranked(store: ContestStore, notes: nt.NotificationStore, code: str, day: date, now: datetime) -> int:
    """Ghi tin xếp hạng phiên `day` (đã lưu) và lời nhắc thiếu phiên. Chạy lặp an toàn. Trả số tin đã thử ghi."""
    ct = store.get(code)
    if ct is None:
        return 0
    rows = {s.user_key: s for s in store.standings(code, day)}
    frozen = store.frozen(code) is not None
    link = f"/giai-dau/{ct.code}"
    need = store.cfg.min_active_sessions
    n = 0
    for e in store.entries(ct):
        if e.left_at is not None or e.user_key not in rows:
            continue
        s = rows[e.user_key]
        mine = notes.for_user(e.user_key)
        place = "bảng xếp hạng đang đóng băng" if frozen else f"hạng {s.rank}/{s.entrants}"
        body = (f"{ct.name}, phiên {day:%d/%m/%Y}: ROI {nt.pct_text(s.roi_pct)}, {place}, "
                f"phiên có lệnh khớp {s.active_sessions}/{need}")
        data = {"contest": ct.code, "name": ct.name, "day": day.isoformat(), "roi_pct": s.roi_pct,
                "rank": None if frozen else s.rank, "entrants": s.entrants, "frozen": frozen,
                "max_drawdown_pct": s.max_drawdown_pct, "active_sessions": s.active_sessions, "required": need}
        mine.add(CATEGORY, "ranked", "Kết quả phiên", body, key=f"contest:{ct.id}:rank:{day.isoformat()}", data=data,
                 link=link, at=now)
        n += 1
        warn = store.session_warning(ct, e.user_key, now)
        if warn:
            left = warn["sessions_left"]
            tail = ("" if warn["reachable"]
                    else "; số phiên còn lại không đủ để đạt điều kiện nhận giải")
            body = (f"{ct.name}: có lệnh khớp ở {warn['active_sessions']}/{warn['required']} phiên, còn {left} phiên "
                    f"giao dịch trong giải{tail}")
            mine.add(CATEGORY, "sessions_warning", "Chưa đủ phiên có lệnh khớp", body,
                     key=f"contest:{ct.id}:warn:{day.isoformat()}", data={**data, **warn}, link=link, at=now)
            n += 1
    return n
