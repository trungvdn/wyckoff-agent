"""Kiểm tra nguồn số liệu vĩ mô (#83): mỗi chuỗi lấy được không, kỳ mới nhất, giá trị, độ trễ.

    python scripts/check_macro.py
    python scripts/check_macro.py --source nso imf
    python scripts/check_macro.py --json output/macro_check.json

Chỉ đọc, không ghi database. Gọi mạng thật nên không chạy trong test. Bộ tách số dùng chung với
`scripts/sync_macro.py` nằm ở `wyckoff/macro_sources.py`. FRED cần khóa miễn phí `WYCKOFF_FRED_API_KEY` (biến môi
trường hoặc `.env`); script không in giá trị khóa. Thiếu khóa thì báo "KHÓA", không tính là lỗi.

Ngoài các chuỗi được đồng bộ, script còn thử: trang lãi suất và tín dụng của NHNN (`dttktt.sbv.gov.vn`, lần thử
20/11/2026 không kết nối được), tỷ giá Vietcombank, GDP năm của World Bank (docs/macro.md#kiểm-tra-nguồn).

Thoát mã 1 khi có chuỗi lỗi (không tính thiếu khóa).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
from dataclasses import asdict, dataclass
from datetime import date
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import macro_sources as ms  # noqa: E402
from wyckoff.macro import SERIES, Observation  # noqa: E402

ENV_FILE = ROOT / ".env"
SBV_DTTKTT = "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu"
SBV_PAGES = {
    "Lãi suất NHNN quy định": f"{SBV_DTTKTT}/rm/ls/bls",
    "Lãi suất liên ngân hàng": f"{SBV_DTTKTT}/rm/ls/lsttlnh",
    "Dư nợ tín dụng": f"{SBV_DTTKTT}/trangchu/tk/dntddvnkt",
}


@dataclass
class Check:
    source: str
    series: str
    status: str            # ok, loi, thieu-khoa
    period: str = ""
    value: str = ""
    note: str = ""

    @property
    def failed(self) -> bool:
        return self.status == "loi"


def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            key, _, value = line.strip().partition("=")
            if key.strip() == name:
                return value.strip().strip("'\"")
    return ""


def vn(value: float, dec: int = 2) -> str:
    return f"{value:,.{dec}f}".replace(",", "_").replace(".", ",").replace("_", ".")


def error(source: str, series: str, exc: Exception) -> Check:
    if isinstance(exc, (urllib.error.URLError, TimeoutError, OSError)):
        return Check(source, series, "loi", note=f"không kết nối được: {getattr(exc, 'reason', exc)}")
    return Check(source, series, "loi", note=f"không tách được số liệu: {exc}")


def summarize(source: str, observations: list[Observation], today: date) -> list[Check]:
    """Một dòng cho mỗi chuỗi: kỳ mới nhất, giá trị, số kỳ, độ trễ."""
    out = []
    for key in dict.fromkeys(o.series for o in observations):
        obs = sorted((o for o in observations if o.series == key), key=lambda o: o.period)
        last = obs[-1]
        lag = ms.months_behind(last.period, today)
        note = f"{len(obs)} kỳ" + (f", chậm {lag} tháng" if lag else "")
        out.append(Check(source, SERIES[key].name, "ok", last.period, f"{vn(last.value)} {SERIES[key].unit}", note))
    return out


def grouped(source: str, label: str, run: Callable[[], list[Observation]], today: date) -> list[Check]:
    try:
        return summarize(source, run(), today)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, IndexError) as exc:
        return [error(source, label, exc)]


def check_sbv(today: date) -> list[Check]:
    out = grouped("sbv", "Tỷ giá trung tâm USD/VND", ms.fetch_sbv, today)
    for name, url in SBV_PAGES.items():
        try:
            text = ms.html_text(ms.http_get(url).decode("utf-8", "replace"))
            out.append(Check("sbv", name, "ok", note=f"tải được ({len(text)} ký tự), chưa viết bộ tách số"))
        except Exception as exc:  # noqa: BLE001 - chỉ báo cáo
            out.append(error("sbv", name, exc))
    return out


def check_vcb(_today: date) -> list[Check]:
    try:
        stamp, buy, sell = ms.parse_vcb_usd(ms.http_get(ms.VCB_URL).decode("utf-8", "replace"))
        return [Check("vcb", "USD/VND Vietcombank", "ok", stamp, f"mua CK {vn(buy, 0)} / bán {vn(sell, 0)}",
                      "XML ghi 'For reference only', tối đa một lần mỗi 5 phút")]
    except Exception as exc:  # noqa: BLE001
        return [error("vcb", "USD/VND Vietcombank", exc)]


def check_wb(_today: date) -> list[Check]:
    try:
        data = json.loads(ms.http_get(ms.WB_GDP_URL, "application/json"))
        row = next(r for r in data[1] if r.get("value") is not None)
        return [Check("wb", "GDP tăng trưởng (năm)", "ok", row["date"], f"{vn(row['value'])} %", "chỉ có số năm")]
    except Exception as exc:  # noqa: BLE001
        return [error("wb", "GDP tăng trưởng (năm)", exc)]


def check_fred(today: date) -> list[Check]:
    key = env_value(ms.FRED_KEY_ENV)
    if not key:
        return [Check("fred", SERIES[k].name, "thieu-khoa", note=f"đặt {ms.FRED_KEY_ENV} trong .env (khóa miễn phí)")
                for k in ms.FRED_SERIES.values()]
    return grouped("fred", "FRED", lambda: ms.fetch_fred(key, f"{today.year - 1}-01-01"), today)


SOURCES: dict[str, Callable[[date], list[Check]]] = {
    "sbv": check_sbv,
    "vcb": check_vcb,
    "nso": lambda t: grouped("nso", "Cục Thống kê", ms.fetch_nso, t),
    "imf": lambda t: grouped("imf", "IMF", lambda: ms.fetch_imf(t.year - 1), t),
    "wb": check_wb,
    "treasury": lambda t: grouped("treasury", "Bộ Tài chính Mỹ", lambda: ms.fetch_treasury(t.year - 1, t.year), t),
    "nyfed": lambda t: grouped("nyfed", "Fed New York", lambda: ms.fetch_nyfed(f"{t.year - 1}-01-01", t.isoformat()), t),
    "fed": lambda t: grouped("fed", "Fed (H.10)", lambda: ms.fetch_h10(f"{t.year - 1}-01-01"), t),
    "bls": lambda t: grouped("bls", "BLS", lambda: ms.fetch_bls(t.year - 1, t.year), t),
    "fred": check_fred,
}
STATUS_LABEL = {"ok": "OK  ", "loi": "LỖI", "thieu-khoa": "KHÓA"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", nargs="+", choices=sorted(SOURCES), help="chỉ kiểm tra các nguồn này")
    ap.add_argument("--json", type=Path, help="ghi kết quả ra file JSON")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    today = date.today()
    results: list[Check] = []
    for name in args.source or list(SOURCES):
        print(f"=== {name} ===", flush=True)
        for c in SOURCES[name](today):
            results.append(c)
            print(f"  {STATUS_LABEL[c.status]} {c.series:<28} {c.period:<12} {c.value:<24} {c.note}", flush=True)

    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps([asdict(c) for c in results], ensure_ascii=False, indent=2), encoding="utf-8")
    failed = [c for c in results if c.failed]
    print(f"\n{len(results)} dòng: {len(results) - len(failed)} lấy được hoặc chờ khóa, {len(failed)} lỗi.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
