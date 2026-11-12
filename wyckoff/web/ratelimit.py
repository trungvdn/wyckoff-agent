"""Giới hạn tần suất trong bộ nhớ cho các route đăng nhập, đăng ký, quên mật khẩu (#34; phần chung còn lại ở #23).

Đếm theo khóa (IP, email...) trong cửa sổ trượt. Mất khi khởi động lại máy chủ, chỉ chạy đúng với một tiến trình.
"""
from __future__ import annotations

import math
import threading
import time
from collections import deque
from typing import Callable


class RateLimiter:
    def __init__(self, now: Callable[[], float] = time.monotonic, max_keys: int = 50_000) -> None:
        self._now = now
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()
        self._max_keys = max_keys

    def hit(self, key: str, limit: int, window: float) -> int:
        """Ghi một lần thử. Trả số giây phải chờ (0: được phép). Lần bị từ chối không được tính."""
        now = self._now()
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and q[0] <= now - window:
                q.popleft()
            if len(q) >= limit:
                return max(1, math.ceil(q[0] + window - now))
            q.append(now)
            if len(self._hits) > self._max_keys:   # chặn bộ nhớ tăng mãi khi bị dò bằng nhiều khóa
                for k in [k for k, v in self._hits.items() if not v or v[-1] <= now - window]:
                    del self._hits[k]
            return 0

    def blocked(self, key: str, limit: int, window: float) -> int:
        """Như `hit` nhưng không ghi thêm: còn bao lâu nữa mới được thử."""
        now = self._now()
        with self._lock:
            q = self._hits.get(key)
            if not q:
                return 0
            while q and q[0] <= now - window:
                q.popleft()
            return max(1, math.ceil(q[0] + window - now)) if len(q) >= limit else 0

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)
