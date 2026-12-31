import Link from "next/link";
import { LEGAL_PAGES } from "@/lib/market";

/** Thanh chân trang mảnh tràn ngang như Client Portal IBKR (05/12/2026): tên bên trái, văn bản pháp lý ở giữa, lời miễn
 *  trừ bên phải; màn hẹp xếp dọc, canh trái, chừa bên phải cho Pip của nút Hỗ trợ nổi (SupportWidget). */
export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-sunken">
      <div className="app-frame flex flex-col items-start gap-1.5 px-4 py-2.5 max-md:pr-[calc(var(--spacing-support)+1.5rem)] text-left md:items-center text-xs text-muted sm:px-6 md:min-h-10 md:flex-row md:justify-between md:gap-4 md:py-0">
        <span className="font-semibold text-fg-2">Paper2Pro</span>
        <nav aria-label="Văn bản pháp lý" className="flex flex-wrap gap-x-3 gap-y-1">
          {LEGAL_PAGES.map((p, i) => (
            <span key={p.slug} className="flex items-center gap-x-3">
              {i > 0 && <span aria-hidden="true" className="text-line-strong max-md:hidden">|</span>}
              <Link href={p.href} className="text-faint underline-offset-2 hover:text-fg-2 hover:underline">{p.label}</Link>
            </span>
          ))}
        </nav>
        <span>Công cụ hỗ trợ phân tích, không phải lời khuyên đầu tư.</span>
      </div>
    </footer>
  );
}
