"use client";

// Danh mục chương ở trang bài học: bài đang mở có vạch chỉ báo dọc; thu gọn được trên màn hình rộng (nhớ ở trình duyệt),
// màn hình hẹp thì là mục đóng mở phía trên nội dung.
import { Check, ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { lessonHref } from "@/lib/market";
import type { LessonRef } from "@/lib/types";

export interface SidebarPart {
  number: string;
  title: string;
  lessons: LessonRef[];
}

const KEY = "wyckoff.course.sidebar";
const listeners = new Set<() => void>();
let collapsedValue: boolean | null = null;

function readCollapsed(): boolean {
  if (collapsedValue === null) {
    try {
      collapsedValue = window.localStorage.getItem(KEY) === "1";
    } catch {
      collapsedValue = false;
    }
  }
  return collapsedValue;
}

function writeCollapsed(v: boolean) {
  collapsedValue = v;
  try {
    window.localStorage.setItem(KEY, v ? "1" : "0");
  } catch {
    // trình duyệt chặn lưu: chỉ nhớ trong phiên này
  }
  listeners.forEach((fn) => fn());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useSidebarCollapsed() {
  return [useSyncExternalStore(subscribe, readCollapsed, () => false), writeCollapsed] as const;
}

function LessonList({ courseId, parts, currentId, done }: { courseId: string; parts: SidebarPart[]; currentId: string; done: string[] }) {
  return (
    <>
      {parts.map((p) => (
        <div key={p.number}>
          {parts.length > 1 && (
            <p className="m-0 px-3 pt-3 pb-1 text-xs font-semibold text-muted">{p.number ? `Part ${p.number}${p.title ? `: ${p.title}` : ""}` : "Mở đầu"}</p>
          )}
          <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
            {p.lessons.map((x) => {
              const on = x.id === currentId;
              const learned = done.includes(x.id);
              return (
                <li key={x.id}>
                  <Link
                    href={lessonHref(courseId, x.id)}
                    aria-current={on ? "page" : undefined}
                    className={cx(
                      "relative flex min-h-11 items-center gap-2.5 rounded-lg py-2 pr-2 pl-4 text-[13px] leading-snug transition-colors",
                      on ? "bg-pos-soft font-semibold text-pos-hover" : "text-fg-2 hover:bg-raised hover:text-fg",
                    )}
                  >
                    {on && <span aria-hidden="true" className="absolute top-2 bottom-2 left-1 w-[3px] rounded-full bg-pos" />}
                    <span aria-hidden="true" className={cx("grid size-5 flex-none place-items-center rounded-full border", learned ? "border-pos bg-pos text-on-pos" : on ? "border-pos" : "border-line-strong")}>
                      {learned ? <Check size={12} strokeWidth={3} /> : on && <span className="size-1.5 rounded-full bg-pos" />}
                    </span>
                    <span className="min-w-0">
                      {x.number && <span className="mr-1.5 font-mono">{x.number}</span>}
                      {x.title}
                      {learned && <span className="sr-only"> (đã học)</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}

export function LessonSidebar({ courseId, chapterLabel, parts, currentId, done, ready, collapsed, onCollapse }: {
  courseId: string;
  chapterLabel: string;
  parts: SidebarPart[];
  currentId: string;
  done: string[];
  /** Tiến độ đã tải: chưa thì không hiện số bài đã học */
  ready: boolean;
  collapsed: boolean;
  onCollapse: (v: boolean) => void;
}) {
  const all = parts.flatMap((p) => p.lessons);
  const count = all.filter((x) => done.includes(x.id)).length;
  const list = <LessonList courseId={courseId} parts={parts} currentId={currentId} done={done} />;
  const toggleClass = "grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg";
  return (
    <>
      <details className="group rounded-xl border border-line bg-surface wide:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 truncate">Danh mục chương</span>
          <span className="flex-none text-xs font-normal text-muted">{ready ? `${count}/${all.length} bài` : `${all.length} bài`}</span>
          <ChevronDown size={16} aria-hidden="true" className="flex-none text-muted transition-transform group-open:rotate-180" />
        </summary>
        <nav aria-label="Các bài trong chương" className="max-h-80 overflow-y-auto border-t border-line p-2">{list}</nav>
      </details>

      <aside className="max-wide:hidden">
        <div className="sticky top-28 flex max-h-[calc(100dvh-12rem)] flex-col rounded-xl border border-line bg-surface">
          {collapsed ? (
            <button type="button" onClick={() => onCollapse(false)} aria-label="Mở danh mục chương" title="Mở danh mục chương" className={cx(toggleClass, "m-1")}>
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-line py-1 pr-1 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="m-0 line-clamp-2 text-[13px] leading-snug font-semibold text-fg" title={chapterLabel}>{chapterLabel}</p>
                  <p className="m-0 text-xs text-muted">{ready ? `${count}/${all.length} bài đã học` : `${all.length} bài`}</p>
                </div>
                <button type="button" onClick={() => onCollapse(true)} aria-label="Thu gọn danh mục chương" title="Thu gọn" className={toggleClass}>
                  <PanelLeftClose size={18} aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Các bài trong chương" className="min-h-0 overflow-y-auto p-2">{list}</nav>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
