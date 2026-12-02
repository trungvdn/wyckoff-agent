"use client";

// Nút "Xem trên mã thật" ở bài khóa Cơ bản (#100 giai đoạn 2, docs/financials.md#nối-với-khóa-học): mở trang Phân tích cơ
// bản đúng tab, cuộn tới hình của bài. Mã mặc định là mã người dùng xem gần nhất ở trang đó, sau là mã ví dụ server trả
// (đã có báo cáo, xếp ABC); chỉ là ví dụ để đọc số, không phải khuyến nghị.
import { LineChart } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Card } from "@/components/ui/Card";
import { lastFundamentalSymbol } from "@/lib/course";
import { practiceHref } from "@/lib/market";
import type { LessonPractice } from "@/lib/types";

const noop = () => () => {};

export function PracticeCard({ lessonId, practice }: { lessonId: string; practice: LessonPractice }) {
  // Đọc localStorage sau khi gắn vào trang: bản dựng ở server luôn là mã ví dụ, tránh lệch khi hydrate
  const last = useSyncExternalStore(noop, lastFundamentalSymbol, () => null);
  const symbols = [...new Set([last, ...practice.symbols].filter((x): x is string => Boolean(x)))];
  const [main, ...others] = symbols;
  if (!main) return null;
  const href = (s: string) => practiceHref(s, practice.tab, practice.chart, lessonId);
  return (
    <Card labelledBy="practice-title" className="gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="practice-title" className="m-0 flex items-center gap-2 text-base font-semibold text-fg">
          <LineChart aria-hidden="true" className="size-4 text-pos" />Thực hành trên mã thật
        </h2>
        <p className="m-0 text-sm text-fg-2">
          Mở đúng hình của bài này trên trang Phân tích cơ bản, vẽ từ báo cáo tài chính doanh nghiệp đã công bố.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={href(main)}
          className="inline-flex min-h-11 items-center rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
          Xem trên mã thật: {main} →
        </Link>
        {others.length > 0 && <span className="text-xs text-muted">hoặc</span>}
        {others.map((s) => (
          <Link key={s} href={href(s)}
            className="inline-flex min-h-11 items-center rounded-lg border border-line-strong px-3 font-mono text-sm font-semibold text-fg transition-colors hover:border-muted">
            {s}
          </Link>
        ))}
      </div>
      <p className="m-0 text-xs text-muted">
        {!last
          ? "Các mã là ví dụ xếp theo ABC để đọc số liệu, không phải khuyến nghị mua bán."
          : others.length
            ? `${last} là mã bạn xem gần nhất ở trang Phân tích cơ bản; các mã còn lại là ví dụ xếp theo ABC để đọc số liệu, không phải khuyến nghị mua bán.`
            : `${last} là mã bạn xem gần nhất ở trang Phân tích cơ bản. Chỉ để đọc số liệu, không phải khuyến nghị mua bán.`}
      </p>
    </Card>
  );
}
