"use client";

// Màn Mission Briefing của Bắt Nhịp Sóng Wyckoff (#103), ưu tiên điện thoại: tên, mục tiêu, ba con số của lượt, nút Bắt
// đầu và kỷ lục nằm ngay màn đầu; ba bước chơi có icon, thanh chu kỳ Wyckoff (rê chuột hoặc chạm để xem giải thích), luật
// chấm và các mẫu hình xếp sau (màn rộng: cột phải). Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt.
import { motion } from "framer-motion";
import { ArrowRight, Clock3, Crosshair, Eye, Layers, LoaderCircle, MousePointerClick, PlayCircle, Sprout, Target } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import {
  ACTION_LABEL, ACTION_RULE, PATTERN_GUIDE, POINTS_PER_WIN, ROUND_SECONDS, ROUNDS, type ReplayAction, type ReplayFamily,
} from "@/lib/games/replay";

const STEPS = [
  { icon: Eye, title: "Đọc biểu đồ", text: "35 phiên nến và khối lượng thật của một mã ẩn tên." },
  { icon: MousePointerClick, title: "Ra quyết định", text: `Mua vào, Đứng ngoài hoặc Bán trong ${ROUND_SECONDS} giây (phím 1, 2, 3).` },
  { icon: PlayCircle, title: "Xem thị trường trả lời", text: "15 phiên tiếp theo chạy ra, rồi lộ mã và phân tích của ván." },
];

/** Bốn giai đoạn của chu kỳ Wyckoff: màu theo hướng giá, câu giải thích ngắn hiện khi rê chuột hoặc chạm */
const CYCLE = [
  { key: "tich-luy", name: "Tích lũy", tone: "bg-ref", text: "Giá đi ngang sau một nhịp giảm dài. Bên mua lớn gom dần, rũ bỏ bằng Spring, thanh khoản cạn kiệt ở nhịp kiểm tra." },
  { key: "day-gia", name: "Đẩy giá", tone: "bg-pos", text: "Giá thoát khỏi vùng tích lũy với SOS, khối lượng tăng. Nhịp hồi về LPS giữ trên kháng cự cũ." },
  { key: "phan-phoi", name: "Phân phối", tone: "bg-event", text: "Giá đi ngang ở vùng cao. Bên bán lớn xả dần, bẫy tăng giá bằng UTAD rồi quay lại vùng giá." },
  { key: "de-gia", name: "Đè giá", tone: "bg-neg", text: "Giá thủng hỗ trợ với SOW, nhịp hồi yếu ở LPSY với khối lượng thấp, rồi giảm tiếp." },
] as const;

const FAMILIES: ReplayFamily[] = ["spring", "sos", "utad", "lpsy", "phase-b"];

/** Màu chấm của từng hành động trong bảng luật, cùng màu với ba nút khi chơi */
const RULE_DOT: Record<ReplayAction, string> = { BUY: "bg-pos", HOLD: "bg-ref", SELL: "bg-neg" };

export function ReplayLobby({ best, loading, onStart }: { best: number; loading: boolean; onStart: () => void }) {
  return (
    <section aria-labelledby="replay-title" className="game-card-hi relative mx-auto w-full max-w-[1000px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-replay/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-72 rounded-full bg-game-accent/10 blur-3xl" />

      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        {/* Cột chính: mục tiêu và nút Bắt đầu, không cần cuộn trên điện thoại */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-replay/40 bg-game-replay/10 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-game-replay uppercase">
              <Crosshair className="size-3.5" aria-hidden /> Mission Briefing
            </span>
            <h1 id="replay-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Bắt Nhịp Sóng Wyckoff</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Đọc giá và khối lượng, ra quyết định, rồi xem thị trường trả lời.</p>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-game-accent/30 bg-game-accent/8 p-3.5">
            <Target className="mt-0.5 size-5 shrink-0 text-game-accent" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <p className="m-0 text-sm font-semibold text-fg">Mục tiêu</p>
              <p className="m-0 text-sm leading-relaxed text-fg-2">
                Đoán đúng hướng giá ở {ROUNDS} biểu đồ, mỗi ván đúng nhận <span className="font-mono font-bold tabular-nums text-medal-gold">+{fmtInt(POINTS_PER_WIN)}</span> Hạt Mầm.
              </p>
            </div>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Layers} value={`${ROUNDS} ván`} label="mỗi lượt" />
            <Fact icon={Clock3} value={`${ROUND_SECONDS} giây`} label="mỗi ván" />
            <Fact icon={Sprout} value={`+${fmtInt(POINTS_PER_WIN)}`} label="Hạt Mầm mỗi ván đúng" tone="text-medal-gold" />
          </ul>

          <div className="flex flex-col gap-2">
            <motion.div whileHover={{ scale: loading ? 1 : 1.015 }} whileTap={{ scale: 0.98 }}>
              <Button onClick={onStart} disabled={loading} aria-busy={loading} autoFocus className="inline-flex h-12 w-full items-center justify-center gap-2 text-base shadow-[0_8px_24px_-8px_var(--color-game-accent)]">
                {loading
                  ? <><LoaderCircle className="size-4 animate-spin" aria-hidden /> Đang chọn biểu đồ...</>
                  : <>Bắt đầu thử thách <ArrowRight className="size-4" aria-hidden /></>}
              </Button>
            </motion.div>
            <p className="m-0 text-center text-sm text-muted">
              Kỷ lục của bạn: <span className="font-mono font-bold tabular-nums text-medal-gold">{fmtInt(best)}</span> Hạt Mầm
            </p>
          </div>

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
        </div>

        {/* Cột phụ: ba bước, chu kỳ Wyckoff, mẫu hình, ghi chú */}
        <div className="flex flex-col gap-5 border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-semibold text-fg">Cách chơi</p>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="flex gap-3 rounded-xl border border-line bg-raised/50 p-2.5">
                  <span className="relative grid size-9 shrink-0 place-items-center rounded-lg bg-game-accent/15 text-game-accent">
                    <Icon className="size-[18px]" aria-hidden />
                    <span className="absolute -top-1.5 -left-1.5 grid size-4 place-items-center rounded-full bg-game-accent font-mono text-[10px] font-bold text-on-game-accent tabular-nums">{i + 1}</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-fg">{title}</span>
                    <span className="text-[13px] leading-relaxed text-fg-2">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <CycleBar />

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
            <span className="hidden sm:inline"> Phím tắt: 1, 2, 3 chọn; Enter ván tiếp; P tạm dừng; H hướng dẫn.</span>
          </p>
        </div>
      </div>
    </section>
  );
}

/** Thanh chu kỳ Wyckoff 4 đoạn. Rê chuột, focus hoặc chạm một đoạn để đọc giải thích; ô giải thích giữ chiều cao cố định. */
function CycleBar() {
  const [active, setActive] = useState(0);
  const phase = CYCLE[active];
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-sm font-semibold text-fg">Chu kỳ Wyckoff</p>
      <div role="tablist" aria-label="Bốn giai đoạn của chu kỳ Wyckoff" className="grid grid-cols-4 gap-1">
        {CYCLE.map((c, i) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls="replay-cycle-text"
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            className={cx(
              "group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-md px-1 pt-1 pb-1.5 text-center transition-colors",
              "focus-visible:outline-2 focus-visible:outline-game-accent",
              i === active ? "bg-raised" : "hover:bg-raised/60",
            )}
          >
            <span aria-hidden className={cx("h-1.5 w-full rounded-full transition-opacity", c.tone, i === active ? "opacity-100" : "opacity-45")} />
            <span className={cx("text-[12px] leading-tight font-semibold sm:text-[13px]", i === active ? "text-fg" : "text-muted")}>{c.name}</span>
            {i < CYCLE.length - 1 && <ArrowRight aria-hidden className="absolute top-0 -right-1.5 size-3 text-faint" />}
          </button>
        ))}
      </div>
      <div id="replay-cycle-text" role="tabpanel" aria-live="polite" className="min-h-[72px] rounded-lg border border-line bg-sunken px-3 py-2">
        <motion.p key={phase.key} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="m-0 text-[13px] leading-relaxed text-fg-2">
          <span className="font-semibold text-fg">{phase.name}: </span>{phase.text}
        </motion.p>
      </div>
    </div>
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
