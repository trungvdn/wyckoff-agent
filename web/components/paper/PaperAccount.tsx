"use client";

// Ô chọn tài khoản của Đầu tư giả lập (#86, docs/contests.md#giao-diện): Tập luyện và các giải đang tham gia. Tài khoản
// đang xem nằm trên URL (`?tai-khoan=<mã giải>`) để link "Giao dịch trong giải" mở đúng tài khoản, tải lại vẫn giữ.
// Chưa tham gia giải nào thì không hiện gì.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getPaperAccounts } from "@/lib/api";
import { PAPER_ACCOUNT_PARAM, paperHref } from "@/lib/market";
import type { PaperAccountOption } from "@/lib/types";

/** Mã giải của tài khoản đang xem; null là tài khoản tập luyện. */
export function usePaperAccount(): string | null {
  return useSearchParams().get(PAPER_ACCOUNT_PARAM) || null;
}

export function PaperAccountPicker() {
  const account = usePaperAccount();
  const pathname = usePathname();
  const router = useRouter();
  const [options, setOptions] = useState<PaperAccountOption[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    getPaperAccounts(ctrl.signal).then((r) => setOptions(r.accounts)).catch(() => setOptions([]));
    return () => ctrl.abort();
  }, []);
  if (!options || (options.length === 0 && !account)) return null;
  const current = options.find((o) => o.code === account) ?? null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor="paper-account" className="text-sm text-muted">Tài khoản</label>
      <select
        id="paper-account"
        value={account ?? ""}
        onChange={(e) => router.push(paperHref(pathname, e.target.value || null))}
        className="h-11 min-w-[220px] rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg"
      >
        <option value="">Tập luyện</option>
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </select>
      {current && (
        <span className={cx("rounded-md px-2 py-1 text-xs font-medium", current.closed ? "bg-raised text-muted" : "bg-pos-soft text-pos-hover")}>
          {current.closed ? "Giải đã kết thúc · chỉ xem" : "Trong giải · không đặt lại vốn"}
        </span>
      )}
    </div>
  );
}
