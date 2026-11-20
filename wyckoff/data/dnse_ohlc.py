"""Nến ngày từ DNSE Open API (roadmap #46, docs/data-source.md#nguồn-dnse-trực-tiếp).

Gọi thẳng `GET /price/ohlc` của DNSE, endpoint mà nguồn `dnse` của vnstock cũng gọi, nhưng không qua lõi đóng của
vnstock. Ký HMAC bằng `wyckoff.dnse.sign` như các phần DNSE khác (#19, #70).

- **Khóa:** `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET`, cùng khóa market data với nến realtime (#70). DNSE
  chỉ cấp một khóa production tại một thời điểm nên đổi khóa chỉ sửa một chỗ. Đọc biến môi trường trước, rồi `.env`
  ở gốc repo. Không ghi khóa ra log hay thông báo lỗi.
- **Dữ liệu (đo ngày 20/11/2026):** giá đã điều chỉnh, nghìn đồng, khớp `cache/` từ 08/2023; khối lượng cổ phiếu tính
  bằng cổ phiếu. Một lần gọi trả trọn lịch sử (cổ phiếu từ 2012, VNINDEX từ 2010). Chỉ số phải gửi `type=INDEX`.
  VNINDEX thiếu 33 phiên cũ (gần nhất 12/08/2024), nên cache chỉ số không tải lại toàn bộ từ đây.
- **Chỉ GET.** Không có hàm gửi lệnh hay gọi `/registration/*`.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.parse
import uuid
from datetime import datetime, time
from pathlib import Path
from typing import Any, Mapping
from zoneinfo import ZoneInfo

import pandas as pd

from wyckoff.data.fetcher import OHLCV_COLUMNS, OHLCVSource, RateLimitError
from wyckoff.dnse import DEFAULT_BASE_URL, Transport, rfc2822_now, sign, urllib_transport

logger = logging.getLogger(__name__)

PATH = "/price/ohlc"
TZ = ZoneInfo("Asia/Ho_Chi_Minh")
KEY_ENV = "WYCKOFF_DNSE_MD_API_KEY"
SECRET_ENV = "WYCKOFF_DNSE_MD_API_SECRET"
BASE_ENV = "WYCKOFF_DNSE_MD_BASE_URL"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
MAX_PAGES = 20          # phòng khi DNSE chia trang bằng `nextTime`; trọn lịch sử hiện chỉ cần một trang
KEY_HINT = f"đặt {KEY_ENV} và {SECRET_ENV} trong .env (khóa market data production của DNSE)"


class DnseDataError(RuntimeError):
    """Lỗi từ DNSE. `kind` theo quy ước của `fetch_with_fallback`: credential, auth thì bỏ qua nguồn này."""

    def __init__(self, message: str, kind: str = "source") -> None:
        super().__init__(message)
        self.kind = kind


def _env_file(path: Path) -> dict[str, str]:
    if not path.is_file():
        return {}
    out: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            out[key.strip()] = value.strip().strip("'\"")
    return out


def dnse_keys(environ: Mapping[str, str] | None = None, env_file: Path | None = None) -> tuple[str, str, str]:
    """(key, secret, base_url): biến môi trường thắng `.env`. Thiếu khóa thì `DnseDataError(kind="credential")`."""
    values = {**_env_file(env_file or ENV_FILE), **(os.environ if environ is None else environ)}
    key, secret = values.get(KEY_ENV, "").strip(), values.get(SECRET_ENV, "").strip()
    if not key or not secret:
        raise DnseDataError(f"Chưa có khóa DNSE: {KEY_HINT}", kind="credential")
    return key, secret, (values.get(BASE_ENV, "").strip() or DEFAULT_BASE_URL).rstrip("/")


def _day_bound(day: str, end: bool) -> int:
    d = pd.Timestamp(day).date()
    return int(datetime.combine(d, time(23, 59, 59) if end else time(0, 0), TZ).timestamp())


def parse_ohlc(data: Any) -> pd.DataFrame:
    """`{t, o, h, l, c, v}` (t là giây Unix) -> DataFrame cột `time` (ngày giờ Việt Nam) + OHLCV, như vnstock trả."""
    if not isinstance(data, dict) or not data.get("t"):
        return pd.DataFrame(columns=["time", *OHLCV_COLUMNS])
    n = len(data["t"])
    if any(len(data.get(k) or []) != n for k in "ohlcv"):
        raise DnseDataError("DNSE trả nến thiếu cột hoặc lệch độ dài")
    days = pd.to_datetime(data["t"], unit="s", utc=True).tz_convert(TZ).tz_localize(None).normalize()
    return pd.DataFrame({"time": days, "open": data["o"], "high": data["h"], "low": data["l"],
                         "close": data["c"], "volume": data["v"]})


def _message(body: bytes) -> str:
    try:
        data = json.loads(body or b"null")
    except ValueError:
        return ""
    return str(data.get("message") or data.get("code") or "") if isinstance(data, dict) else ""


def dnse_ohlcv(kind: str = "STOCK", *, environ: Mapping[str, str] | None = None, env_file: Path | None = None,
               transport: Transport | None = None) -> OHLCVSource:
    """Nguồn nến ngày (`kind` STOCK hoặc INDEX). Khóa đọc lúc gọi để thiếu khóa thành lỗi của lần tải, có thể dự phòng."""
    send = transport or urllib_transport

    def _fetch(symbol: str, start: str, end: str) -> pd.DataFrame:
        key, secret, base = dnse_keys(environ, env_file)
        to = _day_bound(end, end=True)
        query: dict[str, Any] = {"symbol": symbol.upper(), "resolution": "1D", "type": kind,
                                 "from": _day_bound(start, end=False), "to": to}
        parts: list[pd.DataFrame] = []
        for _ in range(MAX_PAGES):
            headers = sign("GET", PATH, key, secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
            status, body = send(f"{base}{PATH}?{urllib.parse.urlencode(query)}", headers)
            if status in (401, 403):
                raise DnseDataError(f"DNSE từ chối khóa ({status}): {_message(body) or 'sai hoặc hết hạn'}; {KEY_HINT}",
                                    kind="auth")
            if status == 429:
                raise RateLimitError(f"DNSE giới hạn lượt gọi (429) khi tải {symbol}")
            if status == 400 and "symbol" in _message(body).lower():
                raise DnseDataError(f"DNSE không có mã {symbol} ({kind})", kind="unsupported")
            if status != 200:
                raise DnseDataError(f"DNSE trả {status} khi tải {symbol}: {_message(body)}")
            data = json.loads(body or b"null")
            parts.append(parse_ohlc(data))
            nxt = int((data or {}).get("nextTime") or 0) if isinstance(data, dict) else 0
            if nxt <= 0 or nxt <= query["from"] or nxt > to:
                break
            query["from"] = nxt
        frame = pd.concat(parts, ignore_index=True) if parts else parse_ohlc(None)
        return frame.drop_duplicates("time", keep="last").sort_values("time").reset_index(drop=True)

    return _fetch
