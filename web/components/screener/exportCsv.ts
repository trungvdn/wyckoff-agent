// Danh sách mã khớp thành file CSV (docs/screener.md#xuất-csv): mọi trang, theo thứ tự đang xếp, cột cố định dù đang xem bộ cột nào.
import { type Cell, downloadText, toCsv } from "@/lib/csv";
import { fmtDate, fmtNum2 } from "@/lib/format";
import { FIELDS, STAGE_OPTIONS } from "@/lib/screener";
import { smaText, type TextContext } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";

const COLUMNS: [string, (r: ScanRow, t: TextContext) => Cell][] = [
  ["Mã", (r) => r.symbol],
  ["Tên", (r) => r.name],
  ["Sàn", (r) => r.exchange],
  ["Ngành", (r, t) => t.sectors.get(r.sector) ?? "Khác"],
  ["Ngày giá", (r) => fmtDate(r.as_of)],
  ["Giá (nghìn đồng)", (r) => r.close],
  ["Trong phiên (%)", (r) => r.day_pct],
  ["20 phiên (%)", (r) => r.ret20],
  ["60 phiên (%)", (r) => r.ret60],
  ["Giai đoạn", (r) => STAGE_OPTIONS.find((o) => o.id === r.stage_group)?.label ?? null],
  ["Trạng thái giai đoạn", (r) => FIELDS.stage_status.options.find((o) => o.id === r.stage_status)?.label ?? null],
  ["Pha", (r) => r.phase_title],
  ["RS 20 phiên (%)", (r) => r.rs20],
  ["RS 60 phiên (%)", (r) => r.rs60],
  ["So SMA50 (%)", (r) => r.sma_fast_pct],
  ["So SMA200 (%)", (r) => r.sma_slow_pct],
  ["Cách đỉnh 52 tuần (%)", (r) => r.high52_pct],
  ["GTGD TB20 (tỷ đồng)", (r) => r.value20],
  ["KL so TB20 (lần)", (r) => r.vol_ratio],
  ["Vốn hóa (tỷ đồng)", (r) => r.cap],
  ["LTSR", (r) => FIELDS.ltsr_state.options.find((o) => o.id === r.ltsr_state)?.label ?? null],
  ["Điểm LTSR", (r) => r.ltsr_score ?? null],
  ["Số phiên từ khi LTSR đổi", (r) => r.ltsr_ago ?? null],
];

export function exportRows(rows: ScanRow[], asOf: string, text: TextContext) {
  downloadText(`loc-co-phieu-${asOf}.csv`, toCsv([COLUMNS.map(([label]) => smaText(label, text.sma)), ...rows.map((r) => COLUMNS.map(([, value]) => value(r, text)))], (x) => fmtNum2(x)));
}
