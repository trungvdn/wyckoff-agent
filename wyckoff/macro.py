"""Số liệu vĩ mô trong nước và thế giới (roadmap #83, docs/macro.md).

Mỗi quan sát là một kỳ của một chuỗi, kèm **ngày công bố**: số liệu tại một ngày chỉ gồm các kỳ đã công bố tới ngày
đó (`series_as_of`), nên đọc lại lịch sử không bị look-ahead. Cơ quan thống kê sửa số thì thêm một dòng với ngày công
bố mới, không ghi đè dòng cũ.

Ngày công bố lấy từ nguồn khi nguồn có (tỷ giá trung tâm của NHNN ghi ngày áp dụng). Không có thì:
- lần đồng bộ hằng ngày gặp một kỳ mới: lấy ngày lấy về (chặn trên đúng của ngày công bố);
- dựng lịch sử (`--backfill`): ước tính bằng ngày cuối kỳ cộng độ trễ công bố của chuỗi (`publish_lag_days`), ghi
  `published_est = 1`.

Dữ liệu ở đây là dữ liệu chung, không có thông tin của người dùng.
"""
from __future__ import annotations

import calendar
import json
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import date, timedelta
from typing import Any, Iterable, Iterator

from wyckoff.db import Conn, Database, sql_step

MIGRATIONS = [
    sql_step(1, "quan sát vĩ mô",
             """CREATE TABLE IF NOT EXISTS macro_observations (
                 series TEXT NOT NULL,
                 period TEXT NOT NULL,
                 value DOUBLE PRECISION NOT NULL,
                 published TEXT NOT NULL,
                 published_est INTEGER NOT NULL DEFAULT 0,
                 source TEXT NOT NULL,
                 fetched TEXT NOT NULL,
                 PRIMARY KEY (series, period, published))""",
             "CREATE INDEX IF NOT EXISTS macro_observations_published ON macro_observations (series, published)"),
    # Tóm tắt kỳ này (bước 4, docs/macro.md#tóm-tắt-kỳ-này): một bản mỗi vùng mỗi ngày số liệu đổi; trang đọc bản mới
    # nhất có ngày <= ngày xem. `payload` là JSON đã gửi LLM, giữ để đối chiếu.
    sql_step(2, "tóm tắt vĩ mô",
             """CREATE TABLE IF NOT EXISTS macro_summaries (
                 region TEXT NOT NULL,
                 day TEXT NOT NULL,
                 payload_hash TEXT NOT NULL,
                 payload TEXT NOT NULL,
                 summary TEXT NOT NULL,
                 source TEXT NOT NULL,
                 model TEXT,
                 created TEXT NOT NULL,
                 PRIMARY KEY (region, day))"""),
    # Lịch công bố chính thức lấy về (docs/macro.md#lịch-công-bố): một dòng mỗi lần phát hành của một chỉ số. Lịch
    # theo quy tắc ước tính (Cục Thống kê, PMI) và họp FOMC tính trong code, không lưu.
    sql_step(3, "lịch công bố vĩ mô",
             """CREATE TABLE IF NOT EXISTS macro_calendar (
                 item TEXT NOT NULL,
                 release_date TEXT NOT NULL,
                 source TEXT NOT NULL,
                 fetched TEXT NOT NULL,
                 PRIMARY KEY (item, release_date))"""),
    # Kết quả đồng bộ gần nhất của từng nguồn (V4 18/12/2026, docs/macro.md#tình-trạng-dữ-liệu): phân biệt "nguồn chưa
    # công bố" với "đồng bộ thất bại". Mỗi nguồn một dòng, ghi đè mỗi lần chạy; `error` là lỗi (thất bại) hoặc cảnh
    # báo phần lỗi (đồng bộ một phần), không chứa khóa hay dữ liệu người dùng.
    sql_step(4, "tình trạng đồng bộ vĩ mô",
             """CREATE TABLE IF NOT EXISTS macro_sync_status (
                 source TEXT PRIMARY KEY,
                 last_run TEXT NOT NULL,
                 last_ok TEXT,
                 status TEXT NOT NULL,
                 error TEXT)"""),
]

# Cơ quan công bố số liệu Mỹ; FRED chỉ chép lại số của họ (docs/macro.md#nguồn-gốc-số-liệu-mỹ)
ORIGINS = frozenset({"treasury", "nyfed", "fed", "bls"})
SYNC_ERROR_MAX = 300   # ký tự lỗi lưu lại cho mỗi nguồn


@dataclass(frozen=True)
class Series:
    key: str
    name: str
    region: str            # vn, world
    unit: str              # %, VND, USD, tỷ USD, chỉ số
    freq: str              # D, M, Q, A
    year_agg: str          # avg, end, sum: cách gộp khi xem theo năm
    sources: tuple[str, ...]
    publish_lag_days: int  # độ trễ công bố ước tính từ ngày cuối kỳ, chỉ dùng khi dựng lịch sử


SERIES: dict[str, Series] = {s.key: s for s in [
    # Tỷ giá trung tâm: số ngày của NHNN; lịch sử trước ngày đồng bộ là số cuối tháng IMF (tỷ giá chính thức EOP)
    Series("vn_central_rate", "Tỷ giá trung tâm USD/VND", "vn", "VND", "D", "end", ("sbv", "imf"), 0),
    # Lãi suất NHNN (sbv.gov.vn/lãi-suất1): tái cấp vốn lưu mỗi lần đổi, liên ngân hàng qua đêm theo ngày làm việc
    Series("vn_refi_rate", "Lãi suất tái cấp vốn", "vn", "%", "D", "end", ("sbv",), 0),
    Series("vn_interbank_on", "Liên ngân hàng qua đêm", "vn", "%", "D", "avg", ("sbv",), 0),
    Series("vn_rediscount_rate", "Lãi suất tái chiết khấu", "vn", "%", "D", "end", ("sbv",), 0),
    Series("vn_interbank_1w", "Liên ngân hàng 1 tuần", "vn", "%", "D", "avg", ("sbv",), 0),
    Series("vn_interbank_1m", "Liên ngân hàng 1 tháng", "vn", "%", "D", "avg", ("sbv",), 0),
    # Lãi suất huy động: bình quân lãi suất tiền gửi VND kỳ hạn 12 tháng niêm yết tại quầy của Vietcombank, BIDV, VietinBank,
    # Agribank. Chưa có nguồn tự động ổn định nên nhập tay mỗi tháng (`sync_macro.py --manual`, docs/macro.md#lãi-suất-huy-động)
    Series("vn_deposit_12m", "Lãi suất huy động 12 tháng", "vn", "%", "M", "avg", ("banks",), 3),
    # PMI sản xuất của S&P Global: nhập tay (trang công bố chặn truy cập tự động), docs/macro.md#pmi
    Series("vn_pmi", "PMI sản xuất", "vn", "điểm", "M", "avg", ("spglobal",), 2),
    Series("vn_usd_avg", "USD/VND bình quân tháng", "vn", "VND", "M", "avg", ("imf",), 75),
    Series("vn_cpi_yoy", "CPI so cùng kỳ", "vn", "%", "M", "avg", ("nso", "imf"), 6),
    Series("vn_exports", "Xuất khẩu", "vn", "triệu USD", "M", "sum", ("nso", "imf"), 6),
    Series("vn_imports", "Nhập khẩu", "vn", "triệu USD", "M", "sum", ("nso", "imf"), 6),
    Series("vn_gdp_yoy", "GDP so cùng kỳ", "vn", "%", "Q", "avg", ("nso",), 6),
    # Số cả năm: cột năm của thẻ GDP, không phải thẻ riêng. Kỳ là 31/12. Cục Thống kê (cùng báo cáo với số quý) từ năm
    # đầu của bảng quý, World Bank cho các năm trước đó (docs/macro.md#gdp-theo-năm)
    Series("vn_gdp_annual", "GDP cả năm", "vn", "%", "A", "end", ("nso", "worldbank"), 200),
    # Quy mô GDP theo giá hiện hành, tỷ USD (World Bank NY.GDP.MKTP.CD): cột của biểu đồ GDP theo năm
    Series("vn_gdp_usd", "Quy mô GDP", "vn", "tỷ USD", "A", "end", ("worldbank",), 200),
    Series("us_fed_rate", "Lãi suất Fed", "world", "%", "D", "avg", ("nyfed",), 1),
    Series("us_2y", "Lợi suất TP Mỹ 2 năm", "world", "%", "D", "avg", ("treasury",), 1),
    Series("us_10y", "Lợi suất TP Mỹ 10 năm", "world", "%", "D", "avg", ("treasury",), 1),
    Series("us_cpi_index", "CPI Mỹ (chỉ số)", "world", "chỉ số", "M", "avg", ("fred",), 14),
    Series("brent", "Dầu Brent", "world", "USD/thùng", "D", "avg", ("fred",), 7),
    Series("usd_broad", "Chỉ số USD (rộng)", "world", "chỉ số", "D", "end", ("fed",), 7),
    Series("wti", "Dầu WTI", "world", "USD/thùng", "D", "avg", ("fred",), 7),
    Series("eur_usd", "EUR/USD", "world", "USD", "D", "avg", ("fed",), 7),
    Series("usd_cny", "USD/CNY", "world", "CNY", "D", "avg", ("fed",), 7),
    Series("usd_jpy", "USD/JPY", "world", "JPY", "D", "avg", ("fed",), 7),
    Series("us_3m", "Lợi suất TP Mỹ 3 tháng", "world", "%", "D", "avg", ("treasury",), 1),
    Series("us_unrate", "Thất nghiệp Mỹ", "world", "%", "M", "avg", ("fred",), 7),
    # Thế giới V1.0 (18/12/2026): thêm chuỗi FRED cho lạm phát lõi, việc làm, tăng trưởng. VIX, lãi suất ECB, giá đồng,
    # quặng sắt bỏ ngày 26/12/2026 vì có chủ bản quyền (#84, docs/macro.md#bản-quyền)
    Series("us_core_cpi_index", "CPI lõi Mỹ (chỉ số)", "world", "chỉ số", "M", "avg", ("fred",), 14),
    Series("us_core_pce_index", "PCE lõi Mỹ (chỉ số)", "world", "chỉ số", "M", "avg", ("fred",), 30),
    Series("us_payrolls", "Việc làm phi nông nghiệp Mỹ", "world", "nghìn người", "M", "end", ("fred",), 7),
    Series("us_gdp_qoq", "GDP thực Mỹ (quý, năm hóa)", "world", "%", "Q", "avg", ("fred",), 30),
]}


@dataclass(frozen=True)
class Observation:
    series: str
    period: str            # ngày cuối kỳ YYYY-MM-DD (ngày, cuối tháng, cuối quý)
    value: float
    source: str
    published: str | None = None   # None: chưa biết, `MacroStore.save` điền theo quy tắc ở docstring module
    published_est: bool = False
    # Ngày (chặn dưới) của bài nguồn chứa số này khi không biết ngày công bố chính xác (báo cáo Cục Thống kê: ngày 01
    # của tháng trong đường dẫn bài). Chỉ dùng để số của bài cũ không sửa được số đã lưu từ bài mới hơn.
    reported: str | None = None


def period_end(year: int, month: int) -> str:
    """Ngày cuối tháng dạng YYYY-MM-DD."""
    return f"{year}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}"


def quarter_end(year: int, quarter: int) -> str:
    return period_end(year, quarter * 3)


def estimate_published(obs: Observation) -> Observation:
    """Ngày công bố ước tính = cuối kỳ + độ trễ của chuỗi (dựng lịch sử)."""
    lag = SERIES[obs.series].publish_lag_days
    day = date.fromisoformat(obs.period) + timedelta(days=lag)
    return Observation(obs.series, obs.period, obs.value, obs.source, day.isoformat(), True)


@dataclass
class SaveReport:
    new: int = 0          # kỳ lần đầu có số
    revised: int = 0      # kỳ đã có, số khác số mới nhất: thêm dòng công bố mới
    unchanged: int = 0
    resourced: int = 0    # trong `unchanged`: dòng lấy qua FRED nay trùng số nguồn gốc, đổi nhãn nguồn


class MacroStore:
    """Quan sát vĩ mô trong Postgres. Không có dữ liệu theo người dùng nên không có `for_user`."""

    def __init__(self, db: Database) -> None:
        self.db = db

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("macro", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def save(self, observations: Iterable[Observation], *, fetched: str, backfill: bool = False) -> SaveReport:
        """Ghi quan sát mới hoặc đã sửa; trùng số mới nhất của kỳ thì bỏ qua.

        `fetched` là ngày lấy về (YYYY-MM-DD). Quan sát chưa có ngày công bố: dựng lịch sử thì ước tính, đồng bộ
        hằng ngày thì lấy `fetched`. Một kỳ không được có ngày công bố trước dòng mới nhất đã lưu của nó. Số chỉ sửa
        được dòng đã lưu khi ngày nguồn ghi nhận nó (`published`, hoặc `reported` của bài nguồn) sau ngày công bố của
        dòng đó; quan sát không có cả hai (đồng bộ hằng ngày gặp số khác) coi như mới công bố hôm nay.
        """
        report = SaveReport()
        observations = list(observations)
        moved: list[tuple[str, str, str, str]] = []      # (chuỗi, kỳ, ngày công bố, nguồn mới) của dòng đổi nhãn nguồn
        with self._connect(write=True) as c:
            c.lock("macro_observations")
            # bản công bố mới nhất của từng kỳ, đọc một lần cho cả mẻ (dựng lịch sử có hàng chục nghìn kỳ)
            latest = {(r[0], r[1]): (float(r[2]), r[3], r[4]) for r in c.execute(
                "SELECT DISTINCT ON (series, period) series, period, value, published, source FROM macro_observations "
                "WHERE series = ANY(?) ORDER BY series, period, published DESC",
                (sorted({o.series for o in observations}),)).fetchall()}
            for obs in observations:
                if obs.series not in SERIES:
                    raise ValueError(f"chuỗi lạ: {obs.series}")
                source_day = obs.published or obs.reported   # ngày nguồn ghi nhận số này, nếu biết
                if obs.published is None:
                    obs = estimate_published(obs) if backfill else replace(obs, published=fetched, published_est=False)
                last = latest.get((obs.series, obs.period))
                if last and last[2] == "fred" and obs.source in ORIGINS and abs(last[0] - obs.value) < 1e-9:
                    # số lấy qua FRED nay lấy được từ cơ quan công bố: giữ số, ngày công bố; ghi đúng nguồn (#84)
                    moved.append((obs.series, obs.period, last[1], obs.source))
                    latest[(obs.series, obs.period)] = (last[0], last[1], obs.source)
                if last is None:
                    published, est = obs.published, obs.published_est
                elif abs(last[0] - obs.value) < 1e-9 or backfill or (source_day and source_day <= last[1]):
                    # cùng số; dựng lịch sử gặp kỳ đã có; hoặc số từ bài nguồn không mới hơn dòng đã lưu (báo cáo cũ
                    # còn số lần công bố đầu, bảng nhập tay đã có dòng sửa mới hơn): giữ số đã lưu, không viết lại quá khứ
                    report.unchanged += 1
                    continue
                else:
                    # số bị sửa: ngày công bố của nguồn (đồng bộ hằng ngày chưa có thì là hôm nay), không sớm hơn
                    # dòng đã lưu
                    published, est = max(obs.published, last[1]), False
                    if published == last[1]:
                        published = (date.fromisoformat(last[1]) + timedelta(days=1)).isoformat()
                c.execute("INSERT INTO macro_observations (series, period, value, published, published_est, source, fetched) "
                          "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
                          (obs.series, obs.period, obs.value, published, int(est), obs.source, fetched))
                latest[(obs.series, obs.period)] = (obs.value, published, obs.source)
                if last is None:
                    report.new += 1
                else:
                    report.revised += 1
            if moved:
                c.execute("UPDATE macro_observations AS m SET source = v.source, fetched = ? "
                          "FROM unnest(?::text[], ?::text[], ?::text[], ?::text[]) AS v(series, period, published, source) "
                          "WHERE m.series = v.series AND m.period = v.period AND m.published = v.published",
                          (fetched, *map(list, zip(*moved))))
                report.resourced = len(moved)
        return report

    def series_as_of(self, key: str, day: str, *, start: str | None = None) -> list[tuple[str, float]]:
        """[(kỳ, giá trị)] tăng dần theo kỳ, mỗi kỳ lấy số mới nhất đã công bố tới hết ngày `day`."""
        query = ("SELECT DISTINCT ON (period) period, value FROM macro_observations "
                 "WHERE series = ? AND published <= ?" + (" AND period >= ?" if start else "") +
                 " ORDER BY period, published DESC")
        params: tuple = (key, day, start) if start else (key, day)
        with self._connect() as c:
            return [(r[0], float(r[1])) for r in c.execute(query, params).fetchall()]

    def history(self, key: str, day: str) -> list[dict]:
        """Như `series_as_of` nhưng kèm ngày công bố, cờ ước tính và nguồn của số đang dùng ở mỗi kỳ."""
        with self._connect() as c:
            rows = c.execute("SELECT DISTINCT ON (period) period, value, published, published_est, source "
                             "FROM macro_observations WHERE series = ? AND published <= ? "
                             "ORDER BY period, published DESC", (key, day)).fetchall()
        return [{"period": r[0], "value": float(r[1]), "published": r[2], "published_est": bool(r[3]), "source": r[4]}
                for r in rows]

    def releases(self, key: str, day: str) -> dict[str, list[tuple[str, float, bool]]]:
        """{kỳ: [(ngày công bố, giá trị, ước tính)] tăng dần theo ngày} của mọi bản đã công bố tới hết ngày `day`: bản
        đầu là lần công bố đầu tiên, các bản sau là số sửa. Cho biểu đồ theo tháng công bố (V5.1): đặt kỳ ở tháng công bố
        đầu tiên với số biết được lúc đó, không dời kỳ sang tháng sửa số."""
        out: dict[str, list[tuple[str, float, bool]]] = {}
        with self._connect() as c:
            for r in c.execute("SELECT period, published, value, published_est FROM macro_observations "
                               "WHERE series = ? AND published <= ? ORDER BY period, published", (key, day)).fetchall():
                out.setdefault(r[0], []).append((r[1], float(r[2]), bool(r[3])))
        return out

    def latest(self, key: str, day: str) -> tuple[str, float, str] | None:
        """(kỳ, giá trị, ngày công bố) của kỳ mới nhất đã công bố tới ngày `day`."""
        with self._connect() as c:
            row = c.execute("SELECT period, value, published FROM macro_observations WHERE series = ? AND published <= ? "
                            "ORDER BY period DESC, published DESC LIMIT 1", (key, day)).fetchone()
        return (row[0], float(row[1]), row[2]) if row else None

    def delete(self, series: str, period: str) -> int:
        """Xóa mọi dòng của một kỳ (kỳ sai do nguồn ghi nhầm, `SBV_WRONG_PERIODS`); trả số dòng đã xóa."""
        with self._connect(write=True) as c:
            c.lock("macro_observations")
            n = c.execute("SELECT COUNT(*) FROM macro_observations WHERE series = ? AND period = ?",
                          (series, period)).fetchone()[0]
            c.execute("DELETE FROM macro_observations WHERE series = ? AND period = ?", (series, period))
        return int(n)

    def fred_leftovers(self, using_fred: Iterable[str], *, delete: bool = False) -> dict[str, int]:
        """{chuỗi: số dòng nguồn FRED} của những chuỗi không còn lấy qua FRED (`using_fred` là các chuỗi còn dùng): bốn
        chuỗi có bản quyền đã bỏ, ngày nghỉ FRED tự chép số, bản công bố cũ. `delete` thì xóa hẳn (#84), nhưng dừng với
        ValueError nếu chuỗi đang dùng chưa có số nguồn gốc cho cả lịch sử, vì xóa lúc đó là mất lịch sử."""
        keep = sorted(using_fred)
        with self._connect(write=delete) as c:
            if delete:
                c.lock("macro_observations")
            rows = c.execute("SELECT series, COUNT(*) FROM macro_observations WHERE source = 'fred' GROUP BY series "
                             "ORDER BY series").fetchall()
            left = {r[0]: int(r[1]) for r in rows if r[0] not in keep}
            if delete:
                short = [SERIES[s].name for s in left if s in SERIES and not self._origin_covers(c, s)]
                if short:
                    raise ValueError("chưa lấy lại đủ lịch sử từ nguồn gốc: " + ", ".join(short))
                for series in left:
                    c.execute("DELETE FROM macro_observations WHERE source = 'fred' AND series = ?", (series,))
        return left

    @staticmethod
    def _origin_covers(c: Any, series: str) -> bool:
        """Mọi kỳ đang có nguồn FRED của `series` đều có số nguồn gốc trong 10 ngày quanh kỳ đó (ngày nghỉ thì có ngày kề)."""
        return c.execute("SELECT 1 FROM macro_observations f WHERE f.series = ? AND f.source = 'fred' AND NOT EXISTS ("
                         "SELECT 1 FROM macro_observations o WHERE o.series = f.series AND o.source <> 'fred' "
                         "AND o.period BETWEEN to_char(f.period::date - 10, 'YYYY-MM-DD') AND to_char(f.period::date + 10, 'YYYY-MM-DD')"
                         ") LIMIT 1", (series,)).fetchone() is None

    def save_summary(self, region: str, day: str, payload_hash: str, payload: str, summary: dict, source: str,
                     model: str | None, created: str) -> None:
        """Ghi (hoặc thay bản cùng ngày) tóm tắt của `region`. `summary`: {points, sentences, indicators} (bản cũ không có points)."""
        with self._connect(write=True) as c:
            c.execute("INSERT INTO macro_summaries (region, day, payload_hash, payload, summary, source, model, created) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (region, day) DO UPDATE SET "
                      "payload_hash = EXCLUDED.payload_hash, payload = EXCLUDED.payload, summary = EXCLUDED.summary, "
                      "source = EXCLUDED.source, model = EXCLUDED.model, created = EXCLUDED.created",
                      (region, day, payload_hash, payload, json.dumps(summary, ensure_ascii=False), source, model, created))

    def summary_payload(self, region: str, day: str) -> str | None:
        """Payload (JSON) mà bản tóm tắt mới nhất của `region` có ngày <= `day` được viết từ đó."""
        with self._connect() as c:
            row = c.execute("SELECT payload FROM macro_summaries WHERE region = ? AND day <= ? ORDER BY day DESC LIMIT 1",
                            (region, day)).fetchone()
        return row[0] if row else None

    def summary(self, region: str, day: str) -> dict | None:
        """Bản tóm tắt mới nhất của `region` có ngày <= `day` (không lộ bản viết sau ngày xem)."""
        with self._connect() as c:
            row = c.execute("SELECT day, payload_hash, summary, source, model, created FROM macro_summaries "
                            "WHERE region = ? AND day <= ? ORDER BY day DESC LIMIT 1", (region, day)).fetchone()
        if row is None:
            return None
        body = json.loads(row[2])
        out = {"day": row[0], "hash": row[1], "sentences": body.get("sentences", []),
               "indicators": body.get("indicators", []), "source": row[3], "model": row[4], "created": row[5]}
        if body.get("points"):          # bản v2 trở đi: 3 ý có nhãn sắc thái; bản cũ chỉ có `sentences`
            out["points"] = body["points"]
        return out

    def save_calendar(self, item: str, dates: Iterable[str], *, source: str, start: str, fetched: str) -> tuple[int, int]:
        """Thay lịch của `item` từ ngày `start` bằng `dates` (lịch nguồn có thể dời ngày); ngày trước `start` giữ nguyên.

        Trả (số ngày mới, số ngày bỏ vì nguồn không còn ghi)."""
        keep = sorted({d for d in dates if d >= start})
        with self._connect(write=True) as c:
            c.lock("macro_calendar")
            old = {r[0] for r in c.execute("SELECT release_date FROM macro_calendar WHERE item = ? AND release_date >= ?",
                                           (item, start)).fetchall()}
            gone = old - set(keep)
            for d in gone:
                c.execute("DELETE FROM macro_calendar WHERE item = ? AND release_date = ?", (item, d))
            for d in keep:
                c.execute("INSERT INTO macro_calendar (item, release_date, source, fetched) VALUES (?, ?, ?, ?) "
                          "ON CONFLICT (item, release_date) DO UPDATE SET source = EXCLUDED.source, "
                          "fetched = EXCLUDED.fetched", (item, d, source, fetched))
        return len(set(keep) - old), len(gone)

    def calendar_rows(self, day: str, start: str, end: str) -> list[dict]:
        """Dòng lịch đã lấy về tới hết ngày `day`, ngày phát hành trong [start, end], tăng dần."""
        with self._connect() as c:
            rows = c.execute("SELECT item, release_date, source FROM macro_calendar WHERE fetched <= ? "
                             "AND release_date >= ? AND release_date <= ? ORDER BY release_date, item",
                             (day, start, end)).fetchall()
        return [{"item": r[0], "release_date": r[1], "source": r[2]} for r in rows]

    def record_sync(self, source: str, ran_at: str, status: str, error: str | None = None) -> None:
        """Ghi kết quả đồng bộ gần nhất của `source`: `ok`, `partial` (một phần lỗi) hoặc `failed`.

        `last_ok` chỉ đổi khi lần chạy có lấy được số (`ok`, `partial`), để biết lần thành công cuối dù lần sau lỗi.
        """
        if status not in ("ok", "partial", "failed"):
            raise ValueError(f"trạng thái lạ: {status}")
        ok = ran_at if status != "failed" else None
        with self._connect(write=True) as c:
            c.execute("INSERT INTO macro_sync_status (source, last_run, last_ok, status, error) VALUES (?, ?, ?, ?, ?) "
                      "ON CONFLICT (source) DO UPDATE SET last_run = excluded.last_run, "
                      "last_ok = COALESCE(excluded.last_ok, macro_sync_status.last_ok), status = excluded.status, "
                      "error = excluded.error",
                      (source, ran_at, ok, status, (error or None) and error[:SYNC_ERROR_MAX]))

    def sync_status(self) -> dict[str, dict]:
        """Nguồn -> {last_run, last_ok, status, error} của lần đồng bộ gần nhất."""
        with self._connect() as c:
            rows = c.execute("SELECT source, last_run, last_ok, status, error FROM macro_sync_status").fetchall()
        return {r[0]: {"last_run": r[1], "last_ok": r[2], "status": r[3], "error": r[4]} for r in rows}

    def counts(self) -> dict[str, tuple[int, str | None]]:
        """Chuỗi -> (số kỳ, kỳ mới nhất), cho script in tình trạng."""
        with self._connect() as c:
            rows = c.execute("SELECT series, COUNT(DISTINCT period), MAX(period) FROM macro_observations "
                             "GROUP BY series").fetchall()
        return {r[0]: (int(r[1]), r[2]) for r in rows}
