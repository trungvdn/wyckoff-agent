"use client";

// Giá hiện tại ở khối tổng quan trang Phương pháp Wyckoff (StockOverview). Giá do biểu đồ biết (nến cuối hoặc giá khớp
// realtime #70, một nơi hỏi realtime) -> biểu đồ đặt giá qua <SetQuote />, khối tổng quan đọc bằng useHeaderQuote; gỡ khi rời trang.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export interface HeaderQuote {
  symbol: string;
  price: number;
  change: number | null;
  changePct: number | null;
  /** Nhãn trạng thái: "Trực tiếp · 11:29:50" khi có giá khớp trong phiên, còn lại là ngày của giá đóng cửa.
   *  `kind`: live (giá khớp trong phiên), stale (mất kết nối, giữ số cuối), note (chờ khớp, chờ đồng bộ), close (đóng cửa nến cuối) */
  badge: { text: string; live: boolean; title?: string; kind: "live" | "stale" | "note" | "close" };
}

const Ctx = createContext<{ quote: HeaderQuote | null; setQuote: (q: HeaderQuote | null) => void } | null>(null);

export function QuoteProvider({ children }: { children: ReactNode }) {
  const [quote, setQuote] = useState<HeaderQuote | null>(null);
  return <Ctx.Provider value={{ quote, setQuote }}>{children}</Ctx.Provider>;
}

export function useHeaderQuote() {
  return useContext(Ctx)?.quote ?? null;
}

/** Đặt giá cho thanh tiêu đề; rời trang (unmount) thì gỡ để trang khác không hiện giá cũ. */
export function SetQuote({ quote }: { quote: HeaderQuote }) {
  const setQuote = useContext(Ctx)?.setQuote;
  const { symbol, price, change, changePct, badge } = quote;
  useEffect(() => {
    setQuote?.({ symbol, price, change, changePct, badge: { text: badge.text, live: badge.live, title: badge.title, kind: badge.kind } });
  }, [setQuote, symbol, price, change, changePct, badge.text, badge.live, badge.title, badge.kind]);
  useEffect(() => () => setQuote?.(null), [setQuote]);
  return null;
}
