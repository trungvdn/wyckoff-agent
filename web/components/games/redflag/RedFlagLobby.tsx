"use client";

// Sảnh chờ của Thám Tử Báo Cáo Tài Chính (#103), kiểu phòng điều tra: tên, ba con số của lượt, nút Mở hồ sơ ở màn đầu,
// luật chấm; huy hiệu cấp bậc mở khóa theo số vụ phá được nhiều nhất, công cụ điều tra và cách chơi. Hồ sơ là doanh
// nghiệp hư cấu.
import { motion } from "framer-motion";
import { ArrowLeftRight, ArrowRight, BadgeCheck, Boxes, Clock3, FileSearch, FolderSearch, Lock, Search, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { MAGNIFIER_COST, POINTS_PER_SOLVE, RANKS, ROUNDS } from "@/lib/games/redflag";
import { CASE_SECONDS } from "@/lib/games/redflagCases";

const STEPS = [
  "Đọc tài liệu kiểm toán 4 quý và biểu đồ đối chiếu của một doanh nghiệp.",
  `Trong ${CASE_SECONDS} giây, chọn một trong 4 kết luận (phím A–D hoặc 1–4).`,
  "Xem con dấu, dòng bằng chứng được khóa sáng và nhận xét của thanh tra.",
];

const TOOLS = [
  { icon: ArrowLeftRight, title: "Soi chéo dòng tiền và lợi nhuận", text: "Lãi trên sổ có đi kèm tiền thật thu về không?" },
  { icon: Boxes, title: "Kiểm tra tồn kho và phải thu", text: "Hàng nằm kho, tiền khách còn nợ có tăng nhanh hơn doanh thu không?" },
  { icon: FileSearch, title: "Đèn chiếu manh mối", text: "Rê hoặc soi một kết luận để sáng đúng dòng số liệu nó nói tới." },
];

export function RedFlagLobby({ best, bestSolved, onStart }: { best: number; bestSolved: number; onStart: () => void }) {
  const unlocked = RANKS.filter((r) => bestSolved >= r.min).length;
  return (
    <section aria-labelledby="redflag-title" className="game-card-hi relative mx-auto w-full max-w-[1000px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-redflag/15 blur-3xl" />
      <div aria-hidden className="h-1 bg-[repeating-linear-gradient(90deg,var(--color-medal-gold)_0_18px,transparent_18px_26px)] opacity-50" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-redflag/40 bg-game-redflag/10 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-game-redflag uppercase">
              <FolderSearch className="size-3.5" aria-hidden /> Forensic Investigation Hub
            </span>
            <h1 id="redflag-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Thám Tử Báo Cáo Tài Chính</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Lợi nhuận đẹp chưa chắc là doanh nghiệp khỏe. Soi số liệu, tìm điểm mù trước khi hết giờ.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={FolderSearch} value={`${ROUNDS} vụ án`} label="mỗi lượt" />
            <Fact icon={Clock3} value={`${CASE_SECONDS} giây`} label="mỗi vụ" />
            <Fact icon={Sprout} value={`+${fmtInt(ROUNDS * POINTS_PER_SOLVE)}`} label="Hạt Mầm tối đa" tone="text-medal-gold" />
          </ul>

          <div className="flex flex-col gap-2">
            <motion.div whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.98 }}>
              <Button autoFocus onClick={onStart} className="inline-flex h-12 w-full items-center justify-center gap-2 text-base">
                Mở hồ sơ điều tra <ArrowRight className="size-4" aria-hidden />
              </Button>
            </motion.div>
            <p className="m-0 text-center text-sm text-muted">Kỷ lục của bạn: <b className="font-mono text-medal-gold tabular-nums">{fmtInt(best)}</b> Hạt Mầm</p>
          </div>

          <div className="rounded-xl border border-line bg-sunken p-3.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0"><b className="text-fg">Phá án:</b> <span className="tabular-nums">+{POINTS_PER_SOLVE}</span> Hạt Mầm mỗi vụ. Chọn sai hoặc hết giờ: không trừ điểm.</p>
            <p className="m-0 mt-1 flex items-start gap-1.5">
              <Search className="mt-0.5 size-3.5 shrink-0 text-medal-gold" aria-hidden />
              <span><b className="text-fg">Kính lúp</b> (một lần mỗi vụ): loại một phương án sai và viền vàng dòng đáng chú ý; phá án khi đã dùng được <span className="tabular-nums">+{POINTS_PER_SOLVE - MAGNIFIER_COST}</span>.</span>
            </p>
          </div>

          <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Cách chơi">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-medal-gold tabular-nums">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>

        <div className="flex min-w-0 flex-col gap-5 border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="m-0 text-sm font-semibold text-fg">Cấp bậc thám tử</h2>
              <span className="text-xs text-muted tabular-nums">Đã mở {unlocked}/{RANKS.length}</span>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {RANKS.map((r, i) => {
                const open = bestSolved >= r.min;
                return (
                  <motion.li key={r.title} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i }}
                    className={cx("flex items-center gap-3 rounded-xl border p-2.5", open ? "border-game-redflag/45 bg-game-redflag/10" : "border-dashed border-line-strong bg-sunken")}>
                    <span className={cx("grid size-10 shrink-0 place-items-center rounded-full border", open ? "border-game-redflag bg-game-redflag/15 text-game-redflag" : "border-line text-faint")}>
                      {open ? <BadgeCheck className="size-5" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-sm font-bold", open ? "text-fg" : "text-fg-2")}>{r.title}</span>
                      <span className="block text-xs text-muted">{r.need}</span>
                    </span>
                    <span className={cx("shrink-0 text-xs font-semibold", open ? "text-game-redflag" : "text-muted")}>{open ? "Đã mở" : "Chưa mở"}</span>
                  </motion.li>
                );
              })}
            </ol>
          </div>

          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Công cụ điều tra</h2>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {TOOLS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-game-accent/15 text-game-accent"><Icon className="size-[18px]" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-fg">{title}</span>
                    <span className="block text-[13px] leading-relaxed text-fg-2">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="m-0 text-xs leading-relaxed text-muted">
            Hồ sơ là doanh nghiệp hư cấu, số liệu dựng để luyện đọc báo cáo tài chính; không phải doanh nghiệp thật, không phải
            khuyến nghị mua bán. Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt; kỷ lục và huy hiệu lưu trên trình duyệt này.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label, tone = "text-fg" }: { icon: typeof Clock3; value: string; label: string; tone?: string }) {
  return (
    <li className="flex flex-col items-center gap-0.5 rounded-xl border border-line bg-raised/60 px-2 py-2.5 text-center">
      <Icon className="size-4 text-muted" aria-hidden />
      <span className={cx("font-mono text-base font-bold tabular-nums", tone)}>{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </li>
  );
}
