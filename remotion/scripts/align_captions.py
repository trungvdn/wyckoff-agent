"""Thời gian từng từ cho phụ đề karaoke, căn theo khoảng lặng thật của file giọng đọc.

    python scripts/align_captions.py --audio public/tap2.wav --script scripts/tap2.txt --out public/tap2.json

Tiếng Việt mỗi từ là một âm tiết nên tốc độ đọc khá đều: bỏ các khoảng lặng (ffmpeg silencedetect)
rồi rải từ lên phần thời gian có tiếng theo trọng số âm tiết; dấu câu được thêm chút thời gian.
Không cần mô hình nhận dạng giọng nói. Đầu ra cùng dạng WordTiming của src/lib/captions.ts.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FF = ROOT / "node_modules" / "@remotion" / "compositor-win32-x64-msvc"


def duration(audio: Path) -> float:
    out = subprocess.run(
        [str(FF / "ffprobe.exe"), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(audio)],
        capture_output=True, text=True, check=True,
    )
    return float(out.stdout.strip())


def speech_segments(audio: Path, noise_db: int, min_silence: float) -> list[tuple[float, float]]:
    out = subprocess.run(
        [str(FF / "ffmpeg.exe"), "-i", str(audio), "-af", f"silencedetect=noise={noise_db}dB:d={min_silence}", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", out.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", out.stderr)]
    total = duration(audio)
    segments, cursor = [], 0.0
    for s, e in zip(starts, ends + [total] * (len(starts) - len(ends))):
        if s - cursor > 0.05:
            segments.append((cursor, s))
        cursor = e
    if total - cursor > 0.05:
        segments.append((cursor, total))
    return segments


def break_penalty(word: str) -> float:
    """Chi phí khi một khoảng lặng rơi ngay sau từ này: sau dấu câu thì gần như miễn phí."""
    if re.search(r"[.!?]$", word):
        return 0.0
    if re.search(r"[,:;]$", word):
        return 0.15
    return 1.5


def _read3(n: int, leading: bool) -> int:
    """Số âm tiết khi đọc nhóm 3 chữ số `n` (0..999); nhóm không đứng đầu đọc đủ "không trăm", "lẻ"."""
    h, r = divmod(n, 100)
    count = 0
    if h or not leading:
        count += 2  # "X trăm" hoặc "không trăm"
        if 0 < r < 10:
            count += 1  # "lẻ"
    elif r < 10:
        return 1
    if r >= 10:
        t, o = divmod(r, 10)
        count += 1 if t == 1 else 2  # "mười" hoặc "X mươi"
        count += 1 if o else 0
    elif r:
        count += 1
    return count


def spoken_syllables(word: str) -> int:
    """
    Số âm tiết đọc thật của một từ hiển thị: chữ là 1; số đọc thành nhiều âm tiết ("2008" là "hai nghìn không trăm lẻ
    tám", 6 âm tiết; "1.784" là 7; "3,57" là phần nguyên, "phẩy" và từng chữ số thập phân). Dùng làm trọng số khi rải
    từ lên thời gian có tiếng, để phụ đề và mốc hình không lệch dần sau mỗi con số.
    """
    core = re.sub(r"[^\d.,]", "", word).strip(".,")
    if not core or not re.fullmatch(r"\d{1,3}(\.\d{3})*(,\d+)?|\d+(,\d+)?", core):
        return 1
    whole, _, dec = core.partition(",")
    n = int(whole.replace(".", ""))
    if n == 0:
        count = 1
    else:
        groups = []
        while n:
            n, g = divmod(n, 1000)
            groups.append(g)
        count = 0
        for i in range(len(groups) - 1, -1, -1):
            g = groups[i]
            if g == 0 and i < len(groups) - 1:
                continue
            count += _read3(g, leading=i == len(groups) - 1) + (1 if i else 0)  # "nghìn", "triệu"
    if dec:
        count += 1 + len(dec)
    return count


def align(words: list[str], segments: list[tuple[float, float]], weights: list[float] | None = None) -> list[dict]:
    """
    Quy hoạch động: mỗi đoạn có tiếng nhận một cụm từ liên tiếp. Chi phí là độ lệch giữa
    độ dài đoạn và số âm tiết nhân tốc độ đọc trung bình, cộng phạt khi ngắt giữa câu. `weights` là số âm tiết đọc
    thật của từng từ (mặc định mỗi từ 1).
    """
    n, m = len(words), len(segments)
    wts = weights or [1.0] * n
    pre = [0.0]
    for x in wts:
        pre.append(pre[-1] + x)
    durs = [e - s for s, e in segments]
    rate = sum(durs) / pre[-1]  # giây mỗi âm tiết
    INF = float("inf")
    # cost[k][j]: chi phí tốt nhất khi k đoạn đầu chứa j từ đầu.
    cost = [[INF] * (n + 1) for _ in range(m + 1)]
    back = [[0] * (n + 1) for _ in range(m + 1)]
    cost[0][0] = 0.0
    for k in range(1, m + 1):
        for j in range(1, n + 1):
            best, arg = INF, 0
            for i in range(max(0, j - 40), j):
                prev = cost[k - 1][i]
                if prev == INF:
                    continue
                count = pre[j] - pre[i]
                c = prev + ((durs[k - 1] - rate * count) / rate) ** 2 / max(count, 1)
                if j < n:
                    c += break_penalty(words[j - 1])
                if c < best:
                    best, arg = c, i
            cost[k][j], back[k][j] = best, arg

    bounds, j = [], n
    for k in range(m, 0, -1):
        i = back[k][j]
        bounds.append((i, j))
        j = i
    bounds.reverse()

    result = []
    for (i, j), (s, e) in zip(bounds, segments):
        unit = (e - s) / (pre[j] - pre[i])
        for idx in range(i, j):
            start = s + (pre[idx] - pre[i]) * unit
            end = start + wts[idx] * unit
            result.append({"text": words[idx], "startMs": round(start * 1000), "endMs": round(end * 1000)})
    return result


def merge_spelled(timings: list[dict]) -> list[dict]:
    """
    Kịch bản viết chữ cái rời để giọng AI đánh vần ("L O", "A T C,"), phụ đề thì nên hiện "LO", "ATC,".
    Gộp chuỗi từ chỉ gồm một chữ cái in hoa (dấu câu chỉ được ở chữ cuối) thành một từ.
    """
    single = re.compile(r"^[A-Z][.,!?:;]?$")
    out: list[dict] = []
    run: list[dict] = []

    def flush() -> None:
        if len(run) >= 2:
            out.append({"text": "".join(w["text"] for w in run), "startMs": run[0]["startMs"], "endMs": run[-1]["endMs"]})
        else:
            out.extend(run)
        run.clear()

    for w in timings:
        if single.match(w["text"]) and not (run and re.search(r"[.,!?:;]$", run[-1]["text"])):
            run.append(w)
        else:
            flush()
            if single.match(w["text"]):
                run.append(w)
            else:
                out.append(w)
    flush()
    return out


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True, help="wav hoặc mp3 của giọng đọc")
    ap.add_argument("--script", required=True, help="Kịch bản đúng như lời đọc")
    ap.add_argument("--out", required=True)
    ap.add_argument("--noise-db", type=int, default=-35)
    ap.add_argument("--min-silence", type=float, default=0.18)
    args = ap.parse_args()

    words = Path(args.script).read_text(encoding="utf-8").split()
    segments = speech_segments(Path(args.audio), args.noise_db, args.min_silence)
    timings = merge_spelled(align(words, segments))
    Path(args.out).write_text(json.dumps(timings, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{args.out}: {len(timings)} từ, {len(segments)} đoạn có tiếng, kết thúc {timings[-1]['endMs'] / 1000:.1f} giây")


if __name__ == "__main__":
    main()
