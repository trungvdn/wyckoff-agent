// Popup Phân tích cơ bản: kết luận quý gần nhất so với cùng kỳ, doanh thu và lãi 8 quý, bốn câu hỏi, điểm cần đọc kỹ.
import { CircleCheck, TriangleAlert } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDec2, fmtPct2 } from "@/lib/format";
import { fundamentalHref } from "@/lib/market";
import type { FundamentalQuick } from "@/lib/quick";
import { Footer, Headline, Note, Row } from "./bits";

type Ok = Extract<FundamentalQuick, { status: "ok" }>;
type Quarter = Ok["quarters"][number];

const tone = (x: number | null) => (x == null ? "text-muted" : x === 0 ? "text-ref" : x > 0 ? "text-pos" : "text-neg");

/** Cột 8 quý từ đường 0: quý gần nhất đậm, cùng kỳ năm trước đậm vừa; quý lỗ nằm dưới đường 0, màu giảm. */
function Bars({ quarters, field, fill, label }: { quarters: Quarter[]; field: "revenue" | "net_profit"; fill: string; label: string }) {
  const vals = quarters.map((q) => q[field]);
  const top = Math.max(0, ...vals.map((v) => v ?? 0)), low = Math.min(0, ...vals.map((v) => v ?? 0));
  const h = 58, span = top - low || 1, w = 160 / vals.length, zero = (top / span) * h;
  return (
    <svg viewBox={`0 0 160 ${h}`} preserveAspectRatio="none" role="img" className="mt-2 block h-[58px] w-full"
      aria-label={`${label}: ${quarters.map((q) => `${q.label} ${fmtCompactVnd(q[field])}`).join(", ")}`}>
      {vals.map((v, i) => {
        if (v == null) return null;
        const size = Math.max(1, (Math.abs(v) / span) * h);
        return (
          <rect key={quarters[i].label} x={i * w + 1.5} width={w - 3} y={v < 0 ? zero : zero - size} height={size}
            className={cx(v < 0 ? "fill-neg" : fill, i === vals.length - 1 ? "opacity-100" : i === vals.length - 5 ? "opacity-60" : "opacity-30")}>
            <title>{`${quarters[i].label}: ${fmtCompactVnd(v)}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}

function Trend({ label, field, yoy, fill, quarters }: { label: string; field: "revenue" | "net_profit"; yoy: number | null; fill: string; quarters: Quarter[] }) {
  const [num, unit] = fmtCompactVnd(quarters[quarters.length - 1]?.[field]).split(/\s/);
  return (
    <div className="min-w-0">
      <p className="m-0 text-xs text-muted">{label}</p>
      <p className="m-0 text-[21px] leading-[1.3] font-semibold whitespace-nowrap text-fg">
        <span className="font-mono tabular-nums">{num}</span>{unit && <span className="ml-1 text-[13px] font-medium text-muted">{unit}</span>}
      </p>
      <p className="m-0 text-xs font-medium whitespace-nowrap"><span className={cx("font-mono tabular-nums", tone(yoy))}>{fmtPct2(yoy)}</span> <span className="text-muted">so với cùng kỳ</span></p>
      <Bars quarters={quarters} field={field} fill={fill} label={label} />
      <p className="m-0 mt-1 flex justify-between font-mono text-xs text-faint tabular-nums"><span>{quarters[0]?.label}</span><span>{quarters[quarters.length - 1]?.label}</span></p>
    </div>
  );
}

export function QuickFundamental({ d }: { d: Ok & { symbol: string } }) {
  return (
    <>
      <div className="px-[18px] pt-1">
        <Headline>{d.headline}</Headline>
        <div className="mt-3 grid grid-cols-2 gap-5">
          <Trend label="Doanh thu quý" field="revenue" yoy={d.revenue_yoy} fill="fill-fin-revenue" quarters={d.quarters} />
          <Trend label="Lãi sau thuế quý" field="net_profit" yoy={d.profit_yoy} fill="fill-fin-profit" quarters={d.quarters} />
        </div>
        <dl className="m-0 mt-2.5 border-t border-line">
          {d.rows.map((r) => (
            <Row key={r.key} label={r.label} text={r.text} narrow>
              <span className="text-xs font-medium whitespace-nowrap text-muted">
                {r.name && `${r.name} `}<span className="font-mono text-sm font-semibold text-fg tabular-nums">{fmtDec2(r.value)}{r.value != null && r.unit === "pct" && "%"}</span>{r.value != null && r.unit === "times" && " lần"}
              </span>
            </Row>
          ))}
        </dl>
        {d.note && (d.flagged ? <Note note={d.note} icon={<TriangleAlert />} /> : <Note note={d.note} icon={<CircleCheck className="text-muted" />} />)}
      </div>
      <Footer href={fundamentalHref(d.symbol)} label="Xem phân tích cơ bản chi tiết" source={`Báo cáo ${d.period}`} />
    </>
  );
}
