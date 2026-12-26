"use client";

// Mặt la bàn sơn mài (#103): trống đồng và kim ở giữa, sáu đĩa nhóm tài sản quanh vành. Chạm đĩa hoặc nút + để đặt xu, − để lấy lại;
// chốt xong kim quay về nhóm mạnh nhất, xu chảy từ hai nhóm yếu nhất sang hai nhóm mạnh nhất. Vị trí tính bằng % khung (container
// query) nên không cần đo khi vẽ; chỉ góc kim và đường xu chảy mới đo khung.
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct, fmtPctInt } from "@/lib/format";
import { CAP, COINS, GROUPS, freeCoins, type Coins, type CompassRound, type GroupId } from "@/lib/games/compass";
import { DISC } from "./art";
import { calm } from "./styles";

export type BoardMode = "demo" | "place" | "spin" | "done";

/** Tâm từng đĩa theo % khung: khung rộng và khung hẹp (điện thoại) */
const WIDE = [[75.5, 20], [85.5, 50.5], [75.5, 81], [24.5, 81], [14.5, 50.5], [24.5, 20]];
const NARROW = [[81.5, 17.5], [81.5, 50], [81.5, 82.5], [18.5, 82.5], [18.5, 50], [18.5, 17.5]];
const NARROW_BELOW = 500;

const at = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`;
/** Vòng tam giác của mặt trống đồng: n cánh từ bán kính a tới b */
const teeth = (n: number, a: number, b: number, wide: number) => Array.from({ length: n }, (_, k) => {
  const t = (k / n) * 2 * Math.PI, d = (wide * Math.PI) / n;
  return `M${at(a, t - d)}L${at(b, t)}L${at(a, t + d)}z`;
}).join("");
const RIM = teeth(36, 98, 86, 0.85), STAR = teeth(12, 30, 65, 0.8);

export function Compass({ mode, coins, aim, result, onPut, className }: {
  mode: BoardMode; coins: Coins;
  /** Nhóm kim đang chỉ (nhóm mạnh nhất của pha vừa chốt), null là chưa có pha nào */
  aim: GroupId | null;
  /** Kết quả pha vừa chốt, có từ lúc kim quay */
  result: CompassRound | null;
  onPut?: (id: GroupId, step: 1 | -1) => void;
  className?: string;
}) {
  const board = useRef<HTMLElement>(null);
  const needle = useRef<SVGGElement>(null);
  const turn = useRef(0);
  const left = freeCoins(coins), done = mode === "done";
  const live = useRef(result);
  useEffect(() => {
    live.current = result;
  });

  // Kim chỉ về nhóm `aim`: lúc chốt thì quay thêm hai vòng, đổi cỡ khung thì chỉnh lại góc
  useEffect(() => {
    const el = board.current, arm = needle.current;
    if (!el || !arm || !aim) return;
    const point = (spin: boolean) => {
      const w = el.clientWidth, h = el.clientHeight, [x, y] = (w < NARROW_BELOW ? NARROW : WIDE)[GROUPS.findIndex((g) => g.id === aim)];
      const goal = (Math.atan2((x - 50) * w, (50 - y) * h) * 180) / Math.PI;
      turn.current += (spin ? 720 : 0) + ((((goal - turn.current) % 360) + 540) % 360) - 180;
      arm.style.transform = `rotate(${turn.current}deg)`;
    };
    const spin = mode === "spin";
    point(spin);
    if (spin && live.current) pour(el, live.current);
    const watch = new ResizeObserver(() => point(false));
    watch.observe(el);
    return () => watch.disconnect();
  }, [aim, mode]);

  return (
    <section ref={board} aria-label="Mặt la bàn"
      className={cx("relative overflow-hidden bg-compass-lac text-compass-cream [container-type:size]", mode !== "demo" && "rounded-2xl shadow-[0_18px_40px_-22px_var(--color-game-shadow)]", className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
        {[1, 0.8, 0.6, 0.42].map((k, i) => <ellipse key={k} cx="50" cy="50" rx={60 * k} ry={64 * k} fill={`var(--color-compass-lac${i % 2 ? "" : "-2"})`} />)}
        <Spokes spots={NARROW} width={14} className="@min-[500px]:hidden" />
        <Spokes spots={WIDE} width={22} className="hidden @min-[500px]:block" />
      </svg>
      <svg viewBox="-124 -124 248 248" aria-hidden className="absolute top-1/2 left-1/2 size-[min(38.4cqw,150px)] -translate-1/2 overflow-visible @min-[500px]:size-[53.3cqmin]">
        <circle r="107" fill="var(--color-compass-ink)" /><circle r="104" fill="none" stroke="var(--color-compass-gold)" strokeWidth="2.4" /><circle r="100" fill="var(--color-compass-lac-3)" />
        <path d={RIM} fill="var(--color-compass-gold-2)" />
        <circle r="82" fill="none" stroke="var(--color-compass-gold-2)" strokeWidth="1.2" /><circle r="69" fill="none" stroke="var(--color-compass-gold-2)" strokeWidth="1.2" />
        <circle r="75.5" fill="none" stroke="var(--color-compass-gold)" strokeWidth="3.4" strokeDasharray="0 9.5" strokeLinecap="round" />
        <path d={STAR} fill="var(--color-compass-gold-2)" />
        <g ref={needle} className="transition-transform duration-[1500ms] ease-[cubic-bezier(.16,.9,.24,1)] motion-reduce:transition-none">
          <path d="M0-124l15 124h-30z" fill="var(--color-art-red-57)" /><path d="M0-124l15 124h-15z" fill="var(--color-art-red-32)" />
          <path d="M0 99l15-99h-30z" fill="var(--color-compass-cream)" /><path d="M0 99l15-99h-15z" fill="var(--color-art-wood-70)" />
        </g>
      </svg>
      <p role={mode === "place" ? "status" : undefined}
        className="absolute top-1/2 left-1/2 m-0 grid size-[62px] -translate-1/2 place-content-center rounded-full bg-compass-gold text-center leading-[1.05] text-compass-ink shadow-[0_0_0_4px_var(--color-compass-ink),0_0_0_6px_var(--color-compass-gold-2)] @min-[500px]:size-[84px]">
        <b className="text-[23px] tabular-nums @min-[500px]:text-[30px]">{mode === "place" && !left ? "Đủ" : fmtInt(mode === "place" ? left : COINS)}</b>
        <span className="text-[13px] font-semibold">{mode !== "place" || left === COINS ? "đồng xu" : left ? "xu còn" : `${COINS} xu`}</span>
      </p>
      {GROUPS.map((g, i) => {
        const n = coins[g.id], ret = result?.returns[g.id] ?? 0;
        const lead = done && !!result?.top.includes(g.id), dim = done && !!result?.deep.includes(g.id);
        return (
          <div key={g.id} style={{ "--x": `${WIDE[i][0]}%`, "--y": `${WIDE[i][1]}%`, "--nx": `${NARROW[i][0]}%`, "--ny": `${NARROW[i][1]}%` } as React.CSSProperties}
            className="absolute top-(--ny) left-(--nx) grid w-[122px] -translate-1/2 justify-items-center gap-px text-center @min-[500px]:top-(--y) @min-[500px]:left-(--x) @min-[500px]:w-[156px] @min-[500px]:gap-[3px]">
            {mode === "demo" ? <span className={DISC_BOX}><Disc id={g.id} /><Pile n={n} /></span> : (
              <button type="button" disabled={mode !== "place"} title={g.full} onClick={() => onPut?.(g.id, 1)} aria-label={`Đặt thêm một xu vào ${g.full}, đang có ${n} xu`}
                className={cx(DISC_BOX, "cursor-pointer border-0 bg-transparent p-0 transition-transform focus-visible:outline-2 focus-visible:outline-offset-[7px] focus-visible:outline-compass-cream enabled:hover:-translate-y-[3px] enabled:active:translate-y-px disabled:cursor-default")}>
                <Disc id={g.id} lead={lead} dim={dim} />
                {mode === "place" && <kbd aria-hidden className="absolute top-0.5 -left-1 hidden size-6 rounded-full bg-compass-ink font-sans text-[13px] leading-6 font-semibold text-compass-gold tabular-nums shadow-[0_0_0_1px_var(--color-compass-gold-2)] @min-[500px]:block">{i + 1}</kbd>}
                <Pile n={n} />
              </button>
            )}
            <b className="text-sm leading-tight whitespace-nowrap @min-[500px]:text-base">{g.name}</b>
            {mode === "place" && (
              <div className="grid h-11 grid-cols-[40px_42px_40px] items-center @min-[500px]:grid-cols-[44px_52px_44px]">
                <Step sign="−" label={`Lấy lại một xu từ ${g.name}`} disabled={!n} onClick={() => onPut?.(g.id, -1)} />
                <span className="text-[17px] font-bold tabular-nums @min-[500px]:text-[19px]">{fmtPctInt(n * COINS)}</span>
                <Step sign="+" label={`Thêm một xu vào ${g.name}`} disabled={!left || n >= CAP} onClick={() => onPut?.(g.id, 1)} />
              </div>
            )}
            {(mode === "spin" || done) && (
              <p className="m-0 grid h-11 content-center leading-[1.1]">
                <b className={cx("text-xl tabular-nums @min-[500px]:text-2xl", done && (ret > 0 ? "text-compass-up" : ret < 0 ? "text-compass-down" : "text-compass-gold"))}>{done ? fmtPct(ret) : "…"}</b>
                <span className="text-[13px] text-compass-soft tabular-nums">{n ? `bạn đặt ${fmtInt(n)} xu` : "bạn không đặt"}</span>
              </p>
            )}
          </div>
        );
      })}
      {mode !== "demo" && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_0_1px_var(--color-compass-gold-2),inset_0_0_0_7px_var(--color-compass-ink),inset_0_0_0_8px_var(--color-compass-gold-2)]" />}
    </section>
  );
}

/** Đĩa to khi la bàn đủ cả rộng lẫn cao, thấp hơn thì thu nhỏ để hàng nút không chạm đĩa bên dưới */
const DISC_BOX = "relative mb-[5px] block size-[68px] rounded-full @min-[500px]:size-[78px] [@container_(min-width:600px)_and_(min-height:600px)]:mb-1.5 [@container_(min-width:600px)_and_(min-height:600px)]:size-[104px]";

function Spokes({ spots, width, className }: { spots: number[][]; width: number; className: string }) {
  const d = spots.map(([x, y]) => `M50 50L${x} ${y}`).join("");
  return (
    <g className={className} fill="none">
      <path d={d} vectorEffect="non-scaling-stroke" stroke="var(--color-compass-ink)" strokeWidth={width} />
      <path d={d} vectorEffect="non-scaling-stroke" stroke="var(--color-compass-gold-2)" strokeWidth="1.5" strokeDasharray="2 8" strokeLinecap="round" />
    </g>
  );
}

/** Tranh tròn của một nhóm; `lead`: nhóm tiền chảy về, `dim`: nhóm lỗ sâu */
export function Disc({ id, lead = false, dim = false, className }: { id: GroupId; lead?: boolean; dim?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden dangerouslySetInnerHTML={{ __html: DISC[id] }}
      className={cx("block size-full rounded-full", dim && "brightness-[.72] saturate-[.45]", className ?? (lead
        ? "shadow-[0_0_0_3px_var(--color-compass-ink),0_0_0_8px_var(--color-compass-gold),0_0_34px_8px_color-mix(in_srgb,var(--color-compass-gold)_55%,transparent)]"
        : "shadow-[0_0_0_3px_var(--color-compass-ink),0_0_0_5px_var(--color-compass-gold-2),0_10px_18px_-4px_var(--color-game-shadow)]"))} />
  );
}

/** Chồng xu ở mép đĩa; xu vừa đặt rơi xuống (đồng xu mới gắn vào DOM thì chạy hiệu ứng) */
function Pile({ n }: { n: number }) {
  if (!n) return null;
  return (
    <svg viewBox="0 0 46 64" aria-hidden className="pointer-events-none absolute -right-5 -bottom-0.5 h-[53px] w-[38px] overflow-visible @min-[500px]:-right-[22px] @min-[500px]:h-16 @min-[500px]:w-[46px]">
      {Array.from({ length: n }, (_, k) => (
        <g key={k} className="motion-safe:animate-compass-drop">
          <path d={`M3 ${48 - k * 9}v7a20 8 0 0 0 40 0v-7z`} fill="var(--color-art-wood-35)" />
          <ellipse cx="23" cy={48 - k * 9} rx="20" ry="8" fill="var(--color-art-gold-70)" />
          <ellipse cx="23" cy={48 - k * 9} rx="12" ry="4.5" fill="none" stroke="var(--color-art-wood-44)" strokeWidth="1.8" />
        </g>
      ))}
    </svg>
  );
}

function Step({ sign, label, disabled, onClick }: { sign: string; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      className="group/step grid h-11 w-full cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-compass-cream focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-compass-cream disabled:cursor-default disabled:opacity-35">
      <span aria-hidden className="block size-8 rounded-full bg-compass-lac-3 text-xl leading-[30px] font-semibold shadow-[inset_0_0_0_1px_var(--color-compass-gold-2)] group-enabled/step:group-hover/step:bg-compass-gold group-enabled/step:group-hover/step:text-compass-ink">{sign}</span>
    </button>
  );
}

/** Xu chảy từ hai nhóm yếu nhất qua giữa la bàn tới hai nhóm mạnh nhất, chưa tới 2 giây rồi tự gỡ. */
function pour(board: HTMLElement, r: CompassRound) {
  if (calm() || !CSS.supports("offset-path", 'path("M0 0L1 1")')) return;
  const w = board.clientWidth, h = board.clientHeight, spots = w < NARROW_BELOW ? NARROW : WIDE;
  const spot = (id: GroupId) => { const [x, y] = spots[GROUPS.findIndex((g) => g.id === id)]; return `${(x * w) / 100} ${(y * h) / 100}`; };
  for (let k = 0; k < 16; k += 1) {
    const coin = document.createElement("span");
    coin.className = "pointer-events-none absolute top-0 left-0 size-[15px] rounded-full bg-compass-gold shadow-[inset_0_0_0_2px_var(--color-compass-gold-2)]";
    coin.style.offsetPath = `path("M${spot(r.bottom[k % 2])}Q${w / 2 + ((k % 5) - 2) * 26} ${h / 2 + ((k % 4) - 1.5) * 26} ${spot(r.top[k % 3 ? 0 : 1])}")`;
    coin.style.offsetRotate = "0deg";
    board.append(coin);
    coin.animate([{ offsetDistance: "0%", opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { offsetDistance: "100%", opacity: 0 }],
      { duration: 850, delay: k * 55, easing: "ease-in-out", fill: "both" }).onfinish = () => coin.remove();
  }
}
