"""Route chuông thông báo (docs/notifications.md#api).

Mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử (#88) cũng gọi được (`TRIAL_PREFIXES`) vì lệnh giả lập của
phiên chơi thử cũng có thông báo. Chỉ trả thông báo của chính người gọi (`for_user`). Đánh dấu đã đọc chỉ ghi vào
database của mình, không ra ngoài, nên không cần `{confirm: true}`.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, Body, HTTPException, Query

from wyckoff.notifications import NotificationNotFound, NotificationStore

UNREAD_MAX_IDS = 10_000


def notification_router(*, store: NotificationStore, current_user: Callable[[], str],
                        on_summary: Callable[[str], None] | None = None) -> APIRouter:
    """`on_summary(user)` chạy trước khi đếm tin chưa đọc: ghi các tin tính lại theo trạng thái (Hành trình)."""
    r = APIRouter()

    def mine() -> NotificationStore:
        return store.for_user(current_user())

    @r.get("/api/notifications/summary")
    def summary() -> dict[str, Any]:
        user = current_user()
        if on_summary is not None:
            on_summary(user)
        return store.for_user(user).summary()

    @r.get("/api/notifications")
    def items(nhom: str | None = Query(None), truoc: int | None = Query(None, ge=1), sau: int | None = Query(None, ge=1),
              limit: int = Query(30, ge=1, le=50), q: str | None = Query(None, max_length=100),
              trang_thai: str | None = Query(None, alias="trang-thai", pattern="^(chua-doc|da-doc)$"),
              sap_xep: str | None = Query(None, alias="sap-xep", pattern="^(moi|cu)$")) -> dict[str, Any]:
        read = None if trang_thai is None else trang_thai == "da-doc"
        try:
            return mine().list(nhom or None, before=truoc, after=sau, limit=limit, query=q, read=read,
                               oldest=sap_xep == "cu")
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    @r.get("/api/notifications/{nid}")
    def detail(nid: int) -> dict[str, Any]:
        try:
            return mine().get(nid).view(detail=True)
        except NotificationNotFound:
            raise HTTPException(404, "Không có thông báo này.") from None

    @r.post("/api/notifications/{nid}/read")
    def read(nid: int) -> dict[str, Any]:
        try:
            return mine().mark_read(nid).view(detail=True)
        except NotificationNotFound:
            raise HTTPException(404, "Không có thông báo này.") from None

    @r.post("/api/notifications/read-all")
    def read_all(body: dict[str, Any] | None = Body(None)) -> dict[str, Any]:
        nhom = (body or {}).get("nhom") or None
        try:
            ids = mine().read_all(nhom)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        return {"updated": len(ids), "ids": ids}

    @r.post("/api/notifications/unread")
    def unread(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
        """Hoàn tác đọc hết: `ids` do `read-all` vừa trả."""
        ids = body.get("ids")
        if (not isinstance(ids, list) or not 0 < len(ids) <= UNREAD_MAX_IDS
                or any(type(x) is not int or not 0 < x < 2**63 for x in ids)):
            raise HTTPException(422, "Danh sách thông báo không hợp lệ.")
        return {"updated": mine().mark_unread(ids)}

    return r
