"""Đường đua của giải tháng (#86, docs/contests.md#đường-đua): ROI và hạng qua từng phiên đã xếp, ba chiếc áo, khoảng cách
với người kế bên, phân bố ROI và diễn biến. Hàm thuần: chỉ đọc bản đã lưu ở `contest_standings`, chỉ để hiển thị, không
đổi hạng, giải thưởng hay điều kiện nhận giải.

Quyền riêng tư: dữ liệu của người khác chỉ tới phiên đang công khai (`visible_day`), nên khi bảng đóng băng không phần nào
ở đây lộ hạng mới; các phiên đóng băng chỉ có ROI của chính người xem. Sụt giảm lớn nhất chỉ gửi cho
chính chủ (thể lệ không cho hiện số này của người khác). Áo và diễn biến chỉ xét người trong top bảng. Không có mã, lệnh,
tổng tài sản hay khóa tài khoản."""
from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

CLIMB_WINDOW = 5          # Áo tím: số phiên đã xếp để đếm bậc vượt lên
CLIMB_MIN = 2             # Diễn biến: vượt từ bao nhiêu bậc trong một phiên thì ghi
BOARD_TOP = 10            # bảng cạnh Đường đua hiện bao nhiêu hạng đầu ở phiên đang xem
HIST_MIN = 10             # từ bao nhiêu người thì vẽ phân bố ROI
HIST_STEPS = (0.5, 1, 2, 5, 10, 20, 50, 100)   # độ rộng cột phân bố (điểm %), chọn bước nhỏ nhất đủ dưới HIST_MAX cột
HIST_MAX = 16


@dataclass(frozen=True)
class Mark:
    """Một dòng `contest_standings`."""
    user_key: str
    rank: int
    roi_pct: float
    max_drawdown_pct: float
    active_sessions: int


def jerseys(day: Sequence[Mark], past: Sequence[Mark] | None, min_active: int) -> dict[str, Any]:
    """Người giữ ba áo ở một phiên; chưa ai đạt thì None. `past`: bảng của `CLIMB_WINDOW` phiên trước.

    Áo vàng: hạng cao nhất. Áo lam: có lãi, đủ phiên có lệnh, sụt giảm lớn nhất thấp nhất (bằng thì ROI cao hơn). Áo tím:
    vượt nhiều hạng nhất (bằng thì hạng hiện tại cao hơn)."""
    out: dict[str, Any] = {"lead": None, "steady": None, "climb": None}
    if not day:
        return out
    top = min(day, key=lambda m: m.rank)
    out["lead"] = {"user": top.user_key, "roi_pct": top.roi_pct}
    pool = [m for m in day if m.roi_pct > 0 and m.active_sessions >= min_active]
    if pool:
        m = min(pool, key=lambda m: (m.max_drawdown_pct, -m.roi_pct, m.rank))
        out["steady"] = {"user": m.user_key, "roi_pct": m.roi_pct, "max_drawdown_pct": m.max_drawdown_pct}
    before = {m.user_key: m.rank for m in past or ()}
    ups = [(before[m.user_key] - m.rank, -m.rank, m) for m in day if before.get(m.user_key, 0) > m.rank]
    if ups:
        places, _, m = max(ups, key=lambda x: x[:2])
        out["climb"] = {"user": m.user_key, "places": places}
    return out


def histogram(day: Sequence[Mark], me: str | None) -> dict[str, Any] | None:
    """Phân bố ROI: cột đều nhau, mốc 0% luôn là mép một cột. Ít hơn `HIST_MIN` người thì None."""
    if len(day) < HIST_MIN:
        return None
    rois = [m.roi_pct for m in day]
    for step in HIST_STEPS:
        lo, hi = min(rois) // step, max(rois) // step + 1
        if hi - lo <= HIST_MAX:
            break
    n = int(min(hi - lo, HIST_MAX * 4))
    bins = [0] * n

    def slot(roi: float) -> int:
        return min(n - 1, int(roi // step - lo))

    for r in rois:
        bins[slot(r)] += 1
    mine = next((m for m in day if m.user_key == me), None)
    return {"from_pct": lo * step, "step_pct": step, "bins": bins, "mine": slot(mine.roi_pct) if mine else None}


def events_of(day: Sequence[Mark], prev: Sequence[Mark], me: str | None) -> list[dict[str, Any]]:
    """Diễn biến của một phiên so với phiên trước: đổi người dẫn đầu, người vượt nhiều bậc nhất, mình lên hạng."""
    if not day or not prev:
        return []
    out: list[dict[str, Any]] = []
    a, b = min(prev, key=lambda m: m.rank), min(day, key=lambda m: m.rank)
    if a.user_key != b.user_key:
        out.append({"kind": "lead", "user": b.user_key, "from": a.user_key})
    was = {m.user_key: m.rank for m in prev}
    ups = [(was[m.user_key] - m.rank, -m.rank, m) for m in day if m.user_key in was]
    best = max(ups, key=lambda x: x[:2], default=None)
    if best is not None and best[0] >= CLIMB_MIN:
        out.append({"kind": "climb", "user": best[2].user_key, "places": best[0], "rank": best[2].rank})
    mine = next((x for x in ups if x[2].user_key == me and x[0] > 0), None)
    if mine is not None and (len(out) == 0 or out[-1]["user"] != me):
        out.append({"kind": "climb", "user": me, "places": mine[0], "rank": mine[2].rank})
    return out


def _neighbour(day: Sequence[Mark], mine: Mark, up: bool) -> tuple[Mark, float] | None:
    pool = [m for m in day if (m.rank < mine.rank if up else m.rank > mine.rank)]
    if not pool:
        return None
    m = max(pool, key=lambda m: m.rank) if up else min(pool, key=lambda m: m.rank)
    return m, round(abs(m.roi_pct - mine.roi_pct), 4)


def _public_days(boards: dict[date, list[Mark]], visible: date | None) -> dict[date, list[Mark]]:
    """Bảng các phiên đang công khai, chỉ người có trên bảng đang hiện: người đã rời giải không còn đường"""
    public = sorted(d for d in boards if visible is not None and d <= visible)
    present = {m.user_key for m in boards[public[-1]]} if public else set()
    return {d: sorted((m for m in boards[d] if m.user_key in present), key=lambda m: m.rank) for d in public}


def named_users(boards: dict[date, list[Mark]], visible: date | None, me: str | None, top_n: int) -> set[str]:
    """Những người mà `build_race` nhắc tới: top bảng của từng phiên, mình và người kế bên mình (để không lấy tên cả giải)"""
    out: set[str] = set()
    for rows in _public_days(boards, visible).values():
        out.update(m.user_key for m in rows[:top_n])
        mine = next((m for m in rows if m.user_key == me), None)
        if mine is not None:
            out.add(mine.user_key)
            out.update(nb[0].user_key for up in (True, False) if (nb := _neighbour(rows, mine, up)))
    return out


def build_race(*, sessions: Sequence[date], boards: dict[date, list[Mark]], visible: date | None, me: str | None,
               people: dict[str, dict[str, Any]], index: dict[date, float | None], top_n: int, min_active: int
               ) -> dict[str, Any]:
    """`sessions`: mọi phiên của giải; `boards`: bảng đã lưu theo phiên; `visible`: phiên mới nhất được công khai;
    `people`: tên công khai và màu nhân vật theo khóa tài khoản (khóa không ra ngoài)."""
    number = {d: i for i, d in enumerate(sessions, start=1)}
    boards = {d: rows for d, rows in boards.items() if d in number}
    ranked = sorted(boards)
    days = _public_days(boards, visible)
    public = list(days)
    now = days[public[-1]] if public else []
    present = {m.user_key for m in now}
    shown = [m.user_key for m in now[:top_n]]
    # Người từng ở 10 hạng đầu một phiên cũ mà nay ngoài top bảng vẫn cần đường, không thì bảng phiên đó bị thủng hạng
    for d in public:
        shown += [m.user_key for m in days[d][:min(BOARD_TOP, top_n)] if m.user_key not in shown]
    if me in present and me not in shown:
        shown.append(me)
    slot = {u: i for i, u in enumerate(shown)}

    def person(user: str) -> dict[str, Any]:
        p = people.get(user) or {}
        return {"nickname": p.get("nickname", "Nhà đầu tư"), "avatar": p.get("avatar"), "you": user == me,
                "runner": slot.get(user)}

    by_day = {d: {m.user_key: m for m in rows} for d, rows in days.items()}
    runners = []
    for u in shown:
        pts = []
        for d in public:
            m = by_day[d].get(u)
            if m is not None:
                pts.append({"s": number[d], "roi_pct": m.roi_pct, "rank": m.rank, "active": m.active_sessions})
        runners.append({**person(u), "points": pts})

    frames = []
    for i, d in enumerate(public):
        rows = days[d]
        top = rows[:top_n]          # áo, diễn biến chỉ nêu tên người trên bảng công khai (và chính mình)
        past = days[public[max(0, i - CLIMB_WINDOW)]] if i else None
        js = {k: ({**{x: y for x, y in v.items() if x != "user"}, **person(v["user"])} if v else None)
              for k, v in jerseys(top, past, min_active).items()}
        # Thể lệ khoản 3 mục Xếp hạng: bảng chỉ hiện biệt danh, hạng, ROI, số phiên có lệnh; sụt giảm chỉ gửi cho chính chủ
        if js["steady"] and not js["steady"]["you"]:
            del js["steady"]["max_drawdown_pct"]
        ev = [{**{x: y for x, y in e.items() if x not in ("user", "from")}, **person(e["user"]),
               **({"from": person(e["from"])["nickname"], "from_you": e["from"] == me} if "from" in e else {})}
              for e in events_of(top + [m for m in rows[top_n:] if m.user_key == me], days[public[i - 1]], me)] if i else []
        frames.append({"s": number[d], "jerseys": js, "events": ev, "hist": histogram(rows, me),
                       "in_profit": sum(m.roi_pct > 0 for m in rows), "entrants": len(rows)})

    mine = []
    prev_rank: int | None = None
    for d in ranked:
        m = next((x for x in boards[d] if x.user_key == me), None) if me else None
        if m is None:
            continue
        idx = index.get(d)
        row: dict[str, Any] = {"s": number[d], "roi_pct": m.roi_pct, "max_drawdown_pct": m.max_drawdown_pct,
                               "active": m.active_sessions, "rank": None, "moved": None, "above": None, "below": None,
                               "vs_index_pct": round(m.roi_pct - idx, 4) if idx is not None else None}
        if d in days:
            row["rank"] = m.rank
            row["moved"] = prev_rank - m.rank if prev_rank is not None else None
            prev_rank = m.rank
            for key, up in (("above", True), ("below", False)):
                nb = _neighbour(days[d], m, up)
                row[key] = {**person(nb[0].user_key), "rank": nb[0].rank, "gap_pct": nb[1]} if nb else None
        mine.append(row)

    # VN-Index là số công khai: vẽ tới phiên mới nhất của mình (khi đóng băng) hoặc phiên đang hiện
    last = max([number[public[-1]] if public else 0] + [x["s"] for x in mine])
    return {"sessions": [d.isoformat() for d in sessions], "public_to": number[public[-1]] if public else 0,
            "last": last, "runners": runners, "frames": frames, "mine": mine,
            "index": [{"s": number[d], "roi_pct": index[d]} for d in ranked
                      if number[d] <= last and index.get(d) is not None],
            "min_active_sessions": min_active, "climb_window": CLIMB_WINDOW}
