"""Dựng video bài học bằng Remotion theo tham số (docs/course.md#tham-số-dựng-video, skill /dung-video).

    python scripts/dung_video.py wyckoff 1-4 --dry-run           # in kế hoạch, ước tính token Gemini, không chạy
    python scripts/dung_video.py wyckoff 1-4                      # dựng theo config/video.yaml
    python scripts/dung_video.py wyckoff chuong-2 --doc --nhat-ky
    python scripts/dung_video.py wyckoff 1-4 --giong Puck --phong-cach sang --phu-de ca-cau --khong-xuat-web

Chuỗi bước mỗi bài: đọc giọng (chỉ khi cần) -> kiểm tra âm thanh -> render ngang (và dọc) -> chụp lưới khung cuối các
cảnh -> đưa bản ngang vào tab Video -> ghi nhật ký (khi bật). Kịch bản `remotion/scripts/<khóa>/<bài>/sceneN.txt`,
danh sách cảnh `remotion/public/<khóa>/<bài>/scenes.json` và code cảnh phải có sẵn (soạn theo skill /dung-video).
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
REMOTION = ROOT / "remotion"
CONFIG = ROOT / "config" / "video.yaml"
CHECK_DIR = ROOT / "output" / "video-check"
COURSE_DOC = ROOT / "docs" / "course.md"
LOG_ANCHOR = "\n## API"

# khóa -> tiền tố composition trong remotion/src/Root.tsx
COURSES = {"wyckoff": "Wyckoff-", "nhap-mon": "NhapMon-", "co-ban": "CoBan-"}
STYLES = ("toi-luoi", "sang", "toi-gian")
SUBTITLES = ("mac-dinh", "chay-theo-tu", "ca-cau", "tat")
# Một bản đọc khoảng 25 token đầu ra mỗi giây âm thanh, đọc khoảng 3,7 từ mỗi giây (số đo từ chương 1, 03/12/2026)
TOKENS_PER_SECOND = 25
WORDS_PER_SECOND = 3.7
QUIZ_TITLE = "Câu hỏi nhanh"


# ---------------------------------------------------------------- tham số

def load_settings(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def apply_overrides(cfg: dict, a: argparse.Namespace) -> dict:
    cfg = copy.deepcopy(cfg)
    g, p, x = cfg["giong"], cfg["phong_cach"], cfg["xuat"]
    for key, val in (("ten", a.giong), ("toc_do", a.toc_do), ("giong_mau", a.giong_mau), ("so_ban", a.so_ban),
                     ("phat_am", a.phat_am), ("doc_lai", a.doc_lai_giong)):
        if val is not None:
            g[key] = val
    for key, val in (("ten", a.phong_cach), ("phu_de", a.phu_de), ("logo", a.logo), ("minh_hoa", a.minh_hoa)):
        if val is not None:
            p[key] = val
    for key, val in (("doc", a.doc), ("ngang", a.ngang), ("xuat_web", a.xuat_web)):
        if val is not None:
            x[key] = val
    for key, val in (("cau_hoi_cuoi", a.cau_hoi_cuoi), ("kiem_tra", a.kiem_tra), ("nhat_ky", a.nhat_ky)):
        if val is not None:
            cfg[key] = val
    if p["ten"] not in STYLES:
        raise SystemExit(f"phong_cach.ten phải là {', '.join(STYLES)}")
    if p["phu_de"] not in SUBTITLES:
        raise SystemExit(f"phong_cach.phu_de phải là {', '.join(SUBTITLES)}")
    if x["xuat_web"] and not x["ngang"]:
        raise SystemExit("xuat_web cần bản ngang: bỏ --khong-ngang hoặc thêm --khong-xuat-web")
    return cfg


def render_props(cfg: dict) -> dict:
    """Tham số truyền vào Remotion (`getInputProps` trong remotion/src/theme.ts); mặc định thì không ghi khóa."""
    p = cfg["phong_cach"]
    props: dict = {}
    if p["ten"] != "toi-luoi":
        props["phongCach"] = p["ten"]
    if p["phu_de"] != "mac-dinh":
        props["phuDe"] = p["phu_de"]
    if p["logo"] in ("bat", "tat"):
        props["logo"] = p["logo"] == "bat"
    if p["minh_hoa"] == "tat":
        props["minhHoa"] = False
    return props


def diff_from_default(cfg: dict, base: dict) -> list[str]:
    out = []
    for group in ("giong", "phong_cach", "xuat"):
        for k, v in cfg[group].items():
            if base[group].get(k) != v:
                out.append(f"{group}.{k}: {v}")
    for k in ("cau_hoi_cuoi", "kiem_tra"):
        if base.get(k) != cfg.get(k):
            out.append(f"{k}: {cfg[k]}")
    return out


# ---------------------------------------------------------------- bài học

@dataclass
class Lesson:
    course: str
    code: str
    public: Path
    scripts: Path
    spec: dict = field(default_factory=dict)

    @property
    def scene_ids(self) -> list[str]:
        return [s["id"] for s in self.spec["scenes"]]

    @property
    def has_quiz(self) -> bool:
        return any(s.get("title") == QUIZ_TITLE for s in self.spec["scenes"])

    def text(self, sid: str) -> str:
        return (self.scripts / f"{sid}.txt").read_text(encoding="utf-8").strip()


def find_lessons(course: str, targets: list[str]) -> list[Lesson]:
    base = REMOTION / "public" / course
    codes: list[str] = []
    for t in targets:
        m = re.fullmatch(r"chuong-(\d+)", t)
        if m:
            found = sorted((d.name for d in base.glob(f"{m.group(1)}-*") if (d / "scenes.json").is_file()),
                           key=lambda c: [int(x) for x in c.split("-")])
            if not found:
                raise SystemExit(f"Không có bài nào của chương {m.group(1)} trong {base}")
            codes += found
        else:
            codes.append(t)
    lessons = []
    for c in codes:
        public = base / c
        if not (public / "scenes.json").is_file():
            raise SystemExit(f"Thiếu {public / 'scenes.json'}: soạn kịch bản và danh sách cảnh trước (skill /dung-video)")
        les = Lesson(course, c, public, REMOTION / "scripts" / course / c)
        les.spec = json.loads((public / "scenes.json").read_text(encoding="utf-8"))
        missing = [s for s in les.scene_ids if not (les.scripts / f"{s}.txt").is_file()]
        if missing:
            raise SystemExit(f"Bài {c} thiếu lời đọc: {', '.join(missing)}")
        lessons.append(les)
    return lessons


# ---------------------------------------------------------------- giọng

def voice_hash(les: Lesson, g: dict) -> str:
    h = hashlib.sha256()
    for sid in les.scene_ids:
        h.update(sid.encode() + b"\0" + les.text(sid).encode("utf-8") + b"\0")
    lex = ROOT / g["phat_am"] if g.get("phat_am") else None
    if lex and lex.is_file():
        h.update(lex.read_bytes())
    h.update(f"{g['ten']}|{g['model']}|{g['toc_do']}".encode())
    return h.hexdigest()[:16]


def voice_state(les: Lesson, g: dict, base_g: dict) -> tuple[bool, str]:
    """(cần đọc lại không, lý do). Bài cũ chưa có voice.json, đủ âm thanh mới hơn lời đọc và đang dùng giọng mặc định
    thì coi là đã khớp (âm thanh cũ đều đọc bằng giọng mặc định)."""
    if g["doc_lai"] == "luon":
        return True, "ép đọc lại"
    audio = [les.public / f"{s}.mp3" for s in les.scene_ids]
    have = all(a.is_file() for a in audio)
    if g["doc_lai"] == "khong":
        return (not have, "thiếu âm thanh" if not have else "không đọc lại")
    if not have:
        return True, "thiếu âm thanh"
    state = les.public / "voice.json"
    if not state.is_file():
        if any(g[k] != base_g[k] for k in ("ten", "model", "toc_do", "phat_am")):
            return True, "chưa có voice.json, giọng khác mặc định"
        newest_text = max((les.scripts / f"{s}.txt").stat().st_mtime for s in les.scene_ids)
        if min(a.stat().st_mtime for a in audio) >= newest_text:
            return False, "ghi nhận giọng hiện có"
        return True, "lời đọc mới hơn âm thanh"
    saved = json.loads(state.read_text(encoding="utf-8"))
    if saved.get("hash") != voice_hash(les, g):
        return True, "lời đọc, giọng hoặc bảng phát âm đã đổi"
    return False, "giọng khớp lời đọc"


def estimate_tokens(les: Lesson, g: dict) -> int:
    words = sum(len(les.text(s).split()) for s in les.scene_ids)
    return int(words / WORDS_PER_SECOND / float(g["toc_do"]) * TOKENS_PER_SECOND * int(g["so_ban"]))


def synthesize(les: Lesson, g: dict, dry: bool) -> int:
    """Đọc cả bài trong một lần (giọng đồng đều giữa các cảnh); trả về token Gemini."""
    cmd = [sys.executable, "-X", "utf8", "scripts/tts_series.py", "--dir", str(les.scripts.relative_to(REMOTION)),
           "--scenes", *les.scene_ids, "--out-dir", str(les.public.relative_to(REMOTION)),
           "--candidates", str(g["so_ban"]), "--voice", g["ten"], "--model", g["model"], "--speed", str(g["toc_do"])]
    if g.get("phat_am"):
        cmd += ["--lexicon", str(ROOT / g["phat_am"])]
    tmp_ref = None
    if g.get("giong_mau"):
        ref = (ROOT / g["giong_mau"]).resolve()
        if les.public.resolve() in ref.parents:  # file mẫu sắp bị ghi đè: chép ra trước
            tmp_ref = Path(tempfile.mkdtemp()) / ref.name
            shutil.copyfile(ref, tmp_ref)
            ref = tmp_ref
        cmd += ["--reference", str(ref)]
    if dry:
        print("    " + " ".join(cmd[3:]))
        return 0
    out = run(cmd, cwd=REMOTION)
    (REMOTION / "out" / f"{les.course}-{les.code}-tts.log").write_text(out, encoding="utf-8")
    (les.public / "voice.json").write_text(json.dumps(
        {"hash": voice_hash(les, g), "giong": g["ten"], "model": g["model"], "toc_do": g["toc_do"],
         "luc": datetime.now().isoformat(timespec="seconds")}, ensure_ascii=False, indent=1), encoding="utf-8")
    if tmp_ref:
        shutil.rmtree(tmp_ref.parent, ignore_errors=True)
    return sum(int(x) for x in re.findall(r"tổng (\d+)", out))


# ---------------------------------------------------------------- kiểm tra

def ffmpeg_exe() -> str:
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def audio_report(les: Lesson) -> list[str]:
    """Cảnh báo: âm lượng trung bình lệch quá 3 dB so với trung vị, hoặc 0,25 giây cuối cảnh còn tiếng."""
    ff = ffmpeg_exe()
    means, warn = {}, []
    for sid in les.scene_ids:
        wav = les.public / f"{sid}.wav"
        src = wav if wav.is_file() else les.public / f"{sid}.mp3"
        r = subprocess.run([ff, "-i", str(src), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
        m = re.search(r"mean_volume: (-?[\d.]+)", r.stderr)
        if m:
            means[sid] = float(m.group(1))
        r = subprocess.run([ff, "-sseof", "-0.25", "-i", str(src), "-af", "volumedetect", "-f", "null", "-"],
                           capture_output=True, text=True)
        t = re.search(r"max_volume: (-?[\d.]+)", r.stderr)
        if t and float(t.group(1)) > -40:
            warn.append(f"{sid}: cuối cảnh còn tiếng ({t.group(1)} dB), có thể bị cắt chữ")
    if means:
        mid = sorted(means.values())[len(means) // 2]
        warn += [f"{k}: âm lượng {v:.1f} dB, lệch {v - mid:+.1f} dB so với các cảnh khác" for k, v in means.items()
                 if abs(v - mid) > 3]
        print(f"    âm lượng các cảnh {min(means.values()):.1f} đến {max(means.values()):.1f} dB")
    return warn


def scene_seconds(les: Lesson) -> list[float]:
    out = []
    for sid in les.scene_ids:
        wav = les.public / f"{sid}.wav"
        with wave.open(str(wav)) as w:
            out.append(w.getnframes() / w.getframerate())
    return out


def contact_sheet(les: Lesson, video: Path, vertical: bool) -> Path:
    """Khung cuối lời đọc mỗi cảnh, ghép lưới 5 cột."""
    ff = ffmpeg_exe()
    CHECK_DIR.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp())
    t, files = 0.0, []
    for i, (s, d) in enumerate(zip(les.spec["scenes"], scene_seconds(les))):
        f = tmp / f"{i}.png"
        subprocess.run([ff, "-loglevel", "error", "-y", "-ss", f"{t + d - 0.4:.2f}", "-i", str(video), "-frames:v", "1",
                        "-vf", f"scale={216 if vertical else 384}:-1", str(f)], check=True)
        files.append(f)
        t += d + float(s.get("padAfter", 0))
    while len(files) % 5:
        files.append(files[-1])
    rows = len(files) // 5
    args = [x for f in files for x in ("-i", str(f))]
    flt = "".join(f"{''.join(f'[{r * 5 + c}]' for c in range(5))}hstack=inputs=5[r{r}];" for r in range(rows))
    flt += "".join(f"[r{r}]" for r in range(rows)) + (f"vstack=inputs={rows}" if rows > 1 else "copy")
    name = CHECK_DIR / f"{video.stem}.png"
    subprocess.run([ff, "-loglevel", "error", "-y", *args, "-filter_complex", flt, str(name)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    return name


# ---------------------------------------------------------------- chạy

def run(cmd: list[str], cwd: Path) -> str:
    shell = sys.platform == "win32" and cmd[0] == "npx"
    r = subprocess.run(" ".join(f'"{c}"' if " " in c else c for c in cmd) if shell else cmd, cwd=cwd, shell=shell,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        tail = "\n".join((r.stdout + r.stderr).strip().splitlines()[-15:])
        raise RuntimeError(f"Lệnh lỗi ({r.returncode}): {' '.join(cmd)}\n{tail}")
    return r.stdout + r.stderr


def render(les: Lesson, vertical: bool, props_file: Path | None, dry: bool, suffix: str = "") -> Path:
    """`suffix`: bản thử (phong cách khác, không đưa lên web) ghi file riêng, không đè bản chính trong out/."""
    comp = f"{COURSES[les.course]}{les.code}{'-doc' if vertical else ''}"
    out = REMOTION / "out" / f"{les.course}-{les.code}{'-doc' if vertical else ''}{suffix}.mp4"
    cmd = ["npx", "remotion", "render", comp, str(out.relative_to(REMOTION))]
    if props_file:
        cmd.append(f"--props={props_file}")
    if dry:
        print("    " + " ".join(cmd))
        return out
    for attempt in (1, 2):  # Remotion thỉnh thoảng lỗi một lần khi chạy nhiều bài liền nhau
        try:
            run(cmd, cwd=REMOTION)
            return out
        except RuntimeError as e:
            if attempt == 2:
                raise
            print(f"    render lỗi, thử lại: {str(e).splitlines()[0]}")
    return out


class Steps:
    def __init__(self) -> None:
        self.rows: list[tuple[str, str, float, int]] = []

    def time(self, name: str, fn, tokens_of=None):
        a = datetime.now()
        t0 = time.monotonic()
        result = fn()
        self.rows.append((name, a.strftime("%H:%M:%S"), time.monotonic() - t0,
                          tokens_of(result) if tokens_of else 0))
        return result


def fmt_duration(sec: float) -> str:
    m, s = divmod(int(round(sec)), 60)
    return f"{m} phút {s} giây" if m else f"{s} giây"


def write_log(les: Lesson, cfg: dict, base: dict, steps: Steps, outputs: list[str], warnings: list[str]) -> None:
    """Thêm mục nhật ký vào docs/course.md ngay trước mục API (file CRLF: đọc ghi nhị phân)."""
    total = sum(r[2] for r in steps.rows)
    gem = sum(r[3] for r in steps.rows)
    changed = diff_from_default(cfg, base)
    lines = [
        f"#### Dựng {les.code} bằng scripts/dung_video.py ({datetime.now():%d/%m/%Y})",
        "",
        f"Video: {', '.join(outputs)}. Tham số khác mặc định: {'; '.join(changed) if changed else 'không'}.",
    ]
    if warnings:
        lines += ["", "Cảnh báo kiểm tra: " + "; ".join(warnings) + "."]
    lines += ["", "| Việc | Bắt đầu | Thời gian | Token Gemini |", "|---|---|---|---|"]
    lines += [f"| {n} | {a} | {fmt_duration(d)} | {t:_} |".replace("_", ".") for n, a, d, t in steps.rows]
    lines += [f"| **Tổng** | | **{fmt_duration(total)}** | **{gem:_}** |".replace("_", "."), "",
              "Token Claude không đo được trong script; người dựng bằng Claude ghi thêm nếu cần.", ""]
    raw = COURSE_DOC.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    block = nl.join(lines) + nl
    anchor = LOG_ANCHOR.replace("\n", nl)
    i = raw.find(anchor)
    raw = raw[:i + len(nl)] + block + raw[i + len(nl):] if i >= 0 else raw + nl + block
    COURSE_DOC.write_bytes(raw.encode("utf-8"))


def build(les: Lesson, cfg: dict, base: dict, props_file: Path | None, dry: bool) -> int:
    g, x = cfg["giong"], cfg["xuat"]
    print(f"\n== {les.course} {les.code}: {les.spec.get('title', '')} ({len(les.scene_ids)} cảnh, "
          f"{'có' if les.has_quiz else 'không có'} câu hỏi cuối)")
    if cfg["cau_hoi_cuoi"] == "khong" and les.has_quiz:
        print("   Lỗi: bài còn cảnh câu hỏi mà cau_hoi_cuoi = khong. Thay bằng outroScene theo skill /dung-video.")
        return 1
    if cfg["cau_hoi_cuoi"] == "co" and not les.has_quiz:
        print("   Lỗi: bài không có câu hỏi mà cau_hoi_cuoi = co. Thêm quizScenes theo skill /dung-video.")
        return 1
    steps, warnings, outputs = Steps(), [], []
    need, why = voice_state(les, g, base["giong"])
    print(f"  Giọng {g['ten']}: {'đọc lại' if need else 'giữ'} ({why})"
          + (f", ước tính ~{estimate_tokens(les, g):_} token Gemini".replace("_", ".") if need else ""))
    if need:
        tok = steps.time(f"Đọc giọng {len(les.scene_ids)} cảnh, {g['so_ban']} bản", lambda: synthesize(les, g, dry), int)
        if not dry:
            print(f"    token Gemini: {tok:_}".replace("_", "."))
    elif not dry and not (les.public / "voice.json").is_file() and why == "ghi nhận giọng hiện có":
        (les.public / "voice.json").write_text(json.dumps({"hash": voice_hash(les, g), "giong": g["ten"],
                                                           "ghi_nhan": True}, ensure_ascii=False, indent=1),
                                               encoding="utf-8")
    if cfg["kiem_tra"] and not dry:
        warnings += steps.time("Kiểm tra âm thanh", lambda: audio_report(les))
    for vertical, on in ((False, x["ngang"]), (True, x["doc"])):
        if not on:
            continue
        label = "dọc 9:16" if vertical else "ngang 16:9"
        print(f"  Render {label}")
        suffix = f"-{cfg['phong_cach']['ten']}" if props_file and not x["xuat_web"] else ""
        video = steps.time(f"Render {label}", lambda v=vertical: render(les, v, props_file, dry, suffix))
        if dry:
            continue
        mb = f"{video.stat().st_size / 1e6:.1f}".replace(".", ",")
        outputs.append(f"`{video.relative_to(ROOT).as_posix()}` ({mb} MB)")
        if cfg["kiem_tra"]:
            sheet = steps.time(f"Chụp lưới khung {label}", lambda v=vertical, vid=video: contact_sheet(les, vid, v))
            print(f"    lưới khung: {sheet}")
    if x["xuat_web"]:
        cmd = [sys.executable, "-X", "utf8", "scripts/nhap_mon_video.py", "--course", les.course, les.code,
               "--voice", f"Gemini {g['ten']}"]
        print("  Đưa vào tab Video")
        if dry:
            print("    " + " ".join(cmd[3:]))
        else:
            out = steps.time("Đưa vào tab Video", lambda: run(cmd, cwd=ROOT))
            print("    " + out.strip().splitlines()[-1])
    for w in warnings:
        print(f"  CẢNH BÁO {w}")
    if cfg["nhat_ky"] and not dry:
        write_log(les, cfg, base, steps, outputs, warnings)
        print("  Đã ghi nhật ký vào docs/course.md")
    return 0


def flag(group, name: str, help_on: str) -> None:
    """Cặp `--<tên>` / `--khong-<tên>`, không ghi thì theo config."""
    dest = name.replace("-", "_")
    group.add_argument(f"--{name}", dest=dest, action="store_true", help=help_on)
    group.add_argument(f"--khong-{name}", dest=dest, action="store_false")
    group.set_defaults(**{dest: None})


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Dựng video bài học bằng Remotion theo tham số")
    ap.add_argument("course", choices=sorted(COURSES))
    ap.add_argument("targets", nargs="+", help="mã bài (1-4) hoặc cả chương (chuong-2)")
    ap.add_argument("--config", type=Path, default=CONFIG)
    ap.add_argument("--dry-run", action="store_true", help="in kế hoạch và ước tính token, không chạy")
    g = ap.add_argument_group("giọng")
    g.add_argument("--giong")
    g.add_argument("--toc-do", type=float)
    g.add_argument("--giong-mau", help="file giọng mẫu, đường dẫn từ gốc repo; chuỗi rỗng để không so")
    g.add_argument("--so-ban", type=int)
    g.add_argument("--phat-am", help="bảng phát âm, đường dẫn từ gốc repo; chuỗi rỗng để không dùng")
    g.add_argument("--doc-lai-giong", choices=["khi-doi-loi", "luon", "khong"])
    s = ap.add_argument_group("phong cách")
    s.add_argument("--phong-cach", choices=STYLES)
    s.add_argument("--phu-de", choices=SUBTITLES)
    s.add_argument("--logo", choices=["theo-bai", "bat", "tat"])
    s.add_argument("--minh-hoa", choices=["tu-dong", "tat"])
    o = ap.add_argument_group("xuất")
    flag(o, "doc", "thêm bản dọc 9:16")
    flag(o, "ngang", "bản ngang 16:9")
    flag(o, "xuat-web", "đưa bản ngang vào tab Video")
    ap.add_argument("--cau-hoi-cuoi", choices=["tu-dong", "co", "khong"])
    flag(ap, "kiem-tra", "đo âm thanh, chụp lưới khung")
    flag(ap, "nhat-ky", "ghi nhật ký vào docs/course.md")
    a = ap.parse_args()

    base = load_settings(CONFIG)
    cfg = apply_overrides(load_settings(a.config), a)
    lessons = find_lessons(a.course, a.targets)
    props = render_props(cfg)
    props_file = None
    if props:
        props_file = Path(tempfile.mkdtemp()) / "props.json"
        props_file.write_text(json.dumps(props), encoding="utf-8")
    changed = diff_from_default(cfg, base)
    print(f"Tham số khác mặc định: {'; '.join(changed) if changed else 'không'}")
    if props:
        print(f"Tham số Remotion: {json.dumps(props, ensure_ascii=False)}")
    if a.dry_run:
        total = sum(estimate_tokens(x, cfg["giong"]) for x in lessons if voice_state(x, cfg["giong"], base["giong"])[0])
        print(f"{len(lessons)} bài, ước tính ~{total:_} token Gemini nếu chạy thật".replace("_", "."))
    rc = 0
    for les in lessons:
        try:
            rc = max(rc, build(les, cfg, base, props_file, a.dry_run))
        except RuntimeError as e:
            print(f"  LỖI {les.code}: {e}")
            rc = 1
    if props_file:
        shutil.rmtree(props_file.parent, ignore_errors=True)
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
