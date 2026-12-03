import { SetStatus } from "@/components/layout/StatusContext";
import { readyText } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { AnalysisTabs } from "./AnalysisTabs";
import { AskAgent } from "./AskAgent";
import { Banner } from "./Banner";
import { ChartFocusProvider, ChartWorkspace } from "./ChartFocus";
import { EventTimeline } from "./EventTimeline";
import { ExplanationProvider } from "./ExplanationContext";
import { MultiTimeframe } from "./MultiTimeframe";
import { PriceChart } from "./PriceChart";
import { ScenarioBoard } from "./ScenarioBoard";
import { SnapshotSidebar } from "./SnapshotSidebar";
import { SupplyDemand } from "./SupplyDemand";
import { StockOverview } from "./StockOverview";
import { WyckoffReport } from "./WyckoffReport";
import { suggestQuestions } from "./wyckoffUi";

/** Trang Phương pháp Wyckoff (Wyckoff Intelligence, 03/12/2026): khối cổ phiếu + Wyckoff Intelligence (sáu chỉ số, Kết luận
 *  nhanh); biểu đồ cạnh cột Wyckoff Snapshot (dính khi cuộn, > 1080px; bấm sự kiện thì cột này thành Chi tiết sự kiện);
 *  dưới là các tab Báo cáo Wyckoff, Kịch bản, Sự kiện (Event Explorer), Cung cầu & RS, Đa khung, Hỏi Agent. Một cột khi ≤ 1080px.
 *  `.wy-terminal` áp bộ màu navy của trang (globals.css, chỉ giao diện Tối). ChartFocusProvider bọc cả trang để sự kiện
 *  ở mọi tab tô sáng và mở chi tiết trên biểu đồ. `pb-16` ở đáy để nút Góp ý nổi góc phải không che nội dung. */
export function Dashboard({ data }: { data: Analysis }) {
  const shown = data.events.filter((e) => e.status !== "rejected").length;
  return (
    <ExplanationProvider symbol={data.symbol} tf={data.timeframe}>
      <SetStatus kind="ok" text={readyText(data.symbol, data.as_of)} />
      <ChartFocusProvider>
        <div className="wy-terminal flex flex-col gap-4 sm:gap-5">
          <StockOverview data={data} />
          {/* Cảnh báo của engine đã đứng đầu mục Phản biện ở Kết luận nhanh; banner chỉ còn ghi chú để biểu đồ gần đầu trang hơn */}
          <Banner notices={data.notices} warnings={[]} />
          <main className="flex flex-col gap-4 pb-16 sm:gap-5">
            <ChartWorkspace chart={<PriceChart data={data} />} side={<SnapshotSidebar data={data} />} />
            <AnalysisTabs
              tabs={[
                { id: "bao-cao", label: "Báo cáo Wyckoff", panel: <WyckoffReport data={data} /> },
                { id: "kich-ban", label: "Kịch bản", panel: <ScenarioBoard data={data} /> },
                {
                  id: "su-kien",
                  label: "Sự kiện",
                  badge: <span title={`${shown} sự kiện còn hiệu lực / ${data.events.length} sự kiện (gồm bị bác bỏ)`} className="rounded-full bg-raised px-1.5 font-mono text-[11px] text-muted">{shown}/{data.events.length}</span>,
                  panel: <EventTimeline data={data} />,
                },
                { id: "cung-cau", label: "Cung cầu & RS", panel: <SupplyDemand data={data} /> },
                { id: "da-khung", label: "Đa khung", panel: <MultiTimeframe data={data} />, lazy: true },
                { id: "ai", label: "Hỏi Agent", panel: <AskAgent symbol={data.symbol} tf={data.timeframe} suggestions={suggestQuestions(data)} /> },
              ]}
            />
          </main>
        </div>
      </ChartFocusProvider>
    </ExplanationProvider>
  );
}
