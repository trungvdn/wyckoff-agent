"use client";

// Nhiệm vụ Gieo Hạt hôm nay (#103): 3 nhiệm vụ, server xét đã làm chưa; làm xong thì nút Nhận thưởng (viền xanh thở nhẹ,
// bung hạt khi bấm), nhận rồi thì đánh dấu; chưa làm thì link vào trò chơi. Huy hiệu góc phải: "N quà chờ nhận" khi có nhiệm
// vụ xong chưa nhận, ngược lại "X/3 Hoàn thành" (đã nhận). Mỗi nhiệm vụ một biểu tượng theo trò chơi. Đổi trạng thái không đổi
// chiều cao dòng. Số dư trong Hồ sơ nhảy số khi ví đổi (`setSeedWallet`).
import { ArrowRight, Check, ChartCandlestick, FileSearch, Gift, Loader2, Target, Waves, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { claimQuest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type GameId, type Quest } from "@/lib/games/arcade";

const GAME_ICON: Partial<Record<GameId, LucideIcon>> = { pulse: ChartCandlestick, replay: Waves, redflag: FileSearch };
// 14 hạt bung ra theo các hướng đều nhau, đủ xa để thấy nhưng không tràn khỏi dòng
const BURST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 34 + (i % 3) * 12;
  return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r), rot: (i % 2 ? 1 : -1) * (90 + i * 25), tone: i % 3 === 0 ? "bg-medal-gold" : i % 3 === 1 ? "bg-pos" : "bg-pos-hover" };
});

export function QuestsCard({ quests, onChanged }: { quests: Quest[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ id: string; key: number } | null>(null);
  const claimed = quests.filter((q) => q.claimed).length;
  const waiting = quests.filter((q) => q.done && !q.claimed).length;

  const claim = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const r = await claimQuest(id);
      setBurst((prev) => ({ id, key: (prev?.key ?? 0) + 1 }));
      window.setTimeout(() => setBurst(null), 1000);
      setSeedWallet(r.wallet);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa nhận được thưởng, thử lại sau.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="arcade-quests" className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 id="arcade-quests" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg">
          <Target className="size-4 text-game-accent" aria-hidden />Nhiệm vụ Gieo Hạt hôm nay
        </h2>
        {waiting > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-pos px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-on-pos motion-safe:animate-quest-glow"><Gift className="size-3" aria-hidden />{fmtInt(waiting)} quà chờ nhận</span>
        ) : (
          <span className="shrink-0 rounded-full bg-raised px-2.5 py-0.5 font-mono text-xs whitespace-nowrap text-muted tabular-nums">{claimed}/{quests.length} Hoàn thành</span>
        )}
      </header>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {quests.map((q) => {
          const Icon = GAME_ICON[q.game] ?? Gift;
          const ready = q.done && !q.claimed;
          return (
            <li key={q.id} className={cx("relative flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
              q.claimed ? "border-line bg-sunken/60" : ready ? "border-pos/60 bg-pos/5 motion-safe:animate-quest-glow" : "border-line bg-raised")}>
              <span className={cx("grid size-9 shrink-0 place-items-center rounded-full",
                q.claimed ? "bg-pos-soft text-pos" : ready ? "bg-pos/15 text-pos" : "bg-sunken text-muted")}>
                {q.claimed ? <Check className="size-4" aria-hidden /> : <Icon className="size-4.5" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cx("m-0 text-[13px] leading-snug font-semibold", q.claimed ? "text-muted line-through decoration-1" : "text-fg")}>{q.title}</p>
                <p className="m-0 font-mono text-xs text-medal-gold tabular-nums">+{fmtInt(q.seeds)} Hạt Mầm</p>
              </div>
              {q.claimed ? (
                <span className="shrink-0 text-xs font-semibold text-pos">Đã nhận</span>
              ) : ready ? (
                <Button onClick={() => claim(q.id)} disabled={busy !== null} className="inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-[13px]">
                  {busy === q.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Gift className="size-3.5" aria-hidden />}Nhận thưởng
                </Button>
              ) : (
                <Link href={q.href} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-line px-3 text-[13px] font-semibold text-fg-2 hover:border-line-strong hover:text-fg">
                  Làm ngay <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              )}
              {/* Hạt bung ra từ vị trí nút khi vừa nhận: chỉ trang trí */}
              {burst?.id === q.id && (
                <span key={burst.key} aria-hidden className="pointer-events-none absolute top-1/2 right-14">
                  {BURST.map((p, i) => (
                    <span key={i} className={cx("absolute size-1.5 rounded-sm motion-safe:animate-seed-burst", p.tone)}
                      style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--rot": `${p.rot}deg` } as React.CSSProperties} />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className={cx("m-0 min-h-4 text-xs", error ? "text-neg" : "text-muted")}>
        {error ?? "Nhiệm vụ làm mới lúc 00:00 mỗi ngày (giờ Việt Nam)."}
      </p>
    </section>
  );
}
