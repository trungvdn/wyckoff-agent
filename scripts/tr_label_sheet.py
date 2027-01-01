"""Bộ ảnh gán nhãn Trading Range (#116, docs/trading-range.md#bộ-nhãn-chuyên-gia). Không đọc kết quả của engine nào.

    python scripts/tr_label_sheet.py select                     # chốt mẫu 150 ảnh và bản chụp OHLCV, chỉ chạy một lần
    python scripts/tr_label_sheet.py render --split dev         # 60 ảnh development, trang xem và file nhãn trống
    python scripts/tr_label_sheet.py check --split dev          # kiểm tra file nhãn đã điền, chỗ lệch quy ước
    python scripts/tr_label_sheet.py second                     # 24 ảnh development cho lượt gán độc lập; `check --second` kiểm tra
    python scripts/tr_label_sheet.py adjudicate                 # trang phân xử hai lượt; `check --final` kiểm tra bản chốt
    python scripts/tr_label_sheet.py rest                       # trang vẽ các ảnh development còn lại; `check --rest` kiểm tra

Mọi thứ nằm ở `data/tr_labels/` (không commit). `mau.csv` ghi mã và ngày của từng ảnh: người gán nhãn không mở file này.
`select` từ chối chạy lại khi mẫu đã chốt; `render` không ghi đè file nhãn đã có.
"""
from __future__ import annotations

import argparse
import csv
import html
import io
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.data.cache import cache_path, load_cache, save_cache  # noqa: E402

SEED = 116
BARS = 250                   # số nến trên một ảnh
TREND_BARS = 60              # hiệu suất hướng để chia ba nhóm
MIN_HISTORY = 310            # mã thường: đủ 250 nến trên ảnh và phần khởi động của engine
MIN_HISTORY_EXAMPLE = 120    # mã ví dụ niêm yết muộn (GEL, DSE, GEE): ảnh ngắn hơn
MIN_GAP = 40                 # khoảng cách tối thiểu giữa hai ngày của cùng một mã, phiên
MIN_VALUE = 0.5              # giá trị giao dịch trung vị 250 phiên, tỷ đồng
PER_SYMBOL = 3
GROUPS = ("thấp", "vừa", "cao")
EXAMPLES = ("VRE", "ACB", "GEX", "HCM", "VIB", "GEE", "DSE", "HDG", "GEL")
EXAMPLE_YEAR = ("2026-01-01", "2026-12-31")


@dataclass(frozen=True)
class Split:
    prefix: str
    symbols: int
    start: str
    end: str


SPLITS = {"dev": Split("DEV", 20, "2018-01-01", "2022-12-31"),
          "val": Split("VAL", 15, "2023-01-01", "2024-12-31"),
          "holdout": Split("HOLD", 15, "2025-01-01", "2026-12-31")}

LABEL_COLUMNS = ("anh", "ket_qua", "bat_dau_tu", "bat_dau_den", "ket_thuc", "ho_tro_tu", "ho_tro_den", "khang_cu_tu",
                 "khang_cu_den", "vai_tro", "do_chac", "ghi_chu")
RESULTS = ("co", "khong", "khong-ro")
ROLES = ("chinh", "boi-canh", "da-ket-thuc", "dang-hinh-thanh")
CERTAINTY = ("cao", "vua", "thap")


# --- Chọn mẫu ---------------------------------------------------------------------------------------------------------

def candidates(df: pd.DataFrame, periods: list[tuple[str, str]], min_history: int) -> pd.DataFrame:
    """Các phiên chọn được của một mã: `pos`, `eff` (hiệu suất hướng 60 phiên). Chỉ dùng dữ liệu tới phiên đó."""
    close = df["close"]
    path = close.diff().abs().rolling(TREND_BARS).sum()
    eff = (close - close.shift(TREND_BARS)).abs() / path.where(path > 0)
    value = (close * df["volume"]).rolling(BARS, min_periods=min(BARS, min_history)).median() / 1e6
    pos = np.arange(len(df))
    in_period = np.zeros(len(df), dtype=bool)
    for start, end in periods:
        in_period |= (df.index >= start) & (df.index <= end)
    ok = in_period & (pos >= min_history - 1) & (value >= MIN_VALUE).to_numpy() & eff.notna().to_numpy()
    return pd.DataFrame({"pos": pos[ok], "eff": eff.to_numpy()[ok]}, index=df.index[ok])


def pick_dates(pool: pd.DataFrame, cuts: tuple[float, float], rng: np.random.Generator,
               first: tuple[str, str] | None = None) -> list[tuple[pd.Timestamp, str]] | None:
    """Ba ngày cách nhau từ `MIN_GAP` phiên, mỗi nhóm một ngày nếu được. `first`: một ngày phải nằm trong khoảng này."""
    group = np.digitize(pool["eff"], cuts)
    pos = pool["pos"].to_numpy()
    in_first = np.ones(len(pool), bool) if first is None else np.asarray((pool.index >= first[0]) & (pool.index <= first[1]))
    for balanced in (True, False):
        for _ in range(300):
            chosen: list[int] = []
            for k, g in enumerate(rng.permutation(len(GROUPS))[:PER_SYMBOL]):
                ok = in_first.copy() if k == 0 else np.ones(len(pool), bool)
                if balanced:
                    ok &= group == g
                for c in chosen:
                    ok &= np.abs(pos - pos[c]) >= MIN_GAP
                if not ok.any():
                    break
                chosen.append(int(rng.choice(np.flatnonzero(ok))))
            if len(chosen) == PER_SYMBOL:
                return [(pool.index[c], GROUPS[group[c]]) for c in chosen]
    return None


def select(frames: dict[str, pd.DataFrame], seed: int = SEED) -> pd.DataFrame:
    """Mẫu của cả ba tập, không mã nào ở hai tập. Thứ tự ảnh xáo trộn nên số ảnh không nói gì về mã hay ngày."""
    rng = np.random.default_rng(seed)
    free = [str(s) for s in rng.permutation(sorted(set(frames) - set(EXAMPLES)))]
    rows: list[dict] = []
    for name, split in SPLITS.items():
        period = [(split.start, split.end)]
        pools = {s: candidates(frames[s], period, MIN_HISTORY) for s in free}
        cuts = tuple(np.quantile(np.concatenate([p["eff"].to_numpy() for p in pools.values()]), [1 / 3, 2 / 3]))
        picked: dict[str, list[tuple[pd.Timestamp, str]]] = {}
        if name == "dev":
            for s in EXAMPLES:
                dates = pick_dates(candidates(frames[s], [*period, EXAMPLE_YEAR], MIN_HISTORY_EXAMPLE), cuts, rng, EXAMPLE_YEAR)
                if dates is None:
                    raise ValueError(f"{s}: không đủ {PER_SYMBOL} ngày cách nhau {MIN_GAP} phiên")
                picked[s] = dates
        for s in free:
            if len(picked) == split.symbols:
                break
            dates = pick_dates(pools[s], cuts, rng) if len(pools[s]) else None
            if dates is not None:
                picked[s] = dates
        if len(picked) < split.symbols:
            raise ValueError(f"Tập {name}: chỉ có {len(picked)} mã đủ dữ liệu, cần {split.symbols}")
        free = [s for s in free if s not in picked]
        items = [(s, d, g) for s, dates in picked.items() for d, g in dates]
        rows += [{"tap": name, "anh": f"{split.prefix}-{i:02d}", "ma": items[k][0], "ngay": f"{items[k][1]:%Y-%m-%d}",
                  "nhom": items[k][2]} for i, k in enumerate(rng.permutation(len(items)), 1)]
    return pd.DataFrame(rows)


def load_universe(cache_dir: Path, symbols_csv: Path) -> dict[str, pd.DataFrame]:
    """Cổ phiếu đang ở HOSE có trong cache. Trước khi sang HOSE một số mã ở HNX, UPCOM nên nến cũ có thể vượt 7%."""
    info = pd.read_csv(symbols_csv, dtype=str)
    hose = info[(info["exchange"] == "HOSE") & info["old_exchange"].isna()]["symbol"]
    frames = {}
    for s in sorted(set(hose) | set(EXAMPLES)):
        df = load_cache(cache_path(cache_dir, s))
        if df is not None:
            frames[s] = df[df["close"] > 0]
    return frames


# --- Vẽ ảnh -----------------------------------------------------------------------------------------------------------

W, H = 1600, 860
LEFT, RIGHT, TOP, PRICE_BOTTOM, VOL_TOP, VOL_BOTTOM = 20, 1530, 44, 660, 690, 815


def scaled(df: pd.DataFrame) -> pd.DataFrame:
    """250 nến cuối, giá quy về 100 ở close cuối; khối lượng theo phần trăm của phiên lớn nhất trên ảnh."""
    d = df.iloc[-BARS:].copy()
    # Nguồn có vài giá mở cửa sai hẳn (35,71 khi cao nhất phiên 4,37); chỉ sửa trên ảnh, bản chụp giữ nguyên
    d["open"] = d["open"].clip(d[["low", "close"]].min(axis=1), d[["high", "close"]].max(axis=1))
    d[["open", "high", "low", "close"]] *= 100 / d["close"].iloc[-1]
    d["volume"] *= 100 / max(d["volume"].max(), 1)
    return d


def price_step(span: float) -> float:
    return next(s for s in (0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 1e9) if span / s <= 16)


def chart_svg(name: str, df: pd.DataFrame) -> str:
    """Ảnh một phiên đánh giá. Chỉ nhận dữ liệu tới phiên đó; không ghi mã, ngày hay giá thật."""
    d = scaled(df)
    n = len(d)
    lo, hi = float(d["low"].min()), float(d["high"].max())
    pad = (hi - lo) * 0.03 or 1
    lo, hi = lo - pad, hi + pad
    slot = (RIGHT - LEFT) / BARS

    def x(session: int) -> float:
        return LEFT + (session + BARS - 0.5) * slot

    def y(p: float) -> float:
        return TOP + (hi - p) / (hi - lo) * (PRICE_BOTTOM - TOP)

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" data-slot="{slot:.4f}" data-lo="{lo:.4f}" data-hi="{hi:.4f}" data-n="{n}" '
           'font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#3c4043">',
           f'<rect width="{W}" height="{H}" fill="#ffffff"/>',
           f'<text x="{LEFT}" y="26" font-size="18" font-weight="600" fill="#202124">{html.escape(name)}</text>',
           f'<text x="{LEFT + 90}" y="26">Close cuối = 100. Trục ngang: số phiên lùi, 0 là phiên cuối. Nến rỗng: tăng; nến đặc: giảm.</text>']
    step = price_step(hi - lo)
    for k in range(int(np.ceil(lo / step)), int(np.floor(hi / step)) + 1):
        p = k * step
        out.append(f'<path d="M{LEFT} {y(p):.1f}H{RIGHT}" stroke="#e3e6ea"/>'
                   f'<text x="{RIGHT + 8}" y="{y(p) + 4:.1f}">{p:g}</text>'.replace(f">{p:g}<", f">{f'{p:g}'.replace('.', ',')}<"))
    for s in range(-(BARS // 10) * 10 + 10, 1, 10):
        out.append(f'<path d="M{x(s):.1f} {TOP}V{VOL_BOTTOM}" stroke="{"#d5d9de" if s % 50 == 0 else "#eef0f2"}"/>')
        if s % 20 == 0:
            out.append(f'<text x="{x(s):.1f}" y="{VOL_BOTTOM + 20}" text-anchor="middle">{str(s).replace("-", "−")}</text>')
    out.append(f'<path d="M{LEFT} {VOL_BOTTOM}H{RIGHT}" stroke="#9aa0a6"/><text x="{LEFT}" y="{VOL_TOP - 6}">Khối lượng</text>')
    width = slot * 0.68
    for i, r in enumerate(d.itertuples()):
        cx, up = x(i - n + 1), r.close >= r.open
        color = "#0b7a53" if up else "#c0343a"
        top, bottom = y(max(r.open, r.close)), y(min(r.open, r.close))
        vol = r.volume / 100 * (VOL_BOTTOM - VOL_TOP)
        out.append(f'<path d="M{cx:.1f} {y(r.high):.1f}V{top:.1f}M{cx:.1f} {bottom:.1f}V{y(r.low):.1f}" stroke="{color}"/>'
                   f'<rect x="{cx - width / 2:.1f}" y="{top:.1f}" width="{width:.1f}" height="{max(bottom - top, 1):.1f}" '
                   f'fill="{"#ffffff" if up else color}" stroke="{color}"/>'
                   f'<rect x="{cx - width / 2:.1f}" y="{VOL_BOTTOM - vol:.1f}" width="{width:.1f}" height="{vol:.1f}" fill="#a3abb5"/>')
    out.append("</svg>")
    return "".join(out)


PAGE = """<!doctype html><html lang="vi"><meta charset="utf-8"><title>Ảnh gán nhãn Trading Range</title>
<style>body{margin:0;font:15px "Segoe UI",Arial,sans-serif;color:#202124;background:#fff}
header{display:flex;gap:12px;align-items:center;padding:8px 20px;border-bottom:1px solid #d5d9de;flex-wrap:wrap}
button,select{font:inherit;padding:5px 12px}#read{margin-left:auto;font-variant-numeric:tabular-nums;min-width:21em;text-align:right}
main svg{display:none;width:100%;height:auto;max-height:calc(100vh - 56px);cursor:crosshair}main svg.on{display:block}</style>
<header><button id="prev">Ảnh trước</button><select id="pick" aria-label="Chọn ảnh"></select><button id="next">Ảnh sau</button>
<span>Phím ← → để chuyển ảnh</span><output id="read">Rê chuột lên biểu đồ để đọc phiên và giá</output></header>
<main>__CHARTS__</main>
<script>
const A=[...document.querySelectorAll("main svg")],pick=document.getElementById("pick"),read=document.getElementById("read");
const NS="http://www.w3.org/2000/svg",L=__LEFT__,R=__RIGHT__,T=__TOP__,B=__BOTTOM__,N=__BARS__;let at=0;
const num=v=>v.toLocaleString("vi-VN",{minimumFractionDigits:1,maximumFractionDigits:1});
A.forEach((s,i)=>{pick.add(new Option(s.querySelector("text").textContent,i));
const c=document.createElementNS(NS,"path");c.setAttribute("stroke","#1a56b0");c.setAttribute("stroke-dasharray","4 3");c.setAttribute("fill","none");s.append(c);
s.onmousemove=e=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());
if(p.x<L||p.x>R||p.y<T||p.y>B)return;const w=+s.dataset.slot,k=Math.min(0,Math.max(1-N,Math.ceil((p.x-L)/w)-N)),lo=+s.dataset.lo,hi=+s.dataset.hi;
c.setAttribute("d",`M${L+(k+N-.5)*w} ${T}V__VOL__M${L} ${p.y}H${R}`);read.textContent=`Phiên ${String(k).replace("-","−")}  ·  Giá ${num(hi-(p.y-T)/(B-T)*(hi-lo))}`}});
function show(i){A[at].classList.remove("on");at=(i+A.length)%A.length;A[at].classList.add("on");pick.value=at;location.hash=pick.options[at].text}
pick.onchange=()=>show(+pick.value);document.getElementById("prev").onclick=()=>show(at-1);document.getElementById("next").onclick=()=>show(at+1);
onkeydown=e=>{if(e.target===pick)return;if(e.key==="ArrowLeft")show(at-1);if(e.key==="ArrowRight")show(at+1)};
show(Math.max(0,[...pick.options].findIndex(o=>"#"+o.text===location.hash)));
</script></html>"""


def page(charts: list[str]) -> str:
    return _fill(PAGE, charts, {})


def draw_page(charts: list[str], file: str, refs: dict[str, str] | None = None) -> str:
    """Trang vẽ nhãn. `refs`: CSV của hai bản A, B để phân xử và `preset` là các ảnh điền sẵn."""
    data = json.dumps(refs, ensure_ascii=False).replace("<", "\\u003c")
    return _fill(DRAW_PAGE.read_text(encoding="utf-8"), charts, {"KEY": "tr-" + Path(file).stem, "FILE": file, "REFS": data})


def _fill(out: str, charts: list[str], extra: dict[str, str]) -> str:
    for key, value in {"LEFT": LEFT, "RIGHT": RIGHT, "TOP": TOP, "BOTTOM": PRICE_BOTTOM, "VOL": VOL_BOTTOM, "BARS": BARS, "COLUMNS": ";".join(LABEL_COLUMNS), **extra}.items():
        out = out.replace(f"__{key}__", str(value))
    return out.replace("__CHARTS__", "\n".join(charts))


def blank_labels(names: list[str]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";", lineterminator="\r\n")
    w.writerow(LABEL_COLUMNS)
    w.writerows([n] + [""] * (len(LABEL_COLUMNS) - 1) for n in names)
    return buf.getvalue()


# --- Kiểm tra nhãn ----------------------------------------------------------------------------------------------------

def check_labels(text: str, names: list[str]) -> tuple[list[str], int]:
    """Lỗi trong file nhãn và số ảnh đã điền. Ảnh để trống `ket_qua` là chưa gán, không phải lỗi."""
    delimiter = ";" if ";" in text.split("\n", 1)[0] else ","
    rows = list(csv.DictReader(io.StringIO(text), delimiter=delimiter))
    if not rows or not set(LABEL_COLUMNS) <= set(rows[0]):
        return [f"Thiếu cột; cần đủ: {', '.join(LABEL_COLUMNS)}"], 0
    errors: list[str] = []
    by_image: dict[str, list[dict[str, str]]] = {}
    for line, raw in enumerate(rows, 2):
        row = {c: (raw[c] or "").strip().replace("−", "-") for c in LABEL_COLUMNS}
        if not any(row.values()):
            continue
        where = f"Dòng {line} ({row['anh'] or 'không có tên ảnh'})"
        if row["anh"] not in names:
            errors.append(f"{where}: tên ảnh không có trong tập")
            continue
        detail = [c for c in LABEL_COLUMNS[2:-1] if row[c]]
        if not row["ket_qua"]:
            if detail:
                errors.append(f"{where}: có số liệu nhưng chưa ghi ket_qua")
            continue
        by_image.setdefault(row["anh"], []).append(row)
        if row["ket_qua"] not in RESULTS:
            errors.append(f"{where}: ket_qua phải là {', '.join(RESULTS)}")
        elif row["ket_qua"] != "co":
            if detail:
                errors.append(f"{where}: ket_qua là {row['ket_qua']} thì để trống {', '.join(detail)}")
        else:
            errors += [f"{where}: {e}" for e in _range_errors(row)]
    for name, group in by_image.items():
        if len(group) > 1 and any(r["ket_qua"] != "co" for r in group):
            errors.append(f"{name}: vừa có range vừa ghi không có hoặc không rõ")
        if sum(r["vai_tro"] == "chinh" for r in group) > 1:
            errors.append(f"{name}: chỉ được một range chính")
    return errors, len(by_image)


def _range_errors(row: dict[str, str]) -> list[str]:
    values: dict[str, float] = {}
    errors = []
    sessions = ("bat_dau_tu", "bat_dau_den") + (() if row["ket_thuc"] == "con" else ("ket_thuc",))
    prices = ("ho_tro_tu", "ho_tro_den", "khang_cu_tu", "khang_cu_den")
    for c in sessions + prices:
        try:
            values[c] = int(row[c]) if c in sessions else float(row[c].replace(",", "."))
        except ValueError:
            errors.append(f"{c} phải là số" + (" phiên hoặc con" if c == "ket_thuc" else " phiên" if c in sessions else ""))
    errors += [f"{c} phải từ {1 - BARS} tới 0" for c in sessions if c in values and not 1 - BARS <= values[c] <= 0]
    for order, message in ((sessions, "cần bat_dau_tu <= bat_dau_den <= ket_thuc"), (prices, "cần hỗ trợ từ <= đến < kháng cự từ <= đến")):
        v = [values[c] for c in order if c in values]
        if len(v) == len(order) and (v != sorted(v) or (order is prices and not 0 < v[0] <= v[1] < v[2])):
            errors.append(message)
    errors += [f"{c} phải là {', '.join(allowed)}" for c, allowed in (("vai_tro", ROLES), ("do_chac", CERTAINTY)) if row[c] not in allowed]
    return errors


# --- Đối chiếu quy ước (docs/trading-range.md#quy-ước-gán-nhãn) ---------------------------------------------------------

RECENT = 20                  # close gần nhất để xét vai trò
REVIEW_BARS = 60             # đoạn cuối ảnh mà nhãn phải ghi đủ mọi TR
OUTSIDE = 3                  # số close ngoài vùng sau `ket_thuc` để gọi là đã kết thúc


def tests_of(bars: pd.DataFrame, support: float, resistance: float) -> tuple[int, int]:
    """Số lần thử riêng ở hai biên: chạm vùng rồi giá phải về qua giữa range mới được tính lần tiếp theo cùng phía."""
    mid = (support + resistance) / 2
    low_ready = high_ready = True
    low_tests = high_tests = 0
    for b in bars.itertuples():
        if b.low <= support and low_ready:
            low_tests, low_ready = low_tests + 1, False
        if b.high >= resistance and high_ready:
            high_tests, high_ready = high_tests + 1, False
        low_ready, high_ready = low_ready or b.close >= mid, high_ready or b.close <= mid
    return low_tests, high_tests


def review_notes(text: str, charts: dict[str, pd.DataFrame]) -> list[str]:
    """Chỗ nhãn lệch quy ước, để người gán xem lại. Chỉ đọc nhãn và nến trên ảnh, không đọc engine, không sửa nhãn.

    `text` phải qua `check_labels` trước; `charts`: nến đã quy về 100 (`scaled`) theo tên ảnh.
    """
    df = pd.read_csv(io.StringIO(text), sep=None, engine="python", dtype=str).fillna("")
    notes = []
    for name, g in df[df["ket_qua"] == "co"].groupby("anh"):
        d, rows = charts[name], []
        for r in g.itertuples():
            s_lo, s_hi, r_lo, r_hi = (float(v.replace(",", ".")) for v in (r.ho_tro_tu, r.ho_tro_den, r.khang_cu_tu, r.khang_cu_den))
            still = r.ket_thuc == "con"
            end = 0 if still else int(r.ket_thuc.replace("−", "-"))
            start = int(r.bat_dau_tu.replace("−", "-"))
            pos = np.arange(len(d)) - len(d) + 1
            inside = d["close"].between(s_lo, r_hi).to_numpy()
            where = f"{name} (từ {start}, {r.vai_tro})"
            low_tests, high_tests = tests_of(d[(pos >= start) & (pos <= end)], s_hi, r_lo)
            enough = min(low_tests, high_tests) >= 2
            rows.append((r.vai_tro, still, end))
            if not enough and r.vai_tro != "dang-hinh-thanh":
                notes.append(f"{where}: mới thấy {low_tests} lần thử hỗ trợ, {high_tests} lần thử kháng cự; cần 2 mỗi phía")
            recent = inside[-RECENT:].sum()
            if r.vai_tro == "chinh" and recent < RECENT / 2:
                notes.append(f"{where}: chỉ {recent}/{RECENT} close gần nhất trong vùng")
            if r.vai_tro == "boi-canh" and enough and recent >= RECENT / 2 and not (g["vai_tro"] == "chinh").any():
                notes.append(f"{where}: còn mở, {recent}/{RECENT} close gần nhất trong vùng mà ảnh không có TR chính")
            if still and not inside[-OUTSIDE:].any():
                notes.append(f"{where}: ghi con nhưng {OUTSIDE} close cuối đều ngoài vùng")
            if not still and (~inside[pos > end][:10]).sum() < OUTSIDE:
                notes.append(f"{where}: kết thúc {end} nhưng sau đó chưa đủ {OUTSIDE} close ngoài vùng")
            if (r.vai_tro == "da-ket-thuc") == still:
                notes.append(f"{where}: vai trò và ket_thuc không khớp nhau")
        if all(end < -REVIEW_BARS for _, _, end in rows):
            notes.append(f"{name}: không có TR nào trong {REVIEW_BARS} phiên cuối, xác nhận là không có thật")
    return notes


# --- Lệnh -------------------------------------------------------------------------------------------------------------

def run_select(out: Path, cache_dir: Path) -> str:
    if (out / "mau.csv").exists():
        sys.exit(f"Mẫu đã chốt ở {out / 'mau.csv'}, không chọn lại.")
    frames = load_universe(cache_dir, ROOT / "config" / "symbols.csv")
    sample = select(frames)
    for symbol, g in sample.groupby("ma"):
        # Chỉ chụp tới ngày đánh giá cuối của mã: bản chụp không chứa dữ liệu không dùng tới
        save_cache(frames[symbol].loc[:g["ngay"].max()], cache_path(out / "ohlcv", symbol))
    sample.to_csv(out / "mau.csv", index=False, encoding="utf-8")
    return "\n".join(f"{t}: {len(g)} ảnh, {g['ma'].nunique()} mã, nhóm " + ", ".join(f"{k} {(g['nhom'] == k).sum()}" for k in GROUPS)
                     for t, g in sample.groupby("tap", sort=False))


SECOND_ROUND = 24
SECOND_FILE = "nhan-lan2.csv"        # tên khác lượt một để lưu từ trình duyệt không ghi đè nhầm
FINAL_FILE = "nhan-chot.csv"          # bản chốt sau khi phân xử hai lượt
REST_FILE = "nhan-con-lai.csv"       # 36 ảnh Development còn lại, vẽ theo quy ước sau phân xử
DRAW_PAGE = ROOT / "scripts" / "tr_label_draw.html"   # trang vẽ nhãn, cùng phần thay thế với `PAGE`
REVEALED = ("DEV-01", "DEV-18")      # đã lộ mã khi kiểm tra dữ liệu


def second_round(sample: pd.DataFrame) -> list[str]:
    """Ảnh Development cho lượt gán độc lập: đều ba nhóm, chọn bằng hạt giống, không nhìn nhãn lượt một."""
    pool = sample[(sample["tap"] == "dev") & ~sample["anh"].isin(REVEALED)].sort_values("anh")
    rng = np.random.default_rng(SEED + 2)
    names = [n for g in GROUPS for n in rng.choice(pool.loc[pool["nhom"] == g, "anh"].to_numpy(), SECOND_ROUND // len(GROUPS), replace=False)]
    return [str(n) for n in rng.permutation(names)]


def charts_of(out: Path, sample: pd.DataFrame, names: list[str]) -> list[str]:
    at = sample.set_index("anh")
    return [chart_svg(n, load_cache(cache_path(out / "ohlcv", at.loc[n, "ma"])).loc[:at.loc[n, "ngay"]]) for n in names]


def rows_of(text: str, names: list[str]) -> dict[str, list[list[str]]]:
    """Dòng của từng ảnh trong một file nhãn, giữ nguyên chữ người gán ghi."""
    out: dict[str, list[list[str]]] = {n: [] for n in names}
    for r in csv.DictReader(io.StringIO(text), delimiter=";"):
        if r["anh"] in out and r["ket_qua"]:
            out[r["anh"]].append([(r[c] or "").strip().replace("−", "-") for c in LABEL_COLUMNS])
    return out


def compare_rounds(first: str, second: str, names: list[str], agreed: set[str], seed: int = SEED + 3) -> tuple[list[str], dict[str, str]]:
    """Thứ tự ảnh (khác nhau trước) và ba CSV cho trang phân xử. Bản A, B đổi chỗ ngẫu nhiên theo ảnh."""
    one, two = rows_of(first, names), rows_of(second, names)
    flip = np.random.default_rng(seed).random(len(names)) < 0.5
    sides = {"A": {n: two[n] if f else one[n] for n, f in zip(names, flip)}, "B": {n: one[n] if f else two[n] for n, f in zip(names, flip)},
             "preset": {n: two[n] for n in names if n in agreed}}
    order = [n for n in names if n not in agreed] + [n for n in names if n in agreed]

    def text(rows: dict[str, list[list[str]]]) -> str:
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";", lineterminator="\r\n")
        w.writerow(LABEL_COLUMNS)
        for n in order:
            w.writerows(rows.get(n, []))
        return buf.getvalue()
    return order, {k: text(v) for k, v in sides.items()}


def run_adjudicate(out: Path) -> str:
    from tr_eval import match, read_labels
    sample = pd.read_csv(out / "mau.csv")
    names, paths = second_round(sample), (out / "dev" / "nhan.csv", out / "dev" / "lan2" / SECOND_FILE)
    dev = sorted(sample[sample["tap"] == "dev"]["anh"])
    one, two = read_labels(paths[0], dev), read_labels(paths[1], names)
    agreed = set()
    for n in names:
        if one[n] is None or two[n] is None:
            continue
        pairs = match(one[n], two[n])
        if len(pairs) == len(one[n]) == len(two[n]) and all(one[n][i].role == two[n][j].role for i, j in pairs.items()):
            agreed.add(n)
    order, refs = compare_rounds(*(p.read_text(encoding="utf-8-sig") for p in paths), names, agreed)
    folder = out / "dev" / "phan-xu"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "xem-anh.html").write_text(draw_page(charts_of(out, sample, order), FINAL_FILE, refs), encoding="utf-8")
    return (f"{len(order) - len(agreed)} ảnh cần phân xử, {len(agreed)} ảnh hai lượt giống nhau đã điền sẵn: {', '.join(sorted(agreed)) or 'không'}\n"
            f"Trang: {folder / 'xem-anh.html'}\nLưu ra: {folder / FINAL_FILE}")


def run_second(out: Path) -> str:
    sample = pd.read_csv(out / "mau.csv")
    names, folder = second_round(sample), out / "dev" / "lan2"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "xem-anh.html").write_text(draw_page(charts_of(out, sample, names), SECOND_FILE), encoding="utf-8")
    labels = folder / SECOND_FILE
    kept = labels.exists()
    if not kept:
        labels.write_text(blank_labels(names), encoding="utf-8-sig", newline="")
    return f"{len(names)} ảnh ở {folder / 'xem-anh.html'}\nFile nhãn: {labels}" + (" (giữ bản đã có)" if kept else "")


def rest_of(sample: pd.DataFrame) -> list[str]:
    """Ảnh Development chưa có trong lượt hai, xáo trộn bằng hạt giống."""
    names = sorted(set(sample.loc[sample["tap"] == "dev", "anh"]) - set(second_round(sample)))
    return [str(n) for n in np.random.default_rng(SEED + 4).permutation(names)]


def run_rest(out: Path) -> str:
    sample, folder = pd.read_csv(out / "mau.csv"), out / "dev" / "con-lai"
    names = rest_of(sample)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "xem-anh.html").write_text(draw_page(charts_of(out, sample, names), REST_FILE), encoding="utf-8")
    return f"{len(names)} ảnh ở {folder / 'xem-anh.html'}\nLưu ra: {folder / REST_FILE}"


def run_render(out: Path, split: str) -> str:
    sample = pd.read_csv(out / "mau.csv")
    folder = out / split
    (folder / "anh").mkdir(parents=True, exist_ok=True)
    charts = []
    for r in sample[sample["tap"] == split].sort_values("anh").itertuples():
        df = load_cache(cache_path(out / "ohlcv", r.ma))
        if df is None:
            sys.exit(f"Thiếu bản chụp OHLCV của ảnh {r.anh}")
        charts.append(chart_svg(r.anh, df.loc[:r.ngay]))
        (folder / "anh" / f"{r.anh}.svg").write_text(charts[-1], encoding="utf-8")
    (folder / "xem-anh.html").write_text(page(charts), encoding="utf-8")
    labels = folder / "nhan.csv"
    kept = labels.exists()
    if not kept:
        names = sorted(sample[sample["tap"] == split]["anh"])
        labels.write_text(blank_labels(names), encoding="utf-8-sig", newline="")
    return f"{len(charts)} ảnh ở {folder / 'anh'}\nTrang xem: {folder / 'xem-anh.html'}\nFile nhãn: {labels}" + (" (giữ bản đã có)" if kept else "")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=("select", "render", "check", "second", "adjudicate", "rest"))
    ap.add_argument("--split", choices=tuple(SPLITS), default="dev")
    ap.add_argument("--second", action="store_true", help="check: kiểm tra file của lượt gán độc lập")
    ap.add_argument("--final", action="store_true", help="check: kiểm tra bản chốt sau phân xử")
    ap.add_argument("--rest", action="store_true", help="check: kiểm tra nhãn của các ảnh Development còn lại")
    ap.add_argument("--out", type=Path, default=ROOT / "data" / "tr_labels")
    ap.add_argument("--cache-dir", type=Path, default=ROOT / "cache")
    a = ap.parse_args()
    if a.command == "select":
        print(run_select(a.out, a.cache_dir))
    elif a.command == "render":
        print(run_render(a.out, a.split))
    elif a.command == "second":
        print(run_second(a.out))
    elif a.command == "adjudicate":
        print(run_adjudicate(a.out))
    elif a.command == "rest":
        print(run_rest(a.out))
    else:
        sample = pd.read_csv(a.out / "mau.csv")
        split = "dev" if a.second or a.final or a.rest else a.split
        names = second_round(sample) if a.second or a.final else rest_of(sample) if a.rest else sorted(sample[sample["tap"] == split]["anh"])
        file = a.out / split / (f"phan-xu/{FINAL_FILE}" if a.final else f"lan2/{SECOND_FILE}" if a.second else
                                  f"con-lai/{REST_FILE}" if a.rest else "nhan.csv")
        if not file.exists():
            sys.exit(f"Chưa có {file}")
        text = file.read_text(encoding="utf-8-sig")
        errors, done = check_labels(text, names)
        print("\n".join([*errors, f"Đã gán {done}/{len(names)} ảnh, {len(errors)} lỗi."]))
        if not errors and done:
            at = sample.set_index("anh")
            notes = review_notes(text, {n: scaled(load_cache(cache_path(a.out / "ohlcv", at.loc[n, "ma"])).loc[:at.loc[n, "ngay"]]) for n in names})
            print("\n".join([f"\nCần xem lại theo quy ước: {len(notes)}", *notes]))
        sys.exit(bool(errors))


if __name__ == "__main__":
    main()
