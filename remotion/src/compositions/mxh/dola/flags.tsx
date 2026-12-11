import React from "react";
import { PAPER } from "../../../paper/look";
import { usePop } from "../../../paper/kit";

/**
 * Quốc kỳ nhỏ vẽ tay bằng SVG (khổ 3:2, viền mực, bật ra lúc nhắc tên nước). Hình giản lược để nhận ra ở cỡ nhỏ,
 * không phải bản vẽ chuẩn: Mỹ 7 sọc không sao, Anh bỏ dịch chéo của chữ thập đỏ, Mexico chỉ có vòng huy hiệu.
 */
export type Country = "jp" | "us" | "de" | "fr" | "uk" | "tr" | "mx" | "vn";

const W = 60;
const H = 40;

const Body: React.FC<{ c: Country }> = ({ c }) => {
  switch (c) {
    case "jp":
      return (
        <>
          <rect width={W} height={H} fill="#FFFFFF" />
          <circle cx={30} cy={20} r={12} fill="#BC002D" />
        </>
      );
    case "us":
      return (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} y={(i * H) / 7} width={W} height={H / 7} fill={i % 2 ? "#FFFFFF" : "#B22234"} />
          ))}
          <rect width={26} height={(H * 4) / 7} fill="#3C3B6E" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((k) => <circle key={`${r}${k}`} cx={5 + k * 8} cy={5 + r * 7} r={1.6} fill="#FFFFFF" />),
          )}
        </>
      );
    case "de":
      return (
        <>
          <rect width={W} height={H / 3} fill="#000000" />
          <rect y={H / 3} width={W} height={H / 3} fill="#DD0000" />
          <rect y={(2 * H) / 3} width={W} height={H / 3} fill="#FFCE00" />
        </>
      );
    case "fr":
      return (
        <>
          <rect width={W / 3} height={H} fill="#0055A4" />
          <rect x={W / 3} width={W / 3} height={H} fill="#FFFFFF" />
          <rect x={(2 * W) / 3} width={W / 3} height={H} fill="#EF4135" />
        </>
      );
    case "uk":
      return (
        <>
          <rect width={W} height={H} fill="#012169" />
          <path d={`M0 0 L${W} ${H} M${W} 0 L0 ${H}`} stroke="#FFFFFF" strokeWidth={8} />
          <path d={`M0 0 L${W} ${H} M${W} 0 L0 ${H}`} stroke="#C8102E" strokeWidth={3} />
          <path d={`M${W / 2} 0 V${H} M0 ${H / 2} H${W}`} stroke="#FFFFFF" strokeWidth={12} />
          <path d={`M${W / 2} 0 V${H} M0 ${H / 2} H${W}`} stroke="#C8102E" strokeWidth={7} />
        </>
      );
    case "tr":
      return (
        <>
          <rect width={W} height={H} fill="#E30A17" />
          <circle cx={23} cy={20} r={10} fill="#FFFFFF" />
          <circle cx={26} cy={20} r={8} fill="#E30A17" />
          <path d="M37 20 l-6.2 2 3.8-5.3 0 6.6 -3.8-5.3 z" fill="#FFFFFF" />
        </>
      );
    case "mx":
      return (
        <>
          <rect width={W / 3} height={H} fill="#006847" />
          <rect x={W / 3} width={W / 3} height={H} fill="#FFFFFF" />
          <rect x={(2 * W) / 3} width={W / 3} height={H} fill="#CE1126" />
          <circle cx={30} cy={20} r={5} fill="none" stroke="#8C5A2B" strokeWidth={2} />
        </>
      );
    case "vn":
      return (
        <>
          <rect width={W} height={H} fill="#DA251D" />
          <path d="M30 9 L32.6 17 L41 17 L34.2 21.9 L36.8 30 L30 25 L23.2 30 L25.8 21.9 L19 17 L27.4 17 Z" fill="#FFFF00" />
        </>
      );
  }
};

/** Cờ nhỏ, `size` là chiều rộng (px); `at` > 0 thì bật ra ở khung đó, không có `at` thì hiện ngay. */
export const Flag: React.FC<{ c: Country; size?: number; at?: number; style?: React.CSSProperties }> = ({ c, size = 48, at, style }) => {
  const p = usePop(at ?? -100, 12);
  return (
    <svg
      width={size}
      height={(size * H) / W}
      viewBox={`-2 -2 ${W + 4} ${H + 4}`}
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        transform: `scale(${p}) rotate(-3deg)`,
        opacity: Math.min(1, p * 2),
        filter: "drop-shadow(0 3px 3px rgba(40,25,5,0.35))",
        ...style,
      }}
    >
      <defs>
        <clipPath id="flag-clip">
          <rect width={W} height={H} rx={2} />
        </clipPath>
      </defs>
      <g clipPath="url(#flag-clip)">
        <Body c={c} />
      </g>
      <rect width={W} height={H} rx={2} fill="none" stroke={PAPER.ink} strokeWidth={2} />
    </svg>
  );
};

/** Cờ kèm tên nước viết tay bên dưới, dùng cho hàng các nước. */
export const FlagLabel: React.FC<{ c: Country; name: string; at: number; size?: number; color?: string }> = ({ c, name, at, size = 70, color = PAPER.ink }) => {
  const p = usePop(at, 12);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, opacity: Math.min(1, p * 2) }}>
      <Flag c={c} size={size} at={at} />
      <span style={{ fontFamily: PAPER.hand, fontSize: 28, color, whiteSpace: "nowrap" }}>{name}</span>
    </div>
  );
};
