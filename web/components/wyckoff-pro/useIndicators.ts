// Số của các chỉ báo đang chọn, tải từ server theo mã và khung đang xem. Đổi chỉ báo trên cùng dữ liệu thì giữ số đã có trong lúc chờ.
import { useCallback, useEffect, useState } from "react";
import { getIndicators } from "@/lib/api";
import { indicatorId, type Indicator } from "@/lib/chartIndicators";
import type { Analysis, IndicatorSeries } from "@/lib/types";

export interface IndicatorData {
  series: IndicatorSeries;
  status: "ready" | "loading" | "error";
  retry: () => void;
}

const EMPTY: IndicatorSeries = {};

export function useIndicators(d: Analysis, items: Indicator[]): IndicatorData {
  const ids = items.map(indicatorId).join(",");
  const [got, setGot] = useState<{ d: Analysis; series: IndicatorSeries } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${d.symbol}-${d.timeframe}-${d.bars.length}-${ids}-${attempt}`;
  const series = got?.d === d ? got.series : EMPTY;
  const ready = items.every((x) => indicatorId(x) in series);
  useEffect(() => {
    if (!ids || ready) return;
    const stop = new AbortController();
    getIndicators(d.symbol, d.timeframe, ids, stop.signal).then((r) => {
      // Dữ liệu trên máy chủ mới hơn biểu đồ đang xem thì số lệch cột: chờ Phân tích lại
      if (r.count !== d.bars.length || r.last !== d.bars[d.bars.length - 1]?.t) return setFailed(key);
      setFailed(null);
      setGot((old) => ({ d, series: { ...(old?.d === d ? old.series : {}), ...r.series } }));
    }).catch(() => { if (!stop.signal.aborted) setFailed(key); });
    return () => stop.abort();
  }, [d, ids, ready, key]);
  const retry = useCallback(() => { setFailed(null); setAttempt((n) => n + 1); }, []);
  return { series, status: ready ? "ready" : failed === key ? "error" : "loading", retry };
}
