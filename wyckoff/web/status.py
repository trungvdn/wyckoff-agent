"""Trạng thái hệ thống cho `/api/status` (roadmap ra mắt, mục 1.2): công khai, chỉ có nhãn ok hay không.

Không trả địa chỉ máy chủ, tên bảng, thông báo lỗi hay số liệu người dùng. Dùng cho trang trạng thái bên ngoài
(UptimeRobot, Better Stack) và cho runbook sự cố (docs/runbook.md).
"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

from wyckoff.db import Database

STALE_DAYS = 4   # cuối tuần + một ngày lễ vẫn chưa coi là quá hạn; hơn thế là job đồng bộ giá hỏng


def newest_price_file(cache_dir: str | Path) -> datetime | None:
    """Thời điểm sửa gần nhất của file giá trong cache/ (không đọc nội dung)."""
    root = Path(cache_dir)
    if not root.is_dir():
        return None
    times = [p.stat().st_mtime for p in root.glob("*.csv")]
    return datetime.fromtimestamp(max(times)) if times else None


def system_status(db: Database, cache_dir: str | Path, now: datetime) -> dict[str, Any]:
    comps: list[dict[str, Any]] = []
    try:
        with db.connect() as c:
            c.execute("SELECT 1").fetchone()
        comps.append({"key": "database", "label": "Cơ sở dữ liệu", "ok": True})
    except Exception:   # noqa: BLE001 - mọi lỗi kết nối đều là "không ok", chi tiết nằm ở log máy chủ
        comps.append({"key": "database", "label": "Cơ sở dữ liệu", "ok": False})
    newest = newest_price_file(cache_dir)
    fresh = newest is not None and (now - newest).days < STALE_DAYS
    comps.append({"key": "prices", "label": "Dữ liệu giá", "ok": fresh})
    ok_all = all(c["ok"] for c in comps)
    if not comps[0]["ok"]:
        status = "down"
    else:
        status = "ok" if ok_all else "degraded"
    return {"status": status, "checked": now.strftime("%Y-%m-%dT%H:%M:%S"), "components": comps}
