"use client";

// Màn Giới thiệu (Mission Briefing) của Thử Thách Bản Lĩnh Vào Lệnh (#103): tên, ba con số của ván, nút bắt đầu, ba phiên
// của ván, bốn trụ cột chấm điểm và luật thưởng (đạt từ 85 điểm: +1 Giọt Sương và +30 Hạt Mầm; dưới 85: +10 Hạt Mầm).
import { motion } from "framer-motion";
import { ArrowRight, Clock3, Crosshair, Gauge, Layers, Scale, ShieldAlert, Sunrise, Sunset, Timer, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { PASS_SCORE, ROUNDS, SEEDS_FAIL, SEEDS_PASS } from "@/lib/games/order";
import { DewIcon } from "../arcade/DewIcon";

const SESSIONS: { icon: LucideIcon; clock: string; name: string; text: string }[] = [
  { icon: Sunrise, clock: "09:00–09:15", name: "Phiên ATO", text: "Tin qua đêm, dư mua hay dư bán dồn ở giá trần, giá sàn." },
  { icon: Gauge, clock: "09:15–14:30", name: "Khớp lệnh liên tục", text: "Hỗ trợ, kháng cự, sổ lệnh và tỷ lệ ký quỹ Rtt." },
  { icon: Sunset, clock: "14:30–14:45", name: "Phiên ATC", text: "Thanh khoản, độ sâu sổ lệnh, giá đóng cửa." },
];

const PILLARS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Crosshair, title: "Chiến thuật Loại lệnh", text: "LO, ATO, ATC hay MP hợp với phiên và tình huống?" },
  { icon: Scale, title: "Tối ưu Điểm giá", text: "Giá đặt so với sổ lệnh, hỗ trợ và kháng cự." },
  { icon: Layers, title: "Khối lượng & Đi vốn", text: "Tỷ trọng trên NAV, khối lượng so với thanh khoản." },
  { icon: ShieldAlert, title: "Margin & Rủi ro", text: "Nguồn vốn, Rtt sau lệnh và luận điểm có logic." },
];

export function OrderLobby({ onStart, busy, error }: { onStart: () => void; busy: boolean; error: string | null }) {
  return (
    <section aria-labelledby="order-title" className="game-card-hi relative mx-auto w-full max-w-[1000px] animate-game-rise overflow-hidden rounded-2xl">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-game-order/15 blur-3xl" />
      <div aria-hidden className="h-1 bg-[linear-gradient(90deg,var(--color-pos),var(--color-game-order),var(--color-ref),var(--color-neg))] opacity-70" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-game-order/40 bg-game-order/10 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-game-order uppercase">
              <Crosshair className="size-3.5" aria-hidden /> Tactical Order Simulator
            </span>
            <h1 id="order-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Thử Thách Bản Lĩnh Vào Lệnh</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Cùng một nhận định, đặt lệnh sai cách vẫn thua. Chọn loại lệnh, giá, khối lượng và nguồn vốn có lý do, trước khi đồng hồ về 0.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={Layers} value={`${ROUNDS} vòng`} label="ATO, liên tục, ATC" />
            <Fact icon={Timer} value="60 giây" label="mỗi lệnh" />
            <Fact icon={Clock3} value="~4 phút" label="mỗi ván" />
          </ul>

          <div className="flex flex-col gap-2">
            <motion.div whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.98 }}>
              <Button autoFocus onClick={onStart} disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 text-base">
                {busy ? "Đang chuẩn bị tình huống…" : "Vào phiên giao dịch"} <ArrowRight className="size-4" aria-hidden />
              </Button>
            </motion.div>
            <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-center text-sm", error ? "text-neg" : "text-muted")}>
              {error ? `${error} Bấm lại để thử lần nữa.` : "Mỗi lệnh có 60 giây suy nghĩ. Hết giờ thì vòng đó 0 điểm."}
            </p>
          </div>

          <div className="dew-frame flex flex-col gap-1.5 rounded-xl p-3.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0 flex items-center gap-2"><DewIcon className="size-5" bright />
              <span><b className="text-fg">Từ {fmtInt(PASS_SCORE)} điểm:</b> <span className="font-mono text-dew tabular-nums">+1</span> Giọt Sương và <span className="font-mono text-pos tabular-nums">+{fmtInt(SEEDS_PASS)}</span> Hạt Mầm mỗi lệnh.</span></p>
            <p className="m-0 pl-7"><b className="text-fg">Dưới {fmtInt(PASS_SCORE)}:</b> <span className="font-mono text-pos tabular-nums">+{fmtInt(SEEDS_FAIL)}</span> Hạt Mầm và gợi ý lệnh tối ưu.</p>
            <p className="m-0 pl-7 text-xs text-muted">Server chấm lại cả ván; Giọt Sương nhận một lần có thưởng mỗi ngày, tối đa 3 mỗi ngày.</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5 border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Ba phiên của một ván</h2>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {SESSIONS.map((s, i) => (
                <motion.li key={s.name} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i }}
                  className="flex items-center gap-3 rounded-xl border border-line bg-sunken p-2.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full border border-game-order/50 bg-game-order/12 text-game-order"><s.icon className="size-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2"><b className="text-sm text-fg">{s.name}</b><span className="font-mono text-xs text-muted tabular-nums">{s.clock}</span></span>
                    <span className="block text-xs text-fg-2">{s.text}</span>
                  </span>
                </motion.li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Bốn trụ cột chấm điểm <span className="font-normal text-muted tabular-nums">(25 điểm mỗi trụ)</span></h2>
            <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              {PILLARS.map(({ icon: Icon, title, text }) => (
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
            Mã và số liệu là tình huống hư cấu dựng để luyện tư duy đặt lệnh; không phải cổ phiếu thật, không phải khuyến nghị mua bán.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex flex-col items-center gap-0.5 rounded-xl border border-line bg-raised/60 px-2 py-2.5 text-center">
      <Icon className="size-4 text-muted" aria-hidden />
      <span className="font-mono text-base font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </li>
  );
}
