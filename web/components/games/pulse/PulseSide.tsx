// Cột phải của Dự Đoán Phiên Mai (#103): bảng Tiên Tri Tuần (Top 5 theo tỷ lệ câu đúng, chỉ biệt danh) và lịch sử 5 phiếu
// gần nhất. Số liệu do server tính; bảng mẫu chỉ có ở máy phát triển và luôn ghi rõ.
import { Crown, History, Medal, Trophy } from "lucide-react";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt } from "@/lib/format";
import type { PulseBoardRow, PulseView } from "@/lib/games/pulse";

const RANK_TONE = ["text-medal-gold", "text-medal-silver", "text-medal-bronze"];

export function PulseLeaderboard({ board }: { board: PulseView["board"] }) {
  const title = board.week === "this" ? "Tiên Tri Tuần" : "Tiên Tri Tuần trước";
  return (
    <Card labelledBy="pulse-board">
      <div className="flex items-center justify-between gap-2">
        <h2 id="pulse-board" className="m-0 flex items-center gap-2 text-sm font-semibold text-fg">
          <Trophy aria-hidden className="size-4 text-medal-gold" />{title}
        </h2>
        <span className="text-xs text-muted">từ {fmtDate(board.from)}</span>
      </div>
      {board.rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa có phiên nào được chấm trong tuần. Bảng cập nhật sau 15:15 mỗi phiên.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {board.rows.map((r) => <BoardRow key={`${r.rank}-${r.name}`} row={r} />)}
          {board.me && <><li aria-hidden className="text-center text-xs text-faint">…</li><BoardRow row={board.me} /></>}
        </ol>
      )}
      <p className="m-0 text-xs text-faint">
        {board.sample ? "Số liệu mẫu (máy phát triển). " : ""}Xếp theo tỷ lệ câu đúng trong tuần, cần đủ số phiên đã chấm. Tên là biệt danh
        giải đấu, chưa đặt thì ẩn danh.
      </p>
    </Card>
  );
}

function BoardRow({ row }: { row: PulseBoardRow }) {
  const top = row.rank <= 3;
  return (
    <li className={cx("flex items-center gap-3 rounded-lg px-2.5 py-2", row.me ? "border border-pos/50 bg-pos/10" : "bg-raised/50")}>
      <span className={cx("grid w-6 shrink-0 place-items-center font-mono text-sm font-bold", top ? RANK_TONE[row.rank - 1] : "text-muted")}>
        {row.rank === 1 ? <Crown aria-label="Hạng 1" className="size-4" /> : top ? <Medal aria-label={`Hạng ${row.rank}`} className="size-4" /> : row.rank}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-fg" title={row.name}>{row.name}{row.me && <span className="text-pos"> (bạn)</span>}</span>
      <span className="text-right">
        <span className="block font-mono text-sm font-bold text-fg tabular-nums">{fmtInt(row.pct)}%</span>
        <span className="block font-mono text-[11px] text-muted tabular-nums">{fmtInt(row.correct)}/{fmtInt(row.total)} câu</span>
      </span>
    </li>
  );
}

export function PulseHistory({ history }: { history: PulseView["history"] }) {
  return (
    <Card labelledBy="pulse-history">
      <h2 id="pulse-history" className="m-0 flex items-center gap-2 text-sm font-semibold text-fg">
        <History aria-hidden className="size-4 text-game-accent" />5 phiên dự đoán gần nhất
      </h2>
      {history.length === 0 ? (
        <p className="m-0 text-sm text-muted">Bạn chưa gieo phiếu nào. Phiếu đầu tiên mở chuỗi điểm danh.</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-medium">Phiên</th><th className="py-1 font-medium">Đoán đúng</th>
              <th className="py-1 text-right font-medium">Hạt Mầm</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.day} className="border-t border-line">
                <td className="py-2 font-mono tabular-nums">{fmtDateShort(h.day)}</td>
                <td className="py-2">
                  {h.resolved ? <Dots n={h.correct ?? 0} /> : <span className="text-xs text-muted">Chờ kết quả</span>}
                </td>
                <td className={cx("py-2 text-right font-mono font-semibold tabular-nums", h.resolved && h.seeds ? "text-medal-gold" : "text-muted")}>
                  {h.resolved ? `+${fmtInt(h.seeds ?? 0)}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Dots({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Đúng ${n}/3 câu`}>
      {[0, 1, 2].map((i) => <span key={i} aria-hidden className={cx("size-2 rounded-full", i < n ? "bg-pos" : "bg-line-strong")} />)}
      <span className="font-mono text-xs text-fg-2 tabular-nums">{n}/3</span>
    </span>
  );
}
