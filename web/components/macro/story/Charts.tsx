"use client";

// Ba biểu đồ bằng chứng ở Tổng quan vĩ mô (số do wyckoff/macro_story.py chọn): xuất nhập khẩu và cán cân (Việt Nam), khoảng
// cách lãi suất Việt Nam - Mỹ và lợi suất Mỹ theo kỳ hạn (Thế giới). Chuỗi thứ hai luôn vẽ nét đứt và ghi tên cạnh đường:
// hai màu xanh, tím gần nhau với người mù màu nên không được chỉ dựa vào màu. Mỗi biểu đồ một trục.
import { fmtDate, fmtDec2, fmtSignedDec2 } from "@/lib/format";
import { macroPeriodShort } from "@/lib/macro";
import type { MacroStory } from "@/lib/types";
import { StoryHead, Tx, linePath, niceTicks, tickText, useScrub, useWidth } from "./kit";

const READ = "m-0 min-h-10 text-[13px] leading-5 text-fg-2 tabular-nums sm:min-h-5";
type Trade = NonNullable<MacroStory["trade"]>;
type Gap = NonNullable<MacroStory["gap"]>;
type Curve = NonNullable<MacroStory["curve"]>;

export function TradeChart({ t, rid }: { t: Trade; rid: string }) {
  const [ref, w] = useWidth();
  const rows = t.rows, n = rows.length, narrow = w < 560, h = 340, L = 34, R = narrow ? 10 : 92;
  const all = rows.flatMap((r) => [r.exports, r.imports]);
  const g = niceTicks(Math.min(...all), Math.max(...all), 4), top = g.ticks[g.ticks.length - 1], bot = g.ticks[0];
  const step = (w - L - R - 20) / Math.max(1, n - 1);
  const X = (i: number) => L + 10 + i * step;
  const Y = (v: number) => 12 + ((top - v) / (top - bot || 1)) * 190;
  const bals = rows.map((r) => r.balance), bMax = Math.max(0, ...bals), bMin = Math.min(0, ...bals);
  const Z = (v: number) => 236 + ((bMax - v) / (bMax - bMin || 1)) * 64;
  const iMax = bals.indexOf(Math.max(...bals)), iMin = bals.indexOf(Math.min(...bals));
  const p = (i: number) => macroPeriodShort(rows[i].period, "M");
  const read = (i: number) => {
    const r = rows[i];
    return `${p(i)}: xuất khẩu ${fmtDec2(r.exports)}, nhập khẩu ${fmtDec2(r.imports)}, ${r.balance < 0 ? "thâm hụt" : "thặng dư"} ${fmtDec2(Math.abs(r.balance))} tỷ USD`;
  };
  const { at, cur, props } = useScrub(n, X, read, "Xuất nhập khẩu và cán cân thương mại, từng tháng");
  const bw = Math.max(4, Math.min(28, step * 0.55)), last = rows[n - 1];
  const marks = narrow ? [0, Math.floor((n - 1) / 2), n - 1] : [0, 1, 2, 3, 4].map((k) => Math.round((k * (n - 1)) / 4));
  // tên hai đường ở cuối đường: cách nhau ít nhất 16px dù hai số gần bằng nhau
  const mid = (Y(last.exports) + Y(last.imports)) / 2, off = Math.max(8, Math.abs(Y(last.exports) - Y(last.imports)) / 2);
  const eUp = last.exports >= last.imports;
  return (
    <section aria-labelledby={`${rid}-trade-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-trade-h`} title={t.title}>{t.text} Đơn vị: tỷ USD.</StoryHead>
      <div className="flex flex-col gap-2">
        {narrow && <span aria-hidden="true" className="flex gap-5 text-xs font-medium text-fg-2"><Key label="Xuất khẩu" /><Key label="Nhập khẩu" dash /></span>}
        <div ref={ref} className="h-[340px]">
          {w > 0 && (
            <svg width={w} height={h} {...props}>
              {g.ticks.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w - R}`} className="stroke-grid" /><Tx x={L - 8} y={Y(v) + 4} a="end">{tickText(v, g.step)}</Tx></g>)}
              {at != null && <path d={`M${X(at)} 6V${Z(bMin) + 6}`} className="stroke-line-strong" />}
              <path d={linePath(rows.map((r, i) => [X(i), Y(r.imports)]))} fill="none" strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" className="stroke-macro-cmp" />
              <path d={linePath(rows.map((r, i) => [X(i), Y(r.exports)]))} fill="none" strokeWidth={2.25} strokeLinejoin="round" className="stroke-macro" />
              <circle cx={X(cur)} cy={Y(rows[cur].imports)} r={5} strokeWidth={2} className="fill-macro-cmp stroke-bg" />
              <circle cx={X(cur)} cy={Y(rows[cur].exports)} r={5} strokeWidth={2} className="fill-macro stroke-bg" />
              {rows.map((r, i) => <rect key={r.period} x={X(i) - bw / 2} width={bw} y={Math.min(Z(0), Z(r.balance))} height={Math.max(1, Math.abs(Z(r.balance) - Z(0)))} rx={1.5}
                className={r.balance < 0 ? "fill-macro-low" : "fill-macro"} opacity={at == null || at === i ? 1 : 0.45} />)}
              <path d={`M${L} ${Z(0)}H${w - R}`} className="stroke-line-strong" />
              {bals[iMax] > 0 && <Tx x={X(iMax)} y={Z(bals[iMax]) - 6} a="middle" tone="fill-fg-2">{fmtDec2(bals[iMax])}</Tx>}
              {bals[iMin] < 0 && <Tx x={X(iMin)} y={Z(bals[iMin]) + 14} a="middle" tone="fill-fg-2">{fmtDec2(bals[iMin])}</Tx>}
              {!narrow && <>
                <Tx x={X(n - 1) + 20} y={(eUp ? mid - off : mid + off) + 4} tone="fill-fg">Xuất khẩu</Tx>
                <Tx x={X(n - 1) + 20} y={(eUp ? mid + off : mid - off) + 4} tone="fill-fg">Nhập khẩu</Tx>
                {bMax > 0 && <Tx x={X(n - 1) + 20} y={Z(0) - 7} tone="fill-fg">Xuất siêu</Tx>}
                {bMin < 0 && <Tx x={X(n - 1) + 20} y={Z(0) + 16} tone="fill-fg">Nhập siêu</Tx>}
              </>}
              {marks.map((i, k) => <Tx key={i} x={k === 0 && narrow ? 0 : X(i)} y={h - 6} a={k === 0 && narrow ? "start" : k === marks.length - 1 && narrow ? "end" : "middle"}>{p(i)}</Tx>)}
            </svg>
          )}
        </div>
        <p className={READ}>{read(cur)}</p>
      </div>
    </section>
  );
}

function Key({ label, dash }: { label: string; dash?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width={20} height={4}><path d="M0 2H20" strokeWidth={2.5} strokeDasharray={dash ? "5 3" : undefined} className={dash ? "stroke-macro-cmp" : "stroke-macro"} /></svg>{label}
    </span>
  );
}

export function GapChart({ g: gap, rid }: { g: Gap; rid: string }) {
  const [ref, w] = useWidth();
  const rows = gap.rows, n = rows.length, narrow = w < 500, h = 300, L = 34, R = narrow ? 10 : 104, B = 28;
  const all = rows.flatMap((r) => [r.vn, r.us]);
  const g = niceTicks(Math.min(0, ...all), Math.max(...all), 4), top = g.ticks[g.ticks.length - 1], bot = g.ticks[0];
  const X = (i: number) => L + (i * (w - L - R)) / Math.max(1, n - 1);
  const Y = (v: number) => 10 + ((top - v) / (top - bot || 1)) * (h - B - 14);
  const read = (i: number) => {
    const r = rows[i];
    return `${macroPeriodShort(r.period, "M")}: Việt Nam ${fmtDec2(r.vn)}%, Fed ${fmtDec2(r.us)}%, chênh ${fmtSignedDec2(r.gap)} điểm %`;
  };
  const { at, cur, props } = useScrub(n, X, read, "Lãi suất điều hành Việt Nam và Mỹ, từng tháng");
  const vn = rows.map((r, i) => [X(i), Y(r.vn)] as [number, number]), us = rows.map((r, i) => [X(i), Y(r.us)] as [number, number]);
  const years = rows.flatMap((r, i) => (r.period.slice(5, 7) === "01" ? [i] : []));
  const every = Math.max(1, Math.ceil(years.length / Math.max(1, Math.floor((w - L - R) / 46))));
  const last = rows[n - 1], up = last.vn >= last.us, mid = (Y(last.vn) + Y(last.us)) / 2, off = Math.max(9, Math.abs(Y(last.vn) - Y(last.us)) / 2);
  return (
    <section aria-labelledby={`${rid}-gap-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-gap-h`} title={gap.title}>{gap.text}</StoryHead>
      <div className="mt-auto flex flex-col gap-2">
        {narrow && <span aria-hidden="true" className="flex gap-5 text-xs font-medium text-fg-2"><Key label="Việt Nam" /><Key label="Fed" dash /></span>}
        <div ref={ref} className="h-[300px]">
          {w > 0 && (
            <svg width={w} height={h} {...props}>
              <path d={`${linePath([...vn, ...[...us].reverse()])}Z`} className="fill-raised" />
              {g.ticks.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w - R}`} className="stroke-grid" /><Tx x={L - 8} y={Y(v) + 4} a="end">{tickText(v, g.step)}%</Tx></g>)}
              {at != null && <path d={`M${X(at)} 6V${h - B}`} className="stroke-line-strong" />}
              <path d={linePath(us)} fill="none" strokeWidth={2} strokeDasharray="5 3" strokeLinejoin="round" className="stroke-macro-cmp" />
              <path d={linePath(vn)} fill="none" strokeWidth={2.25} strokeLinejoin="round" className="stroke-macro" />
              <circle cx={X(cur)} cy={Y(rows[cur].us)} r={5} strokeWidth={2} className="fill-macro-cmp stroke-bg" />
              <circle cx={X(cur)} cy={Y(rows[cur].vn)} r={5} strokeWidth={2} className="fill-macro stroke-bg" />
              {!narrow && <>
                <Tx x={w - R + 12} y={(up ? mid - off : mid + off) + 4} tone="fill-fg">Việt Nam {fmtDec2(last.vn)}</Tx>
                <Tx x={w - R + 12} y={(up ? mid + off : mid - off) + 4} tone="fill-fg">Fed {fmtDec2(last.us)}</Tx>
              </>}
              {years.filter((_, k) => (years.length - 1 - k) % every === 0).map((i) => <Tx key={i} x={X(i)} y={h - 6} a={X(i) > w - 20 ? "end" : "middle"}>{rows[i].period.slice(0, 4)}</Tx>)}
            </svg>
          )}
        </div>
        <p className={READ}>{at == null ? `Số của Fed tới ${fmtDate(gap.as_of)}. Rê hoặc chạm để xem từng tháng.` : read(at)}</p>
      </div>
    </section>
  );
}

export function CurveChart({ c, rid }: { c: Curve; rid: string }) {
  const [ref, w] = useWidth();
  const pts = c.points, n = pts.length, h = 300, L = 44, pad = w < 500 ? 26 : 44;
  const all = pts.flatMap((p) => [p.now, p.ago]);
  const g = niceTicks(Math.min(...all) - 0.15, Math.max(...all) + 0.1, 4), top = g.ticks[g.ticks.length - 1], bot = g.ticks[0];
  const X = (i: number) => L + pad + (i * (w - L - 2 * pad)) / Math.max(1, n - 1);
  const Y = (v: number) => 20 + ((top - v) / (top - bot || 1)) * (h - 62);
  const label = `Lợi suất Mỹ theo kỳ hạn. ${pts.map((p) => `${p.label}: ${fmtDec2(p.now)}% ngày ${fmtDate(c.now)}, ${fmtDec2(p.ago)}% ngày ${fmtDate(c.ago)}`).join("; ")}`;
  return (
    <section aria-labelledby={`${rid}-curve-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-curve-h`} title={c.title}>{c.text}</StoryHead>
      <div className="mt-auto flex flex-col gap-2">
        <div ref={ref} className="h-[300px]">
          {w > 0 && (
            <svg width={w} height={h} role="img" aria-label={label}>
              {g.ticks.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w}`} className="stroke-grid" /><Tx x={L - 8} y={Y(v) + 4} a="end">{tickText(v, g.step)}%</Tx></g>)}
              <path d={linePath(pts.map((p, i) => [X(i), Y(p.ago)]))} fill="none" strokeWidth={2} strokeDasharray="5 5" className="stroke-macro-cmp" />
              <path d={linePath(pts.map((p, i) => [X(i), Y(p.now)]))} fill="none" strokeWidth={2.5} className="stroke-macro" />
              {pts.map((p, i) => {
                const up = p.now >= p.ago ? 1 : -1;                    // số nằm phía ngoài hai đường nên không đè lên đường kia
                return (
                  <g key={p.key}>
                    <circle cx={X(i)} cy={Y(p.ago)} r={5} strokeWidth={2} className="fill-macro-cmp stroke-bg" />
                    <circle cx={X(i)} cy={Y(p.now)} r={5} strokeWidth={2} className="fill-macro stroke-bg" />
                    <Tx x={X(i)} y={up > 0 ? Y(p.now) - 12 : Y(p.now) + 21} a="middle" bold tone="fill-fg">{fmtDec2(p.now)}</Tx>
                    <Tx x={X(i)} y={up > 0 ? Y(p.ago) + 21 : Y(p.ago) - 12} a="middle" tone="fill-fg-2">{fmtDec2(p.ago)}</Tx>
                    <Tx x={X(i)} y={h - 6} a="middle" tone="fill-fg-2">{p.label}</Tx>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
        <p className="m-0 flex min-h-5 flex-wrap gap-x-5 gap-y-1 text-[13px] text-fg-2 tabular-nums"><Key label={fmtDate(c.now)} /><Key label={fmtDate(c.ago)} dash /></p>
      </div>
    </section>
  );
}
