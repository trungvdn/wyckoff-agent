"""Chấm Trading Range so với nhãn Development (#116, docs/trading-range-eval-dev.md). Chỉ đọc, chỉ mở tập Development.

    python scripts/tr_eval.py --workers 10                # bảng kết quả, từng ảnh -> output/tr_eval/
    python scripts/tr_eval.py --workers 10 --sensitivity  # thêm độ nhạy từng ngưỡng của bản mẫu (khám phá)

Hai đối tượng: bộ dò đang chạy (`config/v3.yaml`) và bản mẫu của đặc tả (`scripts/tr_prototype.py`). Mỗi ảnh chỉ nhận dữ liệu tới ngày
đánh giá. Mức nền "đặt ngẫu nhiên" giữ số lượng, độ dài các TR của bản mẫu nhưng đặt ở chỗ ngẫu nhiên trên cùng ảnh.
"""
from __future__ import annotations

import argparse
import sys
import warnings
import zlib
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict, dataclass, replace
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
warnings.filterwarnings("ignore")

from tr_compare import num, prepare  # noqa: E402
from tr_label_sheet import BARS, FINAL_FILE, RECENT, REST_FILE, REVIEW_BARS, SECOND_FILE, check_labels, rest_of, scaled, second_round, tests_of  # noqa: E402
from tr_prototype import SpecConfig, iou, run  # noqa: E402

from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import cache_path, load_cache  # noqa: E402
from wyckoff.detectors.trading_range import detect_trading_ranges  # noqa: E402

MATCH = 0.5                 # IoU giá và IoU thời gian tối thiểu để coi là khớp
TOUCH = 0.2                 # dưới mức này ở giá hoặc thời gian với mọi nhãn: TR không có nhãn tương ứng
COVER = 0.5                 # phần của một TR nằm trong TR kia, để nhận gộp và tách
MIN_VISIBLE = 15
RANDOM_DRAWS = 200
GROUPS = {"Cao": ("cao",), "Cao và vừa": ("cao", "vua"), "Toàn bộ": ("cao", "vua", "thap")}
SENSITIVITY = {"reversal_atr": (1.0, 2.0), "zone_tol_atr": (0.4, 0.8, 1.0), "min_inside": (0.75, 0.85), "max_efficiency": (0.2, 0.4),
               "max_drift": (0.4, 0.6), "min_bars": (20,), "min_turns": (2, 4), "max_height": (10.0,), "same_price_iou": (0.5,)}
VARIANTS = [{k: v} for k, vs in SENSITIVITY.items() for v in vs] + [
    {"min_turns": 4, "same_price_iou": 0.5}, {"min_turns": 4, "zone_tol_atr": 0.8}]


@dataclass
class Box:
    """Một TR trên ảnh: phiên lùi (0 là phiên cuối), giá quy về 100 ở close cuối."""
    start: float
    end: float
    low: float
    high: float
    ended: bool
    atr: float = float("nan")
    confirmed: int | None = None
    role: str = ""
    sure: str = ""
    start_span: tuple[int, int] = (0, 0)
    low_zone: tuple[float, float] = (0.0, 0.0)
    high_zone: tuple[float, float] = (0.0, 0.0)


def read_labels(path: Path, names: list[str]) -> dict[str, list[Box] | None]:
    """Nhãn theo ảnh; `khong` là danh sách rỗng, `khong-ro` là None (không chấm)."""
    text = path.read_text(encoding="utf-8-sig")
    errors, done = check_labels(text, names)
    if errors or done != len(names):
        raise ValueError("\n".join([*errors, f"Mới gán {done}/{len(names)} ảnh"]))
    df = pd.read_csv(path, sep=";", decimal=",", encoding="utf-8-sig")
    out: dict[str, list[Box] | None] = {}
    for name, g in df.groupby("anh"):
        if (g["ket_qua"] == "khong-ro").any():
            out[name] = None
            continue
        out[name] = [Box((r.bat_dau_tu + r.bat_dau_den) / 2, 0 if r.ket_thuc == "con" else int(r.ket_thuc), r.ho_tro_tu, r.khang_cu_den,
                         r.ket_thuc != "con", role=r.vai_tro, sure=r.do_chac, start_span=(int(r.bat_dau_tu), int(r.bat_dau_den)),
                         low_zone=(r.ho_tro_tu, r.ho_tro_den), high_zone=(r.khang_cu_tu, r.khang_cu_den))
                     for r in g[g["ket_qua"] == "co"].itertuples()]
    return out


def overlap(a: Box, b: Box) -> tuple[float, float]:
    """(IoU giá, IoU thời gian), thời gian tính cả hai phiên đầu cuối."""
    return iou(a.low, a.high, b.low, b.high), iou(a.start, a.end + 1, b.start, b.end + 1)


def inside_share(a: Box, b: Box) -> float:
    """Phần nhỏ hơn giữa giá và thời gian của `a` nằm trong `b`."""
    price = max(0.0, min(a.high, b.high) - max(a.low, b.low)) / (a.high - a.low)
    time = max(0.0, min(a.end, b.end) + 1 - max(a.start, b.start)) / (a.end + 1 - a.start)
    return min(price, time)


def match(labels: list[Box], found: list[Box]) -> dict[int, int]:
    """Ghép một-một nhãn -> TR, lấy cặp khớp tốt nhất trước."""
    pairs = []
    for i, a in enumerate(labels):
        for j, b in enumerate(found):
            p, t = overlap(a, b)
            if p >= MATCH and t >= MATCH:
                pairs.append((p * t, i, j))
    out: dict[int, int] = {}
    for _, i, j in sorted(pairs, reverse=True):
        if i not in out and j not in out.values():
            out[i] = j
    return out


def classify(labels: list[Box], found: list[Box], pairs: dict[int, int]) -> tuple[list[str], list[str]]:
    """Vì sao mỗi nhãn bị bỏ sót và mỗi TR dư ra là gì."""
    label_state, found_state = [], []
    covers = [[i for i, a in enumerate(labels) if inside_share(a, b) >= COVER] for b in found]
    for i, a in enumerate(labels):
        if i in pairs:
            label_state.append("khớp")
            continue
        merged = any(i in c and sum(_apart(labels[i], labels[k]) for k in c if k != i) for c in covers)
        parts = [b for b in found if inside_share(b, a) >= COVER and overlap(a, b)[1] < MATCH]
        split = any(_apart(x, y) for k, x in enumerate(parts) for y in parts[k + 1:])
        near = [overlap(a, b) for b in found]
        label_state.append("gộp" if merged else "tách" if split else "lệch thời gian" if any(p >= MATCH and t >= TOUCH for p, t in near)
                           else "lệch giá" if any(t >= MATCH and p >= TOUCH for p, t in near) else "không thấy")
    for j, b in enumerate(found):
        scores = [overlap(a, b) for a in labels]
        if j in pairs.values():
            found_state.append("khớp")
        elif any(p >= MATCH and t >= MATCH for p, t in scores):
            found_state.append("trùng nhãn đã khớp")
        elif sum(_apart(labels[x], labels[y]) for n, x in enumerate(covers[j]) for y in covers[j][n + 1:]):
            found_state.append("gộp nhiều nhãn")
        elif any(p >= TOUCH and t >= TOUCH for p, t in scores) or any(inside_share(b, a) >= COVER for a in labels):
            found_state.append("lệch so với nhãn")
        else:
            found_state.append("không có nhãn")
    return label_state, found_state


def _apart(a: Box, b: Box) -> bool:
    return a.end < b.start or b.end < a.start


def visible(start: int, end: int, n: int) -> tuple[int, int] | None:
    """Đổi sang phiên lùi và cắt theo ảnh; bỏ TR mà người gán không thấy được quá nửa."""
    s, e, first = start - n + 1, end - n + 1, -min(BARS, n) + 1
    shown = e - max(s, first) + 1
    return (max(s, first), e) if shown >= MIN_VISIBLE and shown >= (e - s + 1) / 2 else None


def random_boxes(boxes: list[Box], bars: pd.DataFrame, rng: np.random.Generator) -> list[Box]:
    """Cùng độ dài, chỗ ngẫu nhiên; biên là phân vị 5–95% của Low, High trong đoạn đó."""
    out = []
    low, high, n = bars["low"].to_numpy(), bars["high"].to_numpy(), len(bars)
    for b in boxes:
        size = int(min(b.end - b.start + 1, n))
        s = int(rng.integers(0, n - size + 1))
        out.append(Box(s - n + 1, s + size - n, float(np.quantile(low[s:s + size], 0.05)), float(np.quantile(high[s:s + size], 0.95)), True))
    return out


def near_miss(label: Box, windows: list[dict], n: int, scale: float) -> list[str] | None:
    """Điều kiện trượt của cửa sổ gần đạt nhất trong các cửa sổ có vùng giá và thời gian khớp nhãn. None: không cửa sổ nào khớp."""
    best = None
    for w in windows:
        b = Box(w["s"] - n + 1, w["t"] - n + 1, w["low"] * scale, w["high"] * scale, False)
        p, t = overlap(label, b)
        if p >= MATCH and t >= MATCH and (best is None or len(w["fails"]) < len(best)):
            best = w["fails"]
    return best


def evaluate(job: tuple[str, str, str, list[Box], list[SpecConfig]]) -> dict:
    """Mọi TR của một ảnh. `cfgs[0]` là đặc tả; các cấu hình sau chỉ để đo độ nhạy."""
    name, path, day, labels, cfgs = job
    cfg = load_config(ROOT / "config" / "v3.yaml")
    df, swings = prepare(load_cache(Path(path)).loc[:day], cfg)
    n, scale = len(df), 100 / df["close"].iloc[-1]
    out: dict = {"name": name, "labels": labels, "found": {}, "primary": {}}

    legacy, legacy_primary = [], None
    for r in detect_trading_ranges(df, swings, cfg.ranges):
        ended = r.end_confirmed_idx is not None
        span = visible(r.start_idx, r.end_idx if ended else n - 1, n)
        if span is None:
            continue
        box = Box(*span, r.support * scale, r.resistance * scale, ended, r.atr_at_confirm * scale, r.confirmed_idx - n + 1)
        legacy.append(box)
        legacy_primary = None if ended else box
    out["found"]["cũ"], out["primary"]["cũ"] = legacy, legacy_primary

    for k, c in enumerate(cfgs):
        res = run(df, c, trace=k == 0)
        boxes, prim = [], None
        for r in res.confirmed + res.developing:
            span = visible(r.start_idx, r.end_idx(n - 1), n)
            if span is None:
                continue
            ended = r.watch.exit_idx is not None
            box = Box(*span, r.low * scale, r.high * scale, ended, r.atr * scale, None if r.confirmed_idx is None else r.confirmed_idx - n + 1)
            boxes.append(box)
            if r is res.primary[-1]:
                prim = box
        key = "mẫu" if k == 0 else k
        out["found"][key], out["primary"][key] = [b for b in boxes if b.confirmed is not None], prim
        if k == 0:
            out["developing"] = [b for b in boxes if b.confirmed is None]
            out["near"] = [near_miss(a, res.windows, n, scale) for a in labels]
            # Primary đã biết bao lâu và đổi bao nhiêu lần trong 60 phiên cuối
            tail = res.primary[-60:]
            out["switches"] = sum(x is not y for x, y in zip(tail, tail[1:]))
            bars = df.iloc[-BARS:][["low", "high"]] * scale
            rng = np.random.default_rng(zlib.crc32(name.encode()))
            out["random"] = [random_boxes(out["found"]["mẫu"], bars, rng) for _ in range(RANDOM_DRAWS)]
    return out


# --- Tổng hợp ---------------------------------------------------------------------------------------------------------

def counts(rows: list[dict], key, sure: tuple[str, ...], found=None) -> np.ndarray:
    """[nhãn khớp, nhãn, TR khớp nhóm này, TR được chấm]. TR khớp nhãn ngoài nhóm không tính là sai."""
    total = np.zeros(4)
    for r in rows:
        f = r["found"][key] if found is None else found(r)
        pairs = match(r["labels"], f)
        ids = {i for i, a in enumerate(r["labels"]) if a.sure in sure}
        hit = sum(i in ids for i in pairs)
        total += [hit, len(ids), hit, len(f) - (len(pairs) - hit)]
    return total


def rates(c: np.ndarray) -> tuple[float, float, float]:
    recall, precision = c[0] / max(c[1], 1), c[2] / max(c[3], 1)
    return recall, precision, 2 * recall * precision / max(recall + precision, 1e-9)


def interval(rows: list[dict], symbols: dict[str, str], stat, draws: int = 2000) -> tuple[float, float]:
    """Khoảng 90% khi chọn lại theo mã: ba ảnh của một mã có thể chồng thời gian nên không độc lập."""
    groups: dict[str, list[dict]] = {}
    for r in rows:
        groups.setdefault(symbols[r["name"]], []).append(r)
    parts = [stat(g) for g in groups.values()]
    rng = np.random.default_rng(116)
    v = [rates(sum(parts[i] for i in rng.integers(0, len(parts), len(parts))))[0] for _ in range(draws)]
    return float(np.quantile(v, 0.05)), float(np.quantile(v, 0.95))


def primary_state(r: dict, key) -> str:
    """Kết quả Primary của một ảnh, so với nhãn `chinh`."""
    want = next((a for a in r["labels"] if a.role == "chinh"), None)
    got = r["primary"][key]
    if want is None:
        return "đúng: không có" if got is None else "sai: nhãn không có, engine có"
    if got is None:
        return "sai: nhãn có, engine không có"
    p, t = overlap(want, got)
    return "đúng: khớp TR" if p >= MATCH and t >= MATCH else "sai: chọn TR khác"


def gap_to(value: float, zone: tuple[float, float]) -> float:
    """Khoảng cách có dấu tới vùng của nhãn; trong vùng là 0."""
    return min(value - zone[0], 0) + max(value - zone[1], 0)


def deviations(rows: list[dict], key) -> pd.DataFrame:
    out = []
    for r in rows:
        for i, j in match(r["labels"], r["found"][key]).items():
            a, b = r["labels"][i], r["found"][key][j]
            out.append({"anh": r["name"], "support": gap_to(b.low, a.low_zone) / b.atr, "resistance": gap_to(b.high, a.high_zone) / b.atr,
                        "support_edge": (b.low - a.low) / b.atr, "resistance_edge": (b.high - a.high) / b.atr,
                        "start": gap_to(b.start, a.start_span), "end": b.end - a.end if a.ended and b.ended else np.nan,
                        "ended": f"nhãn {'hết' if a.ended else 'còn'}, engine {'hết' if b.ended else 'còn'}",
                        "late": b.confirmed - a.start_span[1]})
    return pd.DataFrame(out)


def pct(x: float) -> str:
    return num(100 * x, 1)


NAMES = {"cũ": "Bộ dò đang chạy", "mẫu": "Bản mẫu đặc tả"}


def report(rows: list[dict], symbols: dict[str, str]) -> str:
    L = [f"Ảnh được chấm: {len(rows)}; nhãn TR: {sum(len(r['labels']) for r in rows)}.\n"]
    L += ["## Nhận diện theo độ chắc\n", "| Nhóm | Đối tượng | Nhãn | Khớp | Recall % | Khoảng 90% | Precision % | F1 % |", "|---|---|---|---|---|---|---|---|"]
    for g, sure in GROUPS.items():
        for key in ("cũ", "mẫu"):
            c = counts(rows, key, sure)
            rec, pre, f1 = rates(c)
            lo, hi = interval(rows, symbols, lambda x: counts(x, key, sure))
            L.append(f"| {g} | {NAMES[key]} | {c[1]:.0f} | {c[0]:.0f} | {pct(rec)} | {pct(lo)}–{pct(hi)} | {pct(pre)} | {pct(f1)} |")
        draws = [rates(counts(rows, None, sure, lambda r, k=k: r["random"][k])) for k in range(RANDOM_DRAWS)]
        m = np.mean(draws, axis=0)
        L.append(f"| {g} | Đặt ngẫu nhiên | {c[1]:.0f} | – | {pct(m[0])} | – | {pct(m[1])} | {pct(m[2])} |")

    none = [r for r in rows if not r["labels"]]
    L += ["\n## Ảnh không có TR\n", "| Đối tượng | Ảnh `khong` mà engine không có TR nào | Số TR giả trên các ảnh đó | Ảnh có nhãn mà engine không có TR nào | Ảnh `khong` có Primary trống |",
          "|---|---|---|---|---|"]
    for key in ("cũ", "mẫu"):
        L.append(f"| {NAMES[key]} | {sum(not r['found'][key] for r in none)}/{len(none)} | {sum(len(r['found'][key]) for r in none)} | "
                 f"{sum(not r['found'][key] for r in rows if r['labels'])} | {sum(r['primary'][key] is None for r in none)}/{len(none)} |")

    L += ["\n## Primary\n", "| Kết quả | " + " | ".join(NAMES[k] for k in ("cũ", "mẫu")) + " | Luôn trả không có |", "|---|---|---|---|"]
    states = {k: Counter(primary_state(r, k) for r in rows) for k in ("cũ", "mẫu")}
    empty = Counter("đúng: không có" if all(a.role != "chinh" for a in r["labels"]) else "sai: nhãn có, engine không có" for r in rows)
    for s in ("đúng: không có", "đúng: khớp TR", "sai: nhãn không có, engine có", "sai: nhãn có, engine không có", "sai: chọn TR khác"):
        L.append(f"| {s} | {states['cũ'][s]} | {states['mẫu'][s]} | {empty[s]} |")

    def balanced(c: Counter) -> tuple[float, float, float]:
        good = c["đúng: không có"] + c["đúng: khớp TR"]
        n_none = c["đúng: không có"] + c["sai: nhãn không có, engine có"]
        n_has = len(rows) - n_none
        return good / len(rows), c["đúng: khớp TR"] / n_has, c["đúng: không có"] / n_none
    vals = [balanced(c) for c in (states["cũ"], states["mẫu"], empty)]
    L.append("| **Đúng (%)** | " + " | ".join(pct(v[0]) for v in vals) + " |")
    L.append("| Đúng khi nhãn có Primary (%) | " + " | ".join(pct(v[1]) for v in vals) + " |")
    L.append("| Đúng khi nhãn không có (%) | " + " | ".join(pct(v[2]) for v in vals) + " |")
    L.append("| Trung bình hai dòng trên (%) | " + " | ".join(pct((v[1] + v[2]) / 2) for v in vals) + " |")
    L.append(f"\nSố lần đổi Primary trong 60 phiên cuối, bản mẫu: trung vị {num(np.median([r['switches'] for r in rows]), 1)}, "
             f"lớn nhất {max(r['switches'] for r in rows)}.")

    L += ["\n## Sai lệch trên các cặp đã khớp\n", "Biên tính bằng ATR, khoảng cách tới vùng của nhãn (trong vùng là 0); dấu + là engine cao hơn hoặc muộn hơn.\n",
          "| Số đo | " + " | ".join(NAMES[k] for k in ("cũ", "mẫu")) + " |", "|---|---|---|"]
    dev = {k: deviations(rows, k) for k in ("cũ", "mẫu")}
    L.append("| Số cặp | " + " | ".join(str(len(dev[k])) for k in dev) + " |")
    for label, col, nd in (("Hỗ trợ", "support", 2), ("Kháng cự", "resistance", 2), ("Mép ngoài hỗ trợ", "support_edge", 2), ("Mép ngoài kháng cự", "resistance_edge", 2),
                           ("Bắt đầu (phiên)", "start", 1), ("Kết thúc (phiên)", "end", 1)):
        L.append(f"| {label}: trung vị độ lớn / trung vị có dấu / phân vị 90 độ lớn | " + " | ".join(
            " / ".join(num(x, nd) for x in (dev[k][col].abs().median(), dev[k][col].median(), dev[k][col].abs().quantile(0.9))) for k in dev) + " |")
    L.append("| Xác nhận sau phiên bắt đầu của nhãn, trung vị (phiên) | " + " | ".join(num(dev[k]["late"].median(), 0) for k in dev) + " |")
    for state in sorted(set(dev["cũ"]["ended"]) | set(dev["mẫu"]["ended"])):
        L.append(f"| {state} | " + " | ".join(str((dev[k]["ended"] == state).sum()) for k in dev) + " |")

    kinds = {k: [classify(r["labels"], r["found"][k], match(r["labels"], r["found"][k])) for r in rows] for k in ("cũ", "mẫu")}
    for title, side, order in (("Nhãn", 0, ("khớp", "gộp", "tách", "lệch thời gian", "lệch giá", "không thấy")),
                               ("TR của engine", 1, ("khớp", "trùng nhãn đã khớp", "gộp nhiều nhãn", "lệch so với nhãn", "không có nhãn"))):
        c = {k: Counter(s for x in kinds[k] for s in x[side]) for k in kinds}
        L += [f"\n## {title}: phân loại\n", "| Loại | " + " | ".join(NAMES[k] for k in c) + " |", "|---|---|---|"]
        L += [f"| {s} | " + " | ".join(f"{c[k][s]} ({pct(c[k][s] / max(sum(c[k].values()), 1))}%)" for k in c) + " |" for s in order]
        L.append("| Tổng | " + " | ".join(str(sum(c[k].values())) for k in c) + " |")

    why, pairs_of = Counter(), Counter()
    for r in rows:
        hit = match(r["labels"], r["found"]["mẫu"])
        for i, near in enumerate(r["near"]):
            if i not in hit:
                why["không cửa sổ nào khớp nhãn" if near is None else "đạt nhưng bị coi là trùng hoặc lệch sau xác nhận" if not near
                    else "trượt: " + " + ".join(near)] += 1
                pairs_of.update(near or [])
    L += ["\n## Vì sao bản mẫu bỏ sót\n", "Cửa sổ gần đạt nhất trong các cửa sổ khớp nhãn (IoU giá và thời gian từ 0,5).\n", "| Lý do | Nhãn |", "|---|---|"]
    L += [f"| {k} | {v} |" for k, v in why.most_common()]
    L.append("\nSố lần từng điều kiện xuất hiện: " + ", ".join(f"{k} {v}" for k, v in pairs_of.most_common()) + ".")
    early = [(a, r["developing"]) for r in rows for a in r["labels"] if a.role == "dang-hinh-thanh"]
    L.append(f"\nNhãn `dang-hinh-thanh` khớp một bản `DEVELOPING` của bản mẫu: {sum(bool(match([a], d)) for a, d in early)}/{len(early)}.")
    return "\n".join(L) + "\n"


def sensitivity_report(rows: list[dict], symbols: dict[str, str], variants: list[dict]) -> str:
    """Khoảng 90% của hiệu so với đặc tả, chọn lại theo mã trên cùng các ảnh."""
    L = ["\n## Độ nhạy từng ngưỡng của bản mẫu (khám phá, không dùng để chọn ngưỡng)\n",
         "| Ngưỡng | Recall cao % | Recall toàn bộ % | Precision % | F1 % | Hiệu F1, khoảng 90% (điểm %) | Primary đúng % | Khớp khi nhãn có Primary |",
         "|---|---|---|---|---|---|---|---|"]
    groups: dict[str, list[dict]] = {}
    for r in rows:
        groups.setdefault(symbols[r["name"]], []).append(r)
    picks = np.random.default_rng(116).integers(0, len(groups), (2000, len(groups)))

    def f1s(key) -> np.ndarray:
        parts = np.array([counts(g, key, GROUPS["Toàn bộ"]) for g in groups.values()])
        return np.array([rates(parts[i].sum(axis=0))[2] for i in picks])
    base = f1s("mẫu")
    for k, v in enumerate([{}, *variants]):
        key = k or "mẫu"
        rec, pre, f1 = rates(counts(rows, key, GROUPS["Toàn bộ"]))
        high = rates(counts(rows, key, GROUPS["Cao"]))[0]
        st = Counter(primary_state(r, key) for r in rows)
        good = st["đúng: không có"] + st["đúng: khớp TR"]
        lo, hi = np.quantile(f1s(key) - base, (0.05, 0.95))
        name = ", ".join(f"{a} = {num(b, 2)}" for a, b in v.items()) or "đặc tả"
        L.append(f"| {name} | {pct(high)} | {pct(rec)} | {pct(pre)} | {pct(f1)} | {f'{pct(lo)} đến {pct(hi)}' if v else '–'} | {pct(good / len(rows))} | {st['đúng: khớp TR']} |")
    return "\n".join(L) + "\n"


def recent_counts(rows: list[dict], key) -> np.ndarray:
    """Như `counts` nhưng chỉ TR còn nằm trong 60 phiên cuối, nơi quy ước buộc nhãn ghi đủ. Ghép trên mọi TR rồi mới lọc."""
    total = np.zeros(4)
    for r in rows:
        f, a = r["found"][key], r["labels"]
        pairs = match(a, f)
        total += [sum(a[i].end >= -REVIEW_BARS for i in pairs), sum(b.end >= -REVIEW_BARS for b in a),
                  sum(f[j].end >= -REVIEW_BARS for j in pairs.values()), sum(b.end >= -REVIEW_BARS for b in f)]
    return total


def open_state(r: dict, key) -> str:
    """Primary của engine so với mọi TR còn mở trong nhãn, không xét vai trò."""
    want, got = [a for a in r["labels"] if not a.ended], r["primary"][key]
    if got is None:
        return "sót" if want else "đúng, không có"
    return "đúng, khớp TR" if any(same_box(a, got) for a in want) else "thừa" if not want else "khác chỗ"


def split_report(rows: list[dict]) -> str:
    """Hai phần của nhãn người dùng: 24 ảnh phân xử có gợi ý từ lượt một, 36 ảnh vẽ trên ảnh trắng."""
    seen = set(second_round(pd.read_csv(ROOT / "data" / "tr_labels" / "mau.csv")))
    L = ["\n## Tách theo cách gán\n", "| Phần | Đối tượng | Nhãn | Recall % | Precision % | F1 % | 60 phiên cuối: nhãn | Recall % | Precision % | F1 % | Primary đúng |",
         "|---|---|---|---|---|---|---|---|---|---|---|"]
    for title, part in (("24 ảnh phân xử", [r for r in rows if r["name"] in seen]), ("36 ảnh vẽ mới", [r for r in rows if r["name"] not in seen])):
        for k in ("cũ", "mẫu"):
            c, d = counts(part, k, GROUPS["Toàn bộ"]), recent_counts(part, k)
            good = sum(open_state(r, k).startswith("đúng") for r in part)
            L.append(f"| {title} | {NAMES[k]} | {c[1]:.0f} | " + " | ".join(pct(x) for x in rates(c)) + f" | {d[1]:.0f} | "
                     + " | ".join(pct(x) for x in rates(d)) + f" | {good}/{len(part)} |")
    return "\n".join(L) + "\n"


def final_report(rows: list[dict], symbols: dict[str, str]) -> str:
    """Phần thêm khi chấm theo bản chốt: cách chấm mới ở docs/trading-range.md#nghiệm-thu."""
    L = ["\n## TR còn nằm trong 60 phiên cuối\n", "| Đối tượng | Nhãn | Khớp | Recall % | Khoảng 90% | TR của engine | Precision % | F1 % |", "|---|---|---|---|---|---|---|---|"]
    for k in ("cũ", "mẫu"):
        c = recent_counts(rows, k)
        rec, pre, f1 = rates(c)
        lo, hi = interval(rows, symbols, lambda x: recent_counts(x, k))
        L.append(f"| {NAMES[k]} | {c[1]:.0f} | {c[0]:.0f} | {pct(rec)} | {pct(lo)}–{pct(hi)} | {c[3]:.0f} | {pct(pre)} | {pct(f1)} |")
    states = {k: Counter(open_state(r, k) for r in rows) for k in ("cũ", "mẫu")}
    L += ["\n## Primary so với TR còn mở, không xét vai trò\n", "| Kết quả | " + " | ".join(NAMES[k] for k in states) + " |", "|---|---|---|"]
    L += [f"| {s} | " + " | ".join(str(states[k][s]) for k in states) + " |" for s in ("đúng, không có", "đúng, khớp TR", "thừa", "sót", "khác chỗ")]
    empty = sum(all(a.ended for a in r["labels"]) for r in rows)
    L.append(f"\nLuôn trả không có: đúng {empty}/{len(rows)}.")
    L += ["\n| Ảnh | TR còn mở trong nhãn | Bộ dò đang chạy | Bản mẫu |", "|---|---|---|---|"]
    for r in rows:
        said = ", ".join(f"{a.role}, {num(a.low, 1)}–{num(a.high, 1)}" for a in r["labels"] if not a.ended) or "–"
        L.append(f"| {r['name']} | {said} | {open_state(r, 'cũ')} | {open_state(r, 'mẫu')} |")
    return "\n".join(L) + "\n"


def rule_primary(boxes: list[Box], bars: pd.DataFrame) -> Box | None:
    """`chinh` theo quy ước bản đầu (trước phân xử), chỉ dùng để so hai lượt: tính từ khung đã vẽ thay vì vai trò người gán ghi."""
    close = bars["close"].to_numpy()[-RECENT:]
    ok = [b for b in boxes if not b.ended and ((close >= b.low) & (close <= b.high)).sum() >= RECENT / 2
          and min(tests_of(bars.iloc[b.start_span[0] - 1:], b.low_zone[1], b.high_zone[0])) >= 2]
    return min(ok, key=lambda b: b.high - b.low, default=None)


def same_box(a: Box | None, b: Box | None) -> bool:
    return a is b if a is None or b is None else min(overlap(a, b)) >= MATCH


def agreement_report(first: dict, second: dict, rows: list[dict], symbols: dict[str, str], bars: dict[str, pd.DataFrame]) -> str:
    """Hai lượt gán trên cùng ảnh, rồi từng engine so với từng lượt. Ảnh `khong-ro` ở một lượt thì bỏ."""
    global MATCH
    by_name = {r["name"]: r for r in rows}
    names = [n for n in second if first[n] is not None and second[n] is not None]
    sides = {"Lượt một": first, "Lượt hai": second,
             **{NAMES[k]: {n: by_name[n]["found"][k] for n in names} for k in ("cũ", "mẫu")}}
    pairs = [("Lượt một", "Lượt hai"), *((e, g) for g in ("Lượt một", "Lượt hai") for e in (NAMES["cũ"], NAMES["mẫu"]))]
    groups: dict[str, list[str]] = {}
    for n in names:
        groups.setdefault(symbols[n], []).append(n)
    picks = np.random.default_rng(116).integers(0, len(groups), (2000, len(groups)))

    def tally(a: str, b: str, ns: list[str]) -> np.ndarray:
        hit = sum(len(match(sides[b][n], sides[a][n])) for n in ns)
        return np.array([hit, sum(len(sides[b][n]) for n in ns), hit, sum(len(sides[a][n]) for n in ns)], dtype=float)
    L = [f"Ảnh so được: {len(names)}; bỏ vì khong-ro: {', '.join(n for n in second if n not in names) or 'không'}.\n",
         "| A so với B | TR của A | TR của B | Khớp | B được A tìm thấy % | A khớp B % | F1 % | F1, khoảng 90% | F1 khi IoU 0,3 |", "|---|---|---|---|---|---|---|---|---|"]
    for a, b in pairs:
        c = tally(a, b, names)
        rec, pre, f1 = rates(c)
        parts = np.array([tally(a, b, g) for g in groups.values()])
        lo, hi = np.quantile([rates(parts[i].sum(axis=0))[2] for i in picks], (0.05, 0.95))
        keep, MATCH = MATCH, 0.3
        loose = rates(tally(a, b, names))[2]
        MATCH = keep
        L.append(f"| {a} so với {b} | {c[3]:.0f} | {c[1]:.0f} | {c[0]:.0f} | {pct(rec)} | {pct(pre)} | {pct(f1)} | {pct(lo)}–{pct(hi)} | {pct(loose)} |")
    draws = [rates(sum(np.array([len(match(second[n], by_name[n]["random"][k])), len(second[n])] * 2, dtype=float) * [1, 1, 1, 0]
                       + [0, 0, 0, len(by_name[n]["random"][k])] for n in names)) for k in range(RANDOM_DRAWS)]
    m = np.mean(draws, axis=0)
    L.append(f"| Đặt ngẫu nhiên so với Lượt hai | – | – | – | {pct(m[0])} | {pct(m[1])} | {pct(m[2])} | – | – |")

    L += ["\n| Ảnh | Lượt một | Lượt hai | Khớp | `chinh` ghi ở lượt một | `chinh` ghi ở lượt hai | Theo quy ước, lượt một | Theo quy ước, lượt hai |", "|---|---|---|---|---|---|---|---|"]
    def name_of(b: Box | None) -> str:
        return "–" if b is None else f"từ {b.start:.0f}, {num(b.low, 1)}–{num(b.high, 1)}"
    agree = Counter()
    for n in sorted(names):
        said = [next((b for b in s[n] if b.role == "chinh"), None) for s in (first, second)]
        ruled = [rule_primary(s[n], bars[n]) for s in (first, second)]
        agree["ghi"] += same_box(*said)
        agree["quy ước"] += same_box(*ruled)
        agree["có ở hai lượt"] += all(ruled)
        for k in ("cũ", "mẫu"):
            agree[k, "một"] += same_box(ruled[0], by_name[n]["primary"][k])
            agree[k, "hai"] += same_box(ruled[1], by_name[n]["primary"][k])
        agree["trống một"] += ruled[0] is None
        agree["trống hai"] += ruled[1] is None
        L.append(f"| {n} | {len(first[n])} | {len(second[n])} | {len(match(first[n], second[n]))} | " + " | ".join(name_of(b) for b in said + ruled) + " |")
    total = len(names)
    L += ["\n| Primary giống nhau | Ảnh |", "|---|---|", f"| Hai lượt, theo vai trò đã ghi | {agree['ghi']}/{total} |",
          f"| Hai lượt, tính lại theo quy ước | {agree['quy ước']}/{total} (cả hai cùng có: {agree['có ở hai lượt']}) |"]
    L += [f"| {NAMES[k]} so với lượt {w}, theo quy ước | {agree[k, w]}/{total} |" for w in ("một", "hai") for k in ("cũ", "mẫu")]
    L += [f"| Luôn trả không có, so với lượt {w} | {agree['trống ' + w]}/{total} |" for w in ("một", "hai")]

    gaps = [(second[n][j], first[n][i]) for n in names for i, j in match(first[n], second[n]).items()]
    if gaps:
        med = [np.median([abs(f(a) - f(b)) for a, b in gaps]) for f in (lambda x: x.start, lambda x: x.end)]
        edge = [np.median([abs(getattr(a, e) - getattr(b, e)) / (b.high - b.low) for a, b in gaps]) for e in ("low", "high")]
        L.append(f"\nTrên {len(gaps)} cặp khớp giữa hai lượt, lệch trung vị: bắt đầu {num(med[0], 1)} phiên, kết thúc {num(med[1], 1)} phiên, "
                 f"mép ngoài hỗ trợ {pct(edge[0])}%, kháng cự {pct(edge[1])}% chiều cao TR.")
    return "\n".join(L) + "\n"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--labels-dir", type=Path, default=ROOT / "data" / "tr_labels")
    ap.add_argument("--out", type=Path, default=ROOT / "output" / "tr_eval")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--sensitivity", action="store_true")
    ap.add_argument("--agreement", action="store_true", help="chỉ so hai lượt gán độc lập và hai engine với từng lượt")
    ap.add_argument("--final", action="store_true", help="chấm theo bản chốt sau phân xử (24 ảnh) thay cho nhãn lượt một")
    ap.add_argument("--human", action="store_true", help="chấm theo nhãn của người dùng trên đủ 60 ảnh: bản chốt và 36 ảnh còn lại")
    a = ap.parse_args()
    sample = pd.read_csv(a.labels_dir / "mau.csv")
    sample = sample[sample["tap"] == "dev"].sort_values("anh")      # Validation, Holdout không được đọc
    dev = a.labels_dir / "dev"
    if a.human:
        a.out = a.out / "nguoi-dung"
        labels = {**read_labels(dev / "phan-xu" / FINAL_FILE, second_round(sample)), **read_labels(dev / "con-lai" / REST_FILE, rest_of(sample))}
    elif a.final:
        sample = sample[sample["anh"].isin(second_round(sample))]
        a.out = a.out / "chot"
        labels = read_labels(dev / "phan-xu" / FINAL_FILE, list(sample["anh"]))
    else:
        labels = read_labels(dev / "nhan.csv", list(sample["anh"]))
    second = None
    if a.agreement:
        names = second_round(pd.read_csv(a.labels_dir / "mau.csv"))
        second = read_labels(a.labels_dir / "dev" / "lan2" / SECOND_FILE, names)
        sample = sample[sample["anh"].isin(names)]
    variants = VARIANTS if a.sensitivity else []
    cfgs = [SpecConfig()] + [replace(SpecConfig(), **v) for v in variants]
    jobs = [(r.anh, str(cache_path(a.labels_dir / "ohlcv", r.ma)), r.ngay, labels[r.anh], cfgs)
            for r in sample.itertuples() if labels[r.anh] is not None]
    with ProcessPoolExecutor(a.workers) as ex:
        rows = list(ex.map(evaluate, jobs))
    if second is not None:
        bars = {r.anh: scaled(load_cache(cache_path(a.labels_dir / "ohlcv", r.ma)).loc[:r.ngay]) for r in sample.itertuples()}
        text = agreement_report(labels, second, rows, dict(zip(sample["anh"], sample["ma"])), bars)
        a.out.mkdir(parents=True, exist_ok=True)
        (a.out / "agreement.md").write_text(text, encoding="utf-8")
        print(text)
        return
    text = report(rows, dict(zip(sample["anh"], sample["ma"])))
    if a.final or a.human:
        text += final_report(rows, dict(zip(sample["anh"], sample["ma"])))
    if a.human:
        text += split_report(rows)
    if variants:
        text += sensitivity_report(rows, dict(zip(sample["anh"], sample["ma"])), variants)
    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / "report.md").write_text(text, encoding="utf-8")
    detail = []
    for r in rows:
        for key in ("cũ", "mẫu"):
            pairs = match(r["labels"], r["found"][key])
            ls, fs = classify(r["labels"], r["found"][key], pairs)
            detail += [{"anh": r["name"], "doi_tuong": key, "loai": "nhãn", "ket_qua": s, "khop_voi": pairs.get(i, ""), **asdict(b)}
                       for i, (b, s) in enumerate(zip(r["labels"], ls))]
            detail += [{"anh": r["name"], "doi_tuong": key, "loai": "engine", "ket_qua": s, "khop_voi": "", "primary": b is r["primary"][key], **asdict(b)}
                       for b, s in zip(r["found"][key], fs)]
    pd.DataFrame(detail).to_csv(a.out / "chi-tiet.csv", index=False, encoding="utf-8-sig")
    pd.DataFrame([{"anh": r["name"], "cũ": primary_state(r, "cũ"), "mẫu": primary_state(r, "mẫu")} for r in rows]).to_csv(
        a.out / "primary.csv", index=False, encoding="utf-8-sig")
    print(text)


if __name__ == "__main__":
    main()
