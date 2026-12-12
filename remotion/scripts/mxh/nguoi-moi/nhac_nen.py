"""Nhạc nền không lời cho video "Nhà đầu tư mới" (soạn bằng code, không dùng file có bản quyền).

    python remotion/scripts/mxh/nguoi-moi/nhac_nen.py

Ghi remotion/public/mxh/nguoi-moi/nhac-nen.wav (44,1 kHz stereo, 86 giây). Lo-fi piano 84 BPM, mỗi ô nhịp 2,857 giây,
bám mạch cảm xúc của video:
- Ô 0-9 (0-28,6 s, cảnh 1-3: thua lỗ, học phí): La thứ, piano rải thưa, nền pad trầm, không trống; ô 9 dừng ở Mi trưởng
  tạo độ căng trước khi chuyển.
- Ô 10-25 (28,6-74,3 s, cảnh 4-6: ba bước, vì sao hiệu quả, Paper2Pro): Đô trưởng C-G-Am-F, piano rải móc đơn, bass,
  trống nhẹ; từ ô 17 (cảnh 5) thêm giai điệu.
- Ô 26-29 (74,3-85,7 s, cảnh 7): F-G-C kết, trống thưa dần, hợp âm Đô ngân cuối.
Mốc ô 10 và ô 26 trùng lúc bắt đầu cảnh 4 (28,5 s) và cảnh 7 (74,2 s) theo giọng Aoede hiện tại; giọng đổi nhiều thì
chỉnh BPM hoặc số ô. Có seed cố định nên chạy lại ra đúng file cũ.
"""

from __future__ import annotations

import sys
import wave
from pathlib import Path

import numpy as np

SR = 44_100
BPM = 84
BEAT = 60 / BPM
BAR = BEAT * 4
LENGTH = 86.0
OUT = Path(__file__).resolve().parents[3] / "public" / "mxh" / "nguoi-moi" / "nhac-nen.wav"
rng = np.random.default_rng(11)

N = int(SR * LENGTH)
left = np.zeros(N)
right = np.zeros(N)


def hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def add(sig: np.ndarray, start: float, pan: float = 0.0, gain: float = 1.0) -> None:
    """Cộng tín hiệu vào kênh trái phải tại giây `start`; pan -1 trái, 1 phải."""
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    left[i : i + len(sig)] += sig * np.sqrt((1 - pan) / 2)
    right[i : i + len(sig)] += sig * np.sqrt((1 + pan) / 2)


def piano(midi: float, vel: float, length: float = 2.6) -> np.ndarray:
    """Piano nỉ: vài họa âm tắt dần, họa âm cao tắt nhanh hơn, búa gõ mềm, nốt cao tắt nhanh hơn nốt trầm."""
    t = np.arange(int(SR * length)) / SR
    f0 = hz(midi)
    x = np.zeros(len(t))
    for k in range(1, 7):
        fk = f0 * k * (1 + 0.0004 * k * k)
        if fk > 9000:
            break
        decay = 0.9 + 0.7 * k + (midi - 60) * 0.03
        x += np.sin(2 * np.pi * fk * t + rng.uniform(0, 1)) * (1 / k**1.6) * np.exp(-t * decay)
    attack = np.clip(t / 0.006, 0, 1)
    release = np.clip((length - t) / 0.25, 0, 1)
    # Độ mạnh làm tiếng sáng hơn một chút
    return x * attack * release * vel * (0.75 + 0.25 * vel)


def pad(midis: list[int], length: float, gain: float) -> np.ndarray:
    """Pad ấm: mỗi nốt ba sóng sin lệch nhẹ, vào ra chậm."""
    t = np.arange(int(SR * length)) / SR
    x = np.zeros(len(t))
    for m in midis:
        for d in (-0.0018, 0.0, 0.0021):
            f = hz(m) * (1 + d)
            x += np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) + 0.18 * np.sin(4 * np.pi * f * t)
    env = np.clip(t / 0.9, 0, 1) * np.clip((length - t) / 0.9, 0, 1)
    return x / (3 * len(midis)) * env * gain


def bass(midi: int, length: float) -> np.ndarray:
    t = np.arange(int(SR * length)) / SR
    f = hz(midi)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return x * np.clip(t / 0.01, 0, 1) * np.exp(-t * 1.6) * np.clip((length - t) / 0.08, 0, 1)


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    f = np.fft.rfftfreq(len(x), 1 / SR)
    mask = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * mask, len(x))


def kick() -> np.ndarray:
    t = np.arange(int(SR * 0.5)) / SR
    f = 46 + 70 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def shaker() -> np.ndarray:
    t = np.arange(int(SR * 0.09)) / SR
    x = band(rng.standard_normal(len(t)), 5000, 11000)
    return x / np.max(np.abs(x)) * np.clip(t / 0.012, 0, 1) * np.exp(-t * 45)


def rim() -> np.ndarray:
    """Tiếng gõ vành trống mềm ở phách 2, 4."""
    t = np.arange(int(SR * 0.16)) / SR
    tone = np.sin(2 * np.pi * 820 * t) * np.exp(-t * 60)
    snap = band(rng.standard_normal(len(t)), 1200, 4500) * np.exp(-t * 40)
    return tone * 0.6 + snap / np.max(np.abs(snap)) * 0.5


# Hợp âm: (nốt bass, ba nốt hợp âm)
CH = {
    "Am": (45, [57, 60, 64]),
    "F": (41, [53, 57, 60]),
    "C": (48, [55, 60, 64]),
    "G": (43, [55, 59, 62]),
    "E": (40, [56, 59, 64]),
}
PART_A = ["Am", "F", "C", "G", "Am", "F", "C", "G", "Am", "E"]
PART_B = ["C", "G", "Am", "F"] * 4
OUTRO = ["F", "G", "C", "C"]
SONG = PART_A + PART_B + OUTRO

K, S, R = kick(), shaker(), rim()

for bar, name in enumerate(SONG):
    t0 = bar * BAR
    root, notes = CH[name]
    part_a = bar < 10
    outro = bar >= 26
    last = bar == len(SONG) - 1

    # Pad nền suốt bài, đoạn A trầm hơn
    add(pad([root + 12] + notes, BAR + 0.9, 0.16 if part_a else 0.13), t0, 0.0)

    if part_a:
        # Piano rải thưa từng phách, nốt cuối ô nhắc lại một quãng tám
        pattern = [notes[0], notes[2], notes[1], notes[2] + 12 if bar % 2 else notes[0] + 12]
        for i, m in enumerate(pattern):
            add(piano(m, 0.42 if i else 0.5), t0 + i * BEAT, pan=-0.25 + 0.15 * i, gain=0.6)
        if bar % 2 == 0:
            add(piano(root, 0.45, 3.2), t0, pan=-0.1, gain=0.5)
        continue

    if last:
        # Hợp âm Đô ngân dài, nốt cao nhắc lại cho kết
        for m in [root, root + 12] + notes + [notes[2] + 12]:
            add(piano(m, 0.5, 4.5), t0, pan=0.0, gain=0.45)
        add(piano(notes[0] + 24, 0.35, 4.0), t0 + BEAT * 1.5, pan=0.3, gain=0.4)
        continue

    # Piano rải móc đơn
    arp = [notes[0], notes[2], notes[1], notes[2], notes[0] + 12, notes[2], notes[1], notes[2]]
    for i, m in enumerate(arp):
        vel = 0.5 if i % 4 == 0 else 0.36
        add(piano(m, vel, 1.6), t0 + i * BEAT / 2, pan=-0.3 + 0.08 * i, gain=0.5)
    add(bass(root, BEAT * 1.9), t0, gain=0.42)
    add(bass(root, BEAT * 1.9), t0 + 2 * BEAT, gain=0.32)

    # Trống nhẹ: kick phách 1, 3; vành trống 2, 4; shaker phách lẻ; cảnh 7 thưa dần
    drum = 0.0 if bar >= 28 else (0.6 if outro else 1.0)
    if drum:
        add(K, t0, gain=0.5 * drum)
        add(K, t0 + 2 * BEAT, gain=0.42 * drum)
        add(K, t0 + 2.5 * BEAT, gain=0.22 * drum)
        for b in (1, 3):
            add(R, t0 + b * BEAT, pan=0.15, gain=0.11 * drum)
        for e in range(8):
            add(S, t0 + e * BEAT / 2, pan=0.45, gain=(0.05 if e % 2 else 0.03) * drum)

    # Giai điệu từ cảnh 5 (ô 17) tới hết đoạn B, nốt trên quãng tám
    if 17 <= bar < 26:
        top = [n + 12 for n in notes]
        motif = (
            [(0.0, top[2], 1.4), (1.5, top[1], 0.9), (2.0, top[2], 1.0), (3.0, top[0] + 12, 1.4)]
            if bar % 2
            else [(0.0, top[1], 1.0), (1.0, top[2], 1.0), (2.5, top[0] + 12, 0.9), (3.5, top[2], 1.0)]
        )
        for beat, m, ln in motif:
            add(piano(m, 0.5, ln + 0.8), t0 + beat * BEAT, pan=0.2, gain=0.55)


def reverb(x: np.ndarray, seconds: float = 1.4, wet: float = 0.22) -> np.ndarray:
    """Vang phòng nhỏ: tích chập với nhiễu tắt dần (FFT)."""
    n = int(SR * seconds)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 4.5)
    ir = band(ir, 300, 6000)
    size = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + y / np.max(np.abs(y)) * np.max(np.abs(x)) * wet


L, Rr = reverb(left), reverb(right)
# Lọc bớt dải trầm dưới 60 Hz và dải chói, chừa chỗ cho giọng đọc ở 1-4 kHz
L, Rr = band(L, 45, 9000), band(Rr, 45, 9000)
peak = max(np.max(np.abs(L)), np.max(np.abs(Rr)))
L, Rr = L / peak * 0.85, Rr / peak * 0.85
fade = np.clip((LENGTH - np.arange(N) / SR) / 2.0, 0, 1)
L, Rr = L * fade, Rr * fade

OUT.parent.mkdir(parents=True, exist_ok=True)
pcm = (np.stack([L, Rr], axis=1) * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
sys.stdout.reconfigure(encoding="utf-8")
print(f"{OUT.name}: {LENGTH:.1f}s, {len(SONG)} ô nhịp, đổi sang Đô trưởng ở {10 * BAR:.1f}s, kết ở {26 * BAR:.1f}s")
