"use client";

// Bảng chấm Logic & Phân tích Chuyên gia sau mỗi lệnh (Bản Lĩnh Vào Lệnh, #103): tổng điểm trên 100 đếm lên, 4 trụ cột
// (thanh điểm, nhận xét, nhãn bẫy cảm tính), lệnh đã đặt và Rtt sau lệnh do server tính, bài học, lệnh mẫu khi chưa đạt,
// phần thưởng của vòng (đạt từ 85: pha lê Giọt Sương tỏa sáng và +30 Hạt Mầm; dưới 85: +10). Hộp thoại giữ focus ở nút
// tiếp tục; Enter hoặc nút đi tiếp.
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, Check, Lightbulb, Sprout, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtWeight } from "@/lib/format";
import { KIND_LABEL, seedsOf, type DrillRound } from "@/lib/games/order";
import { useCountUp } from "@/lib/games/useCountUp";
import { DewIcon } from "../arcade/DewIcon";

export function DebriefModal({ round, index, isLast, onNext }: { round: DrillRound; index: number; isLast: boolean; onNext: () => void }) {
  const s = round.score;
  const shown = useCountUp(s.total, 900, 150);
  const btn = useRef<HTMLButtonElement>(null);
  // preventScroll: trên điện thoại hộp cao hơn màn hình, mở ra phải thấy điểm ở đầu hộp chứ không cuộn xuống nút
  useEffect(() => btn.current?.focus({ preventScroll: true }), []);
  const o = s.order;
  const seeds = seedsOf(s);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-bg/75 p-3 backdrop-blur-sm sm:p-6">
      <motion.div role="dialog" aria-modal="true" aria-labelledby="debrief-title"
        initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: "easeOut" }}
        className="game-card-hi relative my-auto flex w-full max-w-[760px] flex-col overflow-hidden rounded-2xl">
        <div aria-hidden className={cx("pointer-events-none absolute -top-28 left-1/2 size-72 -translate-x-1/2 rounded-full blur-3xl", s.passed ? "bg-dew/20" : "bg-game-order/10")} />
        <div className="relative flex flex-col gap-4 p-4 sm:p-6">
          <header className="flex flex-wrap items-center gap-4">
            <div className={cx("grid size-20 shrink-0 place-items-center rounded-2xl border-2", s.passed ? "border-dew bg-dew-soft" : "border-line-strong bg-sunken")}>
              <span className={cx("font-mono text-3xl font-black tabular-nums", s.passed ? "text-dew" : s.total >= 60 ? "text-ref" : "text-neg")}>{fmtInt(Math.round(shown))}</span>
              <span className="-mt-3 text-[11px] text-muted tabular-nums">/ 100</span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="m-0 text-xs font-semibold tracking-widest text-muted uppercase">Vòng {index + 1} · Chấm điểm logic</p>
              <h2 id="debrief-title" className="m-0 text-xl leading-tight font-bold text-fg">
                {s.timeout ? "Hết giờ, lệnh chưa được đặt" : s.passed ? "Lệnh có logic, đạt chuẩn chuyên gia" : "Lệnh còn mắc bẫy, xem lại từng trụ cột"}
              </h2>
              <div className="flex min-h-6 flex-wrap gap-1.5">
                {s.traps.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full border border-neg/40 bg-neg/10 px-2 py-0.5 text-xs font-semibold text-neg">
                    <TriangleAlert className="size-3" aria-hidden />{t}
                  </span>
                ))}
                {!s.traps.length && !s.timeout && <span className="inline-flex items-center gap-1 rounded-full border border-pos/40 bg-pos/10 px-2 py-0.5 text-xs font-semibold text-pos"><Check className="size-3" aria-hidden />Không mắc bẫy cảm tính</span>}
              </div>
            </div>
          </header>

          {o && (
            <p className="m-0 rounded-lg border border-line bg-sunken px-3 py-2 text-[13px] text-fg-2 tabular-nums">
              Lệnh của bạn: <b className={o.side === "buy" ? "text-pos" : "text-neg"}>{o.side === "buy" ? "Mua" : "Bán"}</b>{" "}
              {KIND_LABEL[o.kind]}{o.price != null ? ` ${fmtBoardPrice(o.price)}` : ` (giá dự kiến ${fmtBoardPrice(o.fill)})`} · <span className="font-mono">{fmtInt(o.qty)}</span> cp ·{" "}
              {o.funding === "margin" ? "Margin" : "Tiền mặt"} · giá trị <span className="font-mono">{fmtMoney(o.value)}</span>
              {" "}· Rtt sau lệnh <span className="font-mono">{o.rtt_after == null ? "không vay" : fmtWeight(o.rtt_after)}</span>
            </p>
          )}

          <ol className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">
            {s.pillars.map((p, i) => {
              const pct = p.max ? p.score / p.max : 0;
              const tone = pct >= 0.85 ? "bg-pos" : pct >= 0.5 ? "bg-ref" : "bg-neg";
              return (
                <motion.li key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.08 }}
                  className="flex flex-col gap-1.5 rounded-xl border border-line bg-sunken p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="m-0 text-[13px] font-bold text-fg"><span className="text-muted">{i + 1}.</span> {p.title}</h3>
                    <span className="font-mono text-sm font-bold text-fg tabular-nums">{fmtInt(p.score)}<span className="text-muted">/{fmtInt(p.max)}</span></span>
                  </div>
                  <div role="progressbar" aria-label={p.title} aria-valuemin={0} aria-valuemax={p.max} aria-valuenow={p.score} className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <motion.div className={cx("h-full origin-left rounded-full", tone)} initial={{ scaleX: 0 }} animate={{ scaleX: pct }} transition={{ delay: 0.2 + i * 0.08, duration: 0.6 }} />
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-fg-2">{p.note}</p>
                  {p.trap && <span className="w-fit rounded border border-neg/40 px-1.5 py-px text-[11px] font-semibold text-neg">Bẫy: {p.trap}</span>}
                </motion.li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-2 text-[13px] leading-relaxed">
            <p className="m-0 flex gap-2 text-fg-2"><BookOpen className="mt-0.5 size-4 shrink-0 text-game-order" aria-hidden /><span><b className="text-fg">Bài học:</b> {s.lesson}</span></p>
            {!s.passed && <p className="m-0 flex gap-2 text-fg-2"><Lightbulb className="mt-0.5 size-4 shrink-0 text-ref" aria-hidden /><span><b className="text-fg">Gợi ý tối ưu:</b> {s.tip}</span></p>}
          </div>

          <div className={cx("flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3", s.passed ? "dew-frame" : "border-line bg-sunken")}>
            <div className="flex items-center gap-3">
              {s.passed ? (
                <motion.span initial={{ scale: 0.4, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 260, damping: 14 }}
                  className="relative grid size-12 place-items-center">
                  <span aria-hidden className="absolute inset-0 rounded-full bg-dew/25 blur-md motion-safe:animate-pulse" />
                  {/* pha lê tỏa sáng: icon tĩnh, vệt sáng lướt chéo phủ bên trên */}
                  <span className="relative grid size-12 place-items-center overflow-hidden rounded-full">
                    <DewIcon className="size-10" bright />
                    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/45 to-transparent motion-safe:animate-dew-glint" />
                  </span>
                </motion.span>
              ) : <Sprout className="size-8 text-pos" aria-hidden />}
              <div className="flex flex-col">
                <span className="text-xs text-muted">Thưởng của vòng (cộng khi xong ván)</span>
                <span className="flex flex-wrap items-center gap-x-3 font-mono text-base font-black tabular-nums">
                  {s.passed && <span className="text-dew">+1 Giọt Sương</span>}
                  <span className="text-pos">+{fmtInt(seeds)} Hạt Mầm</span>
                </span>
              </div>
            </div>
            <button ref={btn} type="button" onClick={onNext}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-4 text-sm font-bold text-on-pos hover:brightness-110">
              {isLast ? "Xem tổng kết" : "Vòng tiếp theo"}<ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
          {!s.passed && <p className="m-0 -mt-2 text-xs text-muted tabular-nums">Cần từ {fmtInt(s.pass_score)} điểm để nhận Giọt Sương.</p>}
        </div>
      </motion.div>
    </div>
  );
}
