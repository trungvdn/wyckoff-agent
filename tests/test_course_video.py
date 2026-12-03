"""Video bài giảng (#37): dòng thời gian, phụ đề, manifest, lệnh ffmpeg và API. Không gọi mạng, không chạy ffmpeg."""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff.course import BuildResult, CourseStore, load_chapters, save_slides
from wyckoff.course_video import (DEFAULT_LEXICON_PATH, LEAD, SILENT, TAIL, VIDEO_VERSION, AzureSpeaker, EdgeSpeaker, Lexicon,
                                  audio_name, azure_ssml, concat_cmd, concat_list, cues, estimate_seconds,
                                  lesson_lexicon_digest, lexicon_stale, load_lexicon, load_video, make_manifest,
                                  make_scene_manifest, scene_cues, scene_timeline, segment_cmd, slides_hash,
                                  split_sentences, timeline, to_vtt, video_paths)
from wyckoff.web.app import Settings, create_app

from tests.test_course import dirs, good_slides  # noqa: F401  (fixture dùng chung)


def test_dong_thoi_gian_cong_khoang_nghi_va_slide_im_lang():
    spans = timeline([10.0, None, 2.5])
    assert spans[0] == (0.0, LEAD + 10.0 + TAIL)
    assert spans[1] == (spans[0][1], spans[0][1] + SILENT)
    assert spans[2][1] == round(spans[1][1] + LEAD + 2.5 + TAIL, 3)
    assert all(a[1] == b[0] for a, b in zip(spans, spans[1:]))     # liền nhau, không hở


def test_phu_de_chia_theo_cau_trong_khoang_giong_doc():
    slides = [{"notes": "Câu một ngắn. Câu thứ hai dài hơn nhiều!"}, {"notes": ""}, {"notes": "Hết."}]
    audio = [6.0, None, 1.0]
    spans = timeline(audio)
    items = cues(slides, spans, audio)
    assert [x[2] for x in items] == ["Câu một ngắn.", "Câu thứ hai dài hơn nhiều!", "Hết."]
    assert items[0][0] == LEAD and items[1][1] == LEAD + 6.0          # phủ đúng khoảng giọng đọc
    assert items[0][1] - items[0][0] < items[1][1] - items[1][0]      # câu dài hiện lâu hơn
    assert items[2][0] == spans[2][0] + LEAD
    vtt = to_vtt(items)
    assert vtt.startswith("WEBVTT\n\n1\n00:00:00.500 --> ")
    assert "\n3\n" in vtt and vtt.endswith("Hết.\n")
    assert split_sentences("  A b.  C?\nD… E ") == ["A b.", "C?", "D…", "E"]


def test_uoc_tinh_thoi_luong():
    assert estimate_seconds([{"notes": ""}]) == SILENT
    assert estimate_seconds([{"notes": "x" * 140}]) == LEAD + 10.0 + TAIL


def write_video(out: Path, lesson_id: str, slides: list[dict], version: int = VIDEO_VERSION) -> None:
    p = video_paths(out, lesson_id)
    p.mp4.parent.mkdir(parents=True, exist_ok=True)
    p.mp4.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64)
    p.vtt.write_text("WEBVTT\n", encoding="utf-8")
    doc = make_manifest(lesson_id, slides, timeline([3.0] * len(slides)), "edge", "vi-VN-HoaiMyNeural")
    p.manifest.write_text(json.dumps({**doc, "version": version}), encoding="utf-8")


def test_video_chi_dung_khi_khop_slide(tmp_path):
    """Thiếu file, sai phiên bản hay slide đã sửa (mã băm khác) thì video coi như chưa có."""
    slides = good_slides()
    assert load_video(tmp_path, "7-3", slides) is None
    write_video(tmp_path, "7-3", slides)
    v = load_video(tmp_path, "7-3", slides)
    assert v["voice"] == "vi-VN-HoaiMyNeural" and v["slides"][0] == 0.0 and len(v["slides"]) == len(slides)
    changed = good_slides()
    changed[0]["notes"] = "Lời giảng mới."
    assert slides_hash(changed) != slides_hash(slides) and load_video(tmp_path, "7-3", changed) is None
    write_video(tmp_path, "7-3", slides, version=VIDEO_VERSION - 1)
    assert load_video(tmp_path, "7-3", slides) is None
    write_video(tmp_path, "7-3", slides)
    video_paths(tmp_path, "7-3").vtt.unlink()
    assert load_video(tmp_path, "7-3", slides) is None


def test_lenh_ffmpeg_cung_thong_so_de_ghep_khong_ma_hoa_lai(tmp_path):
    img, aud, out = tmp_path / "s.png", tmp_path / "a.mp3", tmp_path / "o.mp4"
    with_audio = segment_cmd("ffmpeg", img, aud, 4.2, out)
    silent = segment_cmd("ffmpeg", img, None, 3.0, out)
    assert "adelay=500:all=1,apad" in with_audio and "anullsrc=r=24000:cl=mono" in silent
    tail = lambda c: c[c.index("-map"):]                       # noqa: E731  phần thông số mã hóa
    assert tail(with_audio)[6:] == tail(silent)[6:]            # sau -map ... -t <độ dài> giống hệt
    assert with_audio[-1] == str(out) and "4.200" in with_audio
    assert concat_cmd("ffmpeg", tmp_path / "l.txt", out)[-4:] == ["copy", "-movflags", "+faststart", str(out)]
    assert concat_list([tmp_path / "a.mp4"]) == f"file '{(tmp_path / 'a.mp4').resolve().as_posix()}'\n"


def test_ten_am_thanh_theo_noi_dung():
    class S:
        engine, voice, rate = "edge", "vi-VN-HoaiMyNeural", "+0%"
    a = audio_name(S(), "Lời giảng.", 1)
    assert a == audio_name(S(), "Lời giảng.", 1) and a.startswith("slide-01-") and a.endswith(".mp3")
    assert a != audio_name(S(), "Lời khác.", 1)


def test_ssml_azure_thoat_ky_tu_va_toc_do():
    s = azure_ssml("Giá <10 & \"SOS\"", "vi-VN-HoaiMyNeural")
    assert "xml:lang='vi-VN'" in s or 'xml:lang="vi-VN"' in s
    assert "Giá &lt;10 &amp; \"SOS\"" in s and "prosody" not in s
    assert "<prosody rate=\"-5%\">" in azure_ssml("a", "vi-VN-NamMinhNeural", "-5%")


LEX = Lexicon({"Composite Man": "câm pó dít men", "Retail": "ri têu", "Retail Investor": "ri têu in vét tờ",
               "SC": "ét xi", "Part I": "pát một", "Part II": "pát hai", "A&B": "ây <và> bi"})


def test_bang_phat_am_khop_nguyen_tu_cum_dai_truoc():
    text = "Composite Man và Retail Investor, Retail; SCA không phải SC. Part II rồi Part I."
    assert LEX.used(text) == ["Composite Man", "Retail Investor", "Retail", "SC", "Part II", "Part I"]
    assert LEX.spoken(text) == "câm pó dít men và ri têu in vét tờ, ri têu; SCA không phải ét xi. pát hai rồi pát một."
    assert LEX.used("sc, Sc, Composite Many, xSC") == []            # phân biệt hoa thường, không khớp giữa từ
    assert LEX.spoken("Lời giảng không có thuật ngữ.") == "Lời giảng không có thuật ngữ."
    assert Lexicon().spoken("SC") == "SC" and Lexicon().digest() == ""


def test_ssml_co_bang_phat_am_thoat_xml_trong_alias():
    s = azure_ssml("Sau SC <1> là A&B.", "vi-VN-NamMinhNeural", lexicon=LEX)
    assert '<sub alias="ét xi">SC</sub> &lt;1&gt; là <sub alias="ây &lt;và&gt; bi">A&amp;B</sub>.' in s
    # Giọng đa ngôn ngữ: thuật ngữ đọc tiếng Anh, phần còn lại tiếng Việt, không lồng lang
    m = azure_ssml("Sau SC là gì", "en-US-AndrewMultilingualNeural", lexicon=LEX)
    assert "<lang xml:lang='vi-VN'>Sau </lang><lang xml:lang='en-US'>SC</lang><lang xml:lang='vi-VN'> là gì</lang>" in m
    assert "sub" not in m


def test_bang_phat_am_tu_file(tmp_path):
    lex = load_lexicon()                         # bảng thật trong config/ phải hợp lệ
    assert DEFAULT_LEXICON_PATH.is_file() and lex.terms["Composite Man"] and lex.terms["SC"]
    assert lex.used("Composite Man") == ["Composite Man"]
    bad = tmp_path / "p.yaml"
    bad.write_text("terms:\n  SC: ''\n", encoding="utf-8")
    with pytest.raises(ValueError):
        load_lexicon(bad)
    bad.write_text("terms: [SC]\n", encoding="utf-8")
    with pytest.raises(ValueError):
        load_lexicon(bad)


def test_ten_am_thanh_doi_khi_doi_cach_doc_thuat_ngu_trong_cau():
    """Sửa cách đọc một thuật ngữ chỉ làm đọc lại câu có thuật ngữ đó; câu không có thuật ngữ giữ tên cũ."""
    class S:
        engine, voice, rate = "azure", "vi-VN-NamMinhNeural", "+0%"

    def name(lex, text):
        s = S()
        s.lexicon = lex
        return audio_name(s, text, 1)

    old, new = LEX, Lexicon({**LEX.terms, "SC": "ét xê"})
    assert name(old, "Sau SC.") != name(new, "Sau SC.")
    assert name(old, "Composite Man.") == name(new, "Composite Man.")
    assert name(old, "Không có gì.") == name(Lexicon(), "Không có gì.") == audio_name(S(), "Không có gì.", 1)


def test_edge_doc_van_ban_da_thay_thuat_ngu(tmp_path, monkeypatch):
    import sys
    import types

    said = []

    class Comm:
        def __init__(self, text, voice, rate):
            said.append(text)

        async def save(self, path):
            Path(path).write_bytes(b"mp3")

    fake = types.SimpleNamespace(Communicate=Comm, exceptions=types.SimpleNamespace(NoAudioReceived=RuntimeError))
    monkeypatch.setitem(sys.modules, "edge_tts", fake)
    EdgeSpeaker(lexicon=LEX).synthesize("Sau SC.", tmp_path / "a.mp3")
    assert said == ["Sau ét xi."] and (tmp_path / "a.mp3").read_bytes() == b"mp3"


def test_phat_am_cu_khi_doi_bang(tmp_path):
    """Manifest ghi mã băm các thuật ngữ có trong bài: đổi thuật ngữ bài không dùng thì không báo phát âm cũ."""
    slides = [{"notes": "Composite Man gom hàng."}, {"notes": ""}]
    p = video_paths(tmp_path, "1-1")
    p.mp4.parent.mkdir(parents=True)
    doc = make_manifest("1-1", slides, timeline([3.0, None]), "azure", "vi-VN-NamMinhNeural", lesson_lexicon_digest(LEX, slides))
    p.manifest.write_text(json.dumps(doc), encoding="utf-8")
    assert doc["lexicon"] and not lexicon_stale(tmp_path, "1-1", slides, LEX)
    assert not lexicon_stale(tmp_path, "1-1", slides, Lexicon({**LEX.terms, "SC": "ét xê"}))
    assert lexicon_stale(tmp_path, "1-1", slides, Lexicon({**LEX.terms, "Composite Man": "com pô dít men"}))
    # Video dựng trước khi có bảng (không có khóa lexicon): bài có thuật ngữ thì phát âm cũ, bài không có thì không
    del doc["lexicon"]
    p.manifest.write_text(json.dumps(doc), encoding="utf-8")
    assert lexicon_stale(tmp_path, "1-1", slides, LEX)
    assert not lexicon_stale(tmp_path, "1-1", [{"notes": "Không có thuật ngữ."}], LEX)


def test_azure_thu_lai_khi_bi_gioi_han_roi_ghi_file(tmp_path, monkeypatch):
    """429 thì thử lại; 401 báo lỗi rõ, không lộ khóa."""
    import wyckoff.course_video as cv

    calls = []

    def fake_post(url, body, headers):
        calls.append((url, headers["Ocp-Apim-Subscription-Key"], headers["X-Microsoft-OutputFormat"]))
        return (429, b"") if len(calls) == 1 else (200, b"ID3mp3")

    monkeypatch.setattr(cv, "_post", fake_post)
    monkeypatch.setattr("time.sleep", lambda s: None)
    out = tmp_path / "a.mp3"
    AzureSpeaker("khoa-bi-mat", "southeastasia").synthesize("Xin chào.", out)
    assert out.read_bytes() == b"ID3mp3" and len(calls) == 2
    assert calls[0][0] == "https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1"

    monkeypatch.setattr(cv, "_post", lambda *a: (401, b""))
    with pytest.raises(RuntimeError) as err:
        AzureSpeaker("khoa-bi-mat", "southeastasia").synthesize("Xin chào.", tmp_path / "b.mp3")
    assert "401" in str(err.value) and "khoa-bi-mat" not in str(err.value)
    with pytest.raises(ValueError):
        AzureSpeaker("", "southeastasia")


def test_api_video(dirs, pg_env):  # noqa: F811
    src, out = dirs
    lesson = load_chapters(src)[1].lessons[-1]
    save_slides(out, lesson, BuildResult(good_slides(), "llm", "fake-model", []))
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    assert c.get("/api/courses/wyckoff/7-3").json()["video"] is None
    assert c.get("/api/courses/wyckoff/7-3/video.mp4").status_code == 404
    assert c.get("/api/courses/wyckoff/7-3/video.vtt").status_code == 404

    write_video(out, "7-3", good_slides())
    info = c.get("/api/courses/wyckoff/7-3").json()["video"]
    assert info["duration"] > 0 and len(info["slides"]) == len(good_slides())
    r = c.get("/api/courses/wyckoff/7-3/video.mp4", headers={"Range": "bytes=0-7"})
    assert r.status_code == 206 and r.headers["content-type"] == "video/mp4" and len(r.content) == 8
    r = c.get("/api/courses/wyckoff/7-3/video.vtt")
    assert r.status_code == 200 and r.text.startswith("WEBVTT") and r.headers["content-type"].startswith("text/vtt")

    # Slide theo mẫu không có video dù có file; bài không có, mã lạ đều 404
    write_video(out, "7-2", CourseStore(src, out).lesson("7-2")["slides"])
    assert c.get("/api/courses/wyckoff/7-2").json()["video"] is None
    for bad in ("7-2", "7-99", "..%2F7-3"):
        assert c.get(f"/api/courses/wyckoff/{bad}/video.mp4").status_code == 404
    assert c.get("/api/courses/khong-co/7-3/video.mp4").status_code == 404


def test_dong_thoi_gian_canh_lam_tron_frame_nhu_remotion():
    """Mỗi cảnh làm tròn ra frame 30 fps rồi cộng dồn, kể cả khoảng chờ sau cảnh (đếm ngược câu hỏi)."""
    spans = scene_timeline([8.25, 12.28, 12.69], [0, 3.5, 1.0])
    # 247,5 frame làm tròn lên 248 như Math.round; 473,4 -> 473; 410,7 -> 411
    assert spans == [(0.0, 8.267), (8.267, 24.033), (24.033, 37.733)]


def test_phu_de_canh_theo_cau_tach_cau_dai_o_dau_phay():
    def words(text: str, t0: int = 0) -> list[dict]:
        return [{"text": w, "startMs": t0 + 300 * i, "endMs": t0 + 300 * i + 250} for i, w in enumerate(text.split())]

    long = ("Chủ quán không đủ tiền, nên chia quán thành một nghìn phần bằng nhau, mỗi phần một triệu đồng, "
            "rồi mời mọi người cùng góp.")
    items = scene_cues([words("Câu một ngắn. Câu hai."), words(long)], [(0.0, 5.0), (5.0, 20.0)])
    assert [x[2] for x in items[:2]] == ["Câu một ngắn.", "Câu hai."]
    assert items[0][:2] == (0.0, 0.85) and items[2][0] == 5.0      # cảnh sau cộng giây bắt đầu của cảnh
    rest = [x[2] for x in items[2:]]
    assert " ".join(rest) == long and len(rest) > 1 and all(len(x.split()) <= 16 for x in rest)


def test_video_theo_canh_hien_ca_khi_slide_theo_mau(dirs, pg_env):  # noqa: F811
    """Khóa Nhập môn dùng slide theo mẫu: video Remotion (kind scenes) vẫn hiện, kèm tên cảnh; video theo slide thì không."""
    src, out = dirs
    p = video_paths(out, "7-2")
    p.mp4.parent.mkdir(parents=True, exist_ok=True)
    p.mp4.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64)
    p.vtt.write_text("WEBVTT\n", encoding="utf-8")
    spans = scene_timeline([5.0, 6.0], [0, 3.0])
    p.manifest.write_text(json.dumps(make_scene_manifest("7-2", ["Mở đầu", "Câu hỏi nhanh"], spans, "Gemini Zephyr")),
                          encoding="utf-8")
    store = CourseStore(src, out)
    info = store.lesson("7-2")
    assert info["source"] == "template"
    assert info["video"] == {"duration": 14.0, "voice": "Gemini Zephyr", "slides": [0.0, 5.0],
                             "scenes": ["Mở đầu", "Câu hỏi nhanh"]}
    assert store.video_file("7-2", "mp4") == p.mp4
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(src), course_slides_dir=str(out))))
    assert c.get("/api/courses/wyckoff/7-2").json()["video"]["scenes"] == ["Mở đầu", "Câu hỏi nhanh"]
    # build_video.py không coi video theo cảnh là đọc theo bảng phát âm cũ (bài 1-1 khóa Wyckoff, 30/11/2026)
    assert not lexicon_stale(out, "7-2", [{"notes": "Sau SC là AR."}], LEX)
    doc = json.loads(p.manifest.read_text(encoding="utf-8"))
    p.manifest.write_text(json.dumps({**doc, "version": VIDEO_VERSION + 1}), encoding="utf-8")
    assert store.lesson("7-2")["video"] is None
