"use client";

import { useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { lessonVideoUrl } from "@/lib/api";
import { fmtClock } from "@/lib/format";
import type { CourseLesson, LessonVideo as Video } from "@/lib/types";

/**
 * Video bài giảng dựng từ slide và lời giảng (#37): phụ đề tiếng Việt bật sẵn, danh sách slide để nhảy tới.
 * Video theo cảnh (khóa Nhập môn) đã có phụ đề trong hình nên không có track phụ đề.
 * Xem hết video thì báo `onFinished` để ghi bài đã học.
 */
export function LessonVideo({ lesson, video, onFinished }: { lesson: CourseLesson; video: Video; onFinished: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);
  const courseId = lesson.course.id;
  // Video theo cảnh (khóa Nhập môn) liệt kê tên cảnh; video dựng từ slide liệt kê tên slide
  const items = video.scenes ?? lesson.slides.map((s, i) => s.title || `Slide ${i + 1}`);

  // Slide đang chiếu: slide cuối cùng có thời điểm bắt đầu không sau vị trí phát
  const onTime = () => {
    const t = ref.current?.currentTime ?? 0;
    let i = 0;
    while (i + 1 < video.slides.length && video.slides[i + 1] <= t) i++;
    if (i !== current) setCurrent(i);
  };

  const seek = (i: number) => {
    const el = ref.current;
    if (!el) return;
    el.currentTime = video.slides[i];
    setCurrent(i);
    void el.play().catch(() => {}); // trình duyệt chặn tự phát thì người dùng bấm phát
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <video
        ref={ref}
        controls
        preload="metadata"
        playsInline
        onTimeUpdate={onTime}
        onEnded={onFinished}
        className="aspect-video w-full rounded-lg border border-line bg-sunken"
      >
        <source src={lessonVideoUrl(courseId, lesson.id, "mp4")} type="video/mp4" />
        {/* Video theo cảnh (khóa Nhập môn) đã in phụ đề vào hình nên không gắn track, tránh hai dòng chữ chồng nhau */}
        {!video.scenes && (
          <track kind="captions" srcLang="vi" label="Tiếng Việt" src={lessonVideoUrl(courseId, lesson.id, "vtt")} default />
        )}
      </video>
      <p className="m-0 text-[13px] text-muted">
        Dài {fmtClock(video.duration)}.{" "}
        {video.scenes
          ? "Giọng đọc máy; ví dụ minh họa, không khuyến nghị mua bán."
          : "Giọng đọc máy từ lời giảng của slide; thuật ngữ tiếng Anh có thể đọc chưa chuẩn."}
      </p>
      <ol aria-label={video.scenes ? "Các phần trong video" : "Các slide trong video"} className="m-0 grid list-none grid-cols-1 gap-1 p-0 sm:grid-cols-2">
        {items.map((title, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => seek(i)}
              aria-current={i === current ? "true" : undefined}
              className={cx(
                "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] transition-colors",
                i === current ? "bg-pos-soft font-semibold text-pos-hover" : "text-fg-2 hover:bg-raised hover:text-fg",
              )}
            >
              <span className="w-10 flex-none font-mono text-xs text-muted tabular-nums">{fmtClock(video.slides[i])}</span>
              <span className="min-w-0 truncate">{title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
