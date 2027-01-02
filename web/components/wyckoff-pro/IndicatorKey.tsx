"use client";

// Tên và số các đường trên giá tại nến dưới con trỏ, góc trên trái vùng nến; đang tải hay lỗi thì nói ở đây. Chỉ vẽ lại phần này khi rê chuột.
import { useSyncExternalStore } from "react";
import { indicatorId, indicatorLabel, CATALOG, colorsOf, type Indicator } from "@/lib/chartIndicators";
import { fmtInt, fmtPrice } from "@/lib/format";
import type { CursorStore } from "./chartStore";
import type { IndicatorData } from "./useIndicators";
import css from "./Pro.module.css";

export function IndicatorKey({ items, data, store, at, top }: {
  items: Indicator[];
  data: IndicatorData;
  /** Nến dưới con trỏ; "forecast" là vùng Dự đoán, không có số */
  store: CursorStore<{ index: number } | "forecast" | null>;
  /** Nến đọc số khi con trỏ không ở trên biểu đồ; nến đang khớp chưa có số nên hiện "—" */
  at: number;
  top: number;
}) {
  const hover = useSyncExternalStore(store.subscribe, store.get, () => null);
  const i = hover && hover !== "forecast" ? hover.index : at;
  const lines = items.filter((x) => !CATALOG[x.kind].lane);
  if (!items.length) return null;
  return (
    <div className={css.indKey} style={{ top }} data-indicator-key>
      {hover !== "forecast" && lines.flatMap((x) => {
        const s = data.series[indicatorId(x)];
        if (!s) return [];
        // EMA: mỗi đường một ô theo màu của nó
        const parts = "fast" in s ? colorsOf(x.kind, x.color).map((c, k) => ({ color: c, name: `EMA ${x.params[k]}`, value: fmtPrice((k ? s.slow : s.fast)[i]) }))
          : "values" in s ? [{ color: x.color, name: indicatorLabel(x), value: fmtPrice(s.values[i]) }]
          : "upper" in s ? [{ color: x.color, name: indicatorLabel(x), value: `${fmtPrice(s.upper[i])} – ${fmtPrice(s.lower[i])}` }] : [];
        return parts.map((p) => <span key={`${indicatorId(x)}-${p.name}`} style={{ color: `var(--color-ind-${p.color})` }}>{p.name} <b className="tabular-nums">{p.value}</b></span>);
      })}
      {items.map((x) => {
        const s = data.series[indicatorId(x)];
        return s && "rows" in s && (
          <span key={indicatorId(x)} className="text-fg-2" title="Ước tính: khối lượng mỗi nến rải đều trên biên độ cao thấp của nến đó">
            VP {fmtInt(s.sessions)} nến (ước tính) · POC <b className="tabular-nums text-pro">{fmtPrice(s.poc)}</b> · Vùng giá trị <b className="tabular-nums">{fmtPrice(s.value_low)} – {fmtPrice(s.value_high)}</b>
          </span>
        );
      })}
      {data.status === "loading" && <span role="status" className="text-muted">Đang tải chỉ báo…</span>}
      {data.status === "error" && <span role="alert" className="text-neg">Chưa tải được chỉ báo. <button type="button" onClick={data.retry}>Thử lại</button></span>}
    </div>
  );
}
