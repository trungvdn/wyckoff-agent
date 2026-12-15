"""Lớp gọi LLM. Mặc định Claude qua Anthropic API, đầu ra JSON theo schema (structured outputs).

Lưu ý: Claude Sonnet 5.5 / Opus 5.5 không hỗ trợ ép tool bằng `tool_choice` (trả lỗi 400),
nên dùng `output_config.format = json_schema` và đọc JSON từ khối text.
API key lấy từ biến môi trường ANTHROPIC_API_KEY, không ghi trong code/config.
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any, Protocol

DEFAULT_MODEL = "claude-sonnet-5-5"


class LLMError(RuntimeError):
    pass


@dataclass
class Usage:
    """Token đã tính tiền, cộng dồn qua các lần gọi (kể cả lần bị validate.py loại). Roadmap #41."""
    calls: int = 0                 # số lần API trả lời (bị tính tiền); lỗi mạng hay lỗi API không tính
    input_tokens: int = 0
    output_tokens: int = 0
    cache_write_tokens: int = 0    # usage.cache_creation_input_tokens
    cache_read_tokens: int = 0     # usage.cache_read_input_tokens

    def add(self, input_tokens: int = 0, output_tokens: int = 0, cache_write_tokens: int = 0,
            cache_read_tokens: int = 0) -> None:
        self.calls += 1
        self.input_tokens += int(input_tokens or 0)
        self.output_tokens += int(output_tokens or 0)
        self.cache_write_tokens += int(cache_write_tokens or 0)
        self.cache_read_tokens += int(cache_read_tokens or 0)


class LLMClient(Protocol):
    model: str

    def complete_json(self, system: str, user: str, schema: dict[str, Any], usage: Usage | None = None,
                      cached_prefix: str | None = None) -> str:
        """Trả về chuỗi JSON (chưa parse). Có `usage` thì cộng token của lần gọi này vào đó.

        `cached_prefix`: phần đầu tin nhắn người dùng, đứng trước `user`, ít đổi giữa các lần gọi (payload của hỏi đáp,
        #8). Client thật đánh dấu để dùng prompt caching; nội dung gửi đi vẫn là `cached_prefix + user`."""
        ...


def _content(user: str, cached_prefix: str | None) -> str | list[dict[str, Any]]:
    """Có `cached_prefix` thì tách thành hai khối, khối đầu gắn `cache_control` (cache 5 phút, tính phí ghi cache
    1,25 × giá vào, đọc lại 0,1 ×). Prefix ngắn hơn ngưỡng tối thiểu của model thì API bỏ qua, không báo lỗi."""
    if not cached_prefix:
        return user
    return [{"type": "text", "text": cached_prefix, "cache_control": {"type": "ephemeral"}},
            {"type": "text", "text": user}]


class AnthropicClient:
    def __init__(self, model: str = DEFAULT_MODEL, max_tokens: int = 4000, api_key: str | None = None,
                 timeout: float = 120.0) -> None:
        try:
            import anthropic
        except ImportError as exc:  # pragma: no cover - phụ thuộc môi trường
            raise LLMError("Chưa cài thư viện anthropic: pip install anthropic") from exc
        key = api_key or os.environ.get("ANTHROPIC_API_KEY")
        if not key:
            raise LLMError("Thiếu biến môi trường ANTHROPIC_API_KEY")
        self._client = anthropic.Anthropic(api_key=key, timeout=timeout)
        self.model = model
        self.max_tokens = max_tokens

    def complete_json(self, system: str, user: str, schema: dict[str, Any], usage: Usage | None = None,
                      cached_prefix: str | None = None) -> str:
        try:
            resp = self._client.messages.create(
                model=self.model,
                max_tokens=self.max_tokens,
                system=system,
                messages=[{"role": "user", "content": _content(user, cached_prefix)}],
                output_config={"format": {"type": "json_schema", "schema": schema}},
            )
        except Exception as exc:  # noqa: BLE001 - gói mọi lỗi API thành LLMError
            raise LLMError(f"Lỗi gọi API: {type(exc).__name__}: {exc}") from exc
        if usage is not None:   # ghi trước khi kiểm tra: câu trả lời bị cắt vẫn bị tính tiền
            u = getattr(resp, "usage", None)
            usage.add(getattr(u, "input_tokens", 0), getattr(u, "output_tokens", 0),
                      getattr(u, "cache_creation_input_tokens", 0), getattr(u, "cache_read_input_tokens", 0))
        if getattr(resp, "stop_reason", None) == "max_tokens":
            raise LLMError("Câu trả lời bị cắt (max_tokens)")
        text = "".join(b.text for b in resp.content if getattr(b, "type", None) == "text")
        if not text:
            raise LLMError("Câu trả lời không có khối text")
        return text


GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite"   # 3 giây một lần ở thử nghiệm 28/11/2026; gemini-2.5-flash đã ngừng cho khóa mới
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# Gemini từ chối một số vùng ("User location is not supported", gặp ở VM eastasia): đặt WYCKOFF_GEMINI_BASE_URL tới
# điểm trung chuyển đặt ở vùng được hỗ trợ (docs/macro.md#gemini-theo-vùng); mặc định gọi thẳng Google
GEMINI_BASE_URL_ENV = "WYCKOFF_GEMINI_BASE_URL"
GEMINI_DEFAULT_BASE = "https://generativelanguage.googleapis.com"


def gemini_url(model: str) -> str:
    base = (os.environ.get(GEMINI_BASE_URL_ENV) or GEMINI_DEFAULT_BASE).rstrip("/")
    return f"{base}/v1beta/models/{model}:generateContent"



class GeminiClient:
    """Gemini qua REST (không cần thêm thư viện), đầu ra JSON theo schema (`responseJsonSchema`).

    Dùng cho việc nền cần rẻ (Tóm tắt kỳ này của trang Vĩ mô). Khóa lấy từ `WYCKOFF_GEMINI_API_KEY` (cùng biến với
    `scripts/tts_gemini.py` của repo paper2pro-studio), gửi trong header, không đưa vào URL hay log. Token suy nghĩ của model tính như
    token ra (đúng cách Google tính tiền)."""

    def __init__(self, model: str = GEMINI_DEFAULT_MODEL, max_tokens: int = 8000, api_key: str | None = None,
                 timeout: float = 120.0, retries: int = 3, retry_wait: float = 10.0) -> None:
        key = api_key or os.environ.get("WYCKOFF_GEMINI_API_KEY")
        if not key:
            raise LLMError("Thiếu biến môi trường WYCKOFF_GEMINI_API_KEY")
        self._key = key
        self.model = model
        self.max_tokens = max_tokens
        self.timeout = timeout
        self.retries = retries
        self.retry_wait = retry_wait

    def complete_json(self, system: str, user: str, schema: dict[str, Any], usage: Usage | None = None,
                      cached_prefix: str | None = None) -> str:
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": (cached_prefix or "") + user}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseJsonSchema": schema,
                                 "maxOutputTokens": self.max_tokens},
        }
        req = urllib.request.Request(
            gemini_url(self.model), data=json.dumps(body).encode("utf-8"), method="POST",
            headers={"Content-Type": "application/json", "x-goog-api-key": self._key})
        resp = None
        for attempt in range(self.retries + 1):
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:   # noqa: S310 - URL cố định của Google
                    resp = json.loads(r.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as exc:
                detail = exc.read().decode("utf-8", "replace")[:300]
                if exc.code in (500, 503) and attempt < self.retries:   # quá tải tạm thời: đợi rồi thử lại (429 hết quota: thử lại vô ích)
                    time.sleep(self.retry_wait)
                    continue
                raise LLMError(f"Lỗi gọi Gemini API: HTTP {exc.code} {detail}") from exc
            except Exception as exc:  # noqa: BLE001 - gói mọi lỗi mạng, JSON thành LLMError
                raise LLMError(f"Lỗi gọi Gemini API: {type(exc).__name__}: {exc}") from exc
        if usage is not None:   # ghi trước khi kiểm tra: câu trả lời bị cắt vẫn bị tính tiền
            u = resp.get("usageMetadata") or {}
            usage.add(u.get("promptTokenCount", 0), (u.get("candidatesTokenCount") or 0) + (u.get("thoughtsTokenCount") or 0),
                      0, u.get("cachedContentTokenCount", 0))
        cands = resp.get("candidates") or []
        if not cands:
            raise LLMError("Gemini không trả câu trả lời" + (f" ({resp['promptFeedback']})" if resp.get("promptFeedback") else ""))
        if cands[0].get("finishReason") == "MAX_TOKENS":
            raise LLMError("Câu trả lời bị cắt (max_tokens)")
        text = "".join(p.get("text", "") for p in (cands[0].get("content") or {}).get("parts", []) if not p.get("thought"))
        if not text:
            raise LLMError("Câu trả lời không có khối text")
        return text


class FakeClient:
    """Client giả cho test: trả lần lượt các chuỗi trong `responses` (Exception thì raise).

    Mỗi câu trả lời (không phải Exception) tính `tokens` = (vào, ra) vào `usage`.
    """

    def __init__(self, responses: list[str | Exception], model: str = "fake-model",
                 tokens: tuple[int, int] = (1000, 200)) -> None:
        self.responses = list(responses)
        self.model = model
        self.tokens = tokens
        self.calls: list[dict[str, Any]] = []

    def complete_json(self, system: str, user: str, schema: dict[str, Any], usage: Usage | None = None,
                      cached_prefix: str | None = None) -> str:
        self.calls.append({"system": system, "user": user, "schema": schema, "cached_prefix": cached_prefix})
        if not self.responses:
            raise LLMError("FakeClient hết câu trả lời")
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        if usage is not None:
            usage.add(*self.tokens)
        return r
