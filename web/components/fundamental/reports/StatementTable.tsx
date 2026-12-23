"use client";

// Bảng báo cáo luôn hiện: dòng chính trước, mở thêm các dòng chi tiết khi cần; đổi đơn vị, cột kỳ đang xem tô nền, đường nhỏ cho
// thấy cả giai đoạn. Bấm đầu cột là chọn kỳ. Số của mọi đơn vị do API tính (`pct`, `yoy`, `ttm`).
import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtChangeCell, fmtDec1, fmtTy } from "@/lib/format";
import type { StatementRow } from "@/lib/types";
import { FigureHead, LAST_BAND, Seg, runs, unitWord, type PeriodPick, type ReportData } from "./shared";

type Unit = "values" | "pct" | "yoy" | "ttm";

function Spark({ values, at }: { values: (number | null)[]; at: number }) {
  const known = values.filter((v): v is number => v != null);
  if (known.length < 2) return null;
  const lo = Math.min(...known), hi = Math.max(...known);
  const step = 76 / (values.length - 1);
  const y = (v: number) => (hi === lo ? 13 : 22 - ((v - lo) / (hi - lo)) * 18);
  const cur = values[at];
  return (
    <svg aria-hidden="true" width={84} height={26} className="block">
      {runs(values).map((r) => <polyline key={r[0]} points={r.map((i) => `${4 + i * step},${y(values[i] as number)}`).join(" ")} fill="none" stroke="var(--color-muted)" strokeWidth={1.5} />)}
      {cur != null && <circle cx={4 + at * step} cy={y(cur)} r={3} fill="var(--color-fin-revenue)" />}
    </svg>
  );
}

export function StatementTable({ id, title, rows, d, at, pick, base }: {
  id: string; title: string; rows: StatementRow[]; d: ReportData;
  /** Mẫu số của cột %: "doanh thu", "tổng tài sản"; bỏ trống ở báo cáo lưu chuyển tiền tệ */
  base?: string;
} & PeriodPick) {
  const [unit, setUnit] = useState<Unit>("values");
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const year = d.mode === "year";
  const units: [Unit, string][] = base
    ? [["values", "Tỷ đồng"], ["pct", `% ${base}`], ["yoy", year ? "% so năm trước" : "% so cùng kỳ"]]
    : year ? [] : [["values", "Từng quý"], ["ttm", "Cộng 12 tháng"]];
  const u: Unit = units.some(([k]) => k === unit) ? unit : "values";
  const core = useMemo(() => rows.filter((r) => r.core != null).sort((a, b) => (a.core ?? 0) - (b.core ?? 0)), [rows]);
  const full = all || core.length === 0;
  const shown = full ? rows : core;

  // Màn hẹp: cuộn ngang để cột đang xem nằm trọn trong khung, bên phải cột tên
  useEffect(() => {
    const el = box.current;
    const cell = el?.querySelector<HTMLElement>("thead [data-sel]");
    if (!el || !cell) return;
    const c = cell.getBoundingClientRect(), b = el.getBoundingClientRect();
    const head = el.querySelector<HTMLElement>("thead th")?.offsetWidth ?? 0;
    if (c.right > b.right) el.scrollLeft += c.right - b.right;
    else if (c.left < b.left + head) el.scrollLeft -= b.left + head - c.left;
  }, [at, u, full]);

  if (!rows.length) return null;
  const text = (v: number | null) => (v == null ? "—" : u === "pct" ? `${fmtDec1(v)}%` : u === "yoy" ? `${fmtChangeCell(v)}%` : fmtTy(v));
  return (
    <section aria-labelledby={id} className={LAST_BAND}>
      <FigureHead id={id} title={title} extra={units.length > 0 && <Seg label="Đơn vị của bảng" value={u} items={units} onChange={setUnit} />}>
        {u === "values" || u === "ttm" ? "Tỷ đồng. " : ""}{u === "yoy" && "Chi phí tăng nghĩa là chi nhiều hơn. "}Bấm tên một {unitWord(d)} để cả trang chuyển sang {unitWord(d)} đó.
      </FigureHead>
      <div ref={box} tabIndex={0} role="group" aria-label={`${title}, cuộn ngang để xem các kỳ`} className="mt-4 overflow-x-auto border-b border-line focus-visible:outline-2 focus-visible:outline-pos">
        <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
          <thead>
            <tr className="text-[13px] text-muted">
              <th scope="col" className="sticky left-0 z-1 min-w-34 bg-bg py-2 pr-3 text-left font-medium sm:min-w-45"><span className="sr-only">Chỉ tiêu</span></th>
              <th scope="col" className="px-3 py-2 text-left font-medium whitespace-nowrap">{d.periods.length} {unitWord(d)}</th>
              {d.periods.map((p, i) => (
                <th key={p.period} scope="col" data-sel={i === at ? "" : undefined} className={cx("px-1.5 py-1 text-right font-medium whitespace-nowrap", i === at && "rounded-t-lg bg-surface text-fg")}>
                  <button type="button" onClick={() => pick(i)} aria-label={`Xem ${p.label}`} aria-pressed={i === at}
                    className={cx("min-h-9 cursor-pointer rounded-md px-1.5 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", i === at && "font-semibold")}>{p.label}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const values = r[u] ?? r.values;
              const bold = full ? r.total || r.level <= 1 : r.total;
              return (
                <tr key={r.id} className="group/row">
                  <th scope="row" className={cx("sticky left-0 z-1 max-w-38 border-t border-line bg-bg py-2.25 pr-3 text-left leading-snug sm:max-w-72", bold ? "font-semibold text-fg" : "font-normal text-fg-2", full && !bold && "pl-3")}>{full ? r.name : r.short}</th>
                  <td className="border-t border-line px-3"><Spark values={values} at={at} /></td>
                  {values.map((v, i) => (
                    <td key={d.periods[i].period} className={cx("border-t border-line px-3 py-2.25 text-right whitespace-nowrap group-hover/row:bg-sunken",
                      i === at && "bg-surface", bold ? "font-semibold text-fg" : i === at ? "text-fg" : "text-fg-2")}>{text(v)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {core.length > 0 && rows.length > core.length && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}
          className="mt-3 min-h-10 cursor-pointer rounded-lg border border-line-strong px-3.5 text-sm font-medium text-fg hover:border-muted focus-visible:outline-2 focus-visible:outline-pos">
          {all ? `Chỉ hiện ${core.length} dòng chính` : `Hiện đủ ${rows.length} dòng của báo cáo`}
        </button>
      )}
    </section>
  );
}
