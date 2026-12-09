"use client";

// Nhiệm vụ hằng ngày (#103, Sảnh Gieo Hạt), kiểu Daily Quests của game: server xét đã làm chưa và chốt thưởng (`/api/games/quests`),
// giao diện chỉ hiển thị.
// - Đầu thẻ: tiêu đề, huy hiệu đếm ngược tới lúc làm mới (00:00 giờ Việt Nam) và thanh hoạt động ngày có mốc 1/3, 2/3 và Rương
//   Quà ở cuối. Thanh chạy lên mỗi lần nhận thưởng (lóe sáng); đủ nhiệm vụ thì rương rung và phát sáng vàng. Rương chỉ báo
//   Đã nhận hết mọi nhiệm vụ thì rương sáng, bấm để mở nhận thêm Hạt Mầm một lần mỗi ngày (server chốt, `chest`).
// - Mỗi thẻ nhiệm vụ: ô thưởng (Reward Slot) có viền theo hạng (Thường, Hiếm, Đặc biệt theo mức thưởng), thanh tiến độ 0/1
//   hoặc 1/1, nút ba trạng thái cùng kích thước: Làm ngay, Nhận +N (3D, thở ánh vàng) và tem ĐÃ NHẬN. Thẻ đã nhận mờ đi và
//   trượt xuống cuối danh sách.
// - Nhận thưởng: hạt lấp lánh bung từ ô thưởng, chữ "+N Hạt Mầm" bay lên, hạt bay về ví ở Hồ sơ (`CoinFlight`).
// `demo`: trang xem thử (/tro-choi/xem-thu-nhiem-vu) không gọi server, trạng thái do trang cha giữ.
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, ChartCandlestick, Clock, FileSearch, Gift, Loader2, Sprout, Target, Waves, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { cx } from "@/components/ui/Card";
import { claimQuest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type Chest, type GameId, type Quest } from "@/lib/games/arcade";
import { clock, useMsToMidnight } from "@/lib/games/dayClock";
import { CoinFlight, type Flight } from "./CoinFlight";

const GAME_ICON: Partial<Record<GameId, LucideIcon>> = { pulse: ChartCandlestick, replay: Waves, redflag: FileSearch };
const GAME_TONE: Partial<Record<GameId, string>> = { pulse: "text-game-pulse", replay: "text-game-replay", redflag: "text-game-redflag" };
// Nhãn trò của từng thẻ nhiệm vụ (tên nhiệm vụ do server trả, giữ nguyên)
const GAME_LABEL: Partial<Record<GameId, string>> = { pulse: "Dự Đoán Phiên Mai", replay: "Bắt Nhịp Sóng Wyckoff", redflag: "Thám Tử Báo Cáo Tài Chính" };

/** Hạng nhiệm vụ theo mức thưởng: Thường (xanh ngọc), Hiếm (vàng kim), Đặc biệt (tím). */
function tierOf(seeds: number) {
  if (seeds >= 30) return { name: "Đặc biệt", text: "text-ceiling", border: "border-ceiling/70", bar: "border-l-ceiling", tag: "bg-ceiling/15 text-ceiling", glow: "var(--color-ceiling)" };
  if (seeds >= 15) return { name: "Hiếm", text: "text-medal-gold", border: "border-medal-gold/70", bar: "border-l-medal-gold", tag: "bg-medal-gold/15 text-medal-gold", glow: "var(--color-medal-gold)" };
  return { name: "Thường", text: "text-pos", border: "border-pos/60", bar: "border-l-pos", tag: "bg-pos/15 text-pos", glow: "var(--color-pos)" };
}

// Hạt lấp lánh bung từ ô thưởng: [dx, dy, màu, cỡ]
const CHEST_ID = "chest"; // cùng mã với CHEST_ID ở wyckoff/arcade.py
const SPARKS: [number, number, string, number][] = [
  [-34, -30, "medal-gold", 5], [0, -42, "pos-hover", 4], [34, -30, "medal-gold", 5], [-44, 2, "pos", 4],
  [44, 2, "pos", 4], [-30, 32, "pos-hover", 3], [30, 32, "medal-gold", 3], [0, 40, "pos", 3],
];

export type QuestsDemo = { onClaim: (id: string) => void };

export function QuestsCard({ quests, chest, onChanged, demo }: { quests: Quest[]; chest: Chest; onChanged: () => void; demo?: QuestsDemo }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [fx, setFx] = useState<{ id: string; key: number; seeds: number } | null>(null);
  // Nhiệm vụ vừa nhận, chờ sảnh tải lại: coi như đã nhận để không bấm lần hai
  const [taken, setTaken] = useState<string[]>([]);
  const left = useMsToMidnight();
  const list = quests.map((q) => (taken.includes(q.id) ? { ...q, claimed: true } : q));
  const total = list.length;
  const claimed = list.filter((q) => q.claimed).length;
  const waiting = list.filter((q) => q.done && !q.claimed).length;
  const chestNow: Chest = { ...chest, claimed: chest.claimed || taken.includes(CHEST_ID), ready: chest.ready && !taken.includes(CHEST_ID) };
  const earned = list.filter((q) => q.claimed).reduce((s, q) => s + q.seeds, 0);
  const landed = useCallback(() => setFlight(null), []);
  // Chưa xong lên trên (đã làm xong, chờ nhận thì trên cùng), đã nhận xuống cuối; cùng nhóm giữ thứ tự của server
  const rank = (q: Quest) => (q.claimed ? 2 : q.done ? 0 : 1);
  const sorted = list.map((q, i) => ({ q, i })).sort((a, b) => rank(a.q) - rank(b.q) || a.i - b.i).map((x) => x.q);

  const claim = async (q: { id: string; seeds: number }, button: HTMLElement) => {
    setBusy(q.id);
    setError(null);
    const from = button.getBoundingClientRect();
    try {
      const r = demo ? null : await claimQuest(q.id);
      setFlight((prev) => ({ key: (prev?.key ?? 0) + 1, from }));
      setFx((prev) => ({ id: q.id, key: (prev?.key ?? 0) + 1, seeds: q.seeds }));
      window.setTimeout(() => setFx(null), 1500);
      // Số dư cập nhật khi hạt vừa tới ví, để mắt thấy hạt "rơi vào" ví; giữ `busy` tới lúc đó để không bấm nhận hai lần
      window.setTimeout(() => {
        if (r) setSeedWallet(r.wallet);
        if (demo) demo.onClaim(q.id); else setTaken((t) => [...t, q.id]);
        onChanged();
        setBusy(null);
      }, 650);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa nhận được thưởng, thử lại sau.");
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="arcade-quests" className="game-card flex h-full flex-col gap-3 rounded-2xl p-4 sm:p-5">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="arcade-quests" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg">
            <Target className="size-4 text-game-accent" aria-hidden />Nhiệm vụ hằng ngày
          </h2>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] whitespace-nowrap text-muted tabular-nums" title="Nhiệm vụ làm mới lúc 00:00 giờ Việt Nam">
            <Clock className="size-3" aria-hidden />Reset: {left == null ? "--:--:--" : clock(left)}
          </span>
        </div>
        <ActivityBar total={total} claimed={claimed} earned={earned} all={list.reduce((s, q) => s + q.seeds, 0)} waiting={waiting}
          chest={chestNow} busy={busy !== null} opening={busy === CHEST_ID} fx={fx?.id === CHEST_ID ? fx : null} onOpen={(el) => claim({ id: CHEST_ID, seeds: chest.seeds }, el)} />
      </header>

      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {sorted.map((q) => {
          const Icon = GAME_ICON[q.game] ?? Gift;
          const ready = q.done && !q.claimed;
          const tier = tierOf(q.seeds);
          const state = q.claimed ? "claimed" : ready ? "ready" : "todo";
          return (
            <motion.li key={q.id} layout="position" transition={{ type: "spring", stiffness: 420, damping: 36 }}
              className={cx("relative flex min-h-[84px] items-center gap-3 rounded-xl border-l-[3px] px-3 py-2.5 transition-[background-color,box-shadow,opacity] duration-300", tier.bar,
                q.claimed ? "bg-sunken/70 opacity-65" : ready ? "game-card-hi ring-1 ring-medal-gold/60" : "game-card-hi")}>
              {/* Ô thưởng kiểu ô vật phẩm: viền theo hạng, ánh kim lướt qua */}
              <span className={cx("relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 bg-linear-to-b from-game-elev-3 to-sunken shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_3px_0_var(--color-sunken)]", tier.border)}
                aria-label={`Thưởng ${fmtInt(q.seeds)} Hạt Mầm`}>
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/25 to-transparent motion-safe:animate-store-sheen" />
                <span className="flex flex-col items-center leading-none">
                  <Sprout className={cx("size-4", tier.text)} aria-hidden />
                  <span className={cx("mt-0.5 font-mono text-[13px] font-black tabular-nums", tier.text)}>+{fmtInt(q.seeds)}</span>
                </span>
              </span>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="m-0 flex items-center gap-1.5">
                  <span className={cx("rounded px-1.5 py-px text-[9px] font-black tracking-wider uppercase", tier.tag)}>{tier.name}</span>
                  <Icon className={cx("size-3.5 shrink-0", GAME_TONE[q.game] ?? "text-muted")} aria-label={GAME_LABEL[q.game] ?? "Nhiệm vụ"} role="img" />
                </p>
                <p className="m-0 text-[13px] leading-snug font-semibold text-fg">{q.title}</p>
                <div className="flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={`Tiến độ: ${q.done ? 1 : 0}/1`}
                    aria-valuemin={0} aria-valuemax={1} aria-valuenow={q.done ? 1 : 0}>
                    <span className={cx("block h-full rounded-full transition-[width] duration-700", q.done ? "w-full bg-linear-to-r from-pos-dim to-pos" : "w-0")} />
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">{q.done ? 1 : 0}/1</span>
                </div>
              </div>

              {/* Ba trạng thái cùng một ô 104x40: đổi trạng thái thì nút cũ thu lại, nút mới nảy vào, không nhảy layout */}
              <span className="relative grid h-10 w-[104px] shrink-0 place-items-center">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={state} className="col-start-1 row-start-1 flex"
                    initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}>
                    {state === "claimed" ? (
                      <span className="inline-flex h-10 w-[104px] items-center justify-center gap-1">
                        <Check className="size-4 text-pos" aria-hidden />
                        <span className="-rotate-6 rounded border-2 border-pos px-1.5 py-0.5 text-[11px] font-black tracking-widest text-pos">ĐÃ NHẬN</span>
                      </span>
                    ) : state === "ready" ? (
                      <button type="button" onClick={(e) => claim(q, e.currentTarget)} disabled={busy !== null}
                        className="relative inline-flex h-10 w-[104px] cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-medal-gold bg-linear-to-b from-medal-gold to-event px-2 text-[13px] font-black text-on-game-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_3px_0_var(--color-event-dim)] motion-safe:animate-quest-claim transition-transform hover:enabled:-translate-y-px active:enabled:translate-y-0.5 active:enabled:shadow-[0_1px_0_var(--color-event-dim)] focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none disabled:cursor-wait">
                        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/50 to-transparent motion-safe:animate-store-sheen" />
                        {busy === q.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Gift className="size-4" aria-hidden />}
                        <span className="tabular-nums">Nhận +{fmtInt(q.seeds)}</span>
                      </button>
                    ) : (
                      <Link href={q.href} className="group relative inline-flex h-10 w-[104px] items-center justify-center gap-1 overflow-hidden rounded-xl border border-pos/50 bg-raised px-3 text-[13px] font-semibold text-fg-2 shadow-[0_0_0_0_transparent] transition-[color,border-color,box-shadow] hover:border-pos hover:text-fg hover:shadow-[0_0_14px_-3px_var(--color-pos)] focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none">
                        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-full -skew-x-12 bg-linear-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-[320%]" />
                        Làm ngay <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
                      </Link>
                    )}
                  </motion.span>
                </AnimatePresence>
              </span>

              {/* Hiệu ứng nhận thưởng: hạt lấp lánh bung từ ô thưởng và chữ thưởng bay lên */}
              <AnimatePresence>
                {fx?.id === q.id && (
                  <motion.div key={fx.key} aria-hidden className="pointer-events-none absolute top-1/2 left-[34px] z-10" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {SPARKS.map(([dx, dy, color, size], i) => (
                      <motion.span key={i} className="absolute rounded-full"
                        style={{ width: size, height: size, left: -size / 2, top: -size / 2, background: `var(--color-${color})`, boxShadow: `0 0 8px var(--color-${color})` }}
                        initial={{ x: 0, y: 0, opacity: 0, scale: 0.3 }} animate={{ x: dx, y: dy, opacity: [0, 1, 0], scale: [0.3, 1.3, 0.5] }}
                        transition={{ duration: 0.8, delay: i * 0.03, ease: "easeOut" }} />
                    ))}
                    <motion.span className="absolute -top-3 left-0 -translate-x-1/2 font-mono text-sm font-black whitespace-nowrap text-medal-gold tabular-nums drop-shadow-[0_0_8px_var(--color-medal-gold)]"
                      initial={{ y: 0, opacity: 0, scale: 0.7 }} animate={{ y: -40, opacity: [0, 1, 1, 0], scale: [0.7, 1.2, 1.1] }} transition={{ duration: 1.3, times: [0, 0.2, 0.7, 1] }}>
                      +{fmtInt(fx.seeds)} Hạt Mầm
                    </motion.span>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          );
        })}
      </ul>
      {error && <p role="status" className="m-0 mt-auto text-xs text-neg">{error}</p>}
      <CoinFlight flight={flight} onDone={landed} />
    </section>
  );
}

/** Thanh hoạt động ngày: nhiệm vụ đã nhận chạy lên (lóe sáng mỗi lần tăng), mốc giữa là vòng số, mốc cuối là Rương Quà. */
function ActivityBar({ total, claimed, earned, all, waiting, chest, busy, opening, fx, onOpen }: {
  total: number; claimed: number; earned: number; all: number; waiting: number;
  chest: Chest; busy: boolean; opening: boolean; fx: { key: number; seeds: number } | null; onOpen: (el: HTMLElement) => void;
}) {
  const pct = total > 0 ? (claimed / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-center gap-2.5">
        <div className="relative h-2.5 flex-1 rounded-full bg-sunken shadow-[inset_0_1px_2px_var(--color-game-shadow)]" role="progressbar" aria-label="Nhiệm vụ đã nhận hôm nay"
          aria-valuemin={0} aria-valuemax={total} aria-valuenow={claimed}>
          <div className="relative h-full overflow-hidden rounded-full bg-linear-to-r from-pos-dim via-pos to-game-xp shadow-[0_0_10px_var(--color-pos)] transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }}>
            <motion.span key={claimed} aria-hidden className="absolute inset-0 bg-white" initial={{ opacity: claimed > 0 ? 0.85 : 0 }} animate={{ opacity: 0 }} transition={{ duration: 0.7 }} />
          </div>
          {/* Mốc giữa: 1/3, 2/3 */}
          {Array.from({ length: Math.max(0, total - 1) }, (_, i) => {
            const reached = claimed >= i + 1;
            return (
              <span key={i} aria-hidden className={cx("absolute top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 font-mono text-[10px] font-black tabular-nums transition-colors duration-500",
                reached ? "border-pos bg-pos-soft text-pos shadow-[0_0_8px_var(--color-pos)]" : "border-line bg-surface text-faint")}
                style={{ left: `${((i + 1) / total) * 100}%` }}>{i + 1}</span>
            );
          })}
        </div>
        {/* Rương Quà ở cuối thanh: nhận hết nhiệm vụ thì rung và phát sáng vàng cam, bấm để mở nhận thêm Hạt Mầm */}
        <span className="relative shrink-0">
          <motion.button type="button" onClick={(e) => onOpen(e.currentTarget)} disabled={!chest.ready || busy}
            aria-label={chest.claimed ? `Rương Quà: đã mở hôm nay (+${fmtInt(chest.seeds)} Hạt Mầm)` : chest.ready ? `Mở Rương Quà nhận +${fmtInt(chest.seeds)} Hạt Mầm` : `Rương Quà: còn ${total - claimed} nhiệm vụ để mở (+${fmtInt(chest.seeds)} Hạt Mầm)`}
            title={chest.claimed ? "Đã mở rương hôm nay" : chest.ready ? `Mở rương: +${fmtInt(chest.seeds)} Hạt Mầm` : `Nhận hết nhiệm vụ để mở rương (+${fmtInt(chest.seeds)} Hạt Mầm)`}
            animate={chest.ready ? { rotate: [0, -12, 12, -9, 9, 0], scale: [1, 1.12, 1] } : { rotate: 0, scale: 1 }}
            transition={chest.ready ? { duration: 0.9, repeat: Infinity, repeatDelay: 1.4 } : { duration: 0.2 }}
            whileTap={chest.ready ? { scale: 0.92 } : undefined}
            className={cx("grid size-9 place-items-center rounded-xl border-2 transition-colors duration-500 focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none disabled:cursor-default",
              chest.ready ? "cursor-pointer border-medal-gold bg-linear-to-b from-medal-gold to-event text-on-game-accent motion-safe:animate-quest-chest"
                : chest.claimed ? "border-medal-gold/60 bg-medal-gold/15 text-medal-gold" : "border-line bg-sunken text-faint")}>
            {opening ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : chest.claimed ? <Check className="size-[18px]" aria-hidden /> : <Gift className="size-[18px]" aria-hidden />}
          </motion.button>
          <AnimatePresence>
            {fx && (
              <motion.span key={fx.key} aria-hidden className="pointer-events-none absolute -top-2 right-0 z-10 font-mono text-sm font-black whitespace-nowrap text-medal-gold tabular-nums drop-shadow-[0_0_8px_var(--color-medal-gold)]"
                initial={{ y: 0, opacity: 0, scale: 0.7 }} animate={{ y: -30, opacity: [0, 1, 1, 0], scale: [0.7, 1.2, 1.1] }} transition={{ duration: 1.3, times: [0, 0.2, 0.7, 1] }}>
                +{fmtInt(fx.seeds)} Hạt Mầm
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </div>
      <p className="m-0 mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
        <span><b className="font-mono text-fg tabular-nums">{claimed}/{total}</b> đã nhận{(waiting > 0 || chest.ready) && <span className="font-semibold text-pos"> · {fmtInt(waiting + (chest.ready ? 1 : 0))} quà chờ nhận</span>}</span>
        <span className="inline-flex items-center gap-1 font-mono tabular-nums"><Sprout className="size-3 text-medal-gold" aria-hidden />{fmtInt(earned)}/{fmtInt(all)}</span>
      </p>
    </div>
  );
}
