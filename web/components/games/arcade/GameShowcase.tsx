"use client";

// Lưới 6 trò chơi của Sảnh Gieo Hạt (#103): mỗi thẻ có hình xem trước, tên, tag kỹ năng, thời lượng, thưởng tối đa, kỷ lục
// cá nhân (từ `stats` của server) và nút Chơi ngay. Dự Đoán Phiên Mai có badge phiên và đồng hồ tới giờ chốt sổ. Lưới 1 cột
// (điện thoại), 2 cột (`md`), 3 cột x 2 hàng (`lg`), các thẻ bằng nhau. Màn rộng: tiêu đề "Đang mở" cùng kiểu mục Sắp ra
// mắt, số thứ tự và badge Đang mở trên từng thẻ.
import { ArrowRight, ChartCandlestick, Clock, FileSearch, RefreshCcw, Scale, Sprout, Swords, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtCountdown, fmtInt, fmtPct2 } from "@/lib/format";
import type { GameId, GameStat } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { CYCLE_GAME_HREF, DUEL_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, VALUATION_GAME_HREF } from "@/lib/market";
import { GamePreview, type PreviewKind } from "../GamePreviews";

type Card = {
  id: GameId; name: string; tagline: string; skill: string; duration: string; reward: string; href: string;
  icon: LucideIcon; tone: string; preview: PreviewKind; record: (s: GameStat) => string;
};

const CARDS: Card[] = [
  { id: "pulse", name: "Dự Đoán Phiên Mai", tagline: "Daily Market Pulse", skill: "Điểm danh hàng ngày", duration: "30 giây",
    reward: "+30 mỗi phiên", href: PULSE_GAME_HREF, icon: Sprout, tone: "bg-medal-gold/15 text-medal-gold", preview: "pulse",
    record: (s) => (s.plays ? `${fmtInt(s.plays)} phiếu · đúng ${fmtInt(s.wins)} câu` : "Chưa gieo phiếu") },
  { id: "replay", name: "Bắt Nhịp Sóng Wyckoff", tagline: "Chart Replay Challenge", skill: "Đọc nến & Volume", duration: "2 phút",
    reward: "+50 mỗi lượt", href: REPLAY_GAME_HREF, icon: ChartCandlestick, tone: "bg-pos-soft text-pos", preview: "replay",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "redflag", name: "Thám Tử Báo Cáo Tài Chính", tagline: "Red-Flag Hunter", skill: "Soi BCTC thực chiến", duration: "2 phút",
    reward: "+75 mỗi lượt", href: REDFLAG_GAME_HREF, icon: FileSearch, tone: "bg-medal-gold/15 text-medal-gold", preview: "redflag",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "duel", name: "Đấu Trường Nến Mù 1v1", tagline: "Blind Candle Duel", skill: "Đối kháng tốc độ", duration: "60 giây",
    reward: "+20 mỗi trận", href: DUEL_GAME_HREF, icon: Swords, tone: "bg-game-accent/15 text-game-accent", preview: "duel",
    record: (s) => (s.plays ? `Thắng ${fmtInt(s.wins)}/${fmtInt(s.plays)} trận · tốt nhất ${fmtPct2(s.best)}` : "Chưa đấu") },
  { id: "cycle", name: "Vòng Quay Khủng Hoảng", tagline: "Market Cycle Survivor", skill: "Quản trị danh mục 8 quý", duration: "3 phút",
    reward: "+25 mỗi ván", href: CYCLE_GAME_HREF, icon: RefreshCcw, tone: "bg-game-accent/15 text-game-accent", preview: "cycle",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtPct2(s.best)} · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
  { id: "valuation", name: "Cân Định Giá: Đắt Hay Rẻ?", tagline: "Valuation Scale", skill: "Định giá P/E & ROE", duration: "5 phút",
    reward: "+60 mỗi lượt", href: VALUATION_GAME_HREF, icon: Scale, tone: "bg-verdict-fair/15 text-verdict-fair", preview: "valuation",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
];

export function GameShowcase({ stats, pulse }: { stats: Record<GameId, GameStat> | null; pulse: PulseSummary | null }) {
  return (
    <section aria-labelledby="arcade-games" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="arcade-games" className="m-0 flex items-center gap-2 text-base font-bold text-fg lg:text-sm lg:font-semibold">
          <span className="lg:hidden">{CARDS.length} trò chơi tài chính</span>
          <span className="hidden size-2 rounded-full bg-pos lg:inline-block" aria-hidden />
          <span className="hidden lg:inline">Đang mở</span>
          <span className="hidden rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-muted lg:inline">{CARDS.length}</span>
        </h2>
        <p className="m-0 hidden text-xs text-muted lg:block">Chơi theo thứ tự nào cũng được. Mỗi ván có thưởng cộng Hạt Mầm vào ví chung.</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 md:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((g, i) => <GameCard key={g.id} order={i + 1} g={g} stat={stats?.[g.id] ?? null} pulse={g.id === "pulse" ? pulse : null} />)}
      </ul>
    </section>
  );
}

function GameCard({ g, stat, pulse, order }: { g: Card; stat: GameStat | null; pulse: PulseSummary | null; order: number }) {
  const Icon = g.icon;
  return (
    <li>
      <Link href={g.href}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,box-shadow] duration-200 hover:border-pos hover:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-pos)_22%,transparent)] focus-visible:outline-2 focus-visible:outline-pos">
        <div className="relative aspect-[32/13] w-full overflow-hidden border-b border-line">
          <GamePreview kind={g.preview} />
          {g.id === "pulse" ? <PulseBadge pulse={pulse} /> : (
            <span className="absolute top-2.5 left-2.5 hidden items-center gap-1.5 rounded-full bg-pos-soft px-2 py-0.5 text-[11px] font-semibold text-pos lg:inline-flex">
              <span className="size-1.5 rounded-full bg-pos" aria-hidden />Đang mở
            </span>
          )}
          <span aria-hidden className="absolute top-2.5 right-2.5 hidden size-6 place-items-center rounded-full border border-line bg-surface/90 font-mono text-[11px] font-bold text-fg-2 tabular-nums lg:grid">{order}</span>
        </div>
        <div className="flex flex-1 flex-col gap-2 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-3">
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4.5" aria-hidden /></span>
            <div className="min-w-0">
              <h3 className="m-0 text-base leading-tight font-bold text-fg">{g.name}</h3>
              <p className="m-0 text-xs font-medium text-muted">{g.tagline}</p>
            </div>
          </div>
          <p className="m-0 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full border border-line bg-raised px-2 py-0.5 text-fg-2">{g.skill}</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-raised px-2 py-0.5 text-fg-2"><Clock className="size-3" aria-hidden />{g.duration}</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-medal-gold/40 bg-medal-gold/10 px-2 py-0.5 font-semibold text-medal-gold"><Sprout className="size-3" aria-hidden />{g.reward}</span>
          </p>
          <p className="m-0 inline-flex min-h-5 items-center gap-1.5 text-xs text-muted">
            <Trophy className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{stat ? g.record(stat) : "—"}</span>
          </p>
          <div className="mt-auto flex justify-end border-t border-line pt-2">
            <span className="inline-flex items-center gap-1 min-h-10 rounded-lg bg-pos px-3 py-2 text-sm font-semibold text-on-pos transition-colors group-hover:bg-pos-hover">
              Chơi Ngay <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

/** Badge phiên của Dự Đoán Phiên Mai: Đang mở phiên + thời gian tới giờ chốt sổ, hoặc giờ mở phiếu kế tiếp. */
export function PulseBadge({ pulse }: { pulse: PulseSummary | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    const first = window.setTimeout(tick, 0);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(first);
    };
  }, []);
  if (!pulse) return null;
  const open = pulse.status === "open";
  const target = Date.parse(open ? pulse.lock_at : pulse.opens_at);
  const left = now == null ? null : Math.max(0, target - now);
  return (
    <span className={cx("absolute top-2.5 left-2.5 inline-flex max-w-[calc(100%-1.25rem)] items-center lg:max-w-[calc(100%-3.5rem)] gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
      open ? "bg-pos-soft text-pos" : "bg-raised text-muted")}>
      <span className={cx("size-1.5 rounded-full", open ? "animate-pulse bg-pos" : "bg-muted")} aria-hidden />
      <span className="shrink-0 whitespace-nowrap">{open ? (pulse.voted ? "Đã gieo phiếu" : "Đang mở phiên") : "Chờ mở phiếu"}</span>
      <span className="min-w-0 truncate font-mono tabular-nums">· {left == null ? "—" : `${open ? "chốt sau" : "mở sau"} ${fmtCountdown(left)}`}</span>
    </span>
  );
}
