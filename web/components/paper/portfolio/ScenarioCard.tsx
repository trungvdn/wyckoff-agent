"use client";

// Phần Thử kịch bản của tab Danh mục (#85, docs/paper-trading.md#thử-kịch-bản): VN-Index đổi một mức thì danh mục ước tính đổi ra sao, và
// các mã có đi cùng nhau không. Server tính sẵn mọi nấc (wyckoff/paper/scenario.py) nên kéo thanh không gọi lại.
import { useEffect, useState } from "react";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperScenario } from "@/lib/api";
import { fmtDec1, fmtDec2, fmtGrowth, fmtInt, fmtMoney, fmtPct2, fmtPrice } from "@/lib/format";
import type { PaperScenario } from "@/lib/types";
import { Title } from "../assets/parts";
import { pnlTone } from "../labels";
import { LoadError } from "../LoadError";

const START = -10;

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
      <div aria-busy="true" className="grid gap-4 sm:gap-5 wide:grid-cols-2">
        {[0, 1].map((i) => <Card key={i} className="min-h-[440px]"><Skeleton className="h-6 w-52" /><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></Card>)}
      </div>
    );
  }
  return (
    <>
      {failed}
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-2">
        <Shock d={d} shock={shock} onShock={setShock} />
        <Together d={d} />
      </div>
    </>
  );
}

function Shock({ d, shock, onShock }: { d: PaperScenario; shock: number; onShock: (n: number) => void }) {
  const step = d.steps.find((s) => s.shock === shock);
  const ends = [d.steps[0], d.steps[d.steps.length - 1]].flatMap((s) => s?.values.map(Math.abs) ?? []);
  const max = Math.max(1, ...ends);      // thang cố định theo nấc lớn nhất: thanh dài ra đúng theo mức kéo
  return (
    <Card labelledBy="paper-shock-h" className="gap-3">
      <Title id="paper-shock-h" help="Độ nhạy là mức mã thường thay đổi khi VN-Index thay đổi 1%, tính từ 120 phiên gần nhất. Kết quả là phép nhân theo quá khứ, không phải dự báo.">Nếu VN-Index thay đổi</Title>
      {!step || d.symbols.length === 0 ? <p className="m-0 text-sm text-muted">Các mã bạn giữ chưa đủ 60 phiên giá để tính độ nhạy với VN-Index.</p> : (
        <>
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <input type="range" min={d.steps[0].shock} max={d.steps[d.steps.length - 1].shock} step={1} value={shock} onChange={(e) => onShock(Number(e.target.value))}
                aria-label="VN-Index thay đổi" aria-valuetext={`${fmtGrowth(shock)}, danh mục ${fmtMoney(step.total, true)}`} className="weight-range" style={{ "--fill": "0%" } as React.CSSProperties} />
              <div aria-hidden="true" className="flex justify-between text-xs text-muted tabular-nums">
                <span>{fmtGrowth(d.steps[0].shock)}</span><span>0%</span><span>{fmtGrowth(d.steps[d.steps.length - 1].shock)}</span>
              </div>
            </div>
            <output className={cx("w-[72px] flex-none text-right font-mono text-[22px] font-semibold tabular-nums", pnlTone(shock))}>{fmtGrowth(shock)}</output>
          </div>
          <div>
            <p className="m-0 text-sm text-muted">Danh mục ước tính thay đổi</p>
            <p className={cx("m-0 text-[28px] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-[34px]", pnlTone(step.total))}>{fmtMoney(step.total, true)}</p>
            <p className="m-0 text-sm text-muted tabular-nums max-sm:min-h-10">{fmtPct2(step.total_pct)} tài sản ròng{step.index_level != null && `, VN-Index về khoảng ${fmtPrice(step.index_level)}`}</p>
          </div>
          <table aria-labelledby="paper-shock-h" className="w-full border-collapse text-sm">
            <thead><tr className="text-xs text-muted"><th className="pb-1.5 text-left font-normal">Mã</th><th className="pb-1.5 text-right font-normal">Độ nhạy</th><th aria-hidden="true" /><th className="pb-1.5 text-right font-normal">Ảnh hưởng</th></tr></thead>
            <tbody>
              {d.symbols.map((s, i) => {
                const v = step.values[i];
                return (
                  <tr key={s.symbol} className="border-t border-line">
                    <th scope="row" className="h-10 w-11 text-left sm:w-14 font-semibold text-fg">{s.symbol}</th>
                    <td className="w-12 text-right sm:w-16 font-mono text-muted tabular-nums">{fmtDec2(s.beta)}</td>
                    <td aria-hidden="true" className="px-2 sm:px-4">
                      <span className="relative block h-3">
                        <span className="absolute inset-y-[-4px] left-1/2 w-px bg-line-strong" />
                        <span className={cx("absolute inset-y-0", v < 0 ? "right-1/2 rounded-l-[3px] bg-neg" : "left-1/2 rounded-r-[3px] bg-pos")} style={{ width: `${(Math.abs(v) / max) * 50}%` }} />
                      </span>
                    </td>
                    <td className={cx("w-[104px] text-right font-mono whitespace-nowrap max-sm:text-[13px] tabular-nums sm:w-[128px]", pnlTone(v))}>{fmtMoney(v, true)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {d.missing.length > 0 && <p className="m-0 text-xs text-muted">Chưa tính {d.missing.join(", ")} vì chưa đủ 60 phiên giá.</p>}
          <p className="m-0 text-xs text-muted">Phép nhân theo 120 phiên gần nhất, không phải dự báo.</p>
        </>
      )}
    </Card>
  );
}

function Together({ d }: { d: PaperScenario }) {
  const { symbols, matrix, top } = d.correlation;
  return (
    <Card labelledBy="paper-together-h" className="gap-3">
      <Title id="paper-together-h" help="Tương quan thay đổi giá từng phiên trong 120 phiên gần nhất.">Các mã có đi cùng nhau không</Title>
      {!top ? <p className="m-0 text-sm text-muted">{d.held < 2 ? "Cần giữ từ hai mã trở lên để so sánh." : "Các mã chưa đủ 60 phiên giá chung để so sánh."}</p> : (
        <>
          <p className="m-0 text-sm text-muted">1,00 là luôn cùng chiều, 0 là không liên quan, số âm là ngược chiều.</p>
          <table aria-labelledby="paper-together-h" className="w-full table-fixed border-separate border-spacing-0.5 text-center font-mono text-[11px] tabular-nums sm:text-[13px]">
            <thead><tr><td />{symbols.map((s) => <th key={s} scope="col" className="h-7 font-semibold text-muted">{s}</th>)}</tr></thead>
            <tbody>
              {symbols.map((s, i) => (
                <tr key={s}>
                  <th scope="row" className="text-left font-semibold text-muted">{s}</th>
                  {symbols.map((t, j) => {
                    const c = matrix[i][j];
                    return (
                      <td key={t} title={i === j ? undefined : `${s} và ${t}: ${fmtDec2(c)}`} className={cx("h-9 rounded-[3px] sm:h-11", c == null ? "text-faint" : "text-fg")}
                        style={c == null ? undefined : { background: `color-mix(in srgb, var(${c < 0 ? "--color-alloc-2" : "--color-alloc-1"}) ${Math.round(Math.abs(c) * 50 + 4)}%, transparent)` }}>
                        {i === j ? <><span aria-hidden="true">·</span><span className="sr-only">cùng mã</span></> : fmtDec2(c)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="m-0 text-sm text-fg">{top.value > 0 ? <>{top.a} và {top.b} đi cùng nhau nhiều nhất (<span className="tabular-nums">{fmtDec2(top.value)}</span>).</> : "Không có cặp mã nào cùng chiều trong 120 phiên gần nhất."}</p>
          {d.held > symbols.length && <p className="m-0 text-xs text-muted">Bảng gồm {fmtInt(symbols.length)} mã có giá trị lớn nhất.</p>}
        </>
      )}
      {d.effective != null && d.held > 1 && (
        <p className="m-0 text-sm text-muted tabular-nums">Bạn giữ {fmtInt(d.held)} mã. Xét theo tỷ trọng, mức phân tán tương đương {fmtDec1(d.effective)} mã chia đều.</p>
      )}
    </Card>
  );
}
