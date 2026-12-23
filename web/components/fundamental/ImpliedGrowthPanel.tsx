"use client";

// Tab Định giá ngược (docs/financials.md#định-giá-ngược): người dùng chọn mức lãi mong muốn, P/E khi bán, số năm; trang cho biết
// lợi nhuận phải tăng bao nhiêu mỗi năm. Lưới kết quả do server tính sẵn (`/api/stocks/{mã}/implied-growth`), ở đây chỉ tra ô
// theo thanh trượt và trừ hai số để nói cao hơn, thấp hơn bao nhiêu điểm %. Không có giá mục tiêu hay nhãn đắt, rẻ.
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getImpliedGrowth } from "@/lib/api";
import { fmtDate, fmtDec1, fmtInt, fmtMoney, fmtPct, fmtPrice, fmtTimes } from "@/lib/format";
import type { ImpliedGrowth } from "@/lib/types";
import { ChartLesson } from "./LessonDrawer";

type Grid = Extract<ImpliedGrowth, { available: true }>;
export type ImpliedState = { symbol: string; data: ImpliedGrowth | null; error: string | null };

/** Tải một lần cho mỗi mã; `retry` tải lại sau lỗi. */
export function useImpliedGrowth(symbol: string) {
  const [state, setState] = useState<ImpliedState>({ symbol, data: null, error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    getImpliedGrowth(symbol, ctl.signal)
      .then((data) => setState({ symbol, data, error: null }))
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setState({ symbol, data: null, error: e instanceof Error ? e.message : "Không tải được số liệu định giá." });
      });
    return () => ctl.abort();
  }, [symbol, round]);
  const live: ImpliedState = state.symbol === symbol ? state : { symbol, data: null, error: null };
  return { ...live, retry: () => { setState({ symbol, data: null, error: null }); setRound((r) => r + 1); } };
}

const lookup = (d: Grid, ret: number, pe: number, years: number) => d.grid[years][d.returns.indexOf(ret)][d.pes.indexOf(pe)];
const nearest = (list: number[], v: number) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/** Trục số đặt mức cần đạt cạnh tốc độ 12 tháng qua. Số vượt khung vẽ ở mép, chữ vẫn ghi số thật. */
function GrowthAxis({ need, past }: { need: number; past: number | null }) {
  const nums = past == null ? [need] : [need, past];
  const lo = Math.max(-60, Math.min(-10, Math.floor(Math.min(...nums) / 10) * 10));
  const hi = Math.min(120, Math.max(30, Math.ceil(Math.max(...nums) / 10) * 10)) + 5;
  const step = hi - lo > 100 ? 40 : hi - lo > 50 ? 20 : 10;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  const pos = (v: number) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
  const label = (v: number): React.CSSProperties => (pos(v) < 16 ? { left: 0 } : pos(v) > 84 ? { right: 0, textAlign: "right" }
    : { left: `${pos(v)}%`, transform: "translateX(-50%)", textAlign: "center" });
  return (
    <div role="img" aria-label={`Cần đạt mỗi năm ${fmtPct(need)}${past == null ? "" : `, 12 tháng qua ${fmtPct(past)}`}`} className="relative mx-2 h-[150px] tabular-nums">
      <span className="absolute inset-x-0 top-[74px] h-0.5 bg-line-strong" />
      {ticks.map((t) => <span key={t} className="absolute top-[84px] -translate-x-1/2 text-xs text-muted" style={{ left: `${pos(t)}%` }}>{fmtInt(t)}%</span>)}
      {past != null && (
        <>
          <span className="absolute top-[69px] -ml-1.5 size-3 rounded-full bg-fin-revenue ring-3 ring-bg" style={{ left: `${pos(past)}%` }} />
          <span className="absolute top-[108px] text-[13px] leading-snug whitespace-nowrap text-fg-2" style={label(past)}>12 tháng qua<b className="block font-semibold text-fg">{fmtPct(past)}</b></span>
        </>
      )}
      <span className="absolute top-[65px] -ml-2.5 size-5 rounded-full bg-pos ring-3 ring-bg transition-[left] duration-150 motion-reduce:transition-none" style={{ left: `${pos(need)}%` }} />
      <span className="absolute top-3.5 text-[13px] leading-snug whitespace-nowrap text-fg-2" style={label(need)}>Cần đạt mỗi năm<b className="block font-semibold text-fg">{fmtPct(need)}</b></span>
    </div>
  );
}

function Unavailable({ state, retry }: { state: ImpliedState; retry: () => void }) {
  if (state.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p className="m-0 text-neg">Không tải được số liệu định giá: {state.error}</p>
        <button type="button" onClick={retry} className="h-10 max-sm:h-11 cursor-pointer rounded-lg border border-line-strong px-3.5 font-medium text-fg hover:border-muted">Thử lại</button>
      </div>
    );
  }
  const loss = state.data?.available === false && state.data.reason === "loss";
  return (
    <p className="m-0 max-w-[62ch] text-sm text-fg-2">
      {loss ? "12 tháng qua doanh nghiệp lỗ nên không có P/E để tính ngược. Xem tab Sức khỏe tài chính để biết vì sao lỗ."
        : `Chưa có EPS 12 tháng của ${state.symbol} nên chưa tính được. Số liệu cập nhật sau mỗi mùa báo cáo.`}
    </p>
  );
}

/** Khối giới thiệu ở tab Tổng quan, dùng giả định mặc định của server. */
export function ImpliedTeaser({ state, onOpen }: { state: ReturnType<typeof useImpliedGrowth>; onOpen: () => void }) {
  const d = state.data?.available ? state.data : null;
  const loading = !state.data && !state.error;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="ov-implied" className="m-0 text-xl leading-snug font-semibold tracking-tight">Giá hôm nay đang chờ đợi điều gì?</h2>
        <ChartLesson chart="ov-implied" />
      </div>
      {loading ? <div aria-busy="true" aria-label="Đang tải"><Skeleton className="mt-2 h-10 w-full" /><Skeleton className="mt-5 h-[150px] w-full" /></div>
        : !d ? <div className="mt-3"><Unavailable state={state} retry={state.retry} /></div> : (
          <>
            <p className="mt-1 mb-4 max-w-[62ch] text-sm text-muted tabular-nums">
              Muốn lãi {d.defaults.ret}% mỗi năm trong {d.defaults.years} năm và P/E giữ ở {fmtDec1(d.defaults.pe)}, lợi nhuận phải tăng chừng này mỗi năm.
            </p>
            <GrowthAxis need={lookup(d, d.defaults.ret, d.defaults.pe, d.defaults.years)} past={d.past_growth} />
            <button type="button" onClick={onOpen} className="mt-3 h-10 max-sm:h-11 cursor-pointer rounded-lg border border-line-strong px-3.5 text-sm font-medium text-fg hover:border-muted">Thử giả định của bạn</button>
          </>
        )}
    </div>
  );
}

function Slider({ label, value, text, max, onChange }: { label: string; value: number; text: string; max: number; onChange: (v: number) => void }) {
  return (
    <label className="mt-6 block">
      <span className="flex items-baseline justify-between gap-3 text-sm text-fg-2">{label}<b className="text-lg font-semibold whitespace-nowrap text-fg tabular-nums">{text}</b></span>
      <input type="range" min={0} max={max} step={1} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 block h-9 max-sm:h-11 w-full cursor-pointer touch-pan-y accent-pos" />
    </label>
  );
}

export function ImpliedGrowthPanel({ state }: { state: ReturnType<typeof useImpliedGrowth> }) {
  if (state.data?.available) return <Calculator key={state.symbol} d={state.data} />;
  if (state.data || state.error) {
    return (
      <section className="py-6">
        <h2 className="mt-0 mb-3 text-xl font-semibold tracking-tight">Giá hôm nay đang chờ đợi điều gì?</h2>
        <Unavailable state={state} retry={state.retry} />
      </section>
    );
  }
  return (
    <div aria-busy="true" aria-label="Đang tải số liệu định giá" className="grid gap-8 py-6 lg:grid-cols-[4fr_8fr] lg:gap-14">
      <Skeleton className="h-[340px] rounded-xl" /><Skeleton className="h-[340px] rounded-xl" />
    </div>
  );
}

function Calculator({ d }: { d: Grid }) {
  const [ret, setRet] = useState(d.defaults.ret);
  const [pe, setPe] = useState(d.defaults.pe);
  const [years, setYears] = useState(d.defaults.years);
  const need = lookup(d, ret, pe, years);
  const past = d.past_growth;
  const gap = past == null ? null : need - past;
  return (
    <>
      <section className="grid min-w-0 gap-8 py-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="m-0 text-xl font-semibold tracking-tight">Giả định của bạn</h2><ChartLesson chart="ov-implied" /></div>
          <p className="mt-1 mb-0 text-sm text-muted">Kéo để đổi, kết quả đổi theo ngay.</p>
          <Slider label="Mức lãi bạn muốn mỗi năm" value={d.returns.indexOf(ret)} text={`${fmtInt(ret)}%`} max={d.returns.length - 1} onChange={(i) => setRet(d.returns[i])} />
          <Slider label="P/E khi bạn bán" value={d.pes.indexOf(pe)} text={`${fmtDec1(pe)} lần`} max={d.pes.length - 1} onChange={(i) => setPe(d.pes[i])} />
          <div role="group" aria-label="Thời gian nắm giữ" className="mt-6">
            <span className="text-sm text-fg-2">Thời gian nắm giữ</span>
            <div className="mt-2 flex rounded-lg border border-line-strong bg-sunken p-[3px]">
              {d.years.map((y) => (
                <button key={y} type="button" aria-pressed={years === y} onClick={() => setYears(y)}
                  className={cx("h-10 max-sm:h-11 flex-1 cursor-pointer rounded-md text-sm tabular-nums", years === y ? "bg-raised font-semibold text-fg" : "text-fg-2 hover:text-fg")}>{y} năm</button>
              ))}
            </div>
          </div>
          <p className="mt-6 mb-0 text-[13px] leading-relaxed text-muted tabular-nums">
            Tính từ giá {fmtPrice(d.price)} (nghìn đồng, đóng cửa {fmtDate(d.as_of)}), EPS 12 tháng {fmtMoney(d.eps_ttm)}, P/E hiện tại {fmtTimes(d.pe)}. Chưa tính cổ tức, phát hành thêm
            cổ phiếu, thuế và phí. Đây là phép tính ngược từ giá, không phải định giá hay khuyến nghị.
          </p>
        </div>
        <div className="min-w-0">
          <p className="m-0 text-sm text-muted">Để đạt được điều đó, lợi nhuận phải tăng mỗi năm</p>
          <output aria-live="polite" className="my-2 block text-[clamp(46px,7vw,84px)] leading-none font-semibold tracking-[-0.05em] tabular-nums">{fmtPct(need)}</output>
          <p className="mt-0 mb-5 min-h-12 max-w-[62ch] text-base text-fg-2 tabular-nums">
            {gap == null || past == null ? "Chưa so được với 12 tháng qua vì năm trước lỗ hoặc thiếu số."
              : Math.abs(gap) < 0.5 ? `Xấp xỉ tốc độ lợi nhuận 12 tháng qua (${fmtPct(past)}).`
                : gap > 0 ? `Cao hơn ${fmtDec1(gap)} điểm % so với 12 tháng qua (${fmtPct(past)}). Câu hỏi cho bạn: điều gì sẽ làm lợi nhuận tăng nhanh hơn?`
                  : `Thấp hơn ${fmtDec1(-gap)} điểm % so với 12 tháng qua (${fmtPct(past)}). Câu hỏi cho bạn: điều gì có thể làm lợi nhuận chậm lại hoặc P/E thấp hơn giả định?`}
          </p>
          <GrowthAxis need={need} past={past} />
        </div>
      </section>
      <section aria-labelledby="fin-implied-table" className="border-t border-line py-8">
        <h2 id="fin-implied-table" className="m-0 text-xl font-semibold tracking-tight">Lợi nhuận cần tăng mỗi năm, theo từng giả định</h2>
        <p className="mt-1 mb-4 max-w-[74ch] text-sm text-muted tabular-nums">
          Nắm giữ {years} năm. {past != null && <>Ô nền xanh: mức cần đạt không cao hơn tốc độ lợi nhuận 12 tháng qua ({fmtPct(past)}). </>}Ô viền: gần giả định của bạn nhất.
        </p>
        <div tabIndex={0} role="region" aria-labelledby="fin-implied-table" className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-pos">
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead><tr>
              <th scope="col" className="sticky left-0 bg-bg py-2.5 pr-3 text-left font-medium whitespace-nowrap text-muted">Lãi mong muốn</th>
              {d.table_pes.map((m) => <th key={m} scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap text-muted">P/E bán {fmtDec1(m)}</th>)}
            </tr></thead>
            <tbody>
              {d.table_returns.map((r) => (
                <tr key={r} className="border-t border-line">
                  <th scope="row" className="sticky left-0 bg-bg py-2.5 pr-3 text-left font-normal whitespace-nowrap text-fg-2">{fmtInt(r)}% mỗi năm</th>
                  {d.table_pes.map((m) => {
                    const g = lookup(d, r, m, years);
                    const mine = r === nearest(d.table_returns, ret) && m === nearest(d.table_pes, pe);
                    return (
                      <td key={m} aria-current={mine || undefined} className={cx("px-3 py-2.5 text-right whitespace-nowrap", past != null && g <= past && "bg-pos-soft",
                        mine && "font-bold inset-ring-2 inset-ring-pos")}>{fmtPct(g)}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
