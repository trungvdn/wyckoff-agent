"use client";

import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import type { Slide } from "@/lib/types";
import { SlideView } from "./SlideView";

/** Dữ liệu một khung hình do scripts/build_video.py đẩy vào qua `window.__showSlide`. */
export interface FrameData {
  /** Khóa duy nhất của khung hình; vẽ xong thì gán vào `document.body.dataset.slideReady` */
  key: string;
  slide: Slide;
  /** Dòng chân trang, ví dụ "Phương pháp Wyckoff · 1.1 Mục đích của cuốn sách" */
  caption: string;
  index: number;
  total: number;
}

declare global {
  interface Window {
    __showSlide?: (data: FrameData) => void;
  }
}

/**
 * Slide dài hơn khung (sơ đồ nhiều bước) thì thu nhỏ bằng `zoom` cho vừa: trên trang bài học thẻ slide cuộn được,
 * trong video thì không. Chiều cao bù `100% / zoom` để khung vẫn kín; thu nhỏ làm chữ xuống dòng ít đi nên lặp vài lần.
 */
function fit(el: HTMLDivElement | null): boolean {
  if (!el) return true;
  let zoom = 1;
  const apply = () => {
    el.style.zoom = String(zoom);
    el.style.height = `${100 / zoom}%`;
  };
  apply();
  for (let i = 0; i < 4 && el.scrollHeight > el.clientHeight + 1; i++) {
    zoom *= (el.clientHeight / el.scrollHeight) * 0.98;
    apply();
  }
  return el.scrollHeight <= el.clientHeight + 1;
}

/**
 * Phủ kín màn hình một slide như trên trang bài học, kèm chân trang (bài và số slide).
 * Script mở trang ở 1280×720 (bố cục màn rộng) với tỉ lệ điểm ảnh 1,5, gọi `__showSlide`, chờ `data-slide-ready` rồi chụp ảnh 1920×1080.
 */
export function SlideFrame() {
  const [data, setData] = useState<FrameData | null>(null);
  const fitRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.__showSlide = setData;
    // Video bài giảng luôn dựng ở bộ màu Tối (#73), dù trình duyệt đang chọn giao diện nào
    document.documentElement.setAttribute("data-theme-choice", "dark");
    window.__applyTheme?.();
    document.body.dataset.frameReady = "1";
    return () => {
      delete window.__showSlide;
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    // Chờ font tải xong, thu nhỏ nội dung nếu tràn khung (video không cuộn được), vẽ xong rồi mới báo cho script
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      // Vẫn tràn (sơ đồ rộng hết khung không nhỏ đi khi zoom): báo để script cảnh báo
      document.body.dataset.slideOverflow = fit(fitRef.current) ? "" : data.key;
      requestAnimationFrame(() => {
        if (!cancelled) document.body.dataset.slideReady = data.key;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [data]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-4 bg-bg px-10 pt-8 pb-5">
      {data ? (
        <>
          <Card aria-roledescription="slide" className="min-h-0 flex-1 gap-0 overflow-hidden p-9">
            <div ref={fitRef} className="flex h-full flex-col">
              <SlideView slide={data.slide} />
            </div>
          </Card>
          <div className="flex items-center gap-4 text-[13px] text-muted">
            <span className="min-w-0 flex-1 truncate">{data.caption}</span>
            <div className="h-1 w-32 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-full rounded-full bg-pos" style={{ width: `${(data.index / data.total) * 100}%` }} />
            </div>
            <span className="font-mono tabular-nums">{data.index} / {data.total}</span>
          </div>
        </>
      ) : (
        <p className="m-auto text-muted">Trang này dùng cho script dựng video bài giảng.</p>
      )}
    </div>
  );
}
