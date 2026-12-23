"use client";

// Tab Cân đối kế toán: hai chồng tài sản, nguồn vốn (3D hoặc phẳng), thử lấy tài sản ngắn hạn trả nợ ngắn hạn, nguồn và sử dụng vốn
// trong 12 tháng, bảng cân đối. Mọi khoản giữ một màu ở mọi hình (COLORS).
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtSignedTy, fmtTimes, fmtTy, fmtTy0 } from "@/lib/format";
import type { BalanceDetail, ReportFlow, ReportPart } from "@/lib/types";
import { Figure } from "./Figure";
import { StatementTable } from "./StatementTable";
import { FigureHead, Missing, MissingPeriod, PLOT, Story, TWO, color, ink, unitWord, useWidth, type PeriodPick, type ReportData } from "./shared";
import { BALANCE_SCENE } from "./three/balance";

interface Placed extends ReportPart { y: number; h: number; mid: number; ly: number }

/** Xếp khối từ trên xuống, nhãn không đè nhau: đẩy xuống theo khoảng tối thiểu rồi kéo ngược lên cho vừa khung. */
function place(parts: ReportPart[], scale: number, top: number, H: number, gap: number): Placed[] {
  const out: Placed[] = [];
  let y = top;
  for (const p of parts.filter((q) => q.value > 0)) {
    const h = p.value * scale, mid = y + h / 2, prev = out[out.length - 1];
    out.push({ ...p, y, h, mid, ly: Math.max(mid, prev ? prev.ly + gap : top + 14) });
    y += h;
  }
  for (let k = out.length - 1; k >= 0; k--) out[k].ly = Math.min(out[k].ly, k === out.length - 1 ? H - 24 : out[k + 1].ly - gap);
  return out;
}

export function BalanceColumns({ x }: { x: BalanceDetail }) {
  const [ref, w] = useWidth();
  const big = w > 620, H = big ? 430 : 470, bw = big ? 116 : 52, mid = big ? 170 : 40, top = 26;
  const sum = (p: ReportPart[]) => p.reduce((a, q) => a + Math.max(0, q.value), 0);
  const scale = (H - top - 6) / Math.max(sum(x.assets), sum(x.sources), 1);
  const gap = big ? 42 : 50;
  const L = place(x.assets, scale, top, H, gap), R = place(x.sources, scale, top, H, gap);
  const x1 = w / 2 - mid / 2 - bw, x2 = w / 2 + mid / 2;
  const wc = x.working_capital;
  const ya = top + (x.short_assets ?? 0) * scale, yl = top + (x.short_liabilities ?? 0) * scale;
  const col = (P: Placed[], cx0: number, side: -1 | 1) => P.map((p) => {
    const edge = side < 0 ? cx0 : cx0 + bw, tx = edge + side * (big ? 26 : 12), anchor = side < 0 ? "end" : "start";
    return (
      <g key={p.key}>
        <rect x={cx0} y={p.y} width={bw} height={Math.max(1, p.h - 1.5)} rx={2} fill={color(p.key)} />
        <polyline points={`${edge},${p.mid} ${edge + side * (big ? 10 : 4)},${p.mid} ${edge + side * (big ? 20 : 9)},${p.ly - 4}`} fill="none" stroke="var(--color-line-strong)" />
        {big ? (
          <>
            <text x={tx} y={p.ly - 5} textAnchor={anchor} fill="var(--color-fg-2)">{p.label}</text>
            <text x={tx} y={p.ly + 13} textAnchor={anchor}>
              <tspan fontWeight={600} fill="var(--color-fg)">{fmtTy(p.value)}</tspan>
              <tspan dx={8} fontSize={12} fill="var(--color-muted)">{w > 790 && p.pct != null ? `${fmtDec1(p.pct)}%${p.change != null ? " · " : ""}` : ""}{p.change != null ? fmtSignedTy(p.change) : ""}</tspan>
            </text>
          </>
        ) : (
          <>
            <text x={tx} y={p.ly - 9} textAnchor={anchor} fontSize={12} fill="var(--color-fg-2)">{p.short}</text>
            <text x={tx} y={p.ly + 7} textAnchor={anchor} fontWeight={600} fill="var(--color-fg)">{fmtTy0(p.value)}</text>
            {p.change != null && <text x={tx} y={p.ly + 21} textAnchor={anchor} fontSize={12} fill="var(--color-muted)">{fmtSignedTy(p.change, true)}</text>}
          </>
        )}
      </g>
    );
  });
  const name = `Tài sản: ${x.assets.map((p) => `${p.label} ${fmtTy0(p.value)}`).join(", ")}. Nguồn vốn: ${x.sources.map((p) => `${p.label} ${fmtTy0(p.value)}`).join(", ")}. Tỷ đồng.`;
  return (
    <div ref={ref} style={{ minHeight: H }} className="mt-3.5">
      {w > 0 && (
        <svg role="img" aria-label={name} width={w} height={H} className="block text-[13px] tabular-nums">
          <text x={x1 + bw / 2} y={14} textAnchor="middle" fontWeight={600} fill="var(--color-fg)">Tài sản</text>
          <text x={x2 + bw / 2} y={14} textAnchor="middle" fontWeight={600} fill="var(--color-fg)">Nguồn vốn</text>
          {col(L, x1, -1)}{col(R, x2, 1)}
          {wc != null && x.equity > 0 && (
            <>
              <path d={`M${x1 + bw} ${ya}H${x2}V${yl}Z`} fill={wc >= 0 ? "var(--color-fin-profit)" : "var(--color-neg)"} opacity={0.22} />
              <line x1={x1 + bw} x2={x2} y1={ya} y2={ya} stroke="var(--color-muted)" strokeDasharray="3 3" />
              {big && (
                <g textAnchor="middle">
                  <text x={w / 2} y={Math.min(ya, yl) - 46 < 40 ? Math.max(ya, yl) + 22 : Math.min(ya, yl) - 46} fill="var(--color-fg-2)">Vốn lưu động</text>
                  <text x={w / 2} y={(Math.min(ya, yl) - 46 < 40 ? Math.max(ya, yl) + 22 : Math.min(ya, yl) - 46) + 20} fontSize={16} fontWeight={600} fill="var(--color-fg)">{fmtSignedTy(wc, true)} tỷ</text>
                </g>
              )}
            </>
          )}
        </svg>
      )}
      {x.equity <= 0 && <p className="m-0 mt-2 text-sm text-fg-2">Vốn chủ sở hữu đang âm {fmtTy(-x.equity)} tỷ nên chồng nợ cao hơn chồng tài sản.</p>}
    </div>
  );
}

function Coverage({ x, year }: { x: BalanceDetail; year: boolean }) {
  const c = x.coverage;
  if (!c) {
    return (
      <section aria-labelledby="fin-balance-short" className="min-w-0">
        <FigureHead id="fin-balance-short" title="Khả năng trả nợ ngắn hạn" />
        <Missing>Kỳ này không có nợ ngắn hạn hoặc nguồn chưa tách phần ngắn hạn.</Missing>
      </section>
    );
  }
  const last = c.steps[c.steps.length - 1];
  const max = Math.max(1.2, last.ratio) * 1.04;
  return (
    <section aria-labelledby="fin-balance-short" className="min-w-0">
      <FigureHead id="fin-balance-short" title={c.title}>Cộng dồn từ thứ dễ thành tiền nhất. Vạch dọc là đủ trả hết nợ ngắn hạn.</FigureHead>
      <dl className="m-0 mt-3.5">
        {c.steps.map((s) => (
          <div key={s.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 py-2 text-sm tabular-nums sm:h-16 sm:grid-cols-[172px_minmax(0,1fr)_64px] sm:gap-3.5 sm:py-0">
            <dt className="text-fg-2">{s.label}</dt>
            <dd className={cx("m-0 text-right font-semibold whitespace-nowrap sm:order-3", s.covered ? "text-pos" : "text-fg")}>{fmtTimes(s.ratio)}</dd>
            <dd aria-hidden="true" className="relative col-span-2 m-0 h-7.5 rounded-r bg-sunken sm:order-2 sm:col-span-1">
              <span className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(Math.max(0, s.ratio) / max) * 100}%`, background: color(s.key) }} />
              <span className="absolute -inset-y-2 w-0.5 bg-fg sm:-inset-y-4.25" style={{ left: `${100 / max}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-2.5 text-[13px] text-muted tabular-nums">
        Nợ ngắn hạn {fmtTy(c.debt)} tỷ. Dòng cuối là tỷ số thanh toán hiện hành{c.current_ratio_ago != null ? `, ${year ? "năm trước" : "cùng kỳ"} ${fmtTimes(c.current_ratio_ago)}` : ""}.
      </p>
    </section>
  );
}

function FundBar({ label, items, total }: { label: string; items: ReportFlow[]; total: number }) {
  return (
    <>
      <p className="m-0 mt-2 text-[13px] text-fg-2">{label}</p>
      <div aria-hidden="true" className="mt-1.5 flex h-11 gap-0.5">
        {items.map((f) => (
          <span key={f.key} title={`${f.label} ${fmtTy(f.value)}`} style={{ flex: `${f.value / total} 0 0`, background: color(f.key), color: ink(f.key) }}
            className="grid min-w-0 place-items-center overflow-hidden rounded-[3px] text-xs font-semibold tabular-nums sm:text-[13px]">{f.value / total > 0.16 ? fmtTy(f.value) : ""}</span>
        ))}
      </div>
    </>
  );
}

function FundList({ label, items }: { label: string; items: ReportFlow[] }) {
  return (
    <ul aria-label={label} className="m-0 list-none p-0">
      {items.map((f) => (
        <li key={f.key} className="flex items-baseline gap-x-3 border-t border-line py-2 text-sm">
          <i aria-hidden="true" className="size-2.5 flex-none rounded-[3px]" style={{ background: color(f.key) }} />
          <span className="min-w-0 flex-1 text-fg">{f.label}</span><b className="font-semibold text-fg tabular-nums">{fmtTy(f.value)}</b>
        </li>
      ))}
    </ul>
  );
}

function Funds({ x, base }: { x: BalanceDetail; base: string }) {
  const f = x.funds;
  return (
    <section aria-labelledby="fin-balance-changes" className="min-w-0">
      <FigureHead id="fin-balance-changes" title={f?.title ?? "Tiền lấy thêm từ đâu, dùng vào đâu"}>
        So với {base}: tiền lấy thêm từ đâu và dùng vào đâu, tỷ đồng. Hai thanh luôn bằng nhau.
      </FigureHead>
      {f ? (
        <div className="mt-2">
          <FundBar label="Lấy từ" items={f.sources} total={f.total} />
          <FundBar label="Dùng vào" items={f.uses} total={f.total} />
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 min-[480px]:grid-cols-2"><FundList label="Lấy từ" items={f.sources} /><FundList label="Dùng vào" items={f.uses} /></div>
        </div>
      ) : <Missing>Chưa có số {base} để so.</Missing>}
    </section>
  );
}

export function BalanceTab({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const p = d.detail.periods[at];
  const x = p.balance;
  return (
    <>
      {x ? (
        <>
          <Story title={x.title} lead={x.lead} facts={x.facts}>
            <section aria-labelledby="fin-balance" className={PLOT}>
              <Figure id="fin-balance" title="Công ty có gì, lấy tiền từ đâu" scene={BALANCE_SCENE} data={x} captions={x.captions}
                steps={["tài sản", "nguồn vốn", "phần ngắn hạn", "trả nợ ngắn hạn", "vốn lưu động"]}
                note={{ "3d": `Cuối ${p.label}, tỷ đồng. Số nhỏ là thay đổi so với ${p.base_label}.`, "2d": `Cuối ${p.label}, tỷ đồng. Số nhỏ là thay đổi so với ${p.base_label}.` }}
                flat={<BalanceColumns x={x} />} />
            </section>
          </Story>
          <div className={TWO}><Coverage x={x} year={d.mode === "year"} /><Funds x={x} base={p.base_label} /></div>
        </>
      ) : <MissingPeriod label={`${unitWord(d)} ${p.label}`} what="tổng tài sản hoặc vốn chủ sở hữu" />}
      <StatementTable id="fin-balance-series" title="Bảng cân đối kế toán" rows={d.tables.balance_sheet} d={d} at={at} pick={pick} base="tổng tài sản" />
    </>
  );
}
