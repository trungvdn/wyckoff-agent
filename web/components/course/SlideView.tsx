import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import type { Slide } from "@/lib/types";
import { WyckoffSchematic } from "./WyckoffSchematic";

function Bullets({ items, ordered, cards }: { items: string[]; ordered?: boolean; cards?: boolean }) {
  const List = ordered ? "ol" : "ul";
  if (cards) {
    // Trang bài học: mỗi ý một thẻ nhỏ, điểm nhấn xanh ngọc (số thứ tự với danh sách có thứ tự)
    return (
      <List className="m-0 flex list-none flex-col gap-2 p-0 sm:gap-2.5">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-3 rounded-lg border border-line bg-sunken/70 px-3 py-2.5 text-[15px] leading-snug text-fg-2 sm:px-4 sm:py-3 sm:text-[17px]">
            <span aria-hidden="true" className={cx("mt-px flex size-6 flex-none items-center justify-center rounded-md bg-pos/10 font-mono text-xs font-semibold text-pos", !ordered && "text-[10px]")}>
              {ordered ? i + 1 : "●"}
            </span>
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </List>
    );
  }
  return (
    <List className="m-0 flex list-none flex-col gap-2.5 p-0 sm:gap-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-[15px] leading-snug text-fg-2 sm:text-lg">
          <span aria-hidden="true" className="mt-[0.5em] size-1.5 flex-none rounded-full bg-pos" />
          <span>{item}</span>
        </li>
      ))}
    </List>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-xl leading-tight font-semibold text-fg sm:text-[28px]">{children}</h2>;
}

function Column({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-sunken p-3 sm:p-4">
      <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{label}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item, i) => (
          <li key={i} className="text-sm leading-snug text-fg-2 sm:text-base">{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Phần trang trí slide bìa trên trang bài học; video bài giảng (SlideFrame) không truyền nên giữ như cũ. */
export interface SlideCover {
  /** "Chương 2 · Bài 2.1" */
  badge: string;
  /** Một dòng tóm tắt do server trích (`lesson_summary`); rỗng thì dùng chữ phụ của slide */
  summary: string;
  icon: LucideIcon;
}

/**
 * Nội dung một slide theo `kind` (wyckoff/course.py::KINDS). Khung 16:9 và điều hướng do LessonView lo.
 * `cover`, `cards` chỉ dùng ở trang bài học: bìa có badge, tóm tắt, icon mờ; ý chính dạng thẻ.
 */
export function SlideView({ slide, cover, cards }: { slide: Slide; cover?: SlideCover; cards?: boolean }) {
  switch (slide.kind) {
    case "title":
      if (cover) {
        const Icon = cover.icon;
        const sub = cover.summary || slide.text;
        return (
          <div className="relative flex flex-1 flex-col justify-center gap-4">
            <Icon aria-hidden="true" strokeWidth={1.25} className="pointer-events-none absolute right-0 bottom-0 size-32 text-pos opacity-10 sm:size-56" />
            <span className="relative w-fit rounded-full border border-pos/30 bg-pos/10 px-3 py-1 text-xs font-semibold tracking-[0.08em] text-pos uppercase">
              {cover.badge}
            </span>
            <h2 className="relative m-0 max-w-3xl text-2xl leading-tight font-bold text-fg sm:text-[40px]">{slide.title}</h2>
            {sub && <p className="relative m-0 max-w-2xl text-base leading-relaxed text-fg-2 sm:text-xl">{sub}</p>}
          </div>
        );
      }
      return (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h2 className="m-0 text-2xl leading-tight font-bold text-fg sm:text-[40px]">{slide.title}</h2>
          {slide.text && <p className="m-0 max-w-3xl text-base leading-relaxed text-fg-2 sm:text-xl">{slide.text}</p>}
        </div>
      );
    case "quote":
      return (
        <div className="flex flex-1 flex-col justify-center gap-4">
          {slide.title && <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{slide.title}</p>}
          <blockquote className="m-0 border-l-4 border-event pl-4 text-lg leading-relaxed font-medium text-fg sm:pl-6 sm:text-2xl">
            {slide.text}
          </blockquote>
        </div>
      );
    case "flow":
      return (
        <div className="flex flex-1 flex-col gap-5">
          <Title>{slide.title}</Title>
          <ol className="m-0 flex flex-1 list-none flex-col items-stretch justify-center gap-2 p-0 wide:flex-row wide:items-center">
            {slide.items.map((step, i) => (
              <li key={i} className="flex flex-col items-center gap-2 wide:flex-1 wide:flex-row">
                {i > 0 && <span aria-hidden="true" className="text-lg text-pos wide:hidden">↓</span>}
                {i > 0 && <span aria-hidden="true" className="text-lg text-pos max-wide:hidden">→</span>}
                <span className="w-full rounded-lg border border-line-strong bg-sunken px-3 py-2.5 text-center text-sm leading-snug text-fg sm:text-base wide:flex-1">
                  {step}
                </span>
              </li>
            ))}
          </ol>
        </div>
      );
    case "compare":
      return (
        <div className="flex flex-1 flex-col gap-5">
          <Title>{slide.title}</Title>
          <div className="grid flex-1 grid-cols-1 content-center gap-3 sm:grid-cols-2 sm:gap-4">
            <Column label={slide.left_label} items={slide.left} />
            <Column label={slide.right_label} items={slide.right} />
          </div>
        </div>
      );
    case "schematic":
      return (
        <div className="flex flex-1 flex-col gap-4">
          <Title>{slide.title}</Title>
          <div className="grid flex-1 grid-cols-1 items-center gap-4 wide:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] wide:gap-6">
            <Bullets items={slide.items} cards={cards} />
            {slide.diagram && <WyckoffSchematic diagram={slide.diagram} highlight={slide.highlight} />}
          </div>
        </div>
      );
    case "summary":
      return (
        <div className="flex flex-1 flex-col gap-5">
          <p className="m-0 text-xs font-semibold tracking-[0.08em] text-pos uppercase">Tổng kết</p>
          <Title>{slide.title}</Title>
          <div className="flex flex-1 flex-col justify-center"><Bullets items={slide.items} ordered cards={cards} /></div>
        </div>
      );
    default:
      return (
        <div className="flex flex-1 flex-col gap-5">
          <Title>{slide.title}</Title>
          <div className="flex flex-1 flex-col justify-center"><Bullets items={slide.items} cards={cards} /></div>
        </div>
      );
  }
}
