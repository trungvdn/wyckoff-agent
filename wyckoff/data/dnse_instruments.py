"""Danh sách cổ phiếu niêm yết từ DNSE `GET /instruments` (khóa market data `WYCKOFF_DNSE_MD_*`, chỉ GET).

Mỗi dòng có `symbol`, `marketId` (STO = HOSE, STX = HNX, UPX = UPCOM), `securityGroupId` (`ST` là cổ phiếu; `EW` chứng
quyền, `EF`/`MF` quỹ ETF, `BS` trái phiếu), `shortName`. Đo ngày 29/11/2026: HOSE 412, HNX 299, UPCOM 806 cổ phiếu.
Dùng cho `scripts/sync_symbols.py --from-dnse` (tên, sàn) và `scripts/sync_liquid.py` (danh sách xét thanh khoản).
"""
from __future__ import annotations

import json
import urllib.parse
import uuid
from pathlib import Path
from typing import Any, Mapping

from wyckoff.data.dnse_ohlc import DnseDataError, dnse_keys
from wyckoff.dnse import Transport, rfc2822_now, sign, urllib_transport

PATH = "/instruments"
PAGE_SIZE = 100
MAX_PAGES = 60                                  # 2.141 dòng ≈ 22 trang; chặn vòng lặp vô hạn nếu DNSE đổi cách chia trang
EXCHANGE_OF_MARKET = {"STO": "HOSE", "STX": "HNX", "UPX": "UPCOM"}


def parse_stocks(rows: list[dict[str, Any]]) -> dict[str, tuple[str, str]]:
    """Mã -> (sàn, tên) của cổ phiếu (`securityGroupId` = ST) ở ba sàn; bỏ chứng quyền, quỹ, trái phiếu, phái sinh."""
    out: dict[str, tuple[str, str]] = {}
    for r in rows:
        ex = EXCHANGE_OF_MARKET.get(str(r.get("marketId") or "").upper())
        sym = str(r.get("symbol") or "").strip().upper()
        if ex is None or r.get("securityGroupId") != "ST" or not sym.isalnum() or len(sym) != 3:
            continue
        name = " ".join(str(r.get("name") or r.get("shortName") or "").split())
        out[sym] = (ex, name)
    return out


def fetch_stocks(*, environ: Mapping[str, str] | None = None, env_file: Path | None = None,
                 transport: Transport | None = None) -> dict[str, tuple[str, str]]:
    """Gọi `/instruments` từng trang rồi lọc cổ phiếu. Lỗi khóa hay HTTP thì `DnseDataError`."""
    send = transport or urllib_transport
    key, secret, base = dnse_keys(environ, env_file)
    rows: list[dict[str, Any]] = []
    for page in range(1, MAX_PAGES + 1):
        headers = sign("GET", PATH, key, secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
        status, body = send(f"{base}{PATH}?{urllib.parse.urlencode({'page': page, 'pageSize': PAGE_SIZE})}", headers)
        if status in (401, 403):
            raise DnseDataError(f"DNSE từ chối khóa ({status})", kind="auth")
        if status != 200:
            raise DnseDataError(f"DNSE trả {status} khi tải danh sách mã")
        data = json.loads(body or b"null") or {}
        chunk = data.get("data") or []
        rows += chunk
        if not chunk or len(rows) >= int(data.get("total") or 0):
            break
    return parse_stocks(rows)
