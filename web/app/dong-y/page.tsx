import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ErrorPanel } from "@/components/dashboard/ErrorPanel";
import { ConsentForm } from "@/components/legal/ConsentForm";
import { ApiError, getConsent } from "@/lib/api";
import { safeNext } from "@/lib/market";

export const metadata: Metadata = { title: "Đồng ý điều khoản" };

/** /dong-y: sau khi đăng nhập, đồng ý bản hiện hành của các văn bản (#40). Đã đồng ý thì chuyển tiếp ngay. */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next: raw } = await searchParams;
  const next = safeNext(typeof raw === "string" ? raw : null);
  const status = await getConsent().catch((err: unknown) => {
    if (err instanceof ApiError) return err;
    throw err;
  });
  if (status instanceof ApiError) return <ErrorPanel title="Không tải được điều khoản" message={status.message} />;
  if (!status.required || status.pending.length === 0) redirect(next);
  return <ConsentForm status={status} next={next} />;
}
