"use client";

// Sảnh chờ của Đấu Trường Nến Mù (#103): ba bước chơi bằng hình, chọn đối thủ, nút vào trận, dòng ba đai; dưới là thẻ thách đấu
// bạn bè. Mũi tên đổi đối thủ trong nhóm chọn.
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { BOT_ORDER, BOTS, type BotId } from "@/lib/games/duel";
import type { Pick } from "@/lib/games/duelNet";
import { JoinRoomCard } from "./DuelRoom";
import { BeltPicture, FighterIcon, PickPicture } from "./pictures";

const STEPS: { pick: Pick; title: string; text: string }[] = [
  { pick: "N", title: "Mười hiệp, mỗi hiệp sáu nến", text: "Hai bên chọn cùng lúc, rồi nến mới chạy." },
  { pick: "F", title: "Vào sân phải giăng lưới", text: "Giá chạm lưới là bạn rơi khỏi cuộc chơi, mất cỡ 2% vốn." },
  { pick: "H", title: "Có lãi thì để lãi chạy", text: "Lãi nhiều hơn đối thủ là thắng, giữ thói quen tốt là được đai." },
];
const TONE: Record<BotId, string> = { novice: "text-game-xp", disciplined: "text-game-duel", composite: "text-game-cycle" };

export function DuelLobby({ bot, onBot, loading, error, onStart, league }: {
  bot: BotId;
  onBot: (b: BotId) => void;
  loading: boolean;
  error: string | null;
  onStart: () => void;
  /** Mở từ giải nhóm (`?giai=`): phòng tạo ở sảnh gửi tới thành viên giải */
  league: { code: string; name: string } | null;
}) {
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const k = (BOT_ORDER.indexOf(bot) + step + BOT_ORDER.length) % BOT_ORDER.length;
    onBot(BOT_ORDER[k]);
    radios.current[k]?.focus();
  };
  return (
    <div className="mx-auto flex w-full max-w-[1100px] animate-game-rise flex-col gap-3">
      <section aria-labelledby="duel-title" className="game-card grid overflow-hidden rounded-2xl md:grid-cols-[1.05fr_1fr]">
        <div className="flex min-w-0 flex-col justify-center gap-4 p-4 sm:p-7">
          <h1 id="duel-title" className="m-0 text-[31px] leading-[1.06] font-bold tracking-tight text-balance text-fg sm:text-[44px]">Đấu Trường Nến Mù</h1>
          <ol className="m-0 grid list-none gap-3 p-0">
            {STEPS.map((s) => (
              <li key={s.pick} className="flex items-center gap-3.5 text-sm leading-snug text-fg-2 sm:text-[15px]">
                <PickPicture pick={s.pick} className="h-12 w-[66px] rounded-lg bg-sunken text-duel-me" />
                <span><b className="block text-base text-fg">{s.title}</b>{s.text}</span>
              </li>
            ))}
          </ol>
          <Button onClick={onStart} disabled={loading} aria-busy={loading} className="inline-flex h-12 items-center justify-center gap-2 px-6 text-[15px] sm:w-fit">
            {loading ? <><LoaderCircle className="size-4 animate-spin" aria-hidden /> Đang chọn biểu đồ...</> : <>Vào trận <ArrowRight className="size-4" aria-hidden /></>}
          </Button>
          {error && <p className="m-0 text-sm text-neg" role="alert">{error}</p>}
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-3 bg-sunken p-4 sm:p-7">
          <h2 id="duel-bots" className="m-0 text-lg font-bold text-fg">Chọn đối thủ</h2>
          <div role="radiogroup" aria-labelledby="duel-bots" className="grid gap-2.5" onKeyDown={onKey}>
            {BOT_ORDER.map((id, k) => {
              const on = id === bot;
              return (
                <button
                  key={id} ref={(el) => { radios.current[k] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onBot(id)}
                  className={cx(
                    "flex w-full cursor-pointer items-center gap-3.5 rounded-xl border-2 bg-surface px-3.5 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-duel-me",
                    on ? "border-game-duel ring-2 ring-game-duel" : "border-line-strong hover:border-muted",
                  )}
                >
                  <FighterIcon className={cx("h-[52px] w-11", TONE[id])} />
                  <span className="min-w-0 flex-1 text-sm leading-snug text-fg-2 sm:text-[15px]"><b className="block text-[17px] text-fg">{BOTS[id].name}</b>{BOTS[id].style}</span>
                  <span className="text-sm font-semibold text-game-duel">{BOTS[id].level}</span>
                </button>
              );
            })}
          </div>
          <p className="m-0 flex items-center gap-3 text-sm text-fg-2"><BeltPicture won className="h-7 w-[42px]" />Ba đai kỷ luật cho Hạt Mầm dù thắng hay thua.</p>
        </div>
      </section>
      <JoinRoomCard league={league} />
      <p className="m-0 text-center text-xs text-muted">Biểu đồ quá khứ (giá đã điều chỉnh) hoặc mô phỏng. Không phải khuyến nghị mua bán.</p>
    </div>
  );
}
