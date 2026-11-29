import React from "react";
import { Check, X } from "lucide-react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedUICard } from "../AnimatedUICard";
import { hexToRgba } from "../DarkGridBackground";
import { COLORS, FONT_FAMILY, RADIUS } from "../../theme";

/**
 * Hình minh họa cho video khóa Nhập môn. Giá, khối lượng trong hình là số giả định của bài học, không phải giá thật.
 * Giá trên hình bảng giá viết kiểu bảng điện (nghìn đồng, 2 chữ số thập phân, dấu chấm): 90.000 đ -> 90.90.
 */

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useSpring = (at: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping } });
};

// ---------- Biên độ theo sàn ----------

export type Band = { name: string; pct: number; color: string };

/** Cột biên độ ± của từng sàn, mọc lần lượt ở `at[i]`. */
export const BandBars: React.FC<{ bands: Band[]; at: number[]; caption?: string }> = ({ bands, at, caption }) => {
  const max = Math.max(...bands.map((b) => b.pct));
  return (
    <AnimatedUICard style={{ padding: "36px 40px", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 70, height: 360 }}>
        {bands.map((b, i) => (
          <BandBar key={b.name} band={b} at={at[i] ?? 0} height={(300 * b.pct) / max} />
        ))}
      </div>
      {caption ? <div style={{ fontSize: 30, fontWeight: 600, color: COLORS.textMuted }}>{caption}</div> : null}
    </AnimatedUICard>
  );
};

const BandBar: React.FC<{ band: Band; at: number; height: number }> = ({ band, at, height }) => {
  const grow = useSpring(at, 15);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, fontFamily: FONT_FAMILY, opacity: Math.min(1, grow * 2) }}>
      <div style={{ fontSize: 52, fontWeight: 900, color: band.color }}>±{band.pct}%</div>
      <div
        style={{
          width: 120,
          height: Math.max(8, height * grow),
          borderRadius: "14px 14px 6px 6px",
          background: `linear-gradient(180deg, ${band.color}, ${hexToRgba(band.color, 0.25)})`,
          boxShadow: `0 0 30px ${hexToRgba(band.color, 0.35)}`,
        }}
      />
      <div style={{ fontSize: 38, fontWeight: 900, color: COLORS.text }}>{band.name}</div>
    </div>
  );
};

// ---------- Lưới chấm (rổ 30 mã, lô 100 cổ phiếu) ----------

export const DotGrid: React.FC<{ count: number; cols: number; size?: number; color?: string; label: string; caption?: string; at?: number }> = ({
  count,
  cols,
  size = 34,
  color = COLORS.accent,
  label,
  caption,
  at = 0,
}) => {
  const frame = useCurrentFrame();
  return (
    <AnimatedUICard delay={at} style={{ padding: "36px 40px", gap: 24 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${size}px)`, gap: Math.round(size / 3) }}>
        {Array.from({ length: count }, (_, i) => {
          const on = interpolate(frame - at - i * (40 / count), [0, 6], [0, 1], clamp);
          return (
            <div
              key={i}
              style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                background: hexToRgba(color, 0.2 + 0.6 * on),
                border: `2px solid ${hexToRgba(color, 0.6)}`,
                transform: `scale(${0.4 + 0.6 * on})`,
                opacity: on,
              }}
            />
          );
        })}
      </div>
      <div style={{ fontSize: 50, fontWeight: 900, color }}>{label}</div>
      {caption ? <div style={{ fontSize: 30, fontWeight: 600, color: COLORS.textMuted }}>{caption}</div> : null}
    </AnimatedUICard>
  );
};

// ---------- Dòng thời gian các phiên ----------

export type SessionSlot = { from: string; to: string; label: string; kind: "auction" | "continuous" | "break" };

const slotColor = (k: SessionSlot["kind"]) => (k === "auction" ? COLORS.accent : k === "continuous" ? COLORS.gain : COLORS.textMuted);

/** Các phiên trong ngày xếp dọc; phiên `active` sáng lên, phiên đã qua mờ đi theo `at`. */
export const SessionTimeline: React.FC<{ slots: SessionSlot[]; at: number[] }> = ({ slots, at }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", fontFamily: FONT_FAMILY }}>
      {slots.map((s, i) => {
        const on = interpolate(frame - (at[i] ?? 0), [0, 8], [0, 1], clamp);
        const color = slotColor(s.kind);
        return (
          <div
            key={s.from}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              padding: "18px 28px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `2px solid ${on > 0.5 ? hexToRgba(color, 0.7) : COLORS.cardBorder}`,
              opacity: 0.35 + 0.65 * on,
              transform: `translateX(${interpolate(on, [0, 1], [30, 0])}px)`,
            }}
          >
            <div style={{ width: 230, fontSize: 34, fontWeight: 900, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>
              {s.from}–{s.to}
            </div>
            <div style={{ width: 14, height: 46, borderRadius: 7, background: color }} />
            <div style={{ fontSize: 34, fontWeight: 700, color }}>{s.label}</div>
          </div>
        );
      })}
    </div>
  );
};

// ---------- Bậc giá: trần, tham chiếu, sàn ----------

export type LadderRow = { label: string; value: string; color: string };

export const PriceLadder: React.FC<{ rows: LadderRow[]; at: number[]; caption?: string }> = ({ rows, at, caption }) => {
  const frame = useCurrentFrame();
  return (
    <AnimatedUICard style={{ padding: "34px 40px", gap: 18, alignItems: "stretch" }}>
      {rows.map((r, i) => {
        const on = interpolate(frame - (at[i] ?? 0), [0, 8], [0, 1], clamp);
        return (
          <div
            key={r.label}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "18px 28px",
              borderRadius: 16,
              background: hexToRgba(r.color, 0.12 * on),
              border: `2px solid ${hexToRgba(r.color, 0.6 * on)}`,
              opacity: 0.25 + 0.75 * on,
            }}
          >
            <span style={{ fontSize: 38, fontWeight: 800, color: r.color }}>{r.label}</span>
            <span style={{ fontSize: 48, fontWeight: 900, color: r.color, fontVariantNumeric: "tabular-nums" }}>{r.value}</span>
          </div>
        );
      })}
      {caption ? <div style={{ fontSize: 28, fontWeight: 600, color: COLORS.textMuted, textAlign: "center" }}>{caption}</div> : null}
    </AnimatedUICard>
  );
};

// ---------- Mức giá hợp lệ theo bước giá ----------

export const TickChecks: React.FC<{ items: { price: string; ok: boolean }[]; at: number[] }> = ({ items, at }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, width: "100%" }}>
      {items.map((x, i) => {
        const on = interpolate(frame - (at[i] ?? 0), [0, 8], [0, 1], clamp);
        const color = x.ok ? COLORS.gain : COLORS.loss;
        const Icon = x.ok ? Check : X;
        return (
          <div
            key={x.price}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 26,
              padding: "20px 32px",
              borderRadius: RADIUS,
              background: COLORS.card,
              border: `2px solid ${hexToRgba(color, 0.6)}`,
              opacity: on,
              transform: `translateX(${interpolate(on, [0, 1], [60, 0])}px)`,
              fontFamily: FONT_FAMILY,
            }}
          >
            <div style={{ width: 64, height: 64, borderRadius: 32, display: "flex", alignItems: "center", justifyContent: "center", background: hexToRgba(color, 0.18) }}>
              <Icon size={40} color={color} strokeWidth={3.4} />
            </div>
            <div style={{ fontSize: 50, fontWeight: 900, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>{x.price}</div>
            <div style={{ marginLeft: "auto", fontSize: 32, fontWeight: 700, color }}>{x.ok ? "Hợp lệ" : "Bị từ chối"}</div>
          </div>
        );
      })}
    </div>
  );
};

// ---------- T+2 ----------

export const SettleTimeline: React.FC<{ days: { name: string; note: string; done?: boolean }[]; at: number[] }> = ({ days, at }) => {
  const frame = useCurrentFrame();
  return (
    <AnimatedUICard style={{ padding: "44px 36px", gap: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", width: "100%" }}>
        {days.map((d, i) => {
          const on = interpolate(frame - (at[i] ?? 0), [0, 10], [0, 1], clamp);
          const color = d.done ? COLORS.gain : COLORS.accent;
          return (
            <React.Fragment key={d.name}>
              {i > 0 ? <div style={{ flex: 1, height: 6, marginTop: 45, background: hexToRgba(COLORS.accent, 0.15 + 0.6 * on) }} /> : null}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, width: 210, opacity: 0.3 + 0.7 * on }}>
                <div
                  style={{
                    width: 96,
                    height: 96,
                    borderRadius: 48,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: hexToRgba(color, 0.18),
                    border: `3px solid ${color}`,
                    fontSize: 36,
                    fontWeight: 900,
                    color,
                  }}
                >
                  {d.done ? <Check size={48} strokeWidth={3.5} /> : `T${i === 0 ? "" : `+${i}`}`}
                </div>
                <div style={{ fontSize: 34, fontWeight: 900, color: COLORS.text }}>{d.name}</div>
                <div style={{ fontSize: 26, fontWeight: 600, color: COLORS.textMuted, textAlign: "center" }}>{d.note}</div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </AnimatedUICard>
  );
};

// ---------- Dòng bảng giá ----------

export type BoardGroup = "marks" | "match" | "orders" | "summary" | null;

/** Một dòng bảng giá dựng lại cho bài học: cột theo nhóm, nhóm `highlight` sáng, nhóm khác mờ. */
export const BoardRow: React.FC<{ highlight: BoardGroup }> = ({ highlight }) => {
  const cols: { head: string; value: string; color: string; group: Exclude<BoardGroup, null> }[] = [
    { head: "TC", value: "90,00", color: COLORS.accent, group: "marks" },
    { head: "Trần", value: "96,30", color: COLORS.ceiling, group: "marks" },
    { head: "Sàn", value: "83,70", color: COLORS.floor, group: "marks" },
    { head: "Mua 1", value: "90,90", color: COLORS.gain, group: "orders" },
    { head: "Khớp", value: "91,00", color: COLORS.gain, group: "match" },
    { head: "+/-", value: "+1,00", color: COLORS.gain, group: "match" },
    { head: "Bán 1", value: "91,00", color: COLORS.gain, group: "orders" },
    { head: "Cao", value: "91,50", color: COLORS.gain, group: "summary" },
    { head: "Thấp", value: "89,80", color: COLORS.loss, group: "summary" },
  ];
  return (
    <AnimatedUICard style={{ padding: "30px 20px", gap: 18, alignItems: "stretch" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 900 }}>
        <span style={{ color: COLORS.text }}>VCB</span>
        <span style={{ fontSize: 22, fontWeight: 700, color: COLORS.textMuted }}>HOSE · nghìn đồng · số giả định</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`, gap: 4 }}>
        {cols.map((c) => {
          const lit = highlight === null || highlight === c.group;
          return (
            <div
              key={c.head}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                padding: "14px 2px",
                borderRadius: 12,
                background: lit && highlight ? hexToRgba(COLORS.accent, 0.1) : "rgba(255,255,255,0.03)",
                border: `2px solid ${lit && highlight ? hexToRgba(COLORS.accent, 0.6) : "transparent"}`,
                opacity: lit ? 1 : 0.3,
              }}
            >
              <span style={{ fontSize: 22, fontWeight: 700, color: COLORS.textMuted }}>{c.head}</span>
              <span style={{ fontSize: 26, fontWeight: 900, color: c.color, fontVariantNumeric: "tabular-nums" }}>{c.value}</span>
            </div>
          );
        })}
      </div>
    </AnimatedUICard>
  );
};

// ---------- Nến và khối lượng ----------

export type Bar = { o: number; h: number; l: number; c: number; v: number };

/** Biểu đồ nến kèm cột khối lượng; `mark` tô sáng một phiên. Vẽ dần từ trái sang phải. */
export const CandleChart: React.FC<{ bars: Bar[]; mark?: number; width?: number; height?: number; showVolume?: boolean; lines?: { y: number; color: string; label: string; at?: number }[] }> = ({
  bars,
  mark,
  width = 820,
  height = 560,
  showVolume = true,
  lines = [],
}) => {
  const frame = useCurrentFrame();
  const priceH = showVolume ? height * 0.68 : height - 20;
  const volTop = priceH + 30;
  const hi = Math.max(...bars.map((b) => b.h), ...lines.map((l) => l.y));
  const lo = Math.min(...bars.map((b) => b.l), ...lines.map((l) => l.y));
  const y = (p: number) => 10 + ((hi - p) / (hi - lo || 1)) * (priceH - 20);
  const vmax = Math.max(...bars.map((b) => b.v));
  const step = width / bars.length;
  const shown = interpolate(frame, [0, 40], [0, bars.length], clamp);
  return (
    <AnimatedUICard style={{ padding: "26px 30px" }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {lines.map((l) => {
          const on = interpolate(frame - (l.at ?? 0), [0, 12], [0, 1], clamp);
          return (
            <g key={l.label} opacity={on}>
              <rect x={0} y={y(l.y) - 14} width={width * on} height={28} fill={hexToRgba(l.color, 0.16)} />
              <line x1={0} x2={width * on} y1={y(l.y)} y2={y(l.y)} stroke={l.color} strokeWidth={3} strokeDasharray="12 8" />
              <text x={width - 8} y={y(l.y) - 20} textAnchor="end" fontSize={26} fontWeight={800} fill={l.color} fontFamily={FONT_FAMILY}>
                {l.label}
              </text>
            </g>
          );
        })}
        {bars.map((b, i) => {
          if (i >= shown) return null;
          const up = b.c >= b.o;
          const color = up ? COLORS.gain : COLORS.loss;
          const cx = step * i + step / 2;
          const bw = Math.max(6, step * 0.56);
          const dim = mark !== undefined && mark !== i ? 0.45 : 1;
          return (
            <g key={i} opacity={dim}>
              <line x1={cx} x2={cx} y1={y(b.h)} y2={y(b.l)} stroke={color} strokeWidth={3} />
              <rect x={cx - bw / 2} y={y(Math.max(b.o, b.c))} width={bw} height={Math.max(3, Math.abs(y(b.o) - y(b.c)))} fill={color} rx={2} />
              {showVolume ? (
                <rect x={cx - bw / 2} y={height - ((height - volTop) * b.v) / vmax} width={bw} height={((height - volTop) * b.v) / vmax} fill={hexToRgba(mark === i ? COLORS.accent : color, mark === i ? 0.9 : 0.45)} rx={2} />
              ) : null}
            </g>
          );
        })}
      </svg>
    </AnimatedUICard>
  );
};

/** Giải phẫu một cây nến tăng: thân, bóng và bốn mức giá. */
export const CandleAnatomy: React.FC<{ o: string; h: string; l: string; c: string; at?: number[]; up?: boolean }> = ({ o, h, l, c, at = [0, 0, 0, 0], up = true }) => {
  const frame = useCurrentFrame();
  const color = up ? COLORS.gain : COLORS.loss;
  const grow = interpolate(frame, [0, 18], [0, 1], clamp);
  const label = (text: string, value: string, yy: number, i: number, side: "left" | "right") => {
    const on = interpolate(frame - (at[i] ?? 0), [0, 8], [0, 1], clamp);
    const x = side === "right" ? 470 : 330;
    return (
      <g opacity={on}>
        <line x1={side === "right" ? 430 : 370} x2={x} y1={yy} y2={yy} stroke={COLORS.textMuted} strokeWidth={2} strokeDasharray="6 6" />
        <text x={side === "right" ? x + 14 : x - 14} y={yy - 6} textAnchor={side === "right" ? "start" : "end"} fontSize={30} fontWeight={800} fill={COLORS.text} fontFamily={FONT_FAMILY}>
          {text}
        </text>
        <text x={side === "right" ? x + 14 : x - 14} y={yy + 30} textAnchor={side === "right" ? "start" : "end"} fontSize={28} fontWeight={700} fill={COLORS.textMuted} fontFamily={FONT_FAMILY}>
          {value}
        </text>
      </g>
    );
  };
  // Tọa độ: cao 80, đóng (up) 220, mở 400, thấp 500
  const top = up ? 220 : 400;
  const bottom = up ? 400 : 220;
  return (
    <AnimatedUICard style={{ padding: "20px 20px" }}>
      <svg width={800} height={580} viewBox="0 0 800 580">
        <line x1={400} x2={400} y1={80 + (1 - grow) * 200} y2={500 - (1 - grow) * 100} stroke={color} strokeWidth={6} />
        <rect x={340} y={220 + (1 - grow) * 90} width={120} height={180 * grow} fill={color} rx={6} />
        {label("Cao nhất", h, 80, 0, "right")}
        {label(up ? "Đóng cửa" : "Mở cửa", up ? c : o, top === 220 ? 220 : 400, 1, "left")}
        {label(up ? "Mở cửa" : "Đóng cửa", up ? o : c, bottom, 2, "left")}
        {label("Thấp nhất", l, 500, 3, "right")}
      </svg>
    </AnimatedUICard>
  );
};

/** Hai cột khối lượng so sánh, ví dụ "Hôm nay" so với "Bình thường". */
export const VolumeCompare: React.FC<{ items: { label: string; value: number; color: string; note: string }[]; at?: number[] }> = ({ items, at = [] }) => {
  const max = Math.max(...items.map((x) => x.value));
  return (
    <AnimatedUICard style={{ padding: "36px 40px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 90, height: 420 }}>
        {items.map((x, i) => (
          <VolumeBar key={x.label} item={x} height={(340 * x.value) / max} at={at[i] ?? 0} />
        ))}
      </div>
    </AnimatedUICard>
  );
};

const VolumeBar: React.FC<{ item: { label: string; color: string; note: string }; height: number; at: number }> = ({ item, height, at }) => {
  const grow = useSpring(at, 16);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, fontFamily: FONT_FAMILY, opacity: Math.min(1, grow * 2) }}>
      <div style={{ fontSize: 30, fontWeight: 800, color: item.color }}>{item.note}</div>
      <div style={{ width: 140, height: Math.max(8, height * grow), borderRadius: "14px 14px 6px 6px", background: `linear-gradient(180deg, ${item.color}, ${hexToRgba(item.color, 0.25)})` }} />
      <div style={{ fontSize: 34, fontWeight: 900, color: COLORS.text }}>{item.label}</div>
    </div>
  );
};

// ---------- Dữ liệu nến giả định, tất định ----------

const noise = (i: number, seed: number) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Nến đi ngang giữa `lo` và `hi` (dội ở hai biên), khối lượng dao động. */
export const rangeBars = (n: number, lo: number, hi: number, seed = 1): Bar[] => {
  const out: Bar[] = [];
  const mid = (lo + hi) / 2;
  const amp = (hi - lo) / 2;
  let prev = mid;
  for (let i = 0; i < n; i++) {
    const c = mid + amp * 0.92 * Math.sin((i / n) * Math.PI * 6 + seed) + (noise(i, seed) - 0.5) * amp * 0.25;
    const o = prev;
    const h = Math.min(hi + amp * 0.06, Math.max(o, c) + noise(i + 7, seed) * amp * 0.2);
    const l = Math.max(lo - amp * 0.06, Math.min(o, c) - noise(i + 3, seed) * amp * 0.2);
    out.push({ o, h, l, c, v: 40 + 60 * noise(i + 11, seed) });
    prev = c;
  }
  return out;
};

/** Nến theo xu hướng `drift` mỗi phiên; `vol` nhân khối lượng. */
export const trendBars = (n: number, start: number, drift: number, seed = 2, vol = 1): Bar[] => {
  const out: Bar[] = [];
  let prev = start;
  for (let i = 0; i < n; i++) {
    const c = prev + drift + (noise(i, seed) - 0.45) * Math.abs(drift) * 3;
    const o = prev;
    const h = Math.max(o, c) + noise(i + 5, seed) * Math.abs(drift) * 1.5;
    const l = Math.min(o, c) - noise(i + 9, seed) * Math.abs(drift) * 1.5;
    out.push({ o, h, l, c, v: vol * (40 + 60 * noise(i + 13, seed)) });
    prev = c;
  }
  return out;
};
