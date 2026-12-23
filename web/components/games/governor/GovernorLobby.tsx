// Sảnh của Thống Đốc Ngân Hàng (#103): ba điều cần nhớ, chọn kịch bản, nút nhậm chức, kỷ lục, tranh thành phố và ba người dân.
import { ArrowRight, Clock3, SlidersHorizontal, Smile, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { MAX_SEEDS, MODES } from "@/lib/games/governor";
import { QUARTERS, type Mode } from "@/lib/games/governorEvents";
import { Citizen } from "./Citizen";
import { CityView } from "./CityView";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Smile, title: "Giữ ba người dân cùng yên", text: "Việc làm, giá cả và giá đô la" },
  { icon: SlidersHorizontal, title: "Gạt cần lãi suất", text: "Tăng thì mọi thứ nguội đi, hạ thì nóng lên" },
  { icon: Clock3, title: "Nhớ độ trễ", text: "Đô la đổi ngay, việc làm và giá cả quý sau mới ngấm" },
];

export function GovernorLobby({ mode, onMode, best, onStart }: { mode: Mode; onMode: (m: Mode) => void; best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="governor-title" className="game-card mx-auto grid w-full max-w-[1100px] animate-game-rise items-center gap-5 rounded-2xl p-4 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8">
      <div className="flex min-w-0 flex-col gap-4">
        <h1 id="governor-title" className="m-0 text-[32px] leading-[1.06] font-bold tracking-tight text-balance text-fg sm:text-[44px]">Thống Đốc Ngân Hàng</h1>
        <ol className="m-0 grid list-none gap-3 p-0">
          {STEPS.map((s) => (
            <li key={s.title} className="flex items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-game-governor/18 text-game-governor"><s.icon className="size-6" aria-hidden /></span>
              <span className="text-sm leading-snug text-fg-2 sm:text-[15px]"><b className="block text-base text-fg">{s.title}</b>{s.text}</span>
            </li>
          ))}
        </ol>
        <div role="group" aria-label="Kịch bản" className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => onMode(m.id)}
              className={cx("min-h-[62px] cursor-pointer rounded-xl border bg-game-elev-3 px-2 py-1.5 leading-tight font-bold text-fg transition-colors", m.id === mode ? "border-game-governor ring-2 ring-game-governor" : "border-line-strong hover:border-game-governor")}>
              {m.label}<small className="block text-[13px] font-normal text-muted">{m.note}</small>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={onStart} className="inline-flex h-12 items-center gap-2 px-6 text-[15px]">Nhậm chức <ArrowRight className="size-4" aria-hidden /></Button>
          <p className="m-0 text-sm text-muted">
            {fmtInt(QUARTERS)} quý · tối đa <b className="text-fg tabular-nums">{fmtInt(MAX_SEEDS)}</b> Hạt Mầm
            {best > 0 && <> · kỷ lục <b className="text-fg tabular-nums">{fmtInt(best)}</b></>}
          </p>
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted">Tin tức ở chế độ Thường là hư cấu. Không phải khuyến nghị mua bán.</p>
      </div>
      <div aria-hidden className="overflow-hidden rounded-xl bg-sunken">
        <CityView levels={[1, 0, 0]} />
        <div className="flex justify-around p-3">{[1, 0, 0].map((x, i) => <Citizen key={i} who={i} level={x} className="w-[30%]" />)}</div>
      </div>
    </section>
  );
}
