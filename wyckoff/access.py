"""Phân quyền theo gói (roadmap #36, docs/subscription.md#phân-quyền).

Mỗi gói thuộc một hạng (`tier` trong `config/plans.yaml`). Hạng quy định:
- hạn mức hỏi Agent mỗi ngày, mỗi tháng (#41);
- tính năng mở: `portfolio` (danh mục, quy tắc bán, cảnh báo), `screener` (lọc cổ phiếu, bộ lọc), `exercises`
  (bài tập đánh dấu sự kiện), `broker` (kết nối DNSE chỉ đọc, #19);
- các chương khóa học được đọc (`course_chapters`: danh sách số chương, hoặc `all`);
- số mã tối đa: `portfolio_max` (Nắm giữ), `watchlist_max` (Theo dõi, #43); không ghi là không giới hạn;
- số mã khác nhau xem phân tích Wyckoff mỗi ngày (`analysis_max`, wyckoff/symbol_views.py); không ghi là không giới hạn.

Không có gói còn hạn thì dùng hạng `free`. Admin (trong `.env`, `role = admin`) và máy chủ chưa bật đăng nhập luôn
dùng được mọi phần. Hết hạn không xóa dữ liệu: gia hạn là dùng lại được ngay.

API chặn theo đường dẫn (`requirement`) trong middleware, trả 403 `{detail, code: "plan_required", feature}`.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import yaml

from wyckoff.billing import DEFAULT_PLANS_PATH, BillingStore, Plan
from wyckoff.llm_usage import AskQuota

FREE = "free"
ADMIN = "admin"
PAID = "paid"   # hạng mặc định của gói không ghi `tier`
PLAN_REQUIRED = "plan_required"
FEATURES = {
    "portfolio": "Danh mục, quy tắc bán và cảnh báo",
    "screener": "Lọc cổ phiếu",
    "exercises": "Bài tập đánh dấu sự kiện",
    "broker": "Kết nối DNSE",
    # Kế hoạch của bạn ở trang Phương pháp Wyckoff và bước 3 tới 6 của popup Phân tích nhanh; chặn trong route
    "wyckoff_reading": "Kế hoạch theo từng mã, mẫu hình LTSR và phân tích nhanh Wyckoff đầy đủ",
}
COURSE = "course"   # yêu cầu đọc một chương khóa học; không khai báo trong `features`
FREE_COURSES = frozenset({"nhap-mon", "co-ban"})   # khóa mở cho mọi tài khoản, không tính theo chương của gói


class AccessConfigError(ValueError):
    """`tiers` hoặc `tier` của gói trong plans.yaml sai: máy chủ không khởi động."""


@dataclass(frozen=True)
class Tier:
    id: str
    name: str
    ask_quota: AskQuota | None          # None: không giới hạn
    features: frozenset[str]
    chapters: frozenset[int] | None     # None: mọi chương
    portfolio_max: int | None = None    # số mã Nắm giữ tối đa; None: không giới hạn
    watchlist_max: int | None = None    # số mã Theo dõi tối đa (#43); None: không giới hạn
    analysis_max: int | None = None     # số mã xem phân tích mỗi ngày (giờ VN); None: không giới hạn

    def limit(self, kind: str) -> int | None:
        return self.portfolio_max if kind == "portfolio" else self.watchlist_max

    def allows(self, feature: str, chapter: int | None = None) -> bool:
        if feature == COURSE:
            return self.chapters is None or chapter in self.chapters
        return feature in self.features


ADMIN_TIER = Tier(ADMIN, "Admin", None, frozenset(FEATURES), None)
DEFAULT_TIERS = {
    FREE: Tier(FREE, "Miễn phí", AskQuota(5, 50), frozenset({"portfolio"}), frozenset({1}), 1, 10),
    PAID: Tier(PAID, "Đầy đủ", AskQuota(50, 1000), frozenset(FEATURES), None, None, 100),
}


def _tier(tid: str, item: Any) -> Tier:
    if not isinstance(item, dict):
        raise AccessConfigError(f"tiers.{tid} trong plans.yaml phải là một mục có name, ask_quota, features, course_chapters.")
    try:
        quota = item.get("ask_quota") or {}
        ask = AskQuota(int(quota["per_day"]), int(quota["per_month"]))
    except (KeyError, TypeError, ValueError) as exc:
        raise AccessConfigError(f"tiers.{tid}.ask_quota cần per_day và per_month là số nguyên") from exc
    if ask.per_day < 0 or ask.per_month < 0:
        raise AccessConfigError(f"tiers.{tid}.ask_quota: hạn mức không được âm.")
    features = item.get("features") or []
    unknown = [f for f in features if f not in FEATURES]
    if not isinstance(features, list) or unknown:
        raise AccessConfigError(f"tiers.{tid}.features chỉ nhận {', '.join(FEATURES)}; sai: {unknown or features!r}")
    raw_ch = item.get("course_chapters", "all")
    if raw_ch == "all":
        chapters = None
    else:
        try:
            chapters = frozenset(int(n) for n in (raw_ch or []))
        except (TypeError, ValueError) as exc:
            raise AccessConfigError(f"tiers.{tid}.course_chapters là `all` hoặc danh sách số chương") from exc
    limits = []
    for key in ("portfolio_max", "watchlist_max", "analysis_max"):
        raw = item.get(key)
        if raw is not None and (isinstance(raw, bool) or not isinstance(raw, int) or raw < 0):
            raise AccessConfigError(f"tiers.{tid}.{key} là số nguyên không âm (bỏ trống: không giới hạn).")
        limits.append(raw)
    return Tier(tid, str(item.get("name") or tid), ask, frozenset(features), chapters, *limits)


def load_tiers(path: str | Path | None = None) -> dict[str, Tier]:
    """Đọc mục `tiers` của plans.yaml (thiếu thì dùng `DEFAULT_TIERS`); bắt buộc có hạng `free`."""
    raw = yaml.safe_load(Path(path or DEFAULT_PLANS_PATH).read_text(encoding="utf-8")) or {}
    section = raw.get("tiers")
    if not section:
        return dict(DEFAULT_TIERS)
    if not isinstance(section, dict):
        raise AccessConfigError("tiers trong plans.yaml phải là các mục theo tên hạng.")
    tiers = {str(k): _tier(str(k), v) for k, v in section.items()}
    if FREE not in tiers:
        raise AccessConfigError("tiers trong plans.yaml thiếu hạng `free` (dùng khi không có gói).")
    if ADMIN in tiers:
        raise AccessConfigError("`admin` là hạng dành riêng, không khai báo trong tiers.")
    return tiers


def check_plans(plans: list[Plan], tiers: dict[str, Tier]) -> None:
    for p in plans:
        if p.tier not in tiers or p.tier == FREE:
            raise AccessConfigError(f"Gói {p.id!r} có tier {p.tier!r} không có trong tiers (hoặc là free).")


# Đường dẫn API -> yêu cầu. Bài học có mã `<chương>-<số>` ("5-24", "5-p2").
_LESSON = re.compile(r"^/api/courses/([^/]+)/(\d+)-[^/]+(/.*)?$")
_CHAPTER = re.compile(r"^/api/courses/([^/]+)/chapters/(\d+)(/.*)?$")
_EXERCISES = re.compile(r"^/api/courses/[^/]+/exercises(/.*)?$")
_PREFIXES = (("/api/portfolio", "portfolio"), ("/api/rules", "portfolio"), ("/api/rule-sets", "portfolio"), ("/api/alerts", "portfolio"),
             ("/api/scan", "screener"), ("/api/filters", "screener"), ("/api/broker", "broker"))


# Kênh nhận thông báo (liên kết Telegram, bật email, công tắc) mở cho mọi tài khoản: tin Đầu tư giả lập, Giả lập mua
# bán không cần Danh mục. Xem trước và gửi tay tin Nắm giữ (/api/alerts/preview, /send) vẫn cần `portfolio`.
_OPEN_ALERT_PATHS = ("/api/alerts/settings", "/api/alerts/telegram")


def requirement(path: str) -> tuple[str, int | None] | None:
    """Tính năng (và số chương) mà đường dẫn API cần; None nếu ai đăng nhập cũng dùng được."""
    if any(path == p or path.startswith(p + "/") for p in _OPEN_ALERT_PATHS):
        return None
    for prefix, feature in _PREFIXES:
        if path == prefix or path.startswith(prefix + "/"):
            return feature, None
    if _EXERCISES.match(path):
        return "exercises", None
    m = _CHAPTER.match(path) or _LESSON.match(path)
    if m:
        return None if m.group(1) in FREE_COURSES else (COURSE, int(m.group(2)))
    return None


class AccessPolicy:
    """Hạng của từng người dùng theo gói còn hạn. `all_plans` gồm cả gói đã tắt để người mua trước đó giữ đúng hạng."""

    def __init__(self, tiers: dict[str, Tier], all_plans: list[Plan], billing: BillingStore,
                 is_admin: Callable[[str], bool]) -> None:
        check_plans(all_plans, tiers)
        self.tiers = tiers
        self.plans = {p.id: p for p in all_plans}
        self.billing = billing
        self.is_admin = is_admin

    def tier(self, user: str) -> Tier:
        if self.is_admin(user):
            return ADMIN_TIER
        sub = self.billing.subscription(user)
        if sub["status"] not in ("active", "expiring"):
            return self.tiers[FREE]
        plan = self.plans.get(sub["plan_id"] or "")
        # Gói đã xóa khỏi plans.yaml: coi như hạng của gói thường (`paid`), không lấy mất quyền người đã trả tiền
        return self.tiers.get(plan.tier if plan else PAID) or self.tiers[FREE]

    def allows(self, user: str, feature: str, chapter: int | None = None) -> bool:
        return self.tier(user).allows(feature, chapter)

    def unlocking_plans(self, feature: str, chapter: int | None = None, enabled: list[Plan] | None = None) -> list[Plan]:
        """Các gói (đang bán) mở được yêu cầu này, để thông báo ghi đúng tên gói."""
        return [p for p in (enabled if enabled is not None else self.plans.values())
                if p.tier in self.tiers and self.tiers[p.tier].allows(feature, chapter)]

    def message(self, feature: str, chapter: int | None, enabled: list[Plan] | None = None) -> str:
        what = f"Chương {chapter} của khóa học" if feature == COURSE else FEATURES.get(feature, feature)
        pool = list(enabled if enabled is not None else self.plans.values())
        names = [p.name for p in self.unlocking_plans(feature, chapter, pool)]
        if not names:   # không gói nào đang bán mở được (Kết nối DNSE tạm chỉ admin, #19): không gợi ý mua gói
            return f"{what} tạm thời chỉ dành cho admin."
        if len(names) == len(pool):   # gói nào cũng mở được: không cần kể tên
            return f"{what} cần một gói dịch vụ."
        return f"{what} cần {names[0] if len(names) == 1 else ', '.join(names[:-1]) + ' hoặc ' + names[-1]}."

    def limit_message(self, kind: str, user: str, enabled: list[Plan] | None = None) -> str:
        """Đã đủ số mã của hạng hiện tại: ghi giới hạn và các gói cho thêm mã."""
        t = self.tier(user)
        n = t.limit(kind) or 0
        what = "Nắm giữ" if kind == "portfolio" else "Theo dõi"
        pool = list(enabled if enabled is not None else self.plans.values())
        more = [p.name for p in pool if p.tier in self.tiers
                and (self.tiers[p.tier].limit(kind) is None or self.tiers[p.tier].limit(kind) > n)]
        base = f"{'Bản miễn phí' if t.id == FREE else 'Gói hiện tại'} cho tối đa {n} mã ở {what}."
        if not more:
            return base
        return base + f" {more[0] if len(more) == 1 else ', '.join(more[:-1]) + ' hoặc ' + more[-1]} cho thêm mã."

    def view_limit_message(self, user: str, viewed: list[str], enabled: list[Plan] | None = None) -> str:
        """Đã xem đủ số mã phân tích trong ngày (`analysis_max`): ghi các mã đã xem và các gói không giới hạn hơn."""
        t = self.tier(user)
        n = t.analysis_max or 0
        pool = list(enabled if enabled is not None else self.plans.values())
        more = [p.name for p in pool if p.tier in self.tiers
                and (self.tiers[p.tier].analysis_max is None or self.tiers[p.tier].analysis_max > n)]
        who = "Bản miễn phí" if t.id == FREE else "Gói hiện tại"
        base = f"{who} xem phân tích Wyckoff tối đa {n} mã mỗi ngày (hôm nay: {', '.join(viewed)})."
        if not more:
            return base
        return base + f" {more[0] if len(more) == 1 else ', '.join(more[:-1]) + ' hoặc ' + more[-1]} cho xem thêm mã."

    def view(self, user: str) -> dict[str, Any]:
        """Cho giao diện: hạng hiện tại, tính năng mở, chương được đọc (`null`: mọi chương)."""
        t = self.tier(user)
        return {"tier": t.id, "tier_name": t.name, "features": {f: f in t.features for f in FEATURES},
                "course_chapters": None if t.chapters is None else sorted(t.chapters),
                "portfolio_max": t.portfolio_max, "watchlist_max": t.watchlist_max, "analysis_max": t.analysis_max}
