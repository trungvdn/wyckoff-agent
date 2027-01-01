"""Danh sách migration của mọi phần dữ liệu, để deploy tự động biết bản mới có đổi schema hay không.

`deploy/deploy.sh --block-migrations` chạy `python -m wyckoff.schema_manifest` trong image đang chạy và image sắp
chạy, so hai kết quả: khác nhau thì bản mới có migration, không tự deploy mà chờ deploy tay (docs/release.md#deploy-tự-động).
Migration chỉ chạy một chiều nên quay lại image cũ không đưa schema về như cũ.

Thêm phần dữ liệu mới (một lời gọi `db.migrate("<phần>", ...)`) thì thêm vào `areas()`; test_schema_manifest kiểm tra.
"""
from __future__ import annotations

import json

from wyckoff.db import Migration


def areas() -> dict[str, list[Migration]]:
    """Phần dữ liệu -> các bước migration. Import trong hàm để `python -m` không nạp gì khi chỉ import module."""
    from wyckoff import (admin, alert_channels, arcade, billing, broker, ceremonies, chart_drawings, chart_notes, compass_game, contests, course_progress, cycle_game, duel_rooms, feedback, fill_notices,
                         filter_alerts, financials, foreign_flow, forward_test, legal, llm_usage, macro, notifications, order_drill, partners, portfolio, pulse, reading_plans, realtime, scanner, sealed, share_cards, stage_breadth,
                         symbol_views, theses, ticks, trial, user_settings, watchlist)
    from wyckoff.ltsr import telegram as ltsr_telegram
    from wyckoff.paper import lists as paper_lists
    from wyckoff.paper import store as paper
    from wyckoff.web import auth

    # Bước của portfolio, scanner phụ thuộc chủ dữ liệu nhưng số và tên bước thì không
    return {
        "admin": admin.MIGRATIONS,
        "alert_channels": alert_channels.MIGRATIONS,
        "arcade": arcade.MIGRATIONS,
        "auth": auth.MIGRATIONS,
        "billing": billing.MIGRATIONS,
        "broker": broker.MIGRATIONS,
        "ceremonies": ceremonies.MIGRATIONS,
        "chart_drawings": chart_drawings.MIGRATIONS,
        "chart_notes": chart_notes.MIGRATIONS,
        "compass": compass_game.MIGRATIONS,
        "contests": contests.MIGRATIONS,
        "course": course_progress.MIGRATIONS,
        "cycle": cycle_game.MIGRATIONS,
        "duels": duel_rooms.MIGRATIONS,
        "feedback": feedback.MIGRATIONS,
        "fill_notices": fill_notices.MIGRATIONS,
        "filter_alerts": filter_alerts.MIGRATIONS,
        "financials": financials.MIGRATIONS,
        "foreign_flow": foreign_flow.MIGRATIONS,
        "forward_test": forward_test.MIGRATIONS,
        "legal": legal.MIGRATIONS,
        "llm_usage": llm_usage.MIGRATIONS,
        "ltsr_alerts": ltsr_telegram.MIGRATIONS,
        "macro": macro.MIGRATIONS,
        "notifications": notifications.MIGRATIONS,
        "order": order_drill.MIGRATIONS,
        "paper": paper.MIGRATIONS,
        "paper_lists": paper_lists.MIGRATIONS,
        "referral": partners.MIGRATIONS,
        "portfolio": portfolio.migrations(portfolio.LOCAL_USER),
        "pulse": pulse.MIGRATIONS,
        "reading_plans": reading_plans.MIGRATIONS,
        "realtime": realtime.MIGRATIONS,
        "scanner": scanner.migrations(portfolio.LOCAL_USER),
        "share_cards": share_cards.MIGRATIONS,
        "stage_breadth": stage_breadth.MIGRATIONS,
        "symbol_views": symbol_views.MIGRATIONS,
        "theses": theses.MIGRATIONS,
        "ticks": ticks.MIGRATIONS,
        "trial": trial.MIGRATIONS,
        "user_secrets": sealed.MIGRATIONS,
        "user_settings": user_settings.MIGRATIONS,
        "watchlist": watchlist.MIGRATIONS,
    }


def manifest() -> dict[str, list[int]]:
    """Phần dữ liệu -> số thứ tự các bước, đã sắp xếp."""
    return {area: sorted(step.version for step in steps) for area, steps in sorted(areas().items())}


def main() -> None:
    print(json.dumps(manifest(), sort_keys=True, separators=(",", ":")))


if __name__ == "__main__":
    main()
