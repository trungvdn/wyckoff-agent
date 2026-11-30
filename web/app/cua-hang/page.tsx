import { ArrowLeft, Gem } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { JOURNEY_HREF } from "@/lib/market";

export const metadata: Metadata = { title: "Cửa hàng Ngọc" };

/** /cua-hang: cửa hàng Ngọc của Hành trình đầu tư (#95), chưa mở. Ngọc chỉ để hiển thị: đổi Ngọc lấy hạn dùng gói là
 *  việc riêng, phải đi qua `BillingStore.grant` và có thể lệ (docs/journey.md#nguyên-tắc). */
export default function GemShopPage() {
  return (
    <div className="flex justify-center">
      <section className="flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border border-white/10 bg-brand-bg p-8 text-center text-white shadow-2xl shadow-black/40">
        <span className="grid size-16 place-items-center rounded-2xl border border-journey-done/30 bg-journey-done/10 text-journey-done">
          <Gem aria-hidden="true" className="size-8" strokeWidth={1.6} />
        </span>
        <p className="m-0 rounded-full bg-journey-gold px-3 py-0.5 text-xs font-bold tracking-wide text-brand-on uppercase">Sắp ra mắt</p>
        <h1 className="m-0 text-2xl font-bold">Cửa hàng Ngọc</h1>
        <p className="m-0 text-sm leading-relaxed text-white/75">
          Ngọc bạn nhận được ở Hành trình đầu tư đang được giữ nguyên trong tài khoản. Cửa hàng để đổi Ngọc chưa mở;
          khi mở sẽ có thể lệ rõ ràng trước khi bạn đổi.
        </p>
        <Link href={JOURNEY_HREF}
          className="mt-2 flex h-11 items-center gap-2 rounded-xl bg-journey-done px-5 text-sm font-bold text-brand-on transition hover:brightness-110">
          <ArrowLeft aria-hidden="true" className="size-4" />Về Hành trình đầu tư
        </Link>
      </section>
    </div>
  );
}
