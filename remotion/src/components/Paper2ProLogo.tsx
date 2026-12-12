import React from "react";
import { Img, staticFile } from "remotion";

/** Ảnh ngôi sao 395×389, ảnh chữ 1340×294 (bản "Paper", "Pro" trắng cho nền tối), chép từ
 *  web/public/images/logo-paper2pro-*.png: cùng logo với web/components/common/Paper2ProLogo.tsx. */
const MARK_RATIO = 395 / 389;
const WORD_RATIO = 1340 / 294;
/** Chữ cao 0,6 lần ngôi sao, khoảng cách 0,25 lần (tỷ lệ cỡ `md` trên web: sao 36px, chữ 22px). */
const WORD_SCALE = 0.6;
const GAP_SCALE = 0.25;

export const paper2ProLogoWidth = (height: number) =>
  Math.round(height * MARK_RATIO + height * GAP_SCALE + height * WORD_SCALE * WORD_RATIO);

/** Logo Paper2Pro cho video nền tối. `height`: chiều cao ngôi sao (px). */
export const Paper2ProLogo: React.FC<{ height?: number }> = ({ height = 38 }) => {
  const word = height * WORD_SCALE;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: height * GAP_SCALE }}>
      <Img
        src={staticFile("brand/logo-paper2pro-mark.png")}
        style={{ width: height * MARK_RATIO, height, flexShrink: 0, filter: `drop-shadow(0 0 ${height * 0.16}px rgba(16, 185, 129, 0.5))` }}
      />
      <Img src={staticFile("brand/logo-paper2pro-wordmark.png")} style={{ width: word * WORD_RATIO, height: word, flexShrink: 0 }} />
    </div>
  );
};
