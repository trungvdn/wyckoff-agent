"""Trao thưởng giải đấu phía admin (#86 bước 7a, docs/contests.md#giải-thưởng).

- Sau khi `scripts/contest.py close` ghi người thắng, giải ở trạng thái Chờ duyệt. Admin xem bảng phiên cuối (người thắng
  và người đứng gần, kèm lý do không nhận giải), xem lịch sử lệnh của một người (ghi `admin_log`), loại hoặc bỏ loại
  (người thắng chọn lại), rồi trao thưởng.
- Trao thưởng: mỗi người thắng một lần `BillingStore.grant(source="contest")`. `granted_at` được đánh dấu trước khi cộng
  nên bấm lại không cộng hai lần; cộng lỗi thì bỏ đánh dấu, những người đã cộng vẫn giữ. Cộng đủ thì giải chuyển sang Đã
  trao thưởng. Người thắng nhận email (gửi ở nền), không có mã, lệnh hay tổng tài sản.
- Lễ trao giải 3D (bước 7c, 7d) chỉ để vinh danh: gói được cộng ngay lúc admin duyệt, người vắng mặt vẫn nhận.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Callable

from wyckoff.billing import BillingStore, Plan
from wyckoff.contests import Award, ContestError, ContestStore, Standing, account_issue_from, sessions_between
from wyckoff.fmt import vn_num

NEAR = 20            # số dòng đầu bảng phiên cuối hiện cho admin (cộng người thắng ở dưới, như giải Ổn định)
REASON_MAX = 200
ORDERS_LIMIT = 500


def prize_labels(awards: list[Award]) -> dict[str, str]:
    """Tên giải theo người thắng: "Hạng 1", "Hạng 2"... theo thứ tự trong số người nhận giải hạng (người không đủ điều
    kiện bị bỏ qua nên có thể khác hạng trên bảng), và "Giải Ổn định"."""
    ranked = sorted((a for a in awards if a.prize == "rank"), key=lambda a: a.rank)
    out = {a.user_key: f"Hạng {i}" for i, a in enumerate(ranked, start=1)}
    out.update({a.user_key: "Giải Ổn định" for a in awards if a.prize == "stable"})
    return out


def _signed_pct(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, 2)}%"


@dataclass(frozen=True)
class Mail:
    to: str
    subject: str
    body: str
    user: str


class ContestAwards:
    """Thao tác của admin với giải đã kết thúc. `log(action, target, detail)` ghi `admin_log` với admin đang thao tác."""

    def __init__(self, contests: ContestStore, billing: BillingStore, plans: list[Plan], auth: Any,
                 public_url: str) -> None:
        self.contests = contests
        self.billing = billing
        self.plans = {p.id: p for p in plans}
        self.auth = auth
        self.public_url = public_url.rstrip("/")
        self.issue = account_issue_from(auth)

    # ------------------------------------------------------------------ đọc

    def overview(self, now: datetime) -> list[dict[str, Any]]:
        """Mọi giải, mới nhất trước: trạng thái, số người, số người thắng và số đã cộng gói."""
        out = []
        for ct in self.contests.contests():
            rows = self.contests.prize_rows(ct.code) if ct.closed_at else []
            entrants = len([e for e in self.contests.entries(ct) if e.left_at is None])
            out.append({**self.contests.contest_view(ct, now), "entrants": entrants, "closed": ct.closed_at is not None,
                        "winners": len(rows), "granted": sum(1 for r in rows if r.granted_at)})
        return out

    def review(self, code: str, now: datetime) -> dict[str, Any]:
        """Bảng phiên cuối cho admin: hạng, biệt danh, tài khoản, ROI, sụt giảm, số phiên có lệnh, lý do không nhận giải,
        giải đã ghi (kèm lúc cộng gói, lúc gửi email). Có tài khoản đăng nhập nên chỉ admin xem."""
        ct = self.contests.require(code)
        final = self.contests.standings(code, ct.end_day)
        disq = {e.user_key: e.disqualified_reason for e in self.contests.entries(ct) if e.disqualified_reason}
        prizes = {p.award.user_key: p for p in self.contests.prize_rows(code)} if ct.closed_at else {}
        labels = prize_labels([p.award for p in prizes.values()])
        nicks = self.contests.nicknames()
        shown = [s for s in final if s.rank <= NEAR or s.user_key in prizes]

        def row(s: Standing) -> dict[str, Any]:
            p = prizes.get(s.user_key)
            plan = self.plans.get(p.award.plan) if p else None
            return {"rank": s.rank, "login": s.user_key, "nickname": nicks.get(s.user_key, ""),
                    "roi_pct": s.roi_pct, "max_drawdown_pct": s.max_drawdown_pct, "active_sessions": s.active_sessions,
                    "disqualified": disq.get(s.user_key),
                    "issue": self.contests.ineligible(s, disq, self.issue),
                    "prize": None if p is None else {
                        "label": labels[s.user_key], "kind": p.award.prize, "plan_id": p.award.plan,
                        "plan_name": plan.name if plan else p.award.plan, "days": p.award.days,
                        "granted_at": p.granted_at, "notified_at": p.notified_at}}

        return {**self.contests.contest_view(ct, now), "closed": ct.closed_at is not None,
                "final_ranked": bool(final), "entrants": final[0].entrants if final else 0,
                "min_active_sessions": self.contests.cfg.min_active_sessions,
                "prizes_table": self.contests.prize_table(), "rows": [row(s) for s in shown],
                "can_award": self._award_blocker(code) is None, "award_blocker": self._award_blocker(code)}

    def orders(self, code: str, user: str) -> dict[str, Any]:
        """Lệnh và lệnh khớp trong tài khoản giải của một người, để admin kiểm tra trước khi trao thưởng."""
        ct = self.contests.require(code)
        if self.contests.entry(code, user) is None:
            raise LookupError(user)
        store = self.contests.account_store(ct.code, user)
        orders = [{"id": o.id, "placed_at": o.placed_at, "session_date": o.session_date, "symbol": o.symbol,
                   "side": o.side, "kind": o.kind, "price": o.price, "quantity": o.quantity, "filled": o.filled,
                   "status": o.status, "reason": o.reason} for o in store.orders(limit=ORDERS_LIMIT)]
        fills = [{"session_date": f.session_date, "symbol": f.symbol, "side": f.side, "quantity": f.quantity,
                  "price": f.price, "value": f.value} for f in store.fills()]
        return {"login": user, "orders": orders, "fills": fills, "limit": ORDERS_LIMIT}

    # ------------------------------------------------------------------ ghi

    def set_disqualified(self, code: str, user: str, reason: str | None, now: datetime) -> dict[str, Any]:
        """Loại (có lý do) hoặc bỏ loại (`None`). Giải đã kết thúc thì chọn lại người thắng; đã cộng gói cho ai thì
        không đổi được nữa."""
        ct = self.contests.require(code)
        if ct.awarded_at or (ct.closed_at and self.contests.any_granted(code)):
            raise ContestError(f"{ct.name} đã trao thưởng, không loại được nữa.")
        reason = (reason or "").strip()[:REASON_MAX] or None
        if not self.contests.disqualify(code, user, reason):
            raise LookupError(user)
        before = {a.user_key for a in self.contests.prizes(code)} if ct.closed_at else set()
        after = {a.user_key for a in self.contests.refresh_prizes(code, self.issue, now)} if ct.closed_at else set()
        return {"added": sorted(after - before), "removed": sorted(before - after)}

    def _award_blocker(self, code: str) -> str | None:
        ct = self.contests.require(code)
        if ct.awarded_at:
            return "Giải đã trao thưởng."
        if not ct.closed_at:
            return "Giải chưa kết thúc: chạy scripts/contest.py close sau khi xếp hạng phiên cuối."
        for p in self.contests.prize_rows(code):
            if p.award.plan not in self.plans:
                return f"Không có gói {p.award.plan} trong config/plans.yaml."
            if p.granted_at:
                continue
            issue = self.issue(p.award.user_key)
            if issue:
                return f"{p.award.user_key}: {issue}. Loại người này (người kế tiếp được chọn) hoặc sửa tài khoản trước."
        return None

    def award(self, code: str, now: datetime, log: Callable[[str, str, dict[str, Any]], None]
              ) -> tuple[list[dict[str, Any]], list[Mail]]:
        """Cộng gói cho người thắng chưa nhận, chuyển giải sang Đã trao thưởng. Trả (dòng đã cộng lần này, email cần gửi
        cho người chưa được báo). Gọi lại sau lỗi giữa chừng chỉ cộng phần còn thiếu."""
        blocker = self._award_blocker(code)
        if blocker:
            raise ContestError(blocker)
        ct = self.contests.require(code)
        done: list[dict[str, Any]] = []
        rows = self.contests.prize_rows(code)
        labels = prize_labels([p.award for p in rows])
        for p in rows:
            a = p.award
            if p.granted_at or not self.contests.claim_grant(code, a.user_key, now):
                continue
            plan = self.plans[a.plan]
            try:
                period = self.billing.grant(a.user_key, plan, a.days, source="contest")
            except Exception:
                self.contests.release_grant(code, a.user_key)
                raise
            detail = {"contest": ct.code, "prize": labels[a.user_key], "plan_name": plan.name, "days": a.days,
                      "start": period.start, "end": period.end}
            log("contest_award", a.user_key, detail)
            done.append({"login": a.user_key, **detail})
        self.contests.mark_awarded(code, now)
        return done, self._mails(code)

    def _mails(self, code: str) -> list[Mail]:
        ct = self.contests.require(code)
        final = {s.user_key: s for s in self.contests.standings(code, ct.end_day)}
        nicks = self.contests.nicknames()
        sessions = sessions_between(ct.start_day, ct.end_day, self.contests.holidays)
        out = []
        rows = self.contests.prize_rows(code)
        labels = prize_labels([p.award for p in rows])
        for p in rows:
            a = p.award
            if not p.granted_at or p.notified_at:
                continue
            acc = self.auth.account_by_login(a.user_key)
            to = acc.email if acc is not None and acc.email else None
            if not to:
                continue
            plan = self.plans[a.plan]
            end = self.billing.current_end(a.user_key)
            s = final.get(a.user_key)
            roi = f" với ROI {_signed_pct(s.roi_pct)} sau {sessions} phiên" if s else ""
            body = (f"Chào {nicks.get(a.user_key, 'bạn')},\n\n"
                    f"Chúc mừng bạn đạt {labels[a.user_key]} {ct.name}{roi}.\n\n"
                    f"Giải thưởng: {plan.name}, {a.days} ngày, đã cộng vào tài khoản"
                    + (f", dùng tới hết ngày {_vn_date(end)}" if end else "") + ".\n\n"
                    "Lễ trao giải sẽ có lịch riêng, Wyckoff Agent sẽ báo khi có giờ.\n\n"
                    f"Xem giải: {self.public_url}/giai-dau/{ct.code}\n\n"
                    "Giải đấu dùng tiền ảo trên Đầu tư giả lập: không phải lợi nhuận thực, không phải khuyến nghị "
                    "mua bán.\n")
            out.append(Mail(to, f"Chúc mừng bạn nhận giải {ct.name}", body, a.user_key))
        return out


def _vn_date(d: date) -> str:
    return f"{d:%d/%m/%Y}"
