"use client";

// Nhiệm vụ Gieo Hạt hôm nay (#103): 3 thẻ nhiệm vụ, server xét đã làm chưa. Mỗi thẻ có biểu tượng theo trò chơi, thanh
// tiến độ (0/1 hoặc 1/1: server chỉ trả đã làm hay chưa), thưởng Hạt Mầm và một nút cố định chiều cao: chưa làm thì
// "Làm ngay" (link vào trò), làm xong thì "Nhận thưởng" phát sáng, bấm thì hạt bay về ô ví ở Hồ sơ (`CoinFlight`), nhận
// rồi thì dấu Đã nhận. Huy hiệu góc phải: "N quà chờ nhận" hoặc "X/3 Hoàn thành". Số dư trong Hồ sơ nhảy số khi ví đổi.
import { ArrowRight, Check, ChartCandlestick, FileSearch, Gift, Loader2, Sprout, Target, Waves, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useCallback, useState } from "react";
import { cx } from "@/components/ui/Card";
import { claimQuest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type GameId, type Quest } from "@/lib/games/arcade";
import { CoinFlight, type Flight } from "./CoinFlight";

const GAME_ICON: Partial<Record<GameId, LucideIcon>> = { pulse: ChartCandlestick, replay: Waves, redflag: FileSearch };
const GAME_TONE: Partial<Record<GameId, string>> = { pulse: "text-game-pulse", replay: "text-game-replay", redflag: "text-game-redflag" };
// Nhãn trò của từng thẻ nhiệm vụ (tên nhiệm vụ do server trả, giữ nguyên)
const GAME_LABEL: Partial<Record<GameId, string>> = { pulse: "Dự Đoán Phiên Mai", replay: "Bắt Nhịp Sóng Wyckoff", redflag: "Thám Tử Báo Cáo Tài Chính" };

export function QuestsCard({ quests, onChanged }: { quests: Quest[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  // Nhiệm vụ vừa nhận, chờ sảnh tải lại: coi như đã nhận để không bấm lần hai
  const [taken, setTaken] = useState<string[]>([]);
  const list = quests.map((q) => (taken.includes(q.id) ? { ...q, claimed: true } : q));
  const claimed = list.filter((q) => q.claimed).length;
  const waiting = list.filter((q) => q.done && !q.claimed).length;
  const landed = useCallback(() => setFlight(null), []);

  const claim = async (id: string, button: HTMLElement) => {
    setBusy(id);
    setError(null);
    const from = button.getBoundingClientRect();
    try {
      const r = await claimQuest(id);
      setFlight((prev) => ({ key: (prev?.key ?? 0) + 1, from }));
      // Số dư cập nhật khi hạt vừa tới ví, để mắt thấy hạt "rơi vào" ví
      // giữ `busy` tới lúc đó để không bấm nhận hai lần
      window.setTimeout(() => {
        setSeedWallet(r.wallet);
        setTaken((t) => [...t, id]);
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
      <header className="flex items-center justify-between gap-2">
        <h2 id="arcade-quests" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg">
          <Target className="size-4 text-game-accent" aria-hidden />Nhiệm vụ hằng ngày
        </h2>
        {waiting > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-pos px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-on-pos motion-safe:animate-quest-glow"><Gift className="size-3" aria-hidden />{fmtInt(waiting)} quà chờ nhận</span>
        ) : (
          <span className="shrink-0 rounded-full bg-raised px-2.5 py-0.5 font-mono text-xs whitespace-nowrap text-muted tabular-nums">{claimed}/{quests.length} Hoàn thành</span>
        )}
      </header>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {list.map((q) => {
          const Icon = GAME_ICON[q.game] ?? Gift;
          const ready = q.done && !q.claimed;
          return (
            <li key={q.id} className={cx("relative flex min-h-[76px] items-center gap-3 rounded-xl px-3 py-2.5 transition-[background-color,box-shadow,opacity] duration-200",
              q.claimed ? "bg-sunken/70 opacity-80" : ready ? "game-card-hi ring-1 ring-pos/60 motion-safe:animate-quest-glow" : "game-card-hi")}>
              <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl border",
                q.claimed ? "border-pos/40 bg-pos-soft text-pos" : ready ? "border-pos/50 bg-pos/15 text-pos" : cx("border-line bg-sunken", GAME_TONE[q.game] ?? "text-muted"))}>
                {q.claimed ? <Check className="size-5" aria-hidden /> : <Icon className="size-5" aria-hidden />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className={cx("m-0 text-[10px] font-bold tracking-widest uppercase", GAME_TONE[q.game] ?? "text-muted")}>{GAME_LABEL[q.game] ?? "Nhiệm vụ"}</p>
                <p className={cx("m-0 text-[13px] leading-snug font-semibold", q.claimed ? "text-muted line-through decoration-1" : "text-fg")}>{q.title}</p>
                <div className="flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={`Tiến độ: ${q.done ? 1 : 0}/1`}
                    aria-valuemin={0} aria-valuemax={1} aria-valuenow={q.done ? 1 : 0}>
                    <span className={cx("block h-full rounded-full transition-[width] duration-700", q.done ? "w-full bg-linear-to-r from-pos-dim to-pos" : "w-0")} />
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">{q.done ? 1 : 0}/1</span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-xs font-semibold text-medal-gold tabular-nums"><Sprout className="size-3" aria-hidden />+{fmtInt(q.seeds)}</span>
                </div>
              </div>
              {/* Ba trạng thái cùng một ô 118x40: đổi trạng thái thì nút cũ thu lại, nút mới nảy vào, không nhảy layout */}
              <span className="relative grid h-10 w-[118px] shrink-0 place-items-center">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={q.claimed ? "claimed" : ready ? "ready" : "todo"} className="col-start-1 row-start-1 flex"
                    initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}>
              {q.claimed ? (
                <span className="inline-flex h-10 w-[118px] shrink-0 items-center justify-center gap-1 text-xs font-semibold text-pos"><Check className="size-3.5" aria-hidden />Đã nhận</span>
              ) : ready ? (
                <button type="button" onClick={(e) => claim(q.id, e.currentTarget)} disabled={busy !== null}
                  className="relative inline-flex h-10 w-[118px] shrink-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-pos px-3 text-[13px] font-bold text-on-pos shadow-[0_0_18px_-2px_var(--color-pos),0_3px_0_var(--color-pos-dim)] transition-transform hover:enabled:-translate-y-px active:enabled:translate-y-0.5 active:enabled:shadow-[0_0_12px_-2px_var(--color-pos),0_1px_0_var(--color-pos-dim)] disabled:cursor-wait">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/40 to-transparent motion-safe:animate-store-sheen" />
                  {busy === q.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Gift className="size-3.5" aria-hidden />}Nhận thưởng
                </button>
              ) : (
                <Link href={q.href} className="inline-flex h-10 w-[118px] shrink-0 items-center justify-center gap-1 rounded-lg border border-line-strong bg-raised px-3 text-[13px] font-semibold text-fg-2 transition-colors hover:border-pos hover:text-fg">
                  Làm ngay <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              )}
                  </motion.span>
                </AnimatePresence>
              </span>
            </li>
          );
        })}
      </ul>
      <p role="status" className={cx("m-0 mt-auto min-h-4 text-xs", error ? "text-neg" : "text-muted")}>
        {error ?? "Nhiệm vụ làm mới lúc 00:00 mỗi ngày (giờ Việt Nam)."}
      </p>
      <CoinFlight flight={flight} onDone={landed} />
    </section>
  );
}
