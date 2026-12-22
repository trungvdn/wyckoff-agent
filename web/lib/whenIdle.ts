/** Chạy `run` khi trình duyệt rảnh (Safari không có requestIdleCallback thì sau 300ms), chậm nhất `timeout` ms. Trả hàm hủy.
 *  Dùng cho việc tải trước: không tranh mạng và luồng chính với phần đang hiện của trang. */
export function whenIdle(run: () => void, timeout = 3000): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 300);
  return () => clearTimeout(id);
}

/** Chạy lần lượt từng việc khi rảnh (mỗi lúc một request); hàm trả về dừng các việc chưa chạy. Việc lỗi thì bỏ qua. */
export function idleQueue(jobs: (() => Promise<unknown> | undefined)[]): () => void {
  let alive = true;
  const cancel = whenIdle(() => {
    void (async () => {
      for (const job of jobs) {
        if (!alive) return;
        try { await job(); } catch { /* tải trước lỗi: tới lúc cần sẽ tải lại */ }
      }
    })();
  });
  return () => { alive = false; cancel(); };
}
