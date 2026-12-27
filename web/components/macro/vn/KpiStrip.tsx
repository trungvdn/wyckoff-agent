"use client";

// Dải KPI đầu Tổng quan Vĩ mô Việt Nam (docs/macro.md#vĩ-mô-20): bốn trụ cột của wyckoff/macro_insights.py, mỗi ô một trạng
// thái, số chính, thay đổi, kỳ dữ liệu và đường diễn biến, để đọc tình hình trong một lần nhìn. Trạng thái do server chọn
// theo quy tắc cố định (`basis` ở phần rê chuột); ở đây không suy thêm. Màu trung tính: tăng hay giảm không tự nó tốt xấu.
// Số chậm cập nhật thì ghi ngày số dừng thay cho thay đổi.
import { ArrowDown, ArrowRight, ArrowUp, Minus } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroChange, macroParts, macroPeriodShort, macroValue } from "@/lib/macro";
import type { MacroIndicator, MacroPillar } from "@/lib/types";
import { Spark, dataStatus } from "./parts";

const PREV = { D: "so phiên trước", M: "so tháng trước", Q: "so quý trước" } as const;
const ICON = { up: ArrowUp, down: ArrowDown, flat: Minus } as const;
// API bỏ trụ cột chưa có số nào: số cột theo số ô để dải không hở chỗ trống
const COLS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-2 wide:grid-cols-3", "grid-cols-2 wide:grid-cols-4"];

function Tile({ p, lead: c, second, name, onOpen }: {
  p: MacroPillar; lead: MacroIndicator | undefined; second: MacroIndicator | undefined; name: (c: MacroIndicator) => string; onOpen: (k: string) => void;
}) {
  const l = c?.latest ?? null, warn = c ? dataStatus(c)?.tone === "warn" : false;
  const v = macroParts(l?.value, c?.unit ?? "");
  const when = !c || !l ? "" : c.step ? `từ ${fmtDate(l.period)}` : macroPeriodShort(l.period, c.freq);
  const Icon = warn || !p.state ? null : ICON[p.state.dir];
  return (
    <li className="group/kpi relative row-span-5 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-0 bg-surface px-5 pt-4 pb-3.5 transition-colors duration-150 has-[button:enabled:hover]:bg-raised max-md:row-span-4 max-md:px-3.5 max-md:pt-3 max-md:pb-3 max-wide:last:odd:col-span-full wide:max-xl:px-4">
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-[13px] leading-5 max-md:flex-col max-md:gap-0">
        <h3 className="m-0 min-w-0 text-[13px] font-medium text-fg-2">{p.label}</h3>
        <span className={cx("shrink-0 tabular-nums", warn ? "text-notice-warn" : "text-muted")}>{warn ? `số ${when}` : when || "chưa có số"}</span>
      </div>
      <p title={p.state?.basis} className={cx("m-0 mt-1 flex items-start gap-1.5 text-[17px] leading-snug font-semibold text-balance tabular-nums max-md:text-[15px]", warn ? "text-notice-warn" : p.state ? "text-fg" : "text-muted")}>
        {Icon && <Icon aria-hidden="true" strokeWidth={2.5} className="mt-[3px] size-4 shrink-0 text-macro" />}
        {p.state?.label ?? "Chưa đủ số liệu"}
      </p>
      <div className="mt-2.5 flex items-end justify-between gap-4 max-md:flex-col max-md:items-stretch max-md:gap-2">
        <p className="m-0 shrink-0 leading-none tabular-nums">
          <span className={cx("text-[34px] leading-none font-semibold tracking-tight max-md:text-[26px]", warn ? "text-fg-2" : "text-fg")}>{v.num}</span>
          {v.unit && <span className="ml-1 text-sm text-muted">{v.unit}</span>}
        </p>
        {c && c.spark.length > 1 ? (
          <Spark values={c.spark} periods={c.spark_periods} freq={c.freq} unit={c.unit} interactive={false} color={warn ? "var(--color-muted)" : undefined}
            label={`Diễn biến ${c.name}, ${c.spark.length} kỳ gần nhất`} className="h-10 w-full max-w-[168px] min-w-0 max-md:h-8 max-md:max-w-none" />
        ) : <span className="h-10 max-md:h-8" />}
      </div>
      <p className="m-0 mt-2.5 text-[13px] leading-5 text-fg-2 tabular-nums">
        {!c ? "Nguồn chưa có số đầu tiên" : (
          <button type="button" disabled={!l} onClick={() => onOpen(c.key)} title={p.detail ?? p.sentence}
            className="cursor-pointer text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-macro disabled:cursor-default">
            <span className="max-md:block max-md:truncate">{name(c)}<span className="max-md:hidden">, </span></span>
            {!l ? "chưa có số" : warn ? "chờ nguồn có số mới" : c.step ? "chưa đổi mức" : c.change == null ? "chưa có kỳ trước" : (
              <><span className="font-semibold text-fg">{c.change === 0 ? "không đổi" : macroChange(c.change, c.change_kind, c.unit)}</span> <span className="whitespace-nowrap text-muted">{PREV[c.freq]}</span></>
            )}
          </button>
        )}
      </p>
      <p className="m-0 mt-2.5 border-t border-line pt-2.5 text-[13px] leading-5 text-muted tabular-nums max-md:hidden">
        {second?.latest ? (
          <button type="button" onClick={() => onOpen(second.key)}
            className="relative z-1 -my-1.5 flex w-full cursor-pointer items-baseline justify-between gap-3 rounded py-1.5 text-left hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <span className="min-w-0">{name(second)} <span className="font-medium whitespace-nowrap text-fg-2">{macroValue(second.latest.value, second.unit)}</span></span>
            <span className={cx("shrink-0", dataStatus(second)?.tone === "warn" && "text-notice-warn")}>{macroPeriodShort(second.latest.period, second.freq)}</span>
          </button>
        ) : c?.range12 ? <span className="flex justify-between gap-3"><span>12 tháng qua</span><span className="font-medium text-fg-2">{macroValue(c.range12.min, c.unit)} tới {macroValue(c.range12.max, c.unit)}</span></span>
          : <span className="flex items-center gap-1">Xem biểu đồ đầy đủ <ArrowRight aria-hidden="true" className="size-3.5" /></span>}
      </p>
    </li>
  );
}

export function KpiStrip({ pillars, byKey, short, onOpen, rid }: {
  pillars: MacroPillar[]; byKey: Map<string, MacroIndicator>; short?: Record<string, string>; onOpen: (k: string) => void; rid: string;
}) {
  if (!pillars.length) return null;
  return (
    <section aria-labelledby={`${rid}-now-h`} className="min-w-0">
      <h2 id={`${rid}-now-h`} className="sr-only">Tình hình hiện tại theo trụ cột</h2>
      {/* khe 1px trên nền màu viền: đường chia thẳng hàng ở mọi số cột; các ô chung hàng lưới nên số chính luôn ngang nhau */}
      <ul className={cx("m-0 grid list-none gap-px overflow-hidden rounded-xl border border-line bg-line p-0", COLS[Math.min(pillars.length, 4)])}>
        {pillars.map((p) => <Tile key={p.key} p={p} lead={byKey.get(p.lead)} second={byKey.get(p.indicators.find((k) => k !== p.lead) ?? "")} name={(c) => short?.[c.key] ?? c.name} onOpen={onOpen} />)}
      </ul>
    </section>
  );
}
