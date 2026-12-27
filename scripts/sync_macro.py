"""Đồng bộ số liệu vĩ mô vào Postgres (#83, docs/macro.md#dữ-liệu).

    python scripts/sync_macro.py --dry-run            # lấy số, in số kỳ sẽ ghi, không ghi database
    python scripts/sync_macro.py                      # đồng bộ hằng ngày: NHNN, Cục Thống kê, số liệu Mỹ (từ năm trước)
    python scripts/sync_macro.py --backfill 2015      # dựng lịch sử một lần: IMF, số liệu Mỹ từ năm 2015, rồi nguồn hằng ngày
    python scripts/sync_macro.py --source fred        # chỉ một số nguồn
    python scripts/sync_macro.py --purge-fred --dry-run   # đếm số cũ lấy qua FRED của các chuỗi đã chuyển nguồn; bỏ --dry-run để xóa hẳn
    python scripts/sync_macro.py --source qd          # chỉ lịch sử lãi suất điều hành (bảng quyết định, không gọi mạng)
    python scripts/sync_macro.py --manual vn_pmi <YYYY-MM> <số> [--published <ngày công bố>]   # nhập tay PMI tháng mới; số lấy từ bản tin S&P Global, một chữ số thập phân
    python scripts/sync_macro.py --summary-only [--dry-run]   # chỉ viết lại Tóm tắt kỳ này (--dry-run: in bản theo mẫu)
    python scripts/sync_macro.py --source lich [--dry-run]    # chỉ lịch công bố chính thức (FRED: CPI, thất nghiệp Mỹ)

Ghi vào database của máy chủ (`WYCKOFF_DATABASE_URL`). Server chỉ đọc database, không gọi nguồn ngoài. Một nguồn
lỗi thì in lỗi, các nguồn khác vẫn ghi; thoát mã 1 nếu có nguồn lỗi.

Nguồn `qd` là bảng quyết định lãi suất điều hành của NHNN trong code (`SBV_POLICY_DECISIONS`), chạy cả hằng ngày vì
không gọi mạng và kỳ đã có thì bỏ qua; nguồn này cũng xóa các kỳ sai trong `SBV_WRONG_PERIODS`. Nguồn `pmi` tương tự
với lịch sử PMI (`PMI_HISTORY`); tháng mới nhập bằng `--manual` vì trang S&P Global chặn truy cập tự động. Nguồn `gdp`
là bảng GDP theo quý của Cục Thống kê (`GDP_HISTORY`), quý mới cũng nhập bằng `--manual vn_gdp_yoy 2026-12 số`.
`--backfill` có thêm IMF (cả tỷ giá trung tâm cuối tháng từ 2016). Nguồn `wb` (World Bank) lấy quy mô GDP tỷ USD (hằng
ngày từ năm trước, để năm mới tự vào khi World Bank công bố) và, khi dựng lịch sử, GDP tăng trưởng các năm trước bảng
GDP quý.

Sau khi ghi số, script viết "Tóm tắt kỳ này" cho từng vùng (`wyckoff/agent/macro_summary.py`, docs/macro.md#tóm-tắt-kỳ-này)
khi số liệu của các thẻ mặc định đổi so với bản đã lưu: gọi LLM (`ANTHROPIC_API_KEY`, model `WYCKOFF_MODEL`), kiểm tra
mọi con số, sai thì thử lại 1 lần rồi về bản theo mẫu; không có khóa, `WYCKOFF_NO_LLM=1` hay đã chạm trần
`WYCKOFF_LLM_DAILY_BUDGET_USD` thì dùng bản theo mẫu. Chi phí ghi vào `llm_usage` (người dùng `system`, loại
`macro_summary`). `--no-summary` bỏ bước này.

Ngày công bố: tỷ giá trung tâm lấy ngày áp dụng của NHNN; lãi suất điều hành lấy ngày ký quyết định; kỳ mới gặp lần đầu lấy ngày chạy; `--backfill` ước tính
bằng cuối kỳ cộng độ trễ công bố của chuỗi (`wyckoff/macro.py`). Kỳ đã có mà số khác: đồng bộ hằng ngày ghi thêm
dòng công bố mới, `--backfill` giữ số đã lưu.

Nguồn `imf` chạy cả hằng ngày (từ năm trước) ở chế độ chỉ lấp kỳ còn trống như `--backfill`: kỳ đã có số (Cục
Thống kê, NHNN) giữ nguyên, kỳ trống (tỷ giá trung tâm giữa số IMF mới nhất và ngày bắt đầu đồng bộ NHNN) tự có khi
IMF cập nhật, ngày công bố ước tính. Cục Thống kê: danh sách bài lấy từ sitemap của nso.gov.vn gộp với trang danh
sách (báo cáo quý có khi không hiện trên trang danh sách), hằng ngày đọc 3 bài mới nhất.

Số liệu Mỹ lấy từ cơ quan công bố, không cần khóa: `treasury` (Bộ Tài chính Mỹ, lợi suất), `nyfed` (Fed New York, lãi suất
Fed), `fed` (H.10, tỷ giá và chỉ số USD). `fred` còn CPI, việc làm, giá dầu, PCE lõi, GDP Mỹ và lịch công bố. Kỳ đã lưu qua
FRED mà trùng số nguồn gốc thì đổi nhãn nguồn, giữ số và ngày công bố (docs/macro.md#nguồn-gốc-số-liệu-mỹ). `bls` (CPI, việc
làm) không chạy hằng ngày vì BLS chặn VM Azure, chỉ chạy khi gọi `--source bls` (docs/macro.md#bls-chặn-vm).

Nguồn `lich` (chạy hằng ngày) lấy lịch phát hành FRED của CPI và thất nghiệp Mỹ từ `BACK` ngày trước tới các ngày sắp
tới chưa có số, thay lịch đã lưu từ ngày đó (FRED dời ngày thì ngày cũ bị bỏ) vào bảng `macro_calendar`. Họp FOMC và
lịch ước tính của Cục Thống kê, PMI tính trong `wyckoff/macro_calendar.py`, không cần đồng bộ (docs/macro.md#lịch-công-bố).
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Callable
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import macro_sources as ms  # noqa: E402
from wyckoff.db import DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.macro import SERIES, MacroStore, Observation  # noqa: E402
from wyckoff.macro_calendar import BACK as CALENDAR_BACK  # noqa: E402
from wyckoff.macro_calendar import FRED_RELEASES  # noqa: E402
from wyckoff.macro_calendar import ITEMS as CALENDAR_ITEMS  # noqa: E402
from wyckoff.macro_remote import same_numbers  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
# IMF chạy cả hằng ngày nhưng chỉ lấp kỳ còn trống (FILL_ONLY), đứng trước nguồn Việt Nam để không tạo dòng sửa
US = ("treasury", "nyfed", "fed", "fred")
DAILY = ("qd", "pmi", "gdp", "wb", "imf", "sbv", "nso", *US, "lich")
FILL_ONLY = {"imf"}
BACKFILL = ("imf", "wb", *US, "qd", "pmi", "gdp", "sbv", "nso")   # lịch sử trước, số mới nhất của nguồn Việt Nam sau


def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    env = ROOT / ".env"
    if env.is_file():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, _, value = line.strip().partition("=")
            if key.strip() == name:
                return value.strip().strip("'\"")
    return ""


class _WarningLog(logging.Handler):
    """Gom cảnh báo "phần lỗi" của một nguồn (Cục Thống kê một file bị gỡ) để ghi trạng thái đồng bộ một phần."""

    def __init__(self) -> None:
        super().__init__(logging.WARNING)
        self.lines: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(record.getMessage())


def record(store: MacroStore | None, source: str, now: datetime, status: str, error: str | None) -> None:
    """Ghi kết quả đồng bộ của nguồn cho mục Tình trạng dữ liệu; `--dry-run` không ghi, lỗi ghi không chặn nguồn khác."""
    if store is None:
        return
    try:
        store.record_sync(source, now.isoformat(timespec="minutes"), status, error)
    except DatabaseError as exc:
        print(f"{source}: không ghi được trạng thái đồng bộ: {exc}")


def fetchers(start_year: int, reports: int) -> dict[str, Callable[[], list[Observation]]]:
    def fred() -> list[Observation]:
        key = env_value(ms.FRED_KEY_ENV)
        if not key:
            raise ValueError(f"thiếu {ms.FRED_KEY_ENV} (.env, hoặc Key Vault trên VM)")
        return ms.fetch_fred(key, f"{start_year}-01-01")
    today = datetime.now(TZ).date()
    return {"sbv": ms.fetch_sbv, "nso": lambda: ms.fetch_nso(reports=reports),
            "treasury": lambda: ms.fetch_treasury(start_year, today.year),
            "nyfed": lambda: ms.fetch_nyfed(f"{start_year}-01-01", today.isoformat()),
            "fed": lambda: ms.fetch_h10(f"{start_year}-01-01"), "bls": lambda: ms.fetch_bls(start_year, today.year),
            "imf": lambda: ms.fetch_imf(start_year), "fred": fred, "qd": ms.sbv_policy_history,
            "pmi": ms.pmi_history, "gdp": ms.gdp_history,
            "wb": lambda: world_bank(start_year)}


def world_bank(start_year: int) -> list[Observation]:
    """GDP tăng trưởng các năm trước bảng GDP quý (năm sau đó lấy số Cục Thống kê) và quy mô GDP tỷ USD mọi năm."""
    out = []
    if start_year < ms.gdp_first_year():
        out += ms.fetch_worldbank(start_year, ms.gdp_first_year() - 1)
    return out + ms.fetch_worldbank(start_year, datetime.now(TZ).year, indicator="NY.GDP.MKTP.CD")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", nargs="+", choices=["qd", "pmi", "gdp", "sbv", "nso", "imf", "wb", *US, "bls", "lich"],
                    help="chỉ các nguồn này")
    ap.add_argument("--backfill", type=int, metavar="NĂM", help="dựng lịch sử từ năm này (có IMF)")
    ap.add_argument("--dry-run", action="store_true", help="lấy số và in, không ghi database")
    ap.add_argument("--manual", nargs=3, metavar=("CHUỖI", "THÁNG", "SỐ"),
                    help=f"nhập tay một kỳ ({', '.join(ms.MANUAL_SERIES)}), ví dụ vn_pmi 2026-11 52,0; chỉ ghi kỳ này")
    ap.add_argument("--published", metavar="NGÀY", help="ngày công bố của số nhập tay (mặc định hôm nay)")
    ap.add_argument("--no-summary", action="store_true", help="không viết Tóm tắt kỳ này")
    ap.add_argument("--summary-only", action="store_true",
                    help="chỉ viết Tóm tắt kỳ này, không lấy số; với --dry-run thì in bản theo mẫu, không gọi LLM, không ghi")
    ap.add_argument("--purge-fred", action="store_true",
                    help="xóa hẳn số cũ lấy qua FRED của các chuỗi không còn dùng FRED; --dry-run chỉ đếm")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    now = datetime.now(TZ)
    today = now.date().isoformat()
    start = args.backfill or now.year - 1
    order = args.source or (BACKFILL if args.backfill else DAILY)
    # dựng lịch sử: mọi bài trong sitemap; hằng ngày: 3 bài mới nhất, tự lấp khi một kỳ bị lỡ (nguồn lỗi, bài đến muộn)
    run = fetchers(start, reports=24 if args.backfill else 3)
    if args.manual:
        try:
            obs = ms.manual_observation(*args.manual, args.published or today)
        except ValueError as exc:
            print(f"--manual: {exc}", file=sys.stderr)
            return 2
        order = ("manual",)
        run = {"manual": lambda: [obs]}

    from wyckoff.secret_files import load_secret_files
    load_secret_files()   # VM Azure: khóa FRED, chuỗi kết nối database từ /run/secrets của container

    if args.purge_fred:
        return purge_fred(dry_run=args.dry_run)

    if args.summary_only:
        from wyckoff.web.store import Settings, database
        try:
            ro = MacroStore(database(Settings(no_llm=True)))
        except (DatabaseConfigError, DatabaseError) as exc:
            print(f"Không mở được database: {exc}", file=sys.stderr)
            return 2
        return write_summaries(ro, today, dry_run=args.dry_run)

    store = None
    if not args.dry_run:
        from wyckoff.web.store import Settings, database
        try:
            store = MacroStore(database(Settings(no_llm=True)))
        except (DatabaseConfigError, DatabaseError) as exc:
            print(f"Không mở được database: {exc}", file=sys.stderr)
            return 2

    if "qd" in order:
        for series, period in ms.SBV_WRONG_PERIODS:
            if store is None:
                print(f"qd: sẽ xóa kỳ sai {SERIES[series].name} {period} nếu có (--dry-run)")
            elif n := store.delete(series, period):
                print(f"qd: xóa {n} dòng kỳ sai {SERIES[series].name} {period}")

    failed = 0
    for name in order:
        if name == "lich":
            failed += sync_calendar(store, now.date())
            continue
        warned = _WarningLog()
        logging.getLogger("wyckoff.macro_sources").addHandler(warned)
        try:
            observations = run[name]()
        except Exception as exc:  # noqa: BLE001 - một nguồn lỗi không chặn nguồn khác
            failed += 1
            print(f"{name}: LỖI {type(exc).__name__}: {exc}")
            record(store, name, now, "failed", f"{type(exc).__name__}: {exc}")
            continue
        finally:
            logging.getLogger("wyckoff.macro_sources").removeHandler(warned)
        per = Counter(o.series for o in observations)
        detail = ", ".join(f"{SERIES[k].name} {n}" for k, n in per.items())
        if store is None:
            print(f"{name}: {len(observations)} kỳ ({detail}), chưa ghi (--dry-run)")
            continue
        try:
            rep = store.save(observations, fetched=today, backfill=bool(args.backfill) or name in FILL_ONLY)
        except DatabaseError as exc:
            failed += 1
            print(f"{name}: LỖI ghi database: {exc}")
            continue
        print(f"{name}: {len(observations)} kỳ ({detail}); mới {rep.new}, sửa {rep.revised}, không đổi {rep.unchanged}"
              + (f", đổi nhãn nguồn từ FRED {rep.resourced}" if rep.resourced else ""))
        record(store, name, now, "partial" if warned.lines else "ok", "; ".join(warned.lines) or None)

    if store is not None:
        print("\nTrong database:")
        counts = store.counts()
        for key, s in SERIES.items():
            n, last = counts.get(key, (0, None))
            print(f"  {s.name:<28} {n:>5} kỳ, mới nhất {last or '–'}")
        if not args.no_summary:
            print()
            failed += write_summaries(store, today)
    return 1 if failed else 0


def purge_fred(*, dry_run: bool) -> int:
    """Xóa số cũ lấy qua FRED của các chuỗi không còn dùng FRED (docs/macro.md#dọn-số-cũ-của-fred)."""
    from wyckoff.web.store import Settings, database
    try:
        left = MacroStore(database(Settings(no_llm=True))).fred_leftovers(ms.FRED_SERIES.values(), delete=not dry_run)
    except (DatabaseConfigError, DatabaseError) as exc:
        print(f"Không mở được database: {exc}", file=sys.stderr)
        return 2
    except ValueError as exc:
        print(f"Không xóa gì, {exc}. Chạy trước: --backfill <năm đầu của lịch sử> --source treasury nyfed fed", file=sys.stderr)
        return 1
    for key, n in left.items():
        print(f"  {SERIES[key].name if key in SERIES else key + ' (đã bỏ)':<32} {n:>6} dòng")
    print(f"{'Sẽ xóa' if dry_run else 'Đã xóa'} {sum(left.values())} dòng nguồn FRED của {len(left)} chuỗi" + (" (--dry-run)" if dry_run else ""))
    return 0


def fetch_calendar(start: str) -> dict[str, list[str]]:
    """Lịch phát hành FRED (CPI, thất nghiệp Mỹ) từ `start`. Test thay hàm này để không gọi mạng."""
    key = env_value(ms.FRED_KEY_ENV)
    if not key:
        raise ValueError(f"thiếu {ms.FRED_KEY_ENV} (.env, hoặc Key Vault trên VM)")
    return ms.fetch_fred_calendar(key, start, FRED_RELEASES)


def sync_calendar(store: MacroStore | None, today: date) -> int:
    """Nguồn `lich`: lịch công bố chính thức vào `macro_calendar`; `store` None là --dry-run. Trả 1 nếu lỗi."""
    start = (today - timedelta(days=CALENDAR_BACK)).isoformat()
    try:
        dates = fetch_calendar(start)
    except Exception as exc:  # noqa: BLE001 - lỗi lịch không chặn nguồn khác
        print(f"lich: LỖI {type(exc).__name__}: {exc}")
        return 1
    for item, days in dates.items():
        ahead = [d for d in days if d >= today.isoformat()]
        label = f"{CALENDAR_ITEMS[item].name}: {len(days)} ngày, sắp tới {', '.join(ahead[:3]) or '–'}"
        if store is None:
            print(f"lich: {label}, chưa ghi (--dry-run)")
            continue
        try:
            new, gone = store.save_calendar(item, days, source="fred", start=start, fetched=today.isoformat())
        except DatabaseError as exc:
            print(f"lich: LỖI ghi database: {exc}")
            return 1
        print(f"lich: {label}; mới {new}, bỏ {gone}")
    return 0


def make_client(model: str):
    """(client, lý do khi không có). Test thay hàm này bằng FakeClient. Tiếng Việt tốn token: 3 ý khoảng 1.500
    token ra, nên `max_tokens` để 3.000.

    Có `WYCKOFF_GEMINI_API_KEY` thì dùng Gemini (model `WYCKOFF_GEMINI_MODEL`, mặc định gemini-2.5-flash) cho rẻ;
    `WYCKOFF_MACRO_LLM=claude` ép dùng Claude (`model` là model Claude của Settings).
    `WYCKOFF_MACRO_LLM=remote`: VM không gọi LLM (vùng Gemini từ chối), chỉ viết bản theo mẫu; bản LLM do máy phát triển
    đẩy lên (`scripts/push_macro_summary.py`, docs/macro.md#tóm-tắt-viết-trên-máy-phát-triển)."""
    from wyckoff.agent.llm import GEMINI_DEFAULT_MODEL, AnthropicClient, GeminiClient, LLMError
    gemini_key = env_value("WYCKOFF_GEMINI_API_KEY")
    if gemini_key and env_value("WYCKOFF_MACRO_LLM").lower() != "claude":
        return GeminiClient(model=env_value("WYCKOFF_GEMINI_MODEL") or GEMINI_DEFAULT_MODEL, api_key=gemini_key), ""
    try:
        return AnthropicClient(model=model, max_tokens=3000, api_key=env_value("ANTHROPIC_API_KEY") or None), ""
    except LLMError as exc:
        return None, str(exc)


REMOTE_REASON = "tóm tắt LLM do máy phát triển đẩy lên (WYCKOFF_MACRO_LLM=remote)"


def remote_mode() -> bool:
    return env_value("WYCKOFF_MACRO_LLM").lower() == "remote"


def write_summaries(store: MacroStore, today: str, *, dry_run: bool = False) -> int:
    """Tóm tắt kỳ này cho từng vùng tại `today`; số liệu không đổi so với bản đã lưu thì bỏ qua. Trả số vùng lỗi."""
    from wyckoff.agent import macro_summary as sm
    from wyckoff.llm_usage import UsageStore, load_prices
    from wyckoff.macro_view import REGIONS
    from wyckoff.web.store import Settings

    settings = Settings()
    client, reason = None, ""
    usage = UsageStore(store.db, now=lambda: datetime.now(TZ), prices=load_prices(settings.llm_prices_path))
    if dry_run:
        reason = "--dry-run"
    elif settings.no_llm:
        reason = "tắt LLM (WYCKOFF_NO_LLM)"
    elif remote_mode():
        reason = REMOTE_REASON
    elif settings.llm_daily_budget_usd > 0 and usage.spent_today() >= settings.llm_daily_budget_usd:
        reason = "đã chạm trần chi phí LLM trong ngày"
    else:
        client, reason = make_client(settings.model)
    failed = 0
    for region in REGIONS:
        try:
            payload = sm.build_payload(store, region, today)
            if not payload["indicators"]:
                print(f"tóm tắt {region}: chưa có số, bỏ qua")
                continue
            # bản theo mẫu lưu với hash không có model: có LLM ở lần chạy sau thì viết lại bằng LLM
            want = sm.payload_hash(payload, client.model if client else None)
            last = None if dry_run else store.summary(region, today)
            if last and reason == REMOTE_REASON and same_numbers(store.summary_payload(region, today), payload):
                # bản đang có (theo mẫu hay bản LLM đã đẩy lên) viết từ đúng số liệu này: không ghi đè bằng bản theo mẫu
                print(f"tóm tắt {region}: số liệu không đổi từ {last['day']}, giữ bản cũ ({last['source']})")
                continue
            if last and last["hash"] == want:
                print(f"tóm tắt {region}: số liệu không đổi từ {last['day']}, giữ bản cũ")
                continue
            res = sm.summarize(payload, client, no_llm_reason=reason)
            if res.usage.calls:
                usage.record("system", "macro_summary", res.model, res.usage, res.source)
            label = f"LLM {res.model}, {res.attempts} lần" if res.source == "llm" else f"theo mẫu ({'; '.join(res.errors)})"
            if dry_run:
                print(f"tóm tắt {region} ({label}), chưa ghi (--dry-run):")
                for line in res.summary["sentences"]:
                    print(f"  {line}")
                continue
            store.save_summary(region, today, sm.payload_hash(payload, res.model if res.source == "llm" else None),
                               sm.payload_json(payload), res.summary, res.source, res.model if res.source == "llm" else None,
                               datetime.now(TZ).isoformat(timespec="seconds"))
            print(f"tóm tắt {region}: đã ghi ({label})")
        except Exception as exc:  # noqa: BLE001 - một vùng lỗi không chặn vùng khác
            failed += 1
            print(f"tóm tắt {region}: LỖI {type(exc).__name__}: {exc}")
    return failed


if __name__ == "__main__":
    sys.exit(main())
