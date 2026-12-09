"use client";

// Popup tác động sau mỗi quyết định (#103, Thống Đốc Ngân Hàng, khung `RoundResultModal`): quyết định tối ưu hay chưa,
// 3 chỉ số trước và sau quý (đỏ khi ra khỏi vùng an toàn), quý an toàn (+5 Hạt Mầm) hay chỉ số nào ra khỏi vùng, lời Cố vấn
// Paper2Pro, phản ứng thường gặp của thị trường chứng khoán (nhóm ngành, không mã, không khuyến nghị) và, ở kịch bản khủng
// hoảng, việc NHNN đã làm thật. Enter hoặc nút để sang quý sau; "Xem bàn điều hành" thu popup để nhìn 3 thanh chỉ số.
import { AlertTriangle, ArrowRight, BookOpen, CandlestickChart, CheckCircle2, Landmark, Sprout, TimerOff, XCircle } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { METRICS, POLICY_SHORT, SEEDS_PER_SAFE, fmtMetric, type QuarterResult } from "@/lib/games/governor";
import { RoundResultModal } from "../common/RoundResultModal";

export function ImpactPanel({ result, index, total, isLast, onNext }: { result: QuarterResult; index: number; total: number; isLast: boolean; onNext: () => void }) {
  const timeout = result.choice === null;
  // Chưa tối ưu nhưng cả 3 chỉ số vẫn an toàn (vẫn có Hạt Mầm) thì vàng, không đỏ
  const Verdict = timeout ? TimerOff : result.optimal ? CheckCircle2 : result.breaches.length === 0 ? AlertTriangle : XCircle;
  const verdict = timeout
    ? `Hết giờ: tính là Giữ nguyên. Quyết định tối ưu là ${POLICY_SHORT[result.event.best]}.`
    : result.optimal
      ? `Quyết định tối ưu: ${POLICY_SHORT[result.event.best]} lãi suất.`
      : `Bạn chọn ${POLICY_SHORT[result.choice!]}, quyết định tối ưu là ${POLICY_SHORT[result.event.best]}.`;
  const breachNames = result.breaches.map((k) => METRICS.find((m) => m.key === k)!.short).join(", ");
  return (
    <RoundResultModal
      tone={result.optimal ? "pos" : timeout || result.breaches.length === 0 ? "warn" : "neg"}
      icon={<Verdict className="size-5" aria-hidden />}
      eyebrow={`Quý ${index + 1}/${total} · Tác động của quyết định`}
      title={verdict}
      aside={<span className={cx("rounded-full bg-surface/80 px-3 py-1 font-mono text-sm font-bold tabular-nums", result.safe ? "text-pos" : "text-muted")}>+{result.safe ? SEEDS_PER_SAFE : 0} Hạt Mầm</span>}
      ringClass="ring-game-governor/40" width="lg" peekLabel="Xem bàn điều hành"
      nextLabel={isLast ? "Xem tổng kết nhiệm kỳ" : "Sang quý tiếp theo"} onNext={onNext}>
      <div className="flex flex-col gap-3">
        {/* Bàn điều hành bị popup che: tóm tắt 3 chỉ số trước và sau quý */}
        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0" aria-label="Chỉ số sau quý">
          {METRICS.map((m) => {
            const out = result.breaches.includes(m.key);
            return (
              <li key={m.key} className={cx("flex flex-col gap-0.5 rounded-lg border px-2.5 py-2", out ? "border-neg/50 bg-neg-soft" : "border-line bg-sunken")}>
                <span className="text-xs text-muted">{m.short}</span>
                <span className="flex flex-wrap items-center gap-1 font-mono text-[13px] tabular-nums">
                  <span className="text-muted">{fmtMetric(m.key, result.before[m.key])}</span>
                  <ArrowRight className="size-3 text-faint" aria-label="thành" />
                  <b className={out ? "text-neg" : "text-fg"}>{fmtMetric(m.key, result.after[m.key])}</b>
                </span>
                <span className={cx("text-[11px] font-semibold", out ? "text-neg" : "text-pos")}>{out ? "Ra khỏi vùng an toàn" : "Trong vùng an toàn"}</span>
              </li>
            );
          })}
        </ul>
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
      </div>
    </RoundResultModal>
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
