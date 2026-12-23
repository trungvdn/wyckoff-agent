// Đích sau hành trình: ba cấp Chứng nhận năng lực (#104) kèm số tiêu chí đã đạt. Server component, tải riêng trong Suspense.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ghostBtn, ProgressBar } from "@/components/course/parts";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getCertificates } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { CERT_HREF } from "@/lib/market";
import type { CertTier } from "@/lib/types";

/** Con dấu một cấp: số tam giác là số cấp; tô màu khi đã được cấp chứng nhận. */
function Seal({ level, earned }: { level: number; earned: boolean }) {
  return (
    <svg viewBox="0 0 52 52" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
      className={cx("size-13 flex-none", !earned ? "text-muted" : level === 3 ? "text-cert-gold-fg" : "text-cert-teal-fg")}>
      <circle cx="26" cy="26" r="24" />
      <circle cx="26" cy="26" r="19.5" strokeDasharray="1.5 3" />
      {Array.from({ length: level }, (_, i) => <path key={i} d={`M${22 - (level - 1) * 5 + i * 10} 31l4-9 4 9z`} fill="currentColor" />)}
    </svg>
  );
}

function tierNote(t: CertTier): string {
  const all = t.groups.flatMap((g) => g.criteria);
  if (t.certificate) return "Đã cấp";
  if (t.ready) return "Đủ tiêu chí, chờ thi";
  return `${fmtInt(all.filter((c) => c.done).length)}/${fmtInt(all.length)} tiêu chí`;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="chung-nhan-h" className="flex min-w-0 flex-col items-start">
      <h2 id="chung-nhan-h" className="m-0 text-2xl leading-tight font-semibold tracking-tight text-fg">Sau hành trình: chứng nhận năng lực</h2>
      <p className="mt-1 mb-0 max-w-[60ch] text-sm leading-relaxed text-muted">Có tiêu chí và bài thi riêng, bắt đầu lúc nào cũng được. Không phải chứng chỉ hành nghề chứng khoán.</p>
      {children}
      <Link href={CERT_HREF} className={cx(ghostBtn, "mt-4")}>Mở trang Chứng nhận<ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}

export async function CertificatePath() {
  const data = await getCertificates().catch((err: unknown) => {
    if (err instanceof ApiError) return null;
    throw err;
  });
  if (!data) return <Frame><p role="alert" className="mt-4 mb-0 text-sm text-fg-2">Chưa tải được tiêu chí chứng nhận. Mở trang Chứng nhận hoặc tải lại trang để thử lại.</p></Frame>;
  return (
    <Frame>
      <ul className="mt-4 mb-0 w-full list-none p-0">
        {data.tiers.map((t) => {
          const all = t.groups.flatMap((g) => g.criteria);
          return (
            <li key={t.level} className="flex items-center gap-4 border-t border-line py-4">
              <Seal level={t.level} earned={!!t.certificate} />
              <div className="min-w-0 flex-1">
                <h3 className="m-0 text-base leading-snug font-semibold text-fg">Cấp {fmtInt(t.level)}: {t.name}</h3>
                <div className="mt-2 flex items-center gap-3.5 text-[13px] text-fg-2 tabular-nums">
                  <ProgressBar value={t.certificate ? 1 : all.filter((c) => c.done).length} total={t.certificate ? 1 : all.length} className="h-1.5 flex-1" />
                  <span>{tierNote(t)}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

export function CertificatePathSkeleton() {
  return (
    <Frame>
      <div aria-hidden="true" className="mt-4 w-full">
        {[1, 2, 3].map((n) => (
          <div key={n} className="flex items-center gap-4 border-t border-line py-4">
            <Skeleton className="size-13 flex-none rounded-full" />
            <Skeleton className="h-[50px] flex-1" />
          </div>
        ))}
      </div>
    </Frame>
  );
}
