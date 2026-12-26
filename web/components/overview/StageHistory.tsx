"use client";

// Tỷ lệ mã theo xu hướng qua 250 phiên, đặt dưới đường VN-Index cùng trục ngày (docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn).
// Hai khung riêng, mỗi khung một trục dọc. Rê chuột, chạm hoặc phím ← → để xem từng phiên.
import { useMemo, useState } from "react";
import { ChartTip, linePath, TipRow } from "@/components/market/chartKit";
import { niceRange, useSize } from "@/components/market/parts";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPrice } from "@/lib/format";
import type { Scope } from "@/lib/overview";
import { shares, type StageDay } from "@/lib/stageBreadth";

const GROUPS = [
  { name: "Markup", dot: "bg-pos", fill: "fill-pos" },
  { name: "Trong range hoặc chưa rõ xu hướng", dot: "bg-faint/55", fill: "fill-faint/55" },    // nhạt hơn để hai nhóm có xu hướng nổi lên
  { name: "Markdown", dot: "bg-neg", fill: "fill-neg" },
] as const;
const INDEX = { top: 22, bottom: 104 }, STACK = { top: 128, bottom: 328 }, HEIGHT = 352;

export function StageHistory({ days, scope, compare, liquidBn, asOf }: { days: StageDay[]; scope: Scope; compare: number; liquidBn: number; asOf: string | null }) {
  const rows = useMemo(() => days.flatMap((d) => { const pct = shares(d[scope]); return pct ? [{ day: d.day, index: d.index, n: d[scope], pct }] : []; }), [days, scope]);
  const last = rows[rows.length - 1], before = rows[rows.length - 1 - compare];
  if (!last || rows.length < 2) {
    return (
      <section aria-labelledby="history-h">
        <h2 id="history-h" className="m-0 text-[17px] font-semibold">Tỷ lệ mã theo xu hướng</h2>
        <p className="mt-2 mb-0 max-w-[68ch] text-[13.5px] text-fg-2">Chưa có lịch sử để vẽ. Biểu đồ có sau lượt quét kế tiếp, khoảng 16:30 ngày giao dịch.</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="history-h" className="min-w-0">
      <h2 id="history-h" className="m-0 text-[17px] leading-snug font-semibold text-pretty tabular-nums">
        {fmtDec1(last.pct[2])}% số mã đang Markdown{before && `, ${fmtInt(compare)} phiên trước là ${fmtDec1(before.pct[2])}%`}
      </h2>
      <div className="mt-1 flex items-start gap-1.5">
        <p className="m-0 max-w-[72ch] text-[13.5px] text-fg-2 tabular-nums">
          Markup chiếm {fmtDec1(last.pct[0])}%{before && `, ${fmtInt(compare)} phiên trước là ${fmtDec1(before.pct[0])}%`}. Tính trên {fmtInt(last.n.reduce((a, b) => a + b, 0))} mã{scope === "liquid" && <> giao dịch từ {fmtInt(liquidBn)} tỷ đồng mỗi phiên</>}. Nhãn của mỗi phiên chỉ dùng dữ liệu tới phiên đó.
          {asOf && last.day !== asOf && <span className="text-notice-warn"> Biểu đồ mới tới phiên {fmtDate(last.day)}, chưa có số của lượt quét {fmtDate(asOf)}.</span>}
        </p>
        <HelpTip term="Tỷ lệ mã theo xu hướng" float>
          Đếm theo xu hướng hệ thống ghi nhận tại từng phiên. Bản đồ và bảng ngành còn xét thêm cấu trúc của range nên số mã Markdown có thể lệch vài mã. Thanh khoản lấy trung bình 20 phiên tính tới từng phiên nên số mã thay đổi theo thời gian. Mã không giao dịch thì giữ nhãn của phiên trước. Mã đã hủy niêm yết không có trong dữ liệu.
        </HelpTip>
      </div>
      <ul className="mt-3 mb-1 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[13px] text-fg-2 tabular-nums">
        {GROUPS.map((g, i) => <li key={g.name} className="flex items-center gap-1.5"><span aria-hidden="true" className={cx("size-2.5 rounded-[3px]", g.dot)} />{g.name}: {fmtInt(last.n[i])} mã</li>)}
      </ul>
      <Chart rows={rows} />
    </section>
  );
}

function Chart({ rows }: { rows: { day: string; index: number | null; n: readonly number[]; pct: number[] }[] }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const n = rows.length, left = 44, right = 8, iw = Math.max(1, W - left - right);
  const i = at == null ? null : Math.min(at, n - 1);
  const X = (k: number) => left + (k / (n - 1)) * iw;
  const closes = rows.flatMap((r) => (r.index == null ? [] : [r.index]));
  const lo = Math.min(...closes), hi = Math.max(...closes), pad = (hi - lo) * 0.04 || 1;
  const Yi = (v: number) => INDEX.top + ((hi + pad - v) / (hi - lo + 2 * pad)) * (INDEX.bottom - INDEX.top);
  const Ys = (pct: number) => STACK.bottom - (pct / 100) * (STACK.bottom - STACK.top);
  // Từ dưới lên: Markdown, chưa rõ, Markup
  const edge = (upTo: number) => rows.map((r, k) => [X(k), Ys(r.pct.slice(3 - upTo).reduce((a, b) => a + b, 0))] as const);
  const edges = [edge(0), edge(1), edge(2), edge(3)];
  const band = (k: number) => `${linePath(edges[k + 1])}${linePath([...edges[k]].reverse()).replace("M", "L")}Z`;
  const months = rows.flatMap((r, k) => (k > 0 && r.day.slice(0, 7) !== rows[k - 1].day.slice(0, 7) ? [{ k, day: r.day }] : []));
  const step = Math.max(1, Math.ceil(months.length / Math.max(2, Math.floor(iw / 70))));
  const pick = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))));
  };
  const key = (e: React.KeyboardEvent) => {
    const to = { ArrowLeft: (i ?? n) - 1, ArrowRight: (i ?? n - 2) + 1, Home: 0, End: n - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(n - 1, to)));
  };
  const cur = i == null ? null : rows[i];
  const say = (r: (typeof rows)[number]) => `${fmtDate(r.day)}: Markup ${fmtDec1(r.pct[0])}%, trong range hoặc chưa rõ ${fmtDec1(r.pct[1])}%, Markdown ${fmtDec1(r.pct[2])}%${r.index == null ? "" : `, VN-Index ${fmtPrice(r.index)}`}`;
  return (
    <div ref={ref} className="relative min-w-0" style={{ height: HEIGHT }}>
      {W > 0 && (
        <svg width={W} height={HEIGHT} role="img" tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)}
          aria-label={`Tỷ lệ mã theo xu hướng qua ${fmtInt(n)} phiên. ${say(rows[0])}. ${say(rows[n - 1])}. Dùng phím mũi tên để xem từng phiên.`}
          className="block rounded-md text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-attn">
          {closes.length > 1 && (
            <g>
              <text x={left} y={12} className="fill-muted">VN-Index</text>
              {niceRange(lo, hi, 2).filter((v) => v >= lo - pad && v <= hi + pad).map((v) => (
                <g key={v}><line x1={left} x2={left + iw} y1={Yi(v)} y2={Yi(v)} className="stroke-grid" /><text x={left - 8} y={Yi(v) + 4} textAnchor="end" className="fill-muted">{fmtInt(v)}</text></g>
              ))}
              <path d={linePath(rows.flatMap((r, k) => (r.index == null ? [] : [[X(k), Yi(r.index)] as const])))} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-fg" />
            </g>
          )}
          {[2, 1, 0].map((g, k) => <path key={g} d={band(k)} className={GROUPS[g].fill} />)}
          {[1, 2].map((k) => <path key={k} d={linePath(edges[k])} fill="none" strokeWidth={2} className="stroke-bg" />)}
          {[0, 50, 100].map((v) => <text key={v} x={left - 8} y={Ys(v) + 4} textAnchor="end" className="fill-muted">{fmtInt(v)}%</text>)}
          {months.filter((_, k) => k % step === 0).map((m) => <text key={m.k} x={X(m.k)} y={HEIGHT - 6} textAnchor={X(m.k) > W - 30 ? "end" : "middle"} className="fill-muted">{fmtDateShort(m.day)}</text>)}
          {cur && i != null && (
            <g>
              <line x1={X(i)} x2={X(i)} y1={INDEX.top - 6} y2={STACK.bottom} className="stroke-fg" />
              {cur.index != null && <circle cx={X(i)} cy={Yi(cur.index)} r={4} strokeWidth={2} className="fill-fg stroke-bg" />}
            </g>
          )}
          <rect x={left} y={0} width={iw} height={HEIGHT} fill="transparent" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} className="touch-pan-y" />
        </svg>
      )}
      {cur && i != null && (
        <ChartTip x={X(i)} y={INDEX.bottom - 40} w={W}>
          <span className="font-semibold text-fg">{fmtDate(cur.day)}</span>
          {cur.index != null && <TipRow label="VN-Index" value={fmtPrice(cur.index)} />}
          {["Markup", "Chưa rõ", "Markdown"].map((name, g) => <TipRow key={name} label={`${name}, ${fmtInt(cur.n[g])} mã`} value={`${fmtDec1(cur.pct[g])}%`} />)}
        </ChartTip>
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">{cur && say(cur)}</span>
    </div>
  );
}
