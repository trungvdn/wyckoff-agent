"""Số đo khám phá cho sự kiện định nghĩa lại (docs/event-definitions.md), so dữ liệu thật với placebo. Không phải kiểm định đã đăng ký.

    python scripts/event_explore.py --event bc --cache-dir output/h8/cache --out output/explore
    python scripts/event_explore.py --event sos --cache-dir output/h8/cache
    python scripts/event_explore.py --event ps --cache-dir output/h8/cache
    python scripts/event_explore.py --event ut --cache-dir output/h8/cache          # UT và UTAD
    python scripts/event_explore.py --event sow --cache-dir output/h8/cache         # SOW và LPSY
    python scripts/event_explore.py --event sowhold --cache-dir output/h8/cache     # SOW chờ hết cửa sổ Spring (`sow_hold_bars`): bật so với tắt
    python scripts/event_explore.py --event structure --cache-dir output/h8/cache   # đếm LPS, nhãn Accumulation, pha D
    python scripts/event_explore.py --event lps --cache-dir output/h8/cache         # LPS xuyên nhẹ, bối cảnh Markdown: bật so với tắt
    python scripts/event_explore.py --event early --cache-dir output/h8/cache       # Spring, UT/UTAD xuyên trước mốc 5 phiên: bật so với tắt
    python scripts/event_explore.py --event behavior --cache-dir output/h8/cache    # LPS phiên từ chối giá thấp, Markup lấy lại kháng cự: bật so với tắt
    python scripts/event_explore.py --event ar --cache-dir output/h8/cache          # AR dời lên đỉnh cao hơn trước ST, SOW trùng phiên SC: bật so với tắt
    python scripts/event_explore.py --event restart --cache-dir output/h8/cache     # Spring thất bại vì đáy mới, phiên đáy mới là cú xuyên mới: bật so với tắt
    python scripts/event_explore.py --event deeperlow --cache-dir output/h8/cache   # phiên sau xác nhận thủng đáy Spring là cú xuyên mới: bật so với tắt
    python scripts/event_explore.py --event springtest --cache-dir output/h8/cache  # Spring tại phiên low thấp nhất, Spring Test xuyên hỗ trợ: bật so với tắt
    python scripts/event_explore.py --event scmulti --cache-dir output/h8/cache     # SC nhiều phiên: bật so với tắt
    python scripts/event_explore.py --event psy --cache-dir output/h8/cache         # PSY trước BC
    python scripts/event_explore.py --event redist --cache-dir output/h8/cache      # range sau Markdown: Re-distribution so với Accumulation
    python scripts/event_explore.py --event clusterbound --cache-dir output/h8/cache  # kháng cự theo cụm High so với biên lai của v3
    python scripts/event_explore.py --event stspring --cache-dir output/h8/cache    # ST trùng phiên Spring đã xác nhận

Placebo: xáo trộn thứ tự các ngày giao dịch của từng mã (`shuffle_days` của scripts/h8_investigate.py) rồi chạy lại toàn bộ pipeline.
Dùng `config/v3.yaml`, sự kiện từ 2018. Mọi số đo sau sự kiện tính từ phiên xác nhận, trong `--horizon` phiên.
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
import zlib
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))
warnings.filterwarnings("ignore", category=FutureWarning)

from h8_investigate import INDEX_SYMBOLS, MIN_BARS, START, shuffle_days  # noqa: E402

from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.detectors.models import Event, EventStatus, EventType  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402
from wyckoff.revision import CONFIRMED, DEVELOPING, REJECTED  # noqa: E402

CONFIG = ROOT / "config" / "v3.yaml"
PATHS = {"phản ứng giảm mạnh": "phản ứng giảm mạnh", "có Automatic Reaction": "AR(d)", "giá ngừng tăng": "ngừng tăng"}


def _after(close: np.ndarray, conf: int, level: float, horizon: int, below: bool = False) -> dict:
    """Từ phiên xác nhận: có close vượt `level` (hoặc xuống dưới `level` khi `below`) trong `horizon` phiên không,
    và lợi suất sau `horizon` phiên (None nếu thiếu dữ liệu)."""
    end = conf + horizon
    if end >= len(close):
        return {"full": False, "lost": None, "ret": None}
    win = close[conf + 1:end + 1]
    return {"full": True, "lost": bool((win < level).any() if below else (win > level).any()), "ret": float(close[end] / close[conf] - 1)}


def bc_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    dates = d.index
    rows: list[dict] = []
    log = [e for e in res.distribution if e.kind == EventType.BC and dates[e.idx] >= START]
    new = [e for e in rv.events if e.kind == EventType.BC and dates[e.idx] >= START]
    cands = [e for e in rv.candidates if e.kind == EventType.BC and dates[e.idx] >= START]
    new_idx = {e.idx for e in new}
    for e in log:
        rows.append({"group": "old", "same_bar_as_new": e.idx in new_idx, **_after(close, e.confirmed_idx, e.high, horizon)})
    for e in cands:
        merged = any(h.status == EventStatus.REVISED for h in e.history)
        rows.append({"group": "merged" if merged else "candidate_only", "reason": e.history[-1].reason if len(e.history) > 1 else "đang chờ"})
    for e in new:
        how = next((v for k, v in PATHS.items() if e.details["confirmation"].startswith(k)), "khác")
        rows.append({"group": "new", "path": how, "supply": e.details["supply"], "form": e.details["form"],
                     "later_rejected": rv.status_of(e) == REJECTED, "delay": e.confirmed_idx - e.idx,
                     **_after(close, e.confirmed_idx, e.high, horizon)})
    for kind, name in ((EventType.AR_D, "ar_d"), (EventType.ST_D, "st_d")):
        ok = [e for e in rv.events if e.kind == kind and dates[e.idx] >= START]
        pend = [e for e in rv.candidates if e.kind == kind and dates[e.idx] >= START]
        rows += [{"group": name, "confirmed": True, "alive": rv.status_of(e) == CONFIRMED} for e in ok]
        rows += [{"group": name, "confirmed": False, "alive": False} for e in pend]
    return rows


def sos_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    dates = d.index
    rows: list[dict] = []
    new = [e for e in rv.events if e.kind == EventType.SOS and dates[e.idx] >= START]
    cands = [e for e in rv.candidates if e.kind == EventType.SOS and dates[e.idx] >= START]
    new_idx = {e.idx for e in new if e.details["scope"] != "internal"}
    for e in res.events:
        if e.kind == EventType.SOS and dates[e.idx] >= START and "resistance" in e.details:
            rows.append({"group": "old", "same_bar_as_new": e.idx in new_idx,
                         **_after(close, e.confirmed_idx, float(e.details["resistance"]), horizon, below=True)})
    for e in cands:
        last_status = e.history[-1].status
        state = "merged" if last_status == EventStatus.REVISED else "failed" if last_status == EventStatus.INVALIDATED else "pending"
        rows.append({"group": "candidate_only", "scope": e.details["scope"], "state": state})
    for e in new:
        rows.append({"group": "new", "scope": e.details["scope"], "locked": bool(e.details["ceiling_locked"]),
                     "later_rejected": rv.status_of(e) == REJECTED, "delay": e.confirmed_idx - e.idx,
                     **_after(close, e.confirmed_idx, float(e.details["level"]), horizon, below=True)})
    return rows


def _ps_state(e) -> str:  # noqa: ANN001
    """Kết cục của ứng viên PS chưa xác nhận, theo lý do cuối cùng trong lịch sử."""
    why = e.history[-1].reason
    if e.history[-1].status != EventStatus.INVALIDATED:
        return "chờ SC" if "chờ SC" in why else "chờ phản ứng"
    for key, label in (("không có phản ứng", "không có phản ứng tăng"), ("trước khi có phản ứng", "thủng sâu trước phản ứng"),
                       ("gần SC hơn", "có ứng viên gần SC hơn"), ("không có SC", "không có SC sau đó")):
        if key in why:
            return label
    return "khác"


def ps_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """PS cũ (nhật ký), PS mới đã xác nhận, ứng viên và SC mới đã xác nhận có PS hay không.
    "lost": close dưới low PS trong `horizon` phiên sau xác nhận."""
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    atr = d["atr_ref"].to_numpy(dtype=float)
    dates = d.index
    rows: list[dict] = []
    new = [e for e in rv.events if e.kind == EventType.PS and dates[e.idx] >= START]
    new_idx = {e.idx for e in new}
    scs = {f"{e.date:%Y-%m-%d}": e for e in rv.events if e.kind == EventType.SC}
    for e in res.events:
        if e.kind == EventType.PS and dates[e.idx] >= START:
            rows.append({"group": "old", "same_bar_as_new": e.idx in new_idx, **_after(close, e.confirmed_idx, e.low, horizon, below=True)})
    for e in rv.candidates:
        if e.kind == EventType.PS and dates[e.idx] >= START:
            rows.append({"group": "candidate_only", "state": _ps_state(e), "reacted": "reaction" in e.details})
    for e in new:
        sc = scs[e.details["sc_date"]]
        rows.append({"group": "new", "later_rejected": rv.status_of(e) == REJECTED, "gap": e.details["bars_before_sc"],
                     "depth_atr": float((e.low - sc.low) / atr[e.idx]), "delay": e.confirmed_idx - e.idx,
                     **_after(close, e.confirmed_idx, e.low, horizon, below=True)})
    with_ps = {e.details["sc_date"] for e in new}
    rows += [{"group": "sc", "has_ps": day in with_ps} for day, e in scs.items() if dates[e.idx] >= START]
    return rows


UT_PATHS = {"phiên cung": "phiên cung", "giảm tối thiểu": "giảm 2 ATR", "close dưới giữa range": "dưới giữa range"}
UT_STATES = {"breakout": "breakout (không quay lại)", "đỉnh mới": "đỉnh mới sau khi quay lại", "không có yếu kém": "không có yếu kém",
             "range": "range kết thúc", "gộp": "gộp"}


def ut_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """UTAD của nhật ký (quy tắc cũ), UT/UTAD mới đã xác nhận và ứng viên. "lost": close vượt đỉnh upthrust trong `horizon` phiên
    sau xác nhận; "exit_down": range của sự kiện về sau thoát xuống (sau phiên xác nhận)."""
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    dates = d.index
    rng_by = {r.range_id: r for r in res.ranges}
    kinds = (EventType.UT, EventType.UTAD)

    def exit_down(e) -> bool | None:  # noqa: ANN001
        r = rng_by.get(e.range_id)
        if r is None or r.end_confirmed_idx is None or r.end_confirmed_idx <= e.confirmed_idx:
            return None
        return r.exit_direction == "down"

    rows: list[dict] = []
    new = [e for e in rv.events if e.kind in kinds and dates[e.idx] >= START]
    new_key = {(e.range_id, e.idx) for e in new}
    for e in res.events:
        if e.kind in kinds and dates[e.idx] >= START and "highest_high" in e.details:
            rows.append({"group": "old", "same_bar_as_new": (e.range_id, e.idx) in new_key, "exit_down": exit_down(e),
                         **_after(close, e.confirmed_idx, float(e.details["highest_high"]), horizon)})
    for e in rv.candidates:
        if e.kind in kinds and dates[e.idx] >= START:
            why = e.history[-1].reason
            state = "chờ" if e.history[-1].status == EventStatus.CANDIDATE else next((v for k, v in UT_STATES.items() if k in why), "khác")
            rows.append({"group": "candidate_only", "kind": e.kind.value, "state": state})
    for e in new:
        path = next((v for k, v in UT_PATHS.items() if e.details["confirmation"].startswith(k)), "khác")
        rows.append({"group": "new", "kind": e.kind.value, "path": path, "volume": e.details["volume_profile"],
                     "later_rejected": rv.status_of(e) == REJECTED, "delay": e.confirmed_idx - e.idx, "exit_down": exit_down(e),
                     **_after(close, e.confirmed_idx, float(e.details["highest_high"]), horizon)})
    return rows


def sow_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SOW, LPSY của nhật ký (quy tắc cũ), SOW/LPSY mới đã xác nhận và ứng viên.
    "lost": close trên mức đã thủng (SOW) hoặc trên kháng cự (LPSY) trong `horizon` phiên sau xác nhận."""
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    dates = d.index
    rows: list[dict] = []
    new_sow = [e for e in rv.events if e.kind == EventType.SOW and dates[e.idx] >= START]
    new_lpsy = [e for e in rv.events if e.kind == EventType.LPSY and dates[e.idx] >= START]
    new_idx = {(e.kind, e.idx) for e in new_sow + new_lpsy}
    for e in res.distribution:
        if e.kind == EventType.SOW and dates[e.idx] >= START:
            rows.append({"group": "old_sow", "same_bar_as_new": (e.kind, e.idx) in new_idx,
                         **_after(close, e.confirmed_idx, float(e.details["support"]), horizon)})
        elif e.kind == EventType.LPSY and dates[e.idx] >= START:
            rows.append({"group": "old_lpsy", "same_bar_as_new": (e.kind, e.idx) in new_idx,
                         **_after(close, e.confirmed_idx, float(e.details["support"]), horizon)})
    for e in rv.candidates:
        if e.kind in (EventType.SOW, EventType.LPSY) and dates[e.idx] >= START:
            last = e.history[-1].status
            state = "merged" if last == EventStatus.REVISED else "failed" if last == EventStatus.INVALIDATED else "pending"
            rows.append({"group": f"cand_{e.kind.value.lower()}", "scope": e.details.get("scope", e.details.get("sow_scope")), "state": state,
                         "reason": e.history[-1].reason if last == EventStatus.INVALIDATED else ""})
    for e in new_sow:
        rows.append({"group": "new_sow", "scope": e.details["scope"], "form": e.details["form"], "locked": bool(e.details["floor_locked"]),
                     "later_rejected": rv.status_of(e) == REJECTED, "delay": e.confirmed_idx - e.idx,
                     **_after(close, e.confirmed_idx, float(e.details["level"]), horizon)})
    for e in new_lpsy:
        rows.append({"group": "new_lpsy", "scope": e.details["sow_scope"], "later_rejected": rv.status_of(e) == REJECTED,
                     **_after(close, e.confirmed_idx, float(e.details["resistance_level"]), horizon)})
    return rows


def sowhold_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SOW thủng support theo `sow_hold_bars` của v3 so với khi tắt. `back15`: close quay lại trên support trong 15 phiên sau xác nhận."""
    cfg = res.cfg
    off = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, revision=replace(cfg.revision, sow_hold_bars=0)))
    close, dates = res.df["close"].to_numpy(dtype=float), res.df.index
    rows: list[dict] = []
    for version, r in (("new", res), ("old", off)):
        rv = r.revision
        sows = [e for e in rv.events if e.kind == EventType.SOW and dates[e.idx] >= START]
        springs = [(e.range_id, e.idx) for e in rv.events if e.kind == EventType.SPRING and rv.status_of(e) == CONFIRMED]
        for e in sows:
            if e.details["scope"] != "breakdown":
                continue
            level = float(e.details["level"])
            rows.append({"group": f"{version}_sow", "delay": e.confirmed_idx - e.idx, "later_rejected": rv.status_of(e) == REJECTED,
                         "with_spring": rv.status_of(e) != REJECTED and any(rid == e.range_id and i >= e.idx for rid, i in springs),
                         "back15": _after(close, e.confirmed_idx, level, 15)["lost"], **_after(close, e.confirmed_idx, level, horizon)})
        drawn = [e.range_id for e in sows if rv.status_of(e) != REJECTED and (version == "old" or e.details["scope"] == "breakdown")]
        rows += [{"group": f"{version}_range", "labels": drawn.count(rid)} for rid in sorted(set(drawn))]
        rows += [{"group": f"{version}_lpsy"} for e in rv.events if e.kind == EventType.LPSY and dates[e.idx] >= START]
    return rows


def structure_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001, ARG001
    """Đếm cơ cấu của lớp đánh giá lại, để so trước và sau khi đổi định nghĩa một sự kiện (chạy được trên code cũ)."""
    rv, dates = res.revision, res.df.index
    rows = [{"group": "lps", "strength": e.details.get("strength", "?"), "alive": rv.status_of(e) == CONFIRMED}
            for e in rv.events if e.kind == EventType.LPS and dates[e.idx] >= START]
    for rid, v in rv.range_verdicts.items():
        if dates[v.start_idx] < START:
            continue
        seg = rv.phase_series.iloc[v.start_idx:]
        seg = seg[seg["range_id"] == rid]
        rows.append({"group": "range", "ever_confirmed": any(h.status == CONFIRMED for h in v.history), "final": v.status,
                     "has_d": bool((seg["phase"] == "D").any())})
    return rows


def lps_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """LPS xuyên nhẹ rồi lấy lại hỗ trợ (16/11/2026): so v3 (`lps_reclaim_bars`, `acc_markdown_context`) với chính v3 khi tắt hai khóa này.
    `lost`: có close dưới hỗ trợ quá `lps_max_depth` trong `horizon` phiên sau xác nhận."""
    cfg = load_config(str(CONFIG))
    old_cfg = replace(cfg, revision=replace(cfg.revision, lps_reclaim_bars=0, acc_markdown_context=False))
    old = analyze(res.df[["open", "high", "low", "close", "volume"]], old_cfg)
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    rows: list[dict] = []
    for version, r in (("new", res), ("old", old)):
        rv = r.revision
        for e in rv.events:
            if e.kind != EventType.LPS or dates[e.idx] < START:
                continue
            floor = float(e.details["support_level"]) * (1 - cfg.revision.lps_max_depth)
            rows.append({"group": f"{version}_lps", "reclaim": "reclaim_date" in e.details, "alive": rv.status_of(e) == CONFIRMED,
                         **_after(close, e.confirmed_idx, floor, horizon, below=True)})
        for v in rv.range_verdicts.values():
            if dates[v.start_idx] >= START and v.structure_type != "Re-accumulation":
                rows.append({"group": f"{version}_acc", "ever_confirmed": any(h.status == CONFIRMED for h in v.history)})
    return rows


_EARLY_KINDS = (EventType.SPRING, EventType.UT, EventType.UTAD)


def early_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Cú xuyên bắt đầu trước mốc min_bars_after_confirm (16/11/2026): so v3 (`early_penetration` bật) với chính v3 khi tắt."""
    return _toggle_rows(res, horizon, "early_penetration")


def restart_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Spring thất bại vì đáy mới, phiên đáy mới là cú xuyên mới (16/11/2026): so v3 (`spring_new_low_restart` bật) với chính v3 khi tắt."""
    return _toggle_rows(res, horizon, "spring_new_low_restart")


def deeperlow_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Phiên liền sau xác nhận thủng đáy Spring là cú xuyên mới (#107): so v3 (`spring_deeper_low_restart` bật) với chính v3 khi tắt."""
    return _toggle_rows(res, horizon, "spring_deeper_low_restart")


def _toggle_rows(res, horizon: int, key: str) -> list[dict]:  # noqa: ANN001
    """So v3 với chính v3 khi tắt khóa `key` của revision. Khóa so sánh: (loại, range, phiên xuyên đầu).
    `lost`: Spring có close dưới đáy, UT/UTAD có close trên đỉnh, trong `horizon` phiên sau xác nhận."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, revision=replace(cfg.revision, **{key: False})))
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index

    def keyed(r) -> dict:  # noqa: ANN001
        return {(e.kind, e.range_id, e.details["penetration_date"]): e for e in r.revision.events + r.revision.candidates
                if e.kind in _EARLY_KINDS and dates[e.idx] >= START and "penetration_date" in e.details}

    on_k, off_k = keyed(res), keyed(off)
    rows: list[dict] = []
    for k, e in on_k.items():
        ever = any(h.status == EventStatus.CONFIRMED for h in e.history)
        spring = e.kind == EventType.SPRING
        out = {"full": False, "lost": None, "ret": None}
        if ever:
            conf = next(h.idx for h in e.history if h.status == EventStatus.CONFIRMED)
            level = float(e.details["lowest_low"] if spring else e.details["highest_high"])
            out = _after(close, conf, level, horizon, below=spring)
        rows.append({"group": "new" if k not in off_k else "same", "kind": "Spring" if spring else "UT/UTAD", "ever": ever,
                     "alive": res.revision.status_of(e) == CONFIRMED, **out})
    rows += [{"group": "gone", "kind": "Spring" if k[0] == EventType.SPRING else "UT/UTAD"} for k in off_k if k not in on_k]
    return rows


def behavior_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """LPS miễn phiên từ chối giá thấp, Markup duy trì tính từ lần lấy lại kháng cự (16/11/2026): so v3 với chính v3 khi tắt
    `lps_rejection_exempt` và `mk_reclaim_resets`. LPS `lost`: close dưới hỗ trợ quá `lps_max_depth` trong `horizon` phiên sau xác nhận."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]],
                  replace(cfg, revision=replace(cfg.revision, lps_rejection_exempt=False, mk_reclaim_resets=False)))
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    rows: list[dict] = []
    for version, r in (("new", res), ("old", off)):
        rv = r.revision
        for e in rv.events:
            if e.kind == EventType.LPS and dates[e.idx] >= START:
                floor = float(e.details["support_level"]) * (1 - cfg.revision.lps_max_depth)
                rows.append({"group": f"{version}_lps", "alive": rv.status_of(e) == CONFIRMED, **_after(close, e.confirmed_idx, floor, horizon, below=True)})
        for h in rv.hypotheses:
            if h.stage != "Markup" or dates[h.start_idx] < START:
                continue
            conf = next((v.idx for v in h.history if v.status == CONFIRMED), None)
            out = {"full": False, "lost": None, "ret": None} if conf is None else _after(close, conf, close[conf], horizon, below=True)
            rows.append({"group": f"{version}_mk", "ever": conf is not None, "alive": h.status == CONFIRMED,
                         "established": h.state in ("Established Markup", "Extended Markup"), **out})
    return rows


def springtest_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Spring đặt tại phiên low thấp nhất, cú xuyên có đáy trên đáy Spring là Spring Test (16/11/2026): so v3 với chính v3 khi tắt
    `spring_at_lowest_low` và `spring_test_below_support`. Khóa so Spring: (range, phiên xuyên đầu). `lost`: close dưới đáy (Spring)
    hoặc dưới đáy Spring mẹ (Test) trong `horizon` phiên sau xác nhận."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]],
                  replace(cfg, revision=replace(cfg.revision, spring_at_lowest_low=False, spring_test_below_support=False)))
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index

    def springs(r) -> dict:  # noqa: ANN001
        return {(e.range_id, e.details["penetration_date"]): e for e in r.revision.events if e.kind == EventType.SPRING and dates[e.idx] >= START}

    on_s, off_s = springs(res), springs(off)
    tests = {(e.range_id, e.details["penetration_date"]) for e in res.revision.events + res.revision.candidates
             if e.kind == EventType.TEST and e.details.get("test_form") == "below_support"}
    rows: list[dict] = []
    for k, e in on_s.items():
        o = off_s.get(k)
        rows.append({"group": "spring_on", "shift": None if o is None else int(o.idx - e.idx),
                     **_after(close, e.confirmed_idx, float(e.details["lowest_low"]), horizon, below=True)})
    for k, e in off_s.items():
        if k not in on_s:
            rows.append({"group": "spring_off_only", "to_test": k in tests,
                         **_after(close, e.confirmed_idx, float(e.details["lowest_low"]), horizon, below=True)})
    for e in res.revision.events + res.revision.candidates:
        if e.kind == EventType.TEST and e.details.get("test_form") == "below_support" and dates[e.idx] >= START:
            ok = e.confirmed_idx >= 0
            out = _after(close, e.confirmed_idx, float(e.details["spring_low"]), horizon, below=True) if ok else {"full": False, "lost": None, "ret": None}
            rows.append({"group": "test_below", "ever": ok, "profile": e.details.get("volume_profile"), **out})
    return rows


def springtest_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["shift", "to_test", "ever", "profile", "full", "lost", "ret"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def sel(d: pd.DataFrame, g: str, **kw: object) -> pd.DataFrame:
        d = d[d["group"] == g]
        for k, v in kw.items():
            d = d[d[k] == v]
        return d

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |"

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Close dưới đáy (Test: đáy Spring), thật / placebo (%) | Lợi suất {horizon} phiên (%) |", "|---|---|---|---|",
         line("Spring khi bật", sel(real, "spring_on"), sel(plc, "spring_on")),
         line("Spring khi tắt, mất đi khi bật", sel(real, "spring_off_only"), sel(plc, "spring_off_only")),
         line("  trong đó thành Spring Test xuyên hỗ trợ", sel(real, "spring_off_only", to_test=True), sel(plc, "spring_off_only", to_test=True)),
         line("Spring Test xuyên hỗ trợ đã xác nhận", sel(real, "test_below", ever=True), sel(plc, "test_below", ever=True)),
         line("  volume thấp", sel(real, "test_below", ever=True, profile="thấp"), sel(plc, "test_below", ever=True, profile="thấp")),
         line("  volume cao", sel(real, "test_below", ever=True, profile="cao"), sel(plc, "test_below", ever=True, profile="cao")), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        on = sel(d, "spring_on")
        sh = on["shift"].dropna().astype(float)
        moved = sh[sh != 0]
        tb = sel(d, "test_below")
        L.append(f"- Dữ liệu {name}: {_n(len(on))} Spring khi bật, {_n(len(sh))} khớp được với khi tắt, {_n(len(moved))} đổi phiên đặt "
                 f"({'–' if moved.empty else f'{moved.abs().median():.0f}'} phiên trung vị, phiên mới sớm hơn ở {_n(int((moved > 0).sum()))} ca). "
                 f"Spring Test xuyên hỗ trợ: {_n(len(tb))} ứng viên, {_pct(tb['ever'])}% xác nhận.")
    return L


def scmulti_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SC nhiều phiên (16/11/2026): so v3 (`sc_multi_bars` 3) với chính v3 khi tắt. Mọi SC (đã và chưa xác nhận) từ 2018 của lần bật,
    `lost`: close dưới đáy SC (`lowest_low`) trong `horizon` phiên sau xác nhận. Đếm AR, ST, range Accumulation từng Confirmed ở hai lần chạy."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, revision=replace(cfg.revision, sc_multi_bars=0)))
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    rows: list[dict] = []
    for e in res.revision.events + res.revision.candidates:
        if e.kind != EventType.SC or dates[e.idx] < START or any(h.status == EventStatus.REVISED for h in e.history):
            continue
        ok = e.confirmed_idx >= 0
        out = _after(close, e.confirmed_idx, float(e.details.get("lowest_low", e.low)), horizon, below=True) if ok else {"full": False, "lost": None, "ret": None}
        relaxed = e.details.get("form") == "multi_bar" and float(res.df["vol_ratio"].iloc[e.idx]) <= cfg.sc.min_vol_ratio + 0.005
        rows.append({"group": "sc", "form": "multi_bar_relaxed" if relaxed else e.details.get("form"), "ever": ok,
                     "alive": res.revision.status_of(e) == CONFIRMED, **out})
    for version, r in (("new", res), ("old", off)):
        rv = r.revision
        for e in rv.events:
            if e.kind in (EventType.AR, EventType.ST) and dates[e.idx] >= START:
                rows.append({"group": f"{version}_{e.kind.value.lower()}"})
        for v in rv.range_verdicts.values():
            if dates[v.start_idx] >= START and v.structure_type != "Re-accumulation":
                rows.append({"group": f"{version}_acc", "ever": any(h.status == CONFIRMED for h in v.history)})
    return rows


def scmulti_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["form", "ever", "alive", "full", "lost", "ret"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame) -> str:
        ca, cb = a[a["ever"] == True], b[b["ever"] == True]  # noqa: E712
        fa, fb = ca[ca["full"] == True], cb[cb["full"] == True]  # noqa: E712
        return (f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['ever']), _pct(b['ever']))} | "
                f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(ca), ret(cb))} |")

    def sc(d: pd.DataFrame, form: str | None = None) -> pd.DataFrame:
        d = d[d["group"] == "sc"]
        return d if form is None else d[d["form"] == form]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| SC | n ứng viên, thật / placebo | Từng xác nhận (%) | Close dưới đáy SC (%) | Lợi suất {horizon} phiên (%) |", "|---|---|---|---|---|",
         line("Một phiên (biên độ rộng)", sc(real, "wide_spread"), sc(plc, "wide_spread")),
         line("Chuỗi khóa sàn", sc(real, "floor_chain"), sc(plc, "floor_chain")),
         line("Nhiều phiên, phiên cuối volume > 2 lần TB20", sc(real, "multi_bar"), sc(plc, "multi_bar")),
         line("Nhiều phiên, phiên cuối volume 1,5–2 lần, tổng chuỗi từ 3 lần (nới)", sc(real, "multi_bar_relaxed"), sc(plc, "multi_bar_relaxed")), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        cnt = {g: int((d["group"] == g).sum()) for g in ("old_ar", "new_ar", "old_st", "new_st")}
        oa, na = d[d["group"] == "old_acc"], d[d["group"] == "new_acc"]
        L.append(f"- Dữ liệu {name}: AR {_n(cnt['old_ar'])} -> {_n(cnt['new_ar'])}, ST {_n(cnt['old_st'])} -> {_n(cnt['new_st'])}; "
                 f"range nhãn Accumulation từng Confirmed {_n(int(oa['ever'].sum()))} -> {_n(int(na['ever'].sum()))} (trên {_n(len(oa))} -> {_n(len(na))} range).")
    return L


_SCVOL_VARIANTS = {
    "raw": {"sc_multi_raw_volume": True},
    "raw_wide": {"sc_multi_raw_volume": True, "sc_multi_wide_low_vol": True},
    "reclaim": {"sc_undercut_reclaim": True},
    "all": {"sc_multi_raw_volume": True, "sc_multi_wide_low_vol": True, "sc_undercut_reclaim": True},
}


def scvol_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SC nhiều phiên so volume thật, phiên cầu phủ định cú thủng đáy SC (16/11/2026): so từng biến thể với v3."""
    return _sc_variant_rows(res, horizon, _SCVOL_VARIANTS)


def sclowvol_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SC một phiên đủ biên độ, volume 1,5–2 lần TB20, chỉ xác nhận bằng phản ứng tăng mạnh (16/11/2026): so với v3."""
    return _sc_variant_rows(res, horizon, {"lowvol": {"sc_low_vol_min_ratio": 1.5}})


def _sc_variant_rows(res, horizon: int, variants: dict[str, dict]) -> list[dict]:  # noqa: ANN001
    """Mọi SC từ 2018 (bỏ ca gộp) của v3 và từng biến thể; `new`: SC đã xác nhận mà v3 không có hoặc chưa từng xác nhận.
    `lost`: close dưới đáy SC (`lowest_low`) trong `horizon` phiên sau xác nhận. Đếm AR, ST của mỗi lần chạy."""
    cfg = load_config(str(CONFIG))
    raw = res.df[["open", "high", "low", "close", "volume"]]
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index

    def scs(r) -> dict[int, Event]:  # noqa: ANN001
        return {e.idx: e for e in r.revision.events + r.revision.candidates
                if e.kind == EventType.SC and dates[e.idx] >= START and not any(h.status == EventStatus.REVISED for h in e.history)}

    base = scs(res)
    base_ok = {i for i, e in base.items() if e.confirmed_idx >= 0}
    rows: list[dict] = []
    for name, kw in [("v3", None), *variants.items()]:
        r = res if kw is None else analyze(raw, replace(cfg, revision=replace(cfg.revision, **kw)))
        for i, e in scs(r).items():
            ok = e.confirmed_idx >= 0
            out = _after(close, e.confirmed_idx, float(e.details.get("lowest_low", e.low)), horizon, below=True) if ok else {"full": False, "lost": None, "ret": None}
            rows.append({"group": "sc", "variant": name, "new": ok and i not in base_ok, "ever": ok, **out})
        for e in r.revision.events:
            if e.kind in (EventType.AR, EventType.ST) and dates[e.idx] >= START:
                rows.append({"group": e.kind.value.lower(), "variant": name})
    return rows


def scvol_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["variant", "new", "ever", "full", "lost", "ret"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def stats(d: pd.DataFrame) -> tuple[str, str, str]:
        ok = d[d["ever"] == True]  # noqa: E712
        return _n(len(ok)), _pct(ok[ok["full"] == True]["lost"]), ret(ok)  # noqa: E712

    def sel(d: pd.DataFrame, v: str, new: bool = False) -> pd.DataFrame:
        d = d[(d["group"] == "sc") & (d["variant"] == v)]
        return d[d["new"] == True] if new else d  # noqa: E712

    names = {"v3": "v3 hiện tại", "raw": "+ so volume thật", "raw_wide": "+ so volume thật, xét cả phiên đủ biên độ",
             "reclaim": "+ phiên cầu phủ định cú thủng", "all": "cả ba",
             "lowvol": "+ SC một phiên volume 1,5–2 lần, chỉ xác nhận bằng phản ứng mạnh"}
    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         "| Biến thể | SC đã xác nhận, thật / placebo | Close dưới đáy SC (%) | Lợi suất (%) | SC xác nhận mới so với v3 | Close dưới đáy, mới (%) | Lợi suất, mới (%) | AR, ST thật |",
         "|---|---|---|---|---|---|---|---|"]
    for v, name in names.items():
        if not (real["variant"] == v).any():
            continue
        a, b = stats(sel(real, v)), stats(sel(plc, v))
        na, nb = stats(sel(real, v, True)), stats(sel(plc, v, True))
        ar = int(((real["group"] == "ar") & (real["variant"] == v)).sum())
        st = int(((real["group"] == "st") & (real["variant"] == v)).sum())
        L.append(f"| {name} | {_pair(a[0], b[0])} | {_pair(a[1], b[1])} | {_pair(a[2], b[2])} | {_pair(na[0], nb[0])} | {_pair(na[1], nb[1])} | "
                 f"{_pair(na[2], nb[2])} | {_n(ar)}, {_n(st)} |")
    return L


def shallowexit_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Thoát range nông chờ xác nhận (16/11/2026, `ranges.shallow_exit_wait`): so v3 với chính v3 khi tắt. Mỗi lần thoát khi tắt
    (từ 2018), ghép range cùng phiên bắt đầu và xác nhận khi bật: `same` thoát cùng phiên, `delayed` thoát muộn hơn (`lag` phiên),
    `cancelled` không thoát ở lần đó. Từ phiên thoát x khi tắt: `ret` lợi suất `horizon` phiên theo chiều thoát (dương = đi tiếp
    theo chiều thoát), `back` close tại x + horizon đã quay lại trong [support, resistance]. Đo như ngày 16/11/2026: phía bật tắt
    `deep_exit_negation` (bật trong v3 từ 19/11/2026)."""
    cfg = load_config(str(CONFIG))
    ohlcv = res.df[["open", "high", "low", "close", "volume"]]
    base = replace(cfg, ranges=replace(cfg.ranges, deep_exit_negation=False))
    on = analyze(ohlcv, base).ranges if cfg.ranges.deep_exit_negation else res.ranges
    return _exit_compare_rows(res, horizon, on, analyze(ohlcv, replace(base, ranges=replace(base.ranges, shallow_exit_wait=0))).ranges)


def deepnegate_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Phủ định cú thoát sâu (19/11/2026, `ranges.deep_exit_negation`): so v3 với chính v3 khi tắt quy tắc này, cách ghép và số đo
    như `shallowexit_rows`."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, ranges=replace(cfg.ranges, deep_exit_negation=False)))
    return _exit_compare_rows(res, horizon, res.ranges, off.ranges)


def _exit_compare_rows(res, horizon: int, on_ranges, off_ranges) -> list[dict]:  # noqa: ANN001
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    on = {(r.start_idx, r.confirmed_idx): r for r in on_ranges}
    rows: list[dict] = []
    for r in off_ranges:
        x = r.end_confirmed_idx
        if x is None or dates[x] < START:
            continue
        m = on.get((r.start_idx, r.confirmed_idx))
        if m is not None and m.end_confirmed_idx == x:
            group, lag = "same", 0
        elif m is not None and m.end_confirmed_idx is not None and m.exit_direction == r.exit_direction and m.end_idx == r.end_idx:
            group, lag = "delayed", m.end_confirmed_idx - x
        else:
            group, lag = "cancelled", None
        sign = 1.0 if r.exit_direction == "up" else -1.0
        full = x + horizon < len(close)
        ret = sign * (close[x + horizon] / close[x] - 1) if full else None
        back = bool(r.support <= close[x + horizon] <= r.resistance) if full else None
        rows.append({"group": group, "dir": r.exit_direction, "lag": lag, "full": full, "ret": ret, "back": back})
    return rows


def shallowexit_report(df: pd.DataFrame, horizon: int, n_syms: int, rule: str = "shallow_exit_wait",
                       same: str = "giữ nguyên (thoát sâu)") -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["dir", "lag", "full", "ret", "back"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def sel(d: pd.DataFrame, g: str, direction: str) -> pd.DataFrame:
        return d[(d["group"] == g) & (d["dir"] == direction)]

    def lag(d: pd.DataFrame) -> str:
        v = d["lag"].dropna()
        return "–" if v.empty else f"{v.astype(float).median():.0f}"

    L = [f"Cache {n_syms} mã, thoát range từ {START:%Y}, `config/v3.yaml` so với khi tắt `{rule}`, placebo xáo trộn từng ngày (seed 1).",
         f"Lợi suất và \"quay lại range\" tính tại phiên thoát khi tắt + {horizon} phiên; lợi suất theo chiều thoát (dương = đi tiếp).", "",
         f"| Thoát | Nhóm khi bật | n, thật / placebo | Trễ (phiên, trung vị) | Lợi suất {horizon} phiên theo chiều thoát (%) | Quay lại range (%) |",
         "|---|---|---|---|---|---|"]
    names = {"same": same, "delayed": "xác nhận trễ", "cancelled": "hủy (lấy lại range)"}
    for direction, dn in (("down", "xuống"), ("up", "lên")):
        for g, gn in names.items():
            a, b = sel(real, g, direction), sel(plc, g, direction)
            fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
            L.append(f"| {dn} | {gn} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(lag(a), lag(b))} | {_pair(ret(a), ret(b))} | "
                     f"{_pair(_pct(fa['back']), _pct(fb['back']))} |")
    return L


def deepnegate_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    return shallowexit_report(df, horizon, n_syms, rule="deep_exit_negation", same="giữ nguyên")


def scinrange_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """SC rũ bỏ trong range (19/11/2026, `revision.sc_in_range_spring`): so v3 với chính v3 khi tắt khóa này. SC đã xác nhận khi tắt
    (từ 2018): `sc_in_range` bị bác bỏ khi bật (là Spring của range đang hoạt động), `sc_other` giữ nguyên; `lost` = close dưới đáy
    SC (`low`) trong `horizon` phiên sau xác nhận. Spring đã xác nhận chỉ có khi bật (`spring_new`, khóa: phiên Spring): `lost` = close
    dưới đáy Spring. `ret` lợi suất `horizon` phiên từ phiên xác nhận."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, revision=replace(cfg.revision, sc_in_range_spring=False)))
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    hit = {e.idx for e in res.revision.events if e.kind == EventType.SC and "in_range_id" in e.details}
    rows: list[dict] = []
    for e in off.revision.events:
        if e.kind == EventType.SC and dates[e.idx] >= START:
            rows.append({"group": "sc_in_range" if e.idx in hit else "sc_other", **_after(close, e.confirmed_idx, e.low, horizon, below=True)})
    old_springs = {e.idx for e in off.revision.events if e.kind == EventType.SPRING}
    for e in res.revision.events:
        if e.kind == EventType.SPRING and dates[e.idx] >= START and e.idx not in old_springs:
            rows.append({"group": "spring_new", **_after(close, e.confirmed_idx, e.low, horizon, below=True)})
    for e in off.revision.events:
        if e.kind == EventType.SPRING and dates[e.idx] >= START:
            rows.append({"group": "spring_old", **_after(close, e.confirmed_idx, e.low, horizon, below=True)})
    return rows


def scinrange_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["full", "lost", "ret"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def line(name: str, g: str) -> str:
        a, b = real[real["group"] == g], plc[plc["group"] == g]
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |"

    return [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml` so với khi tắt `sc_in_range_spring`, placebo xáo trộn từng ngày (seed 1).", "",
            f"| Nhóm | n, thật / placebo | Close dưới đáy sự kiện trong {horizon} phiên (%) | Lợi suất {horizon} phiên từ xác nhận (%) |",
            "|---|---|---|---|",
            line("SC bị bác bỏ khi bật (rũ bỏ trong range)", "sc_in_range"),
            line("SC giữ nguyên", "sc_other"),
            line("Spring mới khi bật", "spring_new"),
            line("Spring khi tắt (tham chiếu)", "spring_old")]


def stspring_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """ST cùng phiên với Spring đã xác nhận bị bác bỏ (16/11/2026, `st_spring_conflict`). Mọi ST từng xác nhận từ 2018;
    `lost`: close dưới giá kiểm tra (`test_price`) trong `horizon` phiên sau xác nhận ST."""
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    rows: list[dict] = []
    for e in res.revision.events:
        if e.kind == EventType.ST and dates[e.idx] >= START:
            hit = e.invalidated is not None and "Spring" in e.invalidated.reason
            rows.append({"group": "st_spring" if hit else "st_other", **_after(close, e.confirmed_idx, float(e.details["test_price"]), horizon, below=True)})
    return rows


def stspring_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["full", "lost", "ret"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def line(name: str, g: str) -> str:
        a, b = real[real["group"] == g], plc[plc["group"] == g]
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |"

    return [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận ST.", "",
            f"| ST từng xác nhận | n, thật / placebo | Close dưới giá kiểm tra (%) | Lợi suất {horizon} phiên (%) |", "|---|---|---|---|",
            line("Trùng phiên Spring đã xác nhận (bị bác bỏ)", "st_spring"), line("Còn lại", "st_other")]


_SC_CONFLICT = "đã xác nhận cùng phiên"


def armargin_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """AR chỉ dời khi đỉnh mới vượt AR hiện tại từ 0,5 ATR (16/11/2026, `ar_extend_min_atr`): "new" là v3 bật khóa, "old" là v3."""
    cfg = load_config(str(CONFIG))
    new = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, revision=replace(cfg.revision, ar_extend_min_atr=0.5)))
    return _ar_compare_rows(new, res, horizon)


def ar_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """AR dời lên đỉnh nhịp phản ứng cao hơn trước ST, SOW trùng phiên SC (16/11/2026): so v3 với chính v3 khi tắt `ar_extend` và
    `sow_sc_conflict`. AR đang hiệu lực (không REVISED): `lost` = close vượt `ar_high` (AR(d): xuống dưới `ar_low`) trong `horizon` phiên
    sau xác nhận, tức biên range ban đầu bị phá. SOW: `lost` = close trên mức đã thủng."""
    cfg = load_config(str(CONFIG))
    off = analyze(res.df[["open", "high", "low", "close", "volume"]],
                  replace(cfg, revision=replace(cfg.revision, ar_extend=False, sow_sc_conflict=False)))
    return _ar_compare_rows(res, off, horizon)


def _ar_compare_rows(res, off, horizon: int) -> list[dict]:  # noqa: ANN001
    close = res.df["close"].to_numpy(dtype=float)
    dates = res.df.index
    rows: list[dict] = []
    for version, r in (("new", res), ("old", off)):
        rv = r.revision
        for e in rv.events:
            if dates[e.idx] < START:
                continue
            if e.kind in (EventType.AR, EventType.AR_D) and not any(h.status == EventStatus.REVISED for h in e.history):
                up = e.kind == EventType.AR
                level = float(e.details["ar_high" if up else "ar_low"])
                rows.append({"group": f"{version}_ar", "kind": "AR" if up else "AR(d)", "moved": "extended_from" in e.details,
                             "bars": e.idx - int(next(x.idx for x in rv.events + rv.candidates
                                                      if x.kind in (EventType.SC, EventType.BC) and f"{x.date:%Y-%m-%d}" == e.details["sc_date" if up else "bc_date"])),
                             **_after(close, e.confirmed_idx, level, horizon, below=not up)})
            elif e.kind in (EventType.ST, EventType.ST_D):
                rows.append({"group": f"{version}_st", "alive": rv.status_of(e) == CONFIRMED})
            elif e.kind == EventType.SOW and version == "new" and e.details["scope"] == "breakdown":
                hit = e.invalidated is not None and _SC_CONFLICT in e.invalidated.reason
                rows.append({"group": "sow_sc" if hit else "sow_other", **_after(close, e.confirmed_idx, float(e.details["level"]), horizon)})
        if version == "new":
            continue
        new_lpsy = {(x.idx, x.details.get("sow_date")) for x in res.revision.events if x.kind == EventType.LPSY}
        rows += [{"group": "lpsy_gone"} for x in rv.events if x.kind == EventType.LPSY and dates[x.idx] >= START
                 and (x.idx, x.details.get("sow_date")) not in new_lpsy]
    return rows


_CLOSEBOUND_KINDS = {EventType.SPRING: "Spring", EventType.SOS: "SOS", EventType.LPS: "LPS", EventType.TEST: "Test", EventType.UTAD: "UTAD"}


_BOUNDARY_LABELS = {"close": "biên theo close", "close_support": "biên lai (hỗ trợ theo close, kháng cự theo High)",
                    "cluster": "biên kháng cự theo cụm"}


def closebound_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    return _boundary_rows(res, horizon, "close")


def hybridbound_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Biên lai (`boundary: close_support`, 16/11/2026): support theo close, resistance theo High."""
    return _boundary_rows(res, horizon, "close_support")


def clusterbound_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Kháng cự theo cụm High được chạm từ 2 lần (`boundary: cluster`, 22/12/2026), so với biên lai của v3."""
    return [{**r, "base": "biên lai của v3"} for r in _boundary_rows(res, horizon, "cluster")]


def psy_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """PSY (22/12/2026). `lost`: close vượt high phiên PSY trong `horizon` phiên sau xác nhận."""
    rv, d = res.revision, res.df
    close, high = d["close"].to_numpy(dtype=float), d["high"].to_numpy(dtype=float)
    psys = [e for e in rv.events if e.kind == EventType.PSY and d.index[e.idx] >= START]
    days = {e.details["bc_date"] for e in psys}
    return [{"group": "psy", "later_rejected": rv.status_of(e) == REJECTED, "gap": e.details["bars_before_bc"],
             **_after(close, e.confirmed_idx, float(high[e.idx]), horizon)} for e in psys] \
        + [{"group": "bc", "has_psy": f"{e.date:%Y-%m-%d}" in days} for e in rv.events if e.kind == EventType.BC and d.index[e.idx] >= START]


def psy_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys([*df.columns, "full", "lost", "ret", "later_rejected", "gap", "has_psy"])))
    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Dữ liệu | PSY | BC có PSY (%) | PSY tới BC, trung vị (phiên) | Về sau bị bác bỏ (%) | Close vượt high PSY (%) | Lợi suất {horizon} phiên (%) |",
         "|---|---|---|---|---|---|---|"]
    for name in ("thật", "placebo"):
        x, bc = (df[(df["data"] == name) & (df["group"] == g)] for g in ("psy", "bc"))
        full = x[x["full"] == True]  # noqa: E712
        L.append(f"| {name} | {_n(len(x))} | {_pct(bc['has_psy'])} | {x['gap'].median():.0f} | {_pct(x['later_rejected'])} | {_pct(full['lost'])} | {_pct(full['ret'])} |")
    return L


def redist_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    """Range sau Markdown (22/12/2026): mức đạt được của Accumulation, Re-distribution và hướng thoát về sau. `lost`: close dưới
    support trong `horizon` phiên từ phiên đầu tiên đạt Developing."""
    rv, close = res.revision, res.df["close"].to_numpy(dtype=float)
    rows: list[dict] = []
    for r in res.ranges:
        dist, acc = rv.distribution_verdicts.get(r.range_id), rv.range_verdicts.get(r.range_id)
        if r.confirmed_date < START or not ((dist is not None and dist.is_redistribution) or (acc is not None and not acc.is_reaccumulation)):
            continue
        for name, v in (("all", None), ("acc", acc), ("redist", dist)):
            i = r.confirmed_idx if name == "all" else next((h.idx for h in v.history if h.status == DEVELOPING), None) if v is not None else None
            if i is not None and (r.end_confirmed_idx is None or i < r.end_confirmed_idx):
                rows.append({"group": name, "down": None if r.exit_direction is None else r.exit_direction == "down",
                             "pos": float((close[i] - r.support) / r.height), **_after(close, i, r.support, horizon, below=True)})
    return rows


def redist_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    L = [f"Cache {n_syms} mã, range sau Markdown xác nhận từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Đo từ phiên đầu tiên đạt "
         f"Đang hình thành (dòng đầu: từ phiên xác nhận range), trong {horizon} phiên.", "",
         f"| Nhóm | n, thật / placebo | Vị trí trong range, thật / placebo (%) | Range thoát xuống, thật / placebo (%) | Close dưới support, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|---|"]
    for g, name in (("all", "Mọi range sau Markdown"), ("acc", "Accumulation đang hình thành"), ("redist", "Re-distribution đang hình thành")):
        a, b = (df[(df["data"] == d) & (df["group"] == g)] for d in ("thật", "placebo"))
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        L.append(f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['pos']), _pct(b['pos']))} | {_pair(_pct(a['down']), _pct(b['down']))} | "
                 f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(_pct(fa['ret']), _pct(fb['ret']))} |")
    return L


def _boundary_rows(res, horizon: int, boundary: str) -> list[dict]:  # noqa: ANN001
    """Biên range thử (`boundary`, 16/11/2026): so v3 (biên cấu trúc) với chính v3 khi đổi `ranges.boundary`.
    Sự kiện đã xác nhận, khóa (loại, phiên sự kiện). `lost` không phụ thuộc biên: Spring, SOS, LPS, Test có close dưới Low
    của phiên sự kiện, UTAD có close trên High, trong `horizon` phiên sau xác nhận."""
    cfg = load_config(str(CONFIG))
    other = analyze(res.df[["open", "high", "low", "close", "volume"]], replace(cfg, ranges=replace(cfg.ranges, boundary=boundary)))
    close = res.df["close"].to_numpy(dtype=float)
    high, low = res.df["high"].to_numpy(dtype=float), res.df["low"].to_numpy(dtype=float)
    dates = res.df.index

    def events(r) -> dict:  # noqa: ANN001
        return {(e.kind, e.idx): e for e in r.revision.events if e.kind in _CLOSEBOUND_KINDS and dates[e.idx] >= START}

    by = {"structural": events(res), "close": events(other)}
    status = {"structural": res.revision.status_of, "close": other.revision.status_of}
    rows: list[dict] = []
    for variant, evs in by.items():
        twin = by["close" if variant == "structural" else "structural"]
        for k, e in evs.items():
            up = e.kind == EventType.UTAD
            level = float(high[e.idx] if up else low[e.idx])
            rows.append({"group": variant, "label": _BOUNDARY_LABELS[boundary], "kind": _CLOSEBOUND_KINDS[e.kind], "shared": k in twin,
                         "alive": status[variant](e) == CONFIRMED,
                         **_after(close, e.confirmed_idx, level, horizon, below=not up)})
    return rows


def closebound_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def sel(d: pd.DataFrame, kind: str, variant: str, shared: bool | None) -> pd.DataFrame:
        d = d[(d["group"] == variant) & (d["kind"] == kind)]
        return d if shared is None else d[d["shared"] == shared]

    L = [f"Cache {n_syms} mã, sự kiện đã xác nhận từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). "
         f"Số đo trong {horizon} phiên sau xác nhận.", "",
         "| Sự kiện | Nhóm | n, thật / placebo | Còn xác nhận, thật / placebo (%) | Mất mốc, thật / placebo (%) | "
         f"Lợi suất {horizon} phiên, thật / placebo (%) |", "|---|---|---|---|---|---|"]
    label = df["label"].dropna().iloc[0]
    base = df["base"].dropna().iloc[0] if "base" in df.columns else "biên cấu trúc"
    groups = (("structural", None, f"{base}, tất cả"), ("close", None, f"{label}, tất cả"),
              ("close", False, f"chỉ có với {label}"), ("structural", False, f"chỉ có với {base}"))
    for kind in _CLOSEBOUND_KINDS.values():
        for variant, shared, name in groups:
            a, b = sel(real, kind, variant, shared), sel(plc, kind, variant, shared)
            fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
            L.append(f"| {kind} | {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['alive']), _pct(b['alive']))} | "
                     f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |")
    L.append("")
    L.append(f"Mất mốc: Spring, SOS, LPS, Test có close dưới Low của phiên sự kiện, UTAD có close trên High, trong {horizon} phiên "
             "sau xác nhận (không phụ thuộc biên). Khóa so khớp: loại sự kiện và phiên sự kiện.")
    return L


EVENTS = {"bc": bc_rows, "sos": sos_rows, "ps": ps_rows, "ut": ut_rows, "sow": sow_rows, "sowhold": sowhold_rows, "structure": structure_rows, "lps": lps_rows,
          "early": early_rows, "behavior": behavior_rows, "ar": ar_rows, "restart": restart_rows, "deeperlow": deeperlow_rows, "springtest": springtest_rows, "scmulti": scmulti_rows, "stspring": stspring_rows,
          "scvol": scvol_rows, "sclowvol": sclowvol_rows, "armargin": armargin_rows,
          "shallowexit": shallowexit_rows, "deepnegate": deepnegate_rows, "scinrange": scinrange_rows, "closebound": closebound_rows,
          "hybridbound": hybridbound_rows, "clusterbound": clusterbound_rows, "psy": psy_rows, "redist": redist_rows}


def one(job: tuple[str, str, str, int, int | None]) -> list[dict]:
    sym, cache_dir, event, horizon, seed = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return []
    if seed is not None:
        df = shuffle_days(df, seed + zlib.crc32(sym.encode()) % 100_000)
    rows = EVENTS[event](analyze(df, load_config(str(CONFIG))), horizon)
    # Dòng "_analyzed" để đếm số mã đã phân tích, kể cả mã không có sự kiện nào
    return [{"sym": sym, "data": "thật" if seed is None else "placebo", **r} for r in [{"group": "_analyzed"}] + rows]


def _pct(s: pd.Series) -> str:
    s = s.dropna()
    return "–" if s.empty else f"{100 * s.astype(float).mean():.1f}".replace(".", ",")


def _n(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _pair(real: str, plc: str) -> str:
    return f"{real} / {plc}"


def bc_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        ret = _pair(("+" if fa["ret"].mean() >= 0 else "−") + f"{abs(100 * fa['ret'].mean()):.1f}".replace(".", ","),
                    ("+" if fb["ret"].mean() >= 0 else "−") + f"{abs(100 * fb['ret'].mean()):.1f}".replace(".", ",")) if len(fa) and len(fb) else "–"
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {ret} |"

    def grp(d: pd.DataFrame, g: str) -> pd.DataFrame:
        return d[d["group"] == g]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close vượt đỉnh BC, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("BC theo quy tắc cũ", grp(real, "old"), grp(plc, "old"), rejected=False),
         line("BC xác nhận theo định nghĩa mới", grp(real, "new"), grp(plc, "new"))]
    for p in ("phản ứng giảm mạnh", "AR(d)", "ngừng tăng"):
        L.append(line(f"Xác nhận bằng {p}", grp(real, "new")[grp(real, "new")["path"] == p], grp(plc, "new")[grp(plc, "new")["path"] == p]))
    for s, label in (("cùng phiên", "Có dấu hiệu cung cùng phiên"), ("chờ phản ứng", "Không có dấu hiệu cung cùng phiên")):
        L.append(line(label, grp(real, "new")[grp(real, "new")["supply"] == s], grp(plc, "new")[grp(plc, "new")["supply"] == s]))
    L.append("")
    for name, d in (("thật", real), ("placebo", plc)):
        new, only, merged, old = grp(d, "new"), grp(d, "candidate_only"), grp(d, "merged"), grp(d, "old")
        total = len(new) + len(only)
        L.append(f"- Dữ liệu {name}: {_n(total)} ứng viên (không tính {_n(len(merged))} ca gộp), {_pct(pd.Series([True] * len(new) + [False] * len(only)))}% được xác nhận; "
                 f"trễ xác nhận trung vị {new['delay'].median():.0f} phiên. {_pct(old['same_bar_as_new'])}% BC cũ trùng phiên với BC mới đã xác nhận. "
                 f"Dạng chuỗi tăng trần: {_n(int((new['form'] == 'ceiling_chain').sum()))} ca.")
        why = only["reason"].str.replace(r"\d[\d.,]*", "N", regex=True).value_counts().head(3)
        L.append(f"  Lý do chưa xác nhận phổ biến: " + "; ".join(f"{k} ({_n(v)})" for k, v in why.items()) + ".")
        for g, label in (("ar_d", "AR(d)"), ("st_d", "ST(d)")):
            x = grp(d, g)
            L.append(f"  {label} theo BC mới: {_n(len(x))} ứng viên, {_pct(x['confirmed'])}% từng xác nhận, {_pct(x['alive'])}% còn xác nhận ở cuối dữ liệu.")
    return L


def sos_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(x: pd.DataFrame) -> str:
        return "–" if x.empty else ("+" if x["ret"].mean() >= 0 else "−") + f"{abs(100 * x['ret'].mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(fa), ret(fb))} |"

    def new(d: pd.DataFrame, scope: str | None = None) -> pd.DataFrame:
        x = d[d["group"] == "new"]
        return x if scope is None else x[x["scope"] == scope]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close quay lại dưới mức đã vượt, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("SOS theo quy tắc cũ", real[real["group"] == "old"], plc[plc["group"] == "old"], rejected=False),
         line("SOS breakout theo định nghĩa mới", new(real, "breakout"), new(plc, "breakout")),
         line("SOS reclaim theo định nghĩa mới", new(real, "reclaim"), new(plc, "reclaim")),
         line("SOS nội bộ", new(real, "internal"), new(plc, "internal"))]
    for flag, label in ((True, "Breakout, phiên khóa trần"), (False, "Breakout, không khóa trần")):
        a, b = new(real, "breakout"), new(plc, "breakout")
        L.append(line(label, a[a["locked"] == flag], b[b["locked"] == flag]))
    L.append("")
    for name, d in (("thật", real), ("placebo", plc)):
        only, old = d[d["group"] == "candidate_only"], d[d["group"] == "old"]
        for scope, label in (("breakout", "breakout"), ("reclaim", "reclaim"), ("internal", "nội bộ")):
            ok, rest = new(d, scope), only[only["scope"] == scope]
            merged, failed = int((rest["state"] == "merged").sum()), int((rest["state"] == "failed").sum())
            total = len(ok) + len(rest) - merged
            share = "–" if total == 0 else f"{100 * len(ok) / total:.1f}".replace(".", ",")
            L.append(f"- Dữ liệu {name}, {label}: {_n(total)} ứng viên (không tính {_n(merged)} phiên gộp), {share}% được xác nhận, "
                     f"{_n(failed)} ca quay lại dưới mức đã vượt trong 3 phiên.")
        L.append(f"  {_pct(old['same_bar_as_new'])}% SOS cũ trùng phiên với SOS mới đã xác nhận (breakout hoặc reclaim).")
    return L


def ps_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    # Mẫu nhỏ có thể thiếu cột (không có nhóm nào ghi cột đó): thêm cột rỗng để báo cáo vẫn chạy
    cols = ("full", "lost", "ret", "later_rejected", "same_bar_as_new", "state", "reacted", "has_ps", "gap", "depth_atr", "delay")
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + list(cols))))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(x: pd.DataFrame) -> str:
        r = x["ret"].dropna()
        return "–" if r.empty else ("+" if r.mean() >= 0 else "−") + f"{abs(100 * r.mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(fa), ret(fb))} |"

    def grp(d: pd.DataFrame, g: str) -> pd.DataFrame:
        return d[d["group"] == g]

    def num(x: float) -> str:
        return "–" if pd.isna(x) else f"{x:.1f}".replace(".", ",")

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close dưới low PS, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("PS theo quy tắc cũ", grp(real, "old"), grp(plc, "old"), rejected=False),
         line("PS xác nhận theo định nghĩa mới", grp(real, "new"), grp(plc, "new")), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        new, only, old, sc = grp(d, "new"), grp(d, "candidate_only"), grp(d, "old"), grp(d, "sc")
        total = len(new) + len(only)
        reacted = len(new) + int(only["reacted"].fillna(False).astype(bool).sum())
        L.append(f"- Dữ liệu {name}: {_n(total)} ứng viên, {_pct(pd.Series([True] * reacted + [False] * (total - reacted)))}% có phản ứng tăng, "
                 f"{_pct(pd.Series([True] * len(new) + [False] * len(only)))}% được xác nhận. "
                 f"{_pct(sc['has_ps'])}% SC mới đã xác nhận có PS ({_n(len(sc))} SC). {_pct(old['same_bar_as_new'])}% PS cũ trùng phiên với PS mới.")
        L.append(f"  PS tới SC: trung vị {num(new['gap'].median())} phiên; đáy SC thấp hơn low PS trung vị {num(new['depth_atr'].median())} ATR; "
                 f"trễ xác nhận trung vị {num(new['delay'].median())} phiên.")
        ends = "; ".join(f"{k} ({_n(v)})" for k, v in only["state"].value_counts().items())
        L.append(f"  Kết cục ứng viên chưa xác nhận: {ends or 'không có'}.")
    return L


def ut_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    cols = ("full", "lost", "ret", "later_rejected", "same_bar_as_new", "state", "kind", "path", "volume", "exit_down", "delay")
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + list(cols))))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(x: pd.DataFrame) -> str:
        r = x["ret"].dropna()
        return "–" if r.empty else ("+" if r.mean() >= 0 else "−") + f"{abs(100 * r.mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        return (f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | "
                f"{_pair(_pct(a['exit_down']), _pct(b['exit_down']))} | {_pair(ret(fa), ret(fb))} |")

    def new(d: pd.DataFrame, **kw: str) -> pd.DataFrame:
        x = d[d["group"] == "new"]
        for k, v in kw.items():
            x = x[x[k] == v]
        return x

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận. "
         "\"Range thoát xuống\" tính trên các range đã kết thúc sau phiên xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close vượt đỉnh upthrust, thật / placebo (%) | Range thoát xuống, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|---|",
         line("UTAD theo quy tắc cũ", real[real["group"] == "old"], plc[plc["group"] == "old"], rejected=False),
         line("UT theo định nghĩa mới", new(real, kind="UT"), new(plc, kind="UT")),
         line("UTAD theo định nghĩa mới", new(real, kind="UTAD"), new(plc, kind="UTAD"))]
    for p in UT_PATHS.values():
        L.append(line(f"Xác nhận bằng {p}", new(real, path=p), new(plc, path=p)))
    for v in ("cao", "thấp"):
        L.append(line(f"Volume {v}", new(real, volume=v), new(plc, volume=v)))
    L.append("")
    for name, d in (("thật", real), ("placebo", plc)):
        only, old = d[d["group"] == "candidate_only"], d[d["group"] == "old"]
        for k in ("UT", "UTAD"):
            ok, rest = new(d, kind=k), only[only["kind"] == k]
            merged = int((rest["state"] == "gộp").sum())
            total = len(ok) + len(rest) - merged
            share = "–" if total == 0 else f"{100 * len(ok) / total:.1f}".replace(".", ",")
            ends = "; ".join(f"{s} ({_n(v)})" for s, v in rest["state"].value_counts().items() if s != "gộp")
            L.append(f"- Dữ liệu {name}, {k}: {_n(total)} ứng viên (không tính {_n(merged)} ca gộp), {share}% được xác nhận. "
                     f"Kết cục ứng viên chưa xác nhận: {ends or 'không có'}.")
        L.append(f"  {_pct(old['same_bar_as_new'])}% UTAD cũ trùng phiên với UT hoặc UTAD mới đã xác nhận.")
    return L


def sowhold_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(x: pd.Series) -> str:
        r = x.dropna()
        return "–" if r.empty else f"{100 * r.mean():+.1f}".replace(".", ",").replace("-", "−")

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Thật / placebo.", "",
         f"| SOW thủng support | n | Số phiên chờ (trung vị) | Close trên support trong 15 phiên sau xác nhận (%) | ... trong {horizon} phiên (%) | Lợi suất {horizon} phiên (%) | Cùng range về sau có Spring (%) |",
         "|---|---|---|---|---|---|---|"]
    for v, name in (("old", "Trước (`sow_hold_bars: 0`)"), ("new", "Sau (v3)")):
        a, b = (d[d["group"] == f"{v}_sow"] for d in (real, plc))
        L.append(f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(*(f'{x['delay'].median():.0f}' for x in (a, b)))} | {_pair(_pct(a['back15']), _pct(b['back15']))} "
                 f"| {_pair(_pct(a['lost']), _pct(b['lost']))} | {_pair(ret(a['ret']), ret(b['ret']))} | {_pair(_pct(a['with_spring']), _pct(b['with_spring']))} |")
    L.append("")
    for name, d in (("thật", real), ("placebo", plc)):
        r = {v: d[d["group"] == f"{v}_range"]["labels"] for v in ("old", "new")}
        L.append(f"- Dữ liệu {name}: range có hơn một nhãn SOW {_n(int((r['old'] > 1).sum()))}/{_n(len(r['old']))} -> {_n(int((r['new'] > 1).sum()))}/{_n(len(r['new']))}; "
                 f"LPSY đã xác nhận {_n(int((d['group'] == 'old_lpsy').sum()))} -> {_n(int((d['group'] == 'new_lpsy').sum()))}.")
    return L


def sow_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    cols = ("full", "lost", "ret", "later_rejected", "same_bar_as_new", "state", "scope", "form", "locked", "reason", "delay")
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + list(cols))))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(x: pd.DataFrame) -> str:
        r = x["ret"].dropna()
        return "–" if r.empty else ("+" if r.mean() >= 0 else "−") + f"{abs(100 * r.mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(fa), ret(fb))} |"

    def grp(d: pd.DataFrame, g: str, **kw: object) -> pd.DataFrame:
        x = d[d["group"] == g]
        for k, v in kw.items():
            x = x[x[k] == v]
        return x

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận. "
         "\"Close trên mức\": SOW là mức đã thủng (quy tắc cũ: support), LPSY là kháng cự.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close trên mức, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("SOW theo quy tắc cũ", grp(real, "old_sow"), grp(plc, "old_sow"), rejected=False),
         line("SOW breakdown theo định nghĩa mới", grp(real, "new_sow", scope="breakdown"), grp(plc, "new_sow", scope="breakdown")),
         line("SOW nội bộ", grp(real, "new_sow", scope="internal"), grp(plc, "new_sow", scope="internal")),
         line("SOW breakdown, chuỗi khóa sàn", grp(real, "new_sow", form="floor_chain"), grp(plc, "new_sow", form="floor_chain")),
         line("LPSY theo quy tắc cũ", grp(real, "old_lpsy"), grp(plc, "old_lpsy"), rejected=False),
         line("LPSY mới sau SOW breakdown", grp(real, "new_lpsy", scope="breakdown"), grp(plc, "new_lpsy", scope="breakdown")),
         line("LPSY mới sau SOW nội bộ", grp(real, "new_lpsy", scope="internal"), grp(plc, "new_lpsy", scope="internal")), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        for scope, label in (("breakdown", "breakdown"), ("internal", "nội bộ")):
            ok, rest = grp(d, "new_sow", scope=scope), grp(d, "cand_sow", scope=scope)
            merged, failed = int((rest["state"] == "merged").sum()), int((rest["state"] == "failed").sum())
            total = len(ok) + len(rest) - merged
            share = "–" if total == 0 else f"{100 * len(ok) / total:.1f}".replace(".", ",")
            L.append(f"- Dữ liệu {name}, SOW {label}: {_n(total)} ứng viên (không tính {_n(merged)} phiên gộp), {share}% được xác nhận, "
                     f"{_n(failed)} ca lấy lại mức đã thủng trong 3 phiên.")
        lp_ok, lp_rest = grp(d, "new_lpsy"), grp(d, "cand_lpsy")
        total = len(lp_ok) + len(lp_rest)
        share = "–" if total == 0 else f"{100 * len(lp_ok) / total:.1f}".replace(".", ",")
        why = lp_rest["reason"].fillna("").astype(str).str.replace(r"\d[\d.,]*", "N", regex=True)
        why = why[why != ""].value_counts().head(3)
        L.append(f"  LPSY: {_n(total)} ứng viên, {share}% được xác nhận. Lý do bác bỏ phổ biến: "
                 + ("; ".join(f"{k} ({_n(v)})" for k, v in why.items()) or "không có") + ".")
        L.append(f"  {_pct(grp(d, 'old_sow')['same_bar_as_new'])}% SOW cũ và {_pct(grp(d, 'old_lpsy')['same_bar_as_new'])}% LPSY cũ trùng phiên với bản mới đã xác nhận.")
    return L


def structure_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:  # noqa: ARG001
    L = [f"Cache {n_syms} mã, từ {START:%Y}, `config/v3.yaml`.", ""]
    for name in ("thật", "placebo"):
        d = df[df["data"] == name]
        lps, rg = d[d["group"] == "lps"], d[d["group"] == "range"]
        by = lps["strength"].value_counts().to_dict()
        L.append(f"- Dữ liệu {name}: {_n(len(lps))} LPS từng xác nhận ({', '.join(f'{k}: {_n(v)}' for k, v in sorted(by.items()))}), "
                 f"{_pct(lps['alive'])}% còn xác nhận ở cuối dữ liệu. {_n(len(rg))} range có nhãn Accumulation hoặc Re-accumulation, "
                 f"{_n(int(rg['ever_confirmed'].sum()))} range từng Confirmed, {_n(int((rg['final'] == CONFIRMED).sum()))} còn Confirmed ở cuối, "
                 f"{_n(int(rg['has_d'].sum()))} range có pha D.")
    return L


def lps_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        return (f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['alive']), _pct(b['alive']))} | "
                f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |")

    def grp(d: pd.DataFrame, g: str, **kw: object) -> pd.DataFrame:
        d = d[d["group"] == g]
        for k, v in kw.items():
            d = d[d[k] == v]
        return d

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Còn xác nhận ở cuối, thật / placebo (%) | Close thủng hỗ trợ quá 3%, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("LPS khi tắt (tối đa 4 close dưới hỗ trợ)", grp(real, "old_lps"), grp(plc, "old_lps")),
         line("LPS khi bật (lấy lại hỗ trợ trong 10 phiên)", grp(real, "new_lps"), grp(plc, "new_lps")),
         line("  trong đó xuyên rồi lấy lại hỗ trợ", grp(real, "new_lps", reclaim=True), grp(plc, "new_lps", reclaim=True)), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        a, b = grp(d, "old_acc"), grp(d, "new_acc")
        L.append(f"- Dữ liệu {name}: range nhãn Accumulation {_n(len(a))} -> {_n(len(b))}, từng Confirmed "
                 f"{_n(int(a['ever_confirmed'].sum()))} -> {_n(int(b['ever_confirmed'].sum()))}.")
    return L


def early_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def sel(d: pd.DataFrame, g: str, kind: str) -> pd.DataFrame:
        return d[(d["group"] == g) & (d["kind"] == kind)]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         "| Nhóm | n, thật / placebo | Từng xác nhận, thật / placebo (%) | Mất mốc, thật / placebo (%) | "
         f"Lợi suất {horizon} phiên, thật / placebo (%) |", "|---|---|---|---|---|"]
    for kind, lost in (("Spring", "close dưới đáy"), ("UT/UTAD", "close trên đỉnh")):
        for g, name in (("same", "có cả khi tắt"), ("new", "chỉ có khi bật")):
            a, b = sel(real, g, kind), sel(plc, g, kind)
            ca, cb = a[a["ever"] == True], b[b["ever"] == True]  # noqa: E712
            fa, fb = ca[ca["full"] == True], cb[cb["full"] == True]  # noqa: E712
            L.append(f"| {kind} {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['ever']), _pct(b['ever']))} | "
                     f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(ca), ret(cb))} |")
    L.append("")
    L.append("Mất mốc: Spring có " + "close dưới đáy, UT/UTAD có close trên đỉnh trong "
             f"{horizon} phiên sau xác nhận. Sự kiện chỉ có khi tắt (mất đi khi bật): thật "
             f"{_n(len(real[real['group'] == 'gone']))}, placebo {_n(len(plc[plc['group'] == 'gone']))}.")
    return L


def behavior_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def g(d: pd.DataFrame, name: str) -> pd.DataFrame:
        return d[d["group"] == name]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| LPS | n, thật / placebo | Còn xác nhận ở cuối (%) | Close thủng hỗ trợ quá 3% (%) | Lợi suất {horizon} phiên (%) |", "|---|---|---|---|---|"]
    for v, name in (("old", "khi tắt"), ("new", "khi bật")):
        a, b = g(real, f"{v}_lps"), g(plc, f"{v}_lps")
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        L.append(f"| LPS {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['alive']), _pct(b['alive']))} | "
                 f"{_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |")
    L += ["", f"| Markup | n, thật / placebo | Từng Confirmed (%) | Established hoặc Extended ở cuối (%) | Close dưới mức lúc Confirmed (%) | Lợi suất {horizon} phiên sau Confirmed (%) |",
          "|---|---|---|---|---|---|"]
    for v, name in (("old", "khi tắt"), ("new", "khi bật")):
        a, b = g(real, f"{v}_mk"), g(plc, f"{v}_mk")
        ca, cb = a[a["ever"] == True], b[b["ever"] == True]  # noqa: E712
        fa, fb = ca[ca["full"] == True], cb[cb["full"] == True]  # noqa: E712
        L.append(f"| Markup {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(_pct(a['ever']), _pct(b['ever']))} | "
                 f"{_pair(_pct(a['established']), _pct(b['established']))} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(ca), ret(cb))} |")
    return L


def ar_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    df = df.reindex(columns=list(dict.fromkeys(list(df.columns) + ["kind", "moved", "bars", "full", "lost", "ret", "alive"])))
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def ret(d: pd.DataFrame) -> str:
        d = d[d["full"] == True]  # noqa: E712
        return "–" if d.empty else ("+" if d["ret"].mean() >= 0 else "−") + f"{abs(100 * d['ret'].mean()):.1f}".replace(".", ",")

    def sel(d: pd.DataFrame, g: str, **kw: object) -> pd.DataFrame:
        d = d[d["group"] == g]
        for k, v in kw.items():
            d = d[d[k] == v]
        return d

    def bars(d: pd.DataFrame) -> str:
        b = d["bars"].dropna()
        return "–" if b.empty else f"{b.astype(float).median():.0f}"

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {_pair(bars(a), bars(b))} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {_pair(ret(a), ret(b))} |"

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Số phiên từ cao trào tới AR (trung vị) | Close phá biên AR, thật / placebo (%) | Lợi suất {horizon} phiên (%) |",
         "|---|---|---|---|---|"]
    for kind in ("AR", "AR(d)"):
        L.append(line(f"{kind} khi tắt", sel(real, "old_ar", kind=kind), sel(plc, "old_ar", kind=kind)))
        L.append(line(f"{kind} khi bật", sel(real, "new_ar", kind=kind), sel(plc, "new_ar", kind=kind)))
        L.append(line(f"  trong đó đã dời lên đỉnh mới" if kind == "AR" else "  trong đó đã dời xuống đáy mới",
                      sel(real, "new_ar", kind=kind, moved=True), sel(plc, "new_ar", kind=kind, moved=True)))
    L += ["", f"| SOW breakdown | n, thật / placebo | — | Close trên mức đã thủng (%) | Lợi suất {horizon} phiên (%) |", "|---|---|---|---|---|",
          line("Trùng phiên SC đã xác nhận (bị bác bỏ khi bật)", sel(real, "sow_sc"), sel(plc, "sow_sc")),
          line("Còn lại", sel(real, "sow_other"), sel(plc, "sow_other")), ""]
    for name, d in (("thật", real), ("placebo", plc)):
        o, n = sel(d, "old_st"), sel(d, "new_st")
        L.append(f"- Dữ liệu {name}: ST từng xác nhận {_n(len(o))} -> {_n(len(n))}; LPSY mất đi khi bật (nền là SOW trùng SC) {_n(len(sel(d, 'lpsy_gone')))}.")
    return L


REPORTS = {"bc": bc_report, "sos": sos_report, "ps": ps_report, "ut": ut_report, "sow": sow_report, "sowhold": sowhold_report, "structure": structure_report,
           "lps": lps_report, "early": early_report, "behavior": behavior_report, "ar": ar_report, "restart": early_report, "deeperlow": early_report, "springtest": springtest_report, "scmulti": scmulti_report, "stspring": stspring_report, "scvol": scvol_report, "sclowvol": scvol_report, "armargin": ar_report, "shallowexit": shallowexit_report, "deepnegate": deepnegate_report, "scinrange": scinrange_report, "closebound": closebound_report, "hybridbound": closebound_report,
           "clusterbound": closebound_report, "psy": psy_report, "redist": redist_report}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Số đo khám phá cho sự kiện định nghĩa lại")
    ap.add_argument("--event", choices=sorted(EVENTS), required=True)
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--out", default="output/explore")
    ap.add_argument("--horizon", type=int, default=60)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=None, help="chỉ chạy N mã đầu (thử nhanh)")
    a = ap.parse_args()
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(a.cache_dir).glob("*_1D.csv"))]
    syms = [s for s in syms if s not in INDEX_SYMBOLS][:a.limit]
    jobs = [(s, a.cache_dir, a.event, a.horizon, seed) for seed in (None, a.seed) for s in syms]
    rows: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(one, jobs, chunksize=2):
            rows += r
    df = pd.DataFrame(rows)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    df.to_csv(out / f"{a.event}_rows.csv", index=False)
    text = "\n".join(REPORTS[a.event](df, a.horizon, df.loc[df["data"] == "thật", "sym"].nunique()))
    (out / f"{a.event}_report.md").write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
