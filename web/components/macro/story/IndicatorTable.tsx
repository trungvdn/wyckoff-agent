"use client";

// "Các chỉ số chính" của hai trang vĩ mô: một bảng thay cho lưới thẻ, chọn dòng nào thì diễn biến 24 kỳ của dòng đó hiện
// ở khung bên cạnh (màn hẹp: ngay dưới dòng). Một màu duy nhất: tăng hay giảm không tự nó là tốt hay xấu.
import { ArrowRight } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { macroPeriodShort } from "@/lib/macro";
import { LINK, StoryHead, Tx, linePath, useScrub, useWidth } from "./kit";
import type { StoryRow } from "./rows";

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-xs text-muted">Chưa đủ kỳ</span>;
  const W = 120, H = 28, lo = Math.min(...values), hi = Math.max(...values);
  const pts = values.map((v, i) => [2 + (i * (W - 8)) / (values.length - 1), hi === lo ? H / 2 : 4 + ((hi - v) / (hi - lo)) * (H - 8)] as [number, number]);
  const [x, y] = pts[pts.length - 1];
  return (
    <svg aria-hidden="true" width={W} height={H} className="block">
      <path d={linePath(pts)} fill="none" strokeWidth={1.75} strokeLinejoin="round" className="stroke-macro" />
      <circle cx={x} cy={y} r={2.5} className="fill-fg" />
    </svg>
  );
}

const H = 200, TOP = 24, BASE = 172;
function DetailChart({ r }: { r: StoryRow }) {
  const [ref, w] = useWidth();
  const v = r.spark, n = v.length, lo = Math.min(...v), hi = Math.max(...v);
  const X = (i: number) => 5 + (i * (w - 10)) / (n - 1);
  const Y = (x: number) => (hi === lo ? 96 : TOP + ((hi - x) / (hi - lo)) * (BASE - TOP - 14));
  const period = (i: number) => (r.sparkPeriods[i] ? macroPeriodShort(r.sparkPeriods[i], r.sparkFreq) : "");
  const read = (i: number) => `${period(i)}: ${r.fmt(v[i])}`;
  const { at, cur, props } = useScrub(n, X, read, `Diễn biến ${r.name}, từng kỳ`);
  const word = r.sparkFreq === "Q" ? "quý" : "tháng";
  const iLo = v.indexOf(lo), iHi = v.lastIndexOf(hi);
  const anchor = (i: number) => (i < 4 ? "start" : i > n - 5 ? "end" : "middle");
  return (
    <>
      <div ref={ref} className="h-[200px]">
        {w > 0 && (
          <svg width={w} height={H} {...props}>
            <path d={`M0 ${BASE}H${w}`} className="stroke-line" />
            {at != null && <path d={`M${X(at)} 8V${BASE}`} className="stroke-line-strong" />}
            <path d={linePath(v.map((x, i) => [X(i), Y(x)]))} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-macro" />
            {hi > lo && <><Tx x={X(iHi)} y={Y(hi) - 9} a={anchor(iHi)} tone="fill-fg-2">{r.fmt(hi)}</Tx><Tx x={X(iLo)} y={Y(lo) + 17} a={anchor(iLo)} tone="fill-fg-2">{r.fmt(lo)}</Tx></>}
            <circle cx={X(cur)} cy={Y(v[cur])} r={4.5} strokeWidth={2} className="fill-fg stroke-surface" />
            <Tx x={0} y={H - 8}>{period(0)}</Tx><Tx x={w} y={H - 8} a="end">{period(n - 1)}</Tx>
          </svg>
        )}
      </div>
      <p className="m-0 min-h-10 text-[13px] leading-5 text-fg-2 tabular-nums">
        {at != null ? <span className="font-medium text-fg">{read(at)}</span> : `${n} ${word} gần nhất${r.sparkNote ? `, ${r.sparkNote}` : ""}. Rê hoặc chạm để xem từng kỳ.`}
      </p>
    </>
  );
}

function Detail({ r, onOpen }: { r: StoryRow; onOpen: (k: string) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base font-semibold text-fg">{r.name}</h3>
        <span className="flex items-baseline gap-1.5 tabular-nums"><span className="text-[40px] leading-none font-semibold tracking-tight text-fg">{r.num}</span><span className="text-base text-muted">{r.unit}</span></span>
        <span className="min-h-5 text-[13px] text-muted tabular-nums">{r.period}{r.yoy !== "—" && `, so cùng kỳ ${r.yoy === "Không đổi" ? "không đổi" : r.yoy}`}</span>
      </div>
      {r.spark.length > 1 ? <DetailChart key={r.key} r={r} />
        : <p className="m-0 grid h-[200px] place-items-center rounded-lg bg-sunken px-4 text-center text-sm text-muted">Mới có {r.spark.length} kỳ, chưa đủ để vẽ diễn biến.</p>}
      <button type="button" onClick={() => onOpen(r.key)} className={cx(LINK, "w-fit")}>Mở biểu đồ đầy đủ <ArrowRight aria-hidden="true" className="size-4" /></button>
    </div>
  );
}

const TH = "pb-2.5 text-[13px] font-medium text-muted";
export function IndicatorTable({ rows, positionLabel, positionHint, action, onOpen, rid }: {
  rows: StoryRow[]; positionLabel: string; positionHint: string; action: ReactNode; onOpen: (k: string) => void; rid: string;
}) {
  const [sel, setSel] = useState<string | null>(null);
  // mở trang: dòng đầu có đường diễn biến thật (bỏ qua lãi suất đứng yên, số đang chậm)
  const cur = rows.find((r) => r.key === sel) ?? rows.find((r) => r.position != null && !r.late) ?? rows[0];
  return (
    <section aria-labelledby={`${rid}-kpi-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-kpi-h`} title="Các chỉ số chính" action={action}>Chọn một dòng để xem diễn biến. Tăng hay giảm không tự nó là tốt hay xấu.</StoryHead>
      {!cur ? <p className="m-0 text-sm text-muted">Chưa có chỉ số nào ở Tổng quan. Mở tab Chỉ số để chọn.</p> : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-10 wide:grid-cols-[minmax(0,1fr)_minmax(320px,26rem)] wide:max-xl:gap-6">
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={cx(TH, "text-left")}>Chỉ số</th>
                <th scope="col" className={cx(TH, "text-right")}>Mới nhất</th>
                <th scope="col" className={cx(TH, "pl-4 text-right")}>So kỳ trước</th>
                <th scope="col" className={cx(TH, "pl-4 text-right max-md:hidden")}>So cùng kỳ</th>
                <th scope="col" className={cx(TH, "pl-6 text-left max-md:hidden")}>24 kỳ gần nhất</th>
                <th scope="col" title={positionHint} className={cx(TH, "pl-6 text-left max-lg:hidden wide:max-xl:hidden")}>{positionLabel}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = r.key === cur.key;
                return (
                  <Fragment key={r.key}>
                    <tr className={cx("relative border-b border-line transition-colors duration-150 hover:bg-raised/50", on && "bg-raised/40 max-wide:border-b-transparent")}>
                      <th scope="row" className="py-2 text-left font-normal">
                        {/* nút phủ cả dòng; vạch bên trái đánh dấu dòng đang chọn, không chỉ dựa vào màu nền */}
                        <button type="button" aria-pressed={on} onClick={() => setSel(r.key)}
                          className="flex min-h-9 cursor-pointer flex-col justify-center text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-macro">
                          {on && <span aria-hidden="true" className="absolute inset-y-0 -left-3 w-0.5 rounded-full bg-macro max-sm:-left-2" />}
                          <span className={cx("text-fg", on ? "font-semibold" : "font-medium")}>{r.name}</span>
                          {r.late ? <span title={r.late.title} className="text-[13px] leading-[18px] text-notice-warn">{r.late.text}</span> : <span className="text-[13px] leading-[18px] text-muted">{r.group}, {r.period}</span>}
                        </button>
                      </th>
                      <td className="py-2 pl-3 text-right whitespace-nowrap"><span className="text-[17px] font-semibold text-fg">{r.num}</span>{r.unit && <span className="ml-1 text-[13px] text-muted">{r.unit}</span>}</td>
                      <td className="py-2 pl-4 text-right text-fg-2 sm:whitespace-nowrap">{r.change}</td>
                      <td className="py-2 pl-4 text-right whitespace-nowrap text-fg-2 max-md:hidden">{r.yoy}</td>
                      <td className="py-2 pl-6 max-md:hidden"><Spark values={r.spark} /></td>
                      <td className="py-2 pl-6 max-lg:hidden wide:max-xl:hidden">
                        {r.position == null ? <span className="text-[13px] text-muted">{r.positionNote}</span> : (
                          <span className="flex items-center gap-3">
                            <span aria-hidden="true" className="relative h-0.5 w-19 shrink-0 bg-line-strong"><span className="absolute top-1/2 h-3.5 w-[3px] -translate-1/2 bg-macro" style={{ left: `${r.position}%` }} /></span>
                            <span className="w-7 text-right text-[13px] text-fg-2">{fmtInt(r.position)}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                    {on && <tr className="border-b border-line wide:hidden"><td colSpan={6} className="pt-1 pb-4"><div className="rounded-xl bg-surface p-4"><Detail r={r} onOpen={onOpen} /></div></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          <aside aria-label={`Diễn biến ${cur.name}`} className="min-w-0 rounded-xl bg-surface p-6 max-wide:hidden wide:sticky wide:top-16 wide:menu-top:top-42"><Detail r={cur} onOpen={onOpen} /></aside>
        </div>
      )}
    </section>
  );
}
