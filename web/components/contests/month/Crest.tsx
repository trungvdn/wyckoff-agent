// Huy hiệu hình khiên của người chơi ở trang Giải tháng: tám hình, màu theo hạng hoặc biệt danh (crestOf, lib/contestMonth.ts).
// Lòng khiên luôn tối nên màu lấy theo bộ Tối ở mọi giao diện (`.ct-crest` trong app/contest.css).
import { useId } from "react";
import { cx } from "@/components/ui/Card";
import type { CrestTone } from "@/lib/contestMonth";

const EMBLEMS = [
  "M8 22L38 31 44 40 34 36 20 34ZM17 37L40 42 44 50 28 46ZM28 50L44 54 50 78 36 64ZM43 24L58 24 65 30 64 36 57 33 54 48 50 64 45 49 48 33 41 31 54 30ZM62 31L92 22 80 34 65 36 57 40ZM83 37L60 42 56 50 72 46ZM72 50L56 54 50 78 64 64Z",
  "M18 17L39 30 50 26 61 30 82 17 76 44 80 59 64 52 70 38 54 47 50 65 46 47 30 38 36 52 20 59 24 44ZM25 59L41 53 48 67 52 67 59 53 75 59 50 79ZM34 44L44 49 40 50ZM66 44L56 49 60 50Z",
  "M11 18Q15 35 37 31L42 36 32 43Q11 39 11 18ZM89 18Q85 35 63 31L58 36 68 43Q89 39 89 18ZM23 45L33 46 37 53 29 51ZM77 45L67 46 63 53 71 51ZM35 44L45 34 55 34 65 44 54 50 52 62 48 62 46 50ZM35 49L43 53 46 63 39 59ZM65 49L57 53 54 63 61 59ZM42 62L50 66 58 62 62 68 56 75 44 75 38 68Z",
  "M13 28L79 20 62 34 34 37ZM27 42L57 38 46 50 84 30 68 53 38 71 43 54ZM30 56L39 57 31 68Z",
  "M16 24L37 35 50 32 63 35 84 24 75 55 50 78 25 55 36 57 50 70 64 57 75 55 58 57 50 65 42 57 25 55ZM28 43L43 47 45 53ZM72 43L57 47 55 53Z",
  "M18 24L50 35 82 24 75 57 50 78 25 57ZM25 40L45 45 42 54 32 54ZM75 40L55 45 58 54 68 54ZM45 56L55 56 50 64Z",
  "M12 55L42 21 68 32 57 38 87 44 63 50 29 75 43 52 25 60 50 35Z",
  "M15 35L35 24 50 37 65 24 85 35 79 56 68 50 72 38 65 34 60 44 64 55 50 76 36 55 40 44 35 34 28 38 32 50 21 56Z",
];
const SHIELD = "M50 3L92 18 87 56 76 73 50 95 24 73 13 56 8 18Z";

/** Biến màu của tông: huy hiệu, đường và số của đối thủ, bục vinh danh */
export const TONE_VAR: Record<CrestTone, string> = {
  gold: "var(--color-medal-gold)", silver: "var(--color-medal-silver)", bronze: "var(--color-medal-bronze)", you: "var(--color-pos)",
  violet: "var(--color-jersey-climb)", blue: "var(--color-jersey-steady)", coral: "var(--color-crest-coral)", olive: "var(--color-crest-olive)",
};

export function Crest({ emblem, tone, className }: { emblem: number; tone: CrestTone; className?: string }) {
  const id = `crest-${useId().replace(/[^\w-]/g, "")}`;
  const c = TONE_VAR[tone];
  return (
    <svg viewBox="0 0 100 100" className={cx("ct-crest flex-none", className)} aria-hidden="true">
      <linearGradient id={id} x1="0" y1="0" x2=".85" y2="1">
        <stop style={{ stopColor: "var(--color-crest-shine)" }} /><stop offset=".24" style={{ stopColor: c }} />
        <stop offset=".45" style={{ stopColor: "var(--color-crest-shine)" }} /><stop offset=".54" style={{ stopColor: c }} />
        <stop offset="1" style={{ stopColor: c }} stopOpacity=".55" />
      </linearGradient>
      <path d={SHIELD} style={{ fill: "var(--color-crest-field)" }} stroke={`url(#${id})`} strokeWidth="3" />
      <path d={SHIELD} style={{ fill: c, stroke: c }} fillOpacity=".09" transform="translate(5 5) scale(.9)" />
      <path d="M50 9V87L72 68 82 54 86 22Z" style={{ fill: c }} opacity=".1" />
      <path d={EMBLEMS[emblem]} fillRule="evenodd" fill={`url(#${id})`} />
    </svg>
  );
}
