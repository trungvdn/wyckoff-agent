"use client";

// Bảng tác động sau mỗi quyết định (#103, Thống Đốc Ngân Hàng): quyết định tối ưu hay chưa, quý an toàn (+5 Hạt Mầm) hay
// chỉ số nào ra khỏi vùng, lời Cố vấn Paper2Pro, phản ứng thường gặp của thị trường chứng khoán (nhóm ngành, không mã, không
// khuyến nghị) và, ở kịch bản khủng hoảng, việc NHNN đã làm thật. Enter hoặc nút để sang quý sau.
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, CandlestickChart, CheckCircle2, Landmark, Sprout, TimerOff, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { METRICS, POLICY_SHORT, SEEDS_PER_SAFE, type QuarterResult } from "@/lib/games/governor";

export function ImpactPanel({ result, isLast, onNext }: { result: QuarterResult; isLast: boolean; onNext: () => void }) {
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    next.current?.focus({ preventScroll: true });
  }, []);
  const timeout = result.choice === null;
  const Verdict = timeout ? TimerOff : result.optimal ? CheckCircle2 : XCircle;
  const verdict = timeout
    ? `Hết giờ: tính là Giữ nguyên. Quyết định tối ưu là ${POLICY_SHORT[result.event.best]}.`
    : result.optimal
      ? `Quyết định tối ưu: ${POLICY_SHORT[result.event.best]} lãi suất.`
      : `Bạn chọn ${POLICY_SHORT[result.choice!]}, quyết định tối ưu là ${POLICY_SHORT[result.event.best]}.`;
  const breachNames = result.breaches.map((k) => METRICS.find((m) => m.key === k)!.short).join(", ");
  return (
    <motion.section aria-live="polite" aria-label="Tác động của quyết định" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="game-card flex flex-col gap-3 rounded-2xl px-4 py-4">
      <p className={cx("m-0 flex items-start gap-2 text-[15px] font-bold", result.optimal ? "text-pos" : "text-notice-warn")}>
        <Verdict className="mt-0.5 size-5 shrink-0" aria-hidden />{verdict}
      </p>
      <p className={cx("m-0 flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold",
        result.safe ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
        <Sprout className="size-4 shrink-0" aria-hidden />
        {result.safe
          ? <span>Cả 3 chỉ số trong vùng an toàn: <b className="font-mono tabular-nums">+{SEEDS_PER_SAFE}</b> Hạt Mầm</span>
          : <span>Ra khỏi vùng an toàn: {breachNames}. Quý này không có Hạt Mầm.</span>}
      </p>
      <Block icon={BookOpen} title="Cố vấn Paper2Pro">{result.event.lesson}</Block>
      <Block icon={CandlestickChart} title="Trên thị trường chứng khoán">{result.event.market}</Block>
      {result.event.history && <Block icon={Landmark} title="Thực tế lịch sử" tone>{result.event.history}</Block>}
      <button ref={next} type="button" onClick={onNext}
        className="mt-1 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-pos px-5 text-sm font-bold text-on-pos shadow-[0_3px_0_var(--color-pos-dim)] hover:bg-pos-hover active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-pos-dim)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
        {isLast ? "Xem tổng kết nhiệm kỳ" : "Sang quý tiếp theo"} <ArrowRight className="size-4" aria-hidden />
        <kbd className="ml-1 hidden rounded border border-on-pos/40 px-1 font-mono text-[11px] sm:inline">Enter</kbd>
      </button>
    </motion.section>
  );
}

function Block({ icon: Icon, title, children, tone }: { icon: typeof BookOpen; title: string; children: React.ReactNode; tone?: boolean }) {
  return (
    <div className={cx("flex gap-2.5 rounded-lg px-3 py-2.5", tone ? "border border-game-governor/40 bg-game-governor/8" : "bg-sunken")}>
      <Icon className={cx("mt-0.5 size-4 shrink-0", tone ? "text-game-governor" : "text-fg-2")} aria-hidden />
      <div className="min-w-0">
        <p className="m-0 text-xs font-bold text-fg">{title}</p>
        <p className="m-0 text-[13px] leading-relaxed text-fg-2">{children}</p>
      </div>
    </div>
  );
}
