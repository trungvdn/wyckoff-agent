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


def align(words: list[str], segments: list[tuple[float, float]]) -> list[dict]:
    """
    Quy hoạch động: mỗi đoạn có tiếng nhận một cụm từ liên tiếp. Chi phí là độ lệch giữa
    độ dài đoạn và số từ nhân tốc độ đọc trung bình, cộng phạt khi ngắt giữa câu.
    """
    n, m = len(words), len(segments)
    durs = [e - s for s, e in segments]
    rate = sum(durs) / n  # giây mỗi âm tiết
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
                count = j - i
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
        step = (e - s) / (j - i)
        for idx in range(i, j):
            start = s + (idx - i) * step
            result.append({"text": words[idx], "startMs": round(start * 1000), "endMs": round((start + step) * 1000)})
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
