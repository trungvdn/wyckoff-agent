import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SIGNUP_HREF } from "@/lib/market";

/** Thẻ chia sẻ đã thu hồi hoặc link sai (#86). */
export default function ShareNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-16">
      <Card className="w-full max-w-[520px] items-center gap-3 py-12 text-center">
        <h1 className="m-0 text-lg font-semibold">Thẻ không còn</h1>
        <p className="m-0 text-fg-2">Người tạo đã thu hồi thẻ này hoặc link không đúng.</p>
        <Link href={SIGNUP_HREF} className="mt-2 flex h-11 items-center rounded-lg bg-pos px-[18px] font-semibold text-on-pos hover:bg-pos-hover">
          Tham gia giải đấu đầu tư giả lập
        </Link>
      </Card>
    </main>
  );
}
