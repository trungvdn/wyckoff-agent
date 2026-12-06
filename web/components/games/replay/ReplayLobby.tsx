"use client";

// Sảnh chờ của Bắt Nhịp Sóng Wyckoff (#103), ưu tiên điện thoại: tên và một câu giới thiệu, ba con số của lượt, luật
// chấm, nút Bắt đầu và kỷ lục nằm ngay màn đầu; cách chơi và các mẫu hình xếp sau (màn rộng: cột phải). Hạt Mầm chỉ
// lưu trên trình duyệt, không đổi ra XP hay Ngọc.
import { ArrowRight, Clock3, Layers, LoaderCircle, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import {
  ACTION_LABEL, ACTION_RULE, PATTERN_GUIDE, POINTS_PER_WIN, ROUND_SECONDS, ROUNDS, type ReplayAction, type ReplayFamily,
} from "@/lib/games/replay";

const STEPS = [
  "Đọc 35 phiên nến và khối lượng thật của một mã ẩn tên.",
  `Chọn Mua vào, Đứng ngoài hoặc Bán trong ${ROUND_SECONDS} giây.`,
  "Xem 15 phiên tiếp theo chạy ra, rồi lộ mã và phân tích của ván.",
];

const FAMILIES: ReplayFamily[] = ["spring", "sos", "utad", "lpsy", "phase-b"];

/** Màu chấm của từng hành động trong bảng luật, cùng màu với ba nút khi chơi */
const RULE_DOT: Record<ReplayAction, string> = { BUY: "bg-pos", HOLD: "bg-ref", SELL: "bg-neg" };

export function ReplayLobby({ best, loading, onStart }: { best: number; loading: boolean; onStart: () => void }) {
  return (
    <section aria-labelledby="replay-title" className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-pos/10 blur-3xl" />

      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        {/* Cột chính: đủ để bắt đầu ngay, không cần cuộn trên điện thoại */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-pos-dim bg-pos-soft px-2.5 py-0.5 text-xs font-semibold text-pos">Chart Replay · biểu đồ thật</span>
            <h1 id="replay-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Bắt Nhịp Sóng Wyckoff</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Đọc giá và khối lượng, ra quyết định, rồi xem thị trường trả lời.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Layers} value={`${ROUNDS} ván`} label="mỗi lượt" />
            <Fact icon={Clock3} value={`${ROUND_SECONDS} giây`} label="mỗi ván" />
            <Fact icon={Sprout} value={`+${fmtInt(POINTS_PER_WIN)}`} label="Hạt Mầm mỗi ván đúng" tone="text-medal-gold" />
          </ul>

          <div className="rounded-xl border border-line bg-sunken p-3.5">
            <p className="m-0 mb-2 text-sm font-semibold text-fg">Cách chấm: so giá 15 phiên sau</p>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {(["BUY", "HOLD", "SELL"] as const).map((a) => (
                <li key={a} className="flex items-center gap-2.5 text-sm">
                  <span aria-hidden className={cx("size-2.5 shrink-0 rounded-full", RULE_DOT[a])} />
                  <span className="w-[92px] shrink-0 font-semibold text-fg">{a === "SELL" ? "Bán" : ACTION_LABEL[a]}</span>
                  <span className="text-fg-2">{ACTION_RULE[a].replace("Đúng khi ", "")}</span>
                </li>
              ))}
            </ul>
            <p className="m-0 mt-2 text-xs leading-relaxed text-muted">Sai hoặc hết giờ không trừ điểm, chỉ mất chuỗi thắng.</p>
          </div>

          <div className="flex flex-col gap-2">
            <Button onClick={onStart} disabled={loading} aria-busy={loading} autoFocus className="inline-flex h-12 w-full items-center justify-center gap-2 text-base">
              {loading
                ? <><LoaderCircle className="size-4 animate-spin" aria-hidden /> Đang chọn biểu đồ...</>
                : <>Bắt đầu thử thách <ArrowRight className="size-4" aria-hidden /></>}
            </Button>
            <p className="m-0 text-center text-sm text-muted">
              Kỷ lục của bạn: <span className="font-mono font-bold tabular-nums text-medal-gold">{fmtInt(best)}</span> Hạt Mầm
            </p>
          </div>
        </div>

        {/* Cột phụ: cách chơi, mẫu hình, ghi chú */}
        <div className="flex flex-col gap-4 border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-semibold text-fg">Cách chơi</p>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map((t, i) => (
                <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-game-accent/15 font-mono text-xs font-bold text-game-accent">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-semibold text-fg">Mẫu hình trong mỗi lượt</p>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {FAMILIES.map((f) => (
                <li key={f} className="rounded-md border border-line-strong bg-sunken px-2 py-1 text-[13px] text-fg-2">
                  <span className="font-semibold text-fg">{PATTERN_GUIDE[f].name}</span>
                  <span className="text-muted"> · {PATTERN_GUIDE[f].side}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="m-0 text-xs leading-relaxed text-muted">
            Biểu đồ thật trong quá khứ (giá đã điều chỉnh), mỗi lượt là biểu đồ bạn chưa chơi; mẫu hình có lúc thất bại.
            Không phải khuyến nghị mua bán. Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt; kỷ lục lưu trên trình duyệt này.
            <span className="hidden sm:inline"> Phím tắt: 1, 2, 3 chọn; P tạm dừng; H hướng dẫn.</span>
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
