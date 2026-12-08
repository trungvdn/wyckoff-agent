"use client";

// Bàn điều hành của Thống Đốc Ngân Hàng (#103): 3 thanh chỉ số mô phỏng (GDP, CPI, tỷ giá), mỗi thanh có vùng an toàn
// tô nền, kim chỉ số chạy theo hiệu ứng lò xo (framer-motion spring, tôn trọng giảm chuyển động qua MotionConfig ở
// GovernorGame) và vệt "Sức ép biến cố": vị trí chỉ số sẽ tới nếu giữ nguyên lãi suất. Sau khi chốt, vệt mờ đánh dấu
// vị trí cũ để thấy chỉ số đã dịch bao nhiêu. Số dùng tabular-nums; ra khỏi vùng an toàn thì đổi màu cảnh báo.
import { motion } from "framer-motion";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { METRICS, fmtDelta, fmtMetric, fxVnd, type MetricKey } from "@/lib/games/governor";
import type { Macro } from "@/lib/games/governorEvents";

const pos = (k: MetricKey, v: number) => {
  const m = METRICS.find((x) => x.key === k)!;
  const [lo, hi] = m.range;
  return Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
};

export function MacroGauges({ value, previous, pressure, hidden }: {
  /** Chỉ số đang hiển thị; null khi chưa có ván (giữ khung bằng Skeleton) */
  value: Macro | null;
  /** Vị trí trước quyết định (vệt mờ sau khi chốt) */
  previous?: Macro | null;
  /** Vị trí nếu giữ nguyên lãi suất, hiện trong lúc đang cân nhắc */
  pressure?: Macro | null;
  /** Tạm dừng: che số liệu */
  hidden?: boolean;
}) {
  return (
    <section aria-label="Ba chỉ số vĩ mô" className="game-card relative flex flex-col gap-4 rounded-2xl px-4 py-4 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-sm font-bold text-fg">Bàn điều hành vĩ mô</h2>
        <p className="m-0 flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="inline-block h-2.5 w-5 rounded-sm bg-pos-soft ring-1 ring-pos/40" />Vùng an toàn
        </p>
      </div>
      {METRICS.map((m) => {
        if (!value) {
          return (
            <div key={m.key} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          );
        }
        const v = value[m.key];
        const out = v < m.safe[0] - 1e-9 || v > m.safe[1] + 1e-9;
        const prev = previous?.[m.key];
        const press = pressure?.[m.key];
        const delta = prev == null ? null : Math.round((v - prev) * 10) / 10;
        const safeLeft = pos(m.key, m.safe[0]);
        const safeWidth = pos(m.key, m.safe[1]) - safeLeft;
        return (
          <div key={m.key} className="flex flex-col gap-1.5" data-metric={m.key}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="m-0 text-[13px] font-semibold text-fg-2">
                {m.name}
                <span className="ml-2 text-xs font-normal text-muted">an toàn {fmtMetric(m.key, m.safe[0])} đến {fmtMetric(m.key, m.safe[1])}</span>
              </p>
              <p className={cx("m-0 flex items-baseline gap-2 font-mono tabular-nums", hidden && "invisible")}>
                {delta != null && delta !== 0 && (
                  <span className="text-xs font-semibold text-fg-2">{fmtDelta(delta)}</span>
                )}
                <span className={cx("text-lg font-black", out ? "text-neg" : "text-fg")}>{fmtMetric(m.key, v)}</span>
                {m.key === "fx" && <span className="text-xs text-muted">≈ {fxVnd(v)} đ/USD</span>}
              </p>
            </div>
            <div className="relative h-9 overflow-hidden rounded-lg border border-line bg-sunken">
              {/* vùng an toàn */}
              <div aria-hidden className="absolute inset-y-0 bg-pos-soft" style={{ left: `${safeLeft}%`, width: `${safeWidth}%` }}>
                <span className="absolute inset-y-0 left-0 w-px bg-pos/50" />
                <span className="absolute inset-y-0 right-0 w-px bg-pos/50" />
              </div>
              {!hidden && press != null && Math.abs(press - v) > 1e-9 && (
                <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="absolute inset-y-1 w-0 border-l-2 border-dashed border-notice-warn"
                  style={{ left: `${pos(m.key, press)}%` }} title="Sức ép biến cố nếu giữ nguyên lãi suất" />
              )}
              {!hidden && prev != null && Math.abs(prev - v) > 1e-9 && (
                <div aria-hidden className="absolute inset-y-2 w-1 -translate-x-1/2 rounded-full bg-line-strong" style={{ left: `${pos(m.key, prev)}%` }} />
              )}
              {!hidden && (
                <motion.div aria-hidden className="absolute inset-y-0 flex -translate-x-1/2 items-center"
                  initial={false} animate={{ left: `${pos(m.key, v)}%` }}
                  transition={{ type: "spring", stiffness: 170, damping: 11, mass: 0.9 }}>
                  <span className={cx("block h-7 w-2 rounded-full shadow-[0_0_14px_-2px_currentColor] ring-2 ring-surface",
                    out ? "bg-neg text-neg" : "bg-game-governor text-game-governor")} />
                </motion.div>
              )}
            </div>
            <p className={cx("m-0 flex min-h-4 items-center gap-1 text-xs", out ? "text-neg" : "text-muted", hidden && "invisible")}>
              {out ? <AlertTriangle className="size-3.5" aria-hidden /> : <ShieldCheck className="size-3.5 text-pos" aria-hidden />}
              {out ? `Ngoài vùng an toàn: ${m.hint.toLowerCase()}` : m.hint}
            </p>
          </div>
        );
      })}
      {pressure && !hidden && (
        <p className="m-0 flex items-center gap-2 text-xs text-muted">
          <span aria-hidden className="inline-block h-3 w-0 border-l-2 border-dashed border-notice-warn" />
          Vạch đứt: chỉ số sẽ tới đâu nếu giữ nguyên lãi suất quý này
        </p>
      )}
    </section>
  );
}
