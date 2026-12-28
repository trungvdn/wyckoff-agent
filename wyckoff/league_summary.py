"""Tổng kết giải nhóm (#102 bước 5, docs/private-league.md#tổng-kết-giải).

Code tính, tất định, chỉ sau khi giải đã đóng (`LeagueStore.close`, `end_early`):

- bảng chung cuộc (phiên cuối đã xếp), bục Top 3, huy hiệu cuối giải, VN-Index cùng kỳ;
- **thương vụ tốt nhất**: lô mua đã bán có % lãi cao nhất theo FIFO (`reasons.closed_lots`), kèm người, số phiên giữ,
  lý do vào lệnh (nhãn chọn sẵn); mã chỉ hiện khi người đó bật cho nhóm xem danh mục;
- **bài học của nhóm**, không nêu tên: lệnh có ghi lý do so với không ghi (tỷ lệ lệnh có lãi; dưới `MIN_CLOSED` lệnh
  đã bán thì "chưa đủ để kết luận"), ROI trung bình theo sụt giảm lớn nhất, số người từng dồn quá nửa vốn vào một mã;
- **danh mục cuối giải** (mã và tỷ trọng %, không khối lượng, giá vốn) của người tự bật
  (`contest_entries.show_portfolio_at`), tắt lại được.

Không xếp hạng mã, không "mã tốt nhất giải", không gợi ý mua bán. Không gửi gì cho LLM.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

from wyckoff.contests import ContestError, _iso, sessions_between
from wyckoff.fmt import vn_num
from wyckoff.leagues import LeagueStore
from wyckoff.notifications import pct_text
from wyckoff.paper.quotes import CloseSource
from wyckoff.paper.reasons import BUY_TAGS, MIN_CLOSED, NO_TAG_LABEL
from wyckoff.paper.rules import ratio_pct

CALM_MDD_PCT = 10.0         # "sụt giảm lớn nhất dưới 10%"
CONCENTRATED_PCT = 50.0     # "một mã chiếm hơn 50% vốn ban đầu"


class NotEnded(ContestError):
    def __init__(self) -> None:
        super().__init__("Tổng kết có sau khi giải kết thúc và đã xếp hạng phiên cuối.")


def _close_on(series: list[tuple[date, float]], day: date) -> float | None:
    last = None
    for d, px in series:
        if d > day:
            break
        last = px
    return last


def _win_text(closed: int, wins: int) -> str:
    return f"{vn_num(wins / closed * 100, 0)}% có lãi ({closed} lệnh)" if closed else "chưa có lệnh đã bán"


class LeagueSummary:
    def __init__(self, leagues: LeagueStore, closes: CloseSource) -> None:
        self.leagues = leagues
        self.contests = leagues.contests
        self.papers = leagues.contests.papers
        self.closes = closes

    def _ended(self, code: str, user: str) -> tuple[Any, date]:
        lg = self.leagues._member(code, user)
        if not lg.closed_at or lg.end_day < lg.start_day:
            raise NotEnded()
        with self.contests._connect() as c:
            r = c.execute("SELECT MAX(day) FROM contest_standings WHERE contest_id = ?", (lg.id,)).fetchone()
        if r[0] is None:
            raise NotEnded()
        return lg, date.fromisoformat(r[0])

    def _entries(self, lg: Any) -> dict[str, dict[str, Any]]:
        with self.contests._connect() as c:
            rows = c.execute("SELECT user_key, account_id, show_portfolio_at FROM contest_entries WHERE contest_id = ? "
                             "AND left_at IS NULL", (lg.id,)).fetchall()
        return {r[0]: {"account_id": int(r[1]), "show": r[2] is not None} for r in rows}

    def set_show_portfolio(self, code: str, user: str, on: bool, now: datetime) -> bool:
        """Bật, tắt cho thành viên khác xem danh mục cuối giải của mình (chỉ hiện sau khi giải kết thúc)."""
        lg = self.leagues._member(code, user)
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contest_entries SET show_portfolio_at = ? WHERE contest_id = ? AND user_key = ?",
                      (_iso(now) if on else None, lg.id, user))
        return on

    def summary(self, code: str, user: str) -> dict[str, Any]:
        lg, day = self._ended(code, user)
        entries = self._entries(lg)
        rows = [r for r in self.leagues.standings(code, day) if r["user_key"] in entries]
        names = self.contests.displays(list(entries))
        nick = {u: names.get(u, "Nhà đầu tư") for u in entries}
        board = [{"rank": x["rank"], "nickname": nick[x["user_key"]], "you": x["user_key"] == user,
                  "roi_pct": x["roi_pct"], "max_drawdown_pct": x["max_drawdown_pct"],
                  "active_sessions": x["active_sessions"], "score": x["score"], "badges": x["badges"]} for x in rows]
        trades = {u: self.papers.closed_trades(e["account_id"], day) for u, e in entries.items()}
        return {"code": lg.code, "name": lg.name, "format": lg.format, "day": day.isoformat(),
                "start_day": lg.start_day.isoformat(), "end_day": lg.end_day.isoformat(),
                "sessions": sessions_between(lg.start_day, day, self.leagues.holidays),
                "index_roi_pct": rows[0]["index_roi_pct"] if rows else None, "rows": board,
                "best_trade": self._best(trades, entries, nick, user),
                "lessons": self._lessons(lg, rows, trades, entries, day),
                "portfolios": self._portfolios(rows, entries, nick, user, day),
                "show_portfolio": entries[user]["show"]}

    def _best(self, trades: dict[str, Any], entries: dict[str, dict[str, Any]], nick: dict[str, str],
              user: str) -> dict[str, Any] | None:
        best: tuple[float, int, str, Any, str | None] | None = None
        for u, (bought, closed) in sorted(trades.items()):
            tags = dict(bought)
            for oid, lot in closed.items():
                pct = lot.pct
                if pct is None or pct <= 0:
                    continue
                if best is None or (pct, -oid) > (best[0], -best[1]):
                    best = (pct, oid, u, lot, tags.get(oid))
        if best is None:
            return None
        pct, _, u, lot, tag = best
        held = sessions_between(date.fromisoformat(lot.bought), date.fromisoformat(lot.sold), self.leagues.holidays)
        return {"nickname": nick[u], "you": u == user, "pct": pct, "sessions_held": held,
                "reason": BUY_TAGS.get(tag or "", NO_TAG_LABEL),
                "symbol": lot.symbol if entries[u]["show"] or u == user else None}

    def _lessons(self, lg: Any, rows: list[dict[str, Any]], trades: dict[str, Any],
                 entries: dict[str, dict[str, Any]], day: date) -> list[dict[str, Any]]:
        out = []
        tagged, untagged = [0, 0], [0, 0]           # [đã bán, có lãi]
        for bought, closed in trades.values():
            for oid, tag in bought:
                lot = closed.get(oid)
                if lot is None:
                    continue
                g = tagged if tag else untagged
                g[0] += 1
                g[1] += lot.realized_vnd > 0
        n = tagged[0] + untagged[0]
        if n < MIN_CLOSED:
            out.append({"key": "reasons", "enough": False,
                        "text": f"Nhóm mới bán {n} lệnh, chưa đủ để kết luận về lý do vào lệnh."})
        else:
            out.append({"key": "reasons", "enough": True,
                        "text": f"Lệnh có ghi lý do: {_win_text(*tagged)}; lệnh không ghi: {_win_text(*untagged)}."})
        calm = [r["roi_pct"] for r in rows if r["max_drawdown_pct"] < CALM_MDD_PCT]
        rough = [r["roi_pct"] for r in rows if r["max_drawdown_pct"] >= CALM_MDD_PCT]
        mdd = vn_num(CALM_MDD_PCT, 0)
        if calm and rough:
            text = (f"Người có sụt giảm lớn nhất dưới {mdd}% ({len(calm)} người): ROI trung bình "
                    f"{pct_text(sum(calm) / len(calm))}; còn lại ({len(rough)} người): {pct_text(sum(rough) / len(rough))}.")
        elif rows:
            group = calm or rough
            text = (f"Cả {len(group)} người đều có sụt giảm lớn nhất {'dưới' if calm else 'từ'} {mdd}%, "
                    f"ROI trung bình {pct_text(sum(group) / len(group))}.")
        else:
            text = "Chưa có bảng xếp hạng để so sánh."
        out.append({"key": "drawdown", "enough": bool(calm and rough), "text": text})
        heavy = sum(self.papers.max_cost_share(e["account_id"], lg.capital, day) > CONCENTRATED_PCT
                    for e in entries.values())
        out.append({"key": "concentration", "enough": True,
                    "text": f"{heavy}/{len(entries)} người từng có một mã chiếm hơn {vn_num(CONCENTRATED_PCT, 0)}% vốn "
                            "ban đầu (tính theo giá vốn)."})
        return out

    def _portfolios(self, rows: list[dict[str, Any]], entries: dict[str, dict[str, Any]], nick: dict[str, str],
                    user: str, day: date) -> list[dict[str, Any]]:
        """Danh mục cuối giải của người đã bật: mã và tỷ trọng % tổng tài sản phiên cuối (giá đóng cửa tới phiên đó;
        thiếu giá thì giá vốn). Không khối lượng, giá vốn."""
        out = []
        for r in rows:
            u = r["user_key"]
            if not entries[u]["show"]:
                continue
            nav = r["total_vnd"]
            items = []
            for sym, p in self.papers.positions_at(entries[u]["account_id"], day).items():
                px = _close_on(self.closes(sym), day)
                value = round(px * 1000) * p.quantity if px is not None else p.cost_vnd
                items.append({"symbol": sym, "weight_pct": ratio_pct(value, nav)})
            items.sort(key=lambda x: (-(x["weight_pct"] or 0), x["symbol"]))
            stocks = sum(x["weight_pct"] or 0 for x in items)
            out.append({"nickname": nick[u], "you": u == user, "rank": r["rank"], "items": items,
                        "cash_pct": round(max(0.0, 100 - stocks), 2)})
        return out
