"""Bảng tin giải nhóm (#102 bước 4, docs/private-league.md#bảng-tin).

Tin sinh tất định từ dữ liệu sẵn có, không có bảng tin riêng và không có ô nhập chữ tự do:

- `join:<tài khoản>`: thành viên vào giải (`contest_entries.joined_at`);
- `fill:<tài khoản>:<phiên>:<chiều>`: khớp N lệnh mua / bán trong một phiên, gộp theo phiên (`paper_fills`); không mã,
  giá, khối lượng hay số tiền. Lệnh khớp trong phiên (khớp trực tiếp) hiện ngay; không thì sau job khớp 15:10;
- `rank:<tài khoản>:<phiên>`: lên hạng so với phiên xếp trước (`contest_standings`);
- `badge:<tài khoản>:<phiên>:<huy hiệu>`: có huy hiệu mới (trừ Composite Man, trùng với tin lên hạng 1);
- `duel:<phòng>` và `duel:<phòng>:<tài khoản>`: mở phòng thách đấu 1v1 Đấu Trường Nến Mù gắn giải, mỗi lượt đấu xong
  (`wyckoff/duel_rooms.py`, #103); chỉ biệt danh, mã phòng, thắng / thua / hòa.

Khóa tin dùng mã tài khoản giải (`paper_accounts.id`), không dùng tài khoản đăng nhập. Chỉ thành viên đang ở giải
đọc được; tin của người đã rời không hiện. Cảm xúc (`REACTIONS`) bật tắt từng loại; câu chọn sẵn (`PHRASES`) mỗi người
một câu cho mỗi tin, chọn câu khác thì thay câu cũ. Người đang trang bị Bộ Câu Cổ Vũ Nhà Nông (đổi ở Sảnh Gieo Hạt, #103) có thêm
sáu câu `FARM_PHRASES`; câu đã thả thì ai trong giải cũng đọc được.
"""
from __future__ import annotations

import json
from datetime import datetime
from itertools import groupby
from typing import Any

from wyckoff import duel_rooms
from wyckoff.contests import ContestError, _iso
from wyckoff.leagues import BADGES, LeagueStore

REACTIONS = {"clap": "Vỗ tay", "fire": "Lửa", "laugh": "Cười", "wow": "Ngạc nhiên"}
PHRASES = ("Chúc mừng!", "Bình tĩnh nhé", "Phiên mai gỡ", "Quá đỉnh!", "Kỷ luật tốt", "Giữ vững phong độ")
FARM_PHRASES = ("Được mùa!", "Chắc tay cày", "Nước tới chân rồi", "Gieo gì gặt nấy", "Mưa thuận gió hòa", "Lúa trổ bông rồi")
PHRASE_KINDS = {f"p{i}": text for i, text in enumerate(PHRASES + FARM_PHRASES, start=1)}
FARM_KINDS = frozenset(f"p{i}" for i in range(len(PHRASES) + 1, len(PHRASE_KINDS) + 1))
FEED_MAX = 50
SIDES = {"buy": "mua", "sell": "bán"}


class FeedItemNotFound(LookupError):
    """Không có tin này trong bảng tin của giải."""


def _at(text: str) -> datetime:
    return datetime.fromisoformat(text)


class LeagueFeed:
    def __init__(self, leagues: LeagueStore) -> None:
        self.leagues = leagues
        self.contests = leagues.contests

    def _items(self, lg: Any) -> list[dict[str, Any]]:
        """Mọi tin của giải, mới nhất trước; `user` là tài khoản đăng nhập, chỉ dùng nội bộ (bỏ trước khi trả)."""
        with self.contests._connect() as c:
            members = {r[0]: (int(r[1]), r[2]) for r in c.execute(
                "SELECT user_key, account_id, joined_at FROM contest_entries WHERE contest_id = ? AND left_at IS NULL",
                (lg.id,)).fetchall()}
            by_account = {aid: u for u, (aid, _) in members.items()}
            fills = c.execute(
                "SELECT account_id, session_date, side, COUNT(DISTINCT order_id), MAX(filled_at) FROM paper_fills "
                f"WHERE account_id IN ({', '.join('?' * len(by_account)) or 'NULL'}) "
                "GROUP BY account_id, session_date, side", tuple(by_account)).fetchall() if by_account else []
            standings = c.execute("SELECT day, user_key, rank, badges, created FROM contest_standings "
                                  "WHERE contest_id = ? ORDER BY day", (lg.id,)).fetchall()
        names = self.contests.displays(list(members))
        nick = {u: names.get(u, "Nhà đầu tư") for u in members}
        items: list[dict[str, Any]] = []

        def add(kind: str, key: str, at: str, user: str, text: str, **extra: Any) -> None:
            items.append({"key": key, "kind": kind, "at": at, "user": user, "nickname": nick[user], "text": text, **extra})

        for u, (aid, joined) in members.items():
            add("join", f"join:{aid}", joined, u, f"{nick[u]} vừa vào giải")
        for aid, session, side, n, last in fills:
            u = by_account.get(int(aid))
            if u is None:
                continue
            add("fill", f"fill:{int(aid)}:{session}:{side}", last, u, f"{nick[u]} khớp {int(n)} lệnh {SIDES.get(side, side)}",
                session=session)
        prev: dict[str, tuple[int, set[str]]] = {}
        for day, group in groupby(standings, key=lambda r: r[0]):
            cur = {u: (int(rank), set(json.loads(badges) if badges else []), created) for _, u, rank, badges, created in group}
            for u, (rank, badges, created) in cur.items():
                if u not in members:
                    continue
                aid = members[u][0]
                before = prev.get(u)
                if before is not None and rank < before[0]:
                    add("rank", f"rank:{aid}:{day}", created, u, f"{nick[u]} lên hạng {rank}", day=day, rank=rank)
                for b in sorted(badges - (before[1] if before else set()) - {"composite_man"}):
                    add("badge", f"badge:{aid}:{day}:{b}", created, u, f"{nick[u]} đạt huy hiệu {BADGES.get(b, b)}",
                        day=day, badge=b)
            prev = {u: (r, b) for u, (r, b, _) in cur.items()}
        # Thách đấu 1v1 Đấu Trường Nến Mù (#103): chỉ biệt danh, mã phòng, thắng / thua / hòa
        for d in duel_rooms.league_items(self.contests.db, lg.id):
            u = d["user"]
            if u not in members:
                continue
            link = f"{duel_rooms.DUEL_HREF}?phong={d['code']}"
            if d["role"] is None:
                add("duel", f"duel:{d['duel']}", d["at"], u, f"{nick[u]} mở phòng thách đấu 1v1 {d['code']}",
                    code=d["code"], link=link)
            elif d["role"] == "owner":
                add("duel", f"duel:{d['duel']}:{members[u][0]}", d["at"], u,
                    f"{nick[u]} đã đấu lượt chủ phòng ở phòng {d['code']}", code=d["code"], link=link)
            else:
                foe = nick.get(d["owner"], "chủ phòng")
                add("duel", f"duel:{d['duel']}:{members[u][0]}", d["at"], u,
                    f"{nick[u]} {duel_rooms.OUTCOME_TEXT.get(d['outcome'] or '', 'đã nhận thách đấu của')} {foe} "
                    f"ở phòng {d['code']}", code=d["code"], link=link, outcome=d["outcome"])
        items.sort(key=lambda x: (_at(x["at"]), x["key"]), reverse=True)
        return items

    def feed(self, code: str, user: str, *, limit: int = FEED_MAX) -> dict[str, Any]:
        """Bảng tin cho thành viên: tối đa `limit` tin mới nhất, kèm cảm xúc và câu chọn sẵn. Không có tài khoản
        đăng nhập của ai."""
        lg = self.leagues._member(code, user)
        items = self._items(lg)[:limit]
        farm = self._farm(user)
        return {"items": self._decorate(lg, items, user), "reactions": REACTIONS,
                "phrases": [{"kind": k, "text": t} for k, t in PHRASE_KINDS.items() if k not in FARM_KINDS or farm]}

    def _farm(self, user: str) -> bool:
        """Người dùng đang trang bị Bộ Câu Cổ Vũ Nhà Nông."""
        return user in self.leagues.worn("phrases", [user])

    def _decorate(self, lg: Any, items: list[dict[str, Any]], user: str) -> list[dict[str, Any]]:
        keys = [x["key"] for x in items]
        rows = []
        if keys:
            with self.contests._connect() as c:
                rows = c.execute("SELECT r.item_key, r.user_key, r.kind FROM league_reactions r JOIN contest_entries e "
                                 "ON e.contest_id = r.contest_id AND e.user_key = r.user_key AND e.left_at IS NULL "
                                 f"WHERE r.contest_id = ? AND r.item_key IN ({', '.join('?' * len(keys))}) "
                                 "ORDER BY r.created, r.user_key", (lg.id, *keys)).fetchall()
        names = self.contests.displays(list({r[1] for r in rows}))
        out = []
        for x in items:
            mine = [r for r in rows if r[0] == x["key"]]
            reactions = {k: {"count": sum(1 for r in mine if r[2] == k), "mine": any(r[2] == k and r[1] == user for r in mine)}
                         for k in REACTIONS}
            replies = [{"nickname": names.get(r[1], "Nhà đầu tư"), "text": PHRASE_KINDS[r[2]], "kind": r[2],
                        "you": r[1] == user} for r in mine if r[2] in PHRASE_KINDS]
            item = {k: v for k, v in x.items() if k != "user"}
            out.append({**item, "you": x["user"] == user, "reactions": reactions, "replies": replies})
        return out

    def react(self, code: str, user: str, key: str, kind: str, now: datetime) -> dict[str, Any]:
        """Bật, tắt một cảm xúc, hoặc chọn (bỏ) câu chọn sẵn của mình trên tin `key`. Trả tin sau khi đổi."""
        if kind not in REACTIONS and kind not in PHRASE_KINDS:
            raise ContestError("Cảm xúc không hợp lệ.")
        lg = self.leagues._member(code, user)
        item = next((x for x in self._items(lg) if x["key"] == key), None)
        if item is None:
            raise FeedItemNotFound(key)
        farm = kind in FARM_KINDS and self._farm(user)
        with self.contests._connect(write=True) as c:
            c.lock(f"league-react:{lg.id}:{user}")
            had = c.execute("SELECT 1 FROM league_reactions WHERE contest_id = ? AND item_key = ? AND user_key = ? "
                            "AND kind = ?", (lg.id, key, user, kind)).fetchone() is not None
            if kind in FARM_KINDS and not had and not farm:     # đã thả rồi thì vẫn gỡ được sau khi tháo bộ câu
                raise ContestError("Câu này có trong Bộ Câu Cổ Vũ Nhà Nông ở tab Đổi quà.")
            if kind in PHRASE_KINDS:     # mỗi người một câu cho mỗi tin
                c.execute(f"DELETE FROM league_reactions WHERE contest_id = ? AND item_key = ? AND user_key = ? "
                          f"AND kind IN ({', '.join('?' * len(PHRASE_KINDS))})", (lg.id, key, user, *PHRASE_KINDS))
            elif had:
                c.execute("DELETE FROM league_reactions WHERE contest_id = ? AND item_key = ? AND user_key = ? AND kind = ?",
                          (lg.id, key, user, kind))
            if not had:
                c.execute("INSERT INTO league_reactions (contest_id, item_key, user_key, kind, created) "
                          "VALUES (?, ?, ?, ?, ?)", (lg.id, key, user, kind, _iso(now)))
        return self._decorate(lg, [item], user)[0]
