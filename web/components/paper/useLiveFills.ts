"use client";

// Khớp trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên): khi server bật và còn lệnh
// chờ hoặc có cổ phiếu (giá danh mục theo giá khớp trực tiếp), hỏi lại tài khoản mỗi 3 giây lúc tab đang hiện; lệnh nào khối lượng khớp tăng thì báo một dòng. Server khớp và
// tính mọi con số; hook này chỉ so hai lần tải để biết lệnh nào vừa khớp thêm.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getPaper } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import type { PaperOrder, PaperOverview } from "@/lib/types";
import { SIDE } from "./labels";

const POLL_MS = 3000;
const IDLE_MS = 60_000;     // có cổ phiếu nhưng ngoài phiên
const SHOW_MS = 10_000;
const BUSY_MS = 10_000;

export interface FillNotice {
  key: string;
  text: string;
  /** Mã và chiều của lệnh: dòng báo khớp Mua có nút Đặt quy tắc bán khi mã chưa có quy tắc */
  symbol: string;
  side: PaperOrder["side"];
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
      // Lệnh đã sửa: `quantity` là tổng nên phần đã khớp cũng là tổng cả chuỗi (`done`)
      const done = o.status === "filled" ? ", đã khớp đủ" : ` (${fmtInt(o.done)}/${fmtInt(o.quantity)})`;
      return { key: `${o.id}-${o.filled}`, symbol: o.symbol, side: o.side, text: `Lệnh #${o.id} ${SIDE[o.side].toLowerCase()} ${o.symbol} khớp thêm ${fmtInt(added)} cổ phiếu${done}` };
    });
}

/** `paused`: đang đổi tài khoản (số liệu đang hiện còn là của tài khoản cũ) hoặc tab Đặt lệnh đang ẩn, tạm không hỏi lại.
 *  `check`: hỏi lại một lần ngay (quay lại tab), cũng báo lệnh khớp thêm kể từ lần tải trước; trả true khi có. */
export function useLiveFills(data: PaperOverview, apply: (d: PaperOverview, filled: boolean) => void, account: string | null,
  paused = false): { notices: FillNotice[]; check: (signal?: AbortSignal) => Promise<boolean> } {
  const visible = useSyncExternalStore(subscribeVisibility, visibleSnapshot, () => true);
  const [notices, setNotices] = useState<FillNotice[]>([]);
  const ordersRef = useRef(data.orders);
  useEffect(() => {
    ordersRef.current = data.orders;
  }, [data.orders]);
  // Giá danh mục theo giá khớp trực tiếp: có cổ phiếu thì cũng tải lại; ngoài phiên hỏi thưa để biết lúc phiên mở
  const pending = data.orders.some((o) => o.status === "pending");
  const holding = data.positions.some((p) => p.quantity > 0);
  const polling = !paused && data.live_matching && visible && (pending || holding);
  const every = pending || data.live_prices ? POLL_MS : IDLE_MS;

  const accountRef = useRef(account);
  useEffect(() => {
    accountRef.current = account;
  }, [account]);
  const check = useCallback(async (signal?: AbortSignal) => {
    const next = await getPaper(signal, account);
    // Đã đổi tài khoản trong lúc chờ: chỉ giao số liệu (vào cache của tài khoản đó), không so lệnh của hai tài khoản
    const same = accountRef.current === account;
    const fresh = same ? fillNotices(ordersRef.current, next.orders) : [];
    if (same) ordersRef.current = next.orders;
    apply(next, fresh.length > 0);
    if (fresh.length) setNotices((cur) => [...cur, ...fresh].slice(-4));
    return fresh.length > 0;
  }, [account, apply]);

  useEffect(() => {
    if (!polling) return;
    const ctl = new AbortController();
    let sentAt = 0;     // 0: không có lần hỏi nào đang chờ
    const timer = setInterval(() => {
      // Máy chủ chậm hơn nhịp hỏi: chờ lần trước xong, không xếp chồng request; quá BUSY_MS thì coi như treo, hỏi lại
      if (sentAt && Date.now() - sentAt < BUSY_MS) return;
      const at = Date.now();
      sentAt = at;
      check(ctl.signal)
        .catch(() => undefined)     // mạng chập chờn: lần sau hỏi lại
        .finally(() => { if (sentAt === at) sentAt = 0; });
    }, every);
    return () => {
      ctl.abort();
      clearInterval(timer);
    };
  }, [polling, every, check]);

  useEffect(() => {
    if (!notices.length) return;
    const timer = setTimeout(() => setNotices((cur) => cur.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [notices]);

  return { notices, check };
}
