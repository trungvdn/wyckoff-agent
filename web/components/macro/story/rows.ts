// Đưa chỉ số Việt Nam và Thế giới về cùng một dòng cho bảng "Các chỉ số chính". Chỉ chọn cách viết số API đã tính
// (wyckoff/macro_view.py, wyckoff/macro_world.py, wyckoff/macro_story.py), không tính thêm.
import { fmtDate } from "@/lib/format";
import { macroChange, macroParts, macroPeriodShort, macroPillarOf, macroValue } from "@/lib/macro";
import { WORLD_GROUPS, worldChange, worldGroup, worldParts, worldPeriod, worldValue } from "@/lib/macroWorld";
import type { MacroFreq, MacroIndicator, MacroStory } from "@/lib/types";
import { dataStatus } from "../vn/parts";

export interface StoryRow {
  key: string; name: string; group: string; period: string;
  /** số đang chậm so với lịch công bố: chữ ngắn và giải thích */
  late: { text: string; title: string } | null;
  num: string; unit: string; change: string; yoy: string;
  spark: number[]; sparkPeriods: string[]; sparkFreq: MacroFreq; sparkNote: string;
  /** 0–100, hoặc lý do không có */
  position: number | null; positionNote: string;
  fmt: (v: number) => string;
}

const VN_GROUP = { growth: "Tăng trưởng", inflation: "Lạm phát", monetary: "Tiền tệ", fx: "Tỷ giá" } as const;
const TRADE = new Set(["vn_exports", "vn_imports", "vn_trade_balance"]);
const same = (c: number | null | undefined, text: string) => (c === 0 ? "Không đổi" : text);
const lateOf = (c: MacroIndicator, period: string) => {
  const s = dataStatus(c);
  return s?.tone === "warn" ? { text: `Số ${period}, chậm cập nhật`, title: s.title } : null;
};

export function vnRow(c: MacroIndicator, position: MacroStory["position"]): StoryRow {
  const p = macroParts(c.latest?.value, c.unit);
  const period = !c.latest ? "chưa có số" : c.freq === "D" || c.step ? fmtDate(c.latest.period) : macroPeriodShort(c.latest.period, c.freq);
  const pos = position?.[c.key];
  return {
    key: c.key, name: c.name, group: TRADE.has(c.key) ? "Thương mại" : VN_GROUP[macroPillarOf(c.key)], period, late: lateOf(c, period),
    num: p.num, unit: p.unit,
    change: c.step ? (c.latest ? `Giữ từ ${fmtDate(c.latest.period)}` : "—") : same(c.change, macroChange(c.change, c.change_kind, c.unit)),
    yoy: same(c.yoy?.change, macroChange(c.yoy?.change, c.change_kind, c.unit)),
    spark: c.spark, sparkPeriods: c.spark_periods ?? [], sparkFreq: c.freq === "D" ? "M" : c.freq,
    sparkNote: c.step ? "mức áp dụng cuối mỗi tháng" : c.freq === "D" ? "bình quân tháng" : "",
    position: pos?.pct ?? null, positionNote: c.spark.length < 6 ? "Chưa đủ kỳ" : "Đứng yên",
    fmt: (v) => macroValue(v, c.unit),
  };
}

export function worldRow(c: MacroIndicator): StoryRow {
  const w = c.world, p = worldParts(c.latest?.value, c.unit, c.key), rate = w?.rate ?? false;
  const period = c.latest ? worldPeriod(c.latest.period, c.freq) : "chưa có số";
  const year = w?.horizons["1y"]?.change;
  return {
    key: c.key, name: c.name, group: WORLD_GROUPS.find((g) => g.key === worldGroup(c.key))!.label, period, late: lateOf(c, period),
    num: p.num, unit: p.unit,
    change: same(w?.change, worldChange(w?.change, c.change_kind, c.unit, rate)),
    yoy: same(year, worldChange(year, c.change_kind, c.unit, rate)),
    spark: c.spark, sparkPeriods: c.spark_periods ?? [], sparkFreq: c.freq === "D" ? "M" : c.freq,
    sparkNote: w?.chart_aggregation?.toLowerCase() ?? "",
    position: w?.pct5y ? Math.round(w.pct5y.pct) : null, positionNote: "Chưa đủ 5 năm",
    fmt: (v) => worldValue(v, c.unit, c.key),
  };
}
