"use client";

// Game Mode Cards của Sảnh chơi (#103): 9 trò chơi chia hai nhóm. Thử thách Thực chiến (Bản Lĩnh Vào Lệnh, Đấu
// Trường Nến Mù, Vòng Quay Khủng Hoảng; lưới 2 rồi 3 cột): thẻ lớn viền cyan và vàng, huy hiệu CƠ HỘI NHẬN GIỌT SƯƠNG, độ khó theo sao và
// số Giọt Sương có thể đạt (server chấm lại, `wyckoff/arcade.py`: DEW_*). Luyện tập nhanh (cả Thám Tử): chỉ thưởng Hạt Mầm. Mỗi thẻ có minh họa (`GamePreview`) phủ vầng màu chủ đề của trò
// (token --color-game-*), biểu tượng nổi khối, nhãn độ khó (Tân thủ / Thực tập sinh / Cao thủ, nhãn cố định của giao
// diện), thời lượng, thưởng tối đa (trần của server), kỷ lục cá nhân (`stats` của server) và nút Chơi dạng phím bấm.
// Rê chuột: thẻ nhấc 4px, viền sáng theo màu trò, minh họa phóng nhẹ. Lưới 1 / 2 / 3 cột. Dự Đoán Phiên Mai có badge phiên
// và đồng hồ tới giờ chốt sổ. Thưởng phụ gom thành tối đa 2 pill ở góc trên phải minh họa (`PerkPills`): Giọt Sương (thẻ
// Thực chiến), Rương thưởng (trò có nhiệm vụ ngày, mở Rương Quà) và Tính điểm hạng (trò có bảng xếp hạng). Nút hành động
// mỗi trò một nhãn riêng (`cta`).
import { ArrowRight, ChartCandlestick, Gift, Clock, Crosshair, FileSearch, Landmark, Radio, RefreshCcw, Scale, Sprout, Swords, Trophy, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { DewIcon } from "./DewIcon";
import { fmtCountdown, fmtInt, fmtPct2 } from "@/lib/format";
import type { GameId, GameStat } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { CYCLE_GAME_HREF, DUEL_GAME_HREF, GOVERNOR_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, SIGNAL_GAME_HREF, VALUATION_GAME_HREF, ORDER_GAME_HREF } from "@/lib/market";
import { GamePreview, type PreviewKind } from "../GamePreviews";

type Level = "Tân thủ" | "Thực tập sinh" | "Cao thủ";
type Card = {
  id: GameId; name: string; tagline: string; skill: string; duration: string; reward: string; href: string; level: Level;
  /** Nhãn nút hành động, riêng theo từng trò */
  cta: string;
  icon: LucideIcon; theme: string; preview: PreviewKind; record: (s: GameStat) => string;
  /** Thử thách Thực chiến: độ khó theo sao (trên 5) và cách đạt 1, 2, 3 Giọt Sương (khớp DEW_* ở wyckoff/arcade.py) */
  challenge?: { stars: number; how: string };
};

// Màu chủ đề từng trò (token --color-game-*), dùng cho viền sáng, vầng sáng của minh họa, nhãn biểu tượng
const THEME: Record<GameId, string> = {
  pulse: "var(--color-game-pulse)", replay: "var(--color-game-replay)", redflag: "var(--color-game-redflag)",
  duel: "var(--color-game-duel)", cycle: "var(--color-game-cycle)", valuation: "var(--color-game-valuation)",
  governor: "var(--color-game-governor)", signal: "var(--color-game-signal)", order: "var(--color-game-order)",
};
// Nhãn độ khó cố định của giao diện: số vạch sáng trên 3
const LEVEL_BARS: Record<Level, number> = { "Tân thủ": 1, "Thực tập sinh": 2, "Cao thủ": 3 };
// Trò có nhiệm vụ hằng ngày (nhận hết thì mở Rương Quà) và trò có bảng xếp hạng: khớp QUESTS, BOARD_GAMES ở wyckoff/arcade.py
const CHEST_GAMES: ReadonlySet<GameId> = new Set<GameId>(["pulse", "replay", "redflag"]);
const RANKED_GAMES: ReadonlySet<GameId> = new Set<GameId>(["pulse", "replay", "redflag", "order", "duel", "cycle", "valuation", "governor", "signal"]);

// Thưởng tối đa mỗi ván là trần của server (wyckoff/arcade.py: PLAY_MAX; Dự Đoán Phiên Mai, Vòng Quay chấm ở server)
const CARDS: Card[] = [
  { id: "pulse", name: "Dự Đoán Phiên Mai", tagline: "Daily Market Pulse", skill: "Điểm danh hàng ngày", duration: "30 giây", level: "Tân thủ", cta: "Gieo phiếu ngay",
    reward: "+30 mỗi phiên", href: PULSE_GAME_HREF, icon: Sprout, theme: THEME.pulse, preview: "pulse",
    record: (s) => (s.plays ? `${fmtInt(s.plays)} phiếu · đúng ${fmtInt(s.wins)} câu` : "Chưa gieo phiếu") },
  { id: "replay", name: "Bắt Nhịp Sóng Wyckoff", tagline: "Chart Replay Challenge", skill: "Đọc nến & Volume", duration: "2 phút", level: "Thực tập sinh", cta: "Luyện bắt sóng",
    reward: "Tối đa +50", href: REPLAY_GAME_HREF, icon: ChartCandlestick, theme: THEME.replay, preview: "replay",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "redflag", name: "Thám Tử Báo Cáo Tài Chính", tagline: "Red-Flag Hunter", skill: "Soi BCTC thực chiến", duration: "2 phút", level: "Thực tập sinh", cta: "Nhận hồ sơ",
    reward: "Tối đa +75", href: REDFLAG_GAME_HREF, icon: FileSearch, theme: THEME.redflag, preview: "redflag",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "order", name: "Thử Thách Bản Lĩnh Vào Lệnh", tagline: "Tactical Order Simulator", skill: "Loại lệnh, giá, khối lượng, Margin", duration: "4 phút", level: "Thực tập sinh", cta: "Vào lệnh thử",
    reward: "Tối đa +90", href: ORDER_GAME_HREF, icon: Crosshair, theme: THEME.order, preview: "order",
    challenge: { stars: 3, how: "Mỗi lệnh từ 85 điểm được 1 Giọt Sương (3 vòng)" },
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
  { id: "duel", name: "Đấu Trường Nến Mù 1v1", tagline: "Blind Candle Duel", skill: "Đối kháng tốc độ", duration: "60 giây", level: "Cao thủ", cta: "Tìm đối thủ",
    reward: "Tối đa +20", href: DUEL_GAME_HREF, icon: Swords, theme: THEME.duel, preview: "duel",
    challenge: { stars: 4, how: "Thắng bot Tập sự, Kỷ luật hoặc Composite Man" },
    record: (s) => (s.plays ? `Thắng ${fmtInt(s.wins)}/${fmtInt(s.plays)} trận · tốt nhất ${fmtPct2(s.best)}` : "Chưa đấu") },
  { id: "cycle", name: "Vòng Quay Khủng Hoảng", tagline: "Market Cycle Survivor", skill: "Quản trị danh mục 8 quý", duration: "3 phút", level: "Cao thủ", cta: "Vào chu kỳ",
    reward: "+25 mỗi ván", href: CYCLE_GAME_HREF, icon: RefreshCcw, theme: THEME.cycle, preview: "cycle",
    challenge: { stars: 4, how: "Giữ vốn, lãi từ 10% hoặc lãi trên 40% với Drawdown dưới 10%" },
    record: (s) => (s.best != null ? `Kỷ lục ${fmtPct2(s.best)} · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
  { id: "valuation", name: "Cân Định Giá: Đắt Hay Rẻ?", tagline: "Valuation Scale", skill: "Định giá P/E & ROE", duration: "5 phút", level: "Thực tập sinh", cta: "Lên bàn cân",
    reward: "Tối đa +60", href: VALUATION_GAME_HREF, icon: Scale, theme: THEME.valuation, preview: "valuation",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} lượt` : "Chưa chơi") },
  { id: "governor", name: "Thống Đốc Ngân Hàng", tagline: "Cân Bằng Lãi Suất", skill: "Chính sách tiền tệ 6 quý", duration: "4 phút", level: "Thực tập sinh", cta: "Nhậm chức",
    reward: "Tối đa +50", href: GOVERNOR_GAME_HREF, icon: Landmark, theme: THEME.governor, preview: "governor",
    record: (s) => (s.plays ? `Kỷ lục ${fmtInt(s.best)} · ${fmtInt(s.plays)} nhiệm kỳ` : "Chưa nhậm chức") },
  { id: "signal", name: "Tín Hiệu Vĩ Mô", tagline: "Sóng Ngành Nào Lên?", skill: "Truyền dẫn vĩ mô tới ngành", duration: "4 phút", level: "Tân thủ", cta: "Đọc bản tin",
    reward: "Tối đa +45", href: SIGNAL_GAME_HREF, icon: Radio, theme: THEME.signal, preview: "signal",
    record: (s) => (s.best != null ? `Kỷ lục ${fmtInt(s.best)} điểm · ${fmtInt(s.plays)} ván` : "Chưa chơi") },
];

const STARS_MAX = 5;

export function GameShowcase({ stats, pulse }: { stats: Record<GameId, GameStat> | null; pulse: PulseSummary | null }) {
  const challenges = CARDS.filter((g) => g.challenge);
  const practice = CARDS.filter((g) => !g.challenge);
  return (
    <section aria-labelledby="arcade-games" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <h2 id="arcade-games" className="m-0 flex items-center gap-2 text-base font-bold text-fg">
          <span className="size-2 rounded-full bg-pos shadow-[0_0_8px_var(--color-pos)]" aria-hidden />
          Đấu trường &amp; Trò chơi nổi bật
          <span className="rounded-full bg-raised px-2 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">{CARDS.length}</span>
        </h2>
      </div>

      {/* Nhóm 1: Thử thách Thực chiến, có cơ hội nhận Giọt Sương */}
      <ul aria-label="Thử thách Thực chiến" className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:gap-5 xl:grid-cols-3">
        {challenges.map((g, i) => (
          <ChallengeCard key={g.id} g={g} stat={stats?.[g.id] ?? null} loading={stats == null}
            span={challenges.length % 2 === 1 && i === challenges.length - 1 ? "md:col-span-2 xl:col-span-1" : undefined} />
        ))}
      </ul>

      {/* Nhóm 2: Luyện tập nhanh, chỉ thưởng Hạt Mầm. Không để thẻ lẻ một mình ở hàng cuối: màn vừa 2 cột, số thẻ lẻ thì thẻ
          cuối trải 2 cột; màn rộng lưới 6 cột: số thẻ chia hết cho 3 thì mỗi hàng 3 thẻ, còn lại hàng đầu 2 thẻ rộng (3 cột) */}
      <ul aria-label="Luyện tập nhanh" className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:gap-5 xl:grid-cols-6">
        {practice.map((g, i) => (
          <GameCard key={g.id} g={g} stat={stats?.[g.id] ?? null} loading={stats == null} pulse={g.id === "pulse" ? pulse : null}
            span={cx(practice.length % 3 !== 0 && i < 2 ? "xl:col-span-3" : "xl:col-span-2", practice.length % 2 === 1 && i === practice.length - 1 && "md:col-span-2")}
            wideMd={practice.length % 2 === 1 && i === practice.length - 1} />
        ))}
      </ul>
    </section>
  );
}

/** Thẻ Thử thách Thực chiến: nổi hơn thẻ thường (khung viền cyan sang vàng nhạt, quầng sáng), huy hiệu CƠ HỘI NHẬN GIỌT
 *  SƯƠNG, độ khó theo sao, khoảng Giọt Sương có thể đạt và cách đạt. Rê chuột nhấc 6px (framer-motion). */
function ChallengeCard({ g, stat, loading, span }: { g: Card; stat: GameStat | null; loading: boolean; span?: string }) {
  const Icon = g.icon;
  const c = g.challenge!;
  return (
    <motion.li style={{ "--g": g.theme } as React.CSSProperties} className={span} whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 400, damping: 26 }}>
      <Link href={g.href}
        className="group dew-frame relative flex h-full flex-col overflow-hidden rounded-2xl transition-shadow duration-200 hover:shadow-[0_0_0_1px_var(--color-dew),0_26px_52px_-24px_var(--color-dew)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dew">
        <div className="relative aspect-[16/8] w-full overflow-hidden border-b border-dew/30">
          <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.05]"><GamePreview kind={g.preview} /></div>
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-t from-(--g)/35 via-(--g)/5 to-transparent" />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-game-xp-glow to-transparent opacity-0 transition-[left,opacity] duration-700 group-hover:left-[120%] group-hover:opacity-60" />
          <PerkPills id={g.id} dew />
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
              <dd className="m-0 text-xs font-bold tracking-wider text-medal-gold" aria-label={`${c.stars} trên ${STARS_MAX} sao`}>
                <span aria-hidden>{"★".repeat(c.stars)}<span className="text-line-strong">{"★".repeat(STARS_MAX - c.stars)}</span></span>
              </dd>
            </div>
            <div className="rounded-lg bg-sunken px-2 py-1.5">
              <dt className="text-[10px] text-muted uppercase">Thời lượng</dt>
              <dd className="m-0 text-xs font-bold text-fg tabular-nums">{g.duration}</dd>
            </div>
            <div className="rounded-lg bg-sunken px-2 py-1.5">
              <dt className="text-[10px] text-muted uppercase">Hạt Mầm</dt>
              <dd className="m-0 font-mono text-xs font-bold text-medal-gold tabular-nums">{g.reward}</dd>
            </div>
          </dl>
          {/* Giọt Sương có thể đạt và cách đạt */}
          <div className="rounded-xl border border-dew/30 bg-dew-soft px-3 py-2">
            <p className="m-0 inline-flex items-center gap-1.5 font-mono text-sm font-black text-dew tabular-nums"><DewIcon className="size-4" />+1 đến +3 Giọt Sương</p>
            <p className="m-0 mt-0.5 text-xs leading-snug text-fg-2">{c.how}</p>
          </div>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
            <p className="m-0 inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <Trophy className="size-3.5 shrink-0" aria-hidden />
              {loading ? <Skeleton className="h-3.5 w-28" /> : <span className="truncate tabular-nums">{stat ? g.record(stat) : "Chưa chơi"}</span>}
            </p>
            <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-dew px-3.5 py-2 text-sm font-black text-on-dew shadow-[0_3px_0_var(--color-dew-deep)] transition-[filter,transform,box-shadow] group-hover:brightness-110 group-active:translate-y-0.5 group-active:shadow-[0_1px_0_var(--color-dew-deep)]">
              {g.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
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
          <PerkPills id={g.id} />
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
            <span className="inline-flex items-center gap-1 rounded-full border border-pos/40 bg-pos/10 px-2 py-0.5 font-mono font-semibold text-pos tabular-nums"><Sprout className="size-3" aria-hidden />{g.reward}</span>
          </div>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-2.5">
            <p className="m-0 inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <Trophy className="size-3.5 shrink-0" aria-hidden />
              {loading ? <Skeleton className="h-3.5 w-28" /> : <span className="truncate tabular-nums">{stat ? g.record(stat) : "Chưa chơi"}</span>}
            </p>
            <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-pos px-3 py-2 text-sm font-bold text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] transition-[background-color,transform,box-shadow] group-hover:bg-pos-hover group-active:translate-y-0.5 group-active:shadow-[0_1px_0_var(--color-pos-dim)]">
              {g.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

// Pill thưởng phụ: nền mờ trên minh họa, viền và chữ theo token của từng loại thưởng
const PILL = "inline-flex items-center gap-1 rounded-full border bg-surface/85 px-1.5 py-0.5 sm:px-2 text-[11px] leading-4 font-semibold whitespace-nowrap backdrop-blur-sm";

/** Tối đa 2 pill thưởng phụ ở góc trên phải minh họa, xếp dọc để không đè badge phiên bên trái. Thẻ Thực chiến: Giọt Sương
 *  và Tính điểm hạng; thẻ thường: Rương thưởng (nếu có) và Tính điểm hạng. Rê chuột hiện giải thích (title). Màn hẹp chỉ
 *  còn icon xếp ngang (chữ vẫn đọc được bằng trình đọc màn hình) để không che minh họa. */
function PerkPills({ id, dew }: { id: GameId; dew?: boolean }) {
  const pills = [
    dew && (
      <span key="dew" className={cx(PILL, "border-dew/40 bg-linear-to-r from-dew/15 to-dew/15 text-dew")}
        title="Đạt mốc điểm để nhận +1 đến +3 Giọt Sương mỗi ngày">
        <DewIcon className="size-3" /><span className="max-sm:sr-only">Giọt Sương</span>
      </span>
    ),
    !dew && CHEST_GAMES.has(id) && (
      <span key="chest" className={cx(PILL, "border-game-chest/30 bg-linear-to-r from-game-chest/15 to-game-chest/15 text-game-chest")}
        title="Là nhiệm vụ hằng ngày: nhận hết thưởng nhiệm vụ để mở Rương Quà">
        <Gift className="size-3" aria-hidden /><span className="max-sm:sr-only">Rương thưởng</span>
      </span>
    ),
    RANKED_GAMES.has(id) && (
      <span key="rank" className={cx(PILL, "border-game-rank/30 bg-linear-to-r from-game-rank/15 to-game-rank/15 text-game-rank")}
        title="Kết quả tốt nhất được xếp hạng ở tab Bảng xếp hạng">
        <Trophy className="size-3" aria-hidden /><span className="max-sm:sr-only">Tính điểm hạng</span>
      </span>
    ),
  ].filter(Boolean);
  if (!pills.length) return null;
  return <span className="absolute top-2 right-2 flex items-end gap-1 sm:top-2.5 sm:right-2.5 sm:flex-col">{pills}</span>;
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
    <span className={cx("absolute top-2.5 left-2.5 inline-flex max-w-[calc(100%-5rem)] items-center sm:max-w-[calc(100%-9rem)] gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
      open ? "bg-pos-soft text-pos" : "bg-raised text-muted")}>
      <span className={cx("size-1.5 rounded-full", open ? "animate-pulse bg-pos" : "bg-muted")} aria-hidden />
      <span className="shrink-0 whitespace-nowrap">{open ? (pulse.voted ? "Đã gieo phiếu" : "Đang mở phiên") : "Chờ mở phiếu"}</span>
      <span className="min-w-0 truncate font-mono tabular-nums">· {left == null ? "—" : `${open ? "chốt sau" : "mở sau"} ${fmtCountdown(left)}`}</span>
    </span>
  );
}
