"use client";

// Nút Phân tích lại (trước ở khung Hỏi Agent, nay ở khối tổng quan): bỏ cache server, cập nhật dữ liệu, diễn giải lại.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useStatus } from "@/components/layout/StatusContext";
import { ApiError, getAnalysis } from "@/lib/api";
import { readyText } from "@/lib/format";
import type { Timeframe } from "@/lib/types";
import { useExplanation } from "./ExplanationContext";

export function useReanalyze(symbol: string, tf: Timeframe) {
  const router = useRouter();
  const { setStatus } = useStatus();
  const { reload } = useExplanation();
  const [refreshing, startRefresh] = useTransition();

  function reanalyze() {
    startRefresh(async () => {
      setStatus({ kind: "loading", text: `Đang phân tích lại ${symbol}…` });
      try {
        const a = await getAnalysis(symbol, tf, { refresh: true }); // server dựng lại và giữ trong cache
        router.refresh(); // trang (server component) đọc kết quả mới
        reload();
        setStatus({ kind: "ok", text: readyText(symbol, a.as_of) });
      } catch (err) {
        setStatus({ kind: "error", text: err instanceof ApiError ? err.message : "Không phân tích lại được" });
      }
    });
  }

  return { reanalyze, refreshing };
}
