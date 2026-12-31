"use client";

// Bảng Vàng tuần này ở tab Sảnh chơi (#103): top 5 do server trả trong `/api/games/lobby`; bảng đầy đủ và bảng từng trò ở tab Bảng xếp hạng.
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import type { BoardRow } from "@/lib/games/arcade";
import { LevelEmblem } from "./LevelEmblem";
import { MachineTag } from "./MachineTag";
import { HEAD, HEADING } from "./styles";

export function WeeklyTop({ rows, failed, onMore }: { rows: BoardRow[] | null; failed: boolean; onMore: () => void }) {
  const people = rows?.filter((r) => !r.machine).length ?? 0;
  return (
    <section aria-labelledby="arcade-week">
      <div className={HEAD}>
        <h2 id="arcade-week" className={HEADING}>Bảng Vàng tuần này</h2>
        <button type="button" onClick={onMore} className="min-h-11 cursor-pointer text-sm font-semibold whitespace-nowrap text-pos hover:underline">Xem mọi bảng</button>
      </div>
      <ol className="m-0 list-none p-0 text-[15px] tabular-nums">
        {!rows && failed && <li className="py-3 text-fg-2">Chưa tải được bảng tuần này.</li>}
        {!rows && !failed && [0, 1, 2, 3, 4].map((i) => <li key={i} className="flex h-13 items-center border-line not-first:border-t"><Skeleton className="h-5 w-full" /></li>)}
        {rows?.map((r) => (
          <li key={r.rank ?? r.name} className={cx("grid min-h-13 grid-cols-[22px_minmax(0,1fr)_84px] items-center gap-3.5 border-line not-first:border-t sm:grid-cols-[28px_minmax(0,1fr)_auto_96px]", r.me && "-mx-3 bg-pos/12 px-3")}>
            <span className={cx("font-semibold", r.rank != null && r.rank <= 3 ? "text-medal-gold-fg" : "text-muted")}>{r.rank ?? "–"}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-fg">
              <span className="truncate">{r.name}{r.me && r.name !== "Bạn" && <span className="text-muted"> (bạn)</span>}</span>
              {r.machine && <MachineTag />}
            </span>
            <span className="flex items-center gap-2 text-sm text-muted max-sm:hidden">{!r.machine && <><LevelEmblem level={r.level} className="h-[31px] w-[30px]" />{r.title}</>}</span>
            <b className="text-right font-bold text-fg">{fmtInt(r.seeds)} hạt</b>
          </li>
        ))}
        {rows && !rows.some((r) => r.me) && (
          <li className="flex min-h-13 items-center border-line py-3 text-fg-2 not-first:border-t">
            {people ? "Bạn chưa vào năm hạng đầu. Chơi một ván bất kỳ để thêm Hạt Mầm tuần này." : "Tuần này chưa có người chơi nào. Chơi một ván bất kỳ để đứng hạng 1."}
          </li>
        )}
      </ol>
      {rows?.some((r) => r.machine) && <p className="m-0 pt-2 text-xs text-muted">Dòng có nhãn Máy là điểm mốc do hệ thống đặt sẵn, không tính hạng.</p>}
    </section>
  );
}
