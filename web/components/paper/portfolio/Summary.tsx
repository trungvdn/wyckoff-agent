"use client";

// Hai khung đầu tab Danh mục: tổng tài sản ròng (đường 30 phiên, ba số chính) và phân bổ tài sản (bấm một mã để xem vị thế, bấm
// Tiền để xem tiền khả dụng). Màu từng mã giống biểu đồ tròn của tab Tài sản.
import { useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtMoney, fmtPct2, fmtShare1, fmtWeight } from "@/lib/format";
import type { PaperPortfolio } from "@/lib/types";
import { partCls } from "../assets/colors";
import { pnlTone } from "../labels";
import { PRIVATE } from "./chrome";
import { BOX, Dot, Heading, Line, Modal, PAD, Panel, Pill } from "./parts";

export function Summary({ d, selected, onPick, onAll }: { d: PaperPortfolio; selected: string | null; onPick: (symbol: string) => void; onAll: () => void }) {
  const [cash, setCash] = useState(false);
  const today = d.day_session === d.as_of.slice(0, 10);
  const kpis = [
    { label: today || !d.day_session ? "Lãi/lỗ hôm nay" : `Lãi/lỗ phiên ${fmtDate(d.day_session).slice(0, 5)}`, value: fmtMoney(d.day_pnl_vnd, true), tone: d.day_pnl_vnd == null ? "text-muted" : pnlTone(d.day_pnl_vnd) },
    { label: "Lãi/lỗ tạm tính", value: fmtMoney(d.unrealized_vnd, true), tone: pnlTone(d.unrealized_vnd) },
    { label: "Tiền khả dụng", value: fmtMoney(d.available_cash), tone: "text-fg" },
  ];
  const parts = d.by_symbol.map((s, i) => ({ ...s, cls: partCls(s.key, i).bg, name: s.key === "cash" ? "Tiền" : s.label })).filter((s) => s.value > 0);
  const pick = (key: string) => (key === "cash" ? setCash(true) : key === "other" ? onAll() : onPick(key));
  const cashPct = d.by_symbol.find((s) => s.key === "cash")?.pct;
  return (
    <div id="danh-muc-tong-quan" className="pf-overview grid gap-3 sm:gap-4 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <Panel aria-label="Tổng tài sản ròng" className={cx(PAD, "flex flex-col justify-between")}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="m-0 text-[13px] text-muted">Tổng tài sản ròng</p>
            <p className={cx("m-0 text-[27px] leading-[1.35] font-bold tracking-tight whitespace-nowrap text-fg tabular-nums sm:text-[32px]", PRIVATE)}>{fmtMoney(d.total)}</p>
            <p className="m-0 flex items-center gap-2 text-[13px] text-muted"><span className={cx("inline-flex tabular-nums", PRIVATE)}><Pill tone={pnlTone(d.pnl_vnd)}>{fmtPct2(d.pnl_pct)}</Pill></span>từ khi bắt đầu</p>
          </div>
          {d.nav.length > 1 && <Spark points={d.nav.map((x) => x.nav)} />}
        </div>
        <dl className="m-0 mt-3 grid grid-cols-3 border-t border-line pt-3 sm:mt-4">
          {kpis.map((k, i) => (
            <div key={k.label} className={cx("min-w-0", i > 0 && "border-l border-line pl-2 sm:pl-4")}>
              <dt className="truncate text-[11px] text-muted tabular-nums sm:text-[13px]">{k.label}</dt>
              <dd className={cx("m-0 mt-0.5 text-xs font-semibold whitespace-nowrap tabular-nums sm:text-base", k.tone, PRIVATE)}>{k.value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel aria-labelledby="paper-alloc-h" className={PAD}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Heading id="paper-alloc-h">Phân bổ tài sản</Heading>
          <p className="m-0 text-[13px] text-muted tabular-nums">{fmtShare1(d.stock_pct)} cổ phiếu · {fmtShare1(cashPct)} tiền</p>
        </div>
        <div aria-hidden="true" className="mt-4 mb-3 flex h-3.5 gap-[3px] overflow-hidden rounded-[5px]">
          {parts.map((s) => <button key={s.key} type="button" tabIndex={-1} title={`${s.name} · ${fmtShare1(s.pct)}`} onClick={() => pick(s.key)} style={{ flex: `${s.value} 0 0` }} className={cx("min-w-[2px] cursor-pointer transition-[filter] hover:brightness-125", s.cls)} />)}
        </div>
        <ul className="m-0 grid list-none grid-cols-3 gap-x-0.5 gap-y-1 max-sm:-mx-1.5 p-0 sm:gap-x-3.5">
          {parts.map((s) => (
            <li key={s.key} className="min-w-0">
              <button type="button" aria-pressed={s.key === "cash" || s.key === "other" ? undefined : s.key === selected} aria-haspopup={s.key === "cash" ? "dialog" : undefined} onClick={() => pick(s.key)}
                className={cx("flex min-h-10 w-full cursor-pointer items-center justify-between gap-1 rounded-lg border px-1.5 text-xs text-fg transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos sm:text-[13px] wide:min-h-9",
                  s.key === selected ? "border-line-strong bg-raised" : "border-transparent")}>
                <span className="flex min-w-0 items-center gap-1 font-semibold sm:gap-2"><Dot className={s.cls} /><span className="truncate">{s.name}</span></span>
                <span className="flex-none text-muted tabular-nums">{fmtShare1(s.pct)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      {cash && (
        <Modal title="Tiền khả dụng" onClose={() => setCash(false)}>
          <div className={BOX}>
            <p className={cx("m-0 text-[27px] leading-tight font-bold tabular-nums", PRIVATE)}>{fmtMoney(d.available_cash)}</p>
            <p className="m-0 mt-1 text-[13px] text-muted tabular-nums">{fmtWeight(d.cash_pct)} tổng tài sản</p>
          </div>
          {d.locked > 0 || d.pending_cash > 0 || d.debt > 0 ? (
            <dl className="m-0 divide-y divide-line">
              {d.pending_cash > 0 && <Line label="Trong đó tiền bán chờ về T+2" value={fmtMoney(d.pending_cash)} className={PRIVATE} />}
              {d.locked > 0 && <Line label="Phong tỏa cho lệnh mua chờ khớp" value={fmtMoney(d.locked)} className={PRIVATE} />}
              {d.debt > 0 && <Line label="Dư nợ Margin" value={fmtMoney(d.debt)} className={PRIVATE} />}
            </dl>
          ) : <p className="m-0 text-muted">Không có tiền bị phong tỏa, tiền chờ về hay dư nợ.</p>}
        </Modal>
      )}
    </div>
  );
}

function Spark({ points }: { points: number[] }) {
  const id = useId();
  const W = 190, H = 62, lo = Math.min(...points), hi = Math.max(...points);
  const line = points.map((v, i) => `${i ? "L" : "M"}${((i * W) / (points.length - 1)).toFixed(1)} ${(3 + ((H - 6) * (hi - v)) / (hi - lo || 1)).toFixed(1)}`).join("");
  const up = points[points.length - 1] >= points[0];
  return (
    <figure aria-hidden="true" className={cx("m-0 flex-none max-sm:hidden", up ? "text-pos" : "text-neg")}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block">
        <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".25" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <path d={`${line}V${H}H0Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1 text-right text-xs text-muted tabular-nums">Tài sản · {points.length} phiên</figcaption>
    </figure>
  );
}
