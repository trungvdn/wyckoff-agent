"use client";

// Phần Thử kịch bản của tab Danh mục (#85, docs/paper-trading.md#thử-kịch-bản): VN-Index đổi một mức thì danh mục ước tính đổi ra sao, và
// các mã có biến động cùng nhau không. Server tính sẵn mọi nấc (wyckoff/paper/scenario.py) nên kéo thanh không gọi lại.
import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperScenario } from "@/lib/api";
import { fmtDec2, fmtGrowth, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import type { PaperScenario } from "@/lib/types";
import { pnlTone } from "../labels";
import { LoadError } from "../LoadError";
import { PRIVATE } from "./chrome";
import { BOX, Choices, Heading, PAD, Panel, SPLIT } from "./parts";

const START = -5;
const QUICK = [-10, -5, 0, 5, 10] as const;

export function ScenarioCard({ account, visit }: { account: string | null; visit: number }) {
  const [d, setD] = useState<PaperScenario | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shock, setShock] = useState(START);
  useEffect(() => {
    const ctl = new AbortController();
    getPaperScenario(account, ctl.signal).then((x) => { setD(x); setError(false); }).catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
  }, [account, visit, retry]);
  const failed = error && <LoadError message={d ? "Chưa cập nhật được. Bên dưới là số của lần tính trước." : "Không tính được kịch bản."} onRetry={() => { setError(false); setRetry((n) => n + 1); }} />;
  if (!d) {
    return failed || (
      <div aria-busy="true" className={SPLIT}>
        {[0, 1].map((i) => <Panel key={i} className={cx(PAD, "flex min-h-[440px] flex-col gap-4")}><Skeleton className="h-6 w-52 max-w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-60 w-full" /></Panel>)}
      </div>
    );
  }
  return <>{failed}<div className={SPLIT}><Shock d={d} shock={shock} onShock={setShock} /><Together d={d} /></div></>;
}

function Shock({ d, shock, onShock }: { d: PaperScenario; shock: number; onShock: (n: number) => void }) {
  const step = d.steps.find((s) => s.shock === shock);
  const ok = step && d.symbols.length > 0;
  const lo = d.steps[0]?.shock ?? 0, hi = d.steps[d.steps.length - 1]?.shock ?? 0;
  const max = Math.max(1, ...(step?.values ?? []).map(Math.abs));
  return (
    <Panel aria-labelledby="paper-shock-h" className={PAD}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Heading id="paper-shock-h">Nếu VN-Index thay đổi</Heading>
        {ok && <Choices label="Mức thay đổi nhanh" options={QUICK} value={shock} text={fmtGrowth} onPick={onShock} />}
      </div>
      {!ok ? <p className="m-0 mt-3 text-sm text-muted">Các mã bạn giữ chưa đủ 60 phiên giá để tính độ nhạy với VN-Index.</p> : (
        <>
          <div className={cx(BOX, "my-3.5")}>
            <div className="flex items-center justify-between gap-3"><span className="text-[13px] text-muted">Biến động giả định</span><output className={cx("font-bold tabular-nums", pnlTone(shock))}>{fmtGrowth(shock)}</output></div>
            <input type="range" min={lo} max={hi} step={1} value={shock} onChange={(e) => onShock(Number(e.target.value))} aria-label="Mức thay đổi VN-Index"
              aria-valuetext={fmtGrowth(shock)} className="weight-range mt-1.5" style={{ "--fill": `${((shock - lo) / (hi - lo || 1)) * 100}%` } as CSSProperties} />
            <div aria-hidden="true" className="flex justify-between text-xs text-muted tabular-nums"><span>{fmtGrowth(lo)}</span><span>0%</span><span>{fmtGrowth(hi)}</span></div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <p className="m-0 text-[13px] text-muted">Thay đổi tài sản</p>
              <p className={cx("m-0 text-[25px] leading-snug font-bold tracking-tight whitespace-nowrap tabular-nums", pnlTone(step.total), PRIVATE)}>{fmtMoney(step.total, true)} <span className="text-[13px] font-medium tracking-normal">{fmtPct2(step.total_pct)}</span></p>
            </div>
            <div>
              <p className="m-0 text-[13px] text-muted">Tài sản giả định</p>
              <p className={cx("m-0 text-[17px] leading-relaxed font-semibold whitespace-nowrap text-fg tabular-nums", PRIVATE)}>{fmtMoney(step.nav)}</p>
            </div>
          </div>
          <table aria-labelledby="paper-shock-h" className="mt-3 w-full border-collapse text-[13px] sm:text-sm">
            <thead><tr className="text-xs text-muted"><th scope="col" className="pb-1 text-left font-normal">Mã</th><th scope="col" className="pb-1 text-left font-normal">Beta</th><td aria-hidden="true" /><th scope="col" className="pb-1 text-right font-normal">Ảnh hưởng</th></tr></thead>
            <tbody>
              {d.symbols.map((s, i) => {
                const v = step.values[i];
                return (
                  <tr key={s.symbol}>
                    <th scope="row" className="h-10 w-11 text-left font-semibold text-fg sm:w-16">{s.symbol}</th>
                    <td className="w-10 text-muted tabular-nums sm:w-14">{fmtDec2(s.beta)}</td>
                    <td aria-hidden="true" className="px-1 sm:px-3">
                      <span className={cx("relative block h-2.5", PRIVATE)}>
                        <span className="absolute -inset-y-2 left-1/2 w-px bg-line-strong" />
                        <span className={cx("absolute inset-y-0 rounded-[3px]", v < 0 ? "right-1/2 bg-neg" : "left-1/2 bg-pos")} style={{ width: `${(Math.abs(v) / max) * 48}%` }} />
                      </span>
                    </td>
                    <td className={cx("w-[100px] text-right font-semibold whitespace-nowrap tabular-nums sm:w-[132px]", pnlTone(v))}><span className={cx("inline-block", PRIVATE)}>{fmtMoney(v, true)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {d.missing.length > 0 && <p className="m-0 mt-3 text-xs text-muted">Chưa tính {d.missing.join(", ")} vì chưa đủ 60 phiên giá.</p>}
          <p className="m-0 mt-4 text-xs text-muted">Ảnh hưởng = giá trị vị thế × độ nhạy (Beta) × mức đổi của chỉ số. Tiền mặt giữ nguyên. Đây là mô phỏng, không phải dự báo.</p>
        </>
      )}
    </Panel>
  );
}

/** Câu đọc hệ số tương quan của một cặp mã. */
const meaning = (c: number) => (Math.abs(c) < 0.1 ? "Hệ số gần 0 cho thấy hai mã hầu như không biến động theo nhau trong giai đoạn này."
  : `Hệ số ${c > 0 ? "dương" : "âm"} cho thấy hai mã có xu hướng biến động ${c > 0 ? "cùng" : "ngược"} chiều trong giai đoạn này.`);

function Together({ d }: { d: PaperScenario }) {
  const { symbols, matrix, top } = d.correlation;
  const [picked, setPicked] = useState<{ a: string; b: string } | null>(null);
  const read = (p: { a: string; b: string } | null) => (p ? matrix[symbols.indexOf(p.a)]?.[symbols.indexOf(p.b)] ?? null : null);
  const pair = read(picked) != null ? picked : top;      // bán hết một mã của cặp đang xem thì về cặp cao nhất
  const value = read(pair);
  const negative = matrix.some((r) => r.some((c) => c != null && c < 0));
  return (
    <Panel aria-labelledby="paper-together-h" className={PAD}>
      <Heading id="paper-together-h">Các mã biến động cùng nhau?</Heading>
      {!top || !pair || value == null ? <p className="m-0 mt-3 text-sm text-muted">{d.held < 2 ? "Cần giữ từ hai mã trở lên để so sánh." : "Các mã chưa đủ 60 phiên giá chung để so sánh."}</p> : (
        <>
          <p className="m-0 mt-1 text-[13px] text-muted">Tương quan lợi suất · 120 phiên gần nhất</p>
          <div role="group" aria-label="Hệ số tương quan từng cặp mã" className="my-4 grid gap-1 text-[11px] tabular-nums sm:text-xs" style={{ gridTemplateColumns: `repeat(${symbols.length + 1}, minmax(0, 1fr))` }}>
            <span />
            {symbols.map((s) => <b key={s} aria-hidden="true" className="grid min-h-8 place-items-center font-semibold text-fg">{s}</b>)}
            {symbols.map((s, i) => (
              <Fragment key={s}>
                <b aria-hidden="true" className="grid min-h-10 place-items-center font-semibold text-fg">{s}</b>
                {symbols.map((t, j) => {
                  const c = matrix[i][j];
                  if (c == null) return <span key={t} aria-hidden="true" title={i === j ? undefined : `${s} và ${t}: chưa đủ dữ liệu`} className="grid min-h-10 place-items-center text-muted">—</span>;
                  const on = (pair.a === s && pair.b === t) || (pair.a === t && pair.b === s);
                  return (
                    <button key={t} type="button" aria-pressed={on} aria-label={`${s} và ${t}: ${fmtDec2(c)}`} onClick={() => setPicked({ a: s, b: t })}
                      className={cx("grid min-h-10 cursor-pointer place-items-center rounded-md text-fg hover:outline hover:outline-pos focus-visible:outline-2 focus-visible:outline-pos", on && "outline outline-fg")}
                      style={{ background: tint(c) }}>{fmtDec2(c)}</button>
                  );
                })}
              </Fragment>
            ))}
          </div>
          <div className="flex items-center gap-2.5 text-xs text-muted"><span>Gần 0</span><span aria-hidden="true" className="h-1.5 flex-1 rounded" style={{ background: `linear-gradient(to right, ${tint(0)}, ${tint(1)})` }} /><span>Gần +1</span></div>
          <div className={cx(BOX, "my-3.5")} aria-live="polite">
            <b className="font-semibold tabular-nums">{pair.a} × {pair.b}<span className="ml-3">{fmtDec2(value)}</span></b>
            <p className="m-0 mt-1 text-[13px] text-muted">{meaning(value)}</p>
          </div>
          <p className="m-0 text-xs text-muted">Chọn từng ô để đối chiếu hai mã. {negative && "Ô màu khác là cặp có hệ số âm. "}{d.held > symbols.length && `Bảng gồm ${fmtInt(symbols.length)} mã có giá trị lớn nhất. `}Tương quan quá khứ không dự báo biến động tương lai.</p>
        </>
      )}
    </Panel>
  );
}

const tint = (c: number) => `color-mix(in srgb, var(${c < 0 ? "--color-alloc-2" : "--color-alloc-1"}) ${Math.round(Math.abs(c) * 55 + 6)}%, transparent)`;
