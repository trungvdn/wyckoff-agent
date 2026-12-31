"use client";

// Nến realtime (#70, docs/broker-dnse.md#nến-realtime-70): chỉ admin trên máy chủ đã bật. Hỏi nến đang hình thành mỗi
// 3 giây khi nút Trực tiếp bật, đang trong giờ giao dịch và tab đang hiện. Nến này chỉ để xem, không dùng cho phân tích.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getRealtimeBar, sharedRealtimeStatus } from "@/lib/api";
import type { RealtimeBar, Timeframe } from "@/lib/types";

const POLL_MS = 3000;
const STATUS_MS = 60_000;      // ngoài giờ: hỏi lại trạng thái để tự bắt đầu lúc 09:00
const STORAGE_KEY = "wyckoff_realtime";
const SYNTHETIC = "DEMO";      // dữ liệu tổng hợp, không có trên sàn

function readSaved(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

let memory: boolean | null = null;   // localStorage bị chặn: nhớ trong phiên này
const listeners = new Set<() => void>();

function save(on: boolean) {
  memory = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
  } catch {
    // bỏ qua, đã nhớ trong memory
  }
  for (const f of listeners) f();
}

function subscribeSaved(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

const savedSnapshot = () => memory ?? readSaved();

function subscribeVisibility(f: () => void) {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}

const visibleSnapshot = () => document.visibilityState === "visible";

export interface Realtime {
  /** Tài khoản và máy chủ cho phép: mới hiện nút Trực tiếp */
  enabled: boolean;
  on: boolean;
  /** Đang trong giờ có giá trực tiếp và người dùng bật Trực tiếp; không đổi khi chuyển mã. Watchlist dùng để cùng nguồn với thanh mã */
  session: boolean;
  toggle: () => void;
  /** Kết quả gần nhất khi đang bật; null khi tắt hoặc chưa có */
  data: RealtimeBar | null;
  /** Đang hỏi lần đầu cho mã vừa đổi (chưa có kết quả, chưa lỗi): trang giữ khung cũ tới khi có, đổi một lần */
  pending: boolean;
  /** Có số liệu nhưng lần hỏi gần nhất lỗi hoặc quá `STALE_MS` chưa nhận được kết quả mới: `data` là số cũ, chỉ để tham khảo */
  stale: boolean;
}

/** Quá mức này không nhận được kết quả mới (lỗi mạng, server treo) thì coi số đang hiện là số cũ */
export const STALE_MS = 10_000;

/** `always`: không đọc công tắc Trực tiếp đã lưu (`wyckoff_realtime`), luôn hỏi khi tài khoản và máy chủ cho phép. Biểu đồ
 *  Đầu tư giả lập dùng (người dùng chốt 21/12/2026): trang đó không có nút bật lại, tắt ở biểu đồ Wyckoff từng làm mất nến
 *  hôm nay ở đây.
 *  `paused`: nơi hiện giá đang ẩn (tab giữ sống của Đầu tư giả lập): tạm dừng hỏi, giữ số cuối; hết ẩn thì hỏi ngay. */
export function useRealtime(symbol: string, tf: Timeframe, { always = false, paused = false }: { always?: boolean; paused?: boolean } = {}): Realtime {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const saved = useSyncExternalStore(subscribeSaved, savedSnapshot, () => true);
  const on = always || saved;
  const visible = useSyncExternalStore(subscribeVisibility, visibleSnapshot, () => true);
  const key = `${symbol}|${tf}`;
  const [result, setResult] = useState<{ key: string; bar: RealtimeBar } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  // Mã đang mất kết nối (lỗi hoặc quá STALE_MS không có kết quả mới); về null khi hỏi lại thành công
  const [staleKey, setStaleKey] = useState<string | null>(null);
  const allowed = symbol !== SYNTHETIC;

  // Trạng thái: 403 (không phải admin, chưa bật) coi như tắt và không hỏi lại
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      sharedRealtimeStatus()
        .then((s) => {
          if (!alive) return;
          setEnabled(s.enabled);
          setOpen(s.market_open);
          if (s.enabled && !s.market_open) timer = setTimeout(check, STATUS_MS);
        })
        .catch(() => {
          if (alive) setEnabled(false);
        });
    };
    check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const polling = allowed && enabled && on && open && visible && !paused;
  useEffect(() => {
    if (!polling) return;
    const ctl = new AbortController();
    const k = `${symbol}|${tf}`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let okAt = Date.now();
    // Yêu cầu treo không báo lỗi: kiểm tra định kỳ, quá STALE_MS không có kết quả mới thì đánh dấu số cũ
    const watch = setInterval(() => { if (Date.now() - okAt > STALE_MS) setStaleKey(k); }, 2000);
    const poll = () => {
      getRealtimeBar(symbol, tf, ctl.signal)
        .then((r) => {
          okAt = Date.now();
          setResult({ key: k, bar: r });
          setStaleKey(null);
          if (r.status === "closed") setOpen(false); // hết phiên hoặc cache đã có nến hôm nay
          else timer = setTimeout(poll, POLL_MS);
        })
        .catch(() => {
          if (ctl.signal.aborted) return;
          setFailedKey(k);   // lỗi thì thôi chờ: trang không giữ khung cũ thêm 15 giây
          setStaleKey(k);
          timer = setTimeout(poll, POLL_MS * 5);
        });
    };
    poll();
    return () => {
      ctl.abort();
      clearTimeout(timer);
      clearInterval(watch);
    };
  }, [polling, symbol, tf]);

  const toggle = useCallback(() => save(!savedSnapshot()), []);
  const data = on && result?.key === key ? result.bar : null;
  const pending = polling && result?.key !== key && failedKey !== key;
  // Ngoài lúc đang hỏi (tab ẩn, hết phiên) thì không coi là mất kết nối
  const stale = polling && data != null && staleKey === key;
  return { enabled: enabled && allowed, on, session: enabled && on && open, toggle, data, pending, stale };
}
