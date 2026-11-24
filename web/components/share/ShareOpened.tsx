"use client";

// Đếm một lượt mở link thẻ chia sẻ (#86 bước 6): gọi từ trình duyệt (máy thu thập link của mạng xã hội thường không chạy
// JavaScript), mỗi phiên trình duyệt một lần. Không lưu IP; lỗi thì bỏ qua.
import { useEffect } from "react";
import { markShareOpened } from "@/lib/api";

export function ShareOpened({ token }: { token: string }) {
  useEffect(() => {
    const key = `wyckoff:share-opened:${token}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // trình duyệt chặn sessionStorage: vẫn đếm
    }
    markShareOpened(token).catch(() => {});
  }, [token]);
  return null;
}
