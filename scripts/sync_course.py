"""Đẩy nội dung khóa học từ máy này lên server qua ssh (roadmap #57, docs/deploy.md mục Khóa học).

Tài liệu (`docs/wyckoff/chapter-*.md`) và slide, quiz, bài tập, video (`data/course/`) không commit, nên server
chỉ có chúng qua script này. Trên server, chúng nằm ở `<remote-dir>/docs` và `<remote-dir>/slides`; container
`api` mount `<remote-dir>` chỉ đọc. Khóa Nhập môn chứng khoán (`nhap-mon`): tài liệu `docs/intro/` (có trong repo
nhưng không có trong image) vào `<remote-dir>/intro`, slide, quiz `data/course/nhap-mon/` vào `<remote-dir>/slides/nhap-mon`.

    python scripts/sync_course.py --host azureuser@<ip-VM>              # mọi thứ, kể cả video
    python scripts/sync_course.py --host azureuser@<ip-VM> --no-video   # giữ video đang có trên server
    python scripts/sync_course.py --dry-run                             # chỉ liệt kê, không gửi

Server giải nén vào thư mục tạm rồi mới thay `docs/` và `slides/` bằng `mv`: trang không đọc phải dữ liệu đang
chép dở, và file đã xóa trên máy này cũng mất trên server. Chỉ gửi đúng các loại file khóa học dùng; file thử giọng
(`1-1.edge.mp4`), thư mục làm việc `video/.work` và file lạ khác ở lại máy này.
"""
from __future__ import annotations

import argparse
import re
import shlex
import subprocess
import sys
import tarfile
from dataclasses import dataclass
from pathlib import Path
from typing import IO

ROOT = Path(__file__).resolve().parents[1]

# Video, phụ đề và manifest của một bài: `<mã bài>.mp4|vtt|json`, mã bài như 1-1, 2-p1 (wyckoff/course_video.py)
VIDEO_FILE = re.compile(r"^\d+-[0-9a-z]+\.(mp4|vtt|json)$")
INTRO = "nhap-mon"    # mã khóa Nhập môn chứng khoán (wyckoff/course.py::COURSES), slide ở <slides>/nhap-mon
FUNDAMENTAL = "co-ban"    # mã khóa Phân tích cơ bản doanh nghiệp, quiz ở <slides>/co-ban


@dataclass(frozen=True)
class Item:
    source: Path
    arcname: str    # đường dẫn trong gói, bắt đầu bằng docs/ hoặc slides/


def _slides(slides_dir: Path, prefix: str, *, video: bool) -> list[Item]:
    """Slide, quiz (và video) của một khóa: `<prefix>/*.json`, `<prefix>/quiz/`, `<prefix>/video/`."""
    if not slides_dir.is_dir():
        return []
    items = [Item(p, f"{prefix}/{p.name}") for p in sorted(slides_dir.glob("*.json")) if p.is_file()]
    items += [Item(p, f"{prefix}/quiz/{p.name}") for p in sorted((slides_dir / "quiz").glob("*.json")) if p.is_file()]
    if video:
        items += [Item(p, f"{prefix}/video/{p.name}") for p in sorted((slides_dir / "video").glob("*"))
                  if p.is_file() and VIDEO_FILE.match(p.name)]
    return items


def collect(docs_dir: Path, slides_dir: Path, *, video: bool = True, intro_dir: Path | None = None,
            fundamental_dir: Path | None = None) -> list[Item]:
    """Các file sẽ gửi, theo đúng cách API đọc (wyckoff/course.py, wyckoff/course_video.py). Khóa Nhập môn
    (`nhap-mon`): tài liệu `intro_dir` vào `intro/`, slide, quiz ở `<slides_dir>/nhap-mon` vào `slides/nhap-mon/`."""
    items = [Item(p, f"docs/{p.name}") for p in sorted(docs_dir.glob("chapter-*.md")) if p.is_file()]
    items += _slides(slides_dir, "slides", video=video)
    if intro_dir is not None:
        items += [Item(p, f"intro/{p.name}") for p in sorted(intro_dir.glob("chapter-*.md")) if p.is_file()]
        items += _slides(slides_dir / INTRO, f"slides/{INTRO}", video=video)
    if fundamental_dir is not None:
        items += [Item(p, f"fundamental/{p.name}") for p in sorted(fundamental_dir.glob("chapter-*.md")) if p.is_file()]
        items += _slides(slides_dir / FUNDAMENTAL, f"slides/{FUNDAMENTAL}", video=video)
    return items


def write_archive(fileobj: IO[bytes], items: list[Item]) -> None:
    """Gói tar.gz có sẵn mục thư mục; quyền đọc cho mọi user để container (uid khác) đọc được."""
    dirs = {"docs", "slides"} | {str(Path(i.arcname).parent.as_posix()) for i in items}

    def clean(info: tarfile.TarInfo) -> tarfile.TarInfo:
        info.mode = 0o755 if info.isdir() else 0o644
        info.uid, info.gid, info.uname, info.gname = 0, 0, "", ""
        return info

    with tarfile.open(fileobj=fileobj, mode="w|gz") as tar:
        for d in sorted(dirs):
            info = tarfile.TarInfo(d)
            info.type = tarfile.DIRTYPE
            tar.addfile(clean(info))
        for item in items:
            tar.add(item.source, arcname=item.arcname, recursive=False, filter=clean)


def remote_script(remote_dir: str, *, keep_video: bool) -> str:
    """Lệnh shell chạy trên server: giải nén vào thư mục tạm cùng ổ đĩa rồi thay docs/, slides/ bằng mv."""
    target = shlex.quote(remote_dir)
    keep = "".join(f'if [ -d {v} ]; then rm -rf "$tmp/{v}"; mkdir -p "$tmp/{v}"; rmdir "$tmp/{v}"; '
                   f'cp -al {v} "$tmp/{v}"; fi; ' for v in ("slides/video", f"slides/{INTRO}/video", f"slides/{FUNDAMENTAL}/video")) if keep_video else ""
    return (f"set -e; mkdir -p {target}; cd {target}; "
            "tmp=$(mktemp -d .incoming.XXXXXX); trap 'rm -rf \"$tmp\"' EXIT; "
            'tar xzf - -C "$tmp"; '
            + keep +
            'for d in docs slides intro fundamental; do '
            'if [ -e "$tmp/$d" ]; then if [ -e "$d" ]; then mv "$d" "$tmp/$d.old"; fi; mv "$tmp/$d" "$d"; fi; '
            "done")


def upload(items: list[Item], host: str, remote_dir: str, *, keep_video: bool) -> None:
    proc = subprocess.Popen(["ssh", host, remote_script(remote_dir, keep_video=keep_video)], stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        write_archive(proc.stdin, items)
    finally:
        proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError(f"Đẩy khóa học lên {host} thất bại (ssh trả về {proc.returncode}). "
                           f"Nếu {remote_dir} do Docker tạo (chủ sở hữu root), xóa nó bằng sudo rồi chạy lại.")


def summary(items: list[Item]) -> list[str]:
    groups: dict[str, list[Item]] = {}
    for i in items:
        parts = i.arcname.split("/")
        key = "/".join(parts[:2]) if parts[0] == "slides" and len(parts) > 2 else parts[0]
        groups.setdefault(key, []).append(i)
    lines = []
    for key, group in sorted(groups.items()):
        size = sum(i.source.stat().st_size for i in group)
        lines.append(f"  {key + '/':<15} {len(group):>4} file  {size / 1_048_576:8.1f} MB")
    total = sum(i.source.stat().st_size for i in items)
    lines.append(f"  {'Tổng':<15} {len(items):>4} file  {total / 1_048_576:8.1f} MB")
    return lines


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Đẩy tài liệu, slide, quiz, bài tập và video khóa học lên server")
    p.add_argument("--host", help="user@server để đẩy qua ssh")
    p.add_argument("--remote-dir", default="/opt/wyckoff-agent/data/course")
    p.add_argument("--docs-dir", default=str(ROOT / "docs" / "wyckoff"))
    p.add_argument("--slides-dir", default=str(ROOT / "data" / "course"))
    p.add_argument("--intro-dir", default=str(ROOT / "docs" / "intro"),
                   help="tài liệu khóa Nhập môn chứng khoán (slide, quiz ở <slides-dir>/nhap-mon)")
    p.add_argument("--fundamental-dir", default=str(ROOT / "docs" / "fundamental"),
                   help="tài liệu khóa Phân tích cơ bản doanh nghiệp (quiz ở <slides-dir>/co-ban)")
    p.add_argument("--no-video", action="store_true", help="không gửi video, giữ video đang có trên server")
    p.add_argument("--dry-run", action="store_true", help="chỉ liệt kê, không gửi")
    args = p.parse_args()
    if not args.dry_run and not args.host:
        p.error("cần --host, hoặc dùng --dry-run")

    items = collect(Path(args.docs_dir), Path(args.slides_dir), video=not args.no_video, intro_dir=Path(args.intro_dir),
                    fundamental_dir=Path(args.fundamental_dir))
    if not any(i.arcname.startswith("docs/") for i in items):
        print(f"Không thấy chapter-*.md trong {args.docs_dir}: dừng để không xóa tài liệu trên server.", file=sys.stderr)
        return 1
    print("\n".join(summary(items)))
    if args.no_video:
        print("  (không gửi video, giữ video đang có trên server)")
    if args.dry_run:
        return 0
    upload(items, args.host, args.remote_dir, keep_video=args.no_video)
    print(f"Đã đẩy {len(items)} file lên {args.host}:{args.remote_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
