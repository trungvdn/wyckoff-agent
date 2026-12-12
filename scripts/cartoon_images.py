"""Tạo tranh hoạt hình cho video phong cách "Tranh kể chuyện" (remotion/src/cartoon/, docs/marketing.md).

    python scripts/cartoon_images.py co-ban-1-1 --dry-run        # liệt kê tranh còn thiếu
    python scripts/cartoon_images.py co-ban-1-1 --only 1 2       # tạo thử vài tranh
    python scripts/cartoon_images.py co-ban-1-1                  # tạo mọi tranh còn thiếu
    python scripts/cartoon_images.py co-ban-1-1 --only 5 --force # tạo lại một tranh

Đọc `remotion/public/cartoon/<bài>/shots.json` (mỗi cảnh một `prompt`, nhân vật mô tả trong `style`), gửi Gemini,
ghi `img/NN.png`. Tranh đã có thì bỏ qua. Khóa `WYCKOFF_GEMINI_API_KEY` lấy từ môi trường hoặc `.env`, không in.
Nội dung gửi đi chỉ là mô tả cảnh, không có dữ liệu người dùng.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CARTOON = ROOT / "remotion" / "public" / "cartoon"
MODEL = "gemini-3.1-flash-image"
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def api_key() -> str:
    key = os.environ.get("WYCKOFF_GEMINI_API_KEY")
    env = ROOT / ".env"
    if not key and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*WYCKOFF_GEMINI_API_KEY\s*=\s*(.*)", line)
            if m:
                key = m.group(1).strip().strip("'\"")
    if not key:
        sys.exit("Thiếu WYCKOFF_GEMINI_API_KEY trong môi trường hoặc .env")
    return key


def generate(key: str, model: str, prompt: str) -> bytes:
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "9:16"}},
    }
    req = urllib.request.Request(URL.format(model=model), data=json.dumps(body).encode(), method="POST",
                                 headers={"x-goog-api-key": key, "content-type": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                data = json.load(r)
            for part in data["candidates"][0]["content"]["parts"]:
                inline = part.get("inlineData") or part.get("inline_data")
                if inline:
                    return base64.b64decode(inline["data"])
            raise RuntimeError("Gemini không trả ảnh")
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 503) and attempt < 3:
                time.sleep(20 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code}: {e.read()[:300]!r}") from None
    raise RuntimeError("Hết lượt thử")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Tạo tranh hoạt hình cho video Tranh kể chuyện")
    ap.add_argument("lesson", help="thư mục trong remotion/public/cartoon/, ví dụ co-ban-1-1")
    ap.add_argument("--only", type=int, nargs="+", help="số thứ tự tranh (từ 1)")
    ap.add_argument("--force", action="store_true", help="tạo lại cả tranh đã có")
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    folder = CARTOON / args.lesson
    spec = json.loads((folder / "shots.json").read_text(encoding="utf-8"))
    style = spec["style"]
    todo = []
    for i, shot in enumerate(spec["shots"], 1):
        out = folder / shot["img"]
        if args.only and i not in args.only:
            continue
        if out.exists() and not args.force:
            continue
        todo.append((i, shot, out))
    print(f"{len(todo)} tranh cần tạo, model {args.model}")
    if args.dry_run:
        for i, shot, _ in todo:
            print(f"  {i:2}. {shot['prompt'][:90]}")
        return 0
    key = api_key()
    failed = 0
    for i, shot, out in todo:
        prompt = f"{style}\n\nScene: {shot['prompt']}"
        try:
            png = generate(key, args.model, prompt)
        except RuntimeError as e:
            failed += 1
            print(f"  {i:2}. lỗi: {e}", flush=True)
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(png)
        print(f"  {i:2}. {out.relative_to(ROOT)} ({len(png) // 1024} KB)", flush=True)
    print(f"Xong, {failed} tranh lỗi")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
