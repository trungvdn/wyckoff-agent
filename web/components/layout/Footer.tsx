import Link from "next/link";
import { LEGAL_PAGES } from "@/lib/market";

export function Footer() {
  return (
    <footer className="m-0 mt-auto flex flex-col items-center gap-1.5 text-center text-[13px] text-muted">
      <span>Công cụ hỗ trợ phân tích, không phải lời khuyên đầu tư.</span>
      <nav aria-label="Văn bản pháp lý" className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {LEGAL_PAGES.map((p) => (
          <Link key={p.slug} href={p.href} className="text-faint underline-offset-2 hover:text-fg-2 hover:underline">
            {p.label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
