"""Kết nối thử luồng market data WebSocket của DNSE (bước 0b của #70, nến đang hình thành). Chỉ đọc và in, không ghi database.

    python scripts/dnse_stream_probe.py                          # HPG VNM FPT, 90 giây
    python scripts/dnse_stream_probe.py HPG SZC --seconds 120 --save   # lưu message thô vào output/dnse_probe/
    python scripts/dnse_stream_probe.py HPG SHS BSR --depth --save     # thêm kênh khung Bước giá (#89)

Khóa market data production của chủ hệ thống đọc từ `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET`, máy chủ từ
`WYCKOFF_DNSE_MD_WS_URL` (mặc định production), biến môi trường hoặc `.env`; tách khỏi khóa Sandbox dùng để đặt lệnh
(docs/broker-dnse.md#nến-realtime-70). Chưa đặt thì dùng tên cũ `WYCKOFF_DNSE_API_*` với `WYCKOFF_DNSE_WS_URL`. Script
không in giá trị khóa.
Chạy trong giờ giao dịch (9:00-14:45) để trả lời ba câu hỏi:

1. Khóa có quyền vào kênh market data không (auth và subscribe có lỗi không).
2. Đăng ký xong có nhận ngay nến hiện tại không (thời gian tới message đầu của từng kênh, từng mã).
3. `volume` của nến `ohlc.1D` là tổng cả ngày hay phần thay đổi (so với `totalVolumeTraded` của kênh `tick`).

`--depth` thêm ba kênh cho khung Bước giá (#89): `top_price` (mức mua, bán, dư mua, dư bán), `tick_extra` (giá khớp
trung bình), `foreign` (nước ngoài mua, bán, room). Tổng kết in thêm tên trường của message đầu mỗi kênh và các số để chốt
đơn vị: giá mua đầu của `top_price` so với giá tham chiếu `secdef` REST (đồng hay nghìn đồng), tổng khối lượng các mức so
với dư mua, dư bán, và với `ohlc.1D` (cổ phiếu hay đơn vị 10 cổ phiếu). Nên chọn một mã mỗi sàn (HOSE, HNX, UPCoM).
`--env-file` đọc khóa từ file khác, để chạy script trong worktree bằng `.env` của thư mục chính.

Giao thức theo https://developers.dnse.com.vn/docs/sdk/build_websocket/ (đọc ngày 19/11/2026).
Sandbox (`ws-sb-openapi`) không phát market data, chỉ có kênh `order.*`, `position.*`: subscribe vẫn trả `subscribed`
nhưng không có message nào (thử trong giờ giao dịch ngày 20/11/2026). Câu trả lời cho ba câu hỏi trên cần khóa production.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import json
import os
import sys
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

DEFAULT_URL = "wss://ws-openapi.dnse.com.vn/v1/stream?encoding=json"
TZ = ZoneInfo("Asia/Ho_Chi_Minh")
CONTROL_ACTIONS = {"welcome", "auth_success", "subscribed", "unsubscribed", "ping", "pong", "error",
                   "connection_expired", "subscribe_success", "unsubscribe_success"}


def auth_message(api_key: str, api_secret: str, now: float | None = None) -> dict[str, Any]:
    """Ký `{api_key}:{timestamp}:{nonce}` bằng HMAC-SHA256 (hex); timestamp giây, nonce micro giây."""
    now = time.time() if now is None else now
    timestamp, nonce = int(now), str(int(now * 1_000_000))
    signature = hmac.new(api_secret.encode(), f"{api_key}:{timestamp}:{nonce}".encode(), hashlib.sha256).hexdigest()
    return {"action": "auth", "api_key": api_key, "signature": signature, "timestamp": timestamp, "nonce": nonce}


DEPTH_KINDS = ("top_price", "tick_extra", "foreign")


def channels(symbols: list[str], board: str, depth: bool = False) -> list[dict[str, Any]]:
    extra = [{"name": f"{k}.{board}.json", "symbols": symbols} for k in DEPTH_KINDS] if depth else []
    return extra + [
        {"name": "ohlc.1D.json", "symbols": symbols},
        {"name": "ohlc.1W.json", "symbols": symbols},
        {"name": f"security_definition.{board}.json", "symbols": symbols},
        {"name": f"tick.{board}.json", "symbols": symbols},
    ]


def _ts(raw: Any) -> str:
    try:
        return datetime.fromtimestamp(float(raw), TZ).strftime("%d/%m/%Y %H:%M:%S")
    except (TypeError, ValueError, OSError):
        return str(raw)


def _qty(level: dict[str, Any]) -> Any:
    """Khối lượng một mức: DNSE gửi `qtty` (đơn vị 10 cổ phiếu như `tick`, phiên 25/11/2026); `quantity` để dự phòng."""
    return level.get("qtty", level.get("quantity"))


def levels(raw: Any) -> str:
    """`[{price, qtty}]` -> "19.7x3610 19.65x15020" (khối lượng giữ đơn vị gốc của DNSE) để đọc nhanh trên console."""
    if not isinstance(raw, list):
        return str(raw)
    return " ".join(f"{x.get('price')}x{_qty(x)}" for x in raw if isinstance(x, dict)) or "-"


def qty_sum(raw: Any) -> float:
    return sum(float(_qty(x) or 0) for x in raw if isinstance(x, dict)) if isinstance(raw, list) else 0.0


def fetch_refs(symbols: list[str], api_key: str, api_secret: str, rest_url: str) -> dict[str, Any]:
    """Giá tham chiếu `basicPrice` của từng mã qua REST `secdef` (cùng cách ký với `wyckoff/realtime.py`); lỗi thì ghi tên lỗi."""
    from wyckoff.realtime import RealtimeHub, parse_secdef
    hub = RealtimeHub(api_key, api_secret, rest_url=rest_url)
    out: dict[str, Any] = {}
    for sym in symbols:
        try:
            info = parse_secdef(hub._get(f"/price/{sym}/secdef"))      # bảng G1, nghìn đồng
            out[sym] = f"{info.ref} ({info.exchange})"
        except Exception as exc:  # noqa: BLE001 - chỉ để so đơn vị, không chặn phần thử WebSocket
            out[sym] = f"lỗi {type(exc).__name__}"
    return out


class Probe:
    def __init__(self, symbols: list[str], save: Path | None) -> None:
        self.symbols = symbols
        self.t_subscribed: float | None = None
        self.first: dict[tuple[str, str], float] = {}           # (loại, mã) -> giây sau khi subscribe
        self.count: dict[tuple[str, str], int] = defaultdict(int)
        self.last: dict[tuple[str, str], dict[str, Any]] = {}
        self.errors: list[dict[str, Any]] = []
        self.save = save
        self.firsts: dict[tuple[str, str], dict[str, Any]] = {}   # message đầu của mỗi (loại, mã): xem tên trường
        self.refs: dict[str, Any] = {}                             # tham chiếu secdef REST, để so đơn vị giá

    def kind(self, msg: dict[str, Any]) -> str:
        if "resolution" in msg or {"open", "close"} <= msg.keys():
            return f"ohlc.{msg.get('resolution', '?')}"
        if "basicPrice" in msg:
            return "security_definition"
        if "bid" in msg or "offer" in msg or "totalBidQtty" in msg:
            return "top_price"
        if "totalBuyVolume" in msg or "foreignerOrderLimitQuantity" in msg:
            return "foreign"
        if "avgPrice" in msg:
            return "tick_extra"
        if "matchPrice" in msg:
            return "tick"
        return f"T={msg.get('T', '?')}"

    def on_data(self, msg: dict[str, Any]) -> None:
        key = (self.kind(msg), str(msg.get("symbol", "?")))
        if key not in self.first and self.t_subscribed is not None:
            self.first[key] = time.monotonic() - self.t_subscribed
        self.count[key] += 1
        self.last[key] = msg
        self.firsts.setdefault(key, msg)
        if self.save:
            with self.save.open("a", encoding="utf-8") as f:
                f.write(json.dumps(msg, ensure_ascii=False) + "\n")
        kind, sym = key
        if kind.startswith("ohlc"):
            print(f"  {kind:<20} {sym:<5} t={_ts(msg.get('time'))} O={msg.get('open')} H={msg.get('high')} "
                  f"L={msg.get('low')} C={msg.get('close')} V={msg.get('volume')} cập nhật={_ts(msg.get('lastUpdated'))}")
        elif kind == "security_definition" and self.count[key] == 1:
            print(f"  {kind:<20} {sym:<5} tham chiếu={msg.get('basicPrice')} trần={msg.get('ceilingPrice')} "
                  f"sàn={msg.get('floorPrice')}")
        elif kind == "tick" and self.count[key] <= 3:
            print(f"  {kind:<20} {sym:<5} khớp={msg.get('matchPrice')} KL={msg.get('matchQtty')} "
                  f"tổng KL={msg.get('totalVolumeTraded')} GT={msg.get('grossTradeAmount')} "
                  f"thấp={msg.get('lowestPrice')} cao={msg.get('highestPrice')}")
        elif kind == "top_price" and self.count[key] <= 3:
            print(f"  {kind:<20} {sym:<5} mua={levels(msg.get('bid'))} bán={levels(msg.get('offer'))} "
                  f"dư mua={msg.get('totalBidQtty')} dư bán={msg.get('totalOfferQtty')}")
        elif kind == "tick_extra" and self.count[key] <= 3:
            print(f"  {kind:<20} {sym:<5} TB={msg.get('avgPrice')} chủ động={msg.get('side')} khớp={msg.get('matchPrice')}")
        elif kind == "foreign" and self.count[key] <= 3:
            print(f"  {kind:<20} {sym:<5} NN mua={msg.get('totalBuyVolume')} NN bán={msg.get('totalSellVolume')} "
                  f"GT mua={msg.get('totalBuyTradedAmount')} room={msg.get('foreignerOrderLimitQuantity')}")

    def summary(self) -> None:
        print("\n=== Tổng kết ===")
        if self.errors:
            print("Lỗi từ server:")
            for e in self.errors:
                print(f"  {e.get('code')}: {e.get('message')}")
        if not self.count:
            print("Không nhận được message dữ liệu nào (ngoài giờ giao dịch, khóa không có quyền, hoặc sai kênh).")
            return
        print(f"{'Kênh':<22}{'Mã':<7}{'Số msg':>8}{'Msg đầu sau (s)':>18}")
        for key in sorted(self.count):
            first = self.first.get(key)
            print(f"{key[0]:<22}{key[1]:<7}{self.count[key]:>8}{(f'{first:.1f}' if first is not None else '-'):>18}")
        print("\nSo volume nến 1D với tổng KL của tick (bằng nhau => volume là tổng cả ngày):")
        for sym in self.symbols:
            bar, tick = self.last.get(("ohlc.1D", sym)), self.last.get(("tick", sym))
            print(f"  {sym:<5} ohlc.1D volume={bar.get('volume') if bar else '-'}  "
                  f"tick totalVolumeTraded={tick.get('totalVolumeTraded') if tick else '-'}")
        self.depth_summary()

    def depth_summary(self) -> None:
        """Phần của `--depth`: tên trường và các số để chốt đơn vị giá, khối lượng của kênh bước giá (#89)."""
        if not any(k[0] in DEPTH_KINDS for k in self.count):
            return
        print("\nTên trường của message đầu mỗi kênh bước giá:")
        for kind in DEPTH_KINDS:
            first = next((m for (k, _), m in self.firsts.items() if k == kind), None)
            print(f"  {kind:<12} {', '.join(sorted(first)) if first else '(không có message)'}")
        print("\nĐơn vị: giá mua đầu so với tham chiếu REST; tổng KL các mức so với dư mua, dư bán:")
        for sym in self.symbols:
            top = self.last.get(("top_price", sym))
            if top is None:
                print(f"  {sym:<5} chưa có top_price")
                continue
            bid, offer = top.get("bid") or [], top.get("offer") or []
            first_bid = bid[0].get("price") if bid and isinstance(bid[0], dict) else "-"
            print(f"  {sym:<5} tham chiếu REST={self.refs.get(sym, '-')}  giá mua đầu={first_bid}  "
                  f"số mức mua={len(bid)} bán={len(offer)}  KL các mức mua={qty_sum(bid):g} / dư mua="
                  f"{top.get('totalBidQtty')}  KL các mức bán={qty_sum(offer):g} / dư bán={top.get('totalOfferQtty')}")


async def run(args: argparse.Namespace, api_key: str, api_secret: str) -> int:
    from websockets.asyncio.client import connect
    from websockets.exceptions import ConnectionClosed

    save = None
    if args.save:
        out = ROOT / "output" / "dnse_probe"
        out.mkdir(parents=True, exist_ok=True)
        save = out / f"{datetime.now(TZ):%Y%m%d_%H%M%S}.jsonl"
    probe = Probe(args.symbols, save)
    if args.depth:
        probe.refs = await asyncio.to_thread(fetch_refs, args.symbols, api_key, api_secret, args.rest_url)
    deadline = time.monotonic() + args.seconds
    authed = False

    async with connect(args.url, open_timeout=15, ping_interval=25) as ws:
        async def send(msg: dict[str, Any]) -> None:
            await ws.send(json.dumps(msg))

        try:
            while (remaining := deadline - time.monotonic()) > 0:
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
                except TimeoutError:
                    break
                msg = json.loads(raw)
                action = msg.get("action") if isinstance(msg, dict) else None
                if action in CONTROL_ACTIONS:
                    if action == "welcome":
                        print(f"Đã kết nối, session {msg.get('session_id')}")
                        await send(auth_message(api_key, api_secret))
                    elif action == "auth_success":
                        authed = True
                        print(f"Xác thực xong, giới hạn: {msg.get('rate_limit')}")
                        await send({"action": "subscribe", "channels": channels(args.symbols, args.board, args.depth)})
                        probe.t_subscribed = time.monotonic()
                        print(f"Đã gửi subscribe cho {', '.join(args.symbols)}, nghe {args.seconds} giây...\n")
                    elif action == "ping":
                        await send({"action": "pong", "timestamp": msg.get("timestamp")})
                    elif action == "error":
                        probe.errors.append(msg)
                        print(f"Lỗi: {msg.get('code')}: {msg.get('message')}")
                        if msg.get("code") in {"AUTH_FAILED", "AUTH_TIMEOUT"}:
                            break
                    elif action == "connection_expired":
                        print("Server báo hết hạn kết nối")
                        break
                    else:
                        print(f"[{action}] {json.dumps({k: v for k, v in msg.items() if k != 'action'}, ensure_ascii=False)}")
                    continue
                for item in msg if isinstance(msg, list) else [msg]:
                    if isinstance(item, dict):
                        probe.on_data(item)
        except ConnectionClosed as e:
            print(f"Server đóng kết nối: code={e.rcvd.code if e.rcvd else '?'} {e.rcvd.reason if e.rcvd else ''}")

    probe.summary()
    if save:
        print(f"\nMessage thô: {save}")
    return 0 if authed else 1


MD_NAMES = ("WYCKOFF_DNSE_MD_API_KEY", "WYCKOFF_DNSE_MD_API_SECRET", "WYCKOFF_DNSE_MD_WS_URL")
OLD_NAMES = ("WYCKOFF_DNSE_API_KEY", "WYCKOFF_DNSE_API_SECRET", "WYCKOFF_DNSE_WS_URL")


def key_names() -> tuple[str, str, str]:
    """Bộ tên biến của khóa market data (#70); thiếu một trong hai khóa thì về bộ tên cũ của bước 0b."""
    return MD_NAMES if all(os.environ.get(n) for n in MD_NAMES[:2]) else OLD_NAMES


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")  # console Windows mặc định cp1252, không in được tiếng Việt
    # Nạp .env trước khi dựng argparse: mặc định của --url đọc biến URL; nạp sau thì khóa Sandbox
    # bị gửi tới WebSocket production và nhận AUTH_FAILED (20/11/2026)
    pre = argparse.ArgumentParser(add_help=False)
    pre.add_argument("--env-file", type=Path, default=None)
    env_file = pre.parse_known_args()[0].env_file
    load_env_file(env_file or ROOT / ".env")
    key_name, secret_name, url_name = key_names()
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("symbols", nargs="*", default=["HPG", "VNM", "FPT"], help="mã cổ phiếu (mặc định HPG VNM FPT)")
    p.add_argument("--seconds", type=int, default=90, help="thời gian nghe (mặc định 90)")
    p.add_argument("--board", default="G1", help="boardId cho security_definition và tick (mặc định G1)")
    p.add_argument("--url", default=os.environ.get(url_name) or DEFAULT_URL)
    p.add_argument("--save", action="store_true", help="lưu message dữ liệu thô vào output/dnse_probe/*.jsonl")
    p.add_argument("--depth", action="store_true", help="thêm kênh top_price, tick_extra, foreign cho khung Bước giá (#89)")
    p.add_argument("--rest-url", default="https://openapi.dnse.com.vn",
                   help="REST lấy tham chiếu secdef để so đơn vị giá (mặc định production)")
    p.add_argument("--env-file", type=Path, default=None, help="file khóa thay cho .env cạnh script")
    args = p.parse_args()
    args.symbols = [s.upper() for s in args.symbols]

    api_key, api_secret = os.environ.get(key_name, ""), os.environ.get(secret_name, "")
    if not api_key or not api_secret:
        print(f"Thiếu {MD_NAMES[0]}, {MD_NAMES[1]} (khóa market data production) trong môi trường hoặc .env",
              file=sys.stderr)
        return 2
    print(f"Máy chủ: {urlparse(args.url).hostname}, khóa: {key_name}")
    if key_name == OLD_NAMES[0]:
        print(f"Lưu ý: đang dùng tên cũ {key_name}; khóa market data đặt ở {MD_NAMES[0]}, {MD_NAMES[1]}")
    now = datetime.now(TZ)
    if now.weekday() >= 5 or not (9 <= now.hour < 15):
        print(f"Lưu ý: bây giờ là {now:%H:%M %d/%m/%Y}, ngoài giờ giao dịch nên có thể không có nến nào.\n")
    try:
        return asyncio.run(run(args, api_key, api_secret))
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
