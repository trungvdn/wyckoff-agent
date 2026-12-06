// Tranh minh họa vector cho cửa hàng Đổi quà Hạt Mầm (#103): mỗi vật phẩm một bức nhiều lớp (chuyển sắc, kính mờ, ánh sáng,
// bóng đổ), viewBox 120x120, đặt trên bệ sáng. Màu lấy từ biến màu của app (`var(--color-*)`) nên đổi theo bộ Tối / Sáng;
// chỉ có trắng và đen trong suốt cho ánh sáng và bóng. Không có chữ ngoài số "x5" và "VIP" là một phần của hình.
import type { CSSProperties, ReactElement } from "react";

type Props = { className?: string };

const c = (v: string, o = 1): CSSProperties => ({ stopColor: `var(--color-${v})`, stopOpacity: o });
const W = (o: number): CSSProperties => ({ stopColor: "#fff", stopOpacity: o });
const K = (o: number): CSSProperties => ({ stopColor: "#000", stopOpacity: o });

/** Bệ sáng dưới vật phẩm. */
function Pedestal({ id, tone }: { id: string; tone: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-ped`} cx="50%" cy="50%" r="50%">
          <stop offset="0" style={c(tone, 0.55)} /><stop offset="1" style={c(tone, 0)} />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="104" rx="44" ry="9" fill={`url(#${id}-ped)`} />
      <ellipse cx="60" cy="104" rx="26" ry="4.5" style={{ fill: `var(--color-${tone})`, opacity: 0.35 }} />
    </>
  );
}

/** Gói 5 Kính Lúp Thám Tử: kính lúp viền xanh ngọc, thấu kính phát sáng có nến xanh, huy hiệu x5. */
export function MagnifierArt({ className }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Gói 5 kính lúp thám tử">
      <defs>
        <linearGradient id="mg-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("pos-hover")} /><stop offset="0.5" style={c("pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
        <radialGradient id="mg-lens" cx="35%" cy="30%" r="80%">
          <stop offset="0" style={W(0.55)} /><stop offset="0.35" style={c("pos", 0.28)} /><stop offset="1" style={c("floor", 0.16)} />
        </radialGradient>
        <linearGradient id="mg-handle" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={c("pos-dim")} /><stop offset="0.5" style={c("pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
      </defs>
      <Pedestal id="mg" tone="pos" />
      <g transform="rotate(-38 60 60)">
        <rect x="55" y="82" width="10" height="28" rx="5" fill="url(#mg-handle)" />
        <rect x="55" y="82" width="10" height="5" rx="2.5" style={{ fill: "#000", opacity: 0.25 }} />
      </g>
      <circle cx="54" cy="50" r="31" fill="url(#mg-rim)" />
      <circle cx="54" cy="50" r="25" fill="url(#mg-lens)" />
      <circle cx="54" cy="50" r="25" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.35 }} strokeWidth="1" />
      {/* biểu đồ nến nhỏ trong thấu kính */}
      <g style={{ stroke: "var(--color-pos-hover)", fill: "var(--color-pos)" }} strokeWidth="1.4" strokeLinecap="round">
        <line x1="43" y1="58" x2="43" y2="38" /><rect x="40.5" y="44" width="5" height="10" rx="1" />
        <line x1="54" y1="62" x2="54" y2="42" /><rect x="51.5" y="48" width="5" height="9" rx="1" />
        <line x1="65" y1="52" x2="65" y2="32" /><rect x="62.5" y="36" width="5" height="12" rx="1" />
      </g>
      <path d="M38 36 A22 22 0 0 1 56 26" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.7 }} strokeWidth="3" strokeLinecap="round" />
      {/* huy hiệu x5 */}
      <g transform="translate(88 28)">
        <circle r="14" style={{ fill: "var(--color-medal-gold)" }} />
        <circle r="14" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.5 }} strokeWidth="1.5" />
        <text textAnchor="middle" y="5.5" fontSize="15" fontWeight="800" style={{ fill: "var(--color-on-pos)", fontFamily: "ui-monospace, monospace" }}>x5</text>
      </g>
    </svg>
  );
}

/** Vé Tạo Giải Đấu VIP: vé vàng ánh kim có răng cưa hai bên, ngôi sao, dải ruy băng lấp lánh. */
export function TicketArt({ className }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Vé tạo giải đấu VIP">
      <defs>
        <linearGradient id="tk-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="0.6" style={c("event")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
        <linearGradient id="tk-sheen" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={W(0)} /><stop offset="0.5" style={W(0.45)} /><stop offset="1" style={W(0)} />
        </linearGradient>
      </defs>
      <Pedestal id="tk" tone="medal-gold" />
      <g transform="rotate(-8 60 58)">
        {/* thân vé có hai khuyết tròn và răng cưa */}
        <path d="M14 34 H106 V50 A8 8 0 0 0 106 66 V82 H14 V66 A8 8 0 0 0 14 50 Z" fill="url(#tk-face)" />
        <path d="M14 34 H106 V50 A8 8 0 0 0 106 66 V82 H14 V66 A8 8 0 0 0 14 50 Z" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.55 }} strokeWidth="1.2" />
        <line x1="82" y1="38" x2="82" y2="78" style={{ stroke: "#000", strokeOpacity: 0.35 }} strokeWidth="1.5" strokeDasharray="3 3" />
        <rect x="20" y="40" width="56" height="36" rx="4" fill="none" style={{ stroke: "#000", strokeOpacity: 0.22 }} strokeWidth="1" />
        {/* ngôi sao VIP */}
        <path d="M48 44 l3.9 8 8.8 1.2 -6.4 6.2 1.6 8.8 -7.9 -4.2 -7.9 4.2 1.6 -8.8 -6.4 -6.2 8.8 -1.2 z" style={{ fill: "#fff", fillOpacity: 0.92 }} />
        <text x="94" y="63" textAnchor="middle" fontSize="11" fontWeight="800" style={{ fill: "var(--color-on-pos)", fontFamily: "ui-sans-serif, system-ui" }}>VIP</text>
        <rect x="14" y="34" width="92" height="48" fill="url(#tk-sheen)" style={{ mixBlendMode: "overlay" }} />
      </g>
      {/* ruy băng và tia lấp lánh */}
      <path d="M20 22 q6 -8 12 0 q-6 8 -12 0 z M30 22 l-8 14 M30 22 l8 14" style={{ fill: "var(--color-ceiling)", stroke: "var(--color-ceiling)" }} strokeWidth="2" strokeLinejoin="round" opacity="0.9" />
      <path d="M100 18 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 z" style={{ fill: "#fff" }} opacity="0.9" />
      <path d="M12 86 l1.4 4 4 1.4 -4 1.4 -1.4 4 -1.4 -4 -4 -1.4 4 -1.4 z" style={{ fill: "var(--color-medal-gold)" }} />
    </svg>
  );
}

/** Huy hiệu "Nhà Tạo Lập": khiên viền vàng đồng cam hổ phách, giữa có vương miện phát sáng. */
export function BadgeArt({ className }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Huy hiệu Nhà Tạo Lập">
      <defs>
        <linearGradient id="bd-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="0.5" style={c("event")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
        <linearGradient id="bd-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("pos-dim")} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <radialGradient id="bd-glow" cx="50%" cy="45%" r="50%">
          <stop offset="0" style={c("medal-gold", 0.9)} /><stop offset="1" style={c("medal-gold", 0)} />
        </radialGradient>
      </defs>
      <Pedestal id="bd" tone="medal-gold" />
      <path d="M60 12 L100 26 V56 C100 80 82 98 60 108 C38 98 20 80 20 56 V26 Z" fill="url(#bd-rim)" />
      <path d="M60 20 L92 31 V56 C92 75 77 90 60 99 C43 90 28 75 28 56 V31 Z" fill="url(#bd-face)" />
      <path d="M60 20 L92 31 V56 C92 75 77 90 60 99 C43 90 28 75 28 56 V31 Z" fill="none" style={{ stroke: "var(--color-medal-gold)", strokeOpacity: 0.7 }} strokeWidth="1.2" />
      <circle cx="60" cy="54" r="26" fill="url(#bd-glow)" />
      {/* vương miện */}
      <path d="M40 66 L36 42 L50 54 L60 36 L70 54 L84 42 L80 66 Z" style={{ fill: "var(--color-medal-gold)" }} />
      <path d="M40 66 L36 42 L50 54 L60 36 L70 54 L84 42 L80 66 Z" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.6 }} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="40" y="68" width="40" height="6" rx="2" style={{ fill: "var(--color-event)" }} />
      <circle cx="60" cy="58" r="3" style={{ fill: "var(--color-pos-hover)" }} />
      <circle cx="46" cy="60" r="2" style={{ fill: "var(--color-ceiling)" }} /><circle cx="74" cy="60" r="2" style={{ fill: "var(--color-ceiling)" }} />
      {/* ánh sáng cạnh khiên */}
      <path d="M26 28 L58 15" style={{ stroke: "#fff", strokeOpacity: 0.6 }} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Bộ Case Study Wyckoff: sổ bìa cứng xanh dương - tím, khóa vàng, sóng Wyckoff (Spring, Upthrust) phát sáng. */
export function CaseStudyArt({ className }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Bộ Case Study Wyckoff chuyên sâu">
      <defs>
        <linearGradient id="cs-cover" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("floor", 0.9)} /><stop offset="0.5" style={c("ceiling", 0.85)} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <linearGradient id="cs-spine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={K(0.55)} /><stop offset="1" style={K(0)} />
        </linearGradient>
        <linearGradient id="cs-lock" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
      </defs>
      <Pedestal id="cs" tone="ceiling" />
      {/* trang sách phía sau */}
      <rect x="30" y="16" width="64" height="86" rx="6" style={{ fill: "#fff", fillOpacity: 0.85 }} transform="translate(3 3)" />
      <rect x="26" y="12" width="68" height="90" rx="7" fill="url(#cs-cover)" />
      <rect x="26" y="12" width="14" height="90" rx="7" fill="url(#cs-spine)" />
      <rect x="26" y="12" width="68" height="90" rx="7" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.4 }} strokeWidth="1.2" />
      {/* đường sóng Wyckoff: đáy, Spring, hồi lên, Upthrust */}
      <path d="M36 74 L46 62 L52 70 L58 56 L64 78 L72 48 L78 40 L84 52" fill="none" style={{ stroke: "var(--color-pos-hover)", filter: "drop-shadow(0 0 3px var(--color-pos))" }} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="64" cy="78" r="3" style={{ fill: "var(--color-pos-hover)" }} /><circle cx="78" cy="40" r="3" style={{ fill: "var(--color-medal-gold)" }} />
      <line x1="34" y1="62" x2="86" y2="62" style={{ stroke: "#fff", strokeOpacity: 0.25 }} strokeWidth="1" strokeDasharray="3 3" />
      <rect x="40" y="26" width="38" height="5" rx="2.5" style={{ fill: "#fff", fillOpacity: 0.7 }} />
      <rect x="40" y="35" width="24" height="3.5" rx="1.75" style={{ fill: "#fff", fillOpacity: 0.4 }} />
      {/* khóa vàng */}
      <rect x="84" y="46" width="16" height="22" rx="4" fill="url(#cs-lock)" />
      <path d="M88 46 V41 a4 4 0 0 1 8 0 V46" fill="none" style={{ stroke: "var(--color-medal-gold)" }} strokeWidth="2.4" />
      <circle cx="92" cy="56" r="2.2" style={{ fill: "var(--color-on-pos)" }} /><rect x="91" y="56" width="2" height="6" rx="1" style={{ fill: "var(--color-on-pos)" }} />
    </svg>
  );
}

export const STORE_ART: Record<string, (p: Props) => ReactElement> = {
  magnifier: MagnifierArt, vip_ticket: TicketArt, founder_badge: BadgeArt, case_study: CaseStudyArt,
};
