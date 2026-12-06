"""Route Giấy chứng nhận đầu tư (#104, `wyckoff/certificates.py`, docs/certificates.md#api).

- `GET /api/certificates`: ba cấp, tiêu chí, trạng thái bài thi, chứng nhận đã cấp. `?xem-truoc=ready|issued` chỉ cho
  admin khi bật `WYCKOFF_CERT_DEV=1` (nút [Test] Mở khóa toàn bộ), không ghi gì.
- `POST /api/certificates/{cấp}/exam`: bắt đầu hoặc mở lại lượt thi; `{preview: true}` chỉ admin khi bật cờ trên.
- `GET /api/certificates/exams/{id}`: đề của lượt đang làm (không có đáp án).
- `POST /api/certificates/exams/{id}/submit`: nộp bài, chấm ở server, đạt thì cấp chứng nhận.
- `PATCH /api/certificates/{cấp}`: họ tên in trên bằng, có hiện họ tên ở trang xác minh hay không.
- `GET /api/share/cert/{mã}`: trang xác minh công khai (tiền tố `/api/share/` không cần đăng nhập).

Mọi route trừ trang xác minh chỉ đọc, ghi dữ liệu của người gọi (`for_user`), không ra ngoài nên không cần
`{confirm: true}`. Phiên chơi thử (#88) không gọi được (middleware trả 401 `trial_limited`).
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from wyckoff.certificates import CertConflict, CertError, CertificateStore, CertNotFound, verify
from wyckoff.db import Database


class StartBody(BaseModel):
    preview: bool = False


class SubmitBody(BaseModel):
    answers: list[int | None] = Field(max_length=100)


class UpdateBody(BaseModel):
    print_name: str | None = Field(default=None, max_length=80)
    show_name: bool | None = None


def certificate_router(*, store: CertificateStore, db: Database, current_user: Callable[[], str],
                       can_preview: Callable[[str], bool],
                       throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    def guard(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        try:
            return fn()
        except CertError as exc:
            raise HTTPException(422, str(exc)) from None
        except CertConflict as exc:
            raise HTTPException(409, str(exc)) from None
        except CertNotFound as exc:
            raise HTTPException(404, str(exc)) from None

    @r.get("/api/certificates")
    def certificates(preview: str | None = Query(default=None, alias="xem-truoc")) -> dict[str, Any]:
        user = current_user()
        if preview is not None and not can_preview(user):
            raise HTTPException(403, "Chế độ xem trước chỉ dành cho admin trên máy bật WYCKOFF_CERT_DEV.")
        out = store.for_user(user).view(preview)
        return {**out, "can_preview": can_preview(user)}

    @r.post("/api/certificates/{level}/exam")
    def start_exam(level: int, body: StartBody | None = None) -> dict[str, Any]:
        user = current_user()
        preview = bool(body and body.preview)
        if preview and not can_preview(user):
            raise HTTPException(403, "Thi thử ở chế độ xem trước chỉ dành cho admin trên máy bật WYCKOFF_CERT_DEV.")
        if throttle:
            throttle(f"cert-exam:{user}", 20, 3600, "Bắt đầu thi quá nhiều lần, thử lại sau.")
        return guard(lambda: store.for_user(user).start_exam(level, preview=preview))

    @r.get("/api/certificates/exams/{attempt_id}")
    def exam(attempt_id: int) -> dict[str, Any]:
        return guard(lambda: store.for_user(current_user()).exam_result(attempt_id))

    @r.post("/api/certificates/exams/{attempt_id}/submit")
    def submit(attempt_id: int, body: SubmitBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"cert-submit:{user}", 30, 3600, "Nộp bài quá nhiều lần, thử lại sau.")
        return guard(lambda: store.for_user(user).submit_exam(attempt_id, body.answers))

    @r.patch("/api/certificates/{level}")
    def update(level: int, body: UpdateBody) -> dict[str, Any]:
        return guard(lambda: store.for_user(current_user()).update(level, print_name=body.print_name,
                                                                   show_name=body.show_name))

    # Công khai: chỉ cấp, ngày cấp, chỉ số trên bằng; họ tên khi người nhận tự bật. Không trả tài khoản người nhận.
    @r.get("/api/share/cert/{code}")
    def verify_certificate(code: str) -> dict[str, Any]:
        found = verify(db, code)
        if not found:
            raise HTTPException(404, "Không tìm thấy chứng nhận với mã này.")
        return found

    return r
