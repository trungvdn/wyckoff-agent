"use client";

// Cột phải của bàn điều tra (#103): 4 tập hồ sơ nghi vấn (phím A–D hoặc 1–4) và nút Kính lúp (-3 Hạt Mầm, một lần mỗi vụ):
// gạch một phương án sai và viền vàng dòng số liệu đáng chú ý bên bảng (hồ sơ sạch cũng có, để không lộ đáp án). Điểm trừ tính vào thưởng của vụ này nên Hạt Mầm
// không bao giờ âm.
import { Check, Search, X } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { MAGNIFIER_COST, OPTION_KEYS, POINTS_PER_SOLVE, type Option } from "@/lib/games/redflag";
import type { OptionId } from "@/lib/games/redflagCases";

export function SuspectBoard({ options, eliminated, magnifierUsed, locked, choice, answer, onChoose, onMagnifier, lensStock = 0, onProbe }: {
  options: Option[];
  /** Phương án kính lúp đã loại */
  eliminated: OptionId | null;
  magnifierUsed: boolean;
  /** Đã kết luận hoặc đang tạm dừng */
  locked: boolean;
  choice: OptionId | null;
  /** Đáp án, chỉ truyền khi đã kết luận */
  answer: OptionId | null;
  onChoose: (id: OptionId) => void;
  onMagnifier: () => void;
  /** Kính lúp trong kho (đổi ở cửa hàng Sảnh Gieo Hạt): dùng không trừ điểm */
  lensStock?: number;
  /** Rê chuột / focus vào một phương án (null khi rời): hồ sơ bên trái chiếu đèn dòng số liệu phương án đó nói tới */
  onProbe?: (id: OptionId | null) => void;
}) {
  return (
    <section aria-labelledby="suspect-title" className="game-card flex flex-col gap-3 rounded-xl p-3 sm:p-4">
      <div>
        <h2 id="suspect-title" className="m-0 text-sm font-black tracking-wide text-fg uppercase">Kết luận điều tra: đâu là điểm mù lớn nhất?</h2>
        <p className="m-0 mt-0.5 text-xs text-muted">Chọn một tập hồ sơ (phím A–D). Phá án được +{POINTS_PER_SOLVE} Hạt Mầm. Rê vào phương án để soi dòng số liệu liên quan.</p>
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0" onMouseLeave={() => onProbe?.(null)}>
        {options.map((o, i) => {
          const out = eliminated === o.id;
          const isAnswer = answer === o.id;
          const picked = choice === o.id;
          const wrongPick = answer != null && picked && !isAnswer;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={locked || out}
                onClick={() => onChoose(o.id)}
                onMouseEnter={() => onProbe?.(out ? null : o.id)}
                onFocus={() => onProbe?.(out ? null : o.id)}
                onBlur={() => onProbe?.(null)}
                aria-label={`${OPTION_KEYS[i]}. ${o.text}${out ? " (đã loại)" : ""}`}
                className={cx(
                  "group relative flex w-full cursor-pointer items-start gap-3 rounded-lg border bg-raised py-2.5 pr-3 pl-2.5 text-left transition-[border-color,background-color,opacity,transform] duration-150",
                  "before:absolute before:-top-[5px] before:left-3 before:h-[6px] before:w-14 before:rounded-t-md before:border before:border-b-0 before:bg-raised before:content-['']",
                  "enabled:hover:-translate-y-px enabled:hover:border-medal-gold/70 enabled:hover:bg-medal-gold/5 disabled:cursor-default",
                  "focus-visible:outline-2 focus-visible:outline-medal-gold",
                  isAnswer ? "border-pos bg-pos-soft before:border-pos before:bg-pos-soft"
                    : wrongPick ? "border-neg bg-neg-soft before:border-neg before:bg-neg-soft"
                      : "border-line before:border-line",
                  out && "opacity-45",
                  answer != null && !isAnswer && !wrongPick && "opacity-60",
                )}
              >
                <span className={cx(
                  "grid size-7 shrink-0 place-items-center rounded-md font-mono text-sm font-bold",
                  isAnswer ? "bg-pos text-on-pos" : wrongPick ? "bg-neg text-on-neg" : "bg-sunken text-medal-gold",
                )}>
                  {isAnswer ? <Check className="size-4" aria-hidden /> : wrongPick ? <X className="size-4" aria-hidden /> : OPTION_KEYS[i]}
                </span>
                <span className={cx("text-[13px] leading-snug text-fg", out && "line-through decoration-neg/70")}>{o.text}</span>
                {out && <span className="ml-auto shrink-0 self-center rounded bg-sunken px-1.5 py-0.5 text-[11px] font-semibold text-muted">Đã loại</span>}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Slot cố định: đổi trạng thái không đẩy layout */}
      <div className="flex min-h-11 items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onMagnifier}
          disabled={magnifierUsed || locked}
          className={cx(
            "inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors",
            "border-medal-gold/50 text-medal-gold enabled:hover:bg-medal-gold/10 disabled:cursor-not-allowed disabled:opacity-45",
          )}
        >
          <Search className="size-4" aria-hidden />
          {lensStock > 0 ? `Dùng kính lúp (kho còn ${lensStock})` : `Dùng kính lúp (-${MAGNIFIER_COST} Hạt Mầm)`}
        </button>
        <p className="m-0 text-xs leading-snug text-muted">
          {magnifierUsed ? "Đã loại một phương án sai, viền vàng dòng số liệu đáng chú ý." : "Loại một phương án sai, viền vàng dòng số liệu đáng chú ý. Phím K."}
        </p>
      </div>
    </section>
  );
}
