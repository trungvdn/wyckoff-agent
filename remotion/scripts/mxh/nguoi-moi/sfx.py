"""Tổng hợp hiệu ứng âm thanh cho video "Nhà đầu tư mới" (không dùng file có bản quyền).

    python remotion/scripts/mxh/nguoi-moi/sfx.py

Ghi WAV 44,1 kHz mono vào remotion/public/mxh/nguoi-moi/sfx/:
- cop.wav: mộc gỗ đập xuống giấy (thịch trầm + tiếng gõ khô).
- cop-xanh.wav: như trên, thêm tiếng chuông sáng nhẹ cho mộc logo.
- vuot-giay.wav: tay vuốt phẳng tờ giấy nhàu (hai nhịp vuốt mềm), 1,45 giây cho 40 khung vuốt của cảnh 7.
- ting.wav: con trỏ bấm nút Đăng ký.
- lat-the.wav: lật thẻ giấy (vụt ngắn).
- but-chi.wav: bút chì vẽ nét dài (2 giây, cắt theo độ dài nét); khoanh.wav: khoanh tròn; gach.wav, danh-x.wav: gạch,
  đánh X; tich.wav: dấu tích; ke-thuoc.wav: kẻ bảng.
- da-quang.wav: bút dạ quang tô chữ; lat-trang.wav: lật trang sổ giữa hai cảnh.
- giam-gia.wav: đường giá đổ xuống (âm trầm trượt, không phải tiếng giấy).
Tiếng giấy, bút chỉ dùng khi trên hình có thao tác tay trên giấy (tô, gạch, khoanh, kẻ, vẽ mũi tên, lật trang, vuốt giấy).
- buoc-1/2/3.wav: nốt mộc cầm cao dần cho từng ý liệt kê; may-in.wav: máy in hóa đơn (3 giây, cắt theo lúc in).
Có seed cố định nên chạy lại ra đúng file cũ.
"""

from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 44_100
OUT = Path(__file__).resolve().parents[3] / "public" / "mxh" / "nguoi-moi" / "sfx"
rng = np.random.default_rng(7)


def t(sec: float) -> np.ndarray:
    return np.arange(int(SR * sec)) / SR


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Lọc dải bằng FFT (mặt nạ mềm ở hai mép)."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    spec = np.fft.rfft(x)
    mask = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(spec * mask, len(x))


def norm(x: np.ndarray, peak: float = 0.89) -> np.ndarray:
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def stamp(bright: bool = False) -> np.ndarray:
    n = t(0.9)
    # Thịch: sin quét 150 -> 55 Hz, tắt nhanh
    freq = 55 + 95 * np.exp(-n * 30)
    thump = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-n * 14)
    # Gõ khô: nhiễu dải 1,5-7 kHz trong vài mili giây đầu
    click = band(rng.standard_normal(len(n)), 1500, 7000) * np.exp(-n * 220)
    # Thân gỗ cộng hưởng
    body = np.sin(2 * np.pi * 420 * n) * np.exp(-n * 45) * 0.35
    x = thump * 1.0 + norm(click) * 0.55 + body
    if bright:
        bell = (np.sin(2 * np.pi * 1318.5 * n) + 0.6 * np.sin(2 * np.pi * 1975.5 * n) + 0.3 * np.sin(2 * np.pi * 2637 * n))
        delay = int(SR * 0.04)
        bell = np.concatenate([np.zeros(delay), bell[:-delay]]) * np.exp(-np.maximum(n - 0.04, 0) * 5.5)
        x = x + bell * 0.16
    return norm(x)


def smoothing() -> np.ndarray:
    """Vuốt phẳng giấy, khớp 40 khung (1,33 giây) của cảnh 7: hai nhịp vuốt mềm, dải tần thấp hơn để bớt rột rẹt,
    vài tiếng lạo xạo nhỏ chỉ ở đầu (lúc giấy còn nhàu), tắt dần."""
    n = t(1.45)
    noise = band(rng.standard_normal(len(n)), 700, 4500)
    env = np.zeros(len(n))
    for start, dur, gain in [(0.0, 0.7, 1.0), (0.55, 0.85, 0.7)]:
        s = (n - start) / dur
        env += np.where((s >= 0) & (s <= 1), np.sin(np.pi * np.clip(s, 0, 1)) ** 2, 0) * gain
    swish = noise * env
    crackle = np.zeros(len(n))
    rate = 45 * np.exp(-n * 5)
    idx = np.nonzero(rng.random(len(n)) < rate / SR)[0]
    for i in idx:
        L = int(SR * rng.uniform(0.002, 0.005))
        seg = rng.standard_normal(min(L, len(n) - i)) * rng.uniform(0.3, 0.8)
        crackle[i : i + len(seg)] += seg * np.exp(-np.arange(len(seg)) / (L / 3))
    crackle = band(crackle, 1500, 7000)
    x = norm(swish) * 0.8 + norm(crackle) * 0.2
    fade = np.minimum(1, (len(n) - np.arange(len(n))) / (SR * 0.35))
    return norm(x * fade, 0.5)


def ting() -> np.ndarray:
    """Tiếng "ting" khi bấm Đăng ký: chuông hai nốt sáng (E6 rồi B6) tắt dần."""
    n = t(1.1)
    def bell(f0: float, start: float, gain: float) -> np.ndarray:
        m = np.maximum(n - start, 0)
        tone = np.sin(2 * np.pi * f0 * m) + 0.35 * np.sin(2 * np.pi * f0 * 2.76 * m) + 0.15 * np.sin(2 * np.pi * f0 * 5.4 * m)
        attack = np.clip(m / 0.004, 0, 1)
        return tone * attack * np.exp(-m * 4.2) * (n >= start) * gain
    return norm(bell(1318.5, 0.0, 0.8) + bell(1975.5, 0.075, 1.0), 0.75)


def env_ad(n: np.ndarray, attack: float, decay: float) -> np.ndarray:
    return np.clip(n / max(attack, 1e-4), 0, 1) * np.exp(-np.maximum(n - attack, 0) * decay)


def graphite(sec: float, lo: float = 2200, hi: float = 8000) -> np.ndarray:
    """Hạt than chì cọ giấy: nhiễu dải cao cộng tiếng lạo xạo dày."""
    n = t(sec)
    hiss = band(rng.standard_normal(len(n)), lo, hi)
    grit = np.zeros(len(n))
    idx = np.nonzero(rng.random(len(n)) < 900 / SR)[0]
    grit[idx] = rng.uniform(-1, 1, len(idx))
    grit = band(grit, 2500, 9000)
    return norm(hiss) * 0.7 + norm(grit) * 0.45


def pencil() -> np.ndarray:
    """Bút chì vẽ nét dài (biểu đồ, mũi tên): nhịp tay khoảng 4 lần mỗi giây, cắt theo độ dài nét bằng `duration`."""
    n = t(2.0)
    x = graphite(2.0)
    strokes = 0.55 + 0.45 * np.abs(np.sin(2 * np.pi * 2.1 * n + 0.4))
    fade = np.clip(n / 0.03, 0, 1)
    return norm(x * strokes * fade, 0.6)


def circle() -> np.ndarray:
    """Khoanh tròn bằng bút: một vòng nét, mạnh dần ở nửa sau, dải tần quét xuống rồi lên theo hướng tay."""
    n = t(0.5)
    x = graphite(0.5, 1800, 7000)
    shape = np.sin(np.pi * np.clip(n / 0.46, 0, 1)) ** 0.7 * (0.6 + 0.4 * np.sin(2 * np.pi * 2.2 * n - 1.2) ** 2)
    return norm(x * shape, 0.65)


def pen_stroke(sec: float, lo: float = 2600, hi: float = 9000) -> np.ndarray:
    """Một nét bút lướt trên giấy: tiếng sột soạt cao, vào và ra mềm (không có tiếng thịch)."""
    n = t(sec)
    x = graphite(sec, lo, hi)
    shape = np.sin(np.pi * np.clip(n / sec, 0, 1)) ** 1.2
    return x * shape


def strike() -> np.ndarray:
    """Gạch ngang chữ bằng bút đỏ: một nét lướt nhanh, mềm."""
    return norm(pen_stroke(0.24), 0.55)


def cross() -> np.ndarray:
    """Vẽ dấu X: hai nét chéo sột soạt, nét sau ngắn hơn, nghỉ một chút giữa hai nét."""
    a = pen_stroke(0.2)
    b = pen_stroke(0.17, 2800, 9500) * 0.9
    return norm(np.concatenate([a, np.zeros(int(SR * 0.09)), b]), 0.5)


def tick() -> np.ndarray:
    """Dấu tích: nét ngắn xuống rồi nét dài hất lên."""
    n1, n2 = t(0.06), t(0.13)
    a = graphite(0.06, 2000, 7000) * env_ad(n1, 0.005, 30)
    b = graphite(0.13, 2600, 9000) * env_ad(n2, 0.01, 18)
    return norm(np.concatenate([a, np.zeros(int(SR * 0.025)), b]), 0.7)


def marker() -> np.ndarray:
    """Bút dạ quang tô chữ: tiếng rít mềm của đầu bút nỉ, cao độ hơi trượt."""
    n = t(0.45)
    rub = band(rng.standard_normal(len(n)), 700, 3800)
    f = 1650 + 250 * n / 0.45
    squeak = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * n))
    shape = np.sin(np.pi * np.clip(n / 0.42, 0, 1)) ** 0.6
    return norm((norm(rub) * 0.8 + squeak * 0.12) * shape, 0.55)


def note(freq: float) -> np.ndarray:
    """Một nốt mộc cầm cho từng ý được liệt kê (bước 1, 2, 3 cao dần) kèm tiếng gõ gỗ nhẹ."""
    n = t(0.7)
    tone = np.sin(2 * np.pi * freq * n) + 0.3 * np.sin(2 * np.pi * freq * 4 * n) * np.exp(-n * 30)
    knock = band(rng.standard_normal(len(n)), 800, 4000) * np.exp(-n * 160) * 0.4
    return norm(tone * env_ad(n, 0.003, 7) + knock, 0.7)


def printer() -> np.ndarray:
    """Máy in hóa đơn nhiệt: tiếng rè theo từng dòng (khoảng 26 dòng mỗi giây) trên nền mô tơ, cắt theo lúc in."""
    n = t(3.0)
    buzz = band(rng.standard_normal(len(n)), 1200, 6000)
    lines = 0.35 + 0.65 * (np.sin(2 * np.pi * 26 * n) > 0.2)
    motor = np.sin(2 * np.pi * 180 * n) * 0.18 + np.sin(2 * np.pi * 360 * n) * 0.08
    fade = np.clip(n / 0.04, 0, 1)
    return norm((norm(buzz) * lines * 0.8 + motor) * fade, 0.5)


def ruler() -> np.ndarray:
    """Kẻ đường thẳng bằng bút dọc thước: một nét đều, mềm."""
    n = t(0.5)
    x = graphite(0.5, 1500, 6000)
    shape = np.sin(np.pi * np.clip(n / 0.48, 0, 1)) ** 0.5
    return norm(x * shape, 0.55)


def price_drop() -> np.ndarray:
    """Đường giá đổ xuống: âm trầm trượt từ 520 xuống 140 Hz, hơi rung, nhỏ dần (cắt theo lúc vẽ đường giá)."""
    n = t(1.8)
    f = 140 + 380 * np.exp(-n * 1.6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    wobble = 1 + 0.12 * np.sin(2 * np.pi * 5.5 * n)
    shape = np.clip(n / 0.06, 0, 1) * np.exp(-n * 0.6)
    return norm(tone * wobble * shape, 0.6)


def page_turn() -> np.ndarray:
    """Lật trang sổ: tiếng giấy phần phật nhanh rồi trang đáp xuống nhẹ."""
    n = t(0.5)
    rustle = band(rng.standard_normal(len(n)), 500, 6000)
    flutter = 0.55 + 0.45 * np.sin(2 * np.pi * 17 * n) ** 2
    shape = np.sin(np.pi * np.clip(n / 0.36, 0, 1)) ** 0.8
    land = band(rng.standard_normal(len(n)), 200, 2500) * np.exp(-np.maximum(n - 0.34, 0) * 40) * (n >= 0.34)
    return norm(norm(rustle) * flutter * shape + norm(land) * 0.5, 0.6)


def flip() -> np.ndarray:
    n = t(0.32)
    noise = rng.standard_normal(len(n))
    lo = band(noise, 600, 3000)
    hi = band(noise, 2500, 9000)
    mix = np.clip(n / 0.32, 0, 1)
    x = lo * (1 - mix) + hi * mix
    env = np.sin(np.pi * np.clip(n / 0.32, 0, 1)) ** 2
    snap = band(rng.standard_normal(len(n)), 1500, 6000) * np.exp(-np.maximum(n - 0.24, 0) * 120) * (n > 0.24)
    return norm(norm(x * env) * 0.6 + norm(snap) * 0.4, 0.6)


def write(name: str, x: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"{name}: {len(x) / SR:.2f}s")


if __name__ == "__main__":
    write("cop.wav", stamp())
    write("cop-xanh.wav", stamp(bright=True))
    write("vuot-giay.wav", smoothing())
    write("lat-the.wav", flip())
    write("ting.wav", ting())
    write("but-chi.wav", pencil())
    write("khoanh.wav", circle())
    write("gach.wav", strike())
    write("danh-x.wav", cross())
    write("tich.wav", tick())
    write("giam-gia.wav", price_drop())
    write("lat-trang.wav", page_turn())
    write("da-quang.wav", marker())
    for i, f in enumerate([523.25, 659.25, 783.99], 1):
        write(f"buoc-{i}.wav", note(f))
    write("may-in.wav", printer())
    write("ke-thuoc.wav", ruler())
