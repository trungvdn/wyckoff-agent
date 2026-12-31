"use client";

// Tab Bảng xếp hạng của Sảnh Gieo Hạt (#103), bố cục chia đôi (split-view), chuyển bảng tức thì không cần nút quay lại:
// - Cột trái (32%): 7 loại bảng (Bảng Vàng tuần + 6 trò chơi), mỗi dòng có biểu tượng, tên, số người chơi và badge hạng của mình.
//   Màn hẹp: thanh cuộn ngang.
// - Cột phải (68%): bảng đang chọn: tiêu đề, đếm ngược reset (bảng tuần), nút Chơi ngay, bục vinh quang top 3, danh sách từ
//   hạng 4, thanh ghim "Vị trí của bạn".
// Bảng Vàng tuần (top 5) có sẵn trong `/api/games/lobby`; bảng từng trò tải song song khi mở tab từ `/api/games/boards/{trò}`
// (top 20, kèm dòng của mình nếu ngoài top) để badge hạng ở cột trái có ngay. Tên là biệt danh của mục Giải đấu.
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, ChartCandlestick, Compass, Crosshair, Crown, FileSearch, Flame, Footprints, Landmark, Radio, RefreshCcw, Scale, Sprout, Swords, Trophy, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getGameBoard } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct2 } from "@/lib/format";
import type { BoardRow, GameBoard, GameBoardInfo, GameId } from "@/lib/games/arcade";
import { COMPASS_GAME_HREF, COMPOSITE_GAME_HREF, CYCLE_GAME_HREF, DUEL_GAME_HREF, GOVERNOR_GAME_HREF, PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF, SIGNAL_GAME_HREF, VALUATION_GAME_HREF, ORDER_GAME_HREF } from "@/lib/market";
import { AvatarFrame } from "./AvatarFrame";
import { LevelEmblem } from "./LevelEmblem";
import { MachineTag } from "./MachineTag";

const WEEKLY = "tuan";
type BoardId = typeof WEEKLY | GameId;

const GAME_UI: Record<GameId, { icon: LucideIcon; color: string; href: string }> = {
  pulse: { icon: Sprout, color: "var(--color-game-pulse)", href: PULSE_GAME_HREF },
  replay: { icon: ChartCandlestick, color: "var(--color-game-replay)", href: REPLAY_GAME_HREF },
  redflag: { icon: FileSearch, color: "var(--color-game-redflag)", href: REDFLAG_GAME_HREF },
  duel: { icon: Swords, color: "var(--color-game-duel)", href: DUEL_GAME_HREF },
  cycle: { icon: RefreshCcw, color: "var(--color-game-cycle)", href: CYCLE_GAME_HREF },
  valuation: { icon: Scale, color: "var(--color-game-valuation)", href: VALUATION_GAME_HREF },
  governor: { icon: Landmark, color: "var(--color-game-governor)", href: GOVERNOR_GAME_HREF },
  signal: { icon: Radio, color: "var(--color-game-signal)", href: SIGNAL_GAME_HREF },
  order: { icon: Crosshair, color: "var(--color-game-order)", href: ORDER_GAME_HREF },
  composite: { icon: Footprints, color: "var(--color-game-composite)", href: COMPOSITE_GAME_HREF },
  compass: { icon: Compass, color: "var(--color-game-compass)", href: COMPASS_GAME_HREF },
};
const WEEKLY_UI = { icon: Crown, color: "var(--color-medal-gold)", href: PULSE_GAME_HREF };

// Huy chương Hạng 1, 2, 3 (token --color-medal-*, có bản sáng và tối)
const MEDAL = ["var(--color-medal-gold)", "var(--color-medal-silver)", "var(--color-medal-bronze)"];

/** Một dòng đã chuẩn hóa: bảng tuần và bảng từng trò dùng chung giao diện. `plays` null khi bảng không có cột Số ván. */
type Row = { rank: number | null; machine: boolean; name: string; me: boolean; level: number; title: string; streak: number; plays: number | null; value: number; frame: string | null };
type View = {
  id: BoardId; name: string; icon: LucideIcon; color: string; href: string; players: number; rows: Row[] | null; error: boolean;
  valueHead: string; fmt: (v: number) => string; unitWord: string; note: string;
};

export function BoardsTab({ rows, from, games }: { rows: BoardRow[]; from: string; games: GameBoardInfo[] }) {
  const [active, setActive] = useState<BoardId>(WEEKLY);
  const [loaded, setLoaded] = useState<Partial<Record<GameId, GameBoard | "error">>>({});

  // Tải song song mọi bảng trò chơi để badge hạng cột trái có ngay, không phải mở từng bảng
  useEffect(() => {
    const ctl = new AbortController();
    games.forEach((g) => {
      getGameBoard(g.game, ctl.signal).then(
        (b) => setLoaded((s) => ({ ...s, [g.game]: b })),
        () => { if (!ctl.signal.aborted) setLoaded((s) => ({ ...s, [g.game]: "error" })); },
      );
    });
    return () => ctl.abort();
  }, [games]);

  const views = useMemo<View[]>(() => {
    const weekly: View = {
      id: WEEKLY, name: "Bảng Vàng Gieo Hạt tuần này", ...WEEKLY_UI, players: rows.filter((r) => !r.machine).length, error: false,
      rows: rows.map((r) => ({ rank: r.rank, machine: r.machine, name: r.name, me: r.me, level: r.level, title: r.title, streak: r.streak, plays: null, value: r.seeds, frame: r.frame })),
      valueHead: "Hạt tuần", fmt: fmtInt, unitWord: "Hạt",
      note: "Không tính quà khởi nghiệp và hạt từ tưới cây.",
    };
    const perGame = games.map<View>((g) => {
      const b = loaded[g.game];
      const percent = g.unit === "%";
      return {
        id: g.game, name: g.name, ...GAME_UI[g.game], players: b && b !== "error" ? b.players : g.players, error: b === "error",
        rows: b && b !== "error" ? b.rows.map((r) => ({ rank: r.rank, machine: r.machine, name: r.name, me: r.me, level: r.level, title: r.title, streak: r.streak, plays: r.machine ? null : r.plays, value: r.best, frame: r.frame })) : null,
        valueHead: percent ? "Lợi nhuận cao nhất" : g.unit === "điểm" ? "Điểm cao nhất" : g.unit === "m" ? "Quãng đường xa nhất" : "Phiếu đúng",
        fmt: percent ? fmtPct2 : fmtInt, unitWord: percent ? "điểm lợi nhuận" : g.unit === "điểm" || g.unit === "m" ? g.unit : "phiếu",
        note: "Kết quả của các trò chạy ở trình duyệt do người chơi tự báo.",
      };
    });
    return [weekly, ...perGame];
  }, [rows, games, loaded]);

  const view = views.find((v) => v.id === active) ?? views[0];

  return (
    <section aria-labelledby="arcade-boards" className="flex w-full flex-col gap-4">
      <h2 id="arcade-boards" className="m-0 border-b border-line pb-3 text-xl font-bold text-fg sm:text-2xl">Bảng xếp hạng</h2>
      <div className="grid items-start gap-4 lg:grid-cols-[32%_minmax(0,1fr)]">
        <nav aria-label="Chọn bảng xếp hạng" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
          {views.map((v) => <Selector key={v.id} v={v} on={v.id === active} onClick={() => setActive(v.id)} from={from} />)}
        </nav>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="min-w-0">
            <Arena v={view} from={from} />
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- cột trái

function myRank(v: View): number | null {
  return v.rows?.find((r) => r.me)?.rank ?? null;
}

function RankBadge({ v }: { v: View }) {
  if (v.rows === null && !v.error) return <Skeleton className="h-6 w-14 rounded-full" />;
  const rank = myRank(v);
  if (rank == null) {
    return <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-faint">{v.id === WEEKLY ? "Chưa lên bảng" : v.error ? "—" : "Chưa đấu"}</span>;
  }
  const medal = MEDAL[rank - 1];
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 font-mono text-xs font-bold tabular-nums"
      style={medal ? { color: medal, background: `color-mix(in srgb, ${medal} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${medal} 45%, transparent)` } : undefined}
      aria-label={`Hạng của bạn ${rank}`}>
      <span className={cx(!medal && "rounded-full bg-sunken px-0.5 text-fg-2")}>#{fmtInt(rank)}</span>
    </span>
  );
}

function Selector({ v, on, onClick }: { v: View; on: boolean; onClick: () => void; from: string }) {
  const Icon = v.icon;
  return (
    <button type="button" onClick={onClick} aria-current={on ? "true" : undefined}
      className={cx("game-card relative flex min-w-[220px] shrink-0 cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors lg:min-w-0 lg:shrink",
        on ? "" : "opacity-85 hover:opacity-100")}>
      {on && <motion.span layoutId="board-active" className="pointer-events-none absolute inset-0 rounded-xl" transition={{ type: "spring", stiffness: 420, damping: 36 }}
        style={{ boxShadow: `inset 0 0 0 1.5px ${v.color}, 0 0 22px -8px ${v.color}`, background: `color-mix(in srgb, ${v.color} 9%, transparent)` }} />}
      <span className="relative grid size-10 shrink-0 place-items-center rounded-xl" style={{ color: v.color, background: `color-mix(in srgb, ${v.color} 14%, transparent)` }}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">{v.name}</span>
        <span className="block text-xs text-muted tabular-nums">{fmtInt(v.players)} người chơi</span>
      </span>
      <span className="relative shrink-0"><RankBadge v={v} /></span>
    </button>
  );
}

// ---------------------------------------------------------------- cột phải

/** Thời điểm reset Bảng Vàng: cuối Chủ Nhật của tuần bắt đầu từ `from` (23:59:59 giờ máy). */
function weekEnd(from: string): number {
  const d = new Date(`${from}T00:00:00`);
  d.setDate(d.getDate() + 6);
  d.setHours(23, 59, 59, 0);
  return d.getTime();
}

function Countdown({ from }: { from: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = weekEnd(from);
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const t = window.setInterval(tick, 30_000);
    return () => window.clearInterval(t);
  }, [from]);
  if (left == null || Number.isNaN(left)) return <span className="invisible">00 ngày 00 giờ</span>;
  const days = Math.floor(left / 86_400_000);
  const hours = Math.floor((left % 86_400_000) / 3_600_000);
  const mins = Math.floor((left % 3_600_000) / 60_000);
  return <span className="font-mono tabular-nums">{days > 0 ? `${days} ngày ${hours} giờ` : `${hours} giờ ${mins} phút`}</span>;
}

function Avatar({ level, size, ring, frame }: { level: number; size: string; ring?: string; frame: string | null }) {
  const inner = (
    <span className={cx("grid shrink-0 place-items-center rounded-full bg-sunken text-pos", size)} aria-hidden
      style={ring && !frame ? { color: ring, boxShadow: `0 0 0 2px ${ring}, 0 0 18px -4px ${ring}` } : undefined}>
      <LevelEmblem level={level} className="size-[85%]" />
    </span>
  );
  return frame ? <AvatarFrame frame={frame} className={ring ? "my-3.5 sm:my-4.5" : "mx-1.5 my-2"}>{inner}</AvatarFrame> : inner;
}

function Arena({ v, from }: { v: View; from: string }) {
  const Icon = v.icon;
  const rows = v.rows;
  const me = rows?.find((r) => r.me) ?? null;
  const weekly = v.id === WEEKLY;

  return (
    <div className="game-card-hi flex flex-col gap-5 rounded-2xl p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ color: v.color, background: `color-mix(in srgb, ${v.color} 14%, transparent)` }}>
            <Icon className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="m-0 truncate text-lg font-bold text-fg">{v.name}</h3>
            <p className="m-0 text-xs text-muted">
              {weekly
                ? <>Chu kỳ tuần từ {fmtDate(from)} · Reset Chủ Nhật 23:59 · còn <Countdown from={from} /></>
                : <>Xếp theo {v.valueHead.toLowerCase()} · <span className="tabular-nums">{fmtInt(v.players)}</span> người chơi</>}
            </p>
          </div>
        </div>
        <Link href={v.href} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold text-bg no-underline transition-transform hover:-translate-y-0.5 active:translate-y-0"
          style={{ background: v.color }}>
          Chơi ngay để leo hạng <ArrowRight className="size-4" aria-hidden />
        </Link>
      </header>

      {v.error ? (
        <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg-soft px-3 py-2 text-sm text-neg">Không tải được bảng xếp hạng này. Chọn lại bảng hoặc tải lại trang để thử lại.</p>
      ) : rows === null ? (
        <Skeleton className="h-[420px] rounded-2xl" />
      ) : (
        <>
          <Podium rows={rows} v={v} />
          <RankList rows={rows.slice(3)} v={v} />
          {rows.length === 0 && <p className="m-0 text-center text-sm text-muted">{weekly ? "Tuần này chưa ai gieo hạt. Chơi một ván để lên bảng!" : "Chưa ai chơi trò này. Chơi một ván để lên bảng!"}</p>}
          <YourBar me={me} rows={rows} v={v} />
        </>
      )}
      <p className="m-0 text-xs text-muted">Tên hiển thị là biệt danh ở mục Giải đấu. {v.note}{rows?.some((r) => r.machine) && " Dòng có nhãn Máy là điểm mốc do hệ thống đặt sẵn, không tính hạng và số người chơi."}</p>
    </div>
  );
}

function Podium({ rows, v }: { rows: Row[]; v: View }) {
  // Thứ tự hiển thị 2 - 1 - 3; ô thiếu người vẫn giữ chỗ để bục không vỡ
  const slots = [1, 0, 2].map((i) => ({ i, row: rows[i] ?? null }));
  return (
    <ol className="m-0 grid list-none grid-cols-3 items-end gap-2 p-0 sm:gap-4" aria-label="Top 3">
      {slots.map(({ i, row }) => <PodiumCard key={i} place={i} row={row} v={v} />)}
    </ol>
  );
}

function PodiumCard({ place, row, v }: { place: number; row: Row | null; v: View }) {
  const machine = row?.machine ?? false;
  const medal = machine ? "var(--color-line-strong)" : MEDAL[place];      // máy không có huy chương
  const first = place === 0;
  const pad = first ? "pt-5 pb-5" : place === 1 ? "pt-4 pb-4 sm:mt-6" : "pt-3 pb-3 sm:mt-10";
  if (!row) {
    return (
      <li className={cx("flex min-h-[150px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line px-2 text-center", first ? "sm:min-h-[220px]" : "sm:min-h-[180px]")}>
        <span className="font-mono text-lg font-bold text-faint tabular-nums">#{place + 1}</span>
        <span className="text-xs text-muted">Chỗ trống, chờ bạn</span>
      </li>
    );
  }
  return (
    <motion.li initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: first ? 0.12 : place * 0.06, duration: 0.28 }}
      className={cx("relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1.5 text-center sm:px-3", pad)}
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${medal} ${first ? 18 : 11}%, var(--color-game-elev-1)), var(--color-game-elev-1))`,
        boxShadow: `inset 0 0 0 ${first ? 1.5 : 1}px color-mix(in srgb, ${medal} ${first ? 80 : 55}%, transparent), 0 16px 32px -22px ${medal}`,
      }}>
      {first && !machine && <Crown className="size-6" style={{ color: medal }} aria-label="Hạng 1" />}
      {machine && <MachineTag />}
      {!first && !machine && <span className="font-mono text-sm font-bold tabular-nums" style={{ color: medal }}>#{place + 1}</span>}
      <Avatar level={row.level} size={first ? "size-14 sm:size-16" : "size-11 sm:size-12"} ring={medal} frame={row.frame} />
      <p className="m-0 w-full truncate text-sm font-bold text-fg">{row.name}{row.me && <span className="ml-1 rounded-full bg-pos/15 px-1.5 text-[10px] font-semibold text-pos">Bạn</span>}</p>
      <p className="m-0 w-full truncate text-[11px] text-muted">{machine ? "Không tính hạng" : `Cấp ${row.level} · ${row.title}`}</p>
      <span className={cx("inline-flex items-center gap-1 font-mono text-xs text-fg-2 tabular-nums", machine && "invisible")}>
        <Flame className={cx("size-3.5", row.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />{fmtInt(row.streak)}
      </span>
      <p className={cx("m-0 font-mono font-bold tabular-nums", first ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl")} style={{ color: machine ? "var(--color-fg-2)" : medal }}>{v.fmt(row.value)}</p>
      <p className="m-0 text-[11px] text-muted">{v.valueHead}</p>
    </motion.li>
  );
}

function RankList({ rows, v }: { rows: Row[]; v: View }) {
  if (rows.length === 0) return null;
  const hasPlays = rows.some((r) => r.plays != null);
  const cols = "flex items-center gap-3";
  return (
    <div className="rounded-xl bg-sunken/50 px-2 py-1 sm:px-3">
      <div className={cx(cols, "border-b border-line py-2 text-xs text-muted")}>
        <span className="w-8 shrink-0 text-center">Hạng</span>
        <span className="min-w-0 flex-1 pl-[52px]">Người chơi</span>
        <span className="hidden w-16 shrink-0 text-right sm:block">Chuỗi ngày</span>
        {hasPlays && <span className="hidden w-14 shrink-0 text-right sm:block">Số ván</span>}
        <span className="w-24 shrink-0 text-right">{v.valueHead}</span>
      </div>
      <ol className="m-0 flex list-none flex-col p-0">
        {rows.map((r, i) => (
          <motion.li key={`${r.rank}-${r.name}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 8) * 0.025, duration: 0.2 }}
            className={cx(cols, "my-0.5 rounded-lg border-b border-line/60 px-1 py-2.5 last:border-b-0", r.me && "border-transparent bg-game-elev-2 shadow-[0_0_0_1.5px_var(--color-pos),0_0_22px_-8px_var(--color-pos)]")}>
            <span className="w-8 shrink-0 text-center font-mono text-sm font-bold text-fg-2 tabular-nums">{r.rank == null ? "–" : fmtInt(r.rank)}</span>
            <Avatar level={r.level} size="size-10" frame={r.frame} />
            <div className="min-w-0 flex-1">
              <p className="m-0 flex items-center gap-1.5 text-sm font-semibold text-fg">
                <span className="truncate">{r.name}</span>
                {r.me && <span className="shrink-0 rounded-full bg-pos/15 px-1.5 text-[11px] font-normal text-pos">Bạn</span>}
              </p>
              {r.machine
                ? <p className="m-0 mt-0.5 flex"><MachineTag /></p>
                : <p className="m-0 truncate text-xs text-muted">Cấp {r.level} · {r.title}</p>}
            </div>
            <span className="hidden w-16 shrink-0 items-center justify-end gap-1 font-mono text-sm text-fg-2 tabular-nums sm:inline-flex">
              {r.machine ? "—" : <><Flame className={cx("size-3.5", r.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />{fmtInt(r.streak)}</>}
            </span>
            {hasPlays && <span className="hidden w-14 shrink-0 text-right font-mono text-sm text-fg-2 tabular-nums sm:block">{r.plays == null ? "—" : fmtInt(r.plays)}</span>}
            <span className="w-24 shrink-0 text-right font-mono text-sm font-bold text-pos tabular-nums">{v.fmt(r.value)}</span>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

/** Thanh ghim đáy khung: hạng hiện tại, giá trị và gợi ý khoảng cách tới hạng liền trên. */
function YourBar({ me, rows, v }: { me: Row | null; rows: Row[]; v: View }) {
  let hint: string;
  if (!me) {
    hint = v.id === WEEKLY ? "Chơi một ván để có tên trên Bảng Vàng tuần này." : "Chơi một ván để có hạng ở bảng này.";
  } else if (me.rank == null || me.rank === 1) {
    hint = "Bạn đang dẫn đầu bảng này.";
  } else {
    const rank = me.rank;
    const above = rows.find((r) => r.rank === rank - 1);
    if (!above) hint = `Bạn đứng hạng ${fmtInt(rank)}.`;
    else {
      const gap = above.value - me.value;
      const amount = v.unitWord.startsWith("điểm lợi") ? fmtPct2(gap).replace(/^\+/, "") : `${fmtInt(gap + 1)} ${v.unitWord}`;
      hint = `Còn thiếu ${amount} để vượt hạng ${fmtInt(rank - 1)}.`;
    }
  }
  return (
    <div className="sticky bottom-2 z-10 flex items-center gap-3 rounded-xl border border-pos/50 bg-game-elev-2 px-3 py-2.5 shadow-[0_10px_28px_-10px_var(--color-game-shadow),0_0_20px_-8px_var(--color-pos)] sm:px-4">
      <Trophy className="size-5 shrink-0 text-pos" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-sm font-semibold text-fg">
          Vị trí của bạn{me && <> · <span className="font-mono tabular-nums">#{fmtInt(me.rank ?? 1)}</span></>}
        </p>
        <p className="m-0 truncate text-xs text-muted">{hint}</p>
      </div>
      {me && <span className="shrink-0 font-mono text-base font-bold text-pos tabular-nums">{v.fmt(me.value)}</span>}
    </div>
  );
}
