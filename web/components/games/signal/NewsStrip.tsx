// Các tin của một chặng Tín Hiệu Vĩ Mô (#103). Trước khi thả sóng chỉ có chữ; sóng của tin nào chạy thì tin đó hiện thứ gì đắt lên,
// rẻ đi, tin nhiễu bị gạch. Mũi tên màu trung tính: đắt lên không phải là tốt hay xấu.
import { ArrowDown, ArrowUp, Newspaper } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { FACTORS, type News } from "@/lib/games/macroSignalCases";
import { FACTOR_ICONS } from "./icons";

export function NewsStrip({ news, shown, active }: { news: News[]; /** Số tin đã thả sóng */ shown: number; /** Tin đang chạy, -1 là không có */ active: number }) {
  return (
    <ul aria-label="Tin chặng này" className="m-0 grid list-none grid-cols-1 gap-1.5 p-0 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-2.5">
      {news.map((n, i) => {
        const open = i < shown;
        const fake = open && !n.push;
        return (
          <li key={n.title} className={cx("game-card flex min-h-14 items-center gap-2.5 rounded-xl px-3 py-1.5 transition-shadow lg:min-h-[84px] lg:gap-3 lg:rounded-2xl lg:px-4 lg:py-2.5", i === active && "ring-[3px] ring-game-signal")}>
            <Newspaper className="size-6 shrink-0 text-game-signal lg:size-7" aria-hidden />
            <p className={cx("m-0 min-w-0 flex-1 transition-opacity", fake && "opacity-60")}>
              <b className={cx("block text-[15px] leading-tight text-fg lg:text-[17px]", fake && "line-through")}>{n.title}</b>
              <span className="text-[13px] leading-tight text-muted lg:text-sm">{n.note}</span>
            </p>
            <span aria-live="polite" className="flex min-w-[88px] shrink-0 justify-end gap-1.5">
              {fake && <span className="rounded-md bg-sunken px-2 py-0.5 text-[15px] font-bold text-fg-2">Nhiễu</span>}
              {open && n.push?.map((v, k) => {
                if (v === 0) return null;
                const Icon = FACTOR_ICONS[FACTORS[k].icon];
                return (
                  <span key={k} role="img" aria-label={v > 0 ? FACTORS[k].up : FACTORS[k].down} className="flex h-7 items-center rounded-md bg-sunken px-1.5 text-fg motion-safe:animate-game-pop">
                    <Icon className="size-[18px]" aria-hidden />{v > 0 ? <ArrowUp className="size-[18px]" aria-hidden /> : <ArrowDown className="size-[18px]" aria-hidden />}
                  </span>
                );
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
