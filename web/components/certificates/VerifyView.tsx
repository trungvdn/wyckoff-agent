// Trang xác minh công khai của một chứng nhận (#104, /chung-nhan/<mã>): ai có mã hoặc quét QR trên tấm bằng đều mở được,
// không cần đăng nhập. Họ tên chỉ hiện khi người nhận tự bật; không có tài khoản, số dư hay danh mục.
import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import type { CertVerify } from "@/lib/types";
import { CertSeal, Sprout, tone } from "./parts";

export function VerifyView({ cert }: { cert: CertVerify }) {
  const t = tone(cert.level);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col justify-center gap-5 px-4 py-10">
      <div className="flex items-center gap-2 text-sm font-semibold"><Sprout className="size-5 text-cert-teal-fg" />Paper2Pro Academy</div>
      <article className={cx("relative flex flex-col gap-4 overflow-hidden rounded-2xl border bg-cert-navy p-6 sm:p-8", t.border, t.glow)}>
        <span className={cx("inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", t.soft, t.text)}>
          <BadgeCheck aria-hidden="true" className="size-4" />Chứng nhận hợp lệ
        </span>
        <div>
          <p className={cx("m-0 text-xs font-semibold tracking-[0.08em]", t.text)}>CẤP {cert.level} · {cert.en.toUpperCase()}</p>
          <h1 className="m-0 mt-1 font-cert-serif text-[28px] leading-tight font-bold text-cert-paper">{cert.name}</h1>
        </div>
        <dl className="m-0 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-cert-paper/60">Người nhận</dt><dd className="m-0 font-semibold text-cert-paper">{cert.holder ?? "Người nhận chọn ẩn họ tên"}</dd></div>
          <div><dt className="text-xs text-cert-paper/60">Mã chứng nhận</dt><dd className="m-0 font-semibold text-cert-paper tabular-nums">{cert.code}</dd></div>
          <div><dt className="text-xs text-cert-paper/60">Ngày cấp</dt><dd className="m-0 text-cert-paper tabular-nums">{fmtDate(cert.issued_at)}</dd></div>
          {cert.stats.map((s) => (
            <div key={s.label}><dt className="text-xs text-cert-paper/60">{s.label}</dt><dd className="m-0 text-cert-paper tabular-nums">{s.value}</dd></div>
          ))}
        </dl>
        <CertSeal year={cert.issued_at.slice(0, 4)} className={cx("absolute -right-4 -bottom-4 size-28 opacity-30", t.text)} />
      </article>
      <p className="m-0 text-xs leading-relaxed text-muted">
        Chứng nhận ghi nhận kết quả học và luyện tập trên tài khoản giả lập của Paper2Pro. Đây không phải chứng chỉ hành nghề do Ủy ban Chứng khoán Nhà nước cấp và không phải lời khuyên mua bán.
      </p>
      <Link href="/" className="text-sm text-pos hover:underline">Tìm hiểu Paper2Pro Academy →</Link>
    </main>
  );
}
