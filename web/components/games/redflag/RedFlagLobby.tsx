"use client";

// Sảnh chờ của Thám Tử Báo Cáo Tài Chính (#103): tên, ba con số của lượt, luật chấm, nút Mở hồ sơ và kỷ lục ở màn đầu;
// cách chơi và cấp bậc xếp sau. Hồ sơ là doanh nghiệp hư cấu.
import { ArrowRight, BadgeCheck, Clock3, FolderSearch, Search, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fmtInt } from "@/lib/format";
import { MAGNIFIER_COST, POINTS_PER_SOLVE, ROUNDS } from "@/lib/games/redflag";
import { CASE_SECONDS } from "@/lib/games/redflagCases";

const STEPS = [
  "Đọc bảng số liệu 4 quý và biểu đồ đối chiếu của một doanh nghiệp bí ẩn.",
  `Trong ${CASE_SECONDS} giây, khoanh vùng điểm mù tài chính lớn nhất trong 4 nghi vấn.`,
  "Xem Bản tin Kiểm toán: con số nào là bằng chứng chốt hạ và bài học rút ra.",
];

const RANKS = [
  { title: "Thực tập sinh", need: "0–2 vụ" },
  { title: "Chuyên viên phân tích", need: "3–4 vụ" },
  { title: "Kiểm toán trưởng", need: "5 vụ" },
];

export function RedFlagLobby({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="redflag-title" className="relative mx-auto w-full max-w-[960px] animate-game-rise overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-medal-gold/10 blur-3xl" />
      <div className="relative grid gap-5 p-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-medal-gold/40 bg-medal-gold/10 px-2.5 py-0.5 text-xs font-semibold text-medal-gold">Financial Red-Flag Hunter</span>
            <h1 id="redflag-title" className="m-0 text-[26px] leading-tight font-bold tracking-tight text-fg sm:text-[32px]">Thám Tử Báo Cáo Tài Chính</h1>
            <p className="m-0 text-[15px] leading-relaxed text-fg-2">Lợi nhuận đẹp chưa chắc là doanh nghiệp khỏe. Soi số liệu, tìm điểm mù trước khi hết giờ.</p>
          </div>

          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            <Fact icon={FolderSearch} value={`${ROUNDS} vụ án`} label="mỗi lượt" />
            <Fact icon={Clock3} value={`${CASE_SECONDS} giây`} label="mỗi vụ" />
            <Fact icon={Sprout} value={`+${POINTS_PER_SOLVE}`} label="Hạt Mầm mỗi vụ" />
          </ul>

          <div className="rounded-lg border border-line bg-sunken/70 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <p className="m-0"><b className="text-fg">Phá án:</b> +{POINTS_PER_SOLVE} Hạt Mầm. Chọn sai hoặc hết giờ: không trừ điểm.</p>
            <p className="m-0 mt-1 flex items-start gap-1.5">
              <Search className="mt-0.5 size-3.5 shrink-0 text-medal-gold" aria-hidden />
              <span><b className="text-fg">Kính lúp</b> (một lần mỗi vụ): loại một phương án sai và viền vàng dòng số liệu đáng chú ý; phá án khi đã dùng được +{POINTS_PER_SOLVE - MAGNIFIER_COST}.</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button autoFocus onClick={onStart} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">
              Mở hồ sơ điều tra <ArrowRight className="size-4" aria-hidden />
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
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-xs font-bold text-medal-gold">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-sm font-semibold text-fg">Cấp bậc thám tử</h2>
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
              {RANKS.map((r) => (
                <li key={r.title} className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
                  <BadgeCheck className="size-4 text-game-accent" aria-hidden />
                  <span className="text-xs leading-tight font-semibold text-fg">{r.title}</span>
                  <span className="text-xs text-muted">{r.need}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            Hồ sơ là doanh nghiệp hư cấu, số liệu dựng để luyện đọc báo cáo tài chính; không phải doanh nghiệp thật, không phải
            khuyến nghị mua bán. Hạt Mầm cộng vào ví chung ở Sảnh Gieo Hạt.
          </p>
        </div>
      </div>
    </section>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-2.5 py-2">
      <Icon className="size-4 text-medal-gold" aria-hidden />
      <span className="text-base font-bold text-fg tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </li>
  );
}
