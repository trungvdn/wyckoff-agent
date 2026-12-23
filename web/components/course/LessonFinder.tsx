"use client";

// Ô tìm bài ở /khoa-hoc: gõ không dấu cũng được, khớp đầu từ trong tên bài, số bài và tên chương ("spring", "pe", "lenh ato", "2.4").
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { lessonHref } from "@/lib/market";
import type { CourseSummary, CourseSummaryLesson } from "@/lib/types";
import { lessonName } from "./courseState";

const MAX_HITS = 8;

/** Bỏ dấu, chữ thường, bỏ ký hiệu trong từ: "P/E" thành "pe", "T+2" thành "t2". */
const plain = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9.\s]/g, "").replace(/\s+/g, " ").trim();

/** Từ trong tên bài, từ ghép có cả bản dính và bản tách: "VN-Index" khớp "vnindex" lẫn "vn index". */
const wordsOf = (s: string) => `${plain(s)} ${plain(s.replace(/[/–-]/g, " "))}`.split(" ");

interface Hit { course: CourseSummary; lesson: CourseSummaryLesson }

function search(courses: CourseSummary[], query: string): Hit[] {
  const q = plain(query);
  if (!q) return [];
  const tokens = q.split(" ");
  const hits: (Hit & { rank: number })[] = [];
  for (const course of courses) {
    for (const lesson of course.lessons) {
      const title = plain(lesson.title);
      const words = [...wordsOf(lesson.title), lesson.number];
      const matches = (ws: string[]) => tokens.every((t) => ws.some((w) => w.startsWith(t)));
      // Khớp nhờ tên chương thì xếp sau mọi bài khớp tên: "bảng cân đối" ra các bài của chương đó
      const rank = title === q || lesson.number === q ? 0 : title.startsWith(q) ? 1 : matches(words) ? 2
        : matches([...words, ...wordsOf(lesson.chapter_title)]) ? 3 : null;
      if (rank !== null) hits.push({ course, lesson, rank });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, MAX_HITS); // sort giữ thứ tự lộ trình khi cùng hạng
}

export function LessonFinder({ courses }: { courses: CourseSummary[] }) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hits = search(courses, query);
  const show = open && query.trim() !== "";
  const total = courses.reduce((n, c) => n + c.lessons.length, 0);
  const go = (h: Hit) => router.push(lessonHref(h.course.id, h.lesson.id));

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (!hits.length) return;
      const to = (active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length;
      setActive(to);
      document.getElementById(`${id}-${to}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && show && hits[active] && !e.nativeEvent.isComposing) {
      e.preventDefault();
      go(hits[active]);
    }
  }

  return (
    <div className="relative w-full sm:max-w-md" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search size={18} aria-hidden="true" className="pointer-events-none absolute top-3 left-3.5 text-muted" />
      <input
        type="search"
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={show && hits[active] ? `${id}-${active}` : undefined}
        aria-label={`Tìm trong ${fmtInt(total)} bài học`}
        placeholder="Tìm bài: Spring, P/E, lệnh ATO"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        className="h-11 w-full rounded-lg border border-field-line bg-sunken pr-3 pl-10 text-base text-fg placeholder:text-muted"
      />
      <div hidden={!show} className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-96 overflow-auto rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl">
        <ul id={`${id}-list`} role="listbox" aria-label="Bài học khớp" className="m-0 list-none p-0">
          {show && hits.map((h, i) => (
            <li
              key={`${h.course.id}/${h.lesson.id}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => i !== active && setActive(i)}
              onMouseDown={(e) => e.preventDefault()} // giữ focus ở ô tìm để danh sách không đóng trước khi bấm
              onClick={() => go(h)}
              className={cx("cursor-pointer rounded-lg px-3 py-2", i === active && "bg-raised")}
            >
              <span className="block text-sm leading-snug font-medium text-fg">{lessonName(h.lesson)}</span>
              <span className="block text-[13px] text-muted">{h.course.title}, chương {fmtInt(h.lesson.chapter)}, {fmtInt(h.lesson.minutes)} phút</span>
            </li>
          ))}
        </ul>
        <p role="status" className={cx("m-0 text-sm text-muted", show && !hits.length ? "px-3 py-3" : "sr-only")}>
          {show ? (hits.length ? `${fmtInt(hits.length)} bài khớp` : "Không có bài nào khớp. Thử từ ngắn hơn, ví dụ “nến” hoặc “EPS”.") : ""}
        </p>
      </div>
    </div>
  );
}
