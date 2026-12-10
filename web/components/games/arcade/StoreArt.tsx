// Tranh minh họa vector cho cửa hàng Đổi quà Hạt Mầm (#103): mỗi vật phẩm một bức nhiều lớp (chuyển sắc, kính mờ, ánh sáng,
// bóng đổ), viewBox 120x120, đặt trên bệ sáng. Màu lấy từ biến màu của app (`var(--color-*)`) nên đổi theo bộ Tối / Sáng;
// chỉ có trắng và đen trong suốt cho ánh sáng và bóng. `id` gradient có tiền tố `useId` vì cùng một hình vẽ ở cả tab
// Đổi quà và Túi đồ; trùng `id` thì trình duyệt lấy gradient trong tab đang ẩn và hình mất màu. Không có chữ ngoài "x5", "x2" và "VIP" là một phần của hình.
import { useId, type CSSProperties, type ReactElement } from "react";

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
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Gói 5 kính lúp thám tử">
      <defs>
        <linearGradient id={`${p}mg-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("pos-hover")} /><stop offset="0.5" style={c("pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
        <radialGradient id={`${p}mg-lens`} cx="35%" cy="30%" r="80%">
          <stop offset="0" style={W(0.55)} /><stop offset="0.35" style={c("pos", 0.28)} /><stop offset="1" style={c("floor", 0.16)} />
        </radialGradient>
        <linearGradient id={`${p}mg-handle`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={c("pos-dim")} /><stop offset="0.5" style={c("pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}mg`} tone="pos" />
      <g transform="rotate(-38 60 60)">
        <rect x="55" y="82" width="10" height="28" rx="5" fill={`url(#${p}mg-handle)`} />
        <rect x="55" y="82" width="10" height="5" rx="2.5" style={{ fill: "#000", opacity: 0.25 }} />
      </g>
      <circle cx="54" cy="50" r="31" fill={`url(#${p}mg-rim)`} />
      <circle cx="54" cy="50" r="25" fill={`url(#${p}mg-lens)`} />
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
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Vé tạo giải đấu VIP">
      <defs>
        <linearGradient id={`${p}tk-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="0.6" style={c("event")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
        <linearGradient id={`${p}tk-sheen`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={W(0)} /><stop offset="0.5" style={W(0.45)} /><stop offset="1" style={W(0)} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}tk`} tone="medal-gold" />
      <g transform="rotate(-8 60 58)">
        {/* thân vé có hai khuyết tròn và răng cưa */}
        <path d="M14 34 H106 V50 A8 8 0 0 0 106 66 V82 H14 V66 A8 8 0 0 0 14 50 Z" fill={`url(#${p}tk-face)`} />
        <path d="M14 34 H106 V50 A8 8 0 0 0 106 66 V82 H14 V66 A8 8 0 0 0 14 50 Z" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.55 }} strokeWidth="1.2" />
        <line x1="82" y1="38" x2="82" y2="78" style={{ stroke: "#000", strokeOpacity: 0.35 }} strokeWidth="1.5" strokeDasharray="3 3" />
        <rect x="20" y="40" width="56" height="36" rx="4" fill="none" style={{ stroke: "#000", strokeOpacity: 0.22 }} strokeWidth="1" />
        {/* ngôi sao VIP */}
        <path d="M48 44 l3.9 8 8.8 1.2 -6.4 6.2 1.6 8.8 -7.9 -4.2 -7.9 4.2 1.6 -8.8 -6.4 -6.2 8.8 -1.2 z" style={{ fill: "#fff", fillOpacity: 0.92 }} />
        <text x="94" y="63" textAnchor="middle" fontSize="11" fontWeight="800" style={{ fill: "var(--color-on-pos)", fontFamily: "ui-sans-serif, system-ui" }}>VIP</text>
        <rect x="14" y="34" width="92" height="48" fill={`url(#${p}tk-sheen)`} style={{ mixBlendMode: "overlay" }} />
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
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Huy hiệu Nhà Tạo Lập">
      <defs>
        <linearGradient id={`${p}bd-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="0.5" style={c("event")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
        <linearGradient id={`${p}bd-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("pos-dim")} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <radialGradient id={`${p}bd-glow`} cx="50%" cy="45%" r="50%">
          <stop offset="0" style={c("medal-gold", 0.9)} /><stop offset="1" style={c("medal-gold", 0)} />
        </radialGradient>
      </defs>
      <Pedestal id={`${p}bd`} tone="medal-gold" />
      <path d="M60 12 L100 26 V56 C100 80 82 98 60 108 C38 98 20 80 20 56 V26 Z" fill={`url(#${p}bd-rim)`} />
      <path d="M60 20 L92 31 V56 C92 75 77 90 60 99 C43 90 28 75 28 56 V31 Z" fill={`url(#${p}bd-face)`} />
      <path d="M60 20 L92 31 V56 C92 75 77 90 60 99 C43 90 28 75 28 56 V31 Z" fill="none" style={{ stroke: "var(--color-medal-gold)", strokeOpacity: 0.7 }} strokeWidth="1.2" />
      <circle cx="60" cy="54" r="26" fill={`url(#${p}bd-glow)`} />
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
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Bộ Case Study Wyckoff chuyên sâu">
      <defs>
        <linearGradient id={`${p}cs-cover`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("floor", 0.9)} /><stop offset="0.5" style={c("ceiling", 0.85)} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <linearGradient id={`${p}cs-spine`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={K(0.55)} /><stop offset="1" style={K(0)} />
        </linearGradient>
        <linearGradient id={`${p}cs-lock`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}cs`} tone="ceiling" />
      {/* trang sách phía sau */}
      <rect x="30" y="16" width="64" height="86" rx="6" style={{ fill: "#fff", fillOpacity: 0.85 }} transform="translate(3 3)" />
      <rect x="26" y="12" width="68" height="90" rx="7" fill={`url(#${p}cs-cover)`} />
      <rect x="26" y="12" width="14" height="90" rx="7" fill={`url(#${p}cs-spine)`} />
      <rect x="26" y="12" width="68" height="90" rx="7" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.4 }} strokeWidth="1.2" />
      {/* đường sóng Wyckoff: đáy, Spring, hồi lên, Upthrust */}
      <path d="M36 74 L46 62 L52 70 L58 56 L64 78 L72 48 L78 40 L84 52" fill="none" style={{ stroke: "var(--color-pos-hover)", filter: "drop-shadow(0 0 3px var(--color-pos))" }} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="64" cy="78" r="3" style={{ fill: "var(--color-pos-hover)" }} /><circle cx="78" cy="40" r="3" style={{ fill: "var(--color-medal-gold)" }} />
      <line x1="34" y1="62" x2="86" y2="62" style={{ stroke: "#fff", strokeOpacity: 0.25 }} strokeWidth="1" strokeDasharray="3 3" />
      <rect x="40" y="26" width="38" height="5" rx="2.5" style={{ fill: "#fff", fillOpacity: 0.7 }} />
      <rect x="40" y="35" width="24" height="3.5" rx="1.75" style={{ fill: "#fff", fillOpacity: 0.4 }} />
      {/* khóa vàng */}
      <rect x="84" y="46" width="16" height="22" rx="4" fill={`url(#${p}cs-lock)`} />
      <path d="M88 46 V41 a4 4 0 0 1 8 0 V46" fill="none" style={{ stroke: "var(--color-medal-gold)" }} strokeWidth="2.4" />
      <circle cx="92" cy="56" r="2.2" style={{ fill: "var(--color-on-pos)" }} /><rect x="91" y="56" width="2" height="6" rx="1" style={{ fill: "var(--color-on-pos)" }} />
    </svg>
  );
}

/** Khiên Bảo Vệ Chuỗi: khiên băng xanh ngọc, ngọn lửa chuỗi ngày đóng băng ở giữa, tinh thể tuyết. */
export function StreakShieldArt({ className }: Props) {
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Khiên bảo vệ chuỗi ngày chơi">
      <defs>
        <linearGradient id={`${p}sf-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("pos-hover")} /><stop offset="0.55" style={c("pos")} /><stop offset="1" style={c("pos-dim")} />
        </linearGradient>
        <linearGradient id={`${p}sf-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={c("floor", 0.55)} /><stop offset="1" style={c("on-pos", 0.9)} />
        </linearGradient>
        <linearGradient id={`${p}sf-flame`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={W(0.95)} /><stop offset="0.5" style={c("floor")} /><stop offset="1" style={c("pos")} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}sf`} tone="pos" />
      <path d="M60 12 L98 24 V54 C98 78 82 96 60 106 C38 96 22 78 22 54 V24 Z" fill={`url(#${p}sf-rim)`} />
      <path d="M60 20 L90 30 V54 C90 73 77 88 60 97 C43 88 30 73 30 54 V30 Z" fill={`url(#${p}sf-face)`} />
      {/* ngọn lửa chuỗi ngày bị băng giữ lại */}
      <path d="M60 36 C66 46 74 52 72 64 C70 74 64 80 60 80 C54 80 48 74 48 66 C48 58 54 56 54 48 C57 52 58 54 58 58 C62 52 62 44 60 36 Z"
        fill={`url(#${p}sf-flame)`} style={{ filter: "drop-shadow(0 0 4px var(--color-floor))" }} />
      {/* tinh thể tuyết */}
      <g style={{ stroke: "#fff", strokeOpacity: 0.85 }} strokeWidth="1.6" strokeLinecap="round">
        <path d="M86 84 v14 M79 91 h14 M81 86 l10 10 M91 86 l-10 10" />
        <path d="M30 26 v8 M26 30 h8" />
      </g>
      <path d="M28 28 L58 18" style={{ stroke: "#fff", strokeOpacity: 0.6 }} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Thẻ Nhân Đôi Hạt Mầm: hai thẻ tím chồng lệch, mầm cây phát sáng, huy hiệu x2, đồng hồ 24h. */
export function DoubleSeedsArt({ className }: Props) {
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Thẻ nhân đôi Hạt Mầm 24 giờ">
      <defs>
        <linearGradient id={`${p}ds-card`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("ceiling")} /><stop offset="1" style={c("on-pos")} />
        </linearGradient>
        <radialGradient id={`${p}ds-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0" style={c("pos", 0.8)} /><stop offset="1" style={c("pos", 0)} />
        </radialGradient>
      </defs>
      <Pedestal id={`${p}ds`} tone="ceiling" />
      <rect x="34" y="20" width="52" height="74" rx="8" fill={`url(#${p}ds-card)`} opacity="0.55" transform="rotate(10 60 57)" />
      <rect x="32" y="18" width="52" height="76" rx="8" fill={`url(#${p}ds-card)`} transform="rotate(-6 58 56)" />
      <rect x="32" y="18" width="52" height="76" rx="8" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.45 }} strokeWidth="1.2" transform="rotate(-6 58 56)" />
      <circle cx="58" cy="56" r="22" fill={`url(#${p}ds-glow)`} />
      {/* mầm hai lá */}
      <g transform="rotate(-6 58 56)">
        <path d="M58 74 V52" style={{ stroke: "var(--color-pos-hover)" }} strokeWidth="3" strokeLinecap="round" />
        <path d="M58 56 C50 56 44 50 44 42 C52 42 58 48 58 56 Z" style={{ fill: "var(--color-pos)" }} />
        <path d="M58 52 C58 44 64 38 72 38 C72 46 66 52 58 52 Z" style={{ fill: "var(--color-pos-hover)" }} />
      </g>
      {/* huy hiệu x2 */}
      <g transform="translate(88 30)">
        <circle r="14" style={{ fill: "var(--color-medal-gold)" }} />
        <circle r="14" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.5 }} strokeWidth="1.5" />
        <text textAnchor="middle" y="5.5" fontSize="15" fontWeight="800" style={{ fill: "var(--color-on-pos)", fontFamily: "ui-monospace, monospace" }}>x2</text>
      </g>
      {/* đồng hồ 24h */}
      <g transform="translate(30 88)">
        <circle r="10" style={{ fill: "var(--color-on-pos)", stroke: "var(--color-ceiling)" }} strokeWidth="2" />
        <path d="M0 -6 V0 L4 3" fill="none" style={{ stroke: "#fff" }} strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Radar Dòng Tiền: màn radar tím - xanh lơ, vệt quét, các chấm dòng tiền lớn, vây cá mập lướt qua. */
export function WhaleRadarArt({ className }: Props) {
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Radar dòng tiền lớn">
      <defs>
        <radialGradient id={`${p}wr-face`} cx="50%" cy="50%" r="50%">
          <stop offset="0" style={c("floor", 0.35)} /><stop offset="1" style={c("on-pos", 0.95)} />
        </radialGradient>
        <linearGradient id={`${p}wr-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("floor")} /><stop offset="1" style={c("ceiling")} />
        </linearGradient>
        <linearGradient id={`${p}wr-sweep`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={c("floor", 0)} /><stop offset="1" style={c("floor", 0.7)} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}wr`} tone="floor" />
      <circle cx="60" cy="54" r="40" fill={`url(#${p}wr-rim)`} />
      <circle cx="60" cy="54" r="35" fill={`url(#${p}wr-face)`} />
      <g fill="none" style={{ stroke: "var(--color-floor)", strokeOpacity: 0.45 }} strokeWidth="1">
        <circle cx="60" cy="54" r="24" /><circle cx="60" cy="54" r="12" />
        <path d="M25 54 H95 M60 19 V89" />
      </g>
      {/* vệt quét */}
      <path d="M60 54 L60 19 A35 35 0 0 1 93 43 Z" fill={`url(#${p}wr-sweep)`} />
      {/* chấm dòng tiền */}
      <circle cx="78" cy="34" r="4" style={{ fill: "var(--color-pos-hover)", filter: "drop-shadow(0 0 4px var(--color-pos))" }} />
      <circle cx="44" cy="66" r="3" style={{ fill: "var(--color-ceiling)" }} />
      <circle cx="72" cy="70" r="2.5" style={{ fill: "var(--color-floor)" }} />
      {/* vây cá mập */}
      <path d="M40 46 C44 36 50 32 56 30 C52 38 52 42 54 46 Z" style={{ fill: "#fff", fillOpacity: 0.9 }} />
      <path d="M34 47 Q46 43 60 47" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.55 }} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M30 30 A40 40 0 0 1 50 16" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.55 }} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Khung Avatar "Bò Tót Phố Wall": vòng khung vàng kim phát sáng, sừng bò tót hai bên, đường giá đi lên ở giữa. */
export function BullFrameArt({ className }: Props) {
  const p = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Khung avatar Bò Tót Phố Wall">
      <defs>
        <linearGradient id={`${p}bf-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={c("medal-gold")} /><stop offset="0.5" style={c("event")} /><stop offset="1" style={c("event-dim")} />
        </linearGradient>
        <radialGradient id={`${p}bf-face`} cx="50%" cy="40%" r="60%">
          <stop offset="0" style={c("medal-gold", 0.3)} /><stop offset="1" style={c("on-pos")} />
        </radialGradient>
        <linearGradient id={`${p}bf-horn`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" style={c("event-dim")} /><stop offset="1" style={W(0.95)} />
        </linearGradient>
      </defs>
      <Pedestal id={`${p}bf`} tone="medal-gold" />
      {/* sừng */}
      <path d="M30 44 C18 40 12 28 14 14 C22 24 30 28 40 32 Z" fill={`url(#${p}bf-horn)`} />
      <path d="M90 44 C102 40 108 28 106 14 C98 24 90 28 80 32 Z" fill={`url(#${p}bf-horn)`} />
      <circle cx="60" cy="58" r="36" fill={`url(#${p}bf-rim)`} style={{ filter: "drop-shadow(0 0 8px var(--color-medal-gold))" }} />
      <circle cx="60" cy="58" r="28" fill={`url(#${p}bf-face)`} />
      <circle cx="60" cy="58" r="32" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.4 }} strokeWidth="1" strokeDasharray="2 4" />
      {/* đường giá đi lên trong khung */}
      <path d="M42 70 L52 62 L58 66 L68 52 L78 46" fill="none" style={{ stroke: "var(--color-pos-hover)", filter: "drop-shadow(0 0 3px var(--color-pos))" }} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M72 44 L79 45 L78 52" fill="none" style={{ stroke: "var(--color-pos-hover)" }} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 42 A30 30 0 0 1 56 26" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.65 }} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M100 74 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 z" style={{ fill: "#fff" }} opacity="0.9" />
    </svg>
  );
}

export const STORE_ART: Record<string, (p: Props) => ReactElement> = {
  magnifier: MagnifierArt, vip_ticket: TicketArt, founder_badge: BadgeArt, case_study: CaseStudyArt,
  streak_freeze: StreakShieldArt, double_seeds: DoubleSeedsArt, whale_radar: WhaleRadarArt, bull_frame: BullFrameArt,
};
