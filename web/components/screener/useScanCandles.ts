"use client";

// Nến ngày cho khung xem nhanh và lưới biểu đồ: hỏi một lần cho cả nhóm mã, giữ trong tab để qua lại không phải tải lại.
import { useCallback, useEffect, useState } from "react";
import { getScanCandles } from "@/lib/api";
import type { ScanCandles } from "@/lib/types";

const MAX_KEPT = 1500;
const kept = new Map<string, ScanCandles>();

/** `version`: lúc lượt quét mới nhất hoàn tất (giá có thể đã được điều chỉnh lại). `waitMs`: lướt nhanh bằng phím thì không tải từng mã. */
export function useScanCandles(symbols: string[], asOf: string | null, version: string | null, waitMs = 0) {
  const [state, setState] = useState<{ failed: string | null; loaded: number }>({ failed: null, loaded: 0 });
  const id = (s: string) => `${s}|${asOf}|${version}`;
  const missing = asOf ? symbols.filter((s) => !kept.has(id(s))).join(",") : "";
  const failedKey = `${missing}|${asOf}`;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!missing || !asOf) return;
    const ctl = new AbortController();
    const timer = window.setTimeout(() => {
      getScanCandles(missing.split(","), asOf, ctl.signal)
        .then((d) => {
          if (kept.size > MAX_KEPT) kept.clear();
          for (const [s, c] of Object.entries(d.candles)) kept.set(`${s}|${asOf}|${version}`, c);
          setState((x) => ({ failed: null, loaded: x.loaded + 1 }));
        })
        .catch(() => { if (!ctl.signal.aborted) setState((x) => ({ ...x, failed: `${missing}|${asOf}` })); });
    }, waitMs);
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [missing, asOf, version, waitMs, attempt]);
  const retry = useCallback(() => { setState((x) => ({ ...x, failed: null })); setAttempt((n) => n + 1); }, []);
  return { get: (s: string) => kept.get(id(s)) ?? null, failed: state.failed === failedKey, retry };
}
