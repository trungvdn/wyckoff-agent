"""Tải video bài học (`<mã bài>.mp4`) của các khóa lên Cloudflare R2 (docs/course.md#video-trên-r2).

Mặc định chỉ liệt kê (dry-run); tải thật cần `--apply`. Chỉ tải file mới hoặc đã đổi: so sha256 của file trên máy với
metadata `x-amz-meta-sha256` của object trên R2 (HEAD). Mỗi lần tải xong ghi chỉ mục `<thư mục video>/r2.json`
(mã bài -> key, sha256, kích thước); `scripts/sync_course.py` đọc chỉ mục này để không gửi mp4 đã lên R2 nữa, còn
server dùng nó để biết bài nào có video trên R2. Phụ đề `.vtt` và manifest `.json` không lên R2: vẫn đi qua sync_course.

    python scripts/upload_course_video.py                     # liệt kê file sẽ tải
    python scripts/upload_course_video.py --apply             # tải thật
    python scripts/upload_course_video.py --course co-ban --apply

Khóa đọc từ biến môi trường hoặc `.env`: WYCKOFF_R2_ACCOUNT_ID, WYCKOFF_R2_BUCKET, WYCKOFF_R2_ACCESS_KEY_ID,
WYCKOFF_R2_SECRET_ACCESS_KEY (token có quyền ghi bucket). Key trên R2: `<prefix>/<mã khóa>/<mã bài>.mp4`, prefix mặc
định `course` (WYCKOFF_R2_PREFIX hoặc `--prefix`). Script không xóa object trên R2 và không in khóa.
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import r2  # noqa: E402
from wyckoff.course_video import VIDEO_NAME  # noqa: E402

# Mã khóa -> thư mục slide con trong data/course (wyckoff/course.py::COURSES, wyckoff/web/app.py)
COURSE_DIRS = {"wyckoff": "", "nhap-mon": "nhap-mon", "co-ban": "co-ban"}


def video_dir(slides_dir: Path, course: str) -> Path:
    return slides_dir / COURSE_DIRS[course] / "video" if COURSE_DIRS[course] else slides_dir / "video"


def lesson_files(vdir: Path) -> list[Path]:
    if not vdir.is_dir():
        return []
    return [p for p in sorted(vdir.glob("*.mp4")) if p.is_file() and VIDEO_NAME.match(p.name)]


def object_key(prefix: str, course: str, lesson_id: str) -> str:
    return "/".join(x for x in (prefix.strip("/"), course, f"{lesson_id}.mp4") if x)


def entry_for(path: Path, key: str, sha: str) -> dict[str, object]:
    st = path.stat()
    return {"key": key, "sha256": sha, "size": st.st_size, "mtime_ns": st.st_mtime_ns,
            "uploaded": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}


def plan_course(vdir: Path, course: str, prefix: str, cfg: r2.R2Config | None, *, apply: bool,
                log=print) -> tuple[int, int, int]:
    """Xử lý một khóa: trả (số file tải / sẽ tải, số byte tương ứng, số file đã có trên R2)."""
    old = r2.read_index(vdir)
    index: dict[str, dict] = {}
    todo = todo_bytes = same = 0
    for path in lesson_files(vdir):
        lesson = path.stem
        key = object_key(prefix, course, lesson)
        entry = old.get(lesson)
        if cfg is not None:
            meta = r2.head(cfg, key)
            remote_sha = meta.get(r2.SHA_META) if meta else None
        else:   # chưa có khóa: chỉ so với chỉ mục trên máy
            remote_sha = entry.get("sha256") if entry and entry.get("key") == key else None
        # Chưa có trên R2 và chỉ liệt kê thì khỏi băm (1,4 GB của khóa Cơ bản mất vài giây)
        sha = r2.known_sha256(path, entry) if remote_sha or apply else ""
        size = path.stat().st_size
        if remote_sha == sha:
            same += 1
            index[lesson] = entry if entry and entry.get("sha256") == sha and entry.get("key") == key \
                else entry_for(path, key, sha)
            continue
        todo += 1
        todo_bytes += size
        if not apply:
            log(f"  sẽ tải  {key}  {size / 1_048_576:7.1f} MB")
            if entry:
                index[lesson] = entry
            continue
        log(f"  tải     {key}  {size / 1_048_576:7.1f} MB")
        r2.put_file(cfg, key, path, sha, "video/mp4")
        meta = r2.head(cfg, key)
        if not meta or meta.get(r2.SHA_META) != sha or meta.get("content-length") != str(size):
            raise r2.R2Error(f"{key}: tải xong nhưng R2 không trả đúng kích thước hoặc sha256")
        index[lesson] = entry_for(path, key, sha)
        r2.write_index(vdir, {**old, **index})     # ghi sau từng file: dừng giữa chừng vẫn giữ phần đã tải
    if apply:
        dropped = sorted(set(old) - set(index))
        for lesson in dropped:
            log(f"  bỏ khỏi chỉ mục {lesson} (không còn mp4 trên máy; object trên R2 vẫn giữ)")
        if index or old:
            r2.write_index(vdir, index)
    return todo, todo_bytes, same


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Tải video bài học lên Cloudflare R2 (mặc định chỉ liệt kê)")
    p.add_argument("--slides-dir", default=str(ROOT / "data" / "course"))
    p.add_argument("--course", choices=sorted(COURSE_DIRS), action="append",
                   help="chỉ khóa này (lặp lại được); mặc định cả ba khóa")
    p.add_argument("--prefix", default=os.environ.get("WYCKOFF_R2_PREFIX", "course"),
                   help="thư mục gốc trên bucket (mặc định course)")
    p.add_argument("--apply", action="store_true", help="tải thật; không có thì chỉ liệt kê")
    args = p.parse_args()

    from wyckoff.web.store import Settings
    cfg = Settings().r2()
    if cfg is None:
        if args.apply:
            print("Thiếu cấu hình R2 (WYCKOFF_R2_ACCOUNT_ID, WYCKOFF_R2_BUCKET, WYCKOFF_R2_ACCESS_KEY_ID, "
                  "WYCKOFF_R2_SECRET_ACCESS_KEY trong .env).", file=sys.stderr)
            return 1
        print("Chưa có khóa R2: chỉ so với chỉ mục r2.json trên máy, không hỏi R2.")
    else:
        print(f"Bucket {cfg.bucket}, prefix {args.prefix or '(trống)'}{'' if args.apply else ', chỉ liệt kê'}")

    slides = Path(args.slides_dir)
    total = total_bytes = total_same = 0
    try:
        for course in args.course or list(COURSE_DIRS):
            vdir = video_dir(slides, course)
            files = lesson_files(vdir)
            print(f"{course}: {len(files)} video trong {vdir}")
            todo, nbytes, same = plan_course(vdir, course, args.prefix, cfg, apply=args.apply)
            total, total_bytes, total_same = total + todo, total_bytes + nbytes, total_same + same
    except r2.R2Error as e:
        print(f"Lỗi R2: {e}", file=sys.stderr)
        return 1
    verb = "Đã tải" if args.apply else "Sẽ tải"
    print(f"{verb} {total} file, {total_bytes / 1_048_576:.1f} MB; {total_same} file đã có trên R2, bỏ qua.")
    if not args.apply and total:
        print("Chạy lại với --apply để tải thật.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
