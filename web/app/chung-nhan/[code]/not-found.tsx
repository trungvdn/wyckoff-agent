import Link from "next/link";
import { Card } from "@/components/ui/Card";

/** Mã chứng nhận không có trong hệ thống (#104): gõ sai mã hoặc chứng nhận không do Paper2Pro cấp. */
export default function CertNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:py-16">
      <Card className="w-full max-w-[520px] items-center gap-3 py-12 text-center">
        <h1 className="m-0 text-lg font-semibold">Không tìm thấy chứng nhận</h1>
        <p className="m-0 text-fg-2">Mã chứng nhận không đúng hoặc không do Paper2Pro Academy cấp. Kiểm tra lại mã dạng MMA-2026-00001 trên tấm bằng.</p>
        <Link href="/" className="mt-2 flex h-11 items-center rounded-lg bg-pos px-[18px] font-semibold text-on-pos hover:bg-pos-hover">
          Về trang chủ Paper2Pro
        </Link>
      </Card>
    </main>
  );
}
