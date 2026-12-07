"use client";

// Công tắc chế độ học (Slide, Video, Bài đọc, Quiz, Thực hành): nền của mục đang chọn trượt theo bằng layoutId.
import { motion, MotionConfig } from "framer-motion";
import { BookOpen, CircleCheck, CirclePlay, ListChecks, Presentation, Target, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";

export type Mode = "slides" | "video" | "reading" | "quiz" | "practice";

const ICONS: Record<Mode, LucideIcon> = { slides: Presentation, video: CirclePlay, reading: BookOpen, quiz: ListChecks, practice: Target };
const LABELS: Record<Mode, string> = { slides: "Slide", video: "Video", reading: "Bài đọc", quiz: "Quiz", practice: "Thực hành" };

export interface ModeItem {
  id: Mode;
  /** Đã hoàn thành chế độ này: hiện dấu tích xanh */
  done?: boolean;
  /** Phụ chú cạnh tên, ví dụ điểm quiz cao nhất */
  note?: string;
  /** Tên đọc cho trình đọc màn hình khi cần nói thêm trạng thái */
  name?: string;
}

export function ModeSwitch({ items, value, onChange }: { items: ModeItem[]; value: Mode; onChange: (m: Mode) => void }) {
  return (
    <MotionConfig reducedMotion="user">
      <div role="tablist" aria-label="Cách xem" className="no-scrollbar flex w-full gap-1 overflow-x-auto rounded-xl border border-line bg-sunken p-1 sm:w-fit">
        {items.map((item) => {
          const on = item.id === value;
          const Icon = ICONS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={item.name}
              onClick={() => onChange(item.id)}
              className={cx(
                "relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors sm:flex-none sm:px-4",
                on ? "font-semibold text-on-pos" : "font-medium text-fg-2 hover:text-fg",
              )}
            >
              {on && <motion.span layoutId="lesson-mode" aria-hidden="true" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-lg bg-pos" />}
              <span className="relative flex items-center gap-1.5">
                <Icon size={16} aria-hidden="true" className="max-[419px]:hidden" />
                {LABELS[item.id]}
                {item.note && <span aria-hidden="true" className="font-mono text-xs tabular-nums max-sm:hidden">{item.note}</span>}
                {item.done && <CircleCheck size={14} aria-hidden="true" className={on ? "text-on-pos" : "text-pos"} />}
              </span>
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}
