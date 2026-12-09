"""Đáp án 10 hồ sơ của Thám Tử Báo Cáo Tài Chính (#103) để server chấm lại lượt chơi khi cấp Giọt Sương.

Mã hồ sơ -> dạng rủi ro đúng, chép từ `web/lib/games/redflagCases.ts` (`tests/test_arcade.py` đối chiếu hai bên, thêm hay
đổi hồ sơ thì sửa cả hai). Trình duyệt vẫn giữ đáp án trong bản build nên server không chống được người đọc mã nguồn: nó
chỉ chặn kết quả khai khống (đáp án sai bị tính sai, hồ sơ không có, đủ 5 hồ sơ khác nhau, thời gian quá nhanh) và
Giọt Sương bị chặn bởi trần mỗi ngày (`wyckoff/arcade.py`).
"""
from __future__ import annotations

from typing import Any

CASE_KINDS = {
    "hoang-hon": "fake-profit",
    "phuong-nam": "inventory",
    "gio-bac": "short-funding",
    "bien-dong": "margin-decay",
    "la-xanh": "clean",
    "sao-bang": "fake-profit",
    "lua-viet": "inventory",
    "dong-xanh": "short-funding",
    "canh-dieu": "margin-decay",
    "mat-troi-moc": "clean",
}
ROUNDS = 5
MIN_MS_PER_CASE = 3000          # đọc bảng số liệu và chọn phương án nhanh hơn thế là không chơi thật
MAX_MS_PER_CASE = 45_000        # CASE_SECONDS của trình duyệt


def solved_count(detail: dict[str, Any]) -> int | None:
    """Số vụ phá được do server chấm lại từ `detail["answers"]` (`[{c: mã hồ sơ, o: phương án hoặc null, ms: mili giây}]`).
    None khi lượt chơi không hợp lệ (không đủ 5 hồ sơ khác nhau, hồ sơ lạ, thời gian bất thường)."""
    answers = detail.get("answers")
    if not isinstance(answers, list) or len(answers) != ROUNDS:
        return None
    seen: set[str] = set()
    solved = 0
    for a in answers:
        if not isinstance(a, dict):
            return None
        case, choice, ms = a.get("c"), a.get("o"), a.get("ms")
        if case not in CASE_KINDS or case in seen:
            return None
        if isinstance(ms, bool) or not isinstance(ms, (int, float)) or not MIN_MS_PER_CASE <= ms <= MAX_MS_PER_CASE + 2000:
            return None
        seen.add(case)
        if choice == CASE_KINDS[case]:
            solved += 1
    return solved
