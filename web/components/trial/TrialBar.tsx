import Link from "next/link";
import { LOGIN_HREF, SIGNUP_HREF } from "@/lib/market";

/** Link nhỏ Đăng nhập, Đăng ký cho người chơi thử (#88): chữ đậm màu nhấn, không phải nút lớn. */
export function TrialAuthLinks({ className = "" }: { className?: string }) {
  const link = "font-semibold text-pos underline-offset-2 hover:text-pos-hover hover:underline";
  return (
    <span className={`flex items-center gap-2 text-[13px] whitespace-nowrap text-muted ${className}`}>
      <Link href={LOGIN_HREF} className={link}>Đăng nhập</Link>
      <span aria-hidden="true">·</span>
      <Link href={SIGNUP_HREF} className={link}>Đăng ký</Link>
    </span>
  );
}

/** Hàng đầu trang Đầu tư giả lập khi đang chơi thử (#88): lời chào, link Đăng ký miễn phí trong câu, link Đăng nhập và
 *  Đăng ký ở góc phải phía trên. Dưới 1280px menu trái thành thanh trên cùng đã có hai link này ở góc phải, nên ở đây chỉ
 *  hiện khi màn rộng. */
export function TrialBar({ name }: { name: string }) {
  return (
    <section
      aria-label="Chơi thử"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-pos-dim bg-pos-soft px-4 py-3"
    >
      <p className="m-0 min-w-0 text-sm leading-relaxed text-fg-2">
        <b className="font-semibold text-fg">Chào {name}!</b> Bạn đang chơi thử bằng tiền ảo, dữ liệu giữ tới 23:59 hôm nay.{" "}
        <Link href={SIGNUP_HREF} className="font-semibold text-pos underline underline-offset-2 hover:text-pos-hover">
          Đăng ký miễn phí
        </Link>{" "}
        để giữ danh mục qua ngày mai.
      </p>
      <TrialAuthLinks className="ml-auto max-xl:hidden menu-top:hidden" />
    </section>
  );
}
