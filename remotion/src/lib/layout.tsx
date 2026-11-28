import React, { createContext, useContext } from "react";

/**
 * Vị trí các vùng trên màn hình. Video dọc 9:16 (Tap*) dùng `VERTICAL_LAYOUT` mặc định; video ngang 16:9 của khóa
 * học bọc composition trong `<LayoutProvider value={WIDE_LAYOUT}>` nên TopHeader, Beat, KaraokeSubtitle và nền tự
 * đổi chỗ mà không phải viết lại.
 */
export type Box = { left: number; top: number; width: number; height?: number };

export type Layout = {
  /** Tiêu đề: kicker và chữ lớn. `height` có thì chữ canh giữa theo chiều dọc trong khung. */
  header: Box & { align: "center" | "left" };
  /** Vùng thẻ minh họa của Beat, nội dung canh giữa. */
  stage: Box & { height: number };
  subtitle: Box & { fontSize: number };
  /** Tâm vùng sáng của nền, % theo chiều ngang và dọc. */
  glow: { x: number; y: number; w: number; h: number };
};

export const VERTICAL_LAYOUT: Layout = {
  header: { left: 72, top: 170, width: 936, align: "center" },
  stage: { left: 72, top: 600, width: 936, height: 760 },
  subtitle: { left: 72, top: 1420, width: 936, fontSize: 58 },
  glow: { x: 50, y: 52, w: 70, h: 30 },
};

/** 1920×1080: tiêu đề cột trái, thẻ cột phải, phụ đề dải dưới. */
export const WIDE_LAYOUT: Layout = {
  header: { left: 110, top: 90, width: 740, height: 700, align: "left" },
  stage: { left: 900, top: 90, width: 910, height: 700 },
  subtitle: { left: 160, top: 860, width: 1600, fontSize: 50 },
  glow: { x: 70, y: 44, w: 45, h: 45 },
};

const LayoutContext = createContext<Layout>(VERTICAL_LAYOUT);

export const LayoutProvider: React.FC<{ value: Layout; children: React.ReactNode }> = ({ value, children }) => (
  <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>
);

export const useLayout = (): Layout => useContext(LayoutContext);
