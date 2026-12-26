// Màn mở đầu của Thám tử Composite Man (#103): tranh bốn dấu chân, luật thưởng trong ba con số, nút vào ván, kỷ lục.
import { fmtInt } from "@/lib/format";
import { CASE_MS } from "@/lib/games/composite";
import { RUN, SEED_HIT, SEED_WHOLE } from "@/lib/games/compositeCases";
import { TrailScene } from "./art";
import { CTA } from "./styles";

const FACTS = [
  [`${RUN} vụ`, `${CASE_MS / 1000} giây mỗi vụ`],
  [`+${SEED_HIT}`, "mỗi dấu đúng"],
  [`+${SEED_WHOLE}`, "khi đủ bốn dấu"],
];

export function CompositeLobby({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="composite-title" className="game-card mx-auto grid w-full max-w-[1240px] overflow-hidden rounded-2xl md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <TrailScene className="h-auto w-full md:order-2 md:h-full" />
      <div className="flex flex-col items-start justify-center gap-[18px] p-5 md:p-9">
        <h1 id="composite-title" className="m-0 text-[34px] leading-[1.05] font-bold tracking-[-0.02em] text-fg sm:text-[clamp(38px,4vw,52px)]">Thám tử Composite&nbsp;Man</h1>
        <p className="m-0 max-w-[38ch] text-[17px] leading-relaxed text-fg-2">Tay to không để lại tên, chỉ để lại dấu chân trên biểu đồ. Lần theo SC, AR, ST, Spring đúng thứ tự trước khi hết giờ.</p>
        <button type="button" onClick={onStart} className={`${CTA} max-md:w-full`}>Lần theo dấu</button>
        <dl className="m-0 grid grid-cols-3 gap-x-[clamp(14px,3vw,28px)] tabular-nums">
          {FACTS.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm leading-snug text-muted">{label}</dt>
              <dd className="m-0 text-[25px] leading-tight font-bold text-fg">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 max-w-[62ch] text-sm text-muted">
          {best > 0 && <>Kỷ lục của bạn: <b className="text-fg tabular-nums">{fmtInt(best)}</b> Hạt Mầm. </>}
          Composite Man là mô hình tư duy của Wyckoff, không phải một người có thật. Trò chơi luyện đọc biểu đồ, không phải khuyến nghị mua bán.
        </p>
      </div>
    </section>
  );
}
