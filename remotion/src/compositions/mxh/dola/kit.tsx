import React from "react";
import { AbsoluteFill, CalculateMetadataFunction, Html5Audio, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { PAPER } from "../../../paper/look";
import { Hand, InkPath, Marker, PaperPage, Sheet, usePop, useProgress } from "../../../paper/kit";
import { Kicker, SceneTimingProvider, Sfx, Title } from "../../../paper/scene";
import type { WordTiming } from "../../../lib/captions";

/**
 * Bộ dựng dùng chung cho chuỗi video "Lịch sử đồng Đô la Mỹ" (2 tập, Sổ tay giấy): trang có số trang, tiêu đề, dòng nguồn,
 * thẻ ưu nhược, cột ngang, mốc thời gian, lựa chọn A/B/C/D, hình vẽ tay (đồng xu, tờ đô la, thỏi vàng, thùng dầu), và
 * khung video lật trang theo giọng đọc. Cấu trúc chép từ `LamPhat.tsx`.
 */

export const GOLD = "#C99A1E";
export const DOLLAR = "#2F7D4F";
const LOGO = "brand/logo-paper2pro-mark.png";

/** Tổng số trang của tập đang dựng (mỗi tập đặt qua `TotalContext`). */
export const TotalContext = React.createContext(1);

export const Page: React.FC<{ n: number; children: React.ReactNode; crumpled?: boolean }> = ({ n, children, crumpled }) => {
  const total = React.useContext(TotalContext);
  return (
    <PaperPage crumpled={crumpled} logo={staticFile(LOGO)} page={`Sổ tay tài chính · ${n}/${total}`}>
      {children}
    </PaperPage>
  );
};

/** Dòng nguồn nhỏ dưới phụ đề. */
export const Source: React.FC<{ children: React.ReactNode; at?: number }> = ({ children, at = 6 }) => (
  <Hand size={27} color={PAPER.inkSoft} at={at} style={{ position: "absolute", bottom: 236, left: 110, right: 90, textAlign: "center", lineHeight: 1.25 }}>
    {children}
  </Hand>
);

/** Tiêu đề trang: dòng kicker viết tay đỏ rồi tiêu đề chữ có chân. */
export const Head: React.FC<{ kicker: string; color?: string; size?: number; children: React.ReactNode }> = ({ kicker, color, size = 96, children }) => {
  const p = usePop(0, 16);
  return (
    <div style={{ position: "absolute", top: 170, left: 140, right: 80, opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 34}px)` }}>
      <Kicker color={color}>{kicker}</Kicker>
      <div style={{ height: 16 }} />
      <Title size={size}>{children}</Title>
    </div>
  );
};

/** Số đếm chạy từ `from` tới `to` trong khung [a, b]. */
export const useCount = (from: number, to: number, a: number, b: number) =>
  interpolate(useCurrentFrame(), [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 2) });

/** Định dạng số kiểu Việt Nam với `d` chữ số thập phân. */
export const vn = (v: number, d = 0) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Chữ số lớn chữ có chân, đều cột. */
export const Big: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 84, color = PAPER.ink, style }) => (
  <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: size, lineHeight: 1.02, color, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", ...style }}>
    {children}
  </div>
);

/** Thẻ ưu (+, xanh), nhược (−, đỏ) hoặc trung tính (•, xanh dương), hiện ở khung `at`. */
export const Chip: React.FC<{ at: number; kind?: "pro" | "con" | "info"; children: React.ReactNode; size?: number }> = ({ at, kind = "info", children, size = 34 }) => {
  const p = usePop(at - 2, 14);
  const color = kind === "pro" ? PAPER.green : kind === "con" ? PAPER.red : PAPER.blue;
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        background: PAPER.sheet,
        border: `3px solid ${color}`,
        borderRadius: 10,
        padding: "8px 18px",
        fontFamily: PAPER.hand,
        fontSize: size,
        color: PAPER.ink,
        lineHeight: 1.15,
        boxShadow: "0 8px 14px -10px rgba(60,40,10,0.45)",
        transform: `scale(${p}) rotate(${kind === "pro" ? -0.8 : 0.8}deg)`,
        transformOrigin: "left center",
        opacity: Math.min(1, p * 2),
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <b style={{ color, fontFamily: PAPER.serif, fontSize: size * 1.1 }}>{kind === "pro" ? "+" : kind === "con" ? "−" : "•"}</b>
      <span>{children}</span>
    </div>
  );
};

/** Thẻ lý do đánh số. */
export const Reason: React.FC<{ n: string; at: number; color?: string; children: React.ReactNode }> = ({ n, at, color = PAPER.red, children }) => {
  const p = useProgress(at - 4, 10);
  return (
    <div style={{ display: "flex", gap: 20, alignItems: "stretch", opacity: p, transform: `translateX(${(1 - p) * 30}px)` }}>
      <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: n.length > 4 ? 36 : 50, color, minWidth: 132, flexShrink: 0, paddingTop: n.length > 4 ? 18 : 10, fontVariantNumeric: "tabular-nums" }}>{n}</div>
      <div style={{ flex: 1 }}>
        <Sheet at={at - 4} rotate={0} tape={false} style={{ padding: "16px 24px", borderLeft: `6px solid ${color}` }}>
          {children}
        </Sheet>
      </div>
    </div>
  );
};

export type Bar = { name: string; v: number; label: string; color: string; at: number };

/** Cột ngang vẽ dần (thước kẻ), nhãn bên trái, số bên phải. `max` là giá trị ứng với `width` px. */
export const HBars: React.FC<{ rows: Bar[]; max: number; width?: number; row?: number; labelW?: number; font?: number }> = ({ rows, max, width = 520, row = 86, labelW = 230, font = 38 }) => {
  const frame = useCurrentFrame();
  return (
    <svg width={labelW + width + 190} height={rows.length * row} viewBox={`0 0 ${labelW + width + 190} ${rows.length * row}`} style={{ overflow: "visible" }}>
      {rows.map((r, i) => {
        const g = interpolate(frame, [r.at, r.at + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
        const y = i * row;
        const w = Math.max(4, (r.v / max) * width * g);
        return (
          <g key={r.name} opacity={Math.min(1, g * 3)}>
            <text x={labelW - 18} y={y + row * 0.58} textAnchor="end" fontFamily={PAPER.hand} fontSize={font} fill={PAPER.ink}>
              {r.name}
            </text>
            <rect x={labelW} y={y + row * 0.14} width={w} height={row * 0.6} fill={r.color} opacity={0.86} rx={4} filter="url(#ink-line)" />
            <text x={labelW + w + 14} y={y + row * 0.6} fontFamily={PAPER.serif} fontWeight={900} fontSize={font * 1.05} fill={r.color === PAPER.inkSoft ? PAPER.ink : r.color} style={{ fontVariantNumeric: "tabular-nums" }}>
              {r.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export type Pt = { x: number; y: number; label?: string; at: number; color?: string; below?: boolean };

/** Đường nối các mốc có nguồn: đoạn tới mốc i vẽ dần tới khung `at` của mốc i. */
export const Milestones: React.FC<{ pts: Pt[]; color?: string }> = ({ pts, color = PAPER.ink }) => {
  const frame = useCurrentFrame();
  return (
    <g>
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        const p = interpolate(frame, [b.at - 14, b.at + 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return <InkPath key={i} d={`M${a.x} ${a.y} L ${b.x} ${b.y}`} progress={p} color={b.color ?? color} width={6} />;
      })}
      {pts.map((pt, i) => {
        const o = interpolate(frame, [pt.at, pt.at + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <g key={i} opacity={o}>
            <circle cx={pt.x} cy={pt.y} r={9} fill={pt.color ?? color} />
            {pt.label ? (
              <text x={pt.x} y={pt.below ? pt.y + 46 : pt.y - 22} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={pt.color ?? color}>
                {pt.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
};

/** Trang câu hỏi cuối: bốn lựa chọn hiện theo lời đọc. */
export const Choices: React.FC<{ opts: { k: string; name: string; at: number; color: string }[]; size?: number }> = ({ opts, size = 52 }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
    {opts.map((o, i) => {
      const p = usePop(o.at - 3, 13);
      return (
        <div
          key={o.k}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 26,
            background: PAPER.sheet,
            borderRadius: 999,
            padding: "16px 30px",
            border: `4px solid ${PAPER.ink}`,
            boxShadow: `0 8px 0 ${o.color}`,
            transform: `rotate(${i % 2 ? 1 : -1}deg) scale(${p})`,
            opacity: Math.min(1, p * 2),
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              flexShrink: 0,
              borderRadius: "50%",
              background: o.color,
              color: PAPER.sheet,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: PAPER.serif,
              fontWeight: 900,
              fontSize: 46,
            }}
          >
            {o.k}
          </div>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: size, color: PAPER.ink, lineHeight: 1.05 }}>{o.name}</div>
        </div>
      );
    })}
  </div>
);

/* ------------------------------------------------------------------------------------------------------------------ */
/* Hình vẽ tay                                                                                                        */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Đồng xu bạc có chữ ở giữa. */
export const Coin: React.FC<{ size?: number; text: string; sub?: string; color?: string }> = ({ size = 220, text, sub, color = "#B9BDC2" }) => (
  <svg width={size} height={size} viewBox="0 0 200 200" style={{ overflow: "visible" }}>
    <circle cx={100} cy={100} r={92} fill={color} stroke={PAPER.ink} strokeWidth={5} filter="url(#ink-line)" />
    <circle cx={100} cy={100} r={74} fill="none" stroke={PAPER.ink} strokeWidth={2.5} strokeDasharray="5 7" filter="url(#ink-line)" />
    <text x={100} y={sub ? 104 : 114} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={text.length > 6 ? 30 : 40} fill={PAPER.ink}>
      {text}
    </text>
    {sub ? (
      <text x={100} y={138} textAnchor="middle" fontFamily={PAPER.hand} fontSize={24} fill={PAPER.ink}>
        {sub}
      </text>
    ) : null}
  </svg>
);

/** Tờ đô la vẽ tay; `green` 0..1 tô màu xanh mặt sau. */
export const Bill: React.FC<{ width?: number; value?: string; green?: number; label?: string }> = ({ width = 520, value = "100", green = 1, label = "THE UNITED STATES OF AMERICA" }) => (
  <svg width={width} height={width * 0.45} viewBox="0 0 400 180" style={{ overflow: "visible" }}>
    <rect x={4} y={4} width={392} height={172} rx={10} fill={PAPER.sheet} stroke={PAPER.ink} strokeWidth={4} filter="url(#ink-line)" />
    <rect x={4} y={4} width={392 * green} height={172} rx={10} fill={DOLLAR} opacity={0.55} filter="url(#ink-rough)" />
    <rect x={18} y={18} width={364} height={144} rx={6} fill="none" stroke={PAPER.ink} strokeWidth={2} strokeDasharray="3 5" />
    <ellipse cx={200} cy={92} rx={52} ry={60} fill="none" stroke={PAPER.ink} strokeWidth={3} filter="url(#ink-line)" />
    <text x={200} y={110} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={50} fill={PAPER.ink}>
      $
    </text>
    <text x={46} y={62} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={36} fill={PAPER.ink}>
      {value}
    </text>
    <text x={354} y={150} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={36} fill={PAPER.ink}>
      {value}
    </text>
    <text x={200} y={168} textAnchor="middle" fontFamily={PAPER.body} fontWeight={700} fontSize={12} fill={PAPER.ink} letterSpacing={1.5}>
      {label}
    </text>
  </svg>
);

/** Thỏi vàng. */
export const GoldBar: React.FC<{ width?: number; text?: string }> = ({ width = 200, text }) => (
  <svg width={width} height={width * 0.5} viewBox="0 0 200 100" style={{ overflow: "visible" }}>
    <path d="M30 20 L 170 20 L 194 88 L 6 88 Z" fill="#E7C04A" stroke={PAPER.ink} strokeWidth={4} strokeLinejoin="round" filter="url(#ink-line)" />
    <path d="M30 20 L 46 36 L 154 36 L 170 20" fill="none" stroke={PAPER.ink} strokeWidth={2.5} filter="url(#ink-line)" />
    {text ? (
      <text x={100} y={72} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={26} fill={PAPER.ink}>
        {text}
      </text>
    ) : null}
  </svg>
);

/** Thùng dầu. */
export const Barrel: React.FC<{ size?: number }> = ({ size = 110 }) => (
  <svg width={size * 0.8} height={size} viewBox="0 0 80 100" style={{ overflow: "visible" }}>
    <rect x={6} y={6} width={68} height={88} rx={10} fill="#3B3A36" stroke={PAPER.ink} strokeWidth={4} filter="url(#ink-line)" />
    <path d="M6 34 L 74 34 M6 66 L 74 66" stroke={PAPER.sheet} strokeWidth={3} opacity={0.6} />
    <path d="M40 44 C 32 54, 32 60, 40 60 C 48 60, 48 54, 40 44 Z" fill={PAPER.sheet} opacity={0.85} />
  </svg>
);

/** Mũi tên vẽ tay theo `progress`. */
export const Arrow: React.FC<{ d: string; progress: number; color?: string; head: [number, number, number, number, number, number] }> = ({ d, progress, color = PAPER.ink, head }) => (
  <g>
    <InkPath d={d} progress={progress} color={color} width={5} />
    <path d={`M${head[0]} ${head[1]} L ${head[2]} ${head[3]} L ${head[4]} ${head[5]}`} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" opacity={progress > 0.9 ? 1 : 0} filter="url(#ink-line)" />
  </g>
);

/** Bút dạ tô theo khung `at`. */
export const Hi: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => <Marker progress={useProgress(at, 12)}>{children}</Marker>;

/* ------------------------------------------------------------------------------------------------------------------ */
/* Khung video: thời lượng theo mp3, lật trang                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

const TURN = 12;

type LoadedScene = { key: string; audio: string; words: WordTiming[]; frames: number };
export type SeriesVideoProps = { scenes: LoadedScene[] | null };
export type SeriesPreviewProps = { scene: string };

const PageTurn: React.FC<{ children: React.ReactNode; first: boolean }> = ({ children, first }) => {
  const frame = useCurrentFrame();
  const t = first ? 1 : interpolate(frame, [0, TURN], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
  if (t >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ perspective: 2600 }}>
      <AbsoluteFill style={{ transformOrigin: "left center", transform: `rotateY(${(1 - t) * -88}deg)`, boxShadow: `${-30 * (1 - t)}px 0 60px rgba(40,25,5,${0.45 * (1 - t)})` }}>
        {children}
        <AbsoluteFill style={{ background: `linear-gradient(90deg, rgba(40,25,5,${0.35 * (1 - t)}), transparent 60%)` }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * Dựng một tập: `dir` là thư mục giọng trong public/ (sceneN.mp3, sceneN.json), `order` là khóa các trang theo thứ tự,
 * `tail` là số khung giữ lại sau lời đọc của từng trang (mặc định 14).
 */
export const makeSeries = (dir: string, order: string[], scenes: Record<string, React.FC>, tail: Record<string, number> = {}) => {
  const total = order.length;
  const Preview: React.FC<SeriesPreviewProps> = ({ scene }) => {
    const Scene = scenes[scene];
    return (
      <TotalContext.Provider value={total}>
        <Scene />
      </TotalContext.Provider>
    );
  };
  const calculate: CalculateMetadataFunction<SeriesVideoProps> = async () => {
    const loaded: LoadedScene[] = [];
    for (const [i, key] of order.entries()) {
      const audio = staticFile(`${dir}/scene${i + 1}.mp3`);
      const seconds = await getAudioDurationInSeconds(audio);
      const res = await fetch(staticFile(`${dir}/scene${i + 1}.json`));
      const words = ((await res.json()) as WordTiming[]).filter((w) => w.text.trim());
      loaded.push({ key, audio, words, frames: Math.ceil(seconds * PAPER.fps) + (tail[key] ?? 14) });
    }
    const frames = loaded.reduce((sum, s) => sum + s.frames, 0) - TURN * (loaded.length - 1);
    return { durationInFrames: frames, props: { scenes: loaded } };
  };
  const Video: React.FC<SeriesVideoProps> = ({ scenes: loaded }) => {
    if (!loaded) return null;
    let from = 0;
    return (
      <TotalContext.Provider value={total}>
        <AbsoluteFill style={{ background: PAPER.paper }}>
          {loaded.map((s, i) => {
            const Scene = scenes[s.key];
            const start = from;
            from += s.frames - TURN;
            return (
              <Sequence key={s.key} from={start} durationInFrames={s.frames}>
                <PageTurn first={i === 0}>
                  <SceneTimingProvider value={{ words: s.words, offset: 0 }}>
                    <Scene />
                  </SceneTimingProvider>
                </PageTurn>
                <Html5Audio src={s.audio} />
                {i > 0 ? <Sfx name="lat-trang.wav" at={0} volume={0.5} /> : null}
              </Sequence>
            );
          })}
        </AbsoluteFill>
      </TotalContext.Provider>
    );
  };
  return { Preview, Video, calculate };
};

/* ------------------------------------------------------------------------------------------------------------------ */
/* Ảnh thật (Wikimedia Commons, nguồn và giấy phép ở public/mxh/do-la-my-1/anh/nguon-anh.json)                          */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Ảnh `anh/<name>.jpg` của tập 1. */
export const anh = (name: string) => staticFile(`mxh/do-la-my-1/anh/${name}.jpg`);

/**
 * Ảnh dán vào sổ: viền trắng như ảnh in, băng dính trên đầu, chú thích viết tay bên dưới; bật vào ở khung `at`.
 * `height` cố định khung ảnh (cắt theo `objectFit: cover`, lấy trọng tâm `focus`); `bare` bỏ viền (tờ tiền, đồng xu).
 */
export const Photo: React.FC<{
  src: string;
  at: number;
  width: number;
  height: number;
  caption?: React.ReactNode;
  rotate?: number;
  focus?: string;
  bare?: boolean;
  fit?: "cover" | "contain";
  style?: React.CSSProperties;
}> = ({ src, at, width, height, caption, rotate = 0, focus = "50% 30%", bare = false, fit = "cover", style }) => {
  const p = usePop(at, 14);
  return (
    <div
      style={{
        position: "absolute",
        width,
        transform: `rotate(${rotate}deg) scale(${0.85 + 0.15 * p})`,
        opacity: Math.min(1, p * 2),
        ...style,
      }}
    >
      <div
        style={{
          background: bare ? "transparent" : PAPER.sheet,
          padding: bare ? 0 : 12,
          paddingBottom: bare ? 0 : caption ? 8 : 12,
          boxShadow: bare ? "0 14px 22px -14px rgba(40,25,5,0.6)" : "0 16px 26px -16px rgba(40,25,5,0.65), 0 0 0 1px rgba(60,40,10,0.08)",
          position: "relative",
        }}
      >
        <Img src={src} style={{ display: "block", width: "100%", height: height, objectFit: fit, objectPosition: focus, filter: bare ? undefined : "sepia(0.18) contrast(1.04)" }} />
        {caption ? (
          <Hand size={28} color={PAPER.ink} style={{ textAlign: "center", marginTop: 6, lineHeight: 1.1 }}>
            {caption}
          </Hand>
        ) : null}
        {bare ? null : (
          <div style={{ position: "absolute", top: -16, left: "50%", width: 120, height: 34, marginLeft: -60, background: PAPER.tape, opacity: 0.85, transform: "rotate(-3deg)" }} />
        )}
      </div>
    </div>
  );
};

/** Ảnh `anh/<name>.jpg` của tập 2 (nguồn ở public/mxh/do-la-my-2/anh/nguon-anh.json). */
export const anh2 = (name: string) => staticFile(`mxh/do-la-my-2/anh/${name}.jpg`);
