"""Hiệu ứng âm thanh riêng của video Lạm phát (thay tiếng tick): tiếng "bóp" gỗ mềm khi bát phở, ổ bánh mì hiện ra và
4 nốt mộc cầm (marimba) đi lên cho 4 lựa chọn ở trang cuối. Ghi vào public/mxh/lam-phat/sfx/.

    python scripts/mxh/lam-phat/sfx.py
"""

import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT = Path(__file__).resolve().parents[3] / "public" / "mxh" / "lam-phat" / "sfx"


def save(name: str, x: np.ndarray) -> None:
    x = x / max(1e-9, np.abs(x).max()) * 0.8
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def bop() -> np.ndarray:
    """Tiếng bóp tròn: sine trượt cao độ 520 -> 300 Hz, tắt nhanh, không có tiếng click sắc."""
    t = np.arange(int(0.16 * SR)) / SR
    f = 300 + 220 * np.exp(-t / 0.025)
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = (1 - np.exp(-t / 0.003)) * np.exp(-t / 0.045)
    return np.sin(phase) * env + 0.25 * np.sin(2 * phase) * env * np.exp(-t / 0.02)


def marimba(freq: float) -> np.ndarray:
    """Nốt mộc cầm: hai họa âm (1 và 4) tắt dần, tấn công mềm."""
    t = np.arange(int(0.7 * SR)) / SR
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.22)
    x = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-t / 0.05)
    return x * env


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    save("bop.wav", bop())
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5], start=1):
        save(f"go-{i}.wav", marimba(f))
    print("đã ghi", OUT)
