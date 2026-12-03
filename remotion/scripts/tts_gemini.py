"""Giọng đọc Gemini TTS cho video ngắn: kịch bản -> wav 24 kHz -> mp3 trong public/.

    python scripts/tts_gemini.py --script scripts/tap2.txt --out public/tap2.mp3 --voice Zephyr

Khóa lấy từ WYCKOFF_GEMINI_API_KEY (biến môi trường hoặc .env ở thư mục gốc repo), không in ra.
ffmpeg dùng bản đi kèm Remotion (@remotion/compositor-win32-x64-msvc) nên không cần cài thêm.
"""

from __future__ import annotations

import argparse
import math
import os
import re
import subprocess
import sys
import wave
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent
FFMPEG = ROOT / "node_modules" / "@remotion" / "compositor-win32-x64-msvc" / "ffmpeg.exe"

DEFAULT_MODEL = "gemini-3.8-flash-tts"

# Chuẩn hóa thuật ngữ để giọng AI đọc mượt (theo skill gemini-tts).
REPLACEMENTS = [
    (r"\bP/E\b", "P trên E"),
    (r"\bP/B\b", "P trên B"),
    (r"\bEPS\b", "E P S"),
    (r"\bROE\b", "R O E"),
    (r"\bROA\b", "R O A"),
    (r"\bVN30\b", "VN ba mươi"),
    (r"(\d)\s*%", r"\1 phần trăm"),
]


def normalize(text: str) -> str:
    for pattern, repl in REPLACEMENTS:
        text = re.sub(pattern, repl, text)
    return re.sub(r"\s+", " ", text).strip()


def api_key() -> str:
    key = os.environ.get("WYCKOFF_GEMINI_API_KEY")
    env = REPO / ".env"
    if not key and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*WYCKOFF_GEMINI_API_KEY\s*=\s*(.*)", line)
            if m:
                key = m.group(1).strip().strip("'\"")
    if not key:
        sys.exit("Thiếu WYCKOFF_GEMINI_API_KEY trong môi trường hoặc .env")
    return key


def synthesize(text: str, voice: str, model: str) -> bytes:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key())
    resp = client.models.generate_content(
        model=model,
        # Chỉ gửi lời đọc: câu chỉ dẫn phong cách đặt trước kịch bản bị model đọc lẫn vào audio.
        contents=text,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
                )
            ),
        ),
    )
    u = resp.usage_metadata
    if u is not None:  # ghi lại token để tính chi phí dựng video (docs/course.md)
        print(f"  token Gemini: vào {u.prompt_token_count}, ra {u.candidates_token_count}, tổng {u.total_token_count}")
    part = resp.candidates[0].content.parts[0]
    return part.inline_data.data  # PCM 16-bit, mono, 24 kHz


RATE = 24000


def trim_tail_noise(pcm: bytes, loud: int = 8000, look_back: float = 0.6) -> tuple[bytes, float]:
    """
    Gemini TTS hay để lại khoảng 160 ms nhiễu rất to (gần chạm trần) ở cuối file, nghe như tiếng rè;
    giữa đoạn nhiễu có 30 ms số 0 tuyệt đối. Quét ngược từ cuối theo cửa sổ 10 ms: cửa sổ có RMS > `loud`
    hoặc bằng 0 tuyệt đối thuộc đoạn nhiễu; gặp cửa sổ giọng nói hay khoảng lặng tự nhiên (có tạp âm nhỏ)
    thì dừng. Cắt bỏ cùng 20 ms trước nó, giảm dần âm lượng 60 ms và thêm 0,4 giây im lặng.
    Trả về pcm mới và số giây đã cắt.
    """
    samples = array("h", pcm)
    win = RATE // 100
    floor = max(0, len(samples) - int(RATE * look_back))
    cut = len(samples)
    i = len(samples)
    while i - win >= floor:
        seg = samples[i - win : i]
        rms = math.sqrt(sum(x * x for x in seg) / win)
        if 0 < rms <= loud:
            break
        i -= win
        if rms > loud:
            cut = i
    removed = (len(samples) - cut) / RATE
    if cut < len(samples):
        cut = max(0, cut - 2 * win)
        removed = (len(samples) - cut) / RATE
    samples = samples[:cut]
    fade = min(len(samples), int(RATE * 0.06))
    for k in range(fade):
        idx = len(samples) - fade + k
        samples[idx] = int(samples[idx] * (1 - (k + 1) / fade))
    samples.extend([0] * int(RATE * 0.4))
    return samples.tobytes(), removed


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", help="File kịch bản UTF-8")
    ap.add_argument("--out", required=True, help="File mp3 đầu ra, ví dụ public/tap2.mp3")
    ap.add_argument("--voice", default="Zephyr")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--clean-only", action="store_true", help="Không gọi API: xử lý lại file wav cạnh --out")
    ap.add_argument(
        "--speed",
        type=float,
        default=1.0,
        help="Tăng tốc độ đọc, giữ cao độ giọng (ffmpeg atempo), ví dụ 1.25. "
        "Với --clean-only, tốc độ áp lên file wav hiện có nên đừng chạy lặp lại",
    )
    args = ap.parse_args()

    out = Path(args.out)
    if args.clean_only:
        with wave.open(str(out.with_suffix(".wav")), "rb") as r:
            pcm = r.readframes(r.getnframes())
    else:
        if not args.script:
            sys.exit("Cần --script khi tạo giọng mới")
        text = normalize(Path(args.script).read_text(encoding="utf-8"))
        pcm = synthesize(text, args.voice, args.model)
    pcm, removed = trim_tail_noise(pcm)
    print(f"Cắt {removed:.2f} giây nhiễu cuối file")

    out.parent.mkdir(parents=True, exist_ok=True)
    wav = out.with_suffix(".wav")
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm)
    if abs(args.speed - 1.0) > 1e-3:
        fast = wav.with_name(wav.stem + ".tempo.wav")
        subprocess.run(
            [str(FFMPEG), "-y", "-loglevel", "error", "-i", str(wav), "-af", f"atempo={args.speed}", "-ar", str(RATE), "-ac", "1", str(fast)],
            check=True,
        )
        fast.replace(wav)
        with wave.open(str(wav), "rb") as r:
            pcm = r.readframes(r.getnframes())
        print(f"Tăng tốc độ đọc x{args.speed}")
    subprocess.run(
        [str(FFMPEG), "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "192k", str(out)],
        check=True,
    )
    seconds = len(pcm) / 2 / RATE
    print(f"{out} ({seconds:.1f} giây, giọng {args.voice}, {args.model}); bản wav giữ ở {wav}")


if __name__ == "__main__":
    main()
