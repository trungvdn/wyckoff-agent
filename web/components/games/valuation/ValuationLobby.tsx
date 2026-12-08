"use client";

// Sảnh chờ của Cân Định Giá (#103), cùng bố cục sảnh Thám Tử: tên, ba con số của lượt, luật chấm, nút Bắt đầu và kỷ lục ở
// cột chính; cách chơi, quy tắc PEG và cấp bậc ở cột phụ. Doanh nghiệp là hư cấu.
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Building2, ChevronRight, Clock3, Sprout } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/Button";
import { fmtInt } from "@/lib/format";
import { COMPLETION_BONUS, POINTS_PER_CORRECT, ROUNDS } from "@/lib/games/valuation";
import { CASE_SECONDS } from "@/lib/games/valuationCases";
import { ValuationScale } from "./ValuationScale";

const STEPS = [
  "Xem P/E, P/B, tăng trưởng lợi nhuận và ROE của một doanh nghiệp ẩn danh, đặt cạnh trung bình ngành.",
  "Đọc thêm dấu hiệu từ báo cáo: nợ vay, dòng tiền, cổ tức, khoản lãi bất thường.",
  `Trong ${CASE_SECONDS} giây, chốt Rẻ, Hợp lý hay Đắt; Cố vấn Paper2Pro giải thích ngay sau đó.`,
];

const PEG = [
  { band: "PEG < 0,5", text: "Món hời tăng trưởng" },
  { band: "PEG ≈ 1", text: "Giá tương xứng" },
  { band: "PEG > 2", text: "Kỳ vọng quá cao" },
];

const RANKS = [
  { title: "Người mua theo P/E", need: "0–2 câu" },
  { title: "Nhà phân tích giá trị", need: "3–4 câu" },
  { title: "Bậc thầy định giá", need: "5 câu" },
];

export function ValuationLobby({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="valuation-title" className="game-card relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-verdict-fair/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-verdict-fair/40 bg-verdict-fair/10 px-2.5 py-0.5 text-xs font-semibold text-verdict-fair">Valuation Scale</span>
            <h1 id="valuation-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Cân Định Giá: Đắt Hay Rẻ?</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">P/E thấp chưa chắc rẻ, P/E cao chưa chắc đắt. Đặt giá và giá trị lên cân trước khi hết giờ.</p>
          </div>

          <motion.div animate={{ y: [0, -4, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="rounded-xl border border-line bg-sunken/60 px-2 pt-2 pb-1">
            <ValuationScale tilt={0} verdict={null} idle />
          </motion.div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Building2} value={`${ROUNDS} doanh nghiệp`} label="mỗi lượt" />
            <Fact icon={Clock3} value={`${CASE_SECONDS} giây`} label="mỗi câu" />
            <Fact icon={Sprout} value={`+${POINTS_PER_CORRECT}`} label={`Hạt Mầm mỗi câu đúng, +${COMPLETION_BONUS} khi xong lượt`} />
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            <Button autoFocus onClick={onStart} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
              Bắt đầu định giá <ArrowRight className="size-4" aria-hidden />
            </Button>
            <span className="text-sm text-muted">Kỷ lục: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b> Hạt Mầm</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cách chơi</h2>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map((s, i) => (
                <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-verdict-fair">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-xl border border-medal-gold/40 bg-medal-gold/8 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0 mb-1.5"><b className="font-mono text-fg">PEG = P/E ÷ tốc độ tăng trưởng (%)</b>. Lợi nhuận giảm thì PEG không có nghĩa.</p>
            <ul className="m-0 grid list-none grid-cols-3 gap-1.5 p-0 text-xs">
              {PEG.map((p) => (
                <li key={p.band} className="flex flex-col rounded-md bg-raised px-2 py-1.5">
                  <span className="font-mono font-bold text-fg">{p.band}</span>
                  <span className="text-muted">{p.text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cấp bậc</h2>
            <ul className="m-0 flex list-none items-stretch gap-1 p-0">
              {RANKS.map((r, i) => (
                <Fragment key={r.title}>
                  {i > 0 && <ChevronRight aria-hidden className="size-4 shrink-0 self-center text-faint" />}
                  <li className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2" style={{ opacity: 0.7 + i * 0.15 }}>
                    <BadgeCheck className={i === 2 ? "size-4 text-medal-gold" : "size-4 text-game-accent"} aria-hidden />
                    <span className="text-xs leading-tight font-semibold text-fg">{r.title}</span>
                    <span className="text-xs text-muted">{r.need}</span>
                  </li>
                </Fragment>
              ))}
            </ul>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Doanh nghiệp hư cấu, số liệu dựng để luyện đọc chỉ số định giá; không phải doanh nghiệp thật, không phải khuyến nghị
            mua bán. Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-verdict-fair" aria-hidden />
      <span className="text-base leading-tight font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
