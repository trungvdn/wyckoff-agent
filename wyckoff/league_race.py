"""Đường đua của giải nhóm (#102, docs/private-league.md#đường-đua): điểm, ROI, hạng của từng thành viên qua các phiên đã
xếp, khoảng cách với người kế bên và phần điểm đang kém nhất. Hàm thuần: chỉ đọc bản đã lưu ở `contest_standings`, chỉ để
hiển thị, không đổi hạng hay điểm.

Quyền riêng tư: mọi số ở đây thành viên đã xem được ở bảng xếp hạng nhóm; route trả 404 cho người ngoài giải. Chỉ người
còn trên bảng phiên mới nhất có đường. Không có mã, lệnh, tổng tài sản hay khóa tài khoản."""
from __future__ import annotations

from collections.abc import Sequence
from datetime import date
from typing import Any

PARTS = ("return", "risk", "discipline")


def _gap(a: dict[str, Any], b: dict[str, Any], key: str) -> float:
    return round(abs(a[key] - b[key]), 4)


def lagging(mine: dict[str, Any], above: dict[str, Any]) -> dict[str, Any] | None:
    """Phần điểm đang kém người đứng trên nhiều nhất; không kém phần nào, hoặc thể thức không có điểm thì None.

    >>> p = lambda a, b, c: {"score_parts": {"return": a, "risk": b, "discipline": c}}
    >>> lagging(p(30, 20, 10), p(31, 18, 20))
    {'part': 'discipline', 'points': 10}
    >>> lagging(p(30, 20, 10), p(30, 20, 10)) is None
    True
    """
    a, b = mine["score_parts"], above["score_parts"]
    if not a or not b:
        return None
    part = max(PARTS, key=lambda k: b[k] - a[k])
    diff = round(b[part] - a[part], 2)
    return {"part": part, "points": diff} if diff > 0 else None


def build_league_race(*, sessions: Sequence[date], boards: dict[date, list[dict[str, Any]]], me: str, fmt: str,
                      people: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """`sessions`: mọi phiên của giải; `boards`: bảng đã lưu theo phiên (dòng của `LeagueStore.standings`); `people`: tên
    và hình nhân vật theo khóa tài khoản (khóa không ra ngoài). `s` là số thứ tự phiên từ 1."""
    number = {d: i for i, d in enumerate(sessions, start=1)}
    ranked = sorted(d for d in boards if d in number and boards[d])
    now = sorted(boards[ranked[-1]], key=lambda r: r["rank"]) if ranked else []
    slot = {r["user_key"]: i for i, r in enumerate(now)}
    days = {d: sorted((r for r in boards[d] if r["user_key"] in slot), key=lambda r: r["rank"]) for d in ranked}
    key = "score" if fmt == "score" else "roi_pct"

    def person(user: str) -> dict[str, Any]:
        p = people.get(user) or {}
        return {"nickname": p.get("nickname", "Nhà đầu tư"), "avatar": p.get("avatar"), "you": user == me,
                "runner": slot[user]}

    points: dict[str, list[dict[str, Any]]] = {u: [] for u in slot}
    mine: list[dict[str, Any]] = []
    for d in ranked:
        rows = days[d]
        for i, r in enumerate(rows):
            pts = points[r["user_key"]]
            pt = {"s": number[d], "rank": r["rank"], "moved": pts[-1]["rank"] - r["rank"] if pts else None,
                  "roi_pct": r["roi_pct"], "max_drawdown_pct": r["max_drawdown_pct"], "active": r["active_sessions"],
                  "badges": r["badges"]}
            if key == "score":
                pt["score"] = r["score"]
                pt["parts"] = {k: r["score_parts"][k] for k in PARTS} if r["score_parts"] else None
            pts.append(pt)
            if r["user_key"] != me:
                continue
            up, down = rows[i - 1] if i else None, rows[i + 1] if i + 1 < len(rows) else None
            mine.append({"s": number[d], "roi_pct": r["roi_pct"],
                         "vs_index_pct": round(r["roi_pct"] - r["index_roi_pct"], 4) if r["index_roi_pct"] is not None else None,
                         "above": {**person(up["user_key"]), "rank": up["rank"], "gap": _gap(up, r, key)} if up else None,
                         "below": {**person(down["user_key"]), "rank": down["rank"], "gap": _gap(down, r, key)} if down else None,
                         "lagging": lagging(r, up) if up else None})
    last = number[ranked[-1]] if ranked else 0
    return {"format": fmt, "sessions": [d.isoformat() for d in sessions], "public_to": last, "last": last,
            "freeze_from": None,         # giải nhóm không đóng băng bảng
            "runners": [{**person(u), "founder": bool((people.get(u) or {}).get("founder")),
                         "frame": bool((people.get(u) or {}).get("frame")), "points": points[u]} for u in slot],
            "frames": [{"s": number[d], "entrants": len(boards[d])} for d in ranked],
            "mine": mine,
            "index": [{"s": number[d], "roi_pct": boards[d][0]["index_roi_pct"]} for d in ranked
                      if boards[d][0]["index_roi_pct"] is not None]}
