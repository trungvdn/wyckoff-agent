"""Kịch bản lễ trao giải ở hội trường 3D (#86 bước 7d, docs/contests.md#hội-trường).

Kịch bản tất định, tính từ người thắng đã ghi và bảng phiên cuối, không dùng LLM; dài tối đa `MAX_S` giây:

1. Mở màn (`INTRO_S` giây): màn LED chạy chữ, người dẫn chào, nhạc nền.
2. Từng giải (`PRIZE_S` giây mỗi giải), giải Ổn định trước rồi tới hạng thấp, hạng 1 cuối: `ANNOUNCE_S` giây đầu người
   dẫn công bố (không nhạc), sau đó nhân vật người thắng lên sân khấu (vắng mặt vẫn lên), người trao giải đeo huy chương
   (hạng 1 nhận cúp) trong nhạc nhận giải.
3. Ba hạng đầu có thêm đoạn phát biểu (`SPEECH_S` giây, không nhạc): lời đã được admin duyệt, chưa có thì người dẫn nói
   câu chúc mừng.
4. Bảng chung cuộc (`BOARD_S` giây): top 10 trên màn LED. Tới đoạn này thì bảng xếp hạng được công bố.
5. Kết (`OUTRO_S` giây).

Giải nhiều tới mức vượt `MAX_S` thì các giải thấp gộp chung một đoạn danh sách.

Mỗi câu của người dẫn là `{t, text, voice, audio}`: `t` là giây trong đoạn, `audio` là khóa file thuyết minh nếu đã dựng
(`scripts/contest.py narrate`), không có thì giao diện chỉ hiện chữ.

Trình duyệt nhận các mốc (giây kể từ đầu kịch bản) và số giây đã chạy, tự tính đoạn hiện tại nên vào muộn hay tải lại
vẫn khớp với mọi người. Trong lúc lễ diễn ra, nội dung của đoạn chưa tới để trống (trừ đoạn sắp tới trong `LOOKAHEAD_S`
giây, để tải trước thuyết minh) để không lộ người thắng trước. Hết lễ thì trả đủ để xem lại.

Không có tài khoản đăng nhập, mã, lệnh hay tổng tài sản; người thắng được nhận ra bằng mã ghế (`seat_id`) để giao diện
biết họ có đang ngồi trong hội trường không.
"""

from __future__ import annotations

import hashlib
from datetime import datetime
from pathlib import Path
from typing import Any

from wyckoff.ceremonies import Ceremony, CeremonyStore, seat_id
from wyckoff.contest_awards import prize_labels
from wyckoff.contests import Award, Contest
from wyckoff.fmt import vn_num

INTRO_S = 40
PRIZE_S = 20
ANNOUNCE_S = 7          # phần công bố đầu mỗi giải (nhạc tắt)
SPEECH_S = 25
BOARD_S = 45
OUTRO_S = 20
MAX_S = 600
BOARD_TOP = 10
LOOKAHEAD_S = 8
PLAN_WORDS = {"year": "năm", "month": "tháng"}
SPEAKER_LABELS = ("Hạng 1", "Hạng 2", "Hạng 3")
MEDALS = {"Hạng 1": "cup", "Hạng 2": "silver", "Hạng 3": "bronze"}   # còn lại: "honor"
MEDAL_NAMES = {"cup": "Cúp vô địch", "silver": "Huy chương bạc", "bronze": "Huy chương đồng",
               "honor": "Huy chương vinh danh"}
VOICES = {"host": "vi-VN-HoaiMyNeural", "guest": "vi-VN-NamMinhNeural"}   # người dẫn, lời phát biểu


def medal_kind(label: str) -> str:
    return MEDALS.get(label, "honor")


def _pct(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, 2)}%"


def prize_order(awards: list[Award]) -> list[Award]:
    """Thứ tự công bố: giải Ổn định, rồi giải hạng từ thấp lên hạng 1."""
    stable = [a for a in awards if a.prize == "stable"]
    ranked = sorted((a for a in awards if a.prize == "rank"), key=lambda a: a.rank, reverse=True)
    return stable + ranked


def prize_text(a: Award) -> str:
    word = PLAN_WORDS.get(a.plan, a.plan)
    return "1 năm dùng gói năm" if a.plan == "year" and a.days == 365 else f"{a.days} ngày dùng gói {word}"


def _plan(awards: list[Award]) -> list[tuple[str, int, list[Award]]]:
    """Khung kịch bản (loại đoạn, số giây, người thắng của đoạn), chưa có nội dung."""
    order = prize_order(awards)
    labels = prize_labels(awards)
    speakers = sum(1 for a in order if labels.get(a.user_key) in SPEAKER_LABELS)
    room = max(1, (MAX_S - INTRO_S - BOARD_S - OUTRO_S - SPEECH_S * speakers) // PRIZE_S)
    group: list[Award] = []
    if len(order) > room:
        k = len(order) - room + 1
        group, order = order[:k], order[k:]
    out: list[tuple[str, int, list[Award]]] = [("intro", INTRO_S, [])]
    if group:
        out.append(("group", PRIZE_S, group))
    for a in order:
        out.append(("prize", PRIZE_S, [a]))
        if labels.get(a.user_key) in SPEAKER_LABELS:
            out.append(("speech", SPEECH_S, [a]))
    out += [("board", BOARD_S, []), ("outro", OUTRO_S, [])]
    return out


def duration_s(awards: list[Award]) -> int:
    """Độ dài kịch bản (giây) với các người thắng này; không quá `MAX_S`."""
    return sum(d for _, d, _ in _plan(awards))


def board_at(awards: list[Award]) -> int:
    """Giây bắt đầu đoạn bảng chung cuộc."""
    at = 0
    for kind, d, _ in _plan(awards):
        if kind == "board":
            return at
        at += d
    return at


def audio_key(voice: str, text: str) -> str:
    """Khóa file thuyết minh của một câu (giọng và chữ), dùng làm tên file."""
    return hashlib.sha256(f"{VOICES.get(voice, voice)}|{text}".encode()).hexdigest()[:16]


def _line(t: float, text: str, voice: str = "host") -> dict[str, Any]:
    return {"t": t, "text": text, "voice": voice}


def build_timeline(ct: Contest, cer: Ceremony, store: CeremonyStore) -> list[dict[str, Any]]:
    """Mọi đoạn của kịch bản, đủ nội dung (chưa ẩn), câu thuyết minh chưa gắn file."""
    contests = store.contests
    awards = [p.award for p in contests.prize_rows(ct.code)]
    labels = prize_labels(awards)
    final = contests.standings(ct.code, ct.end_day)
    users = [a.user_key for a in awards] + [s.user_key for s in final[:BOARD_TOP]]
    names, avatars = contests.displays(users), contests.avatars(users)
    gowns = contests.gowns(users)
    roi = {s.user_key: s.roi_pct for s in final}
    entrants = final[0].entrants if final else 0
    speeches = store.approved_speeches(ct.code)
    plan = _plan(awards)
    prizes = [a for kind, _, ws in plan if kind in ("prize", "group") for a in ws]

    def winner(a: Award) -> dict[str, Any]:
        label = labels.get(a.user_key, "Giải thưởng")
        return {"label": label, "medal": medal_kind(label), "nickname": names.get(a.user_key, "Nhà đầu tư"),
                "seat": seat_id(ct.id, a.user_key), "avatar": avatars.get(a.user_key), "gown": a.user_key in gowns, "roi_pct": roi.get(a.user_key),
                "prize": prize_text(a)}

    segs: list[dict[str, Any]] = []
    for kind, dur, ws in plan:
        if kind == "intro":
            data: dict[str, Any] = {
                "title": cer.title, "subtitle": cer.subtitle,
                "host": [_line(0, f"Chào mừng mọi người tới {cer.title.lower()} của {ct.name}!"),
                         _line(9, f"{entrants} nhà đầu tư đã thi đấu bằng tiền ảo suốt tháng. Đêm nay chúng ta vinh "
                                  f"danh {len(prizes)} người xuất sắc nhất."),
                         _line(22, "Hãy bấm Vỗ tay và gửi icon cảm xúc để cổ vũ nhé!"),
                         _line(32, "Phần trao giải xin được bắt đầu.")]}
        elif kind == "group":
            rows = [winner(a) for a in ws]
            data = {"rows": rows, "announce_s": ANNOUNCE_S,
                    "host": [_line(0, f"Xin chúc mừng {len(rows)} người nhận {rows[0]['label'].lower()} tới "
                                      f"{rows[-1]['label'].lower()}!")]}
        elif kind == "prize":
            a = ws[0]
            w = winner(a)
            top = w["medal"] == "cup"
            lead = ("Và giờ là giải cao nhất của đêm nay…" if top
                    else "Giải dành cho người giữ tài khoản ổn định nhất: lãi mà sụt giảm thấp nhất."
                    if a.prize == "stable" else f"Tiếp theo là {w['label'].lower()}.")
            data = {**w, "top": top, "announce_s": ANNOUNCE_S,
                    "host": [_line(0, lead),
                             _line(0, f"Xin chúc mừng {w['nickname']}! ROI {_pct(w['roi_pct'] or 0.0)}, phần thưởng "
                                      f"{w['prize']}.")]}
        elif kind == "speech":
            a = ws[0]
            w = winner(a)
            said = speeches.get(a.user_key)
            host = [_line(0, f"Xin mời {w['nickname']} chia sẻ cảm nhận.")]
            host.append(_line(3, said, "guest") if said
                        else _line(3, f"{w['nickname']} gửi lời cảm ơn tới mọi người đã cổ vũ suốt giải."))
            data = {"label": w["label"], "medal": w["medal"], "nickname": w["nickname"], "seat": w["seat"],
                    "avatar": w["avatar"], "gown": w["gown"], "text": said, "host": host}
        elif kind == "board":
            data = {"rows": [{"rank": s.rank, "nickname": names.get(s.user_key, "Nhà đầu tư"), "roi_pct": s.roi_pct}
                             for s in final[:BOARD_TOP]],
                    "entrants": entrants,
                    "host": [_line(0, "Và đây là bảng xếp hạng chung cuộc!"),
                             _line(20, "Bảng đầy đủ đã mở ở trang giải.")]}
        else:
            data = {"host": [_line(0, "Cảm ơn mọi người đã tham gia và cổ vũ."),
                             _line(6, "Hẹn gặp lại ở giải tháng sau!")]}
        segs.append({"kind": kind, "dur": dur, "data": data})
    at = 0
    for i, s in enumerate(segs):
        s["i"], s["at"] = i, at
        at += s["dur"]
    return segs


def narration_lines(segs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Mọi câu thuyết minh của kịch bản (để dựng file)."""
    return [ln for s in segs if s["data"] for ln in s["data"].get("host", [])]


def narrate(store: CeremonyStore, code: str, speaker_for: Any, *, force: bool = False,
            dry_run: bool = False) -> tuple[int, int]:
    """Dựng file thuyết minh cho mọi câu của kịch bản (đã có thì bỏ qua, trừ `force`). `speaker_for(voice)` trả đối
    tượng có `synthesize(text, out)` (giọng Azure hoặc edge-tts của `wyckoff/course_video.py`). Trả (đã dựng, đã có)."""
    ct = store.contests.require(code)
    cer = store.get(code)
    if cer is None:
        raise ValueError(f"Giải {code} chưa có lịch lễ.")
    folder = store.narration_dir(ct.code)
    made = kept = 0
    seen: set[str] = set()
    for ln in narration_lines(build_timeline(ct, cer, store)):
        key = audio_key(ln["voice"], ln["text"])
        if key in seen:
            continue
        seen.add(key)
        out = folder / f"{key}.mp3"
        if out.is_file() and not force:
            kept += 1
            continue
        made += 1
        if not dry_run:
            folder.mkdir(parents=True, exist_ok=True)
            speaker_for(ln["voice"]).synthesize(ln["text"], out)
    return made, kept


def _attach_audio(segs: list[dict[str, Any]], folder: Path) -> None:
    for ln in narration_lines(segs):
        key = audio_key(ln["voice"], ln["text"])
        ln["audio"] = key if (folder / f"{key}.mp3").is_file() else None


def show_view(store: CeremonyStore, code: str, now: datetime) -> dict[str, Any] | None:
    """Kịch bản cho trình duyệt: lễ đang diễn ra thì ẩn nội dung đoạn chưa tới; hết lễ thì đủ để xem lại; chưa diễn ra
    hoặc đã hủy thì None."""
    ct = store.contests.require(code)
    cer = store.get(code)
    if cer is None:
        return None
    status = cer.status(now)
    if status not in ("live", "ended"):
        return None
    segs = build_timeline(ct, cer, store)
    _attach_audio(segs, store.narration_dir(code))
    elapsed = cer.elapsed(now) if status == "live" else float(cer.duration_s)
    if status == "live":
        segs = [s if s["at"] <= elapsed + LOOKAHEAD_S else {**s, "data": None} for s in segs]
    return {"timeline": segs, "elapsed_s": round(elapsed, 2), "paused": bool(cer.paused_at) and status == "live",
            "duration_s": cer.duration_s, "replay": status == "ended",
            "music": {"bg": cer.music_bg, "award": cer.music_award}}
