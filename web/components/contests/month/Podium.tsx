// Sân khấu của banner Giải tháng: lưới ánh sáng phía sau và bục ba hạng đầu ở phiên đang xem. Kiểu dáng ở app/contest.css.
import { Crown } from "lucide-react";
import { memo, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { fmtPct2 } from "@/lib/format";
import type { CrestTone, MonthRow } from "@/lib/contestMonth";
import { Crest, TONE_VAR } from "./Crest";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export const Arena = memo(function Arena() {
  return (
    <svg viewBox="0 0 1100 300" preserveAspectRatio="none" className="ct-arena" aria-hidden="true" fill="none">
      {range(46).map((i) => <path key={`a${i}`} d={`M${675 + (i - 23) * 7} 148L${665 + (i - 23) * 49} 300`} opacity=".14" />)}
      {range(11).map((i) => <path key={`b${i}`} d={`M0 ${161 + i * i * 1.18}H1100`} opacity=".12" />)}
      {range(6).map((i) => <path key={`c${i}`} d={`M0 ${268 + i * 6}Q216 ${133 + i * 4} 530 163T1140 ${50 + i * 9}`} strokeWidth={i === 2 ? 1.6 : 0.7} opacity={i === 2 ? 0.32 : 0.13} />)}
      {range(118).map((i) => (
        <circle key={`d${i}`} cx={230 + ((i * 379) % 862)} cy={6 + ((i * 113) % 201)} r={0.5 + (i % 5) * 0.18} stroke="none"
          className={i % 2 ? "fill-medal-gold" : "fill-pos-hover"} opacity={0.13 + (i % 4) * 0.12} />
      ))}
    </svg>
  );
});

const LEAF = "M-51 1Q-64 -2 -61 -14Q-53 -10 -51 1M-51 0Q-50 -10 -43 -13Q-41 -5 -51 0";
const half = range(7).map((z) => <path key={z} transform={`rotate(${-59 + z * 15})`} d={LEAF} />);

const METAL: CrestTone[] = ["gold", "silver", "bronze"];

/** `top`: ba hạng đầu; thiếu người (giải Sắp mở, chưa xếp hạng) thì chỉ còn bục trống */
export function Podium({ top, crest, pick }: {
  top: MonthRow[]; crest: (row: MonthRow) => { emblem: number; tone: CrestTone }; pick: (row: MonthRow) => void;
}) {
  return (
    <ol className="ct-podium" aria-label="Ba người đang dẫn đầu">
      {[1, 0, 2].map((rank) => {
        const row = top[rank];
        const block = <span className="ct-block"><span>{rank + 1}</span></span>;
        return (
          <li key={rank} value={rank + 1} className={cx("ct-step", `ct-step-${rank + 1}`)} style={{ "--metal": TONE_VAR[METAL[rank]] } as CSSProperties}>
            {row ? (
              <button type="button" onClick={() => pick(row)} aria-label={`Hạng ${rank + 1}: ${row.r.nickname}, ROI ${fmtPct2(row.p.roi_pct)}. Đối đầu`}>
                <span className="ct-glory">
                  {rank === 0 && (
                    <>
                      <Crown className="ct-crown" fill="currentColor" strokeWidth={1.8} aria-hidden="true" />
                      <svg className="ct-leaves" viewBox="-70 -55 140 110" fill="currentColor" aria-hidden="true">{half}<g transform="scale(-1 1)">{half}</g></svg>
                    </>
                  )}
                  <Crest {...crest(row)} />
                </span>
                <span className="ct-name">{row.r.you ? "Bạn" : row.r.nickname}</span>
                <span className="ct-roi">{fmtPct2(row.p.roi_pct)}</span>
                {block}
              </button>
            ) : block}
          </li>
        );
      })}
    </ol>
  );
}
