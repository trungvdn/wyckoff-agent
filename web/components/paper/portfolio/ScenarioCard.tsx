"use client";

// Phần Thử kịch bản của tab Danh mục (#85, docs/paper-trading.md#thử-kịch-bản): VN-Index đổi một mức thì danh mục ước tính đổi ra sao, và
// các mã có biến động cùng nhau không. Server tính sẵn mọi nấc (wyckoff/paper/scenario.py) nên kéo thanh không gọi lại.
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperScenario } from "@/lib/api";
import { fmtDec2, fmtGrowth, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import type { PaperScenario } from "@/lib/types";
import { pnlTone } from "../labels";
import { LoadError } from "../LoadError";
import { PRIVATE } from "./chrome";
import { SheetHead, SymbolCell } from "./parts";
import css from "./Portfolio.module.css";

const START = -5;
const QUICK = [-10, -5, 0, 5, 10] as const;

type Names = Map<string, string>;

export function ScenarioCard({ account, visit, names, onBack }: { account: string | null; visit: number; names: Names; onBack: () => void }) {
  const [d, setD] = useState<PaperScenario | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shock, setShock] = useState(START);
  useEffect(() => {
    const ctl = new AbortController();
    getPaperScenario(account, ctl.signal).then((x) => { setD(x); setError(false); }).catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
  }, [account, visit, retry]);
  const failed = error && <LoadError className="mb-3" message={d ? "Chưa cập nhật được. Bên dưới là số của lần tính trước." : "Không tính được kịch bản."} onRetry={() => { setError(false); setRetry((n) => n + 1); }} />;
  if (!d) {
    return (
      <section aria-labelledby="paper-shock-h" aria-busy={!failed} className={cx(css.sheet, css.split)}>
        <div className={css.main}>
          <SheetHead id="paper-shock-h" title="Nếu VN-Index thay đổi" onBack={onBack} />
          {failed || <div className="flex min-h-[440px] flex-col gap-5 pt-1"><Skeleton className="h-10 w-full" /><Skeleton className="h-14 w-full" />{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[52px] w-full" />)}</div>}
        </div>
        <div className={css.rules}>{!failed && <div className="flex flex-col gap-4"><Skeleton className="h-5 w-48" /><Skeleton className="h-60 w-full" /><Skeleton className="h-16 w-full" /></div>}</div>
      </section>
    );
  }
  return (
    <div className={cx(css.sheet, css.split)}>
      <Shock d={d} shock={shock} onShock={setShock} names={names} onBack={onBack} failed={failed} />
      <Together d={d} />
    </div>
  );
}

function Shock({ d, shock, onShock, names, onBack, failed }: { d: PaperScenario; shock: number; onShock: (n: number) => void; names: Names; onBack: () => void; failed: ReactNode }) {
  const step = d.steps.find((s) => s.shock === shock);
  const ok = step && d.symbols.length > 0;
  const lo = d.steps[0]?.shock ?? 0, hi = d.steps[d.steps.length - 1]?.shock ?? 0;
  const max = Math.max(1, ...(step?.values ?? []).map(Math.abs));
  return (
    <section aria-labelledby="paper-shock-h" className={css.main}>
      <SheetHead id="paper-shock-h" title="Nếu VN-Index thay đổi" onBack={onBack}>
        {ok && (
          <div role="group" aria-label="Mức thay đổi nhanh" className={css.spans}>
            {QUICK.map((n) => <button key={n} type="button" aria-pressed={n === shock} onClick={() => onShock(n)}>{fmtGrowth(n)}</button>)}
          </div>
        )}
      </SheetHead>
      {failed}
      {!ok ? <p className={css.footnote}>Các mã bạn giữ chưa đủ 60 phiên giá để tính độ nhạy với VN-Index.</p> : (
        <>
          <input type="range" min={lo} max={hi} step={1} value={shock} onChange={(e) => onShock(Number(e.target.value))} aria-label="Mức thay đổi VN-Index"
            aria-valuetext={fmtGrowth(shock)} className="weight-range" style={{ "--fill": `${((shock - lo) / (hi - lo || 1)) * 100}%` } as CSSProperties} />
          <div aria-hidden="true" className={css.scale}><span>{fmtGrowth(lo)}</span><span>0%</span><span>{fmtGrowth(hi)}</span></div>
          <dl className={css.figures}>
            <div><dt>Biến động giả định</dt><dd><output className={pnlTone(shock)}>{fmtGrowth(shock)}</output></dd></div>
            <div><dt>Thay đổi tài sản</dt><dd className={cx(pnlTone(step.total), PRIVATE)}>{fmtMoney(step.total, true)} <small>{fmtPct2(step.total_pct)}</small></dd></div>
            <div><dt>Tài sản giả định</dt><dd className={PRIVATE}>{fmtMoney(step.nav)}</dd></div>
          </dl>
          <table aria-labelledby="paper-shock-h" className={css.effects}>
            <thead><tr><th scope="col">Mã</th><th scope="col">Beta</th><td aria-hidden="true" /><th scope="col">Ảnh hưởng</th></tr></thead>
            <tbody>
              {d.symbols.map((s, i) => {
                const v = step.values[i];
                return (
                  <tr key={s.symbol}>
                    <th scope="row"><SymbolCell symbol={s.symbol} name={names.get(s.symbol)} /></th>
                    <td>{fmtDec2(s.beta)}</td>
                    <td aria-hidden="true"><span className={cx(css.bar, PRIVATE)}><i className={v < 0 ? "right-1/2 bg-neg" : "left-1/2 bg-pos"} style={{ width: `${(Math.abs(v) / max) * 48}%` }} /></span></td>
                    <td className={pnlTone(v)}><span className={cx("inline-block", PRIVATE)}>{fmtMoney(v, true)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={css.footnote}>{d.missing.length > 0 && `Chưa tính ${d.missing.join(", ")} vì chưa đủ 60 phiên giá. `}Ảnh hưởng = giá trị vị thế × độ nhạy (Beta) × mức đổi của chỉ số. Tiền mặt giữ nguyên. Đây là mô phỏng, không phải dự báo.</p>
        </>
      )}
    </section>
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
    <section aria-labelledby="paper-together-h" className={css.rules}>
      <div className={css.rulesHead}><h2 id="paper-together-h">Các mã biến động cùng nhau?</h2></div>
      {!top || !pair || value == null ? <p className={css.footnote}>{d.held < 2 ? "Cần giữ từ hai mã trở lên để so sánh." : "Các mã chưa đủ 60 phiên giá chung để so sánh."}</p> : (
        <>
          <p className={cx(css.dim, "m-0 mt-2")}>Tương quan lợi suất · 120 phiên gần nhất</p>
          <div role="group" aria-label="Hệ số tương quan từng cặp mã" className={css.matrix} style={{ gridTemplateColumns: `repeat(${symbols.length + 1}, minmax(0, 1fr))` }}>
            <span />
            {symbols.map((s) => <b key={s} aria-hidden="true">{s}</b>)}
            {symbols.map((s, i) => (
              <Fragment key={s}>
                <b aria-hidden="true">{s}</b>
                {symbols.map((t, j) => {
                  const c = matrix[i][j];
                  if (c == null) return <span key={t} aria-hidden="true" title={i === j ? undefined : `${s} và ${t}: chưa đủ dữ liệu`}>—</span>;
                  const on = (pair.a === s && pair.b === t) || (pair.a === t && pair.b === s);
                  return <button key={t} type="button" aria-pressed={on} aria-label={`${s} và ${t}: ${fmtDec2(c)}`} onClick={() => setPicked({ a: s, b: t })} style={{ background: tint(c) }}>{fmtDec2(c)}</button>;
                })}
              </Fragment>
            ))}
          </div>
          <div className={css.ramp}><span>Gần 0</span><i aria-hidden="true" style={{ background: `linear-gradient(to right, ${tint(0)}, ${tint(1)})` }} /><span>Gần +1</span></div>
          <div className={css.pair} aria-live="polite"><b>{pair.a} × {pair.b}<span>{fmtDec2(value)}</span></b>{meaning(value)}</div>
          <p className={css.footnote}>Chọn từng ô để đối chiếu hai mã. {negative && "Ô màu khác là cặp có hệ số âm. "}{d.held > symbols.length && `Bảng gồm ${fmtInt(symbols.length)} mã có giá trị lớn nhất. `}Tương quan quá khứ không dự báo biến động tương lai.</p>
        </>
      )}
    </section>
  );
}

/** Nền ô theo độ lớn hệ số; dừng ở 46% để chữ trên ô vẫn rõ. */
const tint = (c: number) => `color-mix(in srgb, var(${c < 0 ? "--color-alloc-2" : "--color-hold-accent"}) ${Math.round(Math.abs(c) * 40 + 6)}%, transparent)`;
