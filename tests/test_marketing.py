"""Gói nội dung đăng tay hằng tuần (wyckoff/marketing.py)."""
from datetime import date
from pathlib import Path

import pytest
import yaml

from wyckoff import marketing

CONFIG = yaml.safe_load((Path(__file__).resolve().parents[1] / "config" / "marketing.yaml").read_text(encoding="utf-8"))
TEXTS = ["Tiền của bạn đi đâu? Câu trả lời bất ngờ.",
         "Ví dụ, bạn mua cổ phiếu HPG sau IPO.",
         "Câu hỏi nhanh: tiền đi vào đâu? A, công ty. B, người bán. C, quỹ của sàn.",
         "Đáp án đúng là B. Đây là thị trường thứ cấp. Giờ hãy mở một mã trên app nhé."]


def lesson(texts=TEXTS):
    return marketing.build_lesson("nhap-mon/1-2", "Vì sao phát hành cổ phiếu", texts, [4.0, 5.0, 6.0, 3.0],
                                  [0, 0, 3.5, 1.0])


def test_cuts_before_answer():
    x = lesson()
    assert x.cut_seconds == pytest.approx(18.5)
    assert x.last_frame == 18.5 * marketing.SCENE_FPS - 1
    assert x.answer == "Đáp án đúng là B. Đây là thị trường thứ cấp."
    assert "Đáp án" not in marketing.caption(x, CONFIG)


def test_lesson_without_answer_scene_is_rejected():
    with pytest.raises(ValueError):
        lesson(TEXTS[:3] + ["Nhớ nhé."])


def test_options_on_separate_lines():
    assert marketing.question_lines(lesson().question).split("\n") == [
        "Tiền đi vào đâu?", "A, công ty.", "B, người bán.", "C, quỹ của sàn."]


def test_check_blocks_and_warns():
    x = marketing.check(lesson(), CONFIG, {"HPG", "IPO"})
    assert x.blocked == []
    assert any("HPG" in w and "IPO" not in w for w in x.warnings)
    assert 'nhắc "trên app"' in x.warnings
    bad = marketing.check(lesson(["Bạn NÊN MUA ngay."] + TEXTS[1:]), CONFIG, set())
    assert bad.blocked == ["nên mua"]


def test_pick_skips_used_in_order():
    assert marketing.pick(["a", "b", "c", "d"], ["b"], 2) == ["a", "c"]


def test_week_dates():
    thursday = date(2026, 12, 10)
    assert marketing.monday(thursday) == date(2026, 12, 7)
    assert marketing.next_week(thursday) == date(2026, 12, 14)
    assert marketing.next_week(date(2026, 12, 14)) == date(2026, 12, 14)


def test_sheet_and_metrics():
    x = marketing.check(lesson(), CONFIG, {"HPG"})
    week = date(2026, 12, 14)
    sheet = marketing.post_sheet(week, [x], {x.key: "nhap-mon-1-2.mp4"}, CONFIG)
    assert "20:00 15/12/2026" in sheet and "nhap-mon-1-2.mp4" in sheet and "**Cần xem:**" in sheet
    rows = marketing.metrics_csv(week, [x], CONFIG).splitlines()
    assert len(rows) == 1 + len(marketing.CHANNELS)
    assert rows[0].split(";") == marketing.METRIC_COLUMNS
