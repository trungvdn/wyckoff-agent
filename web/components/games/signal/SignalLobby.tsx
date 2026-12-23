// Sảnh của Tín Hiệu Vĩ Mô (#103): ba bước chơi, chú thích biểu tượng, nút ra khơi, kỷ lục, tranh ba con thuyền.
import { ArrowRight, Flag, Newspaper, Waves, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fmtInt } from "@/lib/format";
import { MAX_SEEDS } from "@/lib/games/macroSignal";
import { BOATS, STAGES } from "@/lib/games/macroSignalCases";
import { SeaRow } from "./SeaRow";
import { FactorKey } from "./icons";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Newspaper, title: "Đọc tin", text: "Tin làm thứ gì đắt lên hay rẻ đi?" },
  { icon: Flag, title: "Cắm cờ lên thuyền", text: "Ai thu thứ đó, ai trả tiền mua nó?" },
  { icon: Waves, title: "Thả sóng", text: "Đoán đúng thuyền nổi hay chìm để hái Hạt Mầm" },
];
const BOATS_SHOWN = BOATS.slice(0, 3);
const LEVELS_SHOWN = [1.6, -0.8, 0.9];

export function SignalLobby({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="signal-title" className="game-card mx-auto grid w-full max-w-[1100px] animate-game-rise items-center gap-5 rounded-2xl p-4 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8">
      <div className="flex min-w-0 flex-col gap-4">
        <h1 id="signal-title" className="m-0 text-[32px] leading-[1.06] font-bold tracking-tight text-balance text-fg sm:text-[44px]">Tín Hiệu Vĩ Mô</h1>
        <ol className="m-0 grid list-none gap-3 p-0">
          {STEPS.map((s) => (
            <li key={s.title} className="flex items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-game-signal/18 text-game-signal"><s.icon className="size-6" aria-hidden /></span>
              <span className="text-sm leading-snug text-fg-2 sm:text-[15px]"><b className="block text-base text-fg">{s.title}</b>{s.text}</span>
            </li>
          ))}
        </ol>
        <FactorKey />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={onStart} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">Ra khơi <ArrowRight className="size-4" aria-hidden /></Button>
          <p className="m-0 text-sm text-muted">
            {fmtInt(STAGES.length)} chặng · tối đa <b className="text-fg tabular-nums">{fmtInt(MAX_SEEDS)}</b> Hạt Mầm
            {best > 0 && <> · kỷ lục <b className="text-fg tabular-nums">{fmtInt(best)}</b></>}
          </p>
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted">Coi chừng tin đồn. Tin tức là hư cấu, không phải khuyến nghị mua bán.</p>
      </div>
      <SeaRow boats={BOATS_SHOWN} levels={LEVELS_SHOWN} className="h-48 rounded-xl md:h-[300px]" />
    </section>
  );
}
