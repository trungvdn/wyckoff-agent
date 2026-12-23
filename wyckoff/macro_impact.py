"""Tab Tác động của trang Vĩ mô 2.0 (#83, docs/macro.md#tác-động): yếu tố vĩ mô nào thường chạm tới nhóm ngành nào.

Bảng `LINKS` là cơ chế kinh tế thường gặp, soạn tay và cố định, viết đủ hai chiều cho từng ô; code chỉ chọn chiều theo số
đang có. Không phải kết quả thống kê, không gắn mã cổ phiếu, thứ tự ngành cố định và không phải xếp hạng (CLAUDE.md, bất
biến 6). Yếu tố có số chậm cập nhật thì không đánh giá; yếu tố chưa vượt ngưỡng theo dõi thì không coi là có tác động.
"""
from __future__ import annotations

from typing import Any

from wyckoff.agent.macro_summary import _date
from wyckoff.fmt import vn_num
from wyckoff.macro_insights import _outdated
from wyckoff.macro_lab import amount, period_short
from wyckoff.macro_world import VIX_HIGH, VIX_LOW

SUPPORT, PRESSURE, MIXED, WATCH, UNKNOWN = "support", "pressure", "mixed", "watch", "unknown"
EFFECT_LABEL = {SUPPORT: "Hỗ trợ", PRESSURE: "Gây áp lực", MIXED: "Hai chiều", WATCH: "Chưa vượt ngưỡng", UNKNOWN: "Chưa đánh giá"}

# (mã, tên, nơi phát sinh); thứ tự là thứ tự cột
FACTORS: tuple[tuple[str, str, str], ...] = (
    ("growth", "Tăng trưởng", "vn"), ("inflation", "Lạm phát", "vn"), ("monetary", "Lãi suất", "vn"), ("fx", "Tỷ giá", "vn"),
    ("usd", "Chỉ số USD", "world"), ("fed", "Lãi suất Fed", "world"), ("yield", "Lợi suất Mỹ", "world"),
    ("oil", "Dầu Brent", "world"), ("vix", "VIX", "world"), ("cny", "USD/CNY", "world"), ("copper", "Giá đồng", "world"),
    ("iron_ore", "Quặng sắt", "world"),
)
SECTORS: tuple[tuple[str, str], ...] = (
    ("bank", "Ngân hàng"), ("broker", "Chứng khoán"), ("property", "Bất động sản"), ("park", "Khu công nghiệp"), ("steel", "Thép"),
    ("build", "Xây dựng, vật liệu"), ("retail", "Bán lẻ, tiêu dùng"), ("export", "Dệt may, thủy sản, gỗ"),
    ("logistics", "Vận tải, logistics"), ("airline", "Hàng không"), ("energy", "Dầu khí"),
    ("chemical", "Hóa chất, nhựa, phân bón"), ("electric", "Thiết bị điện"),
)

S, P, M = SUPPORT, PRESSURE, MIXED
# LINKS[ngành][yếu tố] = {chiều của yếu tố: (tác động, vì sao)}. Chiều `flat` chỉ có ở lãi suất điều hành: giữ nguyên cũng
# là một trạng thái đáng nói; yếu tố khác đi ngang hoặc chưa vượt ngưỡng thì là WATCH.
LINKS: dict[str, dict[str, dict[str, tuple[str, str]]]] = {
    "bank": {
        "monetary": {"flat": (M, "Lãi suất điều hành không đổi, biên lãi còn tùy lãi suất huy động."),
                     "up": (M, "Lãi suất cho vay tăng nhưng chi phí huy động và rủi ro nợ xấu cũng tăng."),
                     "down": (M, "Lãi suất cho vay giảm nhưng tín dụng dễ tăng, chi phí huy động nhẹ bớt.")},
        "fed": {"up": (M, "Dư địa nới lỏng trong nước hẹp lại, ảnh hưởng tới biên lãi chưa rõ chiều."),
                "down": (M, "Dư địa nới lỏng trong nước rộng hơn, ảnh hưởng tới biên lãi chưa rõ chiều.")},
        "yield": {"up": (M, "Chi phí vốn quốc tế tăng, ảnh hưởng tới biên lãi chưa rõ chiều."),
                  "down": (M, "Chi phí vốn quốc tế giảm, ảnh hưởng tới biên lãi chưa rõ chiều.")}},
    "broker": {
        "monetary": {"flat": (M, "Chi phí vốn điều hành chưa đổi."),
                     "up": (P, "Chi phí vay ký quỹ tăng, tiền gửi hấp dẫn hơn cổ phiếu."),
                     "down": (S, "Chi phí vay ký quỹ giảm, tiền gửi kém hấp dẫn hơn.")},
        "fed": {"up": (P, "Fed tăng lãi suất, định giá và thanh khoản chịu áp lực."),
                "down": (S, "Fed giảm lãi suất, định giá và thanh khoản bớt áp lực.")},
        "yield": {"up": (P, "Lợi suất tăng, định giá cổ phiếu chịu áp lực."),
                  "down": (S, "Lợi suất giảm, định giá cổ phiếu bớt áp lực.")},
        "vix": {"up": (P, "Nhà đầu tư né rủi ro, dòng vốn ngoại dễ rút khỏi thị trường mới nổi."),
                "down": (S, "Tâm lý ổn định, dòng vốn ngoại ít biến động.")}},
    "property": {
        "inflation": {"up": (P, "Lạm phát tăng, lãi suất vay khó giảm thêm."), "down": (S, "Lạm phát dịu, bớt áp lực tăng lãi suất vay.")},
        "monetary": {"flat": (M, "Chi phí vốn điều hành chưa đổi."),
                     "up": (P, "Chi phí vay của chủ đầu tư và người mua nhà tăng."),
                     "down": (S, "Chi phí vay của chủ đầu tư và người mua nhà giảm.")},
        "fed": {"up": (P, "Dư địa giảm lãi suất trong nước hẹp lại."), "down": (S, "Dư địa giảm lãi suất trong nước rộng hơn.")},
        "yield": {"up": (P, "Chi phí vốn toàn cầu tăng, bất lợi cho nhóm vay nhiều."),
                  "down": (S, "Chi phí vốn toàn cầu giảm, có lợi cho nhóm vay nhiều.")}},
    "park": {
        "growth": {"up": (S, "Đơn hàng tăng kéo theo nhu cầu thuê đất, nhà xưởng."),
                   "down": (P, "Đơn hàng chậm lại, nhu cầu thuê đất, nhà xưởng giảm theo.")}},
    "steel": {
        "fx": {"up": (P, "VND yếu đi, quặng và than nhập khẩu đắt lên."), "down": (S, "VND mạnh lên, quặng và than nhập khẩu rẻ hơn.")},
        "usd": {"up": (P, "Quặng và than nhập bằng USD đắt lên."), "down": (S, "Quặng và than nhập bằng USD rẻ hơn.")},
        "cny": {"up": (P, "Nhân dân tệ yếu đi, thép Trung Quốc cạnh tranh gay gắt hơn."),
                "down": (S, "Nhân dân tệ mạnh lên, thép Trung Quốc bớt lợi thế giá.")},
        "iron_ore": {"up": (P, "Giá quặng tăng, giá thành thép lò cao tăng."), "down": (S, "Giá quặng giảm, giá thành thép lò cao giảm.")}},
    "build": {
        "growth": {"up": (S, "Sản xuất và đầu tư tăng, nhu cầu vật liệu tăng."), "down": (P, "Sản xuất và đầu tư chậm lại, nhu cầu vật liệu giảm.")},
        "iron_ore": {"up": (P, "Thép xây dựng dễ đắt lên theo giá quặng."), "down": (S, "Thép xây dựng dễ rẻ đi theo giá quặng.")}},
    "retail": {
        "inflation": {"up": (P, "Giá tăng bào mòn sức mua của hộ gia đình."), "down": (S, "Giá dịu, sức mua của hộ gia đình được giữ.")},
        "cny": {"up": (S, "Hàng nhập từ Trung Quốc rẻ hơn."), "down": (P, "Hàng nhập từ Trung Quốc đắt lên.")}},
    "export": {
        "fx": {"up": (S, "Doanh thu bằng USD đổi ra được nhiều VND hơn."), "down": (P, "Doanh thu bằng USD đổi ra được ít VND hơn.")},
        "usd": {"up": (S, "Doanh thu bằng USD, chi phí phần lớn bằng VND."), "down": (P, "Doanh thu bằng USD giảm giá trị khi đổi ra VND.")},
        "cny": {"up": (M, "Nguyên liệu Trung Quốc rẻ hơn nhưng hàng Trung Quốc cũng cạnh tranh hơn."),
                "down": (M, "Hàng Trung Quốc bớt cạnh tranh nhưng nguyên liệu nhập đắt lên.")}},
    "logistics": {
        "growth": {"up": (S, "Hàng hóa luân chuyển nhiều hơn."), "down": (P, "Hàng hóa luân chuyển ít đi.")},
        "oil": {"up": (P, "Nhiên liệu đắt lên."), "down": (S, "Nhiên liệu rẻ hơn.")}},
    "airline": {
        "fx": {"up": (P, "VND yếu đi, thuê máy bay và nợ USD đắt lên."), "down": (S, "VND mạnh lên, thuê máy bay và nợ USD nhẹ bớt.")},
        "usd": {"up": (P, "Thuê máy bay, nợ vay và nhiên liệu tính bằng USD."), "down": (S, "Các khoản tính bằng USD nhẹ bớt: thuê máy bay, nợ vay, nhiên liệu.")},
        "oil": {"up": (P, "Nhiên liệu bay đắt lên."), "down": (S, "Nhiên liệu bay rẻ hơn.")}},
    "energy": {
        "oil": {"up": (S, "Giá bán tăng theo giá dầu."), "down": (P, "Giá bán giảm theo giá dầu.")}},
    "chemical": {
        "fx": {"up": (P, "VND yếu đi, nguyên liệu nhập khẩu đắt lên."), "down": (S, "VND mạnh lên, nguyên liệu nhập khẩu rẻ hơn.")},
        "usd": {"up": (P, "Nguyên liệu nhập bằng USD đắt lên."), "down": (S, "Nguyên liệu nhập bằng USD rẻ hơn.")},
        "oil": {"up": (P, "Nguyên liệu gốc dầu đắt lên."), "down": (S, "Nguyên liệu gốc dầu rẻ hơn.")}},
    "electric": {
        "copper": {"up": (P, "Đồng là nguyên liệu chính của dây cáp, thiết bị điện, giá đắt lên."),
                   "down": (S, "Đồng là nguyên liệu chính của dây cáp, thiết bị điện, giá rẻ hơn.")}},
}

# Chuỗi truyền dẫn và điều kiện đổi đánh giá của bốn yếu tố trong nước; yếu tố thế giới lấy ở wyckoff/macro_world.py
VN_FLOW: dict[str, dict[str, tuple[str, str]]] = {
    "growth": {"up": ("Kinh tế tăng tốc, sản xuất mở rộng", "Nhu cầu mặt bằng, vận tải và vật liệu tăng"),
               "down": ("Kinh tế chậm lại, đơn hàng ít đi", "Nhu cầu mặt bằng, vận tải và vật liệu giảm"),
               "flat": ("Nhịp tăng trưởng chưa đổi", "Chưa coi là có tác động mới")},
    "inflation": {"up": ("Áp lực giá tăng, sức mua bị bào mòn", "Dư địa cho chính sách tiền tệ hẹp lại"),
                  "down": ("Áp lực giá dịu, sức mua được giữ", "Dư địa cho chính sách tiền tệ rộng hơn"),
                  "flat": ("Áp lực giá chưa đổi", "Chưa coi là có tác động mới")},
    "monetary": {"up": ("Chi phí vốn điều hành tăng", "Nhóm dùng nhiều nợ vay chịu áp lực trước"),
                 "down": ("Chi phí vốn điều hành giảm", "Nhóm nhạy với lãi suất bớt áp lực"),
                 "flat": ("Chi phí vốn điều hành chưa đổi", "Còn tùy lãi suất liên ngân hàng và huy động")},
    "fx": {"up": ("VND yếu đi so với USD", "Doanh thu USD có lợi, chi phí nhập khẩu và nợ USD tăng"),
           "down": ("VND mạnh lên so với USD", "Chi phí nhập khẩu và nợ USD giảm, doanh thu USD kém lợi"),
           "flat": ("Tỷ giá chưa đổi", "Chưa coi là có tác động mới")},
}
VN_CHANGE_IF = {
    "growth": {"up": "PMI xuống dưới 50 hoặc xuất khẩu chậm lại.", "down": "PMI trở lại trên 50 hoặc xuất khẩu tăng tốc."},
    "inflation": {"up": "CPI hạ nhiệt trở lại.", "down": "CPI tăng trở lại, hoặc sức cầu tiêu dùng suy yếu."},
    "monetary": {"up": "NHNN dừng tăng hoặc giảm lãi suất điều hành.", "down": "NHNN dừng giảm hoặc tăng lãi suất điều hành.",
                 "flat": "NHNN đổi lãi suất điều hành, hoặc lãi suất huy động tăng mạnh."},
    "fx": {"up": "Tỷ giá trung tâm giảm trở lại, hoặc NHNN can thiệp thị trường.", "down": "Tỷ giá trung tâm tăng trở lại."},
}
STALE_FLOW = ("Số liệu đã cũ, không suy ra diễn biến hiện tại", "Đánh giá lại khi nguồn có số mới")
IDLE_FLOW = ("Biến động chưa vượt ngưỡng theo dõi", "Chưa coi là có tác động")


def _stop(c: dict) -> str:
    return f"Số dừng ở {period_short(c['latest']['period'], c['freq'])}"


def _fact(state: str, direction: str, move: str, happened: str, note: str, flow: tuple[str, str] | list[str], change_if: str) -> dict:
    """`state`: active (có tác động), idle (đi ngang hoặc chưa vượt ngưỡng), stale (số cũ), empty (chưa có số)."""
    return {"state": state, "dir": direction, "move": move, "happened": happened, "note": note, "flow": list(flow), "change_if": change_if}


def _empty() -> dict:
    return _fact("empty", "flat", "Chưa có số", "Chưa có số liệu", "", STALE_FLOW, "Nguồn có số đầu tiên.")


def _stale(c: dict, name: str) -> dict:
    return _fact("stale", "flat", "Chờ số mới", f"{name}: chưa đánh giá", _stop(c), STALE_FLOW, f"Có số {c['name']} mới.")


def domestic(cards: dict[str, dict], pillars: list[dict]) -> dict[str, dict]:
    """Trạng thái bốn yếu tố trong nước theo trụ cột của `macro_insights.pillars` (cùng quy tắc với Tổng quan)."""
    by = {p["key"]: (p.get("state") or {}).get("dir", "flat") for p in pillars}
    text = {p["key"]: (p.get("state") or {}).get("label", "") for p in pillars}
    out: dict[str, dict] = {}
    for key, lead in (("growth", "vn_gdp_yoy"), ("inflation", "vn_cpi_yoy"), ("monetary", "vn_refi_rate"), ("fx", "vn_central_rate")):
        c = cards.get(lead)
        if not c or not c.get("latest"):
            out[key] = _empty()
            continue
        if _outdated(c):
            out[key] = _stale(c, dict((k, n) for k, n, _ in FACTORS)[key])
            continue
        d, v = by.get(key, "flat"), c["latest"]["value"]
        when = period_short(c["latest"]["period"], c["freq"])
        if key == "growth":
            pmi = cards.get("vn_pmi")
            ok = pmi and pmi.get("latest") and not _outdated(pmi)
            move, happened = f"GDP {vn_num(v)}%", f"GDP {vn_num(v)}%" + (f", PMI {vn_num(pmi['latest']['value'], 1)}" if ok else "")
            note = when + (f" và {period_short(pmi['latest']['period'], 'M')}" if ok else "")
        elif key == "inflation":
            prev = c.get("prev")
            move, happened = f"CPI {vn_num(v)}%", f"CPI {vn_num(v)}%" + (f", từ {vn_num(prev['value'])}%" if prev else "")
            note = f"{when} so với tháng trước" if prev else when
        elif key == "monetary":
            move = f"{ {'up': 'Tăng lên', 'down': 'Giảm còn', 'flat': 'Giữ'}[d] } {vn_num(v)}%"
            happened, note = f"Tái cấp vốn {move[0].lower() + move[1:]}", text.get(key, "") or f"Áp dụng từ {_date(c['latest']['period'])}"
        else:
            yoy = (c.get("yoy") or {}).get("change")
            move = "Chưa có số so" if yoy is None else f"{'+' if yoy > 0 else ''}{vn_num(yoy)}%"
            happened = f"Tỷ giá trung tâm {vn_num(v, 0)} đồng"
            note = f"{when}, {move} so cùng kỳ năm trước" if yoy is not None else when
        # lãi suất điều hành giữ nguyên vẫn là trạng thái đang có tác động (hai chiều)
        state = "active" if d != "flat" or key == "monetary" else "idle"
        out[key] = _fact(state, d, move, happened, note, VN_FLOW[key][d], VN_CHANGE_IF[key].get(d, "Chỉ số này đổi chiều."))
    return out


def external(rows: list[dict]) -> dict[str, dict]:
    """Trạng thái tám yếu tố thế giới từ `macro_world.impact`: ngưỡng, chiều và chuỗi truyền dẫn lấy nguyên ở đó."""
    out: dict[str, dict] = {}
    name = {k: n for k, n, _ in FACTORS}
    for r in rows:
        k, level = r["key"], r["horizon"] == "level"
        if r["stale"]:
            out[k] = _fact("stale", "flat", "Chờ số mới", f"{name[k]}: chưa đánh giá", f"Số dừng ở {period_short(r['period'], r['freq'])}",
                           STALE_FLOW, r["change_if"])
            continue
        x = r["change"]
        move = vn_num(r["value"]) if level else "Chưa đủ số" if x is None else f"{'+' if x > 0 else '-' if x < 0 else ''}{amount(x, r['lead'])}"
        active = r["direction"] != "flat"
        if level:
            note = f"Từ {vn_num(VIX_HIGH, 0)} là né rủi ro, tới {vn_num(VIX_LOW, 0)} là ổn định"
            happened = f"{name[k]} ở {move} điểm"
        else:
            note = f"Ngưỡng theo dõi {amount(r['threshold'], r['lead']).replace(',00%', '%')}, {'đã vượt' if active else 'chưa vượt'}"
            happened = f"{name[k]} {r['move']}" if x is not None else f"{name[k]}: chưa đủ số để so"
        out[k] = _fact("active" if active else "idle", r["direction"], move, happened, note,
                       r["flow"][1:3] if active else IDLE_FLOW, r["change_if"])
    return out


def cell(sector: str, factor: str, fact: dict) -> dict[str, str] | None:
    """Ô của bảng: tác động và lý do theo chiều hiện tại; None khi hai bên không có liên hệ trong `LINKS`."""
    link = LINKS[sector].get(factor)
    if not link:
        return None
    if fact["state"] in ("stale", "empty"):
        return {"effect": UNKNOWN, "why": "Số liệu đã cũ hoặc chưa có, không đánh giá chiều hiện tại."}
    hit = link.get(fact["dir"])
    if not hit or fact["state"] == "idle":
        return {"effect": WATCH, "why": "Có liên quan, yếu tố này chưa đủ thay đổi để coi là có tác động."}
    return {"effect": hit[0], "why": hit[1]}


def matrix(vn_cards: dict[str, dict], pillars: list[dict], world_rows: list[dict]) -> dict[str, Any]:
    """`/api/macro/impact`: yếu tố (cột), ngành (hàng) và các ô có liên hệ. Hai trang dùng chung một bảng."""
    facts = {**domestic(vn_cards, pillars), **external(world_rows)}
    facts = {k: facts.get(k) or _empty() for k, _, _ in FACTORS}
    return {"factors": [{"key": k, "name": n, "origin": o, **facts[k]} for k, n, o in FACTORS],
            "sectors": [{"key": s, "name": n, "cells": {k: c for k, _, _ in FACTORS if (c := cell(s, k, facts[k]))}} for s, n in SECTORS],
            "labels": EFFECT_LABEL}
