import { loadFont } from "@remotion/google-fonts/Nunito";
import React from "react";

// Chữ logo FinMầm: Nunito 800, không chân, bo tròn (cùng font logo trên web: web/app/layout.tsx)
const { fontFamily: BRAND_FONT } = loadFont("normal", { weights: ["800"], subsets: ["latin", "vietnamese"] });

/** Màu nhận diện FinMầm, khớp token --color-brand* ở web/app/globals.css. */
export const BRAND = {
  green: "#10B981",
  light: "#34D399",
  pale: "#6EE7B7",
  deep: "#065F46",
  fin: "#FFFFFF",
  glow: "rgba(52, 211, 153, 0.55)",
} as const;

/** Logo FinMầm cho video: mầm cây hai lá gradient xanh ngọc, chữ "Fin" trắng và "Mầm" xanh ngọc.
 *  `height`: chiều cao hình mầm (px), chữ co theo. Cùng hình với web/components/common/FinMamLogo.tsx. */
export const FinMamLogo: React.FC<{ height?: number }> = ({ height = 38 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: height * 0.28 }}>
    <svg width={height} height={height} viewBox="0 0 48 48" style={{ flexShrink: 0, filter: `drop-shadow(0 0 ${height * 0.16}px ${BRAND.glow})` }}>
      <defs>
        <linearGradient id="fm-video-l" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={BRAND.green} />
          <stop offset="1" stopColor={BRAND.light} />
        </linearGradient>
        <linearGradient id="fm-video-r" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={BRAND.light} />
          <stop offset="1" stopColor={BRAND.pale} />
        </linearGradient>
      </defs>
      <path d="M24 44 C24 36 22.5 30 24 23" fill="none" stroke="url(#fm-video-l)" strokeWidth="3" strokeLinecap="round" />
      <path d="M23 24 C14 25 6 19 5 8 C15 8 23 13 23 24 Z" fill="url(#fm-video-l)" />
      <path d="M22 22 C16 19 11 15 8.5 11" fill="none" stroke={BRAND.deep} strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M25 23 C25 11 32 4 44 4 C44 16 36 23 25 23 Z" fill="url(#fm-video-r)" />
      <path d="M26.5 21.5 C31 17 35 12 40.5 7.5" fill="none" stroke={BRAND.deep} strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
    <div style={{ fontFamily: BRAND_FONT, fontWeight: 800, fontSize: height * 0.82, lineHeight: 1, letterSpacing: -0.5, whiteSpace: "nowrap" }}>
      <span style={{ color: BRAND.fin }}>Fin</span>
      <span style={{ color: BRAND.green }}>Mầm</span>
    </div>
  </div>
);
