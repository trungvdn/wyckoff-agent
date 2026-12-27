"""Vĩ mô 2.0 (wyckoff/macro_story.py, #83): câu kết luận theo quy tắc cố định, đường đi GDP và CPI, cán cân, chênh
lệch lãi suất, đường cong lợi suất; không dùng số chưa công bố. Không gọi mạng."""
from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_story as ms
from wyckoff import macro_view as mv
from wyckoff import macro_world as mw
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


def rows(values: list[float], year: int, month: int, step: int = 1) -> list[dict]:
    out = []
    for i, v in enumerate(values):
        n = month - 1 + i * step
        out.append({"period": period_end(year + n // 12, n % 12 + 1), "value": v})
    return out


def obs(series: str, values: list[float], year: int, month: int, step: int = 1, lag: int = 1) -> list[Observation]:
    """Số của từng kỳ, công bố ngày 06 của tháng thứ `lag` sau kỳ."""
    out = []
    for r in rows(values, year, month, step):
        y, m = int(r["period"][:4]), int(r["period"][5:7]) - 1 + lag
        out.append(Observation(series, r["period"], r["value"], "nso", published=f"{y + m // 12}-{m % 12 + 1:02d}-06"))
    return out


def vn(store: MacroStore, day: str) -> dict:
    return ms.vietnam(store, {k: mv.card(store, k, day) for k in mv.CATALOG["vn"]}, day)


def wd(store: MacroStore, day: str) -> dict:
    cards = {k: mv.card(store, k, day) for k in mv.CATALOG["world"]}
    for c in cards.values():
        c["world"] = mw.metric(store, c, day)
    return ms.world(store, cards, day)


@pytest.mark.parametrize("values,expect", [
    ([8.0, 5.0, 6.0, 5.5, 6.2, 7.0], "kinh tế tăng nhanh nhất từ quý I/2025"),
    ([5.0, 5.2, 5.4, 5.6, 7.0], "kinh tế tăng nhanh nhất trong 5 quý"),     # chưa từng cao hơn trong lịch sử
    ([6.0, 6.5, 6.2, 6.4], "kinh tế tăng nhanh hơn quý trước"),
    ([4.0, 6.0, 6.5, 6.2, 6.4, 5.0], "kinh tế tăng chậm nhất từ quý I/2025"),
    ([6.0, 6.0], "kinh tế giữ nhịp tăng của quý trước"),
    ([6.0, -1.0], "kinh tế suy giảm trong quý II/2025"),
    ([6.0], "kinh tế tăng 6,00% trong quý I/2025"),
])
def test_menh_de_tang_truong(values, expect):
    assert ms._growth_clause(rows(values, 2025, 3, 3)) == expect


def test_tang_truong_khong_noi_qua_quy_thieu_so():
    r = rows([9.0, 5.0, 5.1, 5.2, 5.3, 6.0], 2025, 3, 3)
    del r[2]        # thiếu quý III/2025: chỉ so được ba quý cuối, không đủ để nói "nhanh nhất từ"
    assert ms._growth_clause(r) == "kinh tế tăng nhanh hơn quý trước"


def test_ket_luan_viet_nam_va_so_cham(store):
    store.save(obs("vn_gdp_yoy", [6.0, 6.2, 6.4, 6.6, 7.5], 2025, 6, 3) + obs("vn_cpi_yoy", [5.09, 3.14], 2026, 5)
               + [Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16"),
                  Observation("vn_central_rate", "2026-05-20", 25659, "sbv", published="2026-05-20")], fetched="2026-07-06")
    s = vn(store, "2026-07-10")
    assert s["headline"] == "Kinh tế tăng nhanh nhất trong 5 quý, lạm phát tháng 6 hạ nhiệt"
    assert s["lead"] == ("GDP quý II/2026 tăng 7,50% so cùng kỳ. CPI tháng 6 tăng 3,14% so cùng kỳ, tháng 5 là 5,09%. "
                         "Lãi suất tái cấp vốn 4,50%, áp dụng từ 19/06/2023.")
    assert s["caveat"] == "Chưa kết luận về tỷ giá (số dừng ở 20/05/2026)."
    # nửa năm sau không có số mới: không kết luận từ số cũ
    old = vn(store, "2027-01-20")
    assert old["headline"] == "Chưa đủ số mới để kết luận về kinh tế Việt Nam" and "tăng trưởng" in old["caveat"]


def test_chua_co_so_thi_khong_loi(store):
    s = vn(store, "2026-07-10")
    assert s["path"] is None and s["trade"] is None and s["caveat"] is None and s["lead"] == ""
    w = wd(store, "2026-07-10")
    assert w["headline"] == "Chưa đủ số để so với 5 năm qua" and w["gap"] is None and w["curve"] is None


def test_duong_di_gdp_cpi_chi_quy_du_ba_thang():
    gdp = rows([5.0, 6.0, 7.0, 8.0, 9.0], 2025, 3, 3)
    cpi = rows([3.0, 3.0, 3.3] * 4 + [4.0, 4.0], 2025, 1)      # quý I/2026 mới có hai tháng CPI
    p = ms.gdp_cpi_path(gdp, cpi)
    assert [x["period"] for x in p["points"]] == [r["period"] for r in gdp[:4]]
    assert p["points"][0] == {"period": "2025-03-31", "gdp": 5.0, "cpi": 3.1}
    assert p["median"] == {"gdp": 6.5, "cpi": 3.1, "n": 4}
    assert ms.gdp_cpi_path(gdp[:3], cpi) is None               # dưới 4 quý thì không vẽ
    assert ms.gdp_cpi_path([gdp[0], *gdp[2:]], cpi) is None    # thiếu quý II: không nối qua quý trống


def test_can_can_doi_chieu():
    exp = rows([40000.0] * 3 + [30000.0] * 4 + [50000.0, 65320.0], 2026, 3)
    imp = rows([35000.0] * 7 + [42690.0, 61080.0], 2026, 3)
    t = ms.trade(exp, imp)
    assert t["title"] == "Xuất siêu trở lại từ tháng 10, sau bốn tháng nhập siêu"
    assert t["text"] == ("Xuất khẩu và nhập khẩu cùng lên cao nhất 9 tháng. "
                         "Thặng dư tháng 11 là 4,24 tỷ USD, thấp hơn 7,31 tỷ USD của tháng 10.")
    assert t["rows"][-1]["balance"] == 4.24
    assert ms.trade(exp[3:], imp[3:])["title"] == "Chuyển sang xuất siêu từ tháng 10, sau ít nhất bốn tháng nhập siêu"
    assert ms.trade(imp, rows([30000.0] * 9, 2026, 3))["title"] == "Xuất siêu ít nhất chín tháng liên tiếp"
    assert ms.trade(exp[-3:], imp[-3:]) is None


def test_chenh_lech_lai_suat_voi_fed():
    refi = [{"period": "2023-06-19", "value": 4.5}]
    fed = rows([3.64] * 12 + [4.14], 2025, 12)
    g = ms.rate_gap(refi, fed, "2026-12-31")
    assert g["title"] == "Lãi suất Việt Nam chỉ còn cao hơn Mỹ 0,36 điểm %"
    assert g["text"].startswith("Một năm trước Việt Nam cao hơn 0,86 điểm %.") and len(g["rows"]) == 13
    assert ms.rate_gap(refi, rows([4.5] * 12 + [5.33], 2025, 12), "2026-12-31")["title"] == "Lãi suất Việt Nam thấp hơn Mỹ 0,83 điểm %"
    assert ms.rate_gap(refi, [], "2026-12-31") is None


def test_duong_cong_loi_suat_dung_phien_chung():
    def two(ago: float, now: float) -> list[dict]:
        return [{"period": "2025-12-16", "value": ago}, {"period": "2026-12-16", "value": now}]
    s = {"us_3m": two(3.64, 4.39), "us_2y": two(3.48, 4.71), "us_10y": [*two(4.15, 4.90), {"period": "2026-12-17", "value": 5.5}]}
    c = ms.yield_curve(s)
    assert (c["now"], c["ago"]) == ("2026-12-16", "2025-12-16")          # 17/12 mới có một kỳ hạn: không dùng
    assert c["title"] == "Lợi suất Mỹ tăng ở cả ba kỳ hạn sau một năm"
    assert c["text"] == "Kỳ hạn 2 năm tăng nhiều nhất, 123 bps. Chênh lệch 10 năm trừ 2 năm thu hẹp còn 19 bps, từ 67 bps."
    s["us_2y"] = two(4.80, 5.10)
    assert "đảo ngược" in ms.yield_curve(s)["text"]
    assert ms.yield_curve({"us_3m": two(1, 2)}) is None


@pytest.mark.parametrize("pct,expect", [
    ({"us_10y": 95, "usd_broad": 89, "brent": 82}, "Lợi suất Mỹ và đồng USD cùng ở vùng cao của 5 năm"),
    ({"us_10y": 95, "brent": 10}, "Lợi suất Mỹ ở vùng cao, giá dầu ở vùng thấp của 5 năm"),
    ({"brent": 10, "usd_broad": 50}, "Giá dầu ở vùng thấp của 5 năm"),
    ({"brent": 50}, None),
])
def test_tieu_de_the_gioi_theo_phan_vi(pct, expect):
    cards = {k: {"latest": {"value": 1.0}, "freshness": {"state": "new"}, "world": {"pct5y": {"pct": v}}} for k, v in pct.items()}
    assert ms._world_headline(cards)[0] == expect


def test_khong_dung_so_chua_cong_bo(store):
    """Không look-ahead: kết quả tại một ngày không đổi khi thêm số công bố về sau, kể cả số sửa lại kỳ cũ."""
    refi = [Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16")]
    base = (obs("vn_gdp_yoy", [6.0, 6.2, 6.4, 6.6, 7.5], 2025, 6, 3) + refi
            + obs("vn_cpi_yoy", [3.0 + i % 4 * 0.2 for i in range(18)], 2025, 1)
            + obs("vn_exports", [40000.0 + 300 * i for i in range(18)], 2025, 1)
            + obs("vn_imports", [41000.0 + 200 * i for i in range(18)], 2025, 1)
            + [o for k in ("us_fed_rate", "us_3m", "us_2y", "us_10y") for o in obs(k, [3.5 + i * 0.05 for i in range(18)], 2025, 1)])
    store.save(base, fetched="2026-07-06")
    day = "2026-07-10"
    before = json.dumps([vn(store, day), wd(store, day)], sort_keys=True)
    late = [Observation(o.series, o.period, o.value * 3, o.source, published="2026-08-06") for o in base if o.series != "vn_refi_rate"]
    new = obs("vn_gdp_yoy", [1.0], 2026, 9) + obs("vn_cpi_yoy", [9.9], 2026, 7) + obs("us_10y", [9.9], 2026, 7)
    store.save(late + new, fetched="2026-10-06")
    assert json.dumps([vn(store, day), wd(store, day)], sort_keys=True) == before
    assert json.dumps([vn(store, "2026-10-10"), wd(store, "2026-10-10")], sort_keys=True) != before


def test_api_co_phan_mo_dau(pg_env, db):
    client = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    assert set(client.get("/api/macro?region=vn").json()["story"]) == {"headline", "lead", "caveat", "path", "trade", "position"}
    assert set(client.get("/api/macro?region=world").json()["story"]) == {"headline", "lead", "moves", "caveat", "gap", "curve"}
