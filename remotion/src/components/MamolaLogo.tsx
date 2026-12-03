import React from "react";
import { Img, staticFile } from "remotion";

/** Màu nhận diện Mamola, khớp token --color-brand* ở web/app/globals.css. */
export const BRAND = {
  green: "#10B981",
  light: "#34D399",
  pale: "#6EE7B7",
  deep: "#065F46",
  ola: "#FFFFFF",
  glow: "rgba(52, 211, 153, 0.55)",
} as const;

/** Ảnh mầm 408×331, ảnh chữ 1032×209 (bản "ola" trắng cho nền tối), chép từ web/public/images/logo-mamola-*.png:
 *  cùng logo chính thức với web/components/common/MamolaLogo.tsx (nhận diện mới ngày 02/12/2026). */
const MARK_RATIO = 408 / 331;
const WORD_RATIO = 1032 / 209;
/** Chữ cao 0,7 lần hình mầm, khoảng cách 0,25 lần (tỷ lệ cỡ `md` trên web: mầm 40px, chữ 28px). */
const WORD_SCALE = 0.7;
const GAP_SCALE = 0.25;

/** Chiều rộng logo theo chiều cao hình mầm, để đặt chữ bên cạnh không đè lên logo. */
export const mamolaLogoWidth = (height: number) =>
  Math.round(height * MARK_RATIO + height * GAP_SCALE + height * WORD_SCALE * WORD_RATIO);

/** Logo Mamola cho video: hình mầm hai lá bóng và chữ "Mam" xanh ngọc, "ola" trắng. `height`: chiều cao hình mầm (px). */
export const MamolaLogo: React.FC<{ height?: number }> = ({ height = 38 }) => {
  const word = height * WORD_SCALE;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: height * GAP_SCALE }}>
      <Img
        src={staticFile("brand/logo-mamola-mark.png")}
        style={{ width: height * MARK_RATIO, height, flexShrink: 0, filter: `drop-shadow(0 0 ${height * 0.16}px ${BRAND.glow})` }}
      />
      <Img src={staticFile("brand/logo-mamola-wordmark.png")} style={{ width: word * WORD_RATIO, height: word, flexShrink: 0 }} />
    </div>
  );
};
