// Huy hiệu 5 cấp bậc của Hồ sơ Sảnh Gieo Hạt (#103), kiểu bậc hạng của game xếp hạng: mỗi cấp một kim loại, một khung và một
// cây riêng. 1 Đồng (hạt giống, khiên tròn), 2 Bạc (mầm hai lá, lục giác), 3 Vàng (cây non, thêm cánh), 4 Bạch Kim (cây lớn,
// khung đôi, cánh và sao), 5 Huyền Thoại (cổ thụ, vương miện, cánh, vầng sáng tím vàng). Màu lấy từ token của app (bộ Tối / Sáng).
import { useId, type CSSProperties } from "react";

type Tier = { hi: string; mid: string; lo: string; leaf: string; glow: string };

// Màu kim loại từng cấp: [sáng, giữa, tối], màu lá và màu vầng sáng
const TIERS: Record<number, Tier> = {
  1: { hi: "medal-bronze", mid: "medal-bronze", lo: "event-dim", leaf: "pos", glow: "medal-bronze" },
  2: { hi: "medal-silver", mid: "medal-silver", lo: "pos-dim", leaf: "pos-hover", glow: "medal-silver" },
  3: { hi: "medal-gold", mid: "event", lo: "event-dim", leaf: "pos", glow: "medal-gold" },
  4: { hi: "floor", mid: "pos", lo: "pos-dim", leaf: "pos-hover", glow: "floor" },
  5: { hi: "ceiling", mid: "medal-gold", lo: "event-dim", leaf: "pos-hover", glow: "ceiling" },
};

const v = (name: string) => `var(--color-${name})`;
const stop = (name: string, o = 1): CSSProperties => ({ stopColor: v(name), stopOpacity: o });

export function LevelEmblem({ level, className }: { level: number; className?: string }) {
  const lv = Math.min(5, Math.max(1, Math.round(level)));
  const t = TIERS[lv];
  const id = useId().replace(/:/g, "");
  const rim = `${id}-rim`, face = `${id}-face`, glow = `${id}-glow`, coin = `${id}-coin`;
  const leafFill = v(t.leaf);
  const stem = { stroke: v("pos-hover") } as CSSProperties;
  return (
    <svg viewBox="0 0 96 96" className={className} role="img" aria-label={`Huy hiệu cấp ${lv}`}>
      <defs>
        <linearGradient id={rim} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop(t.hi)} /><stop offset="0.5" style={stop(t.mid)} /><stop offset="1" style={stop(t.lo)} />
        </linearGradient>
        <linearGradient id={face} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop("pos-dim", 0.9)} /><stop offset="1" style={stop("on-pos")} />
        </linearGradient>
        <radialGradient id={glow} cx="50%" cy="50%" r="50%">
          <stop offset="0" style={stop(t.glow, lv >= 3 ? 0.55 : 0.3)} /><stop offset="1" style={stop(t.glow, 0)} />
        </radialGradient>
        <linearGradient id={coin} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop("medal-gold")} /><stop offset="1" style={stop("event-dim")} />
        </linearGradient>
      </defs>

      <circle cx="48" cy="48" r="46" fill={`url(#${glow})`} />

      {/* Cánh: từ cấp 3, cấp 4 và 5 thêm lớp lông thứ hai */}
      {lv >= 3 && (
        <g fill={`url(#${rim})`} opacity="0.95">
          <path d="M14 34 C4 32 2 44 6 52 C10 48 14 48 16 52 Z" />
          <path d="M82 34 C92 32 94 44 90 52 C86 48 82 48 80 52 Z" />
          {lv >= 4 && <>
            <path d="M12 50 C4 52 4 62 9 68 C12 64 15 63 17 66 Z" />
            <path d="M84 50 C92 52 92 62 87 68 C84 64 81 63 79 66 Z" />
          </>}
        </g>
      )}

      {/* Khung: cấp 1 khiên tròn, cấp 2 lục giác, cấp 3 lục giác cao, cấp 4 bát giác khung đôi, cấp 5 khung đôi nhọn */}
      {lv === 1 && <>
        <path d="M48 8 C66 8 82 14 82 14 V50 C82 68 66 80 48 88 C30 80 14 68 14 50 V14 C14 14 30 8 48 8 Z" fill={`url(#${rim})`} />
        <path d="M48 15 C62 15 74 19 74 19 V49 C74 63 62 73 48 80 C34 73 22 63 22 49 V19 C22 19 34 15 48 15 Z" fill={`url(#${face})`} />
      </>}
      {lv === 2 && <>
        <path d="M48 6 L85 26 V66 L48 88 L11 66 V26 Z" fill={`url(#${rim})`} />
        <path d="M48 13 L79 30 V62 L48 81 L17 62 V30 Z" fill={`url(#${face})`} />
      </>}
      {lv === 3 && <>
        <path d="M48 4 L86 24 V66 L48 90 L10 66 V24 Z" fill={`url(#${rim})`} />
        <path d="M48 11 L80 28 V62 L48 83 L16 62 V28 Z" fill={`url(#${face})`} />
        <path d="M48 11 L80 28 V62 L48 83 L16 62 V28 Z" fill="none" style={{ stroke: v("medal-gold") }} strokeOpacity="0.5" strokeWidth="1.2" />
      </>}
      {lv >= 4 && <>
        <path d="M48 3 L70 10 L88 28 V62 L70 82 L48 91 L26 82 L8 62 V28 L26 10 Z" fill={`url(#${rim})`} />
        <path d="M48 10 L66 16 L81 31 V61 L66 77 L48 84 L30 77 L15 61 V31 L30 16 Z" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.5 }} strokeWidth="1.4" />
        <path d="M48 15 L63 20 L76 33 V60 L63 73 L48 79 L33 73 L20 60 V33 L33 20 Z" fill={`url(#${face})`} />
      </>}
      <path d={lv === 1 ? "M24 22 L44 16" : "M26 24 L47 13"} style={{ stroke: "#fff", strokeOpacity: 0.5 }} strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Sao (cấp 4) và vương miện (cấp 5) trên đỉnh khung */}
      {lv === 4 && <path d="M48 -1 L51 6 L58 6 L52.5 10 L54.5 17 L48 13 L41.5 17 L43.5 10 L38 6 L45 6 Z" transform="translate(0 4)" style={{ fill: v("medal-gold") }} />}
      {lv === 5 && <g style={{ fill: v("medal-gold") }}>
        <path d="M30 14 L34 2 L41 9 L48 -1 L55 9 L62 2 L66 14 Z" transform="translate(0 4)" />
        <circle cx="48" cy="6" r="2" style={{ fill: v("ceiling") }} />
      </g>}

      {/* Nến phía sau: càng cao cấp càng nhiều nến xanh */}
      <g style={{ stroke: v("pos-hover"), fill: v("pos") }} strokeWidth="1.2" strokeLinecap="round" opacity="0.8">
        <line x1="31" y1="68" x2="31" y2="54" /><rect x="29" y="58" width="4" height="7" rx="0.8" />
        {lv >= 2 && <><line x1="65" y1="68" x2="65" y2="48" /><rect x="63" y="52" width="4" height="10" rx="0.8" /></>}
        {lv >= 4 && <><line x1="25" y1="66" x2="25" y2="58" /><rect x="23.5" y="60" width="3" height="4" rx="0.6" /><line x1="72" y1="66" x2="72" y2="54" /><rect x="70.5" y="57" width="3" height="6" rx="0.6" /></>}
      </g>

      {/* Mặt đất (cấp 1) hoặc đồng xu vàng (cấp 2 trở lên) */}
      {lv === 1 ? <>
        <ellipse cx="48" cy="67" rx="19" ry="6" style={{ fill: v("medal-bronze") }} opacity="0.55" />
        <ellipse cx="48" cy="65" rx="19" ry="6" style={{ fill: v("event-dim") }} />
      </> : <>
        <ellipse cx="48" cy="68" rx="17" ry="6" fill={`url(#${coin})`} />
        <ellipse cx="48" cy="66" rx="17" ry="6" style={{ fill: v("medal-gold") }} />
        <ellipse cx="48" cy="66" rx="12" ry="3.8" fill="none" style={{ stroke: "#000", strokeOpacity: 0.25 }} strokeWidth="1" />
      </>}

      {/* Cây: 1 hạt giống nứt vỏ, 2 mầm hai lá, 3 cây non, 4 cây nhiều tầng lá, 5 cổ thụ tán rộng */}
      {lv === 1 && <g>
        <ellipse cx="48" cy="58" rx="7" ry="9" style={{ fill: v("event") }} transform="rotate(-12 48 58)" />
        <path d="M48 50 C47 55 49 60 48 66" fill="none" style={{ stroke: v("event-dim") }} strokeWidth="1.4" strokeLinecap="round" />
        <path d="M44 54 C43 50 45 48 46 47" fill="none" style={{ stroke: "#fff", strokeOpacity: 0.5 }} strokeWidth="1.6" strokeLinecap="round" />
      </g>}
      {lv === 2 && <g>
        <path d="M48 64 C48 58 48 52 48 46" fill="none" style={stem} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M48 52 C40 51 35 44 37 40 C44 40 48 46 48 52 Z" style={{ fill: leafFill }} />
        <path d="M48 48 C56 47 61 40 59 36 C52 36 48 42 48 48 Z" style={{ fill: v("pos-hover") }} />
      </g>}
      {lv === 3 && <g>
        <path d="M48 64 C48 54 48 46 48 36" fill="none" style={stem} strokeWidth="3" strokeLinecap="round" />
        {[0, 1, 2, 3].map((i) => {
          const left = i % 2 === 0, y = 58 - i * 6;
          return <path key={i} d={left ? `M48 ${y} C40 ${y - 1} 35 ${y - 8} 37 ${y - 11} C44 ${y - 10} 48 ${y - 5} 48 ${y} Z` : `M48 ${y} C56 ${y - 1} 61 ${y - 8} 59 ${y - 11} C52 ${y - 10} 48 ${y - 5} 48 ${y} Z`}
            style={{ fill: i % 2 ? leafFill : v("pos-hover") }} />;
        })}
      </g>}
      {lv === 4 && <g>
        <path d="M46.5 64 L46.5 52 L49.5 52 L49.5 64 Z" style={{ fill: v("medal-bronze") }} />
        <path d="M48 20 L63 38 H55 L66 52 H30 L41 38 H33 Z" style={{ fill: leafFill }} />
        <path d="M48 20 L55 38 H48 Z M48 38 L66 52 H48 Z" style={{ fill: v("pos-hover") }} opacity="0.55" />
      </g>}
      {lv === 5 && <g>
        <path d="M45.5 66 L46.5 50 L49.5 50 L50.5 66 Z" style={{ fill: v("medal-bronze") }} />
        <circle cx="48" cy="34" r="16" style={{ fill: leafFill }} />
        <circle cx="37" cy="42" r="10" style={{ fill: v("pos") }} />
        <circle cx="59" cy="42" r="10" style={{ fill: v("pos") }} />
        <circle cx="43" cy="29" r="6" style={{ fill: "#fff" }} opacity="0.25" />
        <circle cx="48" cy="26" r="2.6" style={{ fill: v("medal-gold") }} /><circle cx="39" cy="38" r="2.2" style={{ fill: v("medal-gold") }} /><circle cx="58" cy="36" r="2.2" style={{ fill: v("medal-gold") }} />
      </g>}
    </svg>
  );
}
