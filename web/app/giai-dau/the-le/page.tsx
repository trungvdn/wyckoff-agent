import type { Metadata } from "next";
import Link from "next/link";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { Markdown } from "@/components/legal/Markdown";
import { Card } from "@/components/ui/Card";
import { ApiError, getContestRules } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { CONTESTS_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Thể lệ giải đấu" };

/** /giai-dau/the-le: thể lệ chung của giải tháng (config/legal/the-le-giai-dau.md, #86). */
export default async function ContestRulesPage() {
  const doc = await getContestRules().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (doc instanceof ApiError) return <ErrorPanel title="Không tải được thể lệ" message={doc.message} />;
  return (
    <main className="flex w-full max-w-[760px] flex-col gap-4">
      <nav aria-label="Đường dẫn" className="text-[13px]"><Link href={CONTESTS_HREF} className="text-muted hover:text-fg">← Giải đấu</Link></nav>
      <Card labelledBy="rules-title" className="gap-4 sm:p-7">
        <p role="note" className="m-0 rounded-lg border border-dashed border-event-dim bg-event-soft px-3.5 py-2.5 text-[13px] text-event">
          Bản nháp, chưa qua thẩm định pháp lý. Nội dung có thể thay đổi trước khi giải đầu tiên mở đăng ký.
        </p>
        <div>
          <h1 id="rules-title" className="m-0 text-xl font-semibold">{doc.title}</h1>
          <p className="m-0 mt-1 text-[13px] text-muted">Phiên bản {doc.version} · cập nhật {fmtDate(doc.updated)}</p>
        </div>
        <Markdown source={doc.body} />
      </Card>
    </main>
  );
}
