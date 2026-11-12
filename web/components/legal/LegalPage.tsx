import Link from "next/link";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { Card } from "@/components/ui/Card";
import { ApiError, getLegalDoc } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { LEGAL_PAGES, TODAY_HREF, type LegalSlug } from "@/lib/market";
import { Markdown } from "./Markdown";

/** Trang văn bản pháp lý (#40): không có menu trái, xem được khi chưa đăng nhập. */
export async function LegalPage({ slug }: { slug: LegalSlug }) {
  const doc = await getLegalDoc(slug).catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (doc instanceof ApiError) return <ErrorPanel title="Không tải được văn bản" message={doc.message} />;
  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-col gap-4 py-4 sm:py-8">
      <nav aria-label="Văn bản pháp lý" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <Link href={TODAY_HREF} className="font-semibold text-pos hover:text-pos-hover">← Wyckoff Agent</Link>
        {LEGAL_PAGES.map((p) => (
          <Link key={p.slug} href={p.href} aria-current={p.slug === slug ? "page" : undefined}
            className={p.slug === slug ? "font-semibold text-fg" : "text-muted hover:text-fg"}>
            {p.label}
          </Link>
        ))}
      </nav>
      <Card labelledBy="legal-title" className="gap-4 sm:p-7">
        {doc.draft && (
          <p role="note" className="m-0 rounded-lg border border-dashed border-event-dim bg-event-soft px-3.5 py-2.5 text-[13px] text-event">
            Bản nháp, chưa qua thẩm định pháp lý. Nội dung có thể thay đổi trước khi dịch vụ mở cho người dùng.
          </p>
        )}
        {doc.missing_contact && (
          <p role="note" className="m-0 text-[13px] text-event">
            Chưa điền tên đơn vị vận hành và email liên hệ (WYCKOFF_LEGAL_OPERATOR, WYCKOFF_LEGAL_CONTACT).
          </p>
        )}
        <div>
          <h1 id="legal-title" className="m-0 text-xl font-semibold">{doc.title}</h1>
          <p className="m-0 mt-1 text-[13px] text-muted">Phiên bản {doc.version} · cập nhật {fmtDate(doc.updated)}</p>
        </div>
        <Markdown source={doc.markdown} />
      </Card>
    </main>
  );
}
