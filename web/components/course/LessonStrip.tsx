"use client";

// Dải bài học: mỗi cột là một bài, cao theo thời lượng, như cột khối lượng dưới biểu đồ giá. Rê chuột hoặc dùng phím mũi
// tên để đọc tên bài, bấm hoặc Enter để mở. Trên màn cảm ứng, chạm và kéo chỉ chọn bài (cột hẹp hơn ngón tay), mở bằng
// link "Mở bài" ở dòng đọc.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { courseHref, lessonHref } from "@/lib/market";
import { lessonName } from "./courseState";

export interface StripLesson {
  id: string;
  number: string;
  title: string;
  chapter: number;
  minutes: number;
  quiz: number;
  video: boolean;
}

export interface StripCourse {
  id: string;
  title: string;
  lessons: StripLesson[];
  done: ReadonlySet<string>;
}

type Filter = "all" | "video" | "quiz" | "todo";
interface Item extends StripLesson { course: StripCourse; learned: boolean }

const FILTERS: { id: Filter; label: string; test: (x: Item) => boolean }[] = [
  { id: "all", label: "Tất cả", test: () => true },
  { id: "video", label: "Có video", test: (x) => x.video },
  { id: "quiz", label: "Có quiz", test: (x) => x.quiz > 0 },
  { id: "todo", label: "Chưa học", test: (x) => !x.learned },
];

/** Chiều cao cột theo phút đọc, chặn trên để bài dài nhất vừa khung. */
const barHeight = (minutes: number) => `${Math.min(100, 14 + minutes * 8)}%`;

/** Bài liền nhau cùng chương thành một nhóm cột. */
function byChapter(items: { item: Item; index: number }[]) {
  const out: { item: Item; index: number }[][] = [];
  for (const x of items) {
    const g = out.at(-1);
    if (g && g[0].item.chapter === x.item.chapter) g.push(x);
    else out.push([x]);
  }
  return out;
}

/** Bài đang chọn. Chiều cao cố định và chữ dài thì cắt: dải nằm ngay dưới, không được dịch khi rê chuột qua các bài. */
function Readout({ item, ready }: { item: Item; ready: boolean }) {
  return (
    <div className="flex h-20 items-start justify-between gap-4 text-sm leading-5 text-muted sm:h-11 sm:max-w-3xl sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="m-0 line-clamp-2 font-semibold text-fg sm:line-clamp-1">{lessonName(item)}</p>
        <p className="m-0 flex flex-col sm:flex-row sm:gap-3.5">
          <span className="truncate">{item.course.title}, chương {fmtInt(item.chapter)}</span>
          <span className="flex-none truncate">
            {fmtInt(item.minutes)} phút{item.video ? ", có video" : ""}{item.quiz ? `, quiz ${fmtInt(item.quiz)} câu` : ""}
            {ready && <span className={cx("ml-3.5", item.learned && "text-pos-hover")}>{item.learned ? "Đã học" : "Chưa học"}</span>}
          </span>
        </p>
      </div>
      <Link href={lessonHref(item.course.id, item.id)} className="inline-flex min-h-11 flex-none items-center gap-1 font-semibold text-pos-hover underline-offset-4 hover:underline">
        Mở bài<ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  );
}

function Key({ className, children }: { className: string; children: ReactNode }) {
  return <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cx("h-3 w-2 rounded-[1px]", className)} />{children}</li>;
}

/**
 * `nextKey`: bài học tiếp (`mã khóa/mã bài`), tô vàng. `heading`: tiêu đề bên trái bộ lọc; không có thì không hiện bộ lọc
 * (trang một khóa). `ready`: tiến độ đã tải xong; chưa xong thì mọi cột cùng màu, không coi như chưa học.
 */
export function LessonStrip({ courses, nextKey, ready, heading }: { courses: StripCourse[]; nextKey: string | null; ready: boolean; heading?: ReactNode }) {
  const router = useRouter();
  const [picked, setPicked] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const pointer = useRef("mouse");
  const items: Item[] = courses.flatMap((c) => c.lessons.map((x) => ({ ...x, course: c, learned: ready && c.done.has(x.id) })));
  const home = Math.max(0, items.findIndex((x) => `${x.course.id}/${x.id}` === nextKey));
  const at = picked ?? home;
  const current = items[at];
  if (!current) return null;
  const test = FILTERS.find((f) => f.id === filter)!.test;
  const indexed = items.map((item, index) => ({ item, index }));
  const open = (i: number) => router.push(lessonHref(items[i].course.id, items[i].id));

  /** Bài dưới con trỏ; đọc theo tọa độ vì khi kéo trên màn cảm ứng, sự kiện giữ ở cột chạm đầu tiên. */
  function hit(e: { clientX: number; clientY: number }) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-bar]");
    if (!el) return null;
    const i = Number(el.dataset.bar);
    if (i !== picked) setPicked(i);
    return i;
  }

  function onPointer(e: PointerEvent) {
    pointer.current = e.pointerType;
    hit(e);
  }

  function onKey(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    const to = step ? at + step : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : null;
    if (to !== null) {
      e.preventDefault();
      setPicked(Math.min(items.length - 1, Math.max(0, to)));
    } else if (e.key === "Enter") open(at);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {heading && (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          {heading}
          <div role="group" aria-label="Lọc bài trong dải" className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-line bg-sunken p-0.5 sm:flex sm:w-auto">
            {FILTERS.map((f) => {
              const pending = f.id === "todo" && !ready;
              return (
                <button key={f.id} type="button" disabled={pending} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
                  className={cx("min-h-11 cursor-pointer rounded-md px-3 text-sm whitespace-nowrap transition-colors disabled:cursor-default disabled:text-faint",
                    filter === f.id ? "bg-raised font-semibold text-fg" : "text-fg-2 hover:enabled:text-fg")}>
                  {f.label} {pending ? "—" : fmtInt(items.filter(f.test).length)}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <Readout item={current} ready={ready} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Dải bài học: phím mũi tên chọn bài, Enter mở bài"
        aria-valuemin={1}
        aria-valuemax={items.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${lessonName(current)}${ready ? (current.learned ? ", đã học" : ", chưa học") : ""}`}
        onKeyDown={onKey}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}
        onClick={(e) => {
          const i = hit(e);
          if (i !== null && pointer.current === "mouse") open(i);
        }}
        className="flex cursor-pointer touch-pan-y flex-col gap-4 rounded-md outline-offset-4 select-none sm:flex-row sm:items-end sm:gap-5"
      >
        {courses.map((c) => (
          <div key={c.id} className="flex min-w-0 flex-col gap-2" style={{ flex: `${c.lessons.length} 1 0%` }}>
            {courses.length > 1 && (
              <p className="m-0 flex justify-between gap-3 text-sm sm:hidden">
                <b className="font-semibold text-fg">{c.title}</b>
                <span className="text-muted">{ready ? `${fmtInt(c.lessons.filter((x) => c.done.has(x.id)).length)}/` : ""}{fmtInt(c.lessons.length)} bài</span>
              </p>
            )}
            <div className="flex items-end gap-[3px] sm:gap-1">
              {byChapter(indexed.filter((x) => x.item.course === c)).map((group, g) => (
                <div key={group[0].item.id} className="flex h-16 min-w-0 items-end border-b-2 border-line-strong sm:h-28" style={{ flex: `${group.length} 1 0%` }}>
                  <div className="flex size-full origin-bottom items-end motion-safe:animate-strip-grow" style={{ animationDelay: `${g * 35}ms` }}>
                    {group.map(({ item, index }) => (
                      // Cột bắt chuột cao hết khung; phần tô màu bên trong mới theo thời lượng
                      <span key={item.id} data-bar={index} className="flex h-full min-w-0 flex-1 items-end">
                        <span
                          className={cx("w-[84%] rounded-t-[1px] transition-opacity",
                            index === picked ? "bg-fg" : item.learned ? "bg-pos" : ready && index === home && nextKey ? "bg-event" : "bg-strip-todo",
                            index !== picked && !test(item) && "opacity-20")}
                          style={{ height: barHeight(item.minutes) }}
                        />
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {courses.length > 1 && (
        <ul className="m-0 hidden list-none gap-5 p-0 text-[13px] leading-snug sm:flex">
          {courses.map((c) => (
            <li key={c.id} className="min-w-0" style={{ flex: `${c.lessons.length} 1 0%` }}>
              <Link href={courseHref(c.id)} className="group block">
                <b className="block text-sm font-semibold text-fg group-hover:text-pos-hover">{c.title}</b>
                <span className="text-muted">{ready ? `${fmtInt(c.lessons.filter((x) => c.done.has(x.id)).length)}/` : ""}{fmtInt(c.lessons.length)} bài</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-muted">
        <Key className="bg-pos">Đã học</Key>
        <Key className="bg-event">Bài tiếp theo</Key>
        <Key className="bg-strip-todo">Chưa học</Key>
        <li>Cột càng cao, bài càng dài</li>
      </ul>
    </div>
  );
}
