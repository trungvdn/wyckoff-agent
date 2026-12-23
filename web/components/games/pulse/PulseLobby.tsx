// Sảnh của Dự Đoán Phiên Mai (#103): ba bước chơi, nút gieo cho phiên mai, vườn tập, giờ chốt sổ, tranh khu vườn.
import { Clock3, Eye, Sprout, Trees, type LucideIcon } from "lucide-react";
import { fmtCountdown, fmtDateShort, fmtHourMinute } from "@/lib/format";
import { MAX_SEEDS, type PulseView } from "@/lib/games/pulse";
import { Butterfly, GardenSky, PlotArt, skyClass } from "./GardenArt";
import { GHOST, PRIMARY } from "./styles";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Eye, title: "Nhìn 20 phiên qua", text: "Chỉ số lặng hay rung? Chợ đông hay vắng?" },
  { icon: Sprout, title: "Rải 10 hạt mỗi luống", text: "Dồn một ô thì liều, rải đều thì ít" },
  { icon: Trees, title: "Bướm đậu đâu, hoa nở đó", text: `Phiên thật quyết định, tối đa ${MAX_SEEDS} Hạt Mầm` },
];
const SHOWN = [1, 3, 5, 2, 1];

export function PulseLobby({ data, remain, onSow, onPractice }: { data: PulseView; remain: number | null; onSow: () => void; onPractice: () => void }) {
  const s = data.session;
  const open = s.status === "open";
  return (
    <section aria-labelledby="pulse-title" className="game-card grid w-full animate-game-rise overflow-hidden rounded-2xl md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-7">
        <h1 id="pulse-title" className="m-0 text-[32px] leading-[1.06] font-bold tracking-tight text-balance text-fg sm:text-[44px]">Dự Đoán Phiên Mai</h1>
        <ol className="m-0 grid list-none gap-3 p-0">
          {STEPS.map((x) => (
            <li key={x.title} className="flex items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-game-pulse/18 text-game-pulse"><x.icon className="size-6" aria-hidden /></span>
              <span className="text-sm leading-snug text-fg-2 sm:text-[15px]"><b className="block text-base text-fg">{x.title}</b>{x.text}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button type="button" autoFocus={open} disabled={!open} onClick={onSow} className={PRIMARY}>{open ? "Gieo cho phiên mai" : `Mở lúc ${fmtHourMinute(s.opens_at)}`}</button>
          <button type="button" onClick={onPractice} className={`${GHOST} sm:flex-none`}>Dạo vườn tập</button>
        </div>
        <div className="flex flex-col gap-1 text-sm text-muted">
          <p className="m-0 flex items-center gap-1.5 tabular-nums">
            <Clock3 className="size-4 shrink-0" aria-hidden />
            <span>{open ? `Chốt sổ ${fmtHourMinute(s.lock_at)} ngày ${fmtDateShort(s.lock_at)}` : `Vườn phiên ${fmtDateShort(s.day)} sắp mở`}, còn <b className="font-mono text-fg" role="timer">{fmtCountdown(remain)}</b></span>
          </p>
          {data.mine && !data.mine.plots && <p className="m-0">Bạn đã gửi phiếu ba câu kiểu cũ cho phiên này, phiếu vẫn được chấm. Gieo hạt thì phiếu mới thay phiếu cũ.</p>}
          <p className="m-0 text-xs">Trò chơi để tập nghĩ theo khả năng, không phải khuyến nghị mua bán.</p>
        </div>
      </div>
      <div aria-hidden className={`relative order-first grid h-44 grid-cols-5 overflow-hidden md:order-none md:h-auto md:min-h-[380px] ${skyClass(true)}`}>
        <GardenSky day />
        {SHOWN.map((n, i) => <div key={i} className="relative"><PlotArt seeds={n} bloom={i === 2} /></div>)}
        <Butterfly zone={2} low />
      </div>
    </section>
  );
}
