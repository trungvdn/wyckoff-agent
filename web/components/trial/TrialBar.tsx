import { ChartLine, Gamepad2, GraduationCap } from "lucide-react";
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

/** Phần mở thêm sau khi đăng ký: trang Đầu tư giả lập là mục duy nhất người chơi thử mở được. */
const UNLOCKS = [
  { icon: GraduationCap, verb: "Học", text: "khóa học đầu tư" },
  { icon: Gamepad2, verb: "Chơi", text: "thử thách, giải đấu" },
  { icon: ChartLine, verb: "Theo dõi", text: "thị trường, vĩ mô" },
];

/** Hàng đầu trang Đầu tư giả lập khi đang chơi thử (#88): lời chào và hạn giữ dữ liệu, các mục mở thêm khi đăng ký,
 *  nút Đăng ký miễn phí. Dưới 1280px thanh trên cùng đã có link Đăng nhập ở góc phải nên ở đây chỉ hiện khi màn rộng. */
export function TrialBar({ name }: { name: string }) {
  return (
    <section
      aria-label="Chơi thử"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-pos-dim bg-pos-soft px-4 py-3"
    >
      <div className="flex min-w-0 flex-col gap-2">
        <p className="m-0 text-sm leading-relaxed text-fg-2">
          <b className="font-semibold text-fg">Chào {name}!</b> Bạn đang chơi thử bằng tiền ảo, dữ liệu giữ tới{" "}
          <span className="tabular-nums">23:59</span> hôm nay. Đăng ký để giữ danh mục qua ngày mai và mở thêm:
        </p>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0 max-sm:grid max-sm:grid-cols-3">
          {UNLOCKS.map(({ icon: Icon, verb, text }) => (
            <li key={verb} className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-fg-2 max-sm:flex-col max-sm:justify-start max-sm:gap-1 max-sm:rounded-lg max-sm:px-1.5 max-sm:py-2 max-sm:text-center max-sm:text-xs max-sm:leading-snug">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-pos" />
              <span><b className="font-semibold text-fg max-sm:block">{verb}</b> {text}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-4 max-sm:w-full">
        <Link
          href={SIGNUP_HREF}
          className="inline-flex h-11 items-center justify-center rounded-lg bg-pos px-[18px] text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:bg-pos-hover max-sm:w-full"
        >
          Đăng ký miễn phí
        </Link>
        <Link href={LOGIN_HREF} className="text-[13px] font-semibold whitespace-nowrap text-pos underline-offset-2 hover:text-pos-hover hover:underline max-xl:hidden menu-top:hidden">
          Đăng nhập
        </Link>
      </div>
    </section>
  );
}
