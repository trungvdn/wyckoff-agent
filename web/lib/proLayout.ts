// Bố cục trang Phương pháp Wyckoff (components/wyckoff-pro/WyckoffPro.tsx): hai cột đang ẩn hay hiện (nhớ trên trình duyệt này, chỉ áp cho màn
// rộng), chiều cao còn lại của cửa sổ dưới thanh mã, bề ngang của khung.
import { useCallback, useLayoutEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { readStore, writeStore } from "./wyckoffPro";

export type Column = "list" | "analysis";
export type ShownColumns = Record<Column, boolean>;

/** Chỉ là hai cờ hiển thị, không có mã hay dữ liệu nào nên dùng chung cho mọi tài khoản trên máy. */
const KEY = "wyckoff:pro:columns";
const BOTH: ShownColumns = { list: true, analysis: true };
let shown: ShownColumns | undefined;
const listeners = new Set<() => void>();

/** Đọc bản đã lưu; hỏng hoặc lạ thì coi như hiện cả hai cột. */
export function parseColumns(raw: string | null): ShownColumns {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<ShownColumns> | null) : null;
    return { list: v?.list !== false, analysis: v?.analysis !== false };
  } catch {
    return BOTH;
  }
}

const current = () => (shown ??= parseColumns(readStore(KEY)));

function subscribe(f: () => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

export function useColumns(): { shown: ShownColumns; toggle: (which: Column) => void } {
  const value = useSyncExternalStore(subscribe, current, () => BOTH);
  const toggle = useCallback((which: Column) => {
    shown = { ...current(), [which]: !current()[which] };
    writeStore(KEY, JSON.stringify(shown));
    listeners.forEach((f) => f());
  }, []);
  return { shown: value, toggle };
}

/** Làn RSI, MACD kéo được mép trên để đổi chiều cao; giá trị là tỷ lệ so với chiều cao vẽ của biểu đồ, nhớ trên trình duyệt này. */
export type Lane = "rsi" | "macd";
export type LaneShare = Partial<Record<Lane, number>>;
const LANE_KEY = "wyckoff:pro:lanes";

/** Hỏng, lạ hoặc ngoài khoảng hợp lý thì bỏ, làn đó về chiều cao mặc định. */
export function parseLanes(raw: string | null): LaneShare {
  try {
    const v = raw ? (JSON.parse(raw) as LaneShare | null) : null;
    const ok = (x: unknown): x is number => typeof x === "number" && x > 0 && x < 1;
    return { ...(ok(v?.rsi) && { rsi: v.rsi }), ...(ok(v?.macd) && { macd: v.macd }) };
  } catch {
    return {};
  }
}
export const readLanes = () => parseLanes(readStore(LANE_KEY));
export const saveLanes = (v: LaneShare) => writeStore(LANE_KEY, JSON.stringify(v));

/** Đặt biến CSS `--above` trên khung trang: khoảng từ đầu trang tới hết thanh mã khi chưa cuộn (dải chỉ số, menu, thông báo, hạn mức, thanh mã),
 *  đo thật nên phần nào đổi chiều cao thì vùng biểu đồ co theo. Trả về bề ngang của khung. `ready` đổi khi thanh mã được vẽ lại. */
export function useRoom(ref: RefObject<HTMLElement | null>, ready: unknown): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    const top = page.querySelector<HTMLElement>("[data-page-top]");
    const measure = () => {
      setWidth(page.clientWidth);
      if (!top) return page.style.removeProperty("--above");
      const above = `${Math.ceil(top.getBoundingClientRect().bottom + window.scrollY)}px`;
      if (page.style.getPropertyValue("--above") !== above) page.style.setProperty("--above", above);
    };
    measure();
    // Phần phía trên trang đổi chiều cao (chỉ số vừa về, thông báo hiện ra) thì body đổi chiều cao theo
    const ro = new ResizeObserver(measure);
    for (const el of [document.body, page, top]) if (el) ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, ready]);
  return width;
}
