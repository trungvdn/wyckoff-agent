"""Đặc trưng giọng của file audio để so các lần tạo Gemini TTS (cùng tên giọng nhưng mỗi lần có thể khác chất giọng).

    python scripts/voice_profile.py public/audio/scene3.mp3 public/audio/scene1.mp3 ...

In cao độ trung vị (Hz), độ trải cao độ (IQR, Hz) và trọng tâm phổ (Hz) của phần có tiếng; file đầu là mẫu,
cột cuối là khoảng cách tới mẫu (càng nhỏ càng giống).
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
FFMPEG = ROOT / "node_modules" / "@remotion" / "compositor-win32-x64-msvc" / "ffmpeg.exe"
RATE = 16000


def load(path: str) -> np.ndarray:
    # ffmpeg đi kèm Remotion không có muxer s16le: xuất wav ra stdout rồi bỏ phần đầu 44 byte
    raw = subprocess.run([str(FFMPEG), "-v", "error", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "wav", "-"],
                         capture_output=True, check=True).stdout
    data = raw[raw.find(b"data") + 8:]
    return np.frombuffer(data[: len(data) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768


def profile(x: np.ndarray) -> tuple[float, float, float]:
    win, hop = 640, 320                                   # 40 ms, bước 20 ms
    f0s, cents = [], []
    lo, hi = RATE // 400, RATE // 70                      # cao độ 70–400 Hz
    for i in range(0, len(x) - win, hop):
        f = x[i:i + win] * np.hanning(win)
        if np.sqrt(np.mean(f ** 2)) < 0.02:
            continue
        spec = np.abs(np.fft.rfft(f, 2048))
        freqs = np.fft.rfftfreq(2048, 1 / RATE)
        cents.append(float((spec * freqs).sum() / spec.sum()))
        ac = np.correlate(f, f, "full")[win - 1:]
        lag = lo + int(np.argmax(ac[lo:hi]))
        if ac[lag] > 0.45 * ac[0]:                         # khung hữu thanh
            f0s.append(RATE / lag)
    f0 = np.array(f0s)
    return float(np.median(f0)), float(np.subtract(*np.percentile(f0, [75, 25]))), float(np.median(cents))


def distance(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    # Cao độ theo bán cung, độ trải và trọng tâm phổ theo tỉ lệ
    return float(abs(12 * np.log2(a[0] / b[0])) + abs(a[1] - b[1]) / 10 + abs(np.log2(a[2] / b[2])) * 6)


def main() -> None:
    files = sys.argv[1:]
    ref = profile(load(files[0]))
    for f in files:
        p = profile(load(f))
        print(f"{Path(f).name:14} f0 {p[0]:6.1f}  iqr {p[1]:5.1f}  centroid {p[2]:7.0f}  d {distance(p, ref):5.2f}")


if __name__ == "__main__":
    main()
