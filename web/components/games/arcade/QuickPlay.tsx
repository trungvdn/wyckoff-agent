"use client";

// Đấu trường & Trò chơi nổi bật ở tab Sảnh gieo hạt (#103): 3 thẻ lối tắt vào thẳng trò chơi (không phải qua tab Trò chơi):
// Dự Đoán Phiên Mai (badge đếm ngược tới giờ chốt phiếu, cùng đồng hồ với tab Trò chơi), Bắt Nhịp Sóng Wyckoff và Thám Tử
// Báo Cáo Tài Chính. Mức thưởng tối đa và số lượt có thưởng mỗi ngày là hằng số của server (wyckoff/arcade.py: PLAY_MAX,
// DAILY_PLAYS); nhãn độ khó là nhãn cố định của giao diện. Thẻ nhấc nhẹ khi hover, nút Chơi ngay.
import { ArrowRight, ChartCandlestick, FileSearch, Sprout, Waves, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import type { PulseSummary } from "@/lib/games/pulse";
import { PULSE_GAME_HREF, REDFLAG_GAME_HREF, REPLAY_GAME_HREF } from "@/lib/market";
import { GamePreview, type PreviewKind } from "../GamePreviews";
import { PulseBadge } from "./GameShowcase";

type Pick = { id: "pulse" | "replay" | "redflag"; name: string; hook: string; href: string; icon: LucideIcon; tone: string; preview: PreviewKind; reward: string; facts: string[] };

const PICKS: Pick[] = [
  { id: "pulse", name: "Dự Đoán Phiên Mai", hook: "Ba câu hỏi về phiên mai, chốt phiếu trước giờ đóng cổng.", href: PULSE_GAME_HREF, icon: ChartCandlestick,
    tone: "bg-medal-gold/15 text-medal-gold", preview: "pulse", reward: "+30 mỗi phiên", facts: ["30 giây", "Mỗi phiên một phiếu"] },
  { id: "replay", name: "Bắt Nhịp Sóng Wyckoff", hook: "Tua biểu đồ thật, nhận ra Spring và pha tích lũy trước khi giá chạy.", href: REPLAY_GAME_HREF, icon: Waves,
    tone: "bg-pos-soft text-pos", preview: "replay", reward: "+50 mỗi lượt", facts: ["Độ khó: Trung bình", "10 lượt có thưởng mỗi ngày"] },
  { id: "redflag", name: "Thám Tử Báo Cáo Tài Chính", hook: "Soi các chỉ số trong báo cáo, tìm dấu hiệu cần đọc kỹ.", href: REDFLAG_GAME_HREF, icon: FileSearch,
    tone: "bg-medal-gold/15 text-medal-gold", preview: "redflag", reward: "+75 mỗi lượt", facts: ["2 phút", "10 lượt có thưởng mỗi ngày"] },
];

export function QuickPlay({ pulse, onAll }: { pulse: PulseSummary | null; onAll: () => void }) {
  return (
    <section aria-labelledby="arcade-quick" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="arcade-quick" className="m-0 text-base font-bold text-fg">Đấu trường &amp; Trò chơi nổi bật</h2>
        <button type="button" onClick={onAll} className="inline-flex cursor-pointer items-center gap-1 bg-transparent text-[13px] font-semibold text-pos hover:underline">
          Xem tất cả trò chơi<ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
        {PICKS.map((g) => {
          const Icon = g.icon;
          return (
            <li key={g.id}>
              <Link href={g.href} className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-all duration-200 hover:-translate-y-1 hover:border-pos hover:shadow-[0_8px_24px_-8px_color-mix(in_srgb,var(--color-pos)_40%,transparent)] focus-visible:outline-2 focus-visible:outline-pos">
                <div className="relative aspect-[32/13] w-full overflow-hidden border-b border-line">
                  <GamePreview kind={g.preview} />
                  {g.id === "pulse" && <PulseBadge pulse={pulse} />}
                  <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full border border-medal-gold/40 bg-surface/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-medal-gold backdrop-blur-sm"><Sprout className="size-3" aria-hidden />{g.reward}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4" aria-hidden /></span>
                    <h3 className="m-0 text-[15px] leading-tight font-bold text-fg">{g.name}</h3>
                  </div>
                  <p className="m-0 text-[13px] leading-snug text-muted">{g.hook}</p>
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 text-xs">
                    {g.facts.map((f) => <li key={f} className="rounded-full border border-line bg-raised px-2 py-0.5 text-fg-2">{f}</li>)}
                  </ul>
                  <span className="mt-auto inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-pos px-3 py-2 text-sm font-semibold text-on-pos transition-colors group-hover:bg-pos-hover">
                    Chơi ngay<ArrowRight className="size-4" aria-hidden />
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
