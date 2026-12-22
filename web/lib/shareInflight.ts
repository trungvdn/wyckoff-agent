/** Gộp các lời gọi trùng nhau đang chạy: nhiều component cùng hỏi một API lúc mở trang thì chỉ gửi một request. Không giữ
 *  kết quả sau khi xong (lần gọi sau luôn hỏi lại server), nên không có số cũ và không lẫn dữ liệu giữa các lần đăng nhập. */
export function shareInflight<T>(load: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  return () => {
    running ??= load().finally(() => { running = null; });
    return running;
  };
}
