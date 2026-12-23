"use client";

// Tab Sức khỏe tài chính: sáu dấu hiệu theo từng kỳ (bấm một ô để đọc), chín chỉ số so với chính công ty kèm đường đi của chỉ số
// đang chọn. Chỉ mô tả, không chấm điểm tốt xấu.
import { Fragment, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDec2, fmtInt, fmtPct2, fmtSignedDec2, fmtTimes, fmtWeight } from "@/lib/format";
import type { FinancialDetail, FinancialSignal } from "@/lib/types";
import { LessonChip } from "../LessonDrawer";
import { FigureHead, HALO, LAST_BAND, Missing, PLOT, PeriodColumns, Story, runs, unitWord, type PeriodPick, type ReportData } from "./shared";

export function metricText(m: FinancialSignal["metrics"][number]): string {
  if (m.unit === "change") return fmtPct2(m.value);
  if (m.unit === "pct") return fmtWeight(m.value);
  if (m.unit === "times") return fmtTimes(m.value);
  return fmtCompactVnd(m.value, true);
}

type Signal = FinancialDetail["signals"][number];
type Ratio = FinancialDetail["ratios"][number];
const STATUS = { flag: "cần đọc kỹ", ok: "không thấy", na: "chưa đủ số liệu" } as const;

function SignalDetail({ s, at, label, u }: { s: Signal; at: number; label: string; u: string }) {
  const c = s.cells[at];
  if (!c) return null;
  return (
    <div aria-live="polite" className="mt-7 grid gap-2 border-t border-line-strong pt-3.5 text-sm text-fg-2 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[17px] leading-snug font-semibold text-fg">{s.label}</h3>
        <LessonChip id={s.lesson} title={s.lesson_label.replace(/^Bài [\d.]+\s*/, "")} />
      </div>
      <p className={cx("m-0", c.status === "flag" ? "text-notice-warn" : "text-muted")}>
        {c.status === "flag" ? `▲ Cần đọc kỹ, ${c.streak > 1 ? `${c.streak} ${u} liền tính tới` : "mới xuất hiện ở"} ${label}` : c.status === "ok" ? `Không thấy ở ${label}` : `Chưa đủ số liệu ở ${label}`}
      </p>
      <p className="m-0">{s.cells[at].metrics.map((m, i) => <Fragment key={m.label}>{i > 0 && " · "}{m.label} <b className="font-semibold text-fg">{metricText(m)}</b></Fragment>)}</p>
      <p className="m-0">{s.meaning}</p>
      <p className="m-0"><b className="font-semibold text-fg">Đọc thêm ở thuyết minh:</b> {s.check.replace(/^Thuyết minh /, "")}</p>
      <p className="m-0 text-[13px] text-muted">Quy tắc: {s.rule}{s.rule.endsWith(".") ? "" : "."}</p>
    </div>
  );
}

function Matrix({ d, at, pick, row, setRow }: { d: ReportData; row: number; setRow: (i: number) => void } & PeriodPick) {
  const n = d.periods.length;
  return (
    <div className="overflow-x-auto">
      <table className="mt-3.5 w-full table-fixed border-separate border-spacing-0 text-sm">
        <colgroup><col className="max-sm:hidden" />{d.periods.map((p) => <col key={p.period} className="sm:w-[46px]" />)}</colgroup>
        <thead>
          <tr>
            <th scope="col" className="max-sm:hidden"><span className="sr-only">Dấu hiệu</span></th>
            {d.periods.map((p, i) => (
              <th key={p.period} scope="col" className="p-0 font-normal">
                <button type="button" aria-label={`Xem ${p.label}`} aria-pressed={i === at} onClick={() => pick(i)}
                  className={cx("min-h-9 w-full cursor-pointer rounded text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-pos", i === at ? "font-semibold text-fg" : "text-muted hover:text-fg")}>{p.label.replace(/\/20(\d\d)$/, "/$1")}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.detail.signals.map((s, r) => {
            const name = (
              <button type="button" aria-pressed={r === row} onClick={() => setRow(r)}
                className={cx("min-h-10 w-full cursor-pointer rounded pr-2.5 text-left leading-[1.3] focus-visible:outline-2 focus-visible:outline-pos sm:min-h-13.5", r === row ? "font-semibold text-fg" : "font-normal text-fg-2 hover:text-fg")}>{s.label}</button>
            );
            return (
              <Fragment key={s.key}>
                {/* Màn hẹp: tên dấu hiệu nằm trên hàng ô của nó */}
                <tr className="sm:hidden"><th scope="rowgroup" colSpan={n} className="border-t border-line p-0 text-left">{name}</th></tr>
                <tr>
                  <th scope="row" className="border-t border-line p-0 text-left max-sm:hidden">{name}</th>
                  {s.cells.map((c, i) => (
                    <td key={c.period} className="p-0 sm:border-t sm:border-line">
                      <button type="button" aria-label={`${s.label}, ${d.periods[i].label}: ${STATUS[c.status]}`} onClick={() => { setRow(r); pick(i); }}
                        className="grid h-10.5 w-full cursor-pointer place-items-center rounded text-muted focus-visible:outline-2 focus-visible:outline-pos sm:h-13.5">
                        <span className={cx("grid h-7.5 w-8.5 max-w-full place-items-center rounded-md text-xs", c.status === "flag" && "border border-notice-warn/55 bg-notice-warn/12 text-notice-warn",
                          r === row && i === at && "outline-2 outline-offset-1 outline-fg")}>
                          {c.status === "flag" ? "▲" : c.status === "na" ? "—" : <i className="size-1.5 rounded-full bg-muted opacity-70" />}
                        </span>
                      </button>
                    </td>
                  ))}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const ratioText = (v: number | null, u: Ratio["unit"]) => (v == null ? "—" : u === "pct" ? fmtWeight(v) : u === "times" ? fmtTimes(v) : `${fmtInt(v)} ngày`);
const ratioShort = (v: number, u: Ratio["unit"]) => (u === "days" ? fmtInt(v) : fmtDec2(v));
const changeText = (v: number | null, u: Ratio["unit"]) => (v == null ? "—" : u === "days" ? `${v > 0 ? "+" : ""}${fmtInt(v)}` : `${fmtSignedDec2(v)}${u === "pct" ? " đ.%" : ""}`);

/** Nhóm chỉ số nào ứng với hình nào của khóa học (FUNDAMENTAL_CHARTS): bài 5.1 và 3.4 mở tới đúng nhóm. */
const GROUP_ID: Record<string, string> = { "Sinh lời": "fin-roe", "Trả nợ": "fin-liquidity" };

function RatioChart({ r, d, at, pick }: { r: Ratio; d: ReportData } & PeriodPick) {
  const known = r.values.filter((v): v is number => v != null);
  if (!known.length) return <Missing>Chưa đủ số liệu cho chỉ số này.</Missing>;
  const all = r.reference == null ? known : [...known, r.reference];
  const pad = (Math.max(...all) - Math.min(...all)) * 0.18 || Math.abs(all[0]) * 0.1 || 1;
  const hi = Math.max(...all) + pad, lo = Math.min(...all) - pad;
  const y = (v: number) => 338 - ((v - lo) / (hi - lo)) * 296;
  return (
    <PeriodColumns periods={d.periods} at={at} pick={pick} height={380} label={`${r.label}: ${d.periods.map((p, i) => `${p.label} ${ratioText(r.values[i], r.unit)}`).join(", ")}.`}>
      {({ w, x, sel }) => (
        <>
          {r.reference != null && (
            <>
              <line x1={0} x2={w} y1={y(r.reference)} y2={y(r.reference)} stroke="var(--color-notice-warn)" strokeDasharray="4 4" />
              <text x={2} y={y(r.reference) - 6} fontSize={12} fill="var(--color-muted)">Mốc {fmtInt(r.reference)} lần</text>
            </>
          )}
          {runs(r.values).map((g) => <polyline key={g[0]} points={g.map((i) => `${x(i)},${y(r.values[i] as number)}`).join(" ")} fill="none" stroke="var(--color-fin-revenue)" strokeWidth={2.5} />)}
          {r.values.map((v, i) => {
            if (v == null) return null;
            // Số nằm phía ngoài của đường: đang lên thì ở trên bên trái, đang xuống thì ở dưới bên trái
            const before = r.values[i - 1], after = r.values[i + 1];
            const fall = before != null && before > v, slope = i > 0 && after != null && (fall ? after < v : after > v);
            return (
              <g key={i}>
                <circle cx={x(i)} cy={y(v)} r={i === sel ? 6 : 4} fill="var(--color-fin-revenue)" stroke="var(--color-surface)" strokeWidth={2} />
                <text x={x(i) - (slope ? 12 : 0)} y={y(v) + (fall ? 24 : -13)} textAnchor="middle" fontSize={12} fontWeight={i === sel ? 600 : 400}
                  fill={i === sel ? "var(--color-fg)" : "var(--color-fg-2)"} stroke="var(--color-surface)" {...HALO}>{ratioShort(v, r.unit)}</text>
              </g>
            );
          })}
        </>
      )}
    </PeriodColumns>
  );
}

function Ratios({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const [key, setKey] = useState("roe");
  const rows = d.detail.ratios;
  const cur = rows.find((r) => r.key === key) ?? rows[0];
  const groups = [...new Set(rows.map((r) => r.group))];
  const n = d.periods.length, u = unitWord(d);
  return (
    <section aria-labelledby="fin-ratios" className={LAST_BAND}>
      <h2 id="fin-ratios" className="m-0 text-lg leading-snug font-semibold tracking-[-0.01em] text-fg sm:text-xl">Chín chỉ số, so với chính công ty trong {n} {u}</h2>
      <p className="m-0 mt-1 max-w-[80ch] text-sm text-muted">Chấm cho biết số đang xem nằm ở đâu giữa mức thấp nhất (trái) và cao nhất (phải) của {n} {u}. Bấm một dòng để xem đường đi.</p>
      <div className="mt-4.5 grid grid-cols-1 gap-8 wide:grid-cols-2 wide:gap-13">
        <div className="min-w-0">
          {groups.map((g) => (
            <div key={g} id={GROUP_ID[g]} className="scroll-mt-40 rounded-lg not-first:pt-4">
              <h3 className="m-0 pb-1.5 text-[13px] font-semibold text-muted">{g}</h3>
              {rows.filter((r) => r.group === g).map((r) => {
                const pos = r.positions[at];
                return (
                  <button key={r.key} type="button" aria-pressed={r.key === cur.key} onClick={() => setKey(r.key)}
                    className={cx("grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 border-t border-line px-2.5 py-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-pos sm:h-12 sm:grid-cols-[minmax(0,1fr)_86px_86px_150px] sm:gap-x-4 sm:py-0",
                      r.key === cur.key ? "bg-surface shadow-[inset_3px_0_var(--color-pos)]" : "hover:bg-surface")}>
                    <span className="text-fg">{r.label}</span>
                    <b className="text-right text-[15px] font-semibold text-fg tabular-nums">{ratioText(r.values[at], r.unit)}</b>
                    <span className="min-w-16 text-right text-[13px] text-muted tabular-nums">{changeText(r.changes[at], r.unit)}</span>
                    <span aria-hidden="true" className="relative mx-1.5 h-4 max-sm:col-span-3 before:absolute before:inset-x-0 before:top-1.75 before:h-0.5 before:bg-line-strong">
                      {pos != null && <i className="absolute top-0.5 -ml-1.5 size-3 rounded-full bg-fin-revenue ring-2 ring-bg" style={{ left: `${pos}%` }} />}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          <p className="m-0 mt-2.5 text-[13px] text-muted">Cột thứ ba là thay đổi so với {d.mode === "year" ? "năm trước" : "cùng kỳ"}. Vị trí của chấm không nói tốt hay xấu.</p>
        </div>
        <div className="min-w-0">
          <div className={`${PLOT} wide:sticky wide:top-44`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-lg leading-snug font-semibold text-fg tabular-nums sm:text-xl">{cur.label}: {ratioText(cur.values[at], cur.unit)}</h3>
              <LessonChip id={cur.lesson} />
            </div>
            <p className="m-0 mt-1 text-sm text-muted">{cur.note}</p>
            <RatioChart r={cur} d={d} at={at} pick={pick} />
          </div>
        </div>
      </div>
    </section>
  );
}

export function HealthTab({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const signals = d.detail.signals;
  const [picked, setPicked] = useState<number | null>(null);
  // Chưa bấm dòng nào: mở sẵn dấu hiệu đầu tiên đang có ở kỳ này
  const row = picked ?? Math.max(0, signals.findIndex((s) => s.cells[at]?.status === "flag"));
  const flags = signals.filter((s) => s.cells[at]?.status === "flag").length;
  const label = d.periods[at].label;
  return (
    <>
      <Story title={flags ? `${flags} trong ${signals.length} dấu hiệu cần đọc kỹ ở ${label}` : `Không thấy dấu hiệu nào ở ${label}`}
        lead="Mỗi dấu hiệu là một câu hỏi để tra thuyết minh báo cáo, không phải kết luận về doanh nghiệp."
        below={signals[row] && <SignalDetail s={signals[row]} at={at} label={label} u={unitWord(d)} />}>
        <section aria-labelledby="fin-signals" className={PLOT}>
          <FigureHead id="fin-signals" title="Dấu hiệu nào xuất hiện, từ bao giờ">Bấm một ô để đọc dấu hiệu đó ở {unitWord(d)} đó. ▲ cần đọc kỹ, chấm là không thấy, — là chưa đủ số liệu.</FigureHead>
          <Matrix d={d} at={at} pick={pick} row={row} setRow={setPicked} />
        </section>
      </Story>
      <Ratios d={d} at={at} pick={pick} />
    </>
  );
}
