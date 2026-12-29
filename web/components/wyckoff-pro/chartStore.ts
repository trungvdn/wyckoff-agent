// Giá trị đổi liên tục theo con trỏ trên biểu đồ (nến đang rê, nhãn sự kiện đang trỏ), để ngoài state của biểu đồ: rê chuột chỉ vẽ lại
// dòng OHLC hoặc ô chú thích, không vẽ lại cả thẻ.
export interface CursorStore<T> {
  get: () => T;
  set: (v: T) => void;
  subscribe: (f: () => void) => () => void;
}

export function createCursorStore<T>(initial: T, same: (a: T, b: T) => boolean): CursorStore<T> {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v) => {
      if (same(v, value)) return;
      value = v;
      subs.forEach((f) => f());
    },
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
  };
}
