"""Video bài giảng từ slide và lời giảng (#37, docs/course.md#video).

Mỗi slide thành một đoạn: ảnh slide 1920×1080 (chụp trang `/khung-slide` của web) và giọng đọc lời giảng (`notes`).
Đoạn dài bằng giọng đọc cộng khoảng nghỉ đầu và cuối; slide không có lời giảng đứng yên `SILENT` giây.
Các đoạn ghép thành `<WYCKOFF_COURSE_SLIDES_DIR>/video/<mã bài>.mp4`, kèm phụ đề `.vtt` và manifest `.json`.
Trên server, mp4 có thể nằm trên Cloudflare R2 thay vì đĩa (`wyckoff/r2.py`, chỉ mục `video/r2.json`).
Manifest ghi mã băm của slide: sửa slide hay lời giảng thì video coi như lỗi thời và không hiện trên web.
Bảng phát âm thuật ngữ tiếng Anh `config/pronunciation.yaml` (#56) là tùy chọn (`--lexicon`), mặc định không dùng;
phụ đề giữ chữ gốc. Đổi cách đọc thì video vẫn hiện, nhưng `--check` báo "phát âm cũ" và lần dựng sau dựng lại bài đó.

Phần trong file này là logic thuần (dòng thời gian, phụ đề, manifest, lệnh ffmpeg) để test không cần mạng;
việc chụp ảnh, gọi dịch vụ đọc và chạy ffmpeg nằm ở `scripts/build_video.py`.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

VIDEO_VERSION = 1           # tăng khi đổi cách dựng: video cũ coi như lỗi thời (đổi bảng phát âm thì không: `lexicon_stale`)
WIDTH, HEIGHT, FPS = 1920, 1080, 25
LEAD, TAIL, SILENT = 0.5, 0.9, 3.0      # giây: nghỉ trước lời giảng, nghỉ sau, slide không có lời giảng
AUDIO_RATE = 24000
DEFAULT_VOICE = "vi-VN-NamMinhNeural"      # chọn ngày 12/11/2026 sau khi nghe thử bài 1-1
CHARS_PER_SECOND = 14.0     # ước lượng tốc độ đọc tiếng Việt cho --dry-run

_SENTENCE_RE = re.compile(r"(?<=[.!?…])\s+")
_DURATION_RE = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")


@dataclass(frozen=True)
class VideoPaths:
    mp4: Path
    vtt: Path
    manifest: Path
    work: Path          # ảnh slide, âm thanh từng slide, đoạn video tạm


# Tên file video, phụ đề, manifest của một bài: `<mã bài>.mp4|vtt|json`, mã bài như 1-1, 2-p1. File thử giọng
# (`1-1.edge.mp4`) và chỉ mục `r2.json` không khớp
VIDEO_NAME = re.compile(r"^\d+-[0-9a-z]+\.(mp4|vtt|json)$")


def video_paths(slides_dir: str | Path, lesson_id: str) -> VideoPaths:
    root = Path(slides_dir) / "video"
    return VideoPaths(root / f"{lesson_id}.mp4", root / f"{lesson_id}.vtt", root / f"{lesson_id}.json",
                      root / ".work" / lesson_id)


def slides_hash(slides: list[dict[str, Any]]) -> str:
    """Mã băm nội dung slide (cả hình và lời giảng): đổi bất cứ gì thì video phải dựng lại."""
    return hashlib.sha1(json.dumps(slides, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def estimate_seconds(slides: list[dict[str, Any]]) -> float:
    """Thời lượng ước tính khi chưa đọc thật, dùng cho --dry-run."""
    return sum(LEAD + len(s["notes"]) / CHARS_PER_SECOND + TAIL if s["notes"].strip() else SILENT for s in slides)


def timeline(audio: list[float | None]) -> list[tuple[float, float]]:
    """(bắt đầu, kết thúc) của từng slide; `audio[i]` là độ dài giọng đọc, None khi slide không có lời giảng."""
    out, t = [], 0.0
    for a in audio:
        dur = round(LEAD + a + TAIL, 3) if a else SILENT
        out.append((round(t, 3), round(t + dur, 3)))
        t += dur
    return out


def split_sentences(text: str) -> list[str]:
    return [s for s in _SENTENCE_RE.split(" ".join(text.split())) if s]


def cues(slides: list[dict[str, Any]], spans: list[tuple[float, float]], audio: list[float | None]) -> list[tuple[float, float, str]]:
    """Phụ đề: lời giảng mỗi slide chia theo câu, thời gian chia theo độ dài câu trong khoảng giọng đọc."""
    out: list[tuple[float, float, str]] = []
    for s, (start, _), a in zip(slides, spans, audio):
        sentences = split_sentences(s["notes"])
        if not a or not sentences:
            continue
        total = sum(len(x) for x in sentences)
        t = start + LEAD
        for x in sentences:
            d = a * len(x) / total
            out.append((round(t, 3), round(t + d, 3), x))
            t += d
    return out


def _stamp(t: float) -> str:
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def to_vtt(items: list[tuple[float, float, str]]) -> str:
    blocks = [f"{i}\n{_stamp(a)} --> {_stamp(b)}\n{text}" for i, (a, b, text) in enumerate(items, 1)]
    return "WEBVTT\n\n" + "\n\n".join(blocks) + "\n"


def make_manifest(lesson_id: str, slides: list[dict[str, Any]], spans: list[tuple[float, float]],
                  engine: str, voice: str, lexicon: str = "") -> dict[str, Any]:
    """`lexicon`: mã băm các mục bảng phát âm có trong bài (`lesson_lexicon_digest`), rỗng khi không dùng bảng."""
    return {"version": VIDEO_VERSION, "lesson": lesson_id, "slides_hash": slides_hash(slides),
            "tts": {"engine": engine, "voice": voice}, "lexicon": lexicon, "duration": spans[-1][1] if spans else 0.0,
            "slides": [{"start": a, "end": b} for a, b in spans]}


def remote_mp4_key(slides_dir: str | Path, lesson_id: str) -> str | None:
    """Key trên R2 của file mp4 của bài theo chỉ mục `video/r2.json` (scripts/upload_course_video.py), None khi chưa tải lên."""
    from wyckoff.r2 import read_index
    entry = read_index(Path(slides_dir) / "video").get(lesson_id)
    return str(entry["key"]) if entry else None


def load_video(slides_dir: str | Path, lesson_id: str, slides: list[dict[str, Any]],
               scenes_only: bool = False, remote: bool = False) -> dict[str, Any] | None:
    """Thông tin video cho API nếu đủ file, đúng phiên bản và khớp slide hiện tại; không thì None.

    Video theo cảnh (Remotion, khóa Nhập môn) không gắn với slide nên không so mã băm; `scenes` là tên từng cảnh để
    web liệt kê thay cho slide. `scenes_only`: bài dùng slide theo mẫu chỉ nhận loại video này.
    `remote`: app đã cấu hình R2, nên mp4 không cần có trên đĩa nếu bài có trong chỉ mục `video/r2.json`
    (phụ đề và manifest vẫn nằm trên đĩa, docs/course.md#video-trên-r2).
    """
    p = video_paths(slides_dir, lesson_id)
    has_mp4 = p.mp4.is_file() or (remote and remote_mp4_key(slides_dir, lesson_id) is not None)
    if not (p.manifest.is_file() and has_mp4 and p.vtt.is_file()):
        return None
    try:
        doc = json.loads(p.manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(doc, dict) or doc.get("version") != VIDEO_VERSION:
        return None
    if doc.get("kind") == "scenes":
        return {"duration": doc["duration"], "voice": doc["tts"]["voice"],
                "slides": [x["start"] for x in doc["scenes"]], "scenes": [x["title"] for x in doc["scenes"]]}
    if scenes_only or doc.get("slides_hash") != slides_hash(slides):
        return None
    return {"duration": doc["duration"], "voice": doc["tts"]["voice"], "slides": [x["start"] for x in doc["slides"]]}


# ------------------------------------------------------------------ video theo cảnh (Remotion, khóa Nhập môn)
# Dựng ở repo paper2pro-studio (composition NhapMon-<mã bài>, 1920×1080, 30 fps); pipeline/nhap_mon_video.py ở đó ghi manifest,
# phụ đề và chép mp4 vào <thư mục slide của khóa>/video/.

SCENE_FPS = 30
SCENE_CUE_WORDS = 14        # câu dài hơn thì tách ở dấu phẩy cho phụ đề dễ đọc
_END_RE = re.compile(r"[.!?…]$")


def scene_timeline(seconds: list[float], pads: list[float], fps: int = SCENE_FPS) -> list[tuple[float, float]]:
    """(bắt đầu, kết thúc) từng cảnh, làm tròn ra frame như `LessonVideo` (src/lib/lesson.tsx trong repo paper2pro-studio; bản chép ở pipeline/app_contract.py phải khớp)."""
    out, f = [], 0
    for s, p in zip(seconds, pads):
        n = max(1, int(math.floor((s + p) * fps + 0.5)))
        out.append((round(f / fps, 3), round((f + n) / fps, 3)))
        f += n
    return out


def scene_cues(words: list[list[dict[str, Any]]], spans: list[tuple[float, float]],
               max_words: int = SCENE_CUE_WORDS) -> list[tuple[float, float, str]]:
    """Phụ đề từ thời gian từng từ của mỗi cảnh (mili giây tính từ đầu cảnh): mỗi câu một dòng, câu dài tách ở dấu phẩy."""
    out: list[tuple[float, float, str]] = []
    for scene_words, (start, _) in zip(words, spans):
        group: list[dict[str, Any]] = []
        for i, w in enumerate(scene_words):
            group.append(w)
            text = w["text"].strip()
            last = i == len(scene_words) - 1
            if last or _END_RE.search(text) or (len(group) >= max_words // 2 and text.endswith(",")
                                                and len(group) + _words_to_end(scene_words, i) > max_words):
                out.append((round(start + group[0]["startMs"] / 1000, 3), round(start + group[-1]["endMs"] / 1000, 3),
                            " ".join(x["text"].strip() for x in group)))
                group = []
    return out


def _words_to_end(words: list[dict[str, Any]], i: int) -> int:
    """Số từ còn lại tới hết câu sau vị trí i."""
    n = 0
    for w in words[i + 1:]:
        n += 1
        if _END_RE.search(w["text"].strip()):
            break
    return n


def make_scene_manifest(lesson_id: str, titles: list[str], spans: list[tuple[float, float]], voice: str,
                        engine: str = "gemini") -> dict[str, Any]:
    return {"version": VIDEO_VERSION, "kind": "scenes", "lesson": lesson_id, "tts": {"engine": engine, "voice": voice},
            "duration": spans[-1][1] if spans else 0.0,
            "scenes": [{"title": t, "start": a, "end": b} for t, (a, b) in zip(titles, spans)]}


# ------------------------------------------------------------------ ffmpeg

def segment_cmd(ffmpeg: str, image: Path, audio: Path | None, duration: float, out: Path) -> list[str]:
    """Một đoạn video: ảnh đứng yên, giọng đọc lùi `LEAD` giây và kéo dài bằng im lặng tới hết đoạn.
    Mọi đoạn cùng thông số mã hóa để ghép bằng `-c copy`."""
    cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
           "-loop", "1", "-framerate", str(FPS), "-t", f"{duration:.3f}", "-i", str(image)]
    if audio is not None:
        cmd += ["-i", str(audio), "-af", f"adelay={int(LEAD * 1000)}:all=1,apad"]
    else:
        cmd += ["-f", "lavfi", "-i", f"anullsrc=r={AUDIO_RATE}:cl=mono"]
    cmd += ["-map", "0:v", "-map", "1:a", "-t", f"{duration:.3f}",
            "-c:v", "libx264", "-tune", "stillimage", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
            "-vf", f"scale={WIDTH}:{HEIGHT}",
            "-c:a", "aac", "-b:a", "96k", "-ar", str(AUDIO_RATE), "-ac", "1", str(out)]
    return cmd


def concat_cmd(ffmpeg: str, list_file: Path, out: Path) -> list[str]:
    return [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(list_file),
            "-c", "copy", "-movflags", "+faststart", str(out)]


def concat_list(segments: list[Path]) -> str:
    return "".join(f"file '{p.resolve().as_posix()}'\n" for p in segments)


def probe_duration(ffmpeg: str, path: Path) -> float:
    """Độ dài file âm thanh hoặc video (giây), đọc từ dòng "Duration:" của ffmpeg."""
    res = subprocess.run([ffmpeg, "-hide_banner", "-i", str(path)], capture_output=True, text=True, encoding="utf-8",
                         errors="replace")
    m = _DURATION_RE.search(res.stderr)
    if not m:
        raise RuntimeError(f"Không đọc được độ dài của {path}")
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


# ------------------------------------------------------------------ bảng phát âm (#56)

DEFAULT_LEXICON_PATH = Path(__file__).resolve().parents[1] / "config" / "pronunciation.yaml"


class Lexicon:
    """Bảng phát âm thuật ngữ tiếng Anh: thuật ngữ -> cách đọc phiên âm cho giọng tiếng Việt.

    Khớp nguyên từ (không khớp giữa từ), phân biệt hoa thường, cụm dài khớp trước (`Retail Investor` trước `Retail`).
    Chỉ đổi phần gửi dịch vụ đọc; phụ đề và slide giữ chữ gốc."""

    def __init__(self, terms: dict[str, str] | None = None) -> None:
        self.terms: dict[str, str] = {}
        for term, alias in (terms or {}).items():
            term, alias = str(term).strip(), " ".join(str(alias or "").split())
            if not term or not alias:
                raise ValueError(f"Bảng phát âm: thuật ngữ {term!r} thiếu cách đọc")
            if term in self.terms:
                raise ValueError(f"Bảng phát âm: {term!r} khai báo hai lần")
            self.terms[term] = alias
        keys = sorted(self.terms, key=len, reverse=True)
        self._re = (re.compile(r"(?<!\w)(" + "|".join(re.escape(k) for k in keys) + r")(?!\w)")
                    if keys else None)

    def __len__(self) -> int:
        return len(self.terms)

    def used(self, text: str) -> list[str]:
        """Các thuật ngữ trong bảng xuất hiện trong `text`, theo thứ tự gặp, không lặp."""
        if self._re is None:
            return []
        return list(dict.fromkeys(m.group(1) for m in self._re.finditer(text)))

    def spoken(self, text: str) -> str:
        """Văn bản thuần sau khi thay thuật ngữ bằng cách đọc (cho edge-tts, không nhận SSML riêng)."""
        return self._re.sub(lambda m: self.terms[m.group(1)], text) if self._re else text

    def ssml(self, text: str, english_lang: bool = False) -> str:
        """Phần thân SSML, chữ thường được thoát XML.

        Mặc định thuật ngữ thành `<sub alias>`. Với giọng đa ngôn ngữ (`english_lang`), văn bản chia thành các đoạn
        `<lang xml:lang='vi-VN'>` và thuật ngữ nằm trong `<lang xml:lang='en-US'>` để đọc bằng tiếng Anh
        (Azure không cho lồng `lang`)."""
        from xml.sax.saxutils import escape, quoteattr

        def vi(chunk: str) -> str:
            if not english_lang or not chunk.strip():
                return escape(chunk)
            return f"<lang xml:lang='vi-VN'>{escape(chunk)}</lang>"

        if self._re is None:
            return vi(text)
        out, pos = [], 0
        for m in self._re.finditer(text):
            out.append(vi(text[pos:m.start()]))
            term = m.group(1)
            if english_lang:
                out.append(f"<lang xml:lang='en-US'>{escape(term)}</lang>")
            else:
                out.append(f"<sub alias={quoteattr(self.terms[term])}>{escape(term)}</sub>")
            pos = m.end()
        out.append(vi(text[pos:]))
        return "".join(out)

    def digest(self, texts: list[str] | None = None) -> str:
        """Mã băm của các mục trong bảng; có `texts` thì chỉ tính mục xuất hiện trong đó (rỗng nếu không có mục nào).
        Ghi vào manifest để biết video đọc theo bảng cũ."""
        terms = self.terms if texts is None else {t: self.terms[t] for t in sorted({u for x in texts for u in self.used(x)})}
        if not terms:
            return ""
        return hashlib.sha1(json.dumps(terms, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:12]


def load_lexicon(path: str | Path | None = None) -> Lexicon:
    import yaml

    raw = yaml.safe_load(Path(path or DEFAULT_LEXICON_PATH).read_text(encoding="utf-8")) or {}
    terms = raw.get("terms") or {}
    if not isinstance(terms, dict):
        raise ValueError("Bảng phát âm: mục `terms` phải là bảng thuật ngữ -> cách đọc")
    return Lexicon(terms)


def lesson_lexicon_digest(lexicon: Lexicon, slides: list[dict[str, Any]]) -> str:
    return lexicon.digest([s.get("notes", "") for s in slides])


def lexicon_stale(slides_dir: str | Path, lesson_id: str, slides: list[dict[str, Any]], lexicon: Lexicon) -> bool:
    """Video đang có đọc theo bảng phát âm khác bảng hiện tại (chỉ xét thuật ngữ có trong bài)."""
    p = video_paths(slides_dir, lesson_id)
    try:
        doc = json.loads(p.manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False
    if doc.get("kind") == "scenes":     # video Remotion theo cảnh: không đọc theo bảng phát âm này
        return False
    return doc.get("lexicon", "") != lesson_lexicon_digest(lexicon, slides)


def is_multilingual(voice: str) -> bool:
    return "multilingual" in voice.lower()


# ------------------------------------------------------------------ giọng đọc

class Speaker(Protocol):
    engine: str
    voice: str
    lexicon: Lexicon

    def synthesize(self, text: str, out: Path) -> None: ...


class EdgeSpeaker:
    """Giọng đọc qua gói `edge-tts` (dịch vụ đọc của trình duyệt Edge, không chính thức): chỉ để nghe thử."""
    engine = "edge"

    def __init__(self, voice: str = DEFAULT_VOICE, rate: str = "+0%", lexicon: Lexicon | None = None) -> None:
        self.voice, self.rate, self.lexicon = voice, rate, lexicon or Lexicon()

    ATTEMPTS = 15       # giọng tiếng Việt lỗi khoảng 3/4 số lần gọi (11/2026)

    def synthesize(self, text: str, out: Path) -> None:
        """Dịch vụ hay trả "No audio was received" ngẫu nhiên: thử lại tối đa `ATTEMPTS` lần, chờ tăng dần.
        edge-tts không nhận SSML riêng nên thuật ngữ được thay thẳng bằng cách đọc."""
        import asyncio
        import time

        import edge_tts     # chỉ cần khi dựng video, không có trong requirements-prod.txt

        text = self.lexicon.spoken(text)
        tmp = out.with_suffix(".part")
        for attempt in range(1, self.ATTEMPTS + 1):
            try:
                asyncio.run(edge_tts.Communicate(text, self.voice, rate=self.rate).save(str(tmp)))
                tmp.replace(out)
                return
            except edge_tts.exceptions.NoAudioReceived:
                if attempt == self.ATTEMPTS:
                    raise
                time.sleep(min(2 * attempt, 6))


AZURE_FORMAT = "audio-24khz-96kbitrate-mono-mp3"


def azure_ssml(text: str, voice: str, rate: str = "+0%", lexicon: Lexicon | None = None) -> str:
    """SSML cho Azure: lời giảng thoát ký tự XML, thuật ngữ trong bảng phát âm thành `<sub alias>` (giọng đa ngôn ngữ:
    đọc bằng tiếng Anh, phần còn lại tiếng Việt); tốc độ khác mặc định thì bọc `prosody`."""
    from xml.sax.saxutils import quoteattr

    lang = "-".join(voice.split("-")[:2])
    body = (lexicon or Lexicon()).ssml(text, english_lang=is_multilingual(voice))
    if rate not in ("", "+0%", "0%"):
        body = f"<prosody rate={quoteattr(rate)}>{body}</prosody>"
    return (f"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang={quoteattr(lang)}>"
            f"<voice name={quoteattr(voice)}>{body}</voice></speak>")


class AzureSpeaker:
    """Giọng đọc Azure AI Speech qua REST. Khóa và vùng đọc từ `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`
    (biến môi trường hoặc `.env`); không ghi khóa ra log hay thông báo lỗi."""
    engine = "azure"
    ATTEMPTS = 4

    def __init__(self, key: str, region: str, voice: str = DEFAULT_VOICE, rate: str = "+0%",
                 lexicon: Lexicon | None = None) -> None:
        if not key or not region:
            raise ValueError("Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION (đặt trong .env).")
        self._key, self.region, self.voice, self.rate = key, region, voice, rate
        self.lexicon = lexicon or Lexicon()

    def synthesize(self, text: str, out: Path) -> None:
        import time

        url = f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1"
        headers = {"Ocp-Apim-Subscription-Key": self._key, "Content-Type": "application/ssml+xml",
                   "X-Microsoft-OutputFormat": AZURE_FORMAT, "User-Agent": "wyckoff-course-video"}
        ssml = azure_ssml(text, self.voice, self.rate, self.lexicon).encode("utf-8")
        for attempt in range(1, self.ATTEMPTS + 1):
            status, body = _post(url, ssml, headers)
            if status == 200 and body:
                tmp = out.with_suffix(".part")
                tmp.write_bytes(body)
                tmp.replace(out)
                return
            if status in (429, 500, 502, 503, 504) and attempt < self.ATTEMPTS:
                time.sleep(2 * attempt)
                continue
            hint = {401: "khóa sai hoặc khác vùng", 403: "khóa không có quyền", 400: "SSML hoặc tên giọng sai"}
            raise RuntimeError(f"Azure Speech trả {status} ({hint.get(status, 'lỗi dịch vụ')})")


def _post(url: str, body: bytes, headers: dict[str, str]) -> tuple[int, bytes]:
    """POST bằng thư viện chuẩn (không cần thêm gói cho server và test); lỗi HTTP trả mã trạng thái, không ném."""
    import urllib.error
    import urllib.request

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""


def audio_name(speaker: Speaker, text: str, index: int) -> str:
    """Tên file âm thanh theo nội dung: lời giảng, giọng và cách đọc thuật ngữ không đổi thì dùng lại, không gọi dịch vụ
    đọc lần nữa. Lời giảng không có thuật ngữ trong bảng phát âm giữ tên như trước khi có bảng."""
    lexicon = getattr(speaker, "lexicon", None)
    tag = lexicon.digest([text]) if lexicon is not None else ""
    spoken = f"{text}|{tag}" if tag else text
    key = hashlib.sha1(f"{speaker.engine}|{speaker.voice}|{getattr(speaker, 'rate', '')}|{spoken}".encode("utf-8")).hexdigest()[:12]
    return f"slide-{index:02d}-{key}.mp3"
