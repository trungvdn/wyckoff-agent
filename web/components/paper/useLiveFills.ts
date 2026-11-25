"use client";

// Khớp trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên): khi server bật và còn lệnh
// chờ, hỏi lại tài khoản mỗi 3 giây lúc tab đang hiện; lệnh nào khối lượng khớp tăng thì báo một dòng. Server khớp và
// tính mọi con số; hook này chỉ so hai lần tải để biết lệnh nào vừa khớp thêm.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getPaper } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import type { PaperOrder, PaperOverview } from "@/lib/types";
import { SIDE } from "./labels";

const POLL_MS = 3000;
const SHOW_MS = 10_000;

export interface FillNotice {
  key: string;
  text: string;
}

function subscribeVisibility(f: () => void) {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
}

const visibleSnapshot = () => document.visibilityState === "visible";

/** Dòng báo cho các lệnh có khối lượng khớp tăng giữa hai lần tải. */
export function fillNotices(before: PaperOrder[], after: PaperOrder[]): FillNotice[] {
  const prev = new Map(before.map((o) => [o.id, o.filled]));
  return after
    .filter((o) => o.filled > (prev.get(o.id) ?? 0))
    .map((o) => {
      const added = o.filled - (prev.get(o.id) ?? 0);
      const done = o.status === "filled" ? ", đã khớp đủ" : ` (${fmtInt(o.filled)}/${fmtInt(o.quantity)})`;
      return { key: `${o.id}-${o.filled}`, text: `Lệnh #${o.id} ${SIDE[o.side].toLowerCase()} ${o.symbol} khớp thêm ${fmtInt(added)} cổ phiếu${done}` };
    });
}

export function useLiveFills(data: PaperOverview, apply: (d: PaperOverview, filled: boolean) => void, account: string | null) {
  const visible = useSyncExternalStore(subscribeVisibility, visibleSnapshot, () => true);
  const [notices, setNotices] = useState<FillNotice[]>([]);
  const ordersRef = useRef(data.orders);
  useEffect(() => {
    ordersRef.current = data.orders;
  }, [data.orders]);
  const polling = data.live_matching && visible && data.orders.some((o) => o.status === "pending");

  useEffect(() => {
    if (!polling) return;
    const ctl = new AbortController();
    const timer = setInterval(() => {
      getPaper(ctl.signal, account)
        .then((next) => {
          const fresh = fillNotices(ordersRef.current, next.orders);
          ordersRef.current = next.orders;
          apply(next, fresh.length > 0);
          if (fresh.length) setNotices((cur) => [...cur, ...fresh].slice(-4));
        })
        .catch(() => undefined);    // mạng chập chờn: lần sau hỏi lại
    }, POLL_MS);
    return () => {
      ctl.abort();
      clearInterval(timer);
    };
  }, [polling, account, apply]);

  useEffect(() => {
    if (!notices.length) return;
    const timer = setTimeout(() => setNotices((cur) => cur.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [notices]);

  return notices;
}
