"use client";

// Tổng quan của tab Danh mục: tổng tài sản ròng với đường các phiên gần nhất, bốn số chính, thanh phân bổ (bấm một mã để mở vị thế, bấm
// Tiền để xem tiền khả dụng). Màu theo token chung của dự án; màu từng mã, màu đường tài sản giống tab Tài sản.
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDateShort, fmtInt, fmtMoney, fmtPct2, fmtShare1, fmtWeight } from "@/lib/format";
import type { PaperPortfolio } from "@/lib/types";
import { partCls } from "../assets/colors";
import { pnlTone } from "../labels";
import { PRIVATE } from "./chrome";
import { BOX, Line, Modal } from "./parts";
import css from "./Portfolio.module.css";

/** `onPick(null)`: phần gộp Mã khác, chỉ đưa về bảng vị thế. */
export function Summary({ d, onPick }: { d: PaperPortfolio; onPick: (symbol: string | null) => void }) {
  const [cash, setCash] = useState(false);
  const today = !d.day_session || d.day_session === d.as_of.slice(0, 10);
  const kpis = [
    { label: today ? "Hôm nay" : `Phiên ${fmtDateShort(d.day_session)}`, value: fmtMoney(d.day_pnl_vnd, true), tone: d.day_pnl_vnd == null ? "text-muted" : pnlTone(d.day_pnl_vnd) },
    { label: "Lãi/lỗ tạm tính", value: fmtMoney(d.unrealized_vnd, true), tone: pnlTone(d.unrealized_vnd) },
    { label: "Tiền khả dụng", value: fmtMoney(d.available_cash), tone: "text-fg" },
    { label: "Dư nợ Margin", value: fmtMoney(d.debt), tone: "text-fg" },
  ];
  const parts = d.by_symbol.map((s, i) => ({ ...s, cls: partCls(s.key, i).bg, name: s.key === "cash" ? "Tiền" : s.label })).filter((s) => s.value > 0);
  const pick = (key: string) => (key === "cash" ? setCash(true) : onPick(key === "other" ? null : key));
  const Arrow = d.pnl_vnd < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <>
      <section aria-label="Tổng tài sản ròng">
        <div className={css.headline}>
          <div>
            <p className={css.eyebrow}>Tổng tài sản ròng</p>
            <p className={cx(css.total, PRIVATE)}>{fmtInt(d.total)}<span>{"\u00a0"}đ</span></p>
            <p className={css.baseline}>
              <b className={cx(css.delta, pnlTone(d.pnl_vnd), PRIVATE)}>{d.pnl_vnd !== 0 && <Arrow aria-hidden="true" className="size-3" />}{fmtPct2(d.pnl_pct)}</b>từ khi bắt đầu
            </p>
          </div>
          {d.nav.length > 1 && <Trend points={d.nav.map((x) => x.nav)} />}
        </div>
        <dl className={css.kpis}>
          {kpis.map((k) => <div key={k.label}><dt>{k.label}</dt><dd className={cx(k.tone, PRIVATE)}>{k.value}</dd></div>)}
        </dl>
      </section>
      <section aria-label="Phân bổ tài sản" className={css.allocation}>
        <div aria-hidden="true" className={css.segments}>
          {parts.map((s) => <button key={s.key} type="button" tabIndex={-1} title={`${s.name} · ${fmtShare1(s.pct)}`} onClick={() => pick(s.key)} style={{ flex: `${s.value} 0 0` }} className={s.cls} />)}
        </div>
        <ul className={css.legend}>
          {parts.map((s) => (
            <li key={s.key}>
              <button type="button" aria-haspopup={s.key === "cash" ? "dialog" : undefined} onClick={() => pick(s.key)}><i aria-hidden="true" className={s.cls} /><b>{s.name}</b> {fmtShare1(s.pct)}</button>
            </li>
          ))}
        </ul>
      </section>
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
    </>
  );
}

const W = 285, H = 80;

function Trend({ points }: { points: number[] }) {
  const id = useId();
  const lo = Math.min(...points), hi = Math.max(...points);
  const y = (v: number) => 5 + ((H - 16) * (hi - v)) / (hi - lo || 1);
  const line = points.map((v, i) => `${i ? "L" : "M"}${((i * (W - 5)) / (points.length - 1)).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  return (
    <figure className={cx(css.trend, PRIVATE)}>
      <div aria-hidden="true" className={css.trendPlot}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".32" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          <path d={`${line}V${H}H0Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className={css.trendDot} style={{ left: `${((W - 5) / W) * 100}%`, top: `${(y(points[points.length - 1]) / H) * 100}%` }} />
      </div>
      <figcaption>{fmtInt(points.length)} phiên</figcaption>
    </figure>
  );
}
