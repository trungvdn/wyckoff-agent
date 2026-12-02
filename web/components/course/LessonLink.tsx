"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { DASHBOARD_COURSE, useCourseLinks } from "@/lib/course";
import { lessonHref } from "@/lib/market";
import type { CourseLinks } from "@/lib/types";

/**
 * Nhãn trên dashboard (sự kiện, pha, loại cấu trúc) mở đúng bài học (#45). Chưa có bài tương ứng (máy chủ chưa có tài
 * liệu, nhãn như PS chưa có bài riêng) thì hiện như chữ thường.
 */
export function LessonLink({ group, label, children, className }: { group: keyof CourseLinks; label: string; children: ReactNode; className?: string }) {
  const ref = useCourseLinks()?.[group]?.[label];
  if (!ref) return <>{children}</>;
  return (
    <Link
      href={lessonHref(DASHBOARD_COURSE, ref.id)}
      title={`Bài học: ${ref.title}`}
      className={cx("underline decoration-dotted decoration-1 underline-offset-[3px] hover:decoration-solid", className)}
    >
      {children}
    </Link>
  );
}

/** Dòng "Bài học: <tên bài>" dưới một khối; không có bài thì không hiện gì. */
export function LessonHint({ group, label }: { group: keyof CourseLinks; label: string }) {
  const ref = useCourseLinks()?.[group]?.[label];
  if (!ref) return null;
  return (
    <p className="m-0 text-[13px] text-muted">
      Bài học:{" "}
      <Link href={lessonHref(DASHBOARD_COURSE, ref.id)} className="text-fg-2 underline decoration-dotted underline-offset-[3px] hover:text-fg hover:decoration-solid">
        {ref.title}
      </Link>
    </p>
  );
}
