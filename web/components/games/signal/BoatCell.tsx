// Ô dưới mỗi thuyền của Tín Hiệu Vĩ Mô (#103): tên ngành, thứ thuyền thu, thứ thuyền trả, hai nút cắm cờ nổi, chìm.
import { ArrowDown, ArrowUp, Check, X } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { FACTORS, type Boat, type Push } from "@/lib/games/macroSignalCases";
import { FACTOR_ICONS } from "./icons";

export function BoatCell({ boat, flag, hit, right, canFlag, onFlag }: {
  boat: Boat;
  flag: 1 | -1 | undefined;
  /** Tin đang thả sóng: món hàng vừa đổi giá nảy lên */
  hit: Push | null;
  /** Đã chấm: cờ đúng hay sai; null là chưa chấm hoặc không cắm */
  right: boolean | null;
  canFlag: boolean;
  onFlag: (dir: 1 | -1) => void;
}) {
  return (
    <div role="group" aria-label={boat.name} className={cx("flex min-w-0 flex-col items-center gap-1 px-1.5 pt-1.5 pb-2.5 transition-colors lg:gap-1.5 lg:px-2 lg:pt-2 lg:pb-3", right === true && "bg-verdict-cheap/15", right === false && "bg-verdict-rich/15")}>
      <h3 className="m-0 flex items-center gap-1 text-[15px] leading-tight font-bold whitespace-nowrap text-fg lg:text-[17px]">
        {boat.name}
        {right === true && <Check className="size-4 text-verdict-cheap" aria-label="đoán đúng" />}
        {right === false && <X className="size-4 text-verdict-rich" aria-label="đoán sai" />}
      </h3>
      <div className="flex min-h-[50px] flex-col gap-0.5">
        {([1, -1] as const).map((side) => boat.cargo.some((c) => c * side > 0) && (
          <p key={side} className={cx("m-0 flex h-6 items-center gap-1.5 text-[13px] font-semibold lg:text-sm", side > 0 ? "text-verdict-cheap" : "text-verdict-rich")}>
            {side > 0 ? "Thu" : "Trả"}
            {boat.cargo.map((c, k) => {
              if (c * side <= 0) return null;
              const Icon = FACTOR_ICONS[FACTORS[k].icon];
              return (
                <span key={k} role="img" aria-label={`${Math.abs(c) > 1 ? "nhiều " : ""}${FACTORS[k].name}`} title={FACTORS[k].name} className={cx("flex", !!hit?.[k] && "motion-safe:animate-sea-cargo")}>
                  {Array.from({ length: Math.abs(c) }, (_, i) => <Icon key={i} className="size-[17px] lg:size-[19px]" aria-hidden />)}
                </span>
              );
            })}
          </p>
        ))}
      </div>
      <div className="grid w-full max-w-[150px] grid-cols-2 gap-1.5">
        {([1, -1] as const).map((dir) => {
          const on = flag === dir;
          const Icon = dir > 0 ? ArrowUp : ArrowDown;
          return (
            <button key={dir} type="button" aria-pressed={on} disabled={!canFlag} onClick={() => onFlag(dir)} aria-label={`${boat.name}: đoán ${dir > 0 ? "nổi" : "chìm"}`}
              className={cx("grid h-11 cursor-pointer place-items-center rounded-lg border transition-colors disabled:cursor-default",
                on ? cx("border-transparent text-on-verdict", dir > 0 ? "bg-verdict-cheap" : "bg-verdict-rich")
                  : cx("border-line-strong bg-game-elev-3 enabled:hover:border-current disabled:opacity-40", dir > 0 ? "text-verdict-cheap" : "text-verdict-rich"))}>
              <Icon className="size-[22px]" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}
