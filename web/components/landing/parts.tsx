// Mảnh dùng chung của trang giới thiệu: khung bề rộng, kiểu nút, tiêu đề mục, nhãn Vốn ảo / Theo dõi thực tế.
import { Eye, FlaskConical } from "lucide-react";

export const WRAP = "mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8";

/** Vòng focus bàn phím chung cho mọi phần tử bấm được. */
export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-path-4";

const BTN = `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-base font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-200 motion-safe:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
export const BTN_MAIN = `${BTN} bg-brand text-brand-on shadow-[0_10px_24px_-14px_var(--color-brand)] hover:bg-brand-light`;
export const BTN_LINE = `${BTN} border border-line-strong bg-surface text-fg hover:border-fg-2 hover:bg-sunken`;

/** Thẻ bề mặt: viền mảnh, bóng mềm. */
export const CARD = "p2p-card rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-20px_rgb(0_0_0/0.25)]";

export function SectionHead({ id, kicker, title, lead, align = "center" }: {
  id: string; kicker: string; title: string; lead?: string; align?: "center" | "left";
}) {
  return (
    <div className={`p2p-heading mb-12 max-w-[720px] ${align === "center" ? "mx-auto text-center" : ""}`}>
      <p className="p2p-kicker mb-3 text-sm font-bold tracking-[0.08em] text-path-4 uppercase">{kicker}</p>
      <h2 id={id} className="text-[clamp(28px,3.6vw,42px)] leading-[1.15] font-bold tracking-[-0.02em] text-balance text-fg">{title}</h2>
      {lead && <p className="mt-4 text-lg leading-relaxed text-pretty text-muted">{lead}</p>}
    </div>
  );
}

/** Nhãn môi trường: Vốn ảo (giả lập, không tiền thật) hay Theo dõi thực tế (danh mục thật của bạn, hệ thống không đặt lệnh). */
export function ModeBadge({ mode }: { mode: "paper" | "real" }) {
  return mode === "paper" ? (
    <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-attn-soft px-2 text-xs font-bold text-attn">
      <FlaskConical className="size-3.5" aria-hidden="true" strokeWidth={2.2} />Vốn ảo
    </span>
  ) : (
    <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-line-strong bg-sunken px-2 text-xs font-bold text-fg-2">
      <Eye className="size-3.5" aria-hidden="true" strokeWidth={2.2} />Theo dõi thực tế
    </span>
  );
}

/** Ghi chú nhỏ ở khung có số liệu không phải dữ liệu thật. */
export function DemoNote({ className = "" }: { className?: string }) {
  return <span className={`text-xs font-medium text-faint ${className}`}>Số liệu minh họa</span>;
}
