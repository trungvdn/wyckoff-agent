"use client";

// Lịch sử lượt quét (khoảng 0,4 MB khi nén) tải sau khi danh sách đã hiện, giữ trong tab tới khi có lượt quét mới.
import { useCallback, useEffect, useMemo, useState } from "react";
import { getScanHistory } from "@/lib/api";
import { unpackHistory, type HistorySession } from "@/lib/screenerHistory";
import type { ScanHistoryData } from "@/lib/types";

let memory: { version: string; data: ScanHistoryData } | null = null;

export interface ScanHistory {
  /** null: đang tải hoặc tải lỗi */
  sessions: HistorySession[] | null;
  failed: boolean;
  retry: () => void;
}

/** `version`: lúc lượt quét mới nhất hoàn tất, null khi chưa có lượt nào. Quét lại thì giữ số cũ tới khi số mới về. */
export function useScanHistory(version: string | null, held: string[]): ScanHistory {
  const [data, setData] = useState<ScanHistoryData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!version) return;
    const ctl = new AbortController();
    (memory?.version === version ? Promise.resolve(memory.data) : getScanHistory(ctl.signal))
      .then((d) => {
        if (ctl.signal.aborted) return;
        memory = { version, data: d };
        setData(d);
        setFailed(null);
      })
      .catch(() => { if (!ctl.signal.aborted) setFailed(version); });
    return () => ctl.abort();
  }, [version, attempt]);
  const heldKey = held.join(",");
  const sessions = useMemo(() => (data ? unpackHistory(data, new Set(heldKey.split(","))) : null), [data, heldKey]);
  const retry = useCallback(() => { setFailed(null); setAttempt((n) => n + 1); }, []);
  return { sessions, failed: failed != null && failed === version && !sessions, retry };
}
