// Lời giải sau mỗi lượt chọn của Thám tử Composite Man (#103): đúng hay lỡ, vì sao nến đã chọn chưa đạt, vì sao đáp án đạt. Cuối vụ
// có câu ghi nhớ. Nằm chồng lên ba thẻ nến trong cùng một ô lưới nên bàn chơi không đổi chiều cao.
import type { RefObject } from "react";
import { cx } from "@/components/ui/Card";
import { reason } from "@/lib/games/composite";
import { STEPS, hitsOf, isHit, type Case } from "@/lib/games/compositeCases";
import { CTA } from "./styles";

const TEXT = "m-0 mt-1 max-w-[88ch] text-sm leading-[1.42] text-fg-2 tabular-nums min-[561px]:text-[15px] min-[561px]:leading-[1.45]";

export function CaseVerdict({ k, step, picks, open, out, last, nextRef, onNext }: {
  k: Case; step: number; picks: number[];
  /** Đang hiện lời giải; chưa thì giữ chỗ */
  open: boolean;
  /** Hết giờ: chỉ báo số dấu đã tìm được */
  out: boolean;
  last: boolean; nextRef: RefObject<HTMLButtonElement | null>; onNext: () => void;
}) {
  return (
    <div className={cx("game-card col-start-1 row-start-1 grid grid-rows-[1fr_auto] gap-2 rounded-2xl px-3.5 py-3 min-[561px]:gap-2.5 min-[561px]:px-4 min-[561px]:py-3.5",
      "md:grid-cols-[1fr_auto] md:grid-rows-none md:items-center md:gap-6 md:px-5", !open && "invisible")}>
      <div id="composite-verdict" role="status">{open && <Words k={k} step={step} picks={picks} out={out} />}</div>
      {/* Con trỏ nhảy tới nút này khi có lời giải: gắn lời giải vào nút để trình đọc màn hình đọc theo */}
      <button ref={nextRef} type="button" aria-describedby="composite-verdict" onClick={onNext} className={`${CTA} scroll-mb-4`}>
        {out || step === STEPS.length - 1 ? (last ? "Xem tổng kết" : "Vụ tiếp theo") : `Tìm ${STEPS[step + 1]}`}
      </button>
    </div>
  );
}

function Words({ k, step, picks, out }: { k: Case; step: number; picks: number[]; out: boolean }) {
  const { truth, at } = k.steps[step], choice = picks[step], hit = isHit(k, picks, step), right = at.indexOf(truth) + 1;
  const none = truth < 0;
  const title = out ? `Hết giờ, đúng ${hitsOf(k, picks)} trên ${STEPS.length} dấu`
    : hit ? (none ? "Đúng, vụ này chưa có Spring" : `Đúng, nến ${right} là ${STEPS[step]}`)
      : none ? "Lỡ dấu, vụ này chưa có Spring" : `Lỡ dấu, ${STEPS[step]} là nến ${right}`;
  return (
    <>
      <h2 className={cx("m-0 text-lg leading-tight font-bold min-[561px]:text-[19px]", hit && !out ? "text-game-composite" : "text-neg")}>{title}</h2>
      {!out && !hit && at[choice] >= 0 && <p className={TEXT}>Nến {choice + 1}: {reason(k, step, at[choice])}</p>}
      {!out && <p className={TEXT}>{!hit && !none && `Nến ${right}: `}{reason(k, step, truth)}</p>}
      {(out || step === STEPS.length - 1) && <p className={cx(TEXT, "font-semibold text-fg!")}>Ghi nhớ: {k.lesson}</p>}
    </>
  );
}
