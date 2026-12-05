"""Thông báo giải nhóm (#102 bước 4, `wyckoff/notifications.py`, docs/notifications.md#giải-nhóm).

Nhóm `contest` (Giải đấu) của chuông. Job (`scripts/contest.py rank`, `close`):

- `league:<id>:rank:<phiên>` (`league_ranked`): hạng, điểm (thể thức Wyckoff & Kỷ luật), ROI sau phiên mới nhất vừa xếp;
  xếp bù nhiều phiên thì chỉ phiên cuối, như giải tháng;
- `league:<id>:end` (`league_ended`): giải đã đóng, hạng chung cuộc.

Thao tác trong `LeagueStore` ghi tin trong cùng giao dịch (`notify`): có người vào giải (chủ giải nhận, `league_joined`),
chủ giải đổi luật (thành viên khác nhận, `league_rules`), bị mời ra (`league_kicked`), giải bị hủy (`league_canceled`),
chủ giải mở giải mới với nhóm cũ (`league_rematch`, link tới trang mời của giải mới).

Câu chữ chỉ có biệt danh, tên giải, hạng, điểm, ROI: không mã, lệnh, số tiền; không gợi ý mua bán.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any, Iterable

from wyckoff import notifications as nt
from wyckoff.db import Conn
from wyckoff.fmt import vn_num

CATEGORY = "contest"


def league_link(code: str) -> str:
    return f"/giai-dau/nhom/{code}"


def notify(c: Conn, users: Iterable[str], kind: str, title: str, body: str, *, key: str, code: str, name: str,
           at: datetime, data: dict[str, Any] | None = None, link: str | None = None) -> None:
    """Ghi cùng một tin cho nhiều người trong giao dịch `c` (gọi `nt.ensure` trước khi mở giao dịch). `link` mặc định
    là trang giải."""
    for u in users:
        nt.push(c, u, CATEGORY, kind, title, body, key=key, at=at, link=link or league_link(code),
                data={"league": code, "name": name, **(data or {})})


def _place(row: dict[str, Any], fmt: str) -> str:
    score = f", {vn_num(row['score'], 2)} điểm" if fmt == "score" and row["score"] is not None else ""
    return f"hạng {row['rank']}/{row['entrants']}{score}, ROI {nt.pct_text(row['roi_pct'])}"


def ranked(leagues: Any, notes: nt.NotificationStore, code: str, day: date, now: datetime) -> int:
    """Tin kết quả phiên `day` (đã lưu) cho mỗi thành viên đang ở giải. Chạy lặp an toàn. Trả số tin đã thử ghi."""
    lg = leagues._by("code", code)
    if lg is None:
        return 0
    rows = {r["user_key"]: r for r in leagues.standings(code, day)}
    n = 0
    for u in leagues._members(lg):
        r = rows.get(u)
        if r is None:
            continue
        notes.for_user(u).add(CATEGORY, "league_ranked", "Kết quả phiên giải nhóm",
                              f"{lg.name}, phiên {day:%d/%m/%Y}: {_place(r, lg.format)}",
                              key=f"league:{lg.id}:rank:{day.isoformat()}", link=league_link(code), at=now,
                              data={"league": code, "name": lg.name, "day": day.isoformat(), "rank": r["rank"],
                                    "entrants": r["entrants"], "score": r["score"], "roi_pct": r["roi_pct"]})
        n += 1
    return n


def ended(leagues: Any, notes: nt.NotificationStore, code: str, now: datetime) -> int:
    """Tin kết thúc giải với hạng chung cuộc (bảng phiên cuối) cho thành viên đang ở giải."""
    lg = leagues._by("code", code)
    if lg is None:
        return 0
    rows = {r["user_key"]: r for r in leagues.standings(code, lg.end_day)}
    n = 0
    for u in leagues._members(lg):
        r = rows.get(u)
        body = f"{lg.name} đã kết thúc" + (f": {_place(r, lg.format)}" if r else ".")
        notes.for_user(u).add(CATEGORY, "league_ended", "Giải nhóm kết thúc", body, key=f"league:{lg.id}:end",
                              link=league_link(code), at=now,
                              data={"league": code, "name": lg.name, "rank": r["rank"] if r else None})
        n += 1
    return n
