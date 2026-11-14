"""Che khóa bí mật trong log (roadmap #21, bước 1; docs/deploy.md#khóa-bí-mật).

Lớp bảo vệ thứ hai: code vẫn không được đưa khóa vào log. Bộ lọc này bắt các chỗ lọt ngoài ý muốn,
ví dụ thông báo lỗi của thư viện có chuỗi kết nối, hay traceback có giá trị biến môi trường.

`install()` thay record factory của `logging`, nên áp dụng cho mọi logger (cả uvicorn, thư viện ngoài)
bất kể handler nào. Che ba loại:

- giá trị của biến môi trường có tên chứa KEY, TOKEN, PASSWORD, SECRET (từ 8 ký tự trở lên);
- mật khẩu trong URL dạng `scheme://user:mật-khẩu@host`;
- khóa Anthropic `sk-ant-...` và token bot Telegram trong đường dẫn `/bot<token>/`.
"""
from __future__ import annotations

import logging
import os
import re
from collections.abc import Callable, Iterable, Mapping

MASK = "***"
MIN_SECRET_LEN = 8
SECRET_NAME = re.compile(r"KEY|TOKEN|PASSWORD|SECRET")

_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(\b[a-z][a-z0-9+.-]*://[^:/@\s]+:)[^@\s/]+@", re.IGNORECASE), rf"\1{MASK}@"),
    (re.compile(r"sk-ant-[A-Za-z0-9_-]{8,}"), f"sk-ant-{MASK}"),
    (re.compile(r"(/bot)\d{5,}:[A-Za-z0-9_-]{20,}"), rf"\1{MASK}"),
)

_original_factory: Callable[..., logging.LogRecord] | None = None
_secrets: tuple[str, ...] = ()


def secret_values(environ: Mapping[str, str] | None = None) -> tuple[str, ...]:
    """Giá trị các biến môi trường có tên giống khóa bí mật, dài trước để che trọn chuỗi."""
    env = os.environ if environ is None else environ
    values = {v for k, v in env.items() if SECRET_NAME.search(k.upper()) and len(v.strip()) >= MIN_SECRET_LEN}
    return tuple(sorted(values, key=len, reverse=True))


def redact(text: str, secrets: Iterable[str] = ()) -> str:
    for value in secrets:
        if value in text:
            text = text.replace(value, MASK)
    for pattern, repl in _PATTERNS:
        text = pattern.sub(repl, text)
    return text


def _make_record(*args: object, **kwargs: object) -> logging.LogRecord:
    assert _original_factory is not None
    record = _original_factory(*args, **kwargs)
    try:
        message = record.getMessage()
    except Exception:   # tham số không khớp định dạng: để logging tự báo lỗi như bình thường
        return record
    clean = redact(message, _secrets)
    if clean != message:
        record.msg, record.args = clean, None
    if record.exc_info:
        # Formatter dùng exc_text có sẵn thay vì tự dựng lại traceback
        text = logging.Formatter().formatException(record.exc_info)
        record.exc_text = redact(text, _secrets)
    if record.stack_info:
        record.stack_info = redact(record.stack_info, _secrets)
    return record


def install(environ: Mapping[str, str] | None = None) -> None:
    """Bật bộ lọc cho cả tiến trình. Gọi lại thì chỉ đọc lại danh sách khóa từ môi trường."""
    global _original_factory, _secrets
    _secrets = secret_values(environ)
    if _original_factory is None:
        _original_factory = logging.getLogRecordFactory()
        logging.setLogRecordFactory(_make_record)


def uninstall() -> None:
    """Trả record factory về như trước `install()` (dùng trong test)."""
    global _original_factory, _secrets
    if _original_factory is not None:
        logging.setLogRecordFactory(_original_factory)
    _original_factory, _secrets = None, ()
