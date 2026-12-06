"use client";

// Nhiệm vụ Gieo Hạt hôm nay (#103): 3 nhiệm vụ, server xét đã làm chưa; làm xong thì nút Nhận thưởng, nhận rồi thì
// đánh dấu; chưa làm thì link vào trò chơi. Đổi trạng thái không đổi chiều cao dòng.
import { ArrowRight, Check, Gift, Loader2, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { claimQuest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type Quest } from "@/lib/games/arcade";

export function QuestsCard({ quests, onChanged }: { quests: Quest[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = quests.filter((q) => q.claimed).length;

  const claim = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const r = await claimQuest(id);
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
        <span className="rounded-full bg-raised px-2 py-0.5 font-mono text-xs text-muted tabular-nums">{done}/{quests.length}</span>
      </header>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {quests.map((q) => (
          <li key={q.id} className={cx("flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2.5",
            q.claimed ? "border-line bg-sunken/60" : q.done ? "border-pos/50 bg-pos/5" : "border-line bg-raised")}>
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-full",
              q.claimed ? "bg-pos-soft text-pos" : q.done ? "bg-pos/15 text-pos" : "bg-sunken text-muted")}>
              {q.claimed ? <Check className="size-4" aria-hidden /> : <Gift className="size-4" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cx("m-0 text-[13px] leading-snug font-semibold", q.claimed ? "text-muted line-through decoration-1" : "text-fg")}>{q.title}</p>
              <p className="m-0 font-mono text-xs text-medal-gold tabular-nums">+{fmtInt(q.seeds)} Hạt Mầm</p>
            </div>
            {q.claimed ? (
              <span className="shrink-0 text-xs font-semibold text-pos">Đã nhận</span>
            ) : q.done ? (
              <Button onClick={() => claim(q.id)} disabled={busy !== null} className="inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-[13px]">
                {busy === q.id && <Loader2 className="size-3.5 animate-spin" aria-hidden />}Nhận thưởng
              </Button>
            ) : (
              <Link href={q.href} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-line px-3 text-[13px] font-semibold text-fg-2 hover:border-line-strong hover:text-fg">
                Làm ngay <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p role="status" className={cx("m-0 min-h-4 text-xs", error ? "text-neg" : "text-muted")}>
        {error ?? "Nhiệm vụ làm mới lúc 00:00 mỗi ngày (giờ Việt Nam)."}
      </p>
    </section>
  );
}
