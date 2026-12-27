"use client";

// Việc hôm nay (#103, Sảnh Gieo Hạt): nhiệm vụ hằng ngày và Rương Quà trên một hàng. Server xét đã làm chưa và chốt thưởng
// (`/api/games/quests/{mã}/claim`, rương là mã `chest`), giao diện chỉ hiển thị. Nhận thưởng: hạt bay về ví ở hàng tab (`CoinFlight`), số dư và
// ruộng cập nhật lúc hạt tới. Mỗi ô có chỗ cố định cho thưởng và nút nên đổi trạng thái không đẩy layout.
import { ArrowRight, Check, Gift } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { claimQuest } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type Chest, type GameId, type Quest } from "@/lib/games/arcade";
import { clock, useMsToMidnight } from "@/lib/games/dayClock";
import { GameCover } from "./art/GameCover";
import { CoinFlight, type Flight } from "./CoinFlight";
import { SeedReward } from "./RewardIcons";
import { CTA, HEAD, HEADING } from "./styles";

const CHEST_ID = "chest"; // cùng mã với CHEST_ID ở wyckoff/arcade.py
const CELL = "grid grid-cols-[52px_minmax(0,1fr)] content-between gap-x-3.5 gap-y-1 border-line py-3.5 max-sm:not-first:border-t sm:max-xl:odd:pr-5 sm:max-xl:even:border-l sm:max-xl:even:pl-5 sm:max-xl:nth-[n+3]:border-t sm:py-4.5 xl:px-5.5 xl:first:pl-0 xl:last:pr-0 xl:not-first:border-l";

export function QuestsCard({ quests, chest, failed, onChanged }: { quests: Quest[] | null; chest: Chest | null; failed: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  // Vừa nhận, chờ sảnh tải lại: coi như đã nhận để không bấm lần hai
  const [taken, setTaken] = useState<string[]>([]);
  const left = useMsToMidnight();
  const landed = useCallback(() => setFlight(null), []);

  const claim = async (id: string, button: HTMLElement) => {
    setBusy(id);
    setError(null);
    const from = button.getBoundingClientRect();
    try {
      const r = await claimQuest(id);
      setFlight((prev) => ({ key: (prev?.key ?? 0) + 1, from }));
      // Số dư đổi khi hạt vừa tới ví; giữ `busy` tới lúc đó để không bấm nhận hai lần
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

  const list = quests?.map((q) => (taken.includes(q.id) ? { ...q, claimed: true } : q));
  const got = list?.filter((q) => q.claimed).length ?? 0;
  const opened = chest != null && (chest.claimed || taken.includes(CHEST_ID));
  const claimButton = (id: string, text: string) => (
    <button type="button" onClick={(e) => void claim(id, e.currentTarget)} disabled={busy !== null} className={cx(CTA, "min-w-[116px]")}><Gift aria-hidden size={14} />{busy === id ? "Đang nhận" : text}</button>
  );
  return (
    <section aria-labelledby="arcade-quests">
      <div className={HEAD}>
        <h2 id="arcade-quests" className={HEADING}>Việc hôm nay</h2>
        <p className="m-0 text-sm text-muted tabular-nums">Làm mới sau {left == null ? "--:--:--" : clock(left)}</p>
      </div>
      <ol className="m-0 mt-3 grid list-none grid-cols-1 border-y border-line p-0 tabular-nums sm:grid-cols-2 xl:grid-cols-4">
        {!list && failed && <li className="py-4.5 text-[15px] text-fg-2 sm:col-span-full">Chưa tải được việc hôm nay.</li>}
        {!list && !failed && [0, 1, 2, 3].map((i) => <li key={i} className={CELL}><Skeleton className="col-span-2 h-[88px] rounded-lg" /></li>)}
        {list?.map((q) => (
          <Item key={q.id} art={q.game} title={q.title} seeds={q.seeds} got={q.claimed ? "Đã nhận" : null}>
            {q.done ? claimButton(q.id, "Nhận thưởng") : <Link href={q.href} className={CTA}>Làm ngay<ArrowRight aria-hidden size={14} strokeWidth={2.5} className="transition-transform group-hover/cta:translate-x-0.5 motion-reduce:transform-none" /></Link>}
          </Item>
        ))}
        {list && chest && (
          <Item art="chest" title={`Rương Quà, mở khi nhận đủ ${fmtInt(list.length)} việc`} seeds={chest.seeds} got={opened ? "Đã mở" : null}>
            {chest.ready ? claimButton(CHEST_ID, "Mở rương") : (
              <span role="img" aria-label={`Đã nhận ${got} trên ${list.length} việc`} className="flex gap-1.5">
                {list.map((q, i) => <i key={q.id} className={cx("h-1.5 w-5.5 rounded-full", i < got ? "bg-medal-gold" : "bg-line-strong")} />)}
              </span>
            )}
          </Item>
        )}
      </ol>
      <p role="status" className={cx("m-0 text-sm text-neg", error && "mt-2")}>{error}</p>
      <CoinFlight flight={flight} onDone={landed} />
    </section>
  );
}

function Item({ art, title, seeds, got, children }: { art: GameId | "chest"; title: string; seeds: number; /** Nhãn tĩnh thay cho nút khi đã nhận */ got: string | null; children: React.ReactNode }) {
  return (
    <li className={CELL}>
      <GameCover id={art} className="row-span-2 size-13 rounded-lg" />
      <h3 className={cx("m-0 text-[15px] leading-[1.35] font-semibold text-pretty", got ? "text-muted" : "text-fg")}>{title}</h3>
      <div className="col-start-2 flex min-h-11 items-center justify-between gap-2.5">
        <SeedReward amount={seeds} />
        {got ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-seedling/20 bg-raised/80 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-seedling"><Check aria-hidden size={13} strokeWidth={2.75} />{got}</span> : children}
      </div>
    </li>
  );
}
