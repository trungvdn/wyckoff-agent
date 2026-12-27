import { ChevronRight, Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { LeagueForm } from "@/components/leagues/LeagueForm";
import { cx } from "@/components/ui/Card";
import { ApiError, getLeague, getLeagues } from "@/lib/api";
import { CONTESTS_HREF, LEAGUES_HREF, NARROW_FRAME } from "@/lib/market";

export const metadata: Metadata = { title: "Tạo giải nhóm" };

const crumb = "inline-flex min-h-10 items-center font-medium transition-colors hover:text-pos focus-visible:outline-2 focus-visible:outline-pos";

type Props = { searchParams: Promise<{ tu?: string }> };

/** /giai-dau/nhom/tao: form tạo giải nhóm (#102); tạo xong hiện mã mời rồi vào sảnh chờ. `?tu=<mã giải đã kết thúc>`: mời lại
 *  nhóm cũ, điền sẵn luật (bước 5). */
export default async function NewLeaguePage({ searchParams }: Props) {
  const { tu } = await searchParams;
  const data = await getLeagues().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  // Giải cũ không còn hoặc chưa kết thúc thì bỏ qua, form trống như bình thường
  const old = tu ? await getLeague(tu).catch(() => null) : null;
  const from = old?.status === "ended" ? old : undefined;
  if (data instanceof ApiError) return <ErrorPanel title="Không tải được form tạo giải" message={data.message} />;
  return (
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      <header className="max-[860px]:mx-auto max-[860px]:w-full max-[860px]:max-w-[650px]">
        <nav aria-label="Đường dẫn" className="flex min-h-10 items-center gap-1.5 text-xs text-muted sm:gap-2 sm:text-[13px]">
          <Link href={CONTESTS_HREF} className={crumb}>Đấu trí bảng điện</Link><ChevronRight className="size-3.5" aria-hidden="true" />
          <Link href={LEAGUES_HREF} className={crumb}>Giải nhóm</Link><ChevronRight className="size-3.5" aria-hidden="true" />
          <span aria-current="page" className="text-fg-2">Tạo giải</span>
        </nav>
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 text-2xl leading-tight font-semibold tracking-tight text-fg min-[361px]:text-[27px] sm:text-[33px]">{from ? "Tạo giải mới với nhóm này" : "Tạo giải nhóm"}</h1>
          <a href="#the-moi" className="inline-flex min-h-11 flex-none items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-pos hover:text-pos-hover sm:text-[13px] min-[861px]:hidden"><Eye className="size-4" strokeWidth={1.8} aria-hidden="true" />Xem thẻ mời</a>
        </div>
        <p className="m-0 mt-1 text-[13px] text-muted sm:text-[15px]">Chọn lịch, đặt luật và mời bạn bè bằng mã riêng.</p>
      </header>
      <LeagueForm options={data.options} nickname={data.nickname} from={from} />
      <div className="flex min-h-11 items-center justify-between gap-4 text-xs text-muted"><p className="m-0">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p><Link href={LEAGUES_HREF} className={cx(crumb, "flex-none")}>Quay lại Giải nhóm</Link></div>
    </main>
  );
}
