"""Khóa học Wyckoff: tách bài từ Markdown, slide theo mẫu, kiểm tra slide do LLM sinh, API. Không gọi mạng."""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff.agent.llm import FakeClient, LLMError
from wyckoff.course import (COURSES, QUIZ_VERSION, CourseNotFound, CourseStore, chapter_quiz_path, generate_slides, grade_quiz, load_chapters, parse_chapter,
                            quiz_path, quiz_public, save_slides, template_slides, validate_chapter_quiz, validate_quiz, validate_slides, BuildResult,
                            _slide, reading_minutes, lesson_summary, Lesson)
from wyckoff.course_video import make_scene_manifest
from wyckoff.web.app import Settings, create_app

CHAPTER = """---
title: Thử
chapter_title: Chương thử
chapter_summary: Một dòng mô tả
---

# Chapter 07

## Part I

# Vì sao cần range?

> *"Range là nơi hàng đổi chủ."*

Đoạn mở đầu của Part I, viết đủ dài để thành một bài riêng. """ + "Câu đệm cho đủ dài. " * 30 + """

---

# 7.1 Bài toán thanh khoản

Quỹ muốn mua:

```
100 triệu cổ phiếu.
```

## Điều gì xảy ra?

```
Mua mạnh

↓

Giá tăng
```

- Giá vốn tăng
- Lộ ý định

```
# 7.9 Không phải heading
```

# 7.2 Inventory

- Inventory là hàng tồn
- Inventory quyết định hành vi

# Part II

# Sự kiện

# 7.3 Spring

Spring là phép thử cuối.

- Thủng đáy range
- Quay lại trong range
"""

FLAT = """# Chương 1 – Giới thiệu về phương pháp
# Chapter 01 – Introduction

## 1. Purpose

- Learn to think
- Not to predict

### 1.1. Mục con không phải bài

## 2. Why

- First reason
- Second reason
"""


@pytest.fixture
def chapter():
    return parse_chapter(7, CHAPTER)


def test_parse_chapter_splits_parts_and_lessons(chapter):
    """Mục đánh số thành bài; đoạn mở đầu Part đủ dài thành bài riêng; heading trong khối ``` bị bỏ qua."""
    assert chapter.title == "Chương thử"
    assert [(p.number, p.title) for p in chapter.parts] == [("I", "Vì sao cần range?"), ("II", "Sự kiện")]
    assert [x.id for x in chapter.lessons] == ["7-p1", "7-1", "7-2", "7-3"]
    intro, first = chapter.parts[0].lessons[:2]
    assert intro.title == "Mở đầu Part I: Vì sao cần range?" and intro.number == ""
    assert first.number == "7.1" and first.title == "Bài toán thanh khoản"
    assert "# 7.9 Không phải heading" in first.markdown and "Inventory" not in first.markdown
    assert chapter.lessons[-1].part == "II"       # Part II không có đoạn mở đầu đủ dài


def test_parse_flat_chapter_without_parts():
    """Chương 1 đánh số kiểu "## 1. ..." (hoặc "# 1. ..."), không chia Part; tên chương lấy từ heading đầu."""
    ch = parse_chapter(1, FLAT)
    assert ch.title == "Giới thiệu về phương pháp"
    assert [(x.id, x.number, x.title) for x in ch.lessons] == [("1-1", "1.1", "Purpose"), ("1-2", "1.2", "Why")]
    assert ch.parts[0].number == "" and "1.1. Mục con không phải bài" in ch.lessons[0].markdown
    assert [x.id for x in parse_chapter(1, FLAT.replace("## ", "# ")).lessons] == ["1-1", "1-2"]
    assert parse_chapter(1, "# 1. A\n\n- a\n- b\n").title == "Giới thiệu"      # không có heading chương


def test_parse_lettered_parts_and_dotted_numbers():
    """Chương 7, 9: "# Phần A – Tên" là Part, "## 7.1. Tên" là bài."""
    ch = parse_chapter(7, "# Chương 07 – Price & Volume\n\n# Phần A – Bằng chứng\n\n## 7.1. Hiểu lầm\n\n- a\n- b\n\n"
                          "### 7.1.1 Mục con\n\n# Phần B – Nỗ lực\n\n## 7.2. Kết quả\n\n- c\n- d\n")
    assert ch.title == "Price & Volume"
    assert [(p.number, p.title, [x.id for x in p.lessons]) for p in ch.parts] == [("A", "Bằng chứng", ["7-1"]), ("B", "Nỗ lực", ["7-2"])]
    assert ch.lessons[0].title == "Hiểu lầm" and "7.1.1 Mục con" in ch.lessons[0].markdown


def test_parse_crlf_same_as_lf(chapter):
    assert [x.markdown for x in parse_chapter(7, CHAPTER.replace("\n", "\r\n")).lessons] == [x.markdown for x in chapter.lessons]


def test_template_slides_are_deterministic_and_from_source(chapter):
    """Slide theo mẫu: tất định, slide đầu là title, sơ đồ mũi tên thành flow, không thêm con số ngoài bài."""
    lesson = chapter.lessons[1]
    slides = template_slides(lesson, chapter.title)
    assert slides == template_slides(lesson, chapter.title)
    assert slides[0]["kind"] == "title" and slides[0]["title"] == "Bài toán thanh khoản"
    assert slides[0]["text"] == "Chương 7 · Chương thử · Part I"
    flow = next(s for s in slides if s["kind"] == "flow")
    assert flow["items"] == ["Mua mạnh", "Giá tăng"]
    assert any(s["kind"] == "bullets" and s["items"] == ["Giá vốn tăng", "Lộ ý định"] for s in slides)
    assert slides[-1]["kind"] == "summary"
    assert all(set(s) == set(slides[0]) for s in slides)


def good_slides() -> list[dict]:
    return [
        _slide("title", "Spring", text="Spring kiểm tra điều gì?", notes="Mở bài."),
        _slide("quote", "", text="Spring là phép thử cuối.", notes="Câu chốt của bài."),
        _slide("schematic", "Vị trí của Spring", diagram="accumulation", highlight="Spring",
               items=["Thủng đáy range", "Quay lại trong range"], notes="Nhìn trên sơ đồ."),
        _slide("summary", "Cần nhớ", items=["Thủng đáy range", "Quay lại trong range"], notes="Tóm tắt."),
    ]


def test_validate_accepts_good_slides(chapter):
    assert validate_slides(chapter.lessons[-1], good_slides()) == []


@pytest.mark.parametrize("change, expected", [
    (lambda s: s[1].update(text="Spring là cái bẫy."), "trích dẫn không khớp"),
    (lambda s: s[3].update(items=["Thủng đáy 15%", "Quay lại"]), "con số 15"),
    (lambda s: s[3].update(items=["Nên mua khi có Spring", "Quay lại"]), "khuyến nghị mua bán"),
    (lambda s: s[2].update(highlight="UTAD"), "`highlight`"),
    (lambda s: s[3].update(kind="bullets"), "slide cuối phải là summary"),
    (lambda s: s[0].update(kind="bullets", items=["a", "b"]), "chỉ slide đầu tiên"),
    (lambda s: s[1].update(notes=""), "thiếu lời giảng"),
    (lambda s: s[3].pop("notes"), "thiếu hoặc thừa trường"),
    (lambda s: s.pop(), "Cần từ 4 đến 14 slide"),
])
def test_validate_rejects(chapter, change, expected):
    slides = good_slides()
    change(slides)
    errors = validate_slides(chapter.lessons[-1], slides)
    assert any(expected in e for e in errors), errors


def test_generate_retries_once_then_accepts(chapter):
    """Lần đầu sai thì gửi lỗi cho LLM và thử lại đúng 1 lần."""
    lesson = chapter.lessons[-1]
    bad = good_slides()
    bad[1]["text"] = "Câu không có trong bài."
    fake = FakeClient([json.dumps({"slides": bad}), json.dumps({"slides": good_slides()})])
    res = generate_slides(lesson, chapter.title, fake)
    assert res.source == "llm" and res.model == "fake-model" and res.errors == []
    assert len(fake.calls) == 2 and "trích dẫn không khớp" in fake.calls[1]["user"]
    assert "7.3 Spring" in fake.calls[0]["user"]


def test_generate_falls_back_to_template(chapter):
    """Hai lần đều hỏng (lỗi API, JSON sai) hoặc không có LLM: trả slide theo mẫu."""
    lesson = chapter.lessons[-1]
    res = generate_slides(lesson, chapter.title, FakeClient([LLMError("hết hạn mức"), "không phải json"]))
    assert res.source == "template" and res.slides == template_slides(lesson, chapter.title) and res.errors
    assert generate_slides(lesson, chapter.title, None).source == "template"


@pytest.fixture
def dirs(tmp_path):
    src, out = tmp_path / "src", tmp_path / "slides"
    src.mkdir()
    (src / "chapter-07-thu.md").write_text(CHAPTER, encoding="utf-8")
    (src / "chapter-01-intro.md").write_text(FLAT, encoding="utf-8")
    (src / "README.md").write_text("# 9.1 Không phải chương", encoding="utf-8")
    # Bản nháp và file trùng số chương không được nạp
    (src / "chapter-07-thu(draft).md").write_text(CHAPTER.replace("7.1 Bài toán", "7.1 Nháp"), encoding="utf-8")
    (src / "chapter-07-zz-ban-khac.md").write_text(CHAPTER.replace("7.1 Bài toán", "7.1 Trùng"), encoding="utf-8")
    return src, out


def test_store_outline_and_lesson(dirs):
    src, out = dirs
    store = CourseStore(src, out)
    outline = store.outline()
    assert [c["number"] for c in outline["chapters"]] == [1, 7] and outline["total_lessons"] == 6
    assert outline["id"] == "wyckoff" and outline["title"] == "Phương pháp Wyckoff"
    ch7 = outline["chapters"][1]
    assert ch7["summary"] == "Một dòng mô tả" and outline["chapters"][0]["summary"] == ""
    assert all(x["minutes"] >= 1 for p in ch7["parts"] for x in p["lessons"])
    summary = store.summary()
    assert [x["id"] for x in summary["lessons"]] == ["1-1", "1-2", "7-p1", "7-1", "7-2", "7-3"] and summary["chapters"] == 2
    assert summary["lessons"][-1]["chapter"] == 7 and summary["lessons"][-1]["title"] == ch7["parts"][-1]["lessons"][-1]["title"]
    assert summary["minutes"] == sum(x["minutes"] for c in outline["chapters"] for p in c["parts"] for x in p["lessons"])
    assert summary["level"] == "advanced"
    assert [(c["number"], c["lessons"], c["quiz"]) for c in summary["chapter_list"]] == [(1, 2, 0), (7, 4, 0)]
    assert all(x["quiz"] == 0 and x["video"] is None for x in summary["lessons"])
    spring = store.lesson("7-3")
    assert spring["course"] == {"id": "wyckoff", "title": "Phương pháp Wyckoff"}
    assert spring["source"] == "template" and spring["prev"]["id"] == "7-2" and spring["next"] is None
    assert spring["part"] == {"number": "II", "title": "Sự kiện"} and [x["id"] for x in spring["siblings"]] == ["7-3"]
    assert store.lesson("1-1")["prev"] is None and store.lesson("1-2")["next"]["id"] == "7-p1"


def test_store_uses_saved_slides_only_when_valid(dirs):
    """File slide hợp lệ thì dùng; file hỏng, sai phiên bản hoặc không qua kiểm tra thì về slide theo mẫu."""
    src, out = dirs
    store = CourseStore(src, out)
    lesson = load_chapters(src)[1].lessons[-1]
    path = save_slides(out, lesson, BuildResult(good_slides(), "llm", "fake-model", []))
    assert store.lesson("7-3")["source"] == "llm" and store.lesson("7-3")["slides"] == good_slides()
    doc = json.loads(path.read_text(encoding="utf-8"))
    for broken in ({**doc, "version": 0}, {**doc, "slides": good_slides()[:2]}):
        path.write_text(json.dumps(broken), encoding="utf-8")
        assert store.lesson("7-3")["source"] == "template"
    path.write_text("{", encoding="utf-8")
    assert store.lesson("7-3")["source"] == "template"


def test_summary_video_and_quiz_follow_files(dirs):
    """Danh sách khóa có số câu quiz, video của từng bài, và tính lại khi file đổi (không giữ bản cũ trong RAM)."""
    src, out = dirs
    store = CourseStore(src, out)
    assert store.summary()["lessons"][0]["video"] is None
    video = out / "video"
    video.mkdir(parents=True)
    (video / "1-1.mp4").write_bytes(b"x")
    (video / "1-1.vtt").write_text("WEBVTT", encoding="utf-8")
    doc = make_scene_manifest("1-1", ["A", "B", "C", "D"], [(0, 5), (5, 12), (12, 20), (20, 30)], "giong")
    (video / "1-1.json").write_text(json.dumps(doc), encoding="utf-8")
    first = store.summary()["lessons"][0]
    assert first["video"] == {"duration": 30, "still": 19.5}
    first["video"] = "đã sửa"                                  # bản trả ra không dính vào bản giữ trong RAM
    assert store.summary()["lessons"][0]["video"]["still"] == 19.5
    (video / "1-1.mp4").unlink()
    assert store.summary()["lessons"][0]["video"] is None


def test_store_reloads_when_source_changes(dirs):
    src, out = dirs
    store = CourseStore(src, out)
    assert store.outline()["total_lessons"] == 6
    (src / "chapter-01-intro.md").write_text(FLAT + "\n## 3. More\n\n- a\n- b\n", encoding="utf-8")
    assert store.outline()["total_lessons"] == 7


def test_api_course(dirs, pg_env):
    src, out = dirs
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out),
                                       intro_dir=str(out.parent / "none-intro"),
                                       fundamental_dir=str(out.parent / "none-fund"))))
    listing = c.get("/api/courses").json()
    assert [(x["id"], x["chapters"], x["total_lessons"]) for x in listing] == [("wyckoff", 2, 6)]
    assert all(isinstance(ch["locked"], bool) for ch in listing[0]["chapter_list"])
    outline = c.get("/api/courses/wyckoff").json()
    assert outline["total_lessons"] == 6
    first = outline["chapters"][1]["parts"][0]["lessons"][0]
    assert first == {"id": "7-p1", "number": "", "title": "Mở đầu Part I: Vì sao cần range?",
                     "slides": first["slides"], "source": "template", "quiz": 0, "minutes": 2, "video": False}
    r = c.get("/api/courses/wyckoff/7-1")
    assert r.status_code == 200 and r.json()["markdown"].startswith("Quỹ muốn mua")
    assert r.json()["title"] == "Bài toán thanh khoản"
    for bad in ("7-99", "khong-co", "..%2F..%2Fsecret"):
        assert c.get(f"/api/courses/wyckoff/{bad}").status_code == 404
    assert c.get("/api/courses/khong-co").status_code == 404 and c.get("/api/courses/khong-co/7-1").status_code == 404


def test_api_course_without_material(tmp_path, pg_env):
    """Chưa có tài liệu (máy mới, CI): danh sách và mục lục rỗng chứ không lỗi."""
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                       course_slides_dir=str(tmp_path / "slides"), intro_dir=str(tmp_path / "none-intro"),
                                       fundamental_dir=str(tmp_path / "none-fund"))))
    assert c.get("/api/courses").json() == []
    outline = c.get("/api/courses/wyckoff").json()
    assert outline["chapters"] == [] and outline["total_lessons"] == 0
    assert c.get("/api/courses/wyckoff/1-1").status_code == 404


INTRO_LESSON = """# Chương 1 – Thị trường

## 1.1 Cổ phiếu là gì

### Khái niệm (3 phút)

Cổ phiếu là một phần sở hữu công ty.

### Ví dụ Việt Nam (1 phút)

Ví dụ FPT trên HOSE.

### Tương tác (1 phút)

Câu hỏi nhanh.
"""


def test_intro_course_separate_slides_and_free(tmp_path, pg_env):
    """Khóa Nhập môn (micro-learning): tách thư mục slide khỏi khóa Wyckoff, mọi tài khoản đọc được mọi chương."""
    intro = tmp_path / "intro"
    intro.mkdir()
    (intro / "chapter-01-thi-truong.md").write_text(INTRO_LESSON, encoding="utf-8")
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                       course_slides_dir=str(tmp_path / "slides"), intro_dir=str(intro),
                                       fundamental_dir=str(tmp_path / "none-fund"))))
    assert [(x["id"], x["total_lessons"]) for x in c.get("/api/courses").json()] == [("nhap-mon", 1)]
    outline = c.get("/api/courses/nhap-mon").json()
    assert outline["title"] == "Nhập môn chứng khoán" and outline["chapters"][0]["locked"] is False
    lesson = c.get("/api/courses/nhap-mon/1-1").json()
    assert lesson["title"] == "Cổ phiếu là gì" and lesson["course"]["id"] == "nhap-mon"
    assert c.get("/api/courses/wyckoff/1-1").status_code == 404     # không lẫn bài với khóa Wyckoff


def test_fundamental_course_docs_in_repo():
    """Khóa Phân tích cơ bản doanh nghiệp: tài liệu commit ở docs/fundamental, tách đúng 24 bài, mỗi bài đủ ba mục 3-1-1."""
    root = Path(__file__).resolve().parents[1] / "docs" / "fundamental"
    store = CourseStore(root, root / "none", "co-ban")
    outline = store.outline()
    counts = [sum(len(p["lessons"]) for p in ch["parts"]) for ch in outline["chapters"]]
    assert counts == [4, 5, 4, 3, 5, 3] and outline["total_lessons"] == 24
    for ch in outline["chapters"]:
        for part in ch["parts"]:
            for x in part["lessons"]:
                text = store.lesson(x["id"])["markdown"]
                for h in ("### Khái niệm", "### Ví dụ Việt Nam", "### Tương tác"):
                    assert h in text, (x["id"], h)


def test_fundamental_course_free_and_separate(tmp_path, pg_env):
    """Khóa co-ban mở cho mọi tài khoản và có thư mục quiz riêng, không lẫn bài với khóa khác."""
    fund = tmp_path / "fund"
    fund.mkdir()
    (fund / "chapter-01-hieu-doanh-nghiep.md").write_text(INTRO_LESSON, encoding="utf-8")
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                       course_slides_dir=str(tmp_path / "slides"),
                                       intro_dir=str(tmp_path / "none-intro"), fundamental_dir=str(fund))))
    assert [x["id"] for x in c.get("/api/courses").json()] == ["co-ban"]
    outline = c.get("/api/courses/co-ban").json()
    assert outline["title"] == "Phân tích cơ bản doanh nghiệp" and outline["chapters"][0]["locked"] is False
    assert c.get("/api/courses/co-ban/1-1").json()["course"]["id"] == "co-ban"
    assert c.get("/api/courses/nhap-mon/1-1").status_code == 404


# ------------------------------------------------------------------ liên kết dashboard và tiến độ ở server (#45)

EVENTS_CHAPTER = """# Chương 5 – Accumulation

## Part II

# Kiến trúc

# 5.7 Phase A — Stop the Downtrend

- Dừng xu hướng giảm
- SC và AR

## Part V

# Price & Volume

# 5.21 Selling Climax

- Khối lượng lớn
- Biên độ rộng

# 5.24 Spring

- Thủng đáy range
- Quay lại trong range
"""


def test_links_chi_tra_bai_dang_co(dirs):
    """Nhãn trỏ tới bài chưa có trong tài liệu thì không có link; PS không có bài riêng."""
    src, out = dirs
    store = CourseStore(src, out)
    assert store.links() == {"events": {}, "accumulation": {}, "distribution": {}, "structures": {}, "charts": {}}
    (src / "chapter-05-accumulation.md").write_text(EVENTS_CHAPTER, encoding="utf-8")
    links = store.links()
    assert links["events"] == {"SC": {"id": "5-21", "title": "Selling Climax"},
                               "SC failed": {"id": "5-21", "title": "Selling Climax"},
                               "Spring": {"id": "5-24", "title": "Spring"}}
    assert links["accumulation"] == {"A": {"id": "5-7", "title": "Phase A — Stop the Downtrend"}}
    assert links["distribution"] == {} and links["structures"] == {}


def test_moi_nhan_tro_toi_ma_bai_hop_le():
    """Bảng ánh xạ chỉ dùng mã bài đúng dạng và nhóm đã khai báo."""
    from wyckoff.course import COURSE_LINKS, LINK_GROUPS, _LESSON_ID_RE
    for course, groups in COURSE_LINKS.items():
        assert course in COURSES and set(groups) <= set(LINK_GROUPS)
        assert all(_LESSON_ID_RE.match(lid) for g in groups.values() for lid in g.values())
    assert "PS" not in COURSE_LINKS["wyckoff"]["events"]


def test_api_links(dirs, pg_env):
    src, out = dirs
    (src / "chapter-05-accumulation.md").write_text(EVENTS_CHAPTER, encoding="utf-8")
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    r = c.get("/api/courses/wyckoff/links")
    assert r.status_code == 200 and r.json()["events"]["Spring"] == {"id": "5-24", "title": "Spring"}
    assert c.get("/api/courses/khong-co/links").status_code == 404


def test_api_tien_do_ghi_va_doc(dirs, pg_env):
    """Mở bài ghi vị trí; xem tới slide cuối thì bài tính là đã học, xem lại không bỏ đánh dấu."""
    src, out = dirs
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    assert c.get("/api/courses/wyckoff/progress").json() == {"done": [], "last": None, "quiz": {}, "practice": {}}
    put = lambda lid, slide, finished=False: c.put("/api/courses/wyckoff/progress",
                                                    json={"lesson_id": lid, "slide": slide, "finished": finished})
    assert put("7-1", 0).json() == {"done": [], "last": {"id": "7-1", "slide": 0}, "quiz": {}, "practice": {}}
    assert put("7-1", 3, True).json() == {"done": ["7-1"], "last": {"id": "7-1", "slide": 3}, "quiz": {}, "practice": {}}
    assert put("7-2", 1).json() == {"done": ["7-1"], "last": {"id": "7-2", "slide": 1}, "quiz": {}, "practice": {}}
    assert put("7-1", 0).json()["done"] == ["7-1"]
    assert put("7-99", 0).status_code == 404 and put("7-1", -1).status_code == 422 and put("7-1", 500).status_code == 422
    assert c.put("/api/courses/khong-co/progress", json={"lesson_id": "7-1", "slide": 0}).status_code == 404
    assert c.get("/api/courses/wyckoff/7-1").status_code == 200        # route bài học không bị route tiến độ che


def test_api_nhap_tien_do_tu_trinh_duyet(dirs, pg_env):
    """Bản localStorage cũ: gộp bài đã học, bỏ bài không còn; vị trí gần nhất chỉ lấy khi server chưa có."""
    src, out = dirs
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    url = "/api/courses/wyckoff/progress/import"
    r = c.post(url, json={"done": ["1-1", "7-99", "1-1", "7-2"], "last": {"id": "7-3", "slide": 2}})
    assert r.json() == {"done": ["1-1", "7-2"], "last": {"id": "7-3", "slide": 2}, "quiz": {}, "practice": {}}
    r = c.post(url, json={"done": ["7-1"], "last": {"id": "1-2", "slide": 0}})
    assert r.json() == {"done": ["1-1", "7-2", "7-1"], "last": {"id": "7-3", "slide": 2}, "quiz": {}, "practice": {}}
    assert c.post(url, json={"done": [], "last": {"id": "7-99", "slide": 0}}).status_code == 200
    assert c.post(url, json={"done": ["x"] * 1001}).status_code == 422


# ------------------------------------------------------------------ quiz (#45)

def good_quiz() -> list[dict]:
    """Ba câu cho bài 7.3 Spring của CHAPTER; đáp án ở vị trí khác nhau."""
    return [
        {"question": "Theo bài, Spring là gì?", "options": ["Đỉnh của range", "Phép thử cuối", "Tín hiệu xu hướng giảm"],
         "answer": 1, "explain": "Bài gọi Spring là phép thử cuối.", "evidence": "Spring là phép thử cuối."},
        {"question": "Giá làm gì trong Spring?", "options": ["Thủng đáy range rồi quay lại trong range", "Vượt đỉnh range", "Đi ngang"],
         "answer": 0, "explain": "Hai ý của bài.", "evidence": "Quay lại trong range"},
        {"question": "Sau khi thủng đáy, giá đi đâu?", "options": ["Xuống sâu hơn", "Ra khỏi range", "Quay lại trong range"],
         "answer": 2, "explain": "Giá quay lại trong range.", "evidence": "Quay lại trong range"},
    ]


def test_validate_quiz_accepts_good_quiz(chapter):
    assert validate_quiz(chapter.lessons[-1], good_quiz()) == []


@pytest.mark.parametrize("change, expected", [
    (lambda q: q[0].update(evidence="Spring là cái bẫy."), "`evidence` phải trích nguyên văn"),
    (lambda q: q[0].update(answer=3), "`answer` phải là chỉ số"),
    (lambda q: q[0].update(answer=True), "sai kiểu dữ liệu"),
    (lambda q: q[0].update(options=["a", "A", "b"]), "hai lựa chọn giống nhau"),
    (lambda q: q[0].update(options=["a", "b"]), "từ 3 đến 4 lựa chọn"),
    (lambda q: q[1].update(question="Theo bài, Spring là gì?"), "trùng câu hỏi"),
    (lambda q: q[1].update(explain="Giá hồi 15% sau Spring."), "con số 15"),
    (lambda q: q[2].update(options=["Nên mua ngay", "b", "c"]), "khuyến nghị mua bán"),
    (lambda q: q[0].pop("explain"), "thiếu hoặc thừa trường"),
    (lambda q: q.pop(), "Cần từ 3 đến 5 câu"),
])
def test_validate_quiz_rejects(chapter, change, expected):
    quiz = good_quiz()
    change(quiz)
    errors = validate_quiz(chapter.lessons[-1], quiz)
    assert any(expected in e for e in errors), errors


def test_grade_quiz_va_an_dap_an():
    quiz = good_quiz()
    assert quiz_public(quiz) == [{"question": q["question"], "options": q["options"]} for q in quiz]
    graded = grade_quiz(quiz, [1, 1, 2])
    assert (graded["score"], graded["total"]) == (2, 3)
    assert [(r["chosen"], r["answer"], r["correct"]) for r in graded["results"]] == [(1, 1, True), (1, 0, False), (2, 2, True)]
    assert graded["results"][0]["evidence"] == "Spring là phép thử cuối."


def write_quiz(out, lesson_id: str, questions: list[dict], version: int = QUIZ_VERSION):
    path = quiz_path(out, lesson_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"version": version, "questions": questions}, ensure_ascii=False), encoding="utf-8")
    return path


def test_store_chi_dung_quiz_hop_le(dirs):
    """Quiz hợp lệ thì bài có tab Quiz; file hỏng, sai phiên bản hoặc không qua kiểm tra thì như chưa có quiz."""
    src, out = dirs
    store = CourseStore(src, out)
    assert store.lesson("7-3")["quiz"] == 0
    path = write_quiz(out, "7-3", good_quiz())
    assert store.lesson("7-3")["quiz"] == 3 and store.quiz("7-3")[1] == good_quiz()
    spring = store.outline()["chapters"][1]["parts"][1]["lessons"][0]
    assert spring["id"] == "7-3" and spring["quiz"] == 3
    for broken in ({"version": 0, "questions": good_quiz()}, {"version": QUIZ_VERSION, "questions": good_quiz()[:2]}):
        path.write_text(json.dumps(broken), encoding="utf-8")
        assert store.lesson("7-3")["quiz"] == 0
    path.write_text("{", encoding="utf-8")
    assert store.lesson("7-3")["quiz"] == 0


def test_api_quiz_an_dap_an_roi_cham_va_luu(dirs, pg_env):
    src, out = dirs
    write_quiz(out, "7-3", good_quiz())
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    r = c.get("/api/courses/wyckoff/7-3/quiz").json()
    assert r["lesson"] == {"id": "7-3", "number": "7.3", "title": "Spring"} and r["result"] is None
    assert r["questions"] == quiz_public(good_quiz())
    assert "answer" not in json.dumps(r) and "evidence" not in json.dumps(r)

    url = "/api/courses/wyckoff/7-3/quiz/attempts"
    r = c.post(url, json={"answers": [1, 0, 0]}).json()
    assert (r["score"], r["total"]) == (2, 3) and [x["correct"] for x in r["results"]] == [True, True, False]
    assert {k: r["result"][k] for k in ("count", "score", "total", "best")} == {"count": 1, "score": 2, "total": 3, "best": 2}
    r = c.post(url, json={"answers": [0, 0, 0]}).json()
    assert {k: r["result"][k] for k in ("count", "score", "best")} == {"count": 2, "score": 1, "best": 2}
    assert c.get("/api/courses/wyckoff/progress").json()["quiz"]["7-3"]["score"] == 1
    assert c.get("/api/courses/wyckoff/7-3/quiz").json()["result"]["count"] == 2

    for bad in ({"answers": [1, 0]}, {"answers": [1, 0, 3]}, {"answers": [1, 0, -1]}, {}):
        assert c.post(url, json=bad).status_code == 422
    assert c.get("/api/courses/wyckoff/7-2/quiz").status_code == 404           # bài chưa có quiz
    assert c.get("/api/courses/wyckoff/7-99/quiz").status_code == 404
    assert c.post("/api/courses/wyckoff/7-2/quiz/attempts", json={"answers": [0, 0, 0]}).status_code == 404
    assert c.get("/api/courses/khong-co/7-3/quiz").status_code == 404
    assert c.get("/api/courses/wyckoff/7-3").json()["quiz"] == 3              # route bài học không bị route quiz che


# ------------------------------------------------------------------ kiểm tra cuối chương

def good_chapter_quiz() -> list[dict]:
    """Tám câu cho chương 7 của CHAPTER, phủ cả bốn bài; mỗi câu trích từ đúng bài nguồn."""
    def q(lesson: str, question: str, options: list[str], answer: int, evidence: str) -> dict:
        return {"lesson": lesson, "question": question, "options": options, "answer": answer,
                "explain": "Theo nội dung bài.", "evidence": evidence}
    return [
        q("7-p1", "Range là gì?", ["Nơi hàng đổi chủ", "Đỉnh giá", "Đáy giá"], 0, "Range là nơi hàng đổi chủ."),
        q("7-p1", "Phần mở đầu Part I nói gì về range?", ["Không có", "Hàng đổi chủ ở đó", "Chỉ có bán"], 1, "nơi hàng đổi chủ"),
        q("7-1", "Mua mạnh làm gì với giá vốn?", ["Giảm", "Không đổi", "Tăng"], 2, "Giá vốn tăng"),
        q("7-1", "Mua mạnh còn gây ra điều gì?", ["Lộ ý định", "Giấu ý định", "Hạ giá"], 0, "Lộ ý định"),
        q("7-2", "Inventory là gì?", ["Hàng tồn", "Lợi nhuận", "Khối lượng"], 0, "Inventory là hàng tồn"),
        q("7-2", "Inventory quyết định điều gì?", ["Giá đóng cửa", "Hành vi", "Ngày giao dịch"], 1, "Inventory quyết định hành vi"),
        q("7-3", "Spring là gì?", ["Đỉnh của range", "Phép thử cuối", "Tín hiệu giảm"], 1, "Spring là phép thử cuối."),
        q("7-3", "Sau khi thủng đáy, giá đi đâu?", ["Xuống sâu hơn", "Ra khỏi range", "Quay lại trong range"], 2, "Quay lại trong range"),
    ]


def write_chapter_quiz(out, number: int, questions: list[dict], version: int = QUIZ_VERSION):
    path = chapter_quiz_path(out, number)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"version": version, "questions": questions}, ensure_ascii=False), encoding="utf-8")
    return path


def test_validate_chapter_quiz_accepts_good_quiz(chapter):
    assert validate_chapter_quiz(chapter, good_chapter_quiz()) == []


@pytest.mark.parametrize("change, expected", [
    (lambda q: q[0].update(lesson="1-1"), "`lesson` phải là mã một bài trong chương 7"),
    (lambda q: q[2].update(evidence="Spring là phép thử cuối."), "`evidence` phải trích nguyên văn"),  # trích từ bài khác
    (lambda q: q[0].pop("lesson"), "thiếu hoặc thừa trường"),
    (lambda q: q.pop(), "Cần từ 8 đến 12 câu"),
    (lambda q: q[1].update(question="Range là gì?"), "trùng câu hỏi"),
    (lambda q: q[3].update(options=["Nên bán ngay", "b", "c"]), "khuyến nghị mua bán"),
    (lambda q: [x.update(lesson="7-3", evidence="Spring là phép thử cuối.") for x in q], "phủ ít nhất 4 bài"),
])
def test_validate_chapter_quiz_rejects(chapter, change, expected):
    quiz = good_chapter_quiz()
    change(quiz)
    errors = validate_chapter_quiz(chapter, quiz)
    assert any(expected in e for e in errors), errors


def test_store_kiem_tra_cuoi_chuong(dirs):
    """Có file hợp lệ thì mục lục và bài cuối chương báo số câu; file hỏng như chưa có."""
    src, out = dirs
    store = CourseStore(src, out)
    assert store.outline()["chapters"][1]["quiz"] == 0
    with pytest.raises(CourseNotFound):
        store.chapter_quiz(7)
    path = write_chapter_quiz(out, 7, good_chapter_quiz())
    assert [c["quiz"] for c in store.outline()["chapters"]] == [0, 8]
    assert store.chapter_quiz(7)[1] == good_chapter_quiz() and store.chapter_quiz(7)[0].number == 7
    assert store.lesson("7-3")["chapter"] == {"number": 7, "title": "Chương thử", "quiz": 8, "last": True}
    assert store.lesson("7-2")["chapter"]["last"] is False and store.lesson("1-2")["chapter"]["quiz"] == 0
    for broken in ({"version": 0, "questions": good_chapter_quiz()}, {"version": QUIZ_VERSION, "questions": good_chapter_quiz()[:7]}):
        path.write_text(json.dumps(broken), encoding="utf-8")
        assert store.outline()["chapters"][1]["quiz"] == 0
    for missing in (1, 99):
        with pytest.raises(CourseNotFound):
            store.chapter_quiz(missing)


def test_api_kiem_tra_cuoi_chuong(dirs, pg_env):
    src, out = dirs
    write_chapter_quiz(out, 7, good_chapter_quiz())
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    r = c.get("/api/courses/wyckoff/chapters/7/quiz").json()
    assert r["course"] == {"id": "wyckoff", "title": "Phương pháp Wyckoff"}
    assert r["chapter"] == {"number": 7, "title": "Chương thử", "lessons": 4} and r["result"] is None
    assert r["questions"] == quiz_public(good_chapter_quiz())
    assert all(k not in json.dumps(r) for k in ("answer", "evidence", "lesson\":"))

    url = "/api/courses/wyckoff/chapters/7/quiz/attempts"
    answers = [q["answer"] for q in good_chapter_quiz()]
    r = c.post(url, json={"answers": [answers[0] + 1, *answers[1:]]}).json()
    assert (r["score"], r["total"]) == (7, 8) and r["results"][0]["correct"] is False
    assert r["results"][0]["lesson"] == {"id": "7-p1", "number": "", "title": "Mở đầu Part I: Vì sao cần range?"}
    assert r["results"][-1]["lesson"] == {"id": "7-3", "number": "7.3", "title": "Spring"}
    r = c.post(url, json={"answers": answers}).json()
    assert {k: r["result"][k] for k in ("count", "score", "total", "best")} == {"count": 2, "score": 8, "total": 8, "best": 8}
    assert c.get("/api/courses/wyckoff/progress").json()["quiz"]["chuong-7"]["best"] == 8
    assert c.get("/api/courses/wyckoff/chapters/7/quiz").json()["result"]["count"] == 2

    for bad in ({"answers": answers[:-1]}, {"answers": [*answers[:-1], 3]}, {"answers": [-1, *answers[1:]]}, {}):
        assert c.post(url, json=bad).status_code == 422
    assert c.get("/api/courses/wyckoff/chapters/1/quiz").status_code == 404     # chương chưa có bài kiểm tra
    assert c.get("/api/courses/wyckoff/chapters/99/quiz").status_code == 404
    assert c.post("/api/courses/wyckoff/chapters/1/quiz/attempts", json={"answers": answers}).status_code == 404
    assert c.get("/api/courses/khong-co/chapters/7/quiz").status_code == 404
    assert c.get("/api/courses/wyckoff/chapters/x/quiz").status_code == 422


def test_api_cham_tung_cau_khong_luu_luot_lam(dirs, pg_env):
    """Phản hồi ngay từng câu: trả đáp án của đúng câu đó, không ghi lượt làm; điểm chỉ ghi khi nộp cả đề."""
    src, out = dirs
    write_quiz(out, "7-3", good_quiz())
    write_chapter_quiz(out, 7, good_chapter_quiz())
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    url = "/api/courses/wyckoff/7-3/quiz/check"
    first = good_quiz()[0]
    r = c.post(url, json={"question": 0, "choice": first["answer"]}).json()
    assert r == {"chosen": first["answer"], "answer": first["answer"], "correct": True,
                 "explain": first["explain"], "evidence": first["evidence"]}
    r = c.post(url, json={"question": 0, "choice": (first["answer"] + 1) % len(first["options"])}).json()
    assert r["correct"] is False and r["answer"] == first["answer"]
    for bad in ({"question": 3, "choice": 0}, {"question": 0, "choice": 3}, {"question": -1, "choice": 0}, {}):
        assert c.post(url, json=bad).status_code == 422
    assert c.post("/api/courses/wyckoff/7-2/quiz/check", json={"question": 0, "choice": 0}).status_code == 404

    r = c.post("/api/courses/wyckoff/chapters/7/quiz/check", json={"question": 6, "choice": 1}).json()
    assert r["correct"] is True and r["lesson"] == {"id": "7-3", "number": "7.3", "title": "Spring"}
    assert c.get("/api/courses/wyckoff/progress").json()["quiz"] == {}


def test_reading_minutes():
    assert reading_minutes("") == 1 and reading_minutes("chữ " * 350) == 3 and reading_minutes("chữ " * 400) == 3 and reading_minutes("chữ " * 1500) == 10


def test_lesson_summary():
    """Đoạn văn đầu tiên, bỏ câu dẫn kết thúc bằng ":", cắt ở cuối câu; bài không có đoạn văn thì rỗng."""
    def mk(md: str) -> Lesson:
        return Lesson("2-2", "2.2", "Phiên", 2, "", md)

    md = "### Khái niệm\n\nSàn không mở cửa cả ngày. Mỗi ngày chia thành nhiều phiên. Lấy HOSE làm ví dụ:\n\n- ATO\n- ATC"
    assert lesson_summary(mk(md)) == "Sàn không mở cửa cả ngày. Mỗi ngày chia thành nhiều phiên."
    md = "Có ba nguồn vốn chính:\n\n- Vay\n- Góp\n\nĐoạn thứ hai đủ dài để làm tóm tắt cho bài học này."
    assert lesson_summary(mk(md)) == "Đoạn thứ hai đủ dài để làm tóm tắt cho bài học này."
    md = "Câu đầu tiên đủ dài để giữ lại làm tóm tắt của bài. " + "Câu sau rất dài " * 20 + "."
    assert lesson_summary(mk(md)) == "Câu đầu tiên đủ dài để giữ lại làm tóm tắt của bài."
    assert lesson_summary(mk("- chỉ có gạch đầu dòng\n- thứ hai")) == ""


def test_hinh_co_ban_tro_toi_bai_co_that():
    """#100 giai đoạn 2: mọi hình của trang Phân tích cơ bản trỏ tới bài có thật trong docs/fundamental, thẻ không trùng,
    tab hợp lệ; bài -> hình lấy hình ở tab chi tiết trước thẻ Tổng quan; khóa khác không có hình."""
    from wyckoff.course import FUNDAMENTAL_CHARTS, FUNDAMENTAL_PRACTICE_ONLY, practice_target
    root = Path(__file__).resolve().parents[1] / "docs" / "fundamental"
    store = CourseStore(root, root / "none", "co-ban")
    ids = store.lesson_ids()
    charts = [c for c, _, _ in FUNDAMENTAL_CHARTS]
    assert len(charts) == len(set(charts))
    tabs = {"tong-quan", "ket-qua-kinh-doanh", "can-doi-ke-toan", "luu-chuyen-tien-te", "suc-khoe"}
    assert all(t in tabs and lesson in ids for _, t, lesson in FUNDAMENTAL_CHARTS)
    assert all(t in tabs and lesson in ids for lesson, (_, t) in FUNDAMENTAL_PRACTICE_ONLY.items())
    links = store.links()
    assert set(links["charts"]) == set(charts) and links["events"] == {}
    assert links["charts"]["fin-income-waterfall"] == {"id": "2-3", "title": "Chi phí, lợi nhuận hoạt động và lợi nhuận sau thuế"}
    assert practice_target("co-ban", "2-4") == {"tab": "ket-qua-kinh-doanh", "chart": "fin-income-series"}
    assert practice_target("co-ban", "5-3") == {"tab": "tong-quan", "chart": "ov-pe"}
    assert practice_target("co-ban", "2-1") == {"tab": "ket-qua-kinh-doanh", "chart": "fin-income-series"}
    assert practice_target("co-ban", "1-1") is None and practice_target("wyckoff", "5-24") is None


def test_api_bai_co_ban_co_hinh_thuc_hanh(tmp_path, pg_env):
    """Bài khóa Cơ bản có `practice` (tab, hình, mã ví dụ; chưa có báo cáo thật thì DEMO); bài không có hình thì null."""
    root = Path(__file__).resolve().parents[1] / "docs" / "fundamental"
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                       course_slides_dir=str(tmp_path / "slides"),
                                       intro_dir=str(tmp_path / "none-intro"), fundamental_dir=str(root))))
    assert c.get("/api/courses/co-ban/2-3").json()["practice"] == {
        "tab": "ket-qua-kinh-doanh", "chart": "fin-income-waterfall", "symbols": ["DEMO"]}
    assert c.get("/api/courses/co-ban/1-1").json()["practice"] is None
    assert c.get("/api/courses/co-ban/links").json()["charts"]["ov-pb"]["id"] == "5-2"
