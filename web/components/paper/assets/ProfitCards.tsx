"use client";

// Nguồn gốc lãi lỗ từ lúc mở tài khoản: biểu đồ bậc thang cộng dồn (đã chốt, tạm tính, phí thuế, lãi vay -> tổng) và
// lãi lỗ theo từng mã. Số tiền do API trả; ở đây chỉ đặt vị trí thanh.
import { useState } from "react";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { fmtMoney, fmtPct2, fmtPnl, fmtSignedMillions } from "@/lib/format";
import type { PaperAssets } from "@/lib/types";
import { pnlTone } from "../labels";
import { Title } from "./parts";

const signedTone = (x: number) => (x === 0 ? "text-muted" : pnlTone(x));

export function BridgeCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const t = d.attribution;
  const steps = t.rows.map((r, i) => {
    const from = t.rows.slice(0, i).reduce((n, x) => n + x.value, 0);
    return { ...r, from, to: from + r.value, sum: false };
  });
  const bars = [...steps, { key: "total", label: "Tổng lãi/lỗ", value: t.total, from: 0, to: t.total, sum: true }];
  const hi = Math.max(0, ...bars.map((b) => Math.max(b.from, b.to)));
  const lo = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to)));
  const y = (v: number) => (hi === lo ? 50 : ((hi - v) / (hi - lo)) * 100);
  return (
    <Card labelledBy="paper-assets-attr-h" className="gap-4 wide:col-span-7">
      <CardHeader>
        <Title id="paper-assets-attr-h" help="Lãi/lỗ đã chốt và tạm tính tính theo giá khớp, chưa trừ phí; phí, thuế và lãi vay Margin tách riêng. Cộng lại bằng tài sản ròng trừ vốn ban đầu.">
          Từ vốn ban đầu tới hôm nay
        </Title>
        <span className="text-[13px] text-muted tabular-nums">Vốn {fmtMoney(d.kpi.capital)}, phí tách riêng</span>
      </CardHeader>
      <div className={cx("flex flex-1 flex-col gap-3 transition-opacity", dim && "opacity-60")}>
        {/* Chừa 24px trên dưới cho số nằm ngoài thanh */}
        <div className="relative min-h-[220px] flex-1" aria-hidden="true">
          <div className="absolute inset-x-0 inset-y-6">
            <span className="absolute inset-x-0 border-t border-line-strong" style={{ top: `${y(0)}%` }} />
            <div className="absolute inset-0 grid grid-cols-5">
              {bars.map((b, i) => {
                const top = Math.min(y(b.from), y(b.to));
                return (
                  <div key={b.key} className="relative">
                    <span className={cx("absolute inset-x-[20%] min-h-0.5 rounded-[3px]", b.value > 0 ? "bg-pos" : b.value < 0 ? "bg-neg" : "bg-faint", !b.sum && "opacity-65")}
                      style={{ top: `${top}%`, height: `${Math.abs(y(b.from) - y(b.to))}%` }} />
                    {i < steps.length - 1 && <span className="absolute left-[80%] w-[40%] border-t border-dashed border-faint" style={{ top: `${y(b.to)}%` }} />}
                    <span className={cx("absolute inset-x-0 text-center font-mono text-[11px] font-semibold whitespace-nowrap text-fg tabular-nums sm:text-[13px]", b.value >= 0 && "-translate-y-full")}
                      style={{ top: b.value >= 0 ? `calc(${top}% - 4px)` : `calc(${Math.max(y(b.from), y(b.to))}% + 4px)` }}>
                      <span className="hidden sm:inline">{fmtMoney(b.value, true)}</span>
                      <span className="sm:hidden">{fmtSignedMillions(b.value)}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <dl className="m-0 grid grid-cols-5 text-center text-[11px] leading-tight text-muted sm:text-[13px]">
          {bars.map((b) => (
            <div key={b.key} className="px-1">
              <dt className={cx(b.sum && "font-semibold text-fg")}>{b.label}</dt>
              <dd className={b.sum ? cx("m-0 mt-1 font-mono font-semibold tabular-nums", pnlTone(b.value)) : "sr-only"}>{b.sum ? fmtPct2(t.total_pct) : fmtMoney(b.value, true)}</dd>
            </div>
          ))}
        </dl>
        <p className="sr-only">Tổng lãi lỗ {fmtPnl(t.total, t.total_pct)}</p>
      </div>
    </Card>
  );
}

export function SymbolProfitCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const rows = d.attribution.by_symbol;
  const [pick, setPick] = useState<string | null>(null);
  const hi = Math.max(0, ...rows.map((r) => r.total));
  const lo = Math.min(0, ...rows.map((r) => r.total));
  const span = hi - lo || 1;
  const zero = (-lo / span) * 100;
  const hit = rows.find((r) => r.symbol === pick);
  return (
    <Card labelledBy="paper-assets-symbols-h" className="gap-4 wide:col-span-5">
      <CardHeader>
        <Title id="paper-assets-symbols-h">Lãi lỗ theo từng mã</Title>
        <span className="text-[13px] text-muted">Đã gồm phí, thuế</span>
      </CardHeader>
      <ul className={cx("m-0 flex max-h-[290px] list-none flex-col overflow-y-auto p-0 transition-opacity", dim && "opacity-60")}>
        {rows.map((r) => (
          <li key={r.symbol}>
            <button type="button" aria-pressed={pick === r.symbol} onMouseEnter={() => setPick(r.symbol)} onFocus={() => setPick(r.symbol)} onClick={() => setPick(r.symbol)}
              className={cx("grid min-h-10 w-full sm:min-h-9 cursor-pointer grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded px-1 text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos", pick === r.symbol && "bg-raised/60")}>
              <span className={cx("font-semibold", r.held ? "text-fg" : "text-muted")}>{r.symbol}{!r.held && <span className="sr-only"> (đã bán hết)</span>}</span>
              <span aria-hidden="true" className="relative h-3.5">
                <span className="absolute -inset-y-2.5 w-px bg-line-strong" style={{ left: `${zero}%` }} />
                <span className={cx("absolute inset-y-0 rounded-xs", r.total >= 0 ? "bg-pos" : "bg-neg")}
                  style={{ left: `${r.total >= 0 ? zero : zero + (r.total / span) * 100}%`, width: `${(Math.abs(r.total) / span) * 100}%` }} />
              </span>
              <span className={cx("min-w-28 text-right font-mono tabular-nums", signedTone(r.total))}>{fmtMoney(r.total, true)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="m-0 mt-auto min-h-10 text-[13px] text-muted">
        {hit
          ? <><span className="font-semibold text-fg">{hit.symbol}</span>{hit.held ? "" : " (đã bán hết)"}: đã chốt <Money v={hit.realized} />{hit.held && <>, tạm tính <Money v={hit.unrealized} /></>}</>
          : "Rê hoặc bấm vào một mã để tách phần đã chốt và tạm tính."}
      </p>
    </Card>
  );
}

function Money({ v }: { v: number }) {
  return <span className={cx("font-mono tabular-nums", signedTone(v))}>{fmtMoney(v, true)}</span>;
}
