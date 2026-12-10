import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

// Khung giữ chỗ cùng bố cục với SecurityView: thẻ Bảo mật (dòng chữ bên trái, cột nút 220px bên phải) và thẻ Điều khoản.
// Không dùng khung của /tai-khoan để chuyển mục không nhảy bố cục.
function Row({ buttons = 1 }: { buttons?: number }) {
  return (
    <div className="grid items-start gap-3 border-t border-line pt-4 first:border-0 first:pt-0 sm:grid-cols-[minmax(0,1fr)_220px] sm:gap-6">
      <div className="flex flex-col gap-1.5"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-64 max-w-full" /></div>
      <div className="flex flex-col gap-2">{Array.from({ length: buttons }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>
    </div>
  );
}

export default function Loading() {
  return (
    <main aria-busy="true" className="flex flex-col gap-4 sm:gap-5">
      <Card className="gap-4">
        <Skeleton className="h-4 w-20" />
        <Row buttons={2} />
        <Row />
        <Row buttons={2} />
      </Card>
      <Card>
        <Skeleton className="h-4 w-40" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-5" />)}
      </Card>
    </main>
  );
}
