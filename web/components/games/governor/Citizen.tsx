// Tranh ba người dân của Thống Đốc Ngân Hàng (#103): anh thợ, chị bán rau, chú tàu hàng. Mặt đổi theo mức -4..4: cười, lo,
// khổ, nổi giận; nóng thì đổ mồ hôi, lạnh thì rơi nước mắt.
const MOUTHS = ["M46 73q14 15 28 0q-14 5-28 0z", "M49 74q11 8 22 0", "M50 79q10-7 20 0", "M50 80q10-10 20 0", "M47 82q13-19 26 0q-13-6-26 0z"];

export function Citizen({ who, level, className }: { who: number; level: number; className?: string }) {
  const a = Math.min(4, Math.abs(level));
  const hot = level > 1, cold = level < -1;
  const skin = a === 4 ? "fill-gov-skin-angry" : hot ? "fill-gov-skin-hot" : cold ? "fill-gov-skin-cold" : "fill-gov-skin";
  // Lông mày: ngang khi yên, xếch lên giữa khi lo, chau xuống khi giận
  const brow = a < 2 ? 0 : a < 4 ? 4 : -5;
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className}>
      <path d="M18 120q2-28 42-28t42 28z" className={["fill-gov-worker", "fill-gov-seller", "fill-gov-sailor"][who]} />
      {who === 0 && <path d="M40 95l4 25h32l4-25" className="fill-gov-vest" />}
      {who === 2 && <path d="M50 92l10 14 10-14z" className="fill-gov-collar" />}
      <path d="M51 82h18v14q-9 7-18 0z" className={skin} />
      {who === 1 && <path d="M34 50q-4 26 4 38h44q8-12 4-38z" className="fill-gov-ink" />}
      <ellipse cx="60" cy="61" rx="25" ry="28" className={skin} />
      {who === 0 && (
        <>
          <path d="M30 46q0-30 30-30t30 30z" className="fill-gov-helmet" />
          <path d="M26 45h68v6H26zM55 16h10v28H55z" className="fill-gov-helmet-deep" />
        </>
      )}
      {who === 1 && (
        <>
          <path d="M14 49 60 14l46 35q-46 12-92 0z" className="fill-gov-straw" />
          <path d="M14 49q46 12 92 0M38 42l22-28 22 28M60 14v40" fill="none" strokeWidth={1.8} className="stroke-gov-straw-deep" />
        </>
      )}
      {who === 2 && (
        <>
          <path d="M33 42q0-24 27-24t27 24z" className="fill-gov-cap" />
          <path d="M31 41q29-9 58 0v7q-29-8-58 0z" className="fill-gov-cap-deep" />
          <circle cx="60" cy="31" r="5" className="fill-gov-brass" />
        </>
      )}
      <g fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-gov-ink">
        <path d={`M44 ${54 + brow / 2}l10 ${-brow}M66 ${54 - brow / 2}l10 ${brow}`} />
        {a === 0 && <path d="M45 62q4-5 8 0M67 62q4-5 8 0" />}
      </g>
      {a > 0 && <path d="M46 62a3 3 0 1 0 6 0a3 3 0 1 0-6 0M68 62a3 3 0 1 0 6 0a3 3 0 1 0-6 0" className="fill-gov-ink" />}
      <path d={MOUTHS[a]} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className={a === 0 || a === 4 ? "fill-gov-mouth stroke-gov-lip" : "fill-none stroke-gov-lip"} />
      {who === 2 && <path d="M49 71q11-7 22 0" fill="none" strokeWidth={4} strokeLinecap="round" className="stroke-gov-ink opacity-80" />}
      {hot && <path d="M88 56s6 8 6 12a6 6 0 0 1-12 0c0-4 6-12 6-12z" className="fill-gov-tear" />}
      {cold && <path d="M47 68s4 6 4 9a4 4 0 0 1-8 0c0-3 4-9 4-9z" className="fill-gov-tear" />}
    </svg>
  );
}
