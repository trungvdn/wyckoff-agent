"use client";

// Sảnh chờ của Dự Đoán Phiên Mai (#103), cùng bố cục với Thám Tử Báo Cáo Tài Chính: cột chính có tên, ba thông số của phiếu,
// luật chấm, đồng hồ chốt sổ, nút Mở phiếu dự đoán và Hạt Mầm; cột phụ có cách chơi, bậc thưởng và ghi chú. Phiếu phiên kế
// tiếp chưa mở (08:45–15:00 của một phiên) thì nút khóa và đồng hồ đếm tới giờ mở.
import { ArrowRight, Award, CalendarClock, Flame, Hourglass, ListChecks, Lock, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtCountdown, fmtDateShort, fmtHourMinute, fmtInt, fmtWeekdayDate } from "@/lib/format";
import { MAX_SEEDS, type PulseView } from "@/lib/games/pulse";

const STEPS = [
  "Đọc Hồ sơ phiên hôm nay: VN-Index, thanh khoản HOSE và diễn biến 4 nhóm ngành.",
  "Trả lời 3 câu dự đoán cho phiên kế tiếp. Chọn xong mỗi câu là thấy cộng đồng Paper2Pro đang nghĩ gì.",
  "Gieo hạt trước 08:45 sáng phiên đó. Sau 15:15 chiều, hệ thống đối chiếu giá đóng cửa và trả Hạt Mầm.",
];

export function PulseLobby({ data, remain, onStart }: { data: PulseView; remain: number | null; onStart: () => void }) {
  const s = data.session;
  const open = s.status === "open";
  return (
    <section aria-labelledby="pulse-title" className="relative w-full animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-pos/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8 lg:grid-cols-1 xl:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-fit rounded-full border border-pos/40 bg-pos/10 px-2.5 py-0.5 text-xs font-semibold text-pos">Daily Market Pulse</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-neg/40 bg-neg/10 px-2.5 py-0.5 text-xs font-semibold text-fg" title="Số phiên liên tiếp bạn đã gieo phiếu">
                <Flame aria-hidden className="size-3.5 text-neg" />{data.streak > 0 ? `${fmtInt(data.streak)} ngày liên tiếp` : "Bắt đầu chuỗi điểm danh"}
              </span>
            </div>
            <h1 id="pulse-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Dự Đoán Phiên Mai</h1>
            <p className="m-0 text-[13px] font-semibold tracking-widest text-pos uppercase">Gieo hạt mỗi tối</p>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">
              3 câu, 30 giây cho phiên <b className="text-fg">{fmtWeekdayDate(s.day)}</b>. Đọc nhịp thị trường hôm nay, đoán phiên mai, nhận Hạt Mầm khi đóng cửa.
            </p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={ListChecks} value="3 câu" label="mỗi phiếu" />
            <Fact icon={CalendarClock} value={fmtHourMinute(s.lock_at)} label="chốt sổ sáng phiên" />
            <Fact icon={Sprout} value={`+${MAX_SEEDS}`} label="Hạt Mầm tối đa" />
          </ul>

          <div className="rounded-lg border border-line bg-sunken/70 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0"><b className="text-fg">Chấm sau phiên:</b> {data.rewards.map((r) => `đúng ${r.correct} câu +${fmtInt(r.seeds)}`).join(", ")} Hạt Mầm. Sai không trừ điểm.</p>
            <p className="m-0 mt-1 flex items-start gap-1.5">
              <Award className="mt-0.5 size-3.5 shrink-0 text-medal-gold" aria-hidden />
              <span><b className="text-fg">Jackpot 3/3</b> nhận thêm huy hiệu {data.oracle.badge}. Đổi lựa chọn được tới giờ chốt sổ.</span>
            </p>
          </div>

          <div className={cx("flex items-center gap-3 rounded-lg border px-3 py-2.5", open ? "border-pos/40 bg-pos/5" : "border-line-strong bg-raised/50")}>
            {open ? <Hourglass aria-hidden className="size-5 shrink-0 text-pos" /> : <Lock aria-hidden className="size-5 shrink-0 text-muted" />}
            <div className="min-w-0 flex-1">
              <p className="m-0 text-xs text-muted">
                {open ? `Chốt sổ ${fmtHourMinute(s.lock_at)} ${fmtDateShort(s.lock_at)}` : `Phiếu mở lúc ${fmtHourMinute(s.opens_at)} ${fmtDateShort(s.opens_at)}, sau giờ đóng cửa`}
              </p>
              <p className={cx("m-0 font-mono text-xl font-bold tabular-nums", open ? "text-pos" : "text-fg")} role="timer">{fmtCountdown(remain)}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button autoFocus={open} onClick={onStart} disabled={!open} className="inline-flex h-12 items-center gap-2 px-6 text-[15px] disabled:cursor-not-allowed">
              Mở phiếu dự đoán <ArrowRight className="size-4" aria-hidden />
            </Button>
            <span className="text-sm text-muted">Đang có: <b className="font-mono text-fg tabular-nums">{fmtInt(data.seeds)}</b> Hạt Mầm</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cách chơi</h2>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {STEPS.map((t, i) => (
                <li key={t} className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-pos">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Bậc thưởng</h2>
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
              {data.rewards.map((r) => (
                <li key={r.correct} className={cx("flex flex-col gap-1 rounded-lg border px-2.5 py-2", r.correct === 3 ? "border-medal-gold/50 bg-medal-gold/10" : "border-line bg-raised")}>
                  <Sprout className="size-4 text-medal-gold" aria-hidden />
                  <span className="font-mono text-base font-bold text-fg tabular-nums">+{fmtInt(r.seeds)}</span>
                  <span className="text-xs text-muted">Đúng {r.correct}/3{r.correct === 3 ? " · Jackpot" : ""}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Trò chơi dự đoán để luyện đọc nhịp thị trường, không phải khuyến nghị mua bán. Kết quả chấm từ giá đóng cửa VN-Index,
            khối lượng khớp HOSE và giá trị giao dịch các mã đại diện mỗi nhóm. Hạt Mầm lưu ở tài khoản, chỉ là điểm trò chơi.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Sprout; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-pos" aria-hidden />
      <span className="text-base font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
