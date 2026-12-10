import React from "react";
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PAPER } from "./look";

/** Tiến độ 0..1 từ khung `start` trong `dur` khung, có làm mượt. */
export const useProgress = (start: number, dur: number) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [start, start + dur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });
};

/** Bật nảy (spring) từ khung `start`. */
export const usePop = (start: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping, mass: 0.7 } });
};

/** Bộ lọc SVG dùng chung: mép mực run tay (`ink-rough`), mộc loang (`stamp-grit`), thớ giấy (`paper-grain`). */
const Filters: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      <filter id="ink-rough">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={4} />
        <feDisplacementMap in="SourceGraphic" scale={3.2} />
      </filter>
      {/* Bản cho nét SVG: vùng lọc theo hệ tọa độ, để đường thẳng ngang, dọc (khung bao rộng 0) không bị mất. */}
      <filter id="ink-line" filterUnits="userSpaceOnUse" x={-200} y={-200} width={3000} height={3000}>
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={4} />
        <feDisplacementMap in="SourceGraphic" scale={3.2} />
      </filter>
      <filter id="stamp-grit">
        <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={3} seed={9} result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.2 1.35" result="holes" />
        <feComposite in="SourceGraphic" in2="holes" operator="in" result="cut" />
        <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves={1} seed={2} result="w" />
        <feDisplacementMap in="cut" in2="w" scale={5} />
      </filter>
    </defs>
  </svg>
);

/**
 * Trang giấy: thớ giấy, dòng kẻ vở, lề đỏ, viền tối nhẹ. `crumpled` thêm nếp nhàu cho phần "trước khi học".
 */
/** `notebook`: tên sổ ở góc trên trái; `logo` (ảnh ngôi sao Paper2Pro) thì góc trên trái là logo nhỏ thay cho tên sổ. */
export const PaperPage: React.FC<{ children: React.ReactNode; crumpled?: boolean; page?: string; notebook?: string; logo?: string }> = ({
  children,
  crumpled = false,
  page,
  notebook = "Sổ tay nhà đầu tư mới",
  logo,
}) => (
  <AbsoluteFill style={{ background: PAPER.paper, overflow: "hidden" }}>
    <Filters />
    {/* Dòng kẻ vở và lề đỏ */}
    <AbsoluteFill
      style={{
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 71px, ${PAPER.rule} 71px, ${PAPER.rule} 73px)`,
        backgroundPosition: "0 40px",
      }}
    />
    <div style={{ position: "absolute", left: 96, top: 0, bottom: 0, width: 3, background: PAPER.margin }} />
    {/* Thớ giấy */}
    <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, mixBlendMode: "multiply", opacity: 0.32 }}>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={3} seed={7} />
        <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.35 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
    {crumpled ? (
      <AbsoluteFill
        style={{
          background: [
            "linear-gradient(118deg, transparent 32%, rgba(255,255,255,0.28) 33%, rgba(0,0,0,0.07) 35%, transparent 40%)",
            "linear-gradient(64deg, transparent 58%, rgba(0,0,0,0.06) 60%, rgba(255,255,255,0.25) 61.5%, transparent 66%)",
            "linear-gradient(162deg, transparent 70%, rgba(255,255,255,0.22) 71%, rgba(0,0,0,0.06) 72.5%, transparent 77%)",
          ].join(","),
        }}
      />
    ) : null}
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(80,60,30,0.22) 100%)" }} />
    {/* Tiêu đề trang sổ tay */}
    <div
      style={{
        position: "absolute",
        top: 72,
        left: 130,
        right: 70,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        fontFamily: PAPER.hand,
        fontSize: 34,
        color: PAPER.inkSoft,
      }}
    >
      {logo ? <PaperLogo height={44} star={logo} /> : <span>{notebook}</span>}
      {page ? <span>{page}</span> : null}
    </div>
    <AbsoluteFill>{children}</AbsoluteFill>
  </AbsoluteFill>
);

/** Nét mực vẽ dần theo `progress` (0..1). Đặt trong <svg>. */
export const InkPath: React.FC<{
  d: string;
  progress: number;
  color?: string;
  width?: number;
  dash?: string;
}> = ({ d, progress, color = PAPER.ink, width = 6, dash }) => (
  <path
    d={d}
    pathLength={1}
    fill="none"
    stroke={color}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeDasharray={dash ?? 1}
    strokeDashoffset={dash ? 0 : 1 - progress}
    opacity={dash ? progress : 1}
    filter="url(#ink-line)"
  />
);

/** Chữ được tô bút dạ vàng (nét tô chạy từ trái sang theo `progress`). */
export const Marker: React.FC<{ children: React.ReactNode; progress?: number; color?: string }> = ({
  children,
  progress = 1,
  color = PAPER.marker,
}) => (
  <span style={{ position: "relative", display: "inline-block", zIndex: 0 }}>
    <span
      style={{
        position: "absolute",
        left: "-0.12em",
        right: "-0.12em",
        top: "48%",
        bottom: "2%",
        background: color,
        borderRadius: "0.18em 0.4em 0.22em 0.5em",
        transform: `skewX(-8deg) rotate(-1.2deg) scaleX(${progress})`,
        transformOrigin: "left center",
        zIndex: -1,
      }}
    />
    {children}
  </span>
);

/** Băng keo giấy dán mép trên mảnh giấy. */
export const Tape: React.FC<{ x?: string; rotate?: number; width?: number }> = ({ x = "50%", rotate = -4, width = 170 }) => (
  <div
    style={{
      position: "absolute",
      top: -24,
      left: x,
      width,
      height: 50,
      marginLeft: -width / 2,
      background: PAPER.tape,
      transform: `rotate(${rotate}deg)`,
      boxShadow: "0 2px 4px rgba(0,0,0,0.08)",
      clipPath: "polygon(3% 0, 97% 4%, 100% 50%, 96% 100%, 2% 96%, 0 45%)",
    }}
  />
);

/** Mảnh giấy cắt dán: nghiêng nhẹ, bóng đổ, có băng keo, rơi xuống theo `at`. */
export const Sheet: React.FC<{
  children: React.ReactNode;
  at?: number;
  rotate?: number;
  style?: React.CSSProperties;
  tape?: boolean;
  color?: string;
}> = ({ children, at = 0, rotate = -1.5, style, tape = true, color = PAPER.sheet }) => {
  const p = usePop(at);
  return (
    <div
      style={{
        position: "relative",
        background: color,
        borderRadius: 6,
        padding: "40px 44px",
        boxShadow: "0 18px 30px -12px rgba(60,40,10,0.35), 0 2px 0 rgba(0,0,0,0.04)",
        transform: `translateY(${(1 - p) * 60}px) rotate(${rotate + (1 - p) * 4}deg) scale(${0.94 + p * 0.06})`,
        opacity: Math.min(1, p * 1.6),
        ...style,
      }}
    >
      {tape ? <Tape x="50%" rotate={rotate > 0 ? 3 : -3} /> : null}
      {children}
    </div>
  );
};

/**
 * Mộc đóng xuống ở khung `at`: từ trên cao (phóng to, mờ) đập xuống, nén nhẹ rồi bật về kích thước thật. Nội dung là
 * `text` hoặc `children`; `color` mặc định đỏ, mộc logo dùng xanh thương hiệu.
 */
export const Stamp: React.FC<{
  text?: string;
  children?: React.ReactNode;
  at?: number;
  rotate?: number;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ text, children, at = 0, rotate = -12, size = 120, color = PAPER.red, style }) => {
  const frame = useCurrentFrame();
  const f = frame - at;
  if (f < -1) return null;
  const drop = interpolate(f, [-1, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => x * x });
  const squash = f >= 5 ? 1 - 0.06 * Math.exp(-(f - 5) / 2.2) * Math.cos((f - 5) * 1.3) : 1;
  const scale = (2.4 - drop * 1.4) * squash;
  return (
    <div
      style={{
        position: "absolute",
        fontFamily: PAPER.serif,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 0.95,
        textAlign: "center",
        color,
        border: `${size * 0.075}px solid ${color}`,
        borderRadius: size * 0.16,
        padding: `${size * 0.14}px ${size * 0.26}px`,
        transform: `rotate(${rotate}deg) scale(${scale})`,
        opacity: drop * 0.93,
        filter: "url(#stamp-grit)",
        letterSpacing: "-0.02em",
        mixBlendMode: "multiply",
        ...style,
      }}
    >
      {children ?? text}
    </div>
  );
};

/** Rung cả trang khi mộc đập xuống ở khung `at` (độ lệch px, tắt dần trong khoảng 10 khung). */
export const useImpact = (at: number, strength = 14) => {
  const frame = useCurrentFrame();
  const f = frame - at - 5;
  if (f < 0 || f > 14) return { x: 0, y: 0 };
  const k = Math.exp(-f / 3.5) * strength;
  return { x: Math.sin(f * 2.7) * k * 0.6, y: Math.cos(f * 3.1) * k };
};

/** Chữ viết tay. */
export const Hand: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties; at?: number }> = ({
  children,
  size = 44,
  color = PAPER.blue,
  style,
  at,
}) => {
  const p = useProgress(at ?? -100, 10);
  return (
    <div style={{ fontFamily: PAPER.hand, fontSize: size, color, lineHeight: 1.15, opacity: at === undefined ? 1 : p, ...style }}>
      {children}
    </div>
  );
};

/**
 * Phụ đề viết tay trên dải giấy, từ đang đọc được tô dạ vàng. `words` là các từ của câu, `active` là chỉ số từ đang đọc.
 */
export const HandCaption: React.FC<{ words: string[]; active: number }> = ({ words, active }) => (
  <div
    style={{
      position: "absolute",
      left: 90,
      right: 90,
      bottom: 330,
      display: "flex",
      justifyContent: "center",
    }}
  >
    <div
      style={{
        background: "rgba(251, 247, 238, 0.94)",
        padding: "18px 34px 22px",
        borderRadius: 4,
        transform: "rotate(-0.8deg)",
        boxShadow: "0 10px 18px -10px rgba(60,40,10,0.35)",
        fontFamily: PAPER.hand,
        fontSize: 54,
        lineHeight: 1.2,
        color: PAPER.ink,
        textAlign: "center",
      }}
    >
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i === active ? <Marker>{w}</Marker> : <span style={{ opacity: i < active ? 1 : 0.55 }}>{w}</span>}
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </div>
  </div>
);

/** Logo Paper2Pro cho nền giấy: ngôi sao gốc, chữ "Paper" mực đen, "2" xanh, "Pro" xanh. */
export const PaperLogo: React.FC<{ height?: number; star: string }> = ({ height = 80, star }) => (
  <div style={{ display: "flex", alignItems: "center", gap: height * 0.22 }}>
    <Img src={star} style={{ height, width: height * (395 / 389) }} />
    <div style={{ fontFamily: PAPER.body, fontWeight: 700, fontSize: height * 0.62, color: PAPER.ink, letterSpacing: "-0.02em" }}>
      Paper<span style={{ color: PAPER.green }}>2</span>Pro
    </div>
  </div>
);
