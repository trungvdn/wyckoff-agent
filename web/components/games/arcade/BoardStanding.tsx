"use client";

// Thẻ "Vị trí của bạn" cạnh Bảng Vàng ở tab Bảng xếp hạng (#103), chỉ hiện từ màn `lg`: hạng của mình nếu có trong top 5,
// khoảng cách Hạt Mầm tới hạng trên (chênh lệch hai số API trả về), nhiệm vụ hôm nay còn làm được và nút sang tab Trò chơi.
// Không có số liệu ngoài `/api/games/lobby`: chưa vào top 5 thì chỉ nói ngưỡng hạng 5, không đoán hạng thật.
import { ArrowRight, Check, Flame, Medal, Sprout, Target } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import type { BoardRow, Quest, SeedWallet } from "@/lib/games/arcade";

const TOP = 5;

/** Thứ Hai tuần sau (ngày bảng mới) từ ngày bắt đầu tuần `YYYY-MM-DD`. */
function nextMonday(from: string): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

function standing(rows: BoardRow[]): { rank: string; line: string } {
  const me = rows.find((r) => r.me);
  if (me) {
    if (me.rank === 1) {
      const next = rows[1];
      return { rank: "#1", line: next ? `Bạn đang dẫn đầu, hơn hạng 2 là ${fmtInt(me.seeds - next.seeds)} Hạt Mầm.` : "Bạn đang dẫn đầu tuần này." };
    }
    const above = rows[me.rank - 2];
    return { rank: `#${me.rank}`, line: `Gieo thêm ${fmtInt(above.seeds - me.seeds + 1)} Hạt Mầm để vượt hạng ${me.rank - 1}.` };
  }
  if (rows.length < TOP) {
    return { rank: "Chưa có tên", line: `Bảng còn ${fmtInt(TOP - rows.length)} chỗ trống: một ván có thưởng là đủ để có tên.` };
  }
  return { rank: "Ngoài top 5", line: `Hạng 5 đang có ${fmtInt(rows[TOP - 1].seeds)} Hạt Mầm tuần này. Gieo nhiều hơn để vào bảng.` };
}

export function BoardStanding({ rows, from, wallet, quests, onPlay, onLobby, className }: {
  rows: BoardRow[]; from: string; wallet: SeedWallet; quests: Quest[];
  /** Sang tab Trò chơi / tab Sảnh (nhận thưởng nhiệm vụ). */
  onPlay: () => void; onLobby: () => void; className?: string;
}) {
  const s = standing(rows);
  const mine = rows.some((r) => r.me);
  return (
    <section aria-labelledby="arcade-standing" className={cx("flex-col gap-4 rounded-2xl border border-line bg-surface p-5", className)}>
      <header className="flex items-center justify-between gap-2">
        <h2 id="arcade-standing" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg"><Medal className="size-4 text-pos" aria-hidden />Vị trí của bạn</h2>
        <span className="text-xs text-muted">Bảng mới từ thứ Hai {fmtDate(nextMonday(from))}</span>
      </header>

      <div className={cx("flex items-center gap-4 rounded-xl border px-4 py-3", mine ? "border-pos/50 bg-pos/5" : "border-dashed border-line bg-sunken/60")}>
        <span className={cx("font-mono text-[28px] leading-none font-bold tabular-nums", mine ? "text-pos" : "text-fg-2 text-xl")}>{s.rank}</span>
        <p className="m-0 min-w-0 text-sm text-fg-2">{s.line}</p>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-raised px-3 py-2">
          <dt className="text-muted">Cấp bậc</dt>
          <dd className="m-0 mt-0.5 truncate text-[13px] font-semibold text-fg">Cấp {wallet.level} · {wallet.title}</dd>
        </div>
        <div className="rounded-lg bg-raised px-3 py-2">
          <dt className="text-muted">Chuỗi ngày chơi</dt>
          <dd className="m-0 mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-fg">
            <Flame className={cx("size-3.5", wallet.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />
            <span className="font-mono tabular-nums">{fmtInt(wallet.streak)}</span> ngày
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2">
        <h3 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-fg"><Target className="size-3.5 text-medal-gold" aria-hidden />Gieo thêm hạt hôm nay</h3>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {quests.map((q) => (
            <li key={q.id} className="flex items-center gap-2 text-[13px]">
              <span className={cx("min-w-0 flex-1 truncate", q.claimed ? "text-muted line-through" : "text-fg-2")}>{q.title}</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-xs font-semibold text-medal-gold tabular-nums"><Sprout className="size-3" aria-hidden />+{fmtInt(q.seeds)}</span>
              {q.claimed ? (
                <span className="inline-flex w-24 shrink-0 items-center justify-end gap-1 text-xs text-pos"><Check className="size-3.5" aria-hidden />Đã nhận</span>
              ) : q.done ? (
                <button type="button" onClick={onLobby} className="w-24 shrink-0 cursor-pointer bg-transparent text-right text-xs font-semibold text-pos hover:underline">Nhận ở Sảnh</button>
              ) : (
                <Link href={q.href} className="w-24 shrink-0 text-right text-xs font-semibold text-fg-2 hover:text-pos">Làm ngay →</Link>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Button onClick={onPlay} className="mt-auto inline-flex h-10 items-center justify-center gap-1.5">
        Chọn trò chơi để gieo hạt<ArrowRight className="size-4" aria-hidden />
      </Button>
    </section>
  );
}
