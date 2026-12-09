"use client";

// Cây Hạt Mầm (#103, Hồ sơ ở Sảnh chơi): cây vẽ bằng SVG lớn dần theo cấp bậc (1 hạt nảy mầm, 2 mầm hai lá, 3 cây non,
// 4 cây có quả vàng, 5 cổ thụ phát sáng), đung đưa nhẹ. Nút "Tưới Cây Hạt Mầm" gọi `POST /api/games/water` (một lần mỗi
// ngày, +`water_seeds` Hạt Mầm do server cộng): giọt nước rơi xuống tán, hạt sáng bay lên, số "+N" nảy lên, cây nảy nhẹ,
// rồi ví và thanh kinh nghiệm cập nhật qua `setSeedWallet`. Đã tưới thì nút khóa tới hôm sau. Giảm chuyển động: MotionConfig
// của ArcadeLobby tắt chuyển động.
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Check, Droplets, Loader2, Sprout } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { waterTree } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type SeedWallet } from "@/lib/games/arcade";

const DROPS = [-26, -10, 6, 22, -18, 14];
const SPARKS = [-40, -24, -8, 8, 24, 40, -32, 32];

export function GoldenTree({ wallet }: { wallet: SeedWallet }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ key: number; seeds: number } | null>(null);
  const tree = useAnimationControls();
  const done = wallet.watered_today;

  const water = async () => {
    if (busy || done) return;
    setBusy(true);
    setError(null);
    try {
      const r = await waterTree();
      setBurst((b) => ({ key: (b?.key ?? 0) + 1, seeds: r.seeds }));
      void tree.start({ scale: [1, 0.94, 1.06, 1], transition: { duration: 0.6, delay: 1.0 } });
      // Ví và thanh kinh nghiệm đổi lúc giọt nước chạm tán
      window.setTimeout(() => setSeedWallet(r.wallet), 1100);
      window.setTimeout(() => setBurst(null), 2700);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tưới được, thử lại sau.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex h-full flex-col items-center gap-2 rounded-2xl border border-game-accent/25 bg-linear-to-b from-game-accent/10 via-sunken/60 to-sunken p-3 shadow-[inset_0_1px_0_var(--color-game-rim-hi)]">
      <p className="m-0 inline-flex items-center gap-1.5 self-start text-xs font-bold tracking-widest text-pos uppercase"><Sprout className="size-4 drop-shadow-[0_0_6px_var(--color-pos)]" aria-hidden />Cây Hạt Mầm</p>
      <div className="relative h-[150px] w-full">
        <motion.div animate={tree} className="absolute inset-0 origin-bottom">
          <motion.div className="h-full w-full origin-bottom" animate={{ rotate: [-1.2, 1.2, -1.2] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}>
            <TreeArt level={wallet.level} />
          </motion.div>
        </motion.div>
        <AnimatePresence>
          {burst && (
            <motion.div key={burst.key} aria-hidden className="pointer-events-none absolute inset-0" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div className="absolute top-1 left-1/2 h-12 w-14 origin-[30%_70%]"
                initial={{ opacity: 0, x: 46, y: -14, rotate: 0 }}
                animate={{ opacity: [0, 1, 1, 1, 0], x: [46, 4, 4, 4, 46], y: [-14, 0, 0, 0, -14], rotate: [0, 0, -32, -32, 0] }}
                transition={{ duration: 1.7, times: [0, 0.25, 0.4, 0.8, 1], ease: "easeInOut" }}>
                <WateringCan />
              </motion.div>
              {DROPS.map((dx, i) => (
                <motion.span key={`d${i}`} className="absolute top-8 left-1/2 h-3 w-2 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-game-accent shadow-[0_0_6px_var(--color-game-accent)]"
                  initial={{ x: dx / 3 - 2, y: 0, opacity: 0 }} animate={{ y: 78, opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 0.5, delay: 0.6 + i * 0.07, ease: "easeIn" }} />
              ))}
              {SPARKS.map((dx, i) => (
                <motion.span key={`s${i}`} className="absolute bottom-10 left-1/2 size-2 rounded-full bg-pos shadow-[0_0_8px_var(--color-pos)]"
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }} animate={{ x: dx, y: -90 - (i % 3) * 14, opacity: [0, 1, 0], scale: 1 }}
                  transition={{ duration: 0.9, delay: 1.0 + i * 0.03, ease: "easeOut" }} />
              ))}
              <motion.span className="absolute top-2 left-1/2 -translate-x-1/2 font-mono text-2xl font-black text-pos tabular-nums drop-shadow-[0_0_10px_var(--color-pos)]"
                initial={{ y: 30, opacity: 0, scale: 0.6 }} animate={{ y: -6, opacity: [0, 1, 1, 0], scale: 1.1 }} transition={{ duration: 1.3, delay: 1.0 }}>
                +{fmtInt(burst.seeds)}
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <motion.button type="button" onClick={water} disabled={busy || done} whileTap={done ? undefined : { scale: 0.95, y: 2 }}
        className={cx("inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition-colors disabled:cursor-default",
          done ? "border border-line bg-raised text-muted"
            : "bg-linear-to-b from-game-accent to-game-duel text-on-game-accent shadow-[0_3px_0_color-mix(in_srgb,var(--color-game-accent)_45%,var(--color-sunken)),0_0_18px_-4px_var(--color-game-accent)] hover:brightness-110")}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : done ? <Check className="size-4" aria-hidden /> : <Droplets className="size-4" aria-hidden />}
        {done ? "Đã tưới hôm nay" : `Tưới Cây Hạt Mầm · +${fmtInt(wallet.water_seeds)}`}
      </motion.button>
      <p role="status" className={cx("m-0 min-h-4 text-center text-[11px] leading-tight", error ? "text-neg" : "text-muted")}>
        {error ?? (done ? "Quay lại ngày mai để tưới tiếp." : "Mỗi ngày tưới một lần.")}
      </p>
    </div>
  );
}

/** Cây theo cấp: đất, thân cao dần, tán nhiều dần, quả Hạt Mầm từ cấp 4, vầng sáng ở cấp 5. Màu theo token. */
function TreeArt({ level }: { level: number }) {
  const lv = Math.min(5, Math.max(1, level));
  const trunk = [0, 10, 26, 48, 62, 72][lv];
  const ground = 132;
  const top = ground - trunk;
  const leaf = "var(--color-pos)";
  const leaf2 = "var(--color-pos-hover)";
  const gold = "var(--color-pos)"; // hạt mầm: cùng màu icon Ví Hạt Mầm
  const canopy: [number, number, number][] = lv >= 5
    ? [[100, top - 4, 34], [72, top + 10, 24], [128, top + 10, 24], [86, top - 22, 20], [116, top - 22, 20]]
    : lv === 4 ? [[100, top - 2, 28], [78, top + 10, 18], [122, top + 10, 18]]
      : lv === 3 ? [[100, top - 4, 20]] : [];
  const fruits: [number, number][] = lv >= 5
    ? [[78, top + 6], [100, top - 18], [122, top + 4], [92, top + 12], [112, top - 6], [70, top + 18], [130, top + 18]]
    : lv === 4 ? [[88, top + 4], [110, top - 6], [118, top + 12]] : [];
  return (
    <svg viewBox="0 0 200 150" className="h-full w-full" role="img" aria-label={`Cây Hạt Mầm cấp ${lv}`}>
      {lv >= 5 && <circle cx="100" cy={top} r="60" style={{ fill: gold, fillOpacity: 0.12 }} />}
      <ellipse cx="100" cy={ground + 4} rx="58" ry="9" style={{ fill: "var(--color-event-dim)", fillOpacity: 0.7 }} />
      <ellipse cx="100" cy={ground + 1} rx="46" ry="6" style={{ fill: "var(--color-event-dim)" }} />
      {lv === 1 ? (
        <g>
          <ellipse cx="100" cy={ground - 2} rx="8" ry="5" style={{ fill: gold }} />
          <path d={`M100 ${ground - 6} C100 ${ground - 14} 104 ${ground - 18} 110 ${ground - 20}`} fill="none" style={{ stroke: leaf2 }} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d={`M100 ${ground} C${lv >= 4 ? 96 : 100} ${ground - trunk / 2} 100 ${top + 6} 100 ${top}`} fill="none"
            style={{ stroke: lv >= 3 ? "var(--color-event-dim)" : leaf2 }} strokeWidth={lv >= 4 ? 8 : lv === 3 ? 5 : 3} strokeLinecap="round" />
          {lv === 2 && (
            <>
              <path d={`M100 ${top + 2} C90 ${top} 84 ${top - 10} 86 ${top - 14} C94 ${top - 12} 100 ${top - 6} 100 ${top + 2}`} style={{ fill: leaf }} />
              <path d={`M100 ${top + 2} C110 ${top} 116 ${top - 10} 114 ${top - 14} C106 ${top - 12} 100 ${top - 6} 100 ${top + 2}`} style={{ fill: leaf2 }} />
            </>
          )}
          {canopy.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} style={{ fill: i % 2 ? leaf : leaf2, fillOpacity: i % 2 ? 0.9 : 1 }} />)}
          {fruits.map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="4.5" style={{ fill: gold }} />
              <circle cx={x - 1.4} cy={y - 1.4} r="1.3" style={{ fill: "var(--color-game-xp-glow)" }} />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

/** Xô tưới: vòi bên trái, nghiêng đổ nước rồi biến mất (animation do GoldenTree điều khiển). */
function WateringCan() {
  return (
    <svg viewBox="0 0 56 48" className="h-full w-full" aria-hidden>
      <path d="M44 20 C54 20 54 36 42 36" fill="none" style={{ stroke: "var(--color-game-accent)" }} strokeWidth="3" strokeLinecap="round" />
      <path d="M10 16 L1 7 L5 4 L14 13 Z" style={{ fill: "var(--color-game-accent)" }} />
      <path d="M9 14 H43 L39 44 H13 Z" style={{ fill: "var(--color-raised)", stroke: "var(--color-game-accent)" }} strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="26" cy="14" rx="17" ry="4" style={{ fill: "var(--color-sunken)", stroke: "var(--color-game-accent)" }} strokeWidth="2" />
      <path d="M16 24 H36" style={{ stroke: "var(--color-game-accent)", strokeOpacity: 0.5 }} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
