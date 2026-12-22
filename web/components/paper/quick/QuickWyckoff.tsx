// Popup Phân tích Wyckoff: kết luận, thanh cầu so với cung, giá trong nền kèm pha, ba dòng bằng chứng, điều cần chờ.
import { Clock3 } from "lucide-react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate } from "@/lib/format";
import { readingHref } from "@/lib/market";
import type { WyckoffQuick } from "@/lib/quick";
import type { Lean } from "@/lib/reading";
import { Footer, Headline, Note, Row } from "./bits";

function LeanTag({ lean }: { lean: Lean }) {
  return (
    <span className={cx("text-xs font-semibold whitespace-nowrap", lean > 0 ? "text-pos" : lean < 0 ? "text-neg" : "text-muted")}>
      {lean > 0 ? <><span aria-hidden="true">▲ </span>Cầu</> : lean < 0 ? <><span aria-hidden="true">▼ </span>Cung</> : "Chưa rõ"}
    </span>
  );
}

function Cells({ met, total, side, reverse }: { met: number; total: number; side: "demand" | "supply"; reverse?: boolean }) {
  return (
    <span aria-hidden="true" className="flex flex-1 gap-[3px]">
      {Array.from({ length: total }, (_, i) => {
        const on = reverse ? total - i <= met : i < met;
        return <i key={i} className={cx("h-1.5 flex-1 rounded-[2px]", !on ? "bg-line-strong" : side === "demand" ? "bg-pos" : "bg-neg")} />;
      })}
    </span>
  );
}

/** Hai phía gặp nhau ở giữa khi có nền; một thanh khi mới đọc được xu hướng. */
function Meter({ meter }: { meter: WyckoffQuick["meter"] }) {
  if (meter.length === 0) return null;
  const word = (m: WyckoffQuick["meter"][number]) => (
    <span className={cx("flex-none", m.side === "demand" ? "text-pos" : "text-neg")}>{m.label} {m.met}/{m.total}</span>
  );
  const [a, b] = meter;
  return (
    <div title="Số điều kiện đã đạt" className="mt-3 flex items-center gap-2.5 text-xs font-semibold tabular-nums">
      {word(a)}
      <span className="flex flex-1 gap-[3px]">
        <Cells {...a} reverse={!!b} />
        {b && <Cells {...b} />}
      </span>
      {b ? word(b) : <span className="flex-none font-medium text-muted">điều kiện</span>}
    </div>
  );
}

const W = 364, H = 112, AXIS = 46, LABEL = 13;

function BaseChart({ d }: { d: WyckoffQuick }) {
  const closes = d.line.map((p) => p[1]);
  const n = closes.length, last = closes[n - 1];
  const band = d.band;
  const all = [...closes, ...d.marks.map((m) => m.price), ...(band ? [band.support, band.resistance] : [])];
  const min = Math.min(...all), max = Math.max(...all), range = max - min || 1;
  const x = (i: number) => 3 + (i / Math.max(1, n - 1)) * (W - AXIS - 8);
  const y = (v: number) => 15 + ((max - v) / range) * (H - 33);
  // Nhãn sự kiện: lấy lần gần nhất của mỗi loại, bỏ nhãn chạm nhãn mới hơn cùng phía
  const marks: WyckoffQuick["marks"] = [];
  for (const m of [...d.marks].reverse()) {
    if (marks.some((k) => k.kind === m.kind || (k.above === m.above && Math.abs(x(k.i) - x(m.i)) < 44))) continue;
    marks.push(m);
  }
  // Giá cuối sát biên nền thì đẩy nhãn ra: ở giữa nếu nền đủ rộng, không thì ra ngoài
  const yh = band ? y(band.resistance) : 0;
  const yl = band ? Math.max(y(band.support), yh + LABEL) : 0;
  let yc = y(last);
  if (band && Math.abs(yc - yh) < LABEL) yc = yc < yh || yl - yh < 2 * LABEL ? yh - LABEL : yh + LABEL;
  else if (band && Math.abs(yc - yl) < LABEL) yc = yc > yl || yl - yh < 2 * LABEL ? yl + LABEL : yl - LABEL;
  const price = (v: number, at: number, cls: string) => <text x={W} y={at + 4} textAnchor="end" className={cx("font-mono text-xs tabular-nums", cls)}>{fmtBoardPrice(v)}</text>;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="block h-auto w-full overflow-visible"
      aria-label={`Giá ${d.symbol} ${n} phiên gần nhất, cuối cùng ${fmtBoardPrice(last)}${band ? `, vùng đi ngang ${fmtBoardPrice(band.support)} tới ${fmtBoardPrice(band.resistance)}` : ""}`}>
      {band && (
        <>
          <rect x={x(band.i0)} y={y(band.resistance)} width={x(band.i1) - x(band.i0)} height={y(band.support) - y(band.resistance)} className="fill-event/12" />
          <path d={`M${x(band.i0)} ${y(band.resistance)}H${W - AXIS}M${x(band.i0)} ${y(band.support)}H${W - AXIS}`} strokeDasharray="3 3" className="stroke-event/60" />
        </>
      )}
      <polyline points={closes.map((c, i) => `${x(i).toFixed(1)},${y(c).toFixed(1)}`).join(" ")} fill="none" strokeWidth={1.8} strokeLinejoin="round" className="stroke-fg" />
      {marks.map((m) => (
        <g key={m.kind}>
          <circle cx={x(m.i)} cy={y(m.price)} r={3.2} strokeWidth={2} className="fill-surface stroke-event" />
          <text x={x(m.i)} y={y(m.price) + (m.above ? -7 : 15)} textAnchor={x(m.i) > W - AXIS - 24 ? "end" : x(m.i) < 24 ? "start" : "middle"} className="fill-event text-xs font-semibold">{m.kind}</text>
        </g>
      ))}
      <circle cx={x(n - 1)} cy={y(last)} r={3.5} className="fill-fg" />
      {band && price(band.resistance, yh, "fill-event")}
      {band && price(band.support, yl, "fill-event")}
      {price(last, yc, "fill-fg font-semibold")}
    </svg>
  );
}

function Phases({ phase }: { phase: WyckoffQuick["phase"] }) {
  const current = phase.steps.find((s) => s.status === "current");
  if (!current) return <p className="m-0 mt-2 text-center text-xs font-medium text-muted">{phase.title}</p>;
  return (
    <ol aria-label={`Đang ở pha ${current.id}: ${current.name}`} className="m-0 mt-2 flex list-none gap-[3px] p-0 text-center text-xs">
      {phase.steps.map((s) => (
        <li key={s.id} aria-current={s.status === "current" ? "step" : undefined}
          className={cx("border-t-[3px] pt-1 whitespace-nowrap", s.status === "current" ? "flex-[2.4] border-event font-semibold text-fg" : cx("flex-1 text-faint", s.status === "done" ? "border-faint" : "border-line-strong"))}>
          {s.id}{s.status === "current" && ` · ${s.name}`}
        </li>
      ))}
    </ol>
  );
}

export function QuickWyckoff({ d }: { d: WyckoffQuick }) {
  return (
    <>
      <div className="px-[18px] pt-1">
        <Headline>{d.headline}</Headline>
        <Meter meter={d.meter} />
        <div className="mt-3"><BaseChart d={d} /></div>
        <Phases phase={d.phase} />
        <dl className="m-0 mt-2.5 border-t border-line">
          {d.rows.map((r) => <Row key={r.key} label={r.label} text={r.text}><LeanTag lean={r.lean} /></Row>)}
        </dl>
        {d.locked ? (
          <div className="flex items-center justify-between gap-3 pt-3 text-[13px] leading-[1.4] text-fg-2">
            <p className="m-0">Cung cầu, Composite Man và điều cần chờ có trong gói dịch vụ.</p>
            <UpgradeLink className="flex-none" />
          </div>
        ) : d.next && <Note note={d.next} icon={<Clock3 />} />}
      </div>
      <Footer href={readingHref(d.symbol)} label="Xem phân tích Wyckoff chi tiết" source={`Phiên ${fmtDate(d.as_of)}`} />
    </>
  );
}
