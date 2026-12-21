import { SetStatus } from "@/components/layout/StatusContext";
import { readyText } from "@/lib/format";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import type { Analysis } from "@/lib/types";
import { AnalysisTabs } from "./AnalysisTabs";
import { AskAgent } from "./AskAgent";
import { Banner } from "./Banner";
import { ChartFocusProvider, TripleWorkspace } from "./ChartFocus";
import { DiagnosisPanel } from "./DiagnosisPanel";
import { EventLog } from "./EventLog";
import { ExplanationProvider } from "./ExplanationContext";
import { LearnModeProvider } from "./LearnMode";
import { PriceChart } from "./PriceChart";
import { ScenarioBoard } from "./ScenarioBoard";
import { IntelligencePanel, StockHeader } from "./StockOverview";
import { WorkspaceWatchlist } from "./WorkspaceWatchlist";
import { suggestQuestions } from "./wyckoffUi";

/** Trang Phương pháp Wyckoff (Wyckoff Workspace, 10/12/2026; chart-first 21/12/2026): thanh mã một hàng (mã, giá, trạng
 *  thái dữ liệu, ô mã, khung, Chế độ Giải thích); ba cột Watchlist | biểu đồ (Nhật ký sự kiện ở chân thẻ) | Chẩn đoán, hai
 *  cột bên thu gọn độc lập (tiến trình chu kỳ, Composite Man, 3 quy luật, mức giá; bấm sự kiện
 *  thì thành Chi tiết sự kiện); dưới là các tab Tổng quan (Wyckoff Intelligence), Kịch bản,
 *  Hỏi Agent (người dùng bỏ Snapshot, Báo cáo Wyckoff, Sự kiện, Cung cầu & RS, Đa khung ngày 10/12/2026). Bố cục theo màn hình ở `TripleWorkspace`.
 *  `.wy-terminal` áp bộ màu navy của trang (globals.css, chỉ giao diện Tối). ChartFocusProvider bọc cả trang để sự kiện
 *  ở mọi tab tô sáng và mở chi tiết trên biểu đồ. `pb-16` ở đáy để nút Góp ý nổi góc phải không che nội dung. */
export function Dashboard({ data }: { data: Analysis }) {
  return (
    <ExplanationProvider symbol={data.symbol} tf={data.timeframe}>
      <SetStatus kind="ok" text={readyText(data.symbol, data.as_of)} />
      <LearnModeProvider>
        <ChartFocusProvider>
          <div className={`wy-terminal ${WORKSPACE_FONT_CLASS} flex flex-col gap-2.5`}>
            <StockHeader data={data} />
            {/* Cảnh báo của engine đã đứng đầu mục Phản biện ở tab Tổng quan; banner chỉ còn ghi chú. Ghi chú dữ liệu DEMO
                đã có ở chip trạng thái của thanh mã (Tổng hợp) nên không lặp lại */}
            <Banner notices={data.notices.filter((t) => !(data.symbol === "DEMO" && t.includes("DEMO")))} warnings={[]} />
            <main className="flex flex-col gap-4 pb-16 sm:gap-5">
              <TripleWorkspace
                left={<WorkspaceWatchlist symbol={data.symbol} tf={data.timeframe} asOf={data.as_of} />}
                chart={<PriceChart data={data} footer={<EventLog data={data} />} />}
                side={<DiagnosisPanel data={data} />}
              />
              <AnalysisTabs
                tabs={[
                  { id: "tong-quan", label: "Tổng quan", panel: <IntelligencePanel data={data} /> },
                  { id: "kich-ban", label: "Kịch bản", panel: <ScenarioBoard data={data} /> },
                  { id: "ai", label: "Hỏi Agent", panel: <AskAgent symbol={data.symbol} tf={data.timeframe} suggestions={suggestQuestions(data)} /> },
                ]}
              />
            </main>
          </div>
        </ChartFocusProvider>
      </LearnModeProvider>
    </ExplanationProvider>
  );
}
