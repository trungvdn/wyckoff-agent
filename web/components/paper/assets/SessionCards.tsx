"use client";

// Lãi lỗ từng phiên (lịch màu hoặc bảng) và mức độ rủi ro trong kỳ đang chọn.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { fmtChangeCell, fmtDate, fmtDec2, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtShare1 } from "@/lib/format";
import type { PaperAssetDay, PaperAssets } from "@/lib/types";
import { pnlTone } from "../labels";
import { Segmented, Title } from "./parts";

const DAY_MS = 86_400_000;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6"];

/** Thứ Hai của tuần (ISO) và thứ tự ngày trong tuần, 0 là thứ Hai. */
function weekOf(iso: string): { week: string; dow: number } {
  const t = Date.parse(`${iso}T00:00:00Z`);
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return { week: new Date(t - dow * DAY_MS).toISOString().slice(0, 10), dow };
}

export function SessionsCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const [view, setView] = useState<"calendar" | "table">("calendar");
  return (
    <Card labelledBy="paper-assets-daily-h" className="gap-4 wide:col-span-7">
      <CardHeader>
        <Title id="paper-assets-daily-h" help="Thay đổi của tài sản ròng cuối mỗi phiên so với phiên trước, theo giá đóng cửa; phiên mới nhất theo giá mới nhất.">
          Lãi lỗ từng phiên
        </Title>
        <Segmented label="Cách xem" value={view} onChange={setView} options={[{ id: "calendar", label: "Lịch" }, { id: "table", label: "Bảng" }]} />
      </CardHeader>
      <div className={cx("flex min-h-0 flex-1 flex-col transition-opacity", dim && "opacity-60")}>
        {d.daily.length === 0 ? <p className="m-0 text-sm text-muted">Chưa có phiên nào trong kỳ. Số liệu có sau khi phiên đóng cửa.</p>
          : view === "calendar" ? <Calendar rows={d.daily} /> : <SessionTable rows={d.daily} />}
      </div>
    </Card>
  );
}

/** Lịch: mỗi cột một tuần, mỗi hàng một thứ; đậm nhạt theo % so với phiên biến động mạnh nhất kỳ. Trình đọc màn hình và
 *  bàn phím dùng cách xem Bảng (cùng số liệu). */
function Calendar({ rows }: { rows: PaperAssetDay[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<PaperAssetDay | null>(null);
  const { weeks, cells, max } = useMemo(() => {
    const m = new Map<string, PaperAssetDay>();
    const w = new Set<string>();
    for (const r of rows) {
      const { week, dow } = weekOf(r.date);
      w.add(week);
      m.set(`${week}${dow}`, r);
    }
    return { weeks: [...w].sort(), cells: m, max: Math.max(0.01, ...rows.map((r) => Math.abs(r.change_pct ?? 0))) };
  }, [rows]);
  // Kỳ dài thì cuộn ngang, mở ở tuần mới nhất. Bề rộng cột chia đúng 8 tuần (điện thoại), 14 tuần một khung và cuộn dừng
  // ở đầu cột: không cắt giữa ô làm mất dấu của số
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, [weeks]);
  const shown = pick && rows.includes(pick) ? pick : rows[0];
  const pad = Math.max(0, 6 - weeks.length);
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <div className="flex gap-1.5">
        <div aria-hidden="true" className="grid flex-none grid-rows-[1.125rem_repeat(5,minmax(0,1fr))] gap-[3px] text-xs text-muted">
          <span />
          {WEEKDAYS.map((x) => <span key={x} className="self-center">{x}</span>)}
        </div>
        <div ref={scroller} className="min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto">
          <div role="img" aria-label={`Lịch lãi lỗ ${fmtInt(rows.length)} phiên, chọn cách xem Bảng để đọc từng phiên`}
            className="grid auto-cols-[minmax(calc((100%-21px)/8),1fr)] grid-flow-col grid-rows-[1.125rem_repeat(5,auto)] gap-[3px] sm:auto-cols-[minmax(calc((100%-39px)/14),1fr)]">
            {weeks.map((w, i) => {
              const month = w.slice(5, 7);
              return [
                <span key={w} className="w-full snap-start overflow-visible text-xs whitespace-nowrap text-muted">{i === 0 || weeks[i - 1].slice(5, 7) !== month ? `Th${Number(month)}` : ""}</span>,
                ...WEEKDAYS.map((_, k) => {
                  const r = cells.get(`${w}${k}`);
                  if (!r) return <span key={w + k} className="h-9 rounded bg-sunken sm:h-12" />;
                  const pct = r.change_pct ?? 0;
                  const flat = Math.abs(pct) < 0.05;
                  const tint = flat ? 0 : Math.round(14 + (Math.abs(pct) / max) * 36);
                  return (
                    <span key={w + k} onMouseEnter={() => setPick(r)} onClick={() => setPick(r)}
                      style={{ backgroundColor: `color-mix(in srgb, var(--color-${pct > 0 ? "pos" : "neg"}) ${tint}%, var(--color-surface))` }}
                      className={cx("grid h-9 cursor-default place-items-center rounded border font-mono text-[10px] font-medium sm:text-[11px] text-fg tabular-nums sm:h-12",
                        shown === r ? "border-fg-2" : "border-line")}>
                      {fmtChangeCell(pct)}
                    </span>
                  );
                }),
              ];
            })}
            {Array.from({ length: pad }, (_, i) => [<span key={`p${i}`} />, ...WEEKDAYS.map((x) => <span key={`p${i}${x}`} className="h-9 rounded bg-sunken sm:h-12" />)])}
          </div>
        </div>
      </div>
      <p className="m-0 min-h-10 text-[13px] text-muted sm:min-h-5">
        <span className="font-semibold text-fg tabular-nums">{fmtDate(shown.date)}</span>{" "}
        <span className={cx("font-mono tabular-nums", pnlTone(shown.change))}>{fmtPnl(shown.change, shown.change_pct)}</span>
        {shown.index_change_pct != null && <>, VN-Index <span className="font-mono whitespace-nowrap tabular-nums">{fmtPct2(shown.index_change_pct)}</span></>}
      </p>
    </div>
  );
}

function SessionTable({ rows }: { rows: PaperAssetDay[] }) {
  const th = "sticky top-0 bg-surface pb-2 text-right font-medium whitespace-nowrap first:text-left";
  const td = "border-t border-line py-2 pl-3 text-right font-mono whitespace-nowrap tabular-nums";
  return (
    <div className="h-[300px] overflow-auto" tabIndex={0} role="region" aria-label="Bảng lãi lỗ từng phiên">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead><tr className="text-xs text-muted"><th className={th}>Phiên</th><th className={cx(th, "max-sm:hidden")}>Tài sản cuối phiên</th><th className={th}>Thay đổi</th><th className={th}>%</th><th className={th}>VN-Index</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.date}>
              <td className="border-t border-line py-2 text-muted tabular-nums">{fmtDate(r.date)}</td>
              <td className={cx(td, "text-fg max-sm:hidden")}>{fmtMoney(r.nav)}</td>
              <td className={cx(td, pnlTone(r.change))}>{fmtMoney(r.change, true)}</td>
              <td className={cx(td, pnlTone(r.change))}>{fmtPct2(r.change_pct)}</td>
              <td className={cx(td, "text-fg-2")}>{fmtPct2(r.index_change_pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RiskCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const r = d.risk;
  const few = `Cần ít nhất ${fmtInt(r.min_sessions)} phiên, kỳ này có ${fmtInt(r.sessions)}.`;
  const share = fmtShare1;
  return (
    <Card labelledBy="paper-assets-risk-h" className="gap-4 wide:col-span-5">
      <CardHeader>
        <Title id="paper-assets-risk-h" help="Mô tả tài khoản đã dao động thế nào trong kỳ đang chọn, tính từ thay đổi từng phiên. Không dự báo các phiên sau.">Mức độ rủi ro</Title>
        <span className="text-[13px] text-muted tabular-nums">{fmtInt(r.sessions)} phiên trong kỳ</span>
      </CardHeader>
      <dl className={cx("m-0 flex flex-col transition-opacity", dim && "opacity-60")}>
        <Item label="Biến động quy năm" value={share(r.volatility_pct)}
          note={r.volatility_pct == null ? few : `${r.index_volatility_pct == null ? "" : `VN-Index cùng kỳ ${share(r.index_volatility_pct)}. `}Số càng lớn, tài sản lên xuống càng mạnh.`} />
        <Item label="Độ nhạy với VN-Index (beta)" value={fmtDec2(r.beta)}
          note={r.beta == null ? (r.sessions < r.min_sessions ? few : "Chưa đủ dữ liệu VN-Index trong kỳ.") : `Khi VN-Index đổi 1%, tài khoản đổi trung bình ${fmtDec2(Math.abs(r.beta))}% ${r.beta < 0 ? "ngược chiều" : "cùng chiều"}.`} />
        <Item label="Phiên tăng" value={`${fmtInt(r.up)} / ${fmtInt(r.sessions)}`} note={r.up_pct == null ? "Chưa có phiên nào trong kỳ." : `Chiếm ${share(r.up_pct)} số phiên trong kỳ.`} />
        <Item label="Phiên tốt nhất" value={fmtPct2(r.best?.pct)} tone={r.best ? pnlTone(r.best.pct) : undefined} note={r.best ? `Ngày ${fmtDate(r.best.date)}` : "—"} />
        <Item label="Phiên xấu nhất" value={fmtPct2(r.worst?.pct)} tone={r.worst ? pnlTone(r.worst.pct) : undefined} note={r.worst ? `Ngày ${fmtDate(r.worst.date)}` : "—"} />
      </dl>
    </Card>
  );
}

function Item({ label, value, note, tone = "text-fg" }: { label: string; value: ReactNode; note: string; tone?: string }) {
  return (
    <div className="border-t border-line py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-sm font-medium text-fg">{label}</dt>
        <dd className={cx("m-0 font-mono text-base font-semibold tabular-nums", tone)}>{value}</dd>
      </div>
      <dd className="m-0 text-[13px] text-muted tabular-nums">{note}</dd>
    </div>
  );
}
