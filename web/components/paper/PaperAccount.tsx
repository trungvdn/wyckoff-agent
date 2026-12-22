"use client";

// Ô chọn tài khoản của Đầu tư giả lập (#86, docs/contests.md#giao-diện): Tập luyện và các giải đang tham gia. Tài khoản
// đang xem nằm trên URL (`?tai-khoan=<mã giải>`) để link "Giao dịch trong giải" mở đúng tài khoản, tải lại vẫn giữ.
// Chưa tham gia giải nào thì không hiện gì.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { sharedPaperAccounts } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { isPaperPage, PAPER_ACCOUNT_PARAM, paperHref } from "@/lib/market";
import type { PaperAccountOption } from "@/lib/types";

/** Mã giải của tài khoản đang xem; null là tài khoản tập luyện. */
export function usePaperAccount(): string | null {
  return useSearchParams().get(PAPER_ACCOUNT_PARAM) || null;
}

/** Đổi tài khoản đang xem: ở Đầu tư giả lập chỉ thay `?tai-khoan=` (history.pushState), các tab tự tải theo tài khoản. */
export function usePickPaperAccount(): (code: string | null) => void {
  const pathname = usePathname();
  const router = useRouter();
  return (code) => {
    const href = paperHref(pathname, code);
    // Ba tab cùng sống trong PaperTabShell và tự tải theo `?tai-khoan=`: chỉ đổi URL tại chỗ
    if (isPaperPage(pathname)) window.history.pushState(null, "", href);
    else router.push(href);
  };
}

/** Nhãn trạng thái của tài khoản giải: đã kết thúc (xám), chưa tới ngày thi đấu (vàng cam), đang diễn ra (xanh). */
export function contestBadge(o: PaperAccountOption): { text: string; cls: string } {
  if (o.closed) return { text: "Giải đã kết thúc · chỉ xem", cls: "bg-raised text-muted" };
  if (o.status === "upcoming") return { text: `Sắp diễn ra · Mở từ ${fmtDate(o.start_day)}`, cls: "bg-ref/15 text-ref" };
  return { text: "Trong giải · không đặt lại vốn", cls: "bg-pos-soft text-pos-hover" };
}

/**
 * Ô chọn tài khoản ở hàng đầu trang (PaperHeader). Ô chọn luôn ở mép phải; bên trái nó là `action` (nút Đặt lại vốn của
 * tài khoản tập luyện) hoặc nhãn trạng thái giải, nên đổi qua lại hai thứ đó không làm ô chọn nhảy chỗ. Chưa tham gia
 * giải thì chỉ còn `action`.
 * Ở tab Đặt lệnh đổi tài khoản chỉ thay `?tai-khoan=` trên URL (history.pushState, không tải lại trang server): trang tự
 * tải tài khoản mới, giữ biểu đồ và số liệu cũ tới khi có số mới. Tab khác tải lại trang như trước.
 */
export function PaperAccountPicker({ action }: { action?: ReactNode }) {
  const account = usePaperAccount();
  const pick = usePickPaperAccount();
  const [options, setOptions] = useState<PaperAccountOption[] | null>(null);
  useEffect(() => {
    let alive = true;
    sharedPaperAccounts().then((r) => { if (alive) setOptions(r.accounts); }).catch(() => { if (alive) setOptions([]); });
    return () => { alive = false; };
  }, []);
  if (!options || (options.length === 0 && !account)) return action ? <>{action}</> : null;
  const current = options.find((o) => o.code === account) ?? null;
  const badge = current ? contestBadge(current) : null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 max-sm:contents">
      {badge ? (
        <span className={cx("rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap max-sm:order-last", badge.cls)}>{badge.text}</span>
      ) : action}
      <span className="flex items-center gap-2">
        <label htmlFor="paper-account" className="text-sm text-muted max-sm:sr-only">Tài khoản</label>
        {/* Tài khoản Tập luyện (tiền ảo): ô chọn tô vàng (token ref), thay nhãn rời */}
        <span className="inline-flex">
          <select
            id="paper-account"
            value={account ?? ""}
            onChange={(e) => pick(e.target.value || null)}
            className={cx("h-9 w-[200px] rounded-lg border text-sm", current
              ? "border-line-strong bg-surface px-3 text-fg"
              : "border-ref/30 bg-ref/10 px-3 font-semibold text-ref")}
          >
            <option value="">Tập luyện</option>
            {options.map((o) => <option key={o.code} value={o.code}>{o.kind === "league" ? `Nhóm · ${o.name}` : o.name}</option>)}
          </select>
        </span>
      </span>
    </div>
  );
}
