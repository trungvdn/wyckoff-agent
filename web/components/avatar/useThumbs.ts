"use client";

// Ảnh nhỏ của kiểu tóc, trang phục, phụ kiện ở Studio nhân vật: vẽ từ mô hình 3D sau khi khung đã hiện.
import { useEffect, useRef, useState } from "react";
import type { Avatar } from "@/lib/avatar";
import type { ThumbKey, ThumbPainter } from "./studioScene";

/** `null`: đang vẽ lần đầu; mảng rỗng: máy không có WebGL, ô chỉ hiện chữ. Đổi màu thì giữ ảnh cũ tới khi có ảnh mới. */
export function useThumbs(key: ThumbKey | null, avatar: Avatar): string[] | null {
  const painter = useRef<Promise<ThumbPainter | null> | null>(null);
  const [shown, setShown] = useState<{ key: ThumbKey; urls: string[] } | null>(null);

  useEffect(() => () => {
    void painter.current?.then((p) => p?.dispose());
    painter.current = null;
  }, []);

  useEffect(() => {
    if (!key) return;
    let stop = false;
    // Đợi một nhịp để cú bấm và sân khấu vẽ trước
    const timer = setTimeout(async () => {
      painter.current ??= import("./studioScene").then((m) => new m.ThumbPainter()).catch(() => null);
      const p = await painter.current;
      if (!stop) setShown({ key, urls: p?.paint(key, avatar) ?? [] });
    }, 30);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [key, avatar]);

  return shown && shown.key === key ? shown.urls : null;
}
