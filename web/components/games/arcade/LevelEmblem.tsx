// Huy hiệu danh hiệu của Hồ sơ Sảnh Gieo Hạt (#103): lục giác viền chuyển sắc, đồng xu và ba nến xanh, mầm cây vươn lên từ
// đồng xu. Cấp càng cao mầm càng nhiều lá, cấp 5 có thêm vầng sáng vàng. Màu theo biến màu của app (bộ Tối / Sáng).
import type { CSSProperties } from "react";

const c = (v: string, o = 1): CSSProperties => ({ stopColor: `var(--color-${v})`, stopOpacity: o });

export function LevelEmblem({ level, className }: { level: number; className?: string }) {
  const leaves = Math.min(5, Math.max(2, level + 1));
  return (
    <svg viewBox="0 0 96 96" className={className} role="img" aria-label={`Huy hiệu cấp ${level}`}>
      <defs>
        <linearGradient id="le-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c(level >= 5 ? "medal-gold" : "pos-hover")} /><stop offset="0.55" style={c(level >= 5 ? "event" : "pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
        <linearGradient id="le-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("pos-dim", 0.9)} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <radialGradient id="le-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" style={c(level >= 5 ? "medal-gold" : "pos", 0.6)} /><stop offset="1" style={c("pos", 0)} />
        </radialGradient>
        <linearGradient id="le-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
      </defs>
      <circle cx="48" cy="46" r="44" fill="url(#le-glow)" />
      <path d="M48 5 L85 26 V66 L48 87 L11 66 V26 Z" fill="url(#le-rim)" />
      <path d="M48 12 L79 29.5 V62.5 L48 80 L17 62.5 V29.5 Z" fill="url(#le-face)" />
      <path d="M48 12 L79 29.5 V62.5 L48 80 L17 62.5 V29.5 Z" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.3 }} strokeWidth="1" />
      {/* ba nến xanh sau đồng xu */}
      <g style={{ stroke: "var(--color-pos-hover)", fill: "var(--color-pos)" }} strokeWidth="1.2" strokeLinecap="round" opacity="0.85">
        <line x1="31" y1="66" x2="31" y2="52" /><rect x="29" y="56" width="4" height="7" rx="0.8" />
        <line x1="65" y1="66" x2="65" y2="46" /><rect x="63" y="50" width="4" height="10" rx="0.8" />
        <line x1="73" y1="64" x2="73" y2="54" /><rect x="71" y="57" width="4" height="5" rx="0.8" />
      </g>
      {/* đồng xu */}
      <ellipse cx="48" cy="66" rx="17" ry="6" fill="url(#le-coin)" />
      <ellipse cx="48" cy="64" rx="17" ry="6" style={{ fill: "var(--color-medal-gold)" }} />
      <ellipse cx="48" cy="64" rx="12" ry="3.8" fill="none" style={{ stroke: "#000", strokeOpacity: 0.25 }} strokeWidth="1" />
      {/* mầm cây */}
      <path d="M48 62 C48 54 48 48 48 40" fill="none" style={{ stroke: "var(--color-pos-hover)" }} strokeWidth="2.6" strokeLinecap="round" />
      {Array.from({ length: leaves }, (_, i) => {
        const left = i % 2 === 0;
        const y = 56 - i * 5.5;
        const s = 1 - i * 0.07;
        return (
          <path key={i} d={left ? `M48 ${y} C40 ${y - 1} 36 ${y - 8} 38 ${y - 11} C45 ${y - 10} 48 ${y - 5} 48 ${y}` : `M48 ${y} C56 ${y - 1} 60 ${y - 8} 58 ${y - 11} C51 ${y - 10} 48 ${y - 5} 48 ${y}`}
            transform={`translate(48 ${y}) scale(${s}) translate(-48 ${-y})`} style={{ fill: i % 2 ? "var(--color-pos)" : "var(--color-pos-hover)" }} />
        );
      })}
      <path d="M26 24 L47 13" style={{ stroke: "#fff", strokeOpacity: 0.55 }} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
