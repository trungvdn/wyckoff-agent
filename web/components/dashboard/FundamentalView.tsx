"use client";

// Mục con Phân tích cơ bản của Phân tích cổ phiếu (/co-phieu/HPG/co-ban, docs/financials.md): tab Tổng quan (đầu trang, Bức
// tranh nhanh 12 tháng, Định giá, Giao dịch: FundamentalOverview) và bốn tab báo cáo tài chính vẽ thành hình (FinancialPanels). Tab đang mở ghi ở
// `?muc=` để mở thẳng một tab (dùng cho liên kết từ khóa học sau này). Mọi con số do API tính, giao diện chỉ định dạng.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BalancePanel, CashflowPanel, HealthPanel, IncomePanel } from "@/components/fundamental/FinancialPanels";
import { FundamentalOverview } from "@/components/fundamental/FundamentalOverview";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { getFinancials } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import type { FinancialMode, Financials } from "@/lib/types";

const TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "ket-qua-kinh-doanh", label: "Kết quả kinh doanh" },
  { key: "can-doi-ke-toan", label: "Cân đối kế toán" },
  { key: "luu-chuyen-tien-te", label: "Lưu chuyển tiền tệ" },
  { key: "suc-khoe", label: "Sức khỏe tài chính" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** Kết quả đã tải theo mã và chế độ: đổi qua lại không hỏi lại API trong phiên trang. */
const cache = new Map<string, Financials>();

function useFinancials(symbol: string, mode: FinancialMode, enabled: boolean) {
  const key = `${symbol}:${mode}`;
  const [state, setState] = useState<{ key: string; data: Financials | null; error: string | null }>(
    () => ({ key, data: cache.get(key) ?? null, error: null }));
  const [prevKey, setPrevKey] = useState(key);
  if (prevKey !== key) {
    setPrevKey(key);
    const hit = cache.get(key);
    if (hit) setState({ key, data: hit, error: null });   // không có thì giữ số cũ (làm mờ) tới khi số mới về
  }
  useEffect(() => {
    if (!enabled || cache.has(key)) return;
    const ctl = new AbortController();
    getFinancials(symbol, mode, ctl.signal)
      .then((d) => { cache.set(key, d); setState({ key, data: d, error: null }); })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setState({ key, data: null, error: e instanceof Error ? e.message : "Không tải được báo cáo tài chính." });
      });
    return () => ctl.abort();
  }, [key, symbol, mode, enabled]);
  return { ...state, stale: state.data != null && state.key !== key };
}

export function FundamentalView({ symbol }: { symbol: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("muc");
  const tab: TabKey = TABS.some((t) => t.key === raw) ? (raw as TabKey) : "tong-quan";
  const [mode, setMode] = useState<FinancialMode>("quarter");
  const { data, error, stale } = useFinancials(symbol, mode, true);

  const choose = (key: TabKey) => {
    const q = new URLSearchParams(params.toString());
    if (key === "tong-quan") q.delete("muc"); else q.set("muc", key);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  return (
    <>
      <SetStatus kind="ok" text={`Phân tích cơ bản ${symbol}`} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <UnderlineTabs
          label="Mục phân tích cơ bản"
          className="min-w-0 flex-1"
          tabsClassName="gap-4 overflow-x-auto [scrollbar-width:none] sm:gap-6"
          tabs={TABS.map((t) => ({ key: t.key, label: t.label, active: tab === t.key, id: `fin-tab-${t.key}`, controls: "fin-panel", onClick: () => choose(t.key) }))}
        />
        {tab !== "tong-quan" && (
          <div role="group" aria-label="Kỳ báo cáo" className="flex h-9 flex-none rounded-lg border border-line-strong p-0.5">
            {(["quarter", "year"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                className={cx("cursor-pointer rounded-md px-3 text-sm font-medium transition-colors",
                  mode === m ? "bg-pos text-on-pos" : "text-fg-2 hover:text-fg")}>
                {m === "quarter" ? "Theo quý" : "Theo năm"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div id="fin-panel" role="tabpanel" aria-labelledby={`fin-tab-${tab}`} className="flex flex-col gap-4">
        {tab === "tong-quan" ? (
          <FundamentalOverview symbol={symbol} financials={stale ? null : data} error={error} onOpen={choose} />
        ) : (
          <FinancialBody symbol={symbol} tab={tab} data={data} error={error} stale={stale} />
        )}
      </div>
    </>
  );
}

function FinancialBody({ symbol, tab, data, error, stale }: {
  symbol: string; tab: Exclude<TabKey, "tong-quan">; data: Financials | null; error: string | null; stale: boolean;
}) {
  if (error) return <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>;
  if (data == null) return <div aria-busy="true" className="h-96 animate-pulse rounded-xl bg-surface" />;
  if (!data.available) {
    return (
      <Card>
        <p className="m-0 text-sm text-fg-2">Chưa có báo cáo tài chính của {symbol} trên máy chủ. Số liệu được cập nhật định kỳ sau mùa báo cáo.</p>
      </Card>
    );
  }
  if (!data.supported) {
    return (
      <Card>
        <p className="m-0 text-sm text-fg-2">
          {symbol} lập báo cáo theo mẫu riêng của {data.template === "TCTD" ? "ngân hàng" : data.template === "CTCK" ? "công ty chứng khoán" : "doanh nghiệp bảo hiểm"}.
          Trang này hiện mới dựng hình cho doanh nghiệp thường; mẫu này sẽ được hỗ trợ sau.
        </p>
      </Card>
    );
  }
  const d = data as Required<Financials>;
  return (
    <div aria-busy={stale} className={cx("flex flex-col gap-4 pb-20 transition-opacity duration-150", stale && "opacity-60")}>
      {tab === "ket-qua-kinh-doanh" && <IncomePanel d={d} />}
      {tab === "can-doi-ke-toan" && <BalancePanel key={`${symbol}-${d.mode}`} d={d} />}
      {tab === "luu-chuyen-tien-te" && <CashflowPanel d={d} />}
      {tab === "suc-khoe" && <HealthPanel d={d} />}
      <p className="m-0 text-xs text-muted">
        Nguồn: báo cáo tài chính chuẩn hóa theo VAS (FHSC), cập nhật lúc {fmtDateTime(d.fetched_at)}. Số quý là số riêng của quý đó;
        &quot;12 tháng&quot; là tổng 4 quý gần nhất. Đối chiếu báo cáo gốc doanh nghiệp công bố trước khi dùng. Không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
