"use client";

// Dải chỉ số trên cùng (menu ngang kiểu IBKR, 05/12/2026): VNINDEX, VN30, VN100, UPCOMINDEX với điểm, thay đổi và %, bên
// phải là trạng thái phiên. Dùng chung API và bộ nhớ đệm với thẻ chỉ số của Bảng giá (`/api/market/indices-intraday`,
// lib/marketIntradayCache.ts) nên đổi trang không gọi lại ngay; yêu cầu gộp chung với trang VN-Index (`fetchMarketIndices`)
// nên hai nơi luôn cùng một bản số. Trong phiên tự tải lại 30 giây một lần. Chấm trạng thái chỉ xanh khi số liệu đang tươi
// (lib/marketSession.ts): nghỉ trưa vàng, trễ cam, mất kết nối đỏ. Không tải được (API lỗi, tài khoản chưa có quyền) thì
// giữ chỗ trống cùng chiều cao để thanh menu không nhảy.
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPct2, fmtPrice, fmtSignedDec2 } from "@/lib/format";
import { fetchMarketIndices, memoryMarketIndices, storedMarketIndices, subscribeMarketIndices } from "@/lib/marketIntradayCache";
import { FEED_DOT, FEED_LABEL, feedState } from "@/lib/marketSession";
import type { MarketIndices } from "@/lib/types";

const REFRESH_MS = 30_000;

const tone = (x: number | null) => (x == null ? "text-muted" : x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");
const arrow = (x: number | null) => (x == null || x === 0 ? "" : x > 0 ? "▲" : "▼");

export function MarketTicker() {
  const [data, setData] = useState<MarketIndices | null>(memoryMarketIndices);
  const [failed, setFailed] = useState(false);
  const live = data?.session_status === "live";
  useEffect(() => subscribeMarketIndices((d) => { setData(d); setFailed(false); }), []);
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetchMarketIndices().catch(() => {
        if (!alive) return;
        setFailed(true);
        // Lỗi mạng hoặc chưa có quyền: dùng bản đã lưu của hôm nay (sau khi tải lại trang) nếu có
        const stored = storedMarketIndices();
        if (stored) setData((d) => d ?? stored);
      });
    };
    load();
    if (!live) return () => { alive = false; };
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [live]);
  const state = feedState(data, failed);

  return (
    <div data-ticker="" className="h-10 border-b border-line bg-sunken">
      <div className="flex h-full items-center gap-8 overflow-x-auto px-4 text-[13px] whitespace-nowrap no-scrollbar sm:px-6">
        {data?.indices.map((c) => (
          <span key={c.id} className="flex shrink-0 items-baseline gap-2 tabular-nums">
            <span className="font-medium text-fg-2">{c.id}</span>
            <span className="font-medium text-fg">{fmtPrice(c.current_index)}</span>
            <span className={cx("flex items-baseline gap-1", tone(c.change))}>
              <span aria-hidden="true" className="text-[10px]">{arrow(c.change)}</span>
              {fmtSignedDec2(c.change)}
              <span>({fmtPct2(c.change_pct)})</span>
            </span>
          </span>
        ))}
        {data && (
          <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-4 text-muted">
            <span aria-hidden="true" className={cx("size-1.5 rounded-full", FEED_DOT[state])} />
            {FEED_LABEL[state]}
          </span>
        )}
      </div>
    </div>
  );
}
