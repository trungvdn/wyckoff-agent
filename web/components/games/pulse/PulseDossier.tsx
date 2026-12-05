// Cột trái của bàn dự đoán (#103), cùng kiểu hồ sơ của Thám Tử Báo Cáo Tài Chính: bìa "Hồ sơ phiên", bản tin 3 dòng do server
// viết từ số liệu, dòng liên quan tới câu đang mở được viền vàng, và bảng diễn biến 4 nhóm ngành phiên hôm nay.
import { FolderOpen, ScrollText } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtPct2 } from "@/lib/format";
import type { PulseQuestion, PulseQuestionId, PulseView } from "@/lib/games/pulse";

/** Dòng bản tin gắn với từng câu: VN-Index, thanh khoản, nhóm ngành (thứ tự dòng do server viết). */
const LINE_OF: Record<PulseQuestionId, number> = { index: 0, volume: 1, sector: 2 };

export function PulseDossier({ bulletin, questions, focus, day }: {
  bulletin: PulseView["bulletin"];
  questions: PulseQuestion[];
  /** Câu đang mở; null ở bước xem lại */
  focus: PulseQuestionId | null;
  /** Phiên được dự đoán */
  day: string;
}) {
  const sectors = questions.find((q) => q.id === "sector")?.options ?? [];
  return (
    <section aria-label="Hồ sơ phiên hôm nay" className="relative flex animate-game-rise flex-col overflow-hidden rounded-xl border border-line bg-linear-to-b from-surface to-sunken">
      <header className="flex items-start gap-3 border-b border-line px-3 py-3 sm:px-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-pos/40 bg-pos/10 text-pos">
          <FolderOpen className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-mono text-xs font-semibold tracking-wider text-pos">HỒ SƠ PHIÊN {bulletin ? fmtDate(bulletin.day) : "—"}</p>
          <h2 className="m-0 text-base leading-snug font-bold text-fg sm:text-lg">Dữ kiện để dự đoán phiên {fmtDate(day)}</h2>
          <p className="m-0 mt-0.5 text-[13px] leading-relaxed text-fg-2">Số liệu phiên gần nhất từ giá đóng cửa đã đồng bộ. &ldquo;Hôm nay&rdquo; trong câu hỏi là phiên này.</p>
        </div>
      </header>

      <div className="flex flex-col gap-4 px-3 py-3 sm:px-4">
        <div className="rounded-lg border border-medal-gold/30 bg-medal-gold/5 px-3 py-2.5">
          <p className="m-0 mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-medal-gold uppercase">
            <ScrollText className="size-3.5" aria-hidden /> Bản tin phiên
          </p>
          {bulletin ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] leading-relaxed text-fg">
              {bulletin.items.map((t, i) => {
                const hot = focus != null && LINE_OF[focus] === i;
                return (
                  <li key={t} className={cx("flex gap-2 rounded-md px-2 py-1 transition-colors duration-200",
                    hot ? "bg-medal-gold/10 ring-1 ring-medal-gold/60" : "ring-1 ring-transparent")}>
                    <span aria-hidden className={cx("mt-[7px] size-1.5 shrink-0 rounded-full", hot ? "bg-medal-gold" : "bg-faint")} />
                    <span className={hot ? "font-semibold" : undefined}>{t}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0 text-[13px] text-muted">Chưa có số liệu phiên gần nhất trong hệ thống.</p>
          )}
        </div>

        <div className={cx("rounded-lg px-1 transition-colors duration-200", focus === "sector" && "ring-1 ring-medal-gold/60")}>
          <div className="mb-1.5 flex items-center justify-between gap-3 px-2 pt-1 text-xs text-muted">
            <span className="font-semibold text-fg-2">Nhóm ngành phiên {bulletin ? fmtDate(bulletin.day) : "—"}</span>
            <span>Thay đổi giá bình quân</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 pb-1">
            {sectors.map((s) => {
              const v = bulletin?.sectors[s.id] ?? null;
              const width = v == null ? 0 : Math.min(100, Math.abs(v) * 25);
              return (
                <li key={s.id} className="grid grid-cols-[minmax(0,7.5rem)_1fr_4.5rem] items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-raised/60">
                  <span className="truncate text-fg">{s.label}</span>
                  <span className="relative h-2 rounded-full bg-raised">
                    <span className={cx("absolute inset-y-0 left-0 rounded-full", v == null ? "" : v > 0 ? "bg-pos" : v < 0 ? "bg-neg" : "bg-ref")}
                      style={{ width: `${width}%` }} />
                  </span>
                  <span className={cx("text-right font-mono font-semibold tabular-nums", v == null ? "text-muted" : v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ref")}>{fmtPct2(v)}</span>
                </li>
              );
            })}
          </ul>
          <p className="m-0 px-2 pb-1 text-xs text-faint">Mỗi nhóm là rổ mã đại diện; câu 2 chấm theo nhóm có giá trị giao dịch tăng mạnh nhất phiên mai.</p>
        </div>
      </div>
    </section>
  );
}
