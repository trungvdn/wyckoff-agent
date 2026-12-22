import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct, fmtPrice } from "@/lib/format";
import type { WyckoffReading } from "@/lib/reading";
import { Mark } from "./bits";

const LOG: Record<string, { text: string; dot: string }> = {
  confirmed: { text: "được xác nhận", dot: "bg-pos" }, rejected: { text: "bị bác bỏ", dot: "bg-neg" }, developing: { text: "bắt đầu hình thành", dot: "bg-event" },
};

/** Hai giả thuyết với từng điều kiện, và nhật ký xác nhận / bác bỏ (kể cả những lần sai) */
export function Evidence({ data }: { data: WyckoffReading }) {
  const rows = data.hypotheses.filter((h) => h.conditions.length > 0);
  return (
    <div className="grid gap-x-10 gap-y-8 wide:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
      <section aria-labelledby="hyp-h">
        <h2 id="hyp-h" className="m-0 mb-3 text-[17px] font-semibold">{rows.length > 1 ? (data.range ? "Hai giả thuyết đang tranh chấp" : "Hai giả thuyết ở nền gần nhất") : rows[0]?.rejected ? "Giả thuyết gần nhất" : "Giả thuyết đang xét"}</h2>
        {rows.length === 0 ? <p className="m-0 text-[13.5px] text-muted">Chưa có giả thuyết nào để so. Hệ thống chỉ lập giả thuyết khi giá đi ngang thành nền.</p> : (
          <div className={cx("grid gap-x-10 gap-y-7", rows.length > 1 && "md:grid-cols-2")}>
            {rows.map((h) => {
              const on = h.rejected ? "bg-faint" : h.side === "demand" ? "bg-pos" : "bg-neg", dot = h.rejected ? "text-muted" : h.side === "demand" ? "text-pos" : "text-neg";
              return (
                <div key={h.side}>
                  <div className="flex items-baseline justify-between gap-3"><h3 className="m-0 text-sm font-semibold">{h.label}</h3><span className="text-[13px] whitespace-nowrap tabular-nums">{fmtInt(h.met)} trên {fmtInt(h.conditions.length)} điều kiện</span></div>
                  {h.rejected && <p className="mt-1 mb-0 text-[13px] text-neg">Đã bị bác bỏ{h.reason ? `: ${h.reason}` : ""}. Các điều kiện dưới đây là lúc giả thuyết còn hiệu lực.</p>}
                  <div aria-hidden="true" className="my-2.5 flex gap-1">{h.conditions.map((c, i) => <span key={c.key} className={cx("h-2 flex-1 rounded-sm", i < h.met ? on : "bg-raised")} />)}</div>
                  <ul className={cx("m-0 list-none p-0", rows.length === 1 && "grid gap-x-10 md:grid-cols-2")}>
                    {[...h.conditions].sort((a, b) => Number(b.met) - Number(a.met)).map((c) => (
                      <li key={c.key} className="grid grid-cols-[18px_1fr] gap-2 border-b border-grid py-2"><Mark on={c.met} tone={dot} /><div className={cx("text-[13.5px]", c.met ? "font-medium" : "text-muted")}>{c.label}<small className="block text-[12.5px] font-normal text-muted tabular-nums">{c.detail}</small></div></li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        {data.note && <p className="mt-4 mb-0 max-w-[80ch] text-[13px] text-muted">{data.note}</p>}
      </section>
      <section aria-labelledby="log-h">
        <h2 id="log-h" className="m-0 mb-3 text-[17px] font-semibold">Nhật ký bằng chứng</h2>
        {data.log.length === 0 ? <p className="m-0 text-[13.5px] text-muted">Chưa có lần xác nhận hay bác bỏ nào.</p> : (
          <ol className="m-0 list-none p-0">
            {data.log.map((l) => {
              const s = LOG[l.status] ?? { text: "ở mức tiềm năng", dot: "bg-faint" };
              return (
                <li key={`${l.date}-${l.subject}-${l.status}`} className="relative border-l border-line-strong pb-3.5 pl-4 text-[13px] last:pb-0">
                  <span aria-hidden="true" className={cx("absolute top-1.5 -left-[4.5px] size-2 rounded-full", s.dot)} />
                  <time className="block text-xs text-muted tabular-nums">{fmtDate(l.date)}</time>
                  <b className="font-semibold">{l.subject} {s.text}</b><span className="block text-muted">{l.reason}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

/** Thước mốc giá: hai mức làm nhận định đổi, so với giá hiện tại */
export function PriceRuler({ data }: { data: WyckoffReading }) {
  const d = data.decision, close = data.bars[data.bars.length - 1].c;
  if (!d || d.confirm == null || d.invalidate == null || d.confirm === d.invalidate) return null;
  const up = d.confirm > d.invalidate, lo = Math.min(d.confirm, d.invalidate), hi = Math.max(d.confirm, d.invalidate);
  const span = Math.max(hi, close) - Math.min(lo, close), a = Math.min(lo, close) - span * 0.45, b = Math.max(hi, close) + span * 0.75;
  const pos = (p: number) => `${((p - a) / (b - a)) * 100}%`;
  const item = (confirm: boolean) => {
    const price = (confirm ? d.confirm : d.invalidate) as number, good = confirm === up;
    return (
      <div className={cx("min-w-0", price === hi && "text-right")}>
        <p className={cx("m-0 text-[13px] font-semibold", good ? "text-pos" : "text-neg")}>{(confirm ? d.confirm_label : d.invalidate_label) ?? (confirm ? "Mức xác nhận" : "Mức vô hiệu")}</p>
        <p className="m-0 text-[13px] tabular-nums">Đóng cửa {price === hi ? "trên" : "dưới"} <b className="font-semibold">{fmtPrice(price)}</b> <span className="text-muted">({fmtPct(confirm ? d.confirm_pct : d.invalidate_pct)})</span></p>
      </div>
    );
  };
  return (
    <section aria-labelledby="rule-h" className="rounded-[10px] border border-line bg-surface p-4 wide:px-5">
      <h2 id="rule-h" className="m-0 text-[17px] font-semibold">Điều gì sẽ thay đổi nhận định này</h2>
      <div className="relative mt-9 mb-4">
        <span className="absolute -top-6 -translate-x-1/2 text-[13px] font-semibold whitespace-nowrap tabular-nums" style={{ left: pos(close) }}>Giá {fmtPrice(close)}</span>
        <div aria-hidden="true" className="flex h-2.5 gap-0.5">
          <span className={cx("rounded-sm", up ? "bg-neg-dim" : "bg-pos-dim")} style={{ width: pos(lo) }} />
          <span className="rounded-sm bg-raised" style={{ width: `${((hi - lo) / (b - a)) * 100}%` }} />
          <span className={cx("flex-1 rounded-sm", up ? "bg-pos-dim" : "bg-neg-dim")} />
        </div>
        <span aria-hidden="true" className="absolute -top-1 h-[18px] w-0.5 -translate-x-1/2 bg-fg" style={{ left: pos(close) }} />
      </div>
      <div className="grid grid-cols-2 gap-4">{item(!up)}{item(up)}</div>
      {close > lo && close < hi && <p className="mt-2 mb-0 text-[13px] text-muted">Giữa hai mức này nền kéo dài, chưa có gì mới.</p>}
    </section>
  );
}
