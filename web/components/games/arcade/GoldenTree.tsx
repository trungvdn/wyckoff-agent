"use client";

// Cây Hạt Mầm (#103, Hồ sơ ở Sảnh chơi): thẻ mini-game ở cột phải. Sân khấu và hiệu ứng ở `TreeStage`; ở đây là tiêu đề, thanh
// tiến trình nhỏ tới giai đoạn kế tiếp của cây (cùng số liệu cấp bậc server tính), nút Tưới và trạng thái đã tưới.
// Nút Tưới gọi `POST /api/games/water` (một lần mỗi ngày giờ Việt Nam, +`water_seeds` Hạt Mầm do server cộng): xô nghiêng, giọt
// rơi, cây nảy rồi ví và thanh kinh nghiệm cập nhật qua `setSeedWallet`. Đã tưới thì nút thành huy hiệu có đồng hồ đếm ngược
// tới 00:00 và vòng tiến trình "cây hấp thụ nước". Xem thử hiệu ứng không cần server: truyền `demo` (trang /tro-choi/xem-thu-cay).
import { motion, useAnimationControls } from "framer-motion";
import { Check, Droplets, Sprout } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { waterTree } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type SeedWallet } from "@/lib/games/arcade";
import { DAY_MS, clock, useMsToMidnight } from "@/lib/games/dayClock";
import { TreeStage, type Burst } from "./TreeStage";

/** Chế độ xem thử: trạng thái đã tưới do trang cha giữ, bấm Tưới không gọi server. */
export type WaterDemo = { done: boolean; setDone: (done: boolean) => void };

export function GoldenTree({ wallet, demo }: { wallet: SeedWallet; demo?: WaterDemo }) {
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const tree = useAnimationControls();
  const done = demo ? demo.done : wallet.watered_today;
  const left = useMsToMidnight(done);
  const top = !wallet.next_title;
  const growth = top ? 100 : Math.round(wallet.progress_pct);

  const water = async () => {
    if (busy || playing || done) return;
    setBusy(true);
    setError(null);
    // Chạy hiệu ứng ngay khi bấm (không chờ server); lệnh gọi server chạy song song và đã xong
    // trước lúc giọt nước chạm đất (~1,1 giây) trong điều kiện bình thường.
    const req = demo ? Promise.resolve({ seeds: wallet.water_seeds, wallet: null }) : waterTree();
    req.catch(() => undefined); // tránh cảnh báo promise chưa xử lý nếu lỗi trước lúc chờ
    setPlaying(true);
    setBurst((b) => ({ key: (b?.key ?? 0) + 1, seeds: wallet.water_seeds }));
    // Cây nảy lên lúc giọt nước chạm đất
    void tree.start({ scale: [1, 0.92, 1.08, 0.98, 1], transition: { duration: 0.7, delay: 1.0 } });
    window.setTimeout(async () => {
      try {
        const r = await req;
        // Ví, thanh kinh nghiệm và trạng thái đã tưới đổi lúc giọt nước chạm đất
        if (r.wallet) setSeedWallet(r.wallet); else demo?.setDone(true);
        window.setTimeout(() => { setBurst(null); setPlaying(false); setBusy(false); }, 1700);
      } catch (e) {
        setBurst(null); setPlaying(false); setBusy(false);
        setError(e instanceof Error ? e.message : "Chưa tưới được, thử lại sau.");
      }
    }, 1100);
  };

  const dayPct = left == null ? 0 : Math.round((1 - left / DAY_MS) * 100);
  return (
    <div className="relative flex h-full flex-col gap-2 rounded-2xl border border-pos/25 bg-linear-to-b from-pos/10 via-sunken/60 to-sunken p-3 shadow-[inset_0_1px_0_var(--color-game-rim-hi)]">
      {/* Tiêu đề và thanh tiến trình nhỏ tới giai đoạn kế tiếp */}
      <div>
        <p className="m-0 inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-pos uppercase">
          <Sprout className="size-4 drop-shadow-[0_0_6px_var(--color-pos)]" aria-hidden />Cây Hạt Mầm
          <span className="ml-auto rounded-full border border-pos/40 bg-pos-soft px-1.5 py-px font-mono text-[10px] tracking-normal text-pos tabular-nums">Cấp {wallet.level}</span>
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-sunken shadow-[inset_0_1px_1px_var(--color-game-shadow)]"
            role="progressbar" aria-label="Cây sắp lớn lên giai đoạn kế tiếp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={growth}>
            <div className="h-full rounded-full bg-linear-to-r from-pos-dim via-pos to-game-xp transition-[width] duration-700 ease-out" style={{ width: `${Math.max(growth, 4)}%` }} />
          </div>
          <span className="font-mono text-[10px] font-bold text-muted tabular-nums">{top ? "Tối đa" : `${growth}%`}</span>
        </div>
      </div>

      <TreeStage level={wallet.level} burst={burst} controls={tree} />

      {/* Vùng hành động cao cố định: nút Tưới và huy hiệu đã tưới cùng chiều cao nên không giật layout */}
      <div className="h-12">
        {done && !playing ? (
          <div className="flex h-full items-center gap-2 rounded-xl border border-pos/30 bg-pos-soft/60 px-2.5" role="status">
            <span className="relative grid size-9 shrink-0 place-items-center">
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="18" cy="18" r="15" fill="none" style={{ stroke: "var(--color-line)" }} strokeWidth="3" />
                <circle cx="18" cy="18" r="15" fill="none" style={{ stroke: "var(--color-pos)", transition: "stroke-dashoffset 1s linear" }} strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={94.25} strokeDashoffset={94.25 * (1 - dayPct / 100)} />
              </svg>
              <Check className="size-4 text-pos" aria-hidden />
            </span>
            <span className="min-w-0 leading-tight">
              <b className="block text-[13px] whitespace-nowrap text-fg">Đã uống đủ nước</b>
              <span className="block text-[11px] whitespace-nowrap text-muted">Tưới tiếp sau <span className="font-mono font-bold text-pos tabular-nums">{left == null ? "--:--:--" : clock(left)}</span></span>
            </span>
          </div>
        ) : (
          <motion.button type="button" onClick={water} disabled={busy || playing} whileTap={{ scale: 0.97, y: 3 }}
            className="relative isolate flex h-full w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-2xl border border-game-accent/70 bg-linear-to-b from-game-accent to-game-duel px-3 text-sm font-black tracking-wide text-on-game-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_5px_0_color-mix(in_srgb,var(--color-game-duel)_55%,var(--color-bg)),0_8px_18px_-4px_var(--color-game-accent)] transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none disabled:cursor-default disabled:brightness-90">
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-white/45 to-transparent motion-safe:animate-game-shimmer" />
            <motion.span aria-hidden animate={{ rotate: [-14, 10, -14], y: [0, -2, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}><Droplets className="size-5 drop-shadow-[0_1px_0_rgb(255_255_255/0.5)]" /></motion.span>
            <span className="flex flex-col items-start leading-tight">
              <span>Tưới nước</span>
              <span className="font-mono text-[11px] font-bold tabular-nums opacity-80">+{fmtInt(wallet.water_seeds)} Hạt Mầm</span>
            </span>
          </motion.button>
        )}
      </div>
      {/* Đã tưới và không lỗi thì bỏ dòng ghi chú để thẻ không chừa khoảng trống ở đáy; sân khấu cây (flex-1) hấp thụ chênh lệch chiều cao */}
      {(error || !done) && (
        <p role="status" className={cx("m-0 text-center text-[11px] leading-tight", error ? "text-neg" : "text-muted")}>
          {error ?? "Mỗi ngày tưới một lần."}
        </p>
      )}
    </div>
  );
}
