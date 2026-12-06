"use client";

// Bảng Vàng Gieo Hạt tuần này (#103): top 5 Hạt Mầm nhận từ thứ Hai (không tính quà khởi nghiệp, đổi quà), cấp bậc và
// chuỗi ngày chơi. Tên là biệt danh của mục Giải đấu, không có email hay tên đăng nhập.
import { Crown, Flame, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import type { BoardRow } from "@/lib/games/arcade";

const MEDAL = ["text-medal-gold", "text-fg-2", "text-medal-gold/70"];

export function WeeklyBoard({ rows, from }: { rows: BoardRow[]; from: string }) {
  return (
    <section aria-labelledby="arcade-board" className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 id="arcade-board" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg"><Crown className="size-4 text-medal-gold" aria-hidden />Bảng Vàng Gieo Hạt tuần này</h2>
        <span className="text-xs text-muted">từ {fmtDate(from)}</span>
      </header>
      {rows.length === 0 ? (
        <p className="m-0 flex flex-1 items-center justify-center rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Tuần này chưa ai gieo hạt. Chơi một ván để lên bảng!
        </p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((r) => (
            <li key={r.rank} className={cx("flex items-center gap-3 rounded-xl border px-3 py-2.5", r.me ? "border-pos/50 bg-pos/5" : "border-line bg-raised")}>
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-full bg-sunken font-mono text-sm font-bold tabular-nums", MEDAL[r.rank - 1] ?? "text-muted")}>{r.rank}</span>
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-[13px] font-semibold text-fg">{r.name}{r.me && <span className="ml-1.5 rounded-full bg-pos/15 px-1.5 text-[11px] text-pos">Bạn</span>}</p>
                <p className="m-0 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <span>Cấp {r.level} · {r.title}</span>
                  <span className="inline-flex items-center gap-0.5"><Flame className={cx("size-3", r.streak > 0 ? "text-medal-gold" : "text-faint")} aria-hidden />{fmtInt(r.streak)} ngày</span>
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-sm font-bold text-pos tabular-nums"><Sprout className="size-3.5" aria-hidden />{fmtInt(r.seeds)}</span>
            </li>
          ))}
          {/* Màn rộng: giữ chỗ tới hạng 5 để bảng không trống và mời giành chỗ; màn hẹp giữ như cũ */}
          {Array.from({ length: Math.max(0, 5 - rows.length) }, (_, i) => rows.length + i + 1).map((rank) => (
            <li key={`trong-${rank}`} aria-hidden className="hidden items-center gap-3 rounded-xl border border-dashed border-line px-3 py-2.5 lg:flex">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sunken font-mono text-sm font-bold text-faint tabular-nums">{rank}</span>
              <p className="m-0 flex-1 text-[13px] text-muted">Còn trống: chơi một ván có thưởng để giành chỗ</p>
              <Sprout className="size-3.5 text-faint" aria-hidden />
            </li>
          ))}
        </ol>
      )}
      <p className="m-0 mt-auto text-xs text-muted">Tên hiển thị là biệt danh ở mục Giải đấu. Không tính quà khởi nghiệp và Hạt Mầm đã đổi quà.</p>
    </section>
  );
}
