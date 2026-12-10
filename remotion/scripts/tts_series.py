"""Giọng đọc cho nhiều cảnh trong MỘT lần gọi Gemini TTS rồi cắt theo khoảng lặng, để mọi cảnh cùng một chất giọng.

    python scripts/tts_series.py --dir scripts/dau-tu-gia-lap --scenes scene1 scene2 ... --out-dir public/audio \\
        --lexicon scripts/dau-tu-gia-lap/phat-am.txt --reference public/audio/scene3.mp3 --candidates 3 --speed 1.05

Gemini TTS cùng tên giọng (Zephyr) nhưng mỗi lần gọi lại ra cao độ, ngữ điệu khác nhau, nên tạo từng cảnh riêng thì
các cảnh nghe như nhiều người đọc. Ở đây:

1. Ghép kịch bản các cảnh thành một bài (mỗi cảnh một đoạn), áp bảng phát âm `--lexicon` chỉ cho lời đọc
   (file .txt của cảnh giữ chữ hiển thị trên phụ đề: P/E, VN30, Margin).
2. Tạo `--candidates` bản, đo đặc trưng giọng (`voice_profile.py`), giữ bản gần `--reference` nhất.
3. Cắt bài thành từng cảnh ở khoảng lặng gần ranh giới dự kiến (tính theo số âm tiết), ghi sceneN.mp3,
   sceneN.wav và thời gian từng từ sceneN.json (cách của `align_captions.py`).

Gói miễn phí của Gemini cho 3 lượt mỗi phút: lỗi 429 thì chờ 25 giây rồi thử lại.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import wave
from array import array
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import align_captions  # noqa: E402
import tts_gemini  # noqa: E402
import voice_profile  # noqa: E402

RATE = tts_gemini.RATE
FFMPEG = tts_gemini.FFMPEG


def load_lexicon(path: Path | None) -> list[tuple[str, str]]:
    """Mỗi dòng `chữ viết => cách đọc`; dòng trống và dòng bắt đầu bằng # bỏ qua."""
    if not path:
        return []
    pairs = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=>" not in line:
            continue
        src, dst = (x.strip() for x in line.split("=>", 1))
        pairs.append((src, dst))
    return pairs


def spoken(text: str, lexicon: list[tuple[str, str]]) -> str:
    for src, dst in lexicon:
        text = re.sub(rf"(?<!\w){re.escape(src)}(?!\w)", dst, text)
    return tts_gemini.normalize(text)


def synthesize_retry(text: str, voice: str, model: str) -> bytes:
    while True:
        try:
            return tts_gemini.synthesize(text, voice, model)
        except Exception as exc:  # google.genai.errors.ClientError
            if "429" not in str(exc) and "503" not in str(exc):
                raise
            # 429: hết lượt trong phút; 503: model đang quá tải, thường hết sau ít phút
            print(f"  Gemini {'429 hết lượt trong phút' if '429' in str(exc) else '503 quá tải'}, chờ 25 giây")
            time.sleep(25)


def write_wav(path: Path, pcm: bytes) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm)


def tempo(wav: Path, speed: float) -> bytes:
    if abs(speed - 1.0) > 1e-3:
        fast = wav.with_name(wav.stem + ".tempo.wav")
        subprocess.run([str(FFMPEG), "-y", "-loglevel", "error", "-i", str(wav), "-af", f"atempo={speed}", "-ar", str(RATE),
                        "-ac", "1", str(fast)], check=True)
        fast.replace(wav)
    with wave.open(str(wav), "rb") as r:
        return r.readframes(r.getnframes())


def silences(wav: Path) -> list[tuple[float, float]]:
    out = subprocess.run([str(FFMPEG), "-i", str(wav), "-af", "silencedetect=noise=-35dB:d=0.22", "-f", "null", "-"],
                         capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", out.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", out.stderr)]
    return list(zip(starts, ends))


def weights_of(words: list[str], lexicon: list[tuple[str, str]]) -> list[float]:
    """Số âm tiết đọc thật của từng từ hiển thị: áp bảng phát âm ("VN-Index" thành 4 âm tiết), số đọc thành nhiều âm tiết."""
    return [float(sum(align_captions.spoken_syllables(x) for x in spoken(w, lexicon).split()) or 1) for w in words]


def split_points(wav: Path, scenes_words: list[list[str]], lexicon: list[tuple[str, str]] | None = None) -> list[float]:
    """
    Giây cắt giữa các cảnh. Căn mọi từ của cả bài vào các đoạn có tiếng (quy hoạch động của align_captions.py: độ dài
    đoạn khớp số từ, ngắt sau dấu câu gần như miễn phí), rồi cắt ở giữa khoảng lặng nằm giữa từ cuối của cảnh trước và
    từ đầu của cảnh sau. Chọn khoảng lặng gần nhất theo tỉ lệ số từ không đủ: nhịp nghỉ giữa đoạn của Gemini không đều.
    """
    words = [w for ws in scenes_words for w in ws]
    timings = align_captions.align(words, align_captions.speech_segments(wav, -35, 0.18), weights_of(words, lexicon or []))
    cuts, idx = [], 0
    for ws in scenes_words[:-1]:
        idx += len(ws)
        cuts.append((timings[idx - 1]["endMs"] + timings[idx]["startMs"]) / 2000)
    return cuts


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True, help="thư mục chứa <cảnh>.txt (chữ hiển thị trên phụ đề)")
    ap.add_argument("--scenes", nargs="+", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--lexicon", help="bảng phát âm chỉ dùng cho lời đọc")
    ap.add_argument("--reference", help="file giọng mẫu: chọn bản có đặc trưng gần nhất")
    ap.add_argument("--candidates", type=int, default=1)
    ap.add_argument("--voice", default="Zephyr")
    ap.add_argument("--model", default=tts_gemini.DEFAULT_MODEL)
    ap.add_argument("--speed", type=float, default=1.0)
    args = ap.parse_args()

    src = Path(args.dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    lexicon = load_lexicon(Path(args.lexicon) if args.lexicon else None)
    shown = [(src / f"{s}.txt").read_text(encoding="utf-8").strip() for s in args.scenes]
    said = [spoken(t, lexicon) for t in shown]
    for s, t in zip(args.scenes, said):
        print(f"{s}: {t}")
    text = "\n\n".join(said)
    ref = voice_profile.profile(voice_profile.load(args.reference)) if args.reference else None

    best: tuple[float, Path] | None = None
    for k in range(args.candidates):
        pcm, removed = tts_gemini.trim_tail_noise(synthesize_retry(text, args.voice, args.model))
        wav = out_dir / f"_series_{k}.wav"
        write_wav(wav, pcm)
        tempo(wav, args.speed)
        p = voice_profile.profile(voice_profile.load(str(wav)))
        d = voice_profile.distance(p, ref) if ref else 0.0
        print(f"bản {k + 1}: {align_captions.duration(wav):.1f} giây, f0 {p[0]:.0f} Hz, iqr {p[1]:.0f}, d {d:.2f}")
        if best is None or d < best[0]:
            best = (d, wav)
    assert best
    whole = best[1]
    print(f"chọn {whole.name} (d {best[0]:.2f})")

    with wave.open(str(whole), "rb") as r:
        samples = np.frombuffer(r.readframes(r.getnframes()), dtype=np.int16)
    cuts = [0.0] + split_points(whole, [t.split() for t in said], lexicon) + [len(samples) / RATE]
    for i, scene in enumerate(args.scenes):
        seg = samples[int(cuts[i] * RATE): int(cuts[i + 1] * RATE)]
        # Bỏ khoảng lặng thừa hai đầu, giữ 0,12 giây trước và thêm 0,35 giây im lặng cuối
        loud = np.nonzero(np.abs(seg.astype(np.int32)) > 900)[0]
        a = max(0, loud[0] - int(0.12 * RATE))
        b = min(len(seg), loud[-1] + int(0.08 * RATE))
        seg = np.concatenate([seg[a:b], np.zeros(int(0.35 * RATE), dtype=np.int16)])
        fade = int(0.04 * RATE)
        seg = seg.copy()
        seg[-int(0.35 * RATE) - fade: -int(0.35 * RATE)] = (
            seg[-int(0.35 * RATE) - fade: -int(0.35 * RATE)] * np.linspace(1, 0, fade)).astype(np.int16)
        wav = out_dir / f"{scene}.wav"
        write_wav(wav, array("h", seg.tolist()).tobytes())
        mp3 = out_dir / f"{scene}.mp3"
        subprocess.run([str(FFMPEG), "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "192k",
                        str(mp3)], check=True)
        # Phụ đề theo chữ hiển thị, thời gian theo khoảng lặng thật của đoạn
        words = shown[i].split()
        timings = align_captions.align(words, align_captions.speech_segments(wav, -35, 0.18), weights_of(words, lexicon))
        (out_dir / f"{scene}.json").write_text(json.dumps(timings, ensure_ascii=False, indent=1), encoding="utf-8")
        # Tốc độ đọc từng cảnh gần như nhau; lệch nhiều là dấu hiệu cắt sai chỗ
        print(f"{mp3} {len(seg) / RATE:.2f} giây, {len(said[i].split()) / (b - a) * RATE:.2f} từ/giây")
    for k in range(args.candidates):
        (out_dir / f"_series_{k}.wav").unlink(missing_ok=True)


if __name__ == "__main__":
    main()
