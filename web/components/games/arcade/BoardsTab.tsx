"use client";

// Tab Bảng xếp hạng của Sảnh Gieo Hạt (#103), hai màn trong cùng một tab:
// 1. Danh sách loại bảng xếp hạng (mỗi dòng: biểu tượng, tên, số người chơi, mũi tên): Bảng Vàng tuần và bảng từng trò chơi.
// 2. Bấm một dòng thì chỉ còn một bảng xếp hạng duy nhất, nút mũi tên quay lại danh sách.
// Bảng Vàng tuần (top 5) có sẵn trong `/api/games/lobby`; bảng từng trò chơi tải khi mở từ `/api/games/boards/{trò}` (top 20,
// kèm dòng của mình nếu ngoài top). Tên là biệt danh của mục Giải đấu, không có email hay tên đăng nhập.
import { ArrowLeft, ChevronRight, Crown, Flame, Sprout, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getGameBoard } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct2 } from "@/lib/format";
import type { BoardRow, GameBoard, GameBoardInfo } from "@/lib/games/arcade";

const WEEKLY = "tuan";
const MEDAL = ["text-medal-gold", "text-fg-2", "text-medal-gold/70"];
const rankTone = (rank: number) => MEDAL[rank - 1] ?? "text-muted";

export function BoardsTab({ rows, from, games }: { rows: BoardRow[]; from: string; games: GameBoardInfo[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const info = games.find((g) => g.game === open) ?? null;

  if (open === WEEKLY) return <Detail title="Bảng Vàng Gieo Hạt tuần này" sub={`${fmtInt(rows.length)} người chơi · Hạt Mầm nhận từ ${fmtDate(from)}`} onBack={() => setOpen(null)}
    note="Tên hiển thị là biệt danh ở mục Giải đấu. Không tính quà khởi nghiệp và Hạt Mầm đã đổi quà.">
    <Table head="Hạt Mầm" extra="Chuỗi ngày" empty="Tuần này chưa ai gieo hạt. Chơi một ván để lên bảng!"
      items={rows.map((r) => ({ rank: r.rank, name: r.name, me: r.me, level: r.level, title: r.title,
        extra: <><Flame className={cx("size-3.5", r.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />{fmtInt(r.streak)}</>,
        value: <><Sprout className="size-3.5" aria-hidden />{fmtInt(r.seeds)}</> }))} />
  </Detail>;

  if (info) return <GameDetail info={info} onBack={() => setOpen(null)} />;

  return (
    <section aria-labelledby="arcade-boards" className="mx-auto flex w-full max-w-[960px] flex-col gap-4">
      <h2 id="arcade-boards" className="m-0 border-b border-line pb-3 text-xl font-bold text-fg sm:text-2xl">Bảng xếp hạng</h2>
      <div className="mx-auto w-full max-w-[540px] rounded-2xl border border-line bg-surface px-4 py-2 sm:px-5">
        <div className="flex items-center justify-between border-b border-line py-3 text-sm text-muted">
          <span>Loại bảng</span><span className="text-xs">Hạng</span>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          <Entry icon={<Crown className="size-5" aria-hidden />} name="Bảng Vàng Gieo Hạt tuần này" players={rows.length} onClick={() => setOpen(WEEKLY)} />
          {games.map((g) => (
            <Entry key={g.game} icon={<Trophy className="size-5" aria-hidden />} name={g.name} players={g.players} onClick={() => setOpen(g.game)} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function Entry({ icon, name, players, onClick }: { icon: React.ReactNode; name: string; players: number; onClick: () => void }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 bg-transparent py-3.5 text-left hover:bg-raised/60">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-medal-gold">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-fg">{name}</span>
          <span className="block text-xs text-muted">{fmtInt(players)} người chơi</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-2" aria-hidden />
      </button>
    </li>
  );
}

function GameDetail({ info, onBack }: { info: GameBoardInfo; onBack: () => void }) {
  const [board, setBoard] = useState<GameBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    getGameBoard(info.game, ctl.signal).then(setBoard, (e) => {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Không tải được bảng xếp hạng.");
    });
    return () => ctl.abort();
  }, [info.game]);

  const percent = info.unit === "%";
  const fmt = (v: number) => (percent ? fmtPct2(v) : fmtInt(v));
  const head = percent ? "Lợi nhuận cao nhất" : info.unit === "điểm" ? "Điểm cao nhất" : "Phiếu đúng";
  return (
    <Detail title={info.name} sub={`${fmtInt(board?.players ?? info.players)} người chơi`} onBack={onBack}
      note="Tên hiển thị là biệt danh ở mục Giải đấu. Kết quả của các trò chạy ở trình duyệt do người chơi tự báo.">
      {error ? <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg-soft px-3 py-2 text-sm text-neg">{error}</p>
        : !board ? <Skeleton className="h-[260px] rounded-2xl" />
        : <Table head={head} extra="Số ván" empty="Chưa ai chơi trò này. Chơi một ván để lên bảng!"
            items={board.rows.map((r) => ({ rank: r.rank, name: r.name, me: r.me, level: r.level, title: r.title,
              extra: <>{fmtInt(r.plays)}</>, value: <>{fmt(r.best)}</> }))} />}
    </Detail>
  );
}

function Detail({ title, sub, note, onBack, children }: { title: string; sub: string; note: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <section aria-labelledby="arcade-board" className="mx-auto flex w-full max-w-[960px] flex-col gap-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line pb-3">
        <button type="button" onClick={onBack} aria-label="Quay lại danh sách bảng xếp hạng"
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center self-center rounded-full bg-transparent text-fg hover:bg-raised">
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <h2 id="arcade-board" className="m-0 text-xl font-bold text-fg sm:text-2xl">{title}</h2>
        <span className="text-sm text-muted">{sub}</span>
      </header>
      {children}
      <p className="m-0 text-xs text-muted">{note}</p>
    </section>
  );
}

type Item = { rank: number; name: string; me: boolean; level: number; title: string; extra: React.ReactNode; value: React.ReactNode };

function Table({ items, head, extra, empty }: { items: Item[]; head: string; extra: string; empty: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-2 sm:px-6">
      <div className="flex items-center gap-3 border-b border-line py-3 text-xs text-muted">
        <span className="w-8 shrink-0 text-center">Hạng</span>
        <span className="min-w-0 flex-1 pl-[52px]">Người chơi</span>
        <span className="hidden w-20 shrink-0 text-right sm:block">{extra}</span>
        <span className="w-28 shrink-0 text-right">{head}</span>
      </div>
      {items.length === 0 ? (
        <p className="m-0 px-4 py-10 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {items.map((r) => (
            <li key={`${r.rank}-${r.name}`} className={cx("flex items-center gap-3 border-b border-line py-3 last:border-b-0", r.me && "bg-pos/5")}>
              <span className={cx("w-8 shrink-0 text-center font-mono text-sm font-bold tabular-nums", rankTone(r.rank))}>{fmtInt(r.rank)}</span>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-xs font-bold text-pos tabular-nums" aria-hidden>{r.level}</span>
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-sm font-semibold text-fg">{r.name}{r.me && <span className="ml-1.5 rounded-full bg-pos/15 px-1.5 text-[11px] font-normal text-pos">Bạn</span>}</p>
                <p className="m-0 truncate text-xs text-muted">Cấp {r.level} · {r.title}</p>
              </div>
              <span className="hidden w-20 shrink-0 items-center justify-end gap-1 font-mono text-sm text-fg-2 tabular-nums sm:inline-flex">{r.extra}</span>
              <span className="inline-flex w-28 shrink-0 items-center justify-end gap-1 font-mono text-sm font-bold text-pos tabular-nums">{r.value}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
