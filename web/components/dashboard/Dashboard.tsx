"use client";

import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { readyText } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { AnalysisTabs } from "./AnalysisTabs";
import { AskAgent } from "./AskAgent";
import { Banner } from "./Banner";
import { WS_CHART, WS_FOOT, WS_HEAD } from "@/lib/workspaceGrid";
import { WorkspaceSide } from "./ChartFocus";
import { DiagnosisPanel } from "./DiagnosisPanel";
import { EventLog } from "./EventLog";
import { ForeignPanel } from "./ForeignPanel";
import { ExplanationProvider } from "./ExplanationContext";
import { LearnModeProvider } from "./LearnMode";
import { PriceChart } from "./PriceChart";
import { ScenarioBoard } from "./ScenarioBoard";
import { IntelligencePanel, StockHeader } from "./StockOverview";
import { suggestQuestions } from "./wyckoffUi";

/** Trang Phương pháp Wyckoff (Wyckoff Workspace, 10/12/2026; chart-first 21/12/2026): thanh mã một hàng (mã, giá, trạng
 *  thái dữ liệu, ô mã, khung, Chế độ Giải thích); ba cột Watchlist | biểu đồ (Nhật ký sự kiện ở chân thẻ) | Chẩn đoán, hai
 *  cột bên thu gọn độc lập (tiến trình chu kỳ, Composite Man, 3 quy luật, mức giá; bấm sự kiện
 *  thì thành Chi tiết sự kiện); dưới là các tab Tổng quan (Wyckoff Intelligence), Kịch bản,
 *  Hỏi Agent (người dùng bỏ Snapshot, Báo cáo Wyckoff, Sự kiện, Cung cầu & RS, Đa khung ngày 10/12/2026). Bố cục theo màn hình ở `TripleWorkspace`.
 *  Khung lưới, Watchlist, `.wy-terminal` (bộ màu navy, chỉ giao diện Tối) và ChartFocusProvider (sự kiện ở mọi tab tô
 *  sáng, mở chi tiết trên biểu đồ) nằm ở layout (WorkspaceLayout); ở đây là các ô của lưới (lib/workspaceGrid.ts).
 *  Dashboard cũng do layout vẽ nên đổi mã không dựng lại: nút, công cụ, tab đang chọn, lớp biểu đồ giữ nguyên, chỉ số
 *  liệu thay. `pending`: đang phân tích mã / khung khác, phần số liệu mờ đi, thanh tiến trình chạy ở đầu thẻ biểu đồ. */
export function Dashboard({ data, pending = false }: { data: Analysis; pending?: boolean }) {
  const dim = cx("transition-opacity duration-150 motion-reduce:transition-none", pending && "opacity-50");
  return (
    <ExplanationProvider symbol={data.symbol} tf={data.timeframe}>
      <SetStatus kind="ok" text={readyText(data.symbol, data.as_of)} />
      <LearnModeProvider>
        {/* Các phần dưới là ô của lưới TripleWorkspace ở layout (WorkspaceLayout); Watchlist nằm sẵn ở đó */}
        <div className={WS_HEAD} aria-busy={pending || undefined}>
          <StockHeader data={data} />
          {/* Cảnh báo của engine đã đứng đầu mục Phản biện ở tab Tổng quan; banner chỉ còn ghi chú. Ghi chú dữ liệu DEMO
              đã có ở chip trạng thái của thanh mã (Tổng hợp) nên không lặp lại */}
          <Banner notices={data.notices.filter((t) => !(data.symbol === "DEMO" && t.includes("DEMO")))} warnings={[]} />
        </div>
        <main className={cx(WS_CHART, "relative")} aria-busy={pending || undefined}>
          {/* Thanh tiến trình mảnh ở mép trên thẻ biểu đồ khi đang mở mã khác (không chiếm chỗ, không đẩy layout) */}
          <div aria-hidden className={cx("pointer-events-none absolute inset-x-2 top-0 z-10 h-0.5 overflow-hidden rounded-full", !pending && "invisible")}>
            <div className="ws-progress h-full w-1/3 rounded-full bg-pos" />
          </div>
          <div className={cx("flex min-w-0 flex-col gap-3", dim)}>
            <PriceChart data={data} footer={<EventLog data={data} />} />
          </div>
        </main>
        <WorkspaceSide><div className={dim}><DiagnosisPanel data={data} /></div></WorkspaceSide>
        <div className={cx(WS_FOOT, dim)}>
          <AnalysisTabs
            tabs={[
              { id: "tong-quan", label: "Tổng quan", panel: <div className="flex flex-col gap-3"><IntelligencePanel data={data} /><ForeignPanel symbol={data.symbol} /></div> },
              { id: "kich-ban", label: "Kịch bản", panel: <ScenarioBoard data={data} /> },
              { id: "ai", label: "Hỏi Agent", panel: <AskAgent key={`${data.symbol}-${data.timeframe}`} symbol={data.symbol} tf={data.timeframe} suggestions={suggestQuestions(data)} /> },
            ]}
          />
        </div>
      </LearnModeProvider>
    </ExplanationProvider>
  );
}
