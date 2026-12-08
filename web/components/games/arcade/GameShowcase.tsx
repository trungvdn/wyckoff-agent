"use client";

// Game Mode Cards của Sảnh chơi (#103): 8 trò chơi, mỗi thẻ có minh họa (`GamePreview`) phủ vầng màu chủ đề của trò
// (token --color-game-*), biểu tượng nổi khối, nhãn độ khó (Tân thủ / Thực tập sinh / Cao thủ, nhãn cố định của giao
// diện), thời lượng, thưởng tối đa (trần của server), kỷ lục cá nhân (`stats` của server) và nút Chơi dạng phím bấm.
// Rê chuột: thẻ nhấc 4px, viền sáng theo màu trò, minh họa phóng nhẹ. Lưới 1 / 2 / 3 cột. Dự Đoán Phiên Mai có badge phiên
// và đồng hồ tới giờ chốt sổ.
import { ArrowRight, ChartCandlestick, Clock, FileSearch, Landmark, Radio, RefreshCcw, Scale, Sprout, Swords, Trophy, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtCountdown, fmtInt, fmtPct2 } from "@/lib/format";
import type { GameId, GameStat } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { CYCLE_GAME_HREF, DUEL_GAME_HREF, GOVERNOR_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, SIGNAL_GAME_HREF, VALUATION_GAME_HREF } from "@/lib/market";
import { GamePreview, type PreviewKind } from "../GamePreviews";

type Level = "Tân thủ" | "Thực tập sinh" | "Cao thủ";
type Card = {
  id: GameId; name: string; tagline: string; skill: string; duration: string; reward: string; href: string; level: Level;
  icon: LucideIcon; theme: string; preview: PreviewKind; record: (s: GameStat) => string;
};

// Màu chủ đề từng trò (token --color-game-*), dùng cho viền sáng, vầng sáng của minh họa, nhãn biểu tượng
const THEME: Record<GameId, string> = {
  pulse: "var(--color-game-pulse)", replay: "var(--color-game-replay)", redflag: "var(--color-game-redflag)",
  duel: "var(--color-game-duel)", cycle: "var(--color-game-cycle)", valuation: "var(--color-game-valuation)",
  governor: "var(--color-game-governor)", signal: "var(--color-game-signal)",
};
// Nhãn độ khó cố định của giao diện: số vạch sáng trên 3
const LEVEL_BARS: Record<Level, number> = { "Tân thủ": 1, "Thực tập sinh": 2, "Cao thủ": 3 };

// Thưởng tối đa mỗi ván là trần của server (wyckoff/arcade.py: PLAY_MAX; Dự Đoán Phiên Mai, Vòng Quay chấm ở server)
const CARDS: Card[] = [
  { id: "pulse", name: "Dự Đoán Phiên Mai", tagline: "Daily Market Pulse", skill: "Điểm danh hàng ngày", duration: "30 giây", level: "Tân thủ",
    reward: "+30 mỗi phiên", href: PULSE_GAME_HREF, icon: Sprout, theme: THEME.pulse, preview: "pulse",
    record: (s) => (s.plays ? `${fmtInt(s.plays)} phiếu · đúng ${fmtInt(s.wins)} câu` : "Chưa gieo phiếu") },
  { id: "replay", name: "Bắt Nhịp Sóng Wyckoff", tagline: "Chart Replay Challenge", skill: "Đọc nến & Volume", duration: "2 phút", level: "Thực tập sinh",
    reward: "Tối đa +50", href: REPLAY_GAME_HREF, icon: ChartCandlestick, theme: THEME.replay, preview: "replay",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "redflag", name: "Thám Tử Báo Cáo Tài Chính", tagline: "Red-Flag Hunter", skill: "Soi BCTC thực chiến", duration: "2 phút", level: "Thực tập sinh",
    reward: "Tối đa +75", href: REDFLAG_GAME_HREF, icon: FileSearch, theme: THEME.redflag, preview: "redflag",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "duel", name: "Đấu Trường Nến Mù 1v1", tagline: "Blind Candle Duel", skill: "Đối kháng tốc độ", duration: "60 giây", level: "Cao thủ",
    reward: "Tối đa +20", href: DUEL_GAME_HREF, icon: Swords, theme: THEME.duel, preview: "duel",
    record: (s) => (s.plays ? `Thắng ${fmtInt(s.wins)}/${fmtInt(s.plays)} trận · tốt nhất ${fmtPct2(s.best)}` : "Chưa đấu") },
  { id: "cycle", name: "Vòng Quay Khủng Hoảng", tagline: "Market Cycle Survivor", skill: "Quản trị danh mục 8 quý", duration: "3 phút", level: "Cao thủ",
    reward: "+25 mỗi ván", href: CYCLE_GAME_HREF, icon: RefreshCcw, theme: THEME.cycle, preview: "cycle",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtPct2(s.best)} · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
  { id: "valuation", name: "Cân Định Giá: Đắt Hay Rẻ?", tagline: "Valuation Scale", skill: "Định giá P/E & ROE", duration: "5 phút", level: "Thực tập sinh",
    reward: "Tối đa +60", href: VALUATION_GAME_HREF, icon: Scale, theme: THEME.valuation, preview: "valuation",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "governor", name: "Thống Đốc Ngân Hàng", tagline: "Cân Bằng Lãi Suất", skill: "Chính sách tiền tệ 6 quý", duration: "4 phút", level: "Thực tập sinh",
    reward: "Tối đa +50", href: GOVERNOR_GAME_HREF, icon: Landmark, theme: THEME.governor, preview: "governor",
    record: (s) => (s.plays ? `Kỷ lục ${fmtInt(s.best)} · ${fmtInt(s.plays)} nhiệm kỳ` : "Chưa nhậm chức") },
  { id: "signal", name: "Tín Hiệu Vĩ Mô", tagline: "Sóng Ngành Nào Lên?", skill: "Truyền dẫn vĩ mô tới ngành", duration: "4 phút", level: "Tân thủ",
    reward: "Tối đa +45", href: SIGNAL_GAME_HREF, icon: Radio, theme: THEME.signal, preview: "signal",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
];

// Ba chế độ nổi bật (thẻ lớn ở hàng đầu) và các trò còn lại (thẻ thường ở hàng sau)
const FEATURED: GameId[] = ["pulse", "replay", "redflag"];

export function GameShowcase({ stats, pulse }: { stats: Record<GameId, GameStat> | null; pulse: PulseSummary | null }) {
  const featured = CARDS.filter((g) => FEATURED.includes(g.id));
  const rest = CARDS.filter((g) => !FEATURED.includes(g.id));
  return (
    <section aria-labelledby="arcade-games" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <h2 id="arcade-games" className="m-0 flex items-center gap-2 text-base font-bold text-fg">
          <span className="size-2 rounded-full bg-pos shadow-[0_0_8px_var(--color-pos)]" aria-hidden />
          Đấu trường &amp; Trò chơi nổi bật
          <span className="rounded-full bg-raised px-2 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">{CARDS.length}</span>
        </h2>
        <p className="m-0 text-xs text-muted">Chơi theo thứ tự nào cũng được. Mỗi ván có thưởng cộng Hạt Mầm vào ví chung.</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3 lg:gap-5">
        {featured.map((g) => <FeaturedCard key={g.id} g={g} stat={stats?.[g.id] ?? null} loading={stats == null} pulse={g.id === "pulse" ? pulse : null} />)}
      </ul>
      <p className="m-0 mt-1 text-xs font-bold tracking-widest text-muted uppercase">Thêm chế độ</p>
      {/* 5 trò còn lại, không để thẻ lẻ một mình ở hàng cuối: màn vừa 2 cột, thẻ cuối trải 2 cột; màn rộng lưới 6 cột,
          hàng đầu 2 thẻ rộng (3 cột), hàng sau 3 thẻ (2 cột) */}
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:gap-5 xl:grid-cols-6">
        {rest.map((g, i) => (
          <GameCard key={g.id} g={g} stat={stats?.[g.id] ?? null} loading={stats == null} pulse={null}
            span={cx(i < 2 ? "xl:col-span-3" : "xl:col-span-2", rest.length % 2 === 1 && i === rest.length - 1 && "md:col-span-2")}
            wideMd={rest.length % 2 === 1 && i === rest.length - 1} />
        ))}
      </ul>
    </section>
  );
}

/** Thẻ chế độ nổi bật: banner minh họa cao, nhãn NỔI BẬT, tên lớn, hàng thông số và nút Vào trận dạng phím bấm. Rê chuột
 *  nhấc 6px (framer-motion), viền và bóng sáng theo màu trò. */
function FeaturedCard({ g, stat, loading, pulse }: { g: Card; stat: GameStat | null; loading: boolean; pulse: PulseSummary | null }) {
  const Icon = g.icon;
  const bars = LEVEL_BARS[g.level];
  return (
    <motion.li style={{ "--g": g.theme } as React.CSSProperties} whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 400, damping: 26 }}>
      <Link href={g.href}
        className="group game-card-hi relative flex h-full flex-col overflow-hidden rounded-2xl ring-1 ring-(--g)/25 transition-shadow duration-200 hover:shadow-[0_0_0_1px_var(--g),0_26px_52px_-24px_var(--g)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--g)">
        <div className="relative aspect-[16/8] w-full overflow-hidden border-b border-(--g)/30">
          <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.05]"><GamePreview kind={g.preview} /></div>
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-t from-(--g)/35 via-(--g)/5 to-transparent" />
          {/* vệt sáng lướt qua banner khi rê */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-game-xp-glow to-transparent opacity-0 transition-[left,opacity] duration-700 group-hover:left-[120%] group-hover:opacity-60" />
          {g.id === "pulse" ? <PulseBadge pulse={pulse} /> : (
            <span className="absolute top-2.5 left-2.5 rounded-full border border-(--g)/50 bg-surface/85 px-2 py-0.5 text-[11px] font-black tracking-wider text-(--g) backdrop-blur-sm">NỔI BẬT</span>
          )}
          <span className="absolute right-3 bottom-3 grid size-12 place-items-center rounded-2xl border border-(--g)/60 bg-surface/90 text-(--g) shadow-[0_8px_20px_-6px_var(--g)] backdrop-blur-sm transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg]">
            <Icon className="size-6" aria-hidden />
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-3 px-4 py-4">
          <div>
            <h3 className="m-0 text-lg leading-tight font-black text-fg">{g.name}</h3>
            <p className="m-0 text-xs font-medium text-muted">{g.tagline} · {g.skill}</p>
          </div>
          <dl className="m-0 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-sunken px-2 py-1.5">
              <dt className="text-[10px] text-muted uppercase">Độ khó</dt>
              <dd className="m-0 flex items-center justify-center gap-1 text-xs font-bold text-fg">
                <span aria-hidden className="inline-flex items-end gap-0.5">
                  {[1, 2, 3].map((i) => <span key={i} className={cx("w-1 rounded-sm", i <= bars ? "bg-(--g)" : "bg-line-strong")} style={{ height: 4 + i * 2 }} />)}
                </span>
                {g.level}
              </dd>
            </div>
            <div className="rounded-lg bg-sunken px-2 py-1.5">
              <dt className="text-[10px] text-muted uppercase">Thời lượng</dt>
              <dd className="m-0 text-xs font-bold text-fg tabular-nums">{g.duration}</dd>
            </div>
            <div className="rounded-lg bg-sunken px-2 py-1.5">
              <dt className="text-[10px] text-muted uppercase">Thưởng</dt>
              <dd className="m-0 font-mono text-xs font-bold text-medal-gold tabular-nums">{g.reward}</dd>
            </div>
          </dl>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
            <p className="m-0 inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <Trophy className="size-3.5 shrink-0" aria-hidden />
              {loading ? <Skeleton className="h-3.5 w-28" /> : <span className="truncate tabular-nums">{stat ? g.record(stat) : "Chưa chơi"}</span>}
            </p>
            <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-pos px-3.5 py-2 text-sm font-black text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] transition-[background-color,transform,box-shadow] group-hover:bg-pos-hover group-active:translate-y-0.5 group-active:shadow-[0_1px_0_var(--color-pos-dim)]">
              Vào trận <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </div>
      </Link>
    </motion.li>
  );
}

function GameCard({ g, stat, loading, pulse, span, wideMd }: {
  g: Card; stat: GameStat | null; loading: boolean; pulse: PulseSummary | null;
  /** Lớp trải cột của lưới "Thêm chế độ" */
  span?: string;
  /** Thẻ trải 2 cột ở màn vừa: minh họa thấp hơn để thẻ không quá cao */
  wideMd?: boolean;
}) {
  const Icon = g.icon;
  const bars = LEVEL_BARS[g.level];
  return (
    <li style={{ "--g": g.theme } as React.CSSProperties} className={span}>
      <Link href={g.href}
        className="group game-card relative flex h-full flex-col overflow-hidden rounded-2xl transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:shadow-[0_0_0_1px_var(--g),0_22px_44px_-22px_var(--g)] focus-visible:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--g) active:translate-y-0">
        <div className={cx("relative aspect-[32/13] w-full overflow-hidden border-b border-line", wideMd && "md:aspect-[32/9] xl:aspect-[32/13]")}>
          <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.04]"><GamePreview kind={g.preview} /></div>
          {/* Vầng màu chủ đề từ đáy minh họa, đậm lên khi rê */}
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-t from-(--g)/25 via-transparent to-transparent opacity-70 transition-opacity duration-200 group-hover:opacity-100" />
          {g.id === "pulse" && <PulseBadge pulse={pulse} />}
          {/* Biểu tượng trò nổi khối ở góc dưới, đè lên mép minh họa */}
          <span className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-xl border border-(--g)/50 bg-surface/90 text-(--g) shadow-[0_6px_16px_-6px_var(--g)] backdrop-blur-sm transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:rotate-[-4deg]">
            <Icon className="size-5" aria-hidden />
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-2.5 px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="m-0 text-base leading-tight font-bold text-fg">{g.name}</h3>
            <p className="m-0 text-xs font-medium text-muted">{g.tagline} · {g.skill}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-sunken px-2 py-0.5 font-semibold text-fg-2" title="Độ khó">
              <span aria-hidden className="inline-flex items-end gap-0.5">
                {[1, 2, 3].map((i) => <span key={i} className={cx("w-1 rounded-sm", i <= bars ? "bg-(--g)" : "bg-line-strong")} style={{ height: 4 + i * 2 }} />)}
              </span>
              {g.level}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken px-2 py-0.5 text-fg-2 tabular-nums"><Clock className="size-3" aria-hidden />{g.duration}</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-medal-gold/40 bg-medal-gold/10 px-2 py-0.5 font-mono font-semibold text-medal-gold tabular-nums"><Sprout className="size-3" aria-hidden />{g.reward}</span>
          </div>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-2.5">
            <p className="m-0 inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <Trophy className="size-3.5 shrink-0" aria-hidden />
              {loading ? <Skeleton className="h-3.5 w-28" /> : <span className="truncate tabular-nums">{stat ? g.record(stat) : "Chưa chơi"}</span>}
            </p>
            <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-pos px-3 py-2 text-sm font-bold text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] transition-[background-color,transform,box-shadow] group-hover:bg-pos-hover group-active:translate-y-0.5 group-active:shadow-[0_1px_0_var(--color-pos-dim)]">
              Chơi ngay <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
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
