import Link from "next/link";
import { SIGNUP_HREF } from "@/lib/market";

/** Hàng đầu trang Đầu tư giả lập khi đang chơi thử (#88): lời chào và nút Đăng ký ở góc phải phía trên.
 *  Dưới 1280px menu trái thành thanh trên cùng đã có nút Đăng ký ở góc phải, nên nút ở đây chỉ hiện khi màn rộng. */
export function TrialBar({ name }: { name: string }) {
  return (
    <section
      aria-label="Chơi thử"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-pos-dim bg-pos-soft px-4 py-3"
    >
      <p className="m-0 min-w-0 text-sm leading-relaxed text-fg-2">
        <b className="font-semibold text-fg">Chào {name}!</b> Bạn đang chơi thử bằng tiền ảo, dữ liệu giữ tới 23:59 hôm nay.
        Đăng ký miễn phí để giữ danh mục qua ngày mai.
      </p>
      <Link
        href={SIGNUP_HREF}
        className="ml-auto flex h-10 flex-none max-xl:hidden items-center rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover"
      >
        Đăng ký
      </Link>
    </section>
  );
}
