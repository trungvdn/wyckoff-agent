"use client";

// Phân tích nâng cao, mở theo tab để trang không quá dài: sức khỏe thị trường (ba nhóm Xu hướng, Độ rộng, Dòng tiền; số đo
// rời kèm thay đổi 1 và 5 phiên, trạng thái nhóm theo quy tắc ghi rõ, không gộp thành điểm 0–100), độ rộng 60 phiên
// (HOSE), Wyckoff của VN-Index (tải `/api/analysis/VNINDEX` khi mở tab).
import { Activity, ArrowRight, ChevronDown, HeartPulse, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { getAnalysis } from "@/lib/api";
import { fmtCompactVnd, fmtDate, fmtDateShort, fmtDec1, fmtDec2, fmtInt, fmtPrice } from "@/lib/format";
import type { Analysis, BreadthHistoryRow, ChartEvent, MarketBreadth, MarketOverview } from "@/lib/types";
import { pickEvents } from "@/lib/wyckoffEvents";
import { plainCondition } from "@/lib/wyckoffText";
import type { Load } from "./useMarketData";
import { DataTag, Delta, MOMENTUM_PP, momentumOf, niceRange, PanelEmpty, PanelError, PanelSkeleton, Spark, tone, useSize, type DataScope, type Momentum } from "./parts";
import { TREND } from "./trend";

type Tab = "breadth" | "health" | "wyckoff";

function BreadthHistory({ rows }: { rows: BreadthHistoryRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [ma, setMa] = useState<"above20" | "above50" | "above200">("above50");
  if (!rows.length) return <PanelEmpty>Chưa có lịch sử độ rộng.</PanelEmpty>;
  const W = 600;
  const H = 150;
  const mid = H / 2;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.up, r.down)));
  const bw = W / rows.length;
  const r = rows[hover ?? rows.length - 1];
  const LH = 80;
  const linePts = rows.map((x, i) => (x[ma] == null ? null : `${i * bw + bw / 2},${LH - ((x[ma] ?? 0) / 100) * LH}`)).filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-10 flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] tabular-nums">
        <span className="text-fg">{fmtDate(r.t)}</span>
        <span className="text-pos">Tăng {fmtInt(r.up)}</span>
        <span className="text-neg">Giảm {fmtInt(r.down)}</span>
        <span className="text-ref">Đứng {fmtInt(r.unchanged)}</span>
        <span className="text-muted">Trên MA20 <span className="text-fg">{fmtDec1(r.above20)}%</span></span>
        <span className="text-muted">MA50 <span className="text-fg">{fmtDec1(r.above50)}%</span></span>
        <span className="text-muted">MA200 <span className="text-fg">{fmtDec1(r.above200)}%</span></span>
        {r.index != null && <span className="text-muted">VN-Index <span className="text-fg">{fmtPrice(r.index)}</span></span>}
      </div>
      <div>
        <div className="mb-1 text-xs text-muted">Số mã tăng (trên trục) và giảm (dưới trục) mỗi phiên, HOSE</div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-36 w-full" role="img"
          aria-label={`Độ rộng HOSE ${rows.length} phiên, phiên cuối ${r.up} mã tăng, ${r.down} mã giảm`}
          onMouseLeave={() => setHover(null)}>
          <line x1="0" x2={W} y1={mid} y2={mid} className="stroke-line-strong" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {rows.map((x, i) => (
            <g key={x.t} onMouseEnter={() => setHover(i)}>
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
              <rect x={i * bw + 0.5} y={mid - (x.up / max) * (mid - 2)} width={Math.max(bw - 1, 1)} height={(x.up / max) * (mid - 2)}
                className={cx("fill-pos", hover != null && hover !== i && "opacity-50")} />
              <rect x={i * bw + 0.5} y={mid} width={Math.max(bw - 1, 1)} height={(x.down / max) * (mid - 2)}
                className={cx("fill-neg", hover != null && hover !== i && "opacity-50")} />
            </g>
          ))}
        </svg>
      </div>
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>Tỷ lệ mã đóng cửa trên đường trung bình (%)</span>
          <div role="radiogroup" aria-label="Đường trung bình" className="inline-flex rounded-md border border-line-strong p-0.5">
            {(["above20", "above50", "above200"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={ma === k} onClick={() => setMa(k)}
                className={cx("h-7 cursor-pointer rounded px-2 text-xs max-sm:h-10", ma === k ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
                MA{k.slice(5)}
              </button>
            ))}
          </div>
        </div>
        <svg viewBox={`0 0 ${W} ${LH}`} preserveAspectRatio="none" className="h-20 w-full" aria-hidden="true">
          <line x1="0" x2={W} y1={LH / 2} y2={LH / 2} className="stroke-line" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <polyline points={linePts} fill="none" className="stroke-notice-info" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
          {hover != null && <line x1={hover * bw + bw / 2} x2={hover * bw + bw / 2} y1="0" y2={LH} className="stroke-muted" vectorEffect="non-scaling-stroke" />}
        </svg>
        <div className="flex justify-between text-xs text-muted tabular-nums"><span>{fmtDateShort(rows[0].t)}</span><span>đường đứt: 50%</span><span>{fmtDateShort(rows.at(-1)!.t)}</span></div>
      </div>
    </div>
  );
}


/** Ngưỡng trạng thái nhóm: thay đổi 5 phiên của số đo chính (điểm %) từ ±STATUS_PP là cải thiện / suy yếu. */
const STATUS_PP = MOMENTUM_PP;
type Status = Momentum;
const STATUS_META: Record<Exclude<Status, null>, { label: string; cls: string }> = {
  up: { label: "Cải thiện", cls: "bg-pos-soft text-pos" },
  down: { label: "Suy yếu", cls: "bg-neg-soft text-neg" },
  flat: { label: "Ổn định", cls: "bg-raised text-fg-2" },
};
const statusOf = momentumOf;

/** Chuỗi số đo theo phiên -> giá trị cuối, thay đổi so với phiên trước và 5 phiên trước. */
function series(values: (number | null)[]) {
  const v = values.filter((x): x is number => x != null);
  const last = v.at(-1) ?? null;
  const at = (k: number) => (v.length > k ? v[v.length - 1 - k] : null);
  const d1 = last != null && at(1) != null ? last - at(1)! : null;
  const d5 = last != null && at(5) != null ? last - at(5)! : null;
  return { v, last, d1, d5 };
}

function Row({ label, help, value, s, unit, deltas = true }: { label: string; help: string; value: string; s: ReturnType<typeof series>; unit: string; deltas?: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line py-2.5 first:border-0 first:pt-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-[13px] text-fg-2">{label}<HelpTip term={label}>{help}</HelpTip></span>
        <span className="text-lg leading-tight font-semibold text-fg tabular-nums">{value}</span>
        {deltas && <span className="flex flex-wrap gap-x-3"><Delta label="1 phiên" value={s.d1} unit={unit} /><Delta label="5 phiên" value={s.d5} unit={unit} /></span>}
      </div>
      {s.v.length > 2 && <Spark values={s.v.slice(-20)} className="h-9 w-24" tone={deltas ? tone(s.d5) : "text-fg-2"} fill />}
    </li>
  );
}

function Group({ title, status, rule, children }: { title: string; status: Status; rule: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-sunken p-4" aria-label={title}>
      <div className="flex items-center gap-2">
        <h3 className="m-0 text-[15px] font-semibold text-fg">{title}</h3>
        {status && (
          <span className={cx("inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold", STATUS_META[status].cls)} title={rule}>
            {STATUS_META[status].label}
          </span>
        )}
        <HelpTip term={`Trạng thái nhóm ${title}`}>{rule}</HelpTip>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">{children}</ul>
    </section>
  );
}

function Health({ b, d }: { b: MarketBreadth; d: MarketOverview }) {
  const h = b.health;
  if (!h) return <PanelEmpty>Chưa đủ dữ liệu sức khỏe thị trường.</PanelEmpty>;
  const rows = b.history;
  const a50 = series(rows.map((r) => r.above50));
  const a200 = series(rows.map((r) => r.above200));
  const a20 = series(rows.map((r) => r.above20));
  const upPct = series(rows.map((r) => r.up_pct));
  const val = series(rows.map((r) => (r.value > 0 ? r.value : null)));
  const vr = series(rows.map((r) => (r.value_ratio == null ? null : r.value_ratio * 100)));
  const kind = d.trend.kind;
  const ruleTail = `Chỉ mô tả số liệu, không phải dự báo.`;
  // Kết luận tổng hợp theo quy tắc ghi trong tooltip (không phải điểm số): mức hiện tại từ xu hướng VN-Index và tỷ lệ mã
  // trên MA50; thay đổi gần đây theo đa số trạng thái 5 phiên của ba nhóm
  const level = kind === "downtrend" || (a50.last != null && a50.last < 40) ? "yếu"
    : kind === "uptrend" && a50.last != null && a50.last > 60 ? "tốt" : "trung tính";
  const sts = [statusOf(a50.d5), statusOf(a20.d5), statusOf(vr.d5, 10)];
  const ups = sts.filter((x) => x === "up").length, downs = sts.filter((x) => x === "down").length;
  const recent = ups >= 2 ? "tín hiệu 5 phiên gần đây đang cải thiện" : downs >= 2 ? "tín hiệu 5 phiên gần đây đang suy yếu" : "chưa có thay đổi rõ trong 5 phiên";
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-fg">
        <span>Sức khỏe thị trường <span className={level === "yếu" ? "text-neg" : level === "tốt" ? "text-pos" : "text-fg-2"}>{level}</span>, {recent}.</span>
        <HelpTip term="Kết luận sức khỏe">Mức hiện tại: yếu khi VN-Index trong xu hướng giảm hoặc dưới 40% mã HOSE trên MA50; tốt khi VN-Index trong xu hướng tăng và trên 60% mã trên MA50; còn lại trung tính. Thay đổi gần đây: cải thiện (suy yếu) khi ít nhất 2 trong 3 nhóm bên dưới ở trạng thái cải thiện (suy yếu). Không gộp thành điểm số. {ruleTail}</HelpTip>
      </p>
      <div className="grid grid-cols-1 gap-3 wide:grid-cols-3">
        <Group title="Xu hướng" status={statusOf(a50.d5)}
          rule={`Cải thiện khi tỷ lệ mã HOSE trên MA50 tăng từ ${STATUS_PP} điểm % trở lên so với 5 phiên trước, suy yếu khi giảm từ ${STATUS_PP} điểm %, còn lại là ổn định. ${ruleTail}`}>
          <li className="flex flex-col gap-0.5 pb-2.5">
            <span className="text-[13px] text-fg-2">VN-Index</span>
            <span className={cx("text-lg leading-tight font-semibold", kind === "uptrend" ? "text-pos" : kind === "downtrend" ? "text-neg" : "text-fg")}>{kind ? TREND[kind].label : "Chưa đủ dữ liệu"}</span>
            {kind && <span className="text-xs text-muted tabular-nums">{fmtInt(d.trend.sessions)} phiên, từ {fmtDate(d.trend.since)}</span>}
            {/* Trạng thái hiện tại (quy tắc SMA của chỉ số) tách khỏi thay đổi gần đây (độ rộng MA50 so với 5 phiên trước) */}
            {kind && statusOf(a50.d5) && (
              <span className="text-[13px] text-fg-2">
                <span className={statusOf(a50.d5) === "up" ? "text-pos" : statusOf(a50.d5) === "down" ? "text-neg" : "text-fg-2"}>
                  {statusOf(a50.d5) === "up" ? "Đang cải thiện" : statusOf(a50.d5) === "down" ? "Đang suy yếu" : "Ổn định"}</span> trong 5 phiên
                <span className="text-muted"> (mã trên MA50 {a50.d5! > 0 ? "+" : ""}{fmtDec1(a50.d5)} điểm %)</span>
              </span>
            )}
          </li>
          <Row label="Mã trên MA50" help="Tỷ lệ mã HOSE có giá đóng cửa trên đường trung bình 50 phiên của chính mã đó." value={`${fmtDec1(a50.last)}%`} s={a50} unit=" đ%" />
          <Row label="Mã trên MA200" help="Tỷ lệ mã HOSE có giá đóng cửa trên đường trung bình 200 phiên của chính mã đó." value={`${fmtDec1(a200.last)}%`} s={a200} unit=" đ%" />
        </Group>
        <Group title="Độ rộng" status={statusOf(a20.d5)}
          rule={`Cải thiện khi tỷ lệ mã HOSE trên MA20 tăng từ ${STATUS_PP} điểm % trở lên so với 5 phiên trước, suy yếu khi giảm từ ${STATUS_PP} điểm %, còn lại là ổn định. ${ruleTail}`}>
          <Row label="Tỷ lệ mã tăng" help="Số mã HOSE tăng giá (gồm trần) chia cho tổng số mã có giao dịch trong phiên." value={`${fmtDec1(upPct.last)}%`} s={upPct} unit=" đ%" />
          <Row label="Mã trên MA20" help="Tỷ lệ mã HOSE có giá đóng cửa trên đường trung bình 20 phiên của chính mã đó." value={`${fmtDec1(a20.last)}%`} s={a20} unit=" đ%" />
          <li className="flex items-baseline justify-between border-t border-line pt-2.5 text-[13px]">
            <span className="text-fg-2">Đỉnh / đáy {fmtInt(h.high_low_sessions)} phiên</span>
            <span className="font-semibold tabular-nums"><span className="text-pos">{fmtInt(h.new_highs.length)}</span><span className="text-muted"> / </span><span className="text-neg">{fmtInt(h.new_lows.length)}</span></span>
          </li>
        </Group>
        <Group title="Dòng tiền" status={statusOf(vr.d5, 10)}
          rule={`Cải thiện khi GTGD HOSE so với trung bình 20 phiên cao hơn 5 phiên trước từ 10 điểm % trở lên, suy yếu khi thấp hơn từ 10 điểm %, còn lại là ổn định. ${ruleTail}`}>
          <Row label="GTGD HOSE (ước tính)" help="Giá trị khớp lệnh ước tính (giá đóng cửa × khối lượng) của các mã HOSE có dữ liệu." value={fmtCompactVnd(val.last)}
            s={val} unit="" deltas={false} />
          <Row label="GTGD so TB20" help="GTGD phiên chia cho trung bình 20 phiên trước, tính bằng %. 100% là bằng trung bình." value={vr.last == null ? "—" : `${fmtDec1(vr.last)}%`} s={vr} unit=" đ%" />
          <li className="flex flex-col gap-1 border-t border-line pt-2.5 text-[13px]">
            <span className="flex items-baseline justify-between"><span className="text-fg-2">Ngành tăng</span><span className="font-semibold text-fg tabular-nums">{fmtInt(h.sectors_up)}/{fmtInt(h.sectors_total)}</span></span>
            {h.top10_share_pct != null && <span className="flex items-baseline justify-between"><span className="text-fg-2">10 mã lớn nhất chiếm</span><span className="font-semibold text-fg tabular-nums">{fmtDec1(h.top10_share_pct)}% GTGD</span></span>}
            <span className="flex items-baseline justify-between" title={`VN-Index giảm từ ${fmtDec1(h.distribution_drop_pct)}% với khối lượng lớn hơn phiên trước, đếm trong ${h.distribution_lookback} phiên. Chỉ là số đếm, không phải tín hiệu đã kiểm định.`}>
              <span className="text-fg-2">Phiên phân phối ({fmtInt(h.distribution_lookback)} phiên)</span>
              <span className="font-semibold text-fg tabular-nums">{fmtInt(h.distribution_days.length)}</span>
            </span>
          </li>
        </Group>
      </div>
      <p className="m-0 text-xs text-muted">Các số đo đứng riêng, không gộp thành điểm số. Trạng thái nhóm theo quy tắc cố định ghi ở dấu (?) cạnh tên nhóm.</p>
    </div>
  );
}

const STATUS_TEXT: Record<string, string> = { confirmed: "Đã xác nhận", potential: "Chưa xác nhận", developing: "Đang hình thành", rejected: "Đã bác bỏ" };

/** Chú giải ngắn cho thuật ngữ Wyckoff hiện trên thẻ (sự kiện do engine phát hiện; định nghĩa đầy đủ ở khóa học). */
const GLOSSARY: Record<string, string> = {
  TR: "Trading range: vùng giá đi ngang giữa hỗ trợ và kháng cự, nơi cung cầu giằng co trước khi giá thoát ra.",
  "LH–LL": "Lower High – Lower Low: đỉnh sau thấp hơn đỉnh trước và đáy sau thấp hơn đáy trước, cấu trúc của xu hướng giảm.",
  "P&F": "Point & Figure: cách đếm số cột của vùng tích lũy hoặc phân phối để ước một mục tiêu giá. Chỉ là kịch bản tham khảo, không phải dự báo.",
  PS: "Preliminary Support: hỗ trợ sơ bộ, lực mua đầu tiên xuất hiện sau nhịp giảm dài.",
  SC: "Selling Climax: bán tháo cao trào, khối lượng và biên độ lớn.",
  AR: "Automatic Rally / Reaction: nhịp hồi (hoặc giảm) tự động ngay sau cao trào, xác định biên còn lại của vùng đi ngang.",
  ST: "Secondary Test: kiểm tra lại vùng cao trào với khối lượng thấp hơn.",
  Spring: "Spring: cú thủng hỗ trợ rồi nhanh chóng quay lại trong vùng đi ngang.",
  Test: "Test: phiên kiểm tra lại một mức giá quan trọng, thường với khối lượng thấp hơn, để xem cung (hoặc cầu) còn lại bao nhiêu.",
  SOS: "Sign of Strength: phiên tăng mạnh với khối lượng lớn, vượt kháng cự.",
  LPS: "Last Point of Support: nhịp điều chỉnh nhẹ sau SOS, giữ trên hỗ trợ mới.",
  BC: "Buying Climax: mua cao trào ở cuối nhịp tăng.",
  UT: "Upthrust: cú vượt kháng cự rồi quay lại trong vùng đi ngang.",
  UTAD: "Upthrust After Distribution: cú vượt kháng cự cuối cùng của vùng phân phối rồi thất bại.",
  SOW: "Sign of Weakness: phiên giảm mạnh với khối lượng lớn, thủng hỗ trợ.",
  LPSY: "Last Point of Supply: nhịp hồi yếu sau SOW, không vượt lại được hỗ trợ cũ.",
  ATR: "Average True Range: biên độ dao động trung bình mỗi phiên. \"0,96 ATR\" nghĩa là biên độ bằng 0,96 lần mức trung bình đó.",
};
const Term = ({ k, children }: { k: string; children?: React.ReactNode }) =>
  GLOSSARY[k] ? <span className="inline-flex items-center gap-1">{children ?? k}<HelpTip term={k}>{GLOSSARY[k]}</HelpTip></span> : <>{children ?? k}</>;

/** Bỏ mã nội bộ (TR#15) khỏi câu lý do của engine trên giao diện chính. */
const plain = (x: string | null | undefined) => (x ?? "").replace(/TR#\d+\s*/g, "Vùng giao dịch ").replace(/\s+/g, " ").trim();

const WINDOW = 120;   // số phiên của biểu đồ xem trước (trang Phân tích Wyckoff có đủ lịch sử)

/** Biểu đồ Wyckoff 120 phiên vẽ theo pixel: đường hoặc nến, trục giá (phải) và ngày (dưới), vùng trading range hiện
 *  tại kèm giá hỗ trợ, kháng cự; sự kiện của engine trong khung (đặc: đã xác nhận, rỗng: chưa, mờ gạch: đã bác bỏ, có
 *  thể ẩn). Nhãn sự kiện quá sát nhau thì ẩn bớt (vẫn có chấm và tooltip). Chỉ vẽ số API trả, không vẽ sự kiện suy đoán. */
function WyckoffChart({ a, events }: { a: Analysis; events: ChartEvent[] }) {
  const { ref, w, h } = useSize<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const [kind, setKind] = useState<"line" | "candle">("line");
  const [showRejected, setShowRejected] = useState(true);
  const n = Math.min(WINDOW, a.bars.length);
  const start = a.bars.length - n;
  const bars = a.bars.slice(start);
  const rng = a.ranges.find((r) => r.current) ?? null;
  const ev = showRejected ? events : events.filter((e) => e.status !== "rejected");
  const vals = [...bars.flatMap((x) => [x.h, x.l]), ...(rng ? [rng.support, rng.resistance] : [])];
  const ticks = niceRange(Math.min(...vals), Math.max(...vals), 4);
  const lo = ticks[0], hi = ticks.at(-1)!;
  const L = 6, R = 64, T = 18, B = 24;
  const pw = Math.max(1, w - L - R), ph = Math.max(1, h - T - B);
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * pw;
  const y = (v: number) => T + ph - ((v - lo) / (hi - lo || 1)) * ph;
  const line = bars.map((b0, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(b0.c).toFixed(1)}`).join("");
  const bw = Math.max(1, Math.min(7, (pw / n) * 0.6));
  const last = bars.at(-1);
  const dateTicks = [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1];
  // Nhãn sự kiện: bỏ nhãn cách nhãn trước dưới 34px theo chiều ngang (cùng phía), và nhãn sát nhãn giá cuối ở mép phải
  const shown = new Set<string>();
  let lastUp = -1e9, lastDown = -1e9;
  for (const e of ev) {
    const px = x(e.i - start);
    if (last && px > x(n - 1) - 20 && Math.abs(y(e.price) - y(last.c)) < 18) continue;
    if (e.above) { if (px - lastUp >= 34) { shown.add(`${e.kind}-${e.i}`); lastUp = px; } }
    else if (px - lastDown >= 34) { shown.add(`${e.kind}-${e.i}`); lastDown = px; }
  }
  // Nhãn giá hỗ trợ, kháng cự ở trục phải; bỏ nhãn trùng chỗ nhãn giá cuối
  const axisTags = rng ? [{ v: rng.resistance, col: "neg" }, { v: rng.support, col: "pos" }].filter((t) => !last || Math.abs(y(t.v) - y(last.c)) >= 18) : [];
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div role="radiogroup" aria-label="Kiểu biểu đồ Wyckoff" className="inline-flex rounded-lg border border-line-strong p-0.5">
          {([["line", "Đường"], ["candle", "Nến"]] as const).map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)}
              className={cx("h-7 cursor-pointer rounded-md px-2.5 transition-colors duration-150 max-sm:h-9", kind === id ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>{text}</button>
          ))}
        </div>
        <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-fg-2">
          <input type="checkbox" checked={showRejected} onChange={() => setShowRejected(!showRejected)} className="size-4 accent-pos" />
          Hiện sự kiện đã bác bỏ
        </label>
        <span className="ml-auto text-muted tabular-nums">{fmtInt(n)} phiên gần nhất, tới {fmtDateShort(last?.t)}</span>
      </div>
      <div ref={ref} className="relative h-[280px] w-full wide:h-[340px]" onMouseLeave={() => setTip(null)}>
        {w > 0 && h > 0 && (
          <svg width={w} height={h} className="absolute inset-0" role="img"
            aria-label={`VN-Index ${fmtInt(n)} phiên gần nhất${rng ? `, vùng giao dịch ${fmtPrice(rng.support)} – ${fmtPrice(rng.resistance)}` : ""}, ${fmtInt(ev.length)} sự kiện Wyckoff`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={L + pw} y1={y(t)} y2={y(t)} stroke="var(--color-grid)" />
                <text x={L + pw + 6} y={y(t)} dy="0.32em" className="fill-muted text-[11px] tabular-nums">{fmtPrice(t)}</text>
              </g>
            ))}
            {dateTicks.map((i) => (
              <text key={i} x={x(i)} y={h - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="fill-muted text-[11px] tabular-nums">{fmtDateShort(bars[i]?.t)}</text>
            ))}
            {rng && (() => {
              const x0 = x(Math.max(0, rng.i0 - start)), x1 = x(Math.min(n - 1, Math.max(0, rng.i1 - start)));
              return (
                <>
                  <rect x={x0} y={y(rng.resistance)} width={Math.max(2, x1 - x0)} height={Math.max(1, y(rng.support) - y(rng.resistance))}
                    fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth={1} />
                  <text x={x0 + 4} y={y(rng.resistance) + 13} className="fill-fg-2 text-[11px]">Vùng giao dịch (TR)</text>
                  <line x1={L} x2={L + pw} y1={y(rng.resistance)} y2={y(rng.resistance)} stroke="var(--color-neg)" strokeDasharray="5 4" opacity={0.85} />
                  <line x1={L} x2={L + pw} y1={y(rng.support)} y2={y(rng.support)} stroke="var(--color-pos)" strokeDasharray="5 4" opacity={0.85} />
                </>
              );
            })()}
            {kind === "line"
              ? <path d={line} fill="none" stroke="var(--color-fg-2)" strokeWidth={1.75} strokeLinejoin="round" />
              : bars.map((b0, i) => {
                const up = b0.c >= b0.o;
                const col = up ? "var(--color-pos)" : "var(--color-neg)";
                return (
                  <g key={b0.t}>
                    <line x1={x(i)} x2={x(i)} y1={y(b0.h)} y2={y(b0.l)} stroke={col} strokeWidth={1} />
                    <rect x={x(i) - bw / 2} y={y(Math.max(b0.o, b0.c))} width={bw} height={Math.max(1, Math.abs(y(b0.o) - y(b0.c)))} fill={col} />
                  </g>
                );
              })}
            {ev.map((e) => {
              const cx0 = x(e.i - start), cy = y(e.price), key = `${e.kind}-${e.i}`;
              const off = e.status === "rejected";
              const lines = [`${e.kind} · ${fmtDate(e.t)} · ${fmtPrice(e.price)}`, `${STATUS_TEXT[e.status] ?? e.status} · ${e.current ? "thuộc vùng giao dịch hiện tại" : "thuộc chu kỳ trước"}`];
              return (
                <g key={key} className="cursor-default" opacity={off ? 0.6 : 1} onMouseEnter={() => setTip({ x: cx0, y: cy, lines })} onMouseLeave={() => setTip(null)}>
                  <circle cx={cx0} cy={cy} r={10} fill="transparent" />
                  <circle cx={cx0} cy={cy} r={4} fill={e.status === "confirmed" ? "var(--color-event)" : "var(--color-surface)"} stroke={off ? "var(--color-fg-2)" : "var(--color-event)"} strokeWidth={1.5} />
                  {shown.has(key) && <text x={cx0} y={e.above ? cy - 9 : cy + 17} textAnchor="middle" className={cx("text-[11px] font-semibold", off ? "fill-fg-2 line-through" : "fill-event")}>{e.kind}</text>}
                </g>
              );
            })}
            {axisTags.map((t) => (
              <g key={t.col}>
                <rect x={L + pw + 2} y={y(t.v) - 9} width={R - 4} height={18} rx={4} fill="var(--color-surface)" stroke={`var(--color-${t.col})`} strokeWidth={1} />
                <text x={L + pw + 6} y={y(t.v)} dy="0.32em" className={cx("text-[11px] tabular-nums", t.col === "neg" ? "fill-neg" : "fill-pos")}>{fmtPrice(t.v)}</text>
              </g>
            ))}
            {last && (
              <g>
                <circle cx={x(n - 1)} cy={y(last.c)} r={3.5} fill="var(--color-fg)" />
                <rect x={L + pw + 2} y={y(last.c) - 9} width={R - 4} height={18} rx={4} fill="var(--color-fg)" />
                <text x={L + pw + 6} y={y(last.c)} dy="0.32em" className="fill-bg text-[11px] font-semibold tabular-nums">{fmtPrice(last.c)}</text>
              </g>
            )}
          </svg>
        )}
        {tip && (
          <div role="tooltip" className="pointer-events-none absolute z-10 rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap text-fg shadow-lg tabular-nums"
            style={{ left: Math.min(Math.max(0, tip.x - 110), Math.max(0, w - 240)), top: tip.y > 60 ? tip.y - 50 : tip.y + 14 }}>
            {tip.lines.map((l, i) => <div key={l} className={i ? "text-fg-2" : "font-medium"}>{l}</div>)}
          </div>
        )}
      </div>
      <ul aria-label="Chú giải biểu đồ Wyckoff" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-fg-2">
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-event" />Sự kiện đã xác nhận</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full border-[1.5px] border-event" />Chưa xác nhận</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full border-[1.5px] border-fg-2 opacity-60" /><span className="line-through">Đã bác bỏ</span></li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-0 w-4 border-t border-dashed border-neg" />Kháng cự</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-0 w-4 border-t border-dashed border-pos" />Hỗ trợ</li>
      </ul>
    </div>
  );
}

/** Màu từng ô tiến độ: đạt xanh, chưa đạt trung tính; điều kiện của giai đoạn đã bị bác bỏ thì đỏ. */
const STEP = { met: "bg-pos", unmet: "bg-raised ring-1 ring-inset ring-line-strong", rejected: "bg-neg/70" };

function WyckoffTab({ scopeOf }: { scopeOf: (day: string | null | undefined) => DataScope | null }) {
  const [a, setA] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [histOpen, setHistOpen] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    getAnalysis("VNINDEX", "1D", { signal: ac.signal }).then(setA).catch((e: unknown) => {
      if (!ac.signal.aborted) setErr(e instanceof Error ? e.message : "Không tải được phân tích.");
    });
    return () => ac.abort();
  }, [tick]);
  // Bảng và biểu đồ cùng một bộ chọn (lib/wyckoffEvents.ts): "gần nhất" chỉ trong vùng giao dịch hiện tại của engine
  const pick = useMemo(() => (a ? pickEvents(a.chart_events, a.bars.length - Math.min(WINDOW, a.bars.length)) : null), [a]);
  if (err && !a) return <PanelError message={err} onRetry={() => { setErr(null); setTick((t) => t + 1); }} />;
  if (!a || !pick) return <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]"><Skeleton className="h-[340px]" /><Skeleton className="h-[340px]" /></div>;
  // Chỉ ghi "đã xác nhận" khi engine xác nhận; còn lại là "nghiêng về" kèm badge Chưa xác nhận
  const st = a.stage;
  const status = st.revision_status ?? (a.phase.phase === "potential" ? "potential" : null);
  const confirmed = status === "confirmed";
  const rejected = status === "rejected";
  const name = st.stage ?? (a.phase.phase && a.phase.phase !== "potential" ? `Trading range, pha ${a.phase.phase}` : null);
  const conds = (st.trend_conditions ?? []).map((c) => plainCondition(c, fmtDec2));
  const met = conds.filter((c) => c.met).length;
  const fail = a.scenarios.items.find((x) => x.key === "breakdown_fail" || x.key.endsWith("_fail")) ?? null;
  const cur = a.scenarios.items.find((x) => x.current) ?? null;
  const tgt = st.stage === "Markdown" ? a.target_down : st.stage === "Markup" ? a.target : (a.target_down ?? a.target);
  const latest = pick.latest;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-5 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
        <div className="wide:sticky wide:top-24 wide:self-start"><WyckoffChart a={a} events={pick.inChart} /></div>
        <div className="flex min-w-0 flex-col gap-4 text-sm">
          <div className="flex flex-col gap-1.5">
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">{confirmed ? "Giai đoạn" : "Cấu trúc nghiêng về"}<DataTag scope={scopeOf(a.as_of)} /></span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold text-fg">{name ? (confirmed ? name : `Nghiêng về ${name}`) : "Chưa rõ cấu trúc"}</span>
              {status && <span className={cx("inline-flex h-6 items-center gap-1 rounded-md border px-2 text-xs font-medium",
                confirmed ? "border-pos/40 text-pos" : rejected ? "border-neg/40 text-neg" : "border-notice-warn/40 text-notice-warn")}>{confirmed ? "✓" : rejected ? "✕" : "○"} {STATUS_TEXT[status] ?? status}</span>}
            </span>
            {conds.length > 0 && (
              <span className="flex items-center gap-2 text-[13px] text-fg-2 tabular-nums">
                <span className="flex gap-1" aria-hidden="true">{conds.map((c) => <span key={c.key} className={cx("h-2 w-6 rounded-full", c.met ? STEP.met : rejected ? STEP.rejected : STEP.unmet)} />)}</span>
                <span><span className="font-semibold text-fg">{fmtInt(met)}/{fmtInt(conds.length)}</span> điều kiện đạt</span>
                <HelpTip term="Tiến độ xác nhận">Số điều kiện trong quy tắc xác nhận của engine đã đạt tại phiên {fmtDateShort(a.as_of)}. Không phải xác suất: chỉ khi đủ mọi điều kiện engine mới xác nhận giai đoạn.</HelpTip>
              </span>
            )}
            <span className="text-[13px] text-fg-2">{plain(a.phase.reason || st.reason)}</span>
          </div>
          {conds.length > 0 && (
            <section aria-label="Điều kiện xác nhận" className="flex flex-col gap-1.5">
              <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Điều kiện xác nhận</h3>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
                {conds.map((c) => (
                  <li key={c.key} className="flex items-start gap-2">
                    <span aria-hidden="true" className={cx("mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[11px] font-bold", c.met ? "bg-pos/20 text-pos" : "border border-line-strong text-muted")}>{c.met ? "✓" : ""}</span>
                    <span className="min-w-0">
                      <span className={cx("inline-flex flex-wrap items-center gap-1", c.met ? "font-medium text-fg" : "text-fg-2")}>
                        {c.label}{c.terms.map((t) => <HelpTip key={t} term={t}>{GLOSSARY[t]}</HelpTip>)}
                        <span className="sr-only">{c.met ? ": đạt" : ": chưa đạt"}</span>
                      </span>
                      <span className="block text-[13px] leading-relaxed text-fg-2 tabular-nums" title={`Chi tiết kỹ thuật của engine: ${c.raw}`}>{c.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {fail && fail.evidence.length > 0 && (
            <section aria-label="Điều kiện bác bỏ" className="flex flex-col gap-1.5 rounded-lg bg-sunken px-3 py-2">
              <h3 className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Kịch bản không còn hiệu lực khi</h3>
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4 text-[13px] text-fg-2 marker:text-muted">
                {fail.evidence.map((e) => <li key={e.text}>{e.text}{a.phase.support != null && /hỗ trợ cũ/i.test(e.text) ? ` (${fmtPrice(a.phase.support)})` : ""}</li>)}
              </ul>
            </section>
          )}
          {!conds.length && cur && <p className="m-0 text-[13px] text-fg-2"><span className="font-medium text-fg">Engine đang theo dõi:</span> {cur.title}.</p>}
          <dl className="m-0 flex flex-col gap-2 border-t border-line pt-3 text-[13px] tabular-nums">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">Sự kiện gần nhất của vùng giao dịch hiện tại</dt>
              <dd className="m-0 text-right text-fg">{latest ? <><Term k={latest.kind} /> {fmtDate(latest.t)} · {STATUS_TEXT[latest.status] ?? latest.status}</> : <span className="text-fg-2">Chưa có</span>}</dd>
            </div>
            {!latest && <p className="m-0 -mt-1 text-xs text-fg-2">Chưa có sự kiện được xác nhận trong vùng giao dịch hiện tại{pick.current.length ? ` (${fmtInt(pick.current.length)} sự kiện đã bị bác bỏ, vẽ mờ trên biểu đồ)` : ""}.</p>}
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted"><Term k="TR">Vùng giao dịch (TR)</Term></dt>
              <dd className="m-0 text-right text-fg">{a.phase.support != null && a.phase.resistance != null ? `${fmtPrice(a.phase.support)} – ${fmtPrice(a.phase.resistance)}` : "—"}</dd>
            </div>
          </dl>
          {tgt && (
            <div className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2 text-[13px]">
              <span className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted uppercase">Mục tiêu theo kịch bản<HelpTip term="P&F">{GLOSSARY["P&F"]}</HelpTip></span>
              <span className="text-fg-2">
                {confirmed ? "Theo kịch bản đang có hiệu lực" : `Nếu ${name ?? "giai đoạn"} được engine xác nhận`}, mức tham khảo {tgt.direction === "down" ? "phía dưới" : "phía trên"} khoảng{" "}
                <span className="font-semibold text-fg tabular-nums" title={`Số của engine: ${fmtPrice(tgt.conservative)}`}>{fmtInt(Math.round(tgt.conservative))}</span> (thận trọng)
                {tgt.aggressive !== tgt.conservative ? <>{" "}– <span className="font-semibold text-fg tabular-nums" title={`Số của engine: ${fmtPrice(tgt.aggressive)}`}>{fmtInt(Math.round(tgt.aggressive))}</span></> : null}
                {tgt.provisional ? ", tạm tính" : ""}. Không phải dự báo.
              </span>
            </div>
          )}
          {pick.history.length > 0 && (
            <div className="rounded-lg border border-line">
              <button type="button" aria-expanded={histOpen} aria-controls="wy-history" onClick={() => setHistOpen(!histOpen)}
                className="flex min-h-10 w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] text-fg-2 transition-colors duration-150 hover:text-fg">
                Sự kiện của các chu kỳ trước ({fmtInt(pick.history.length)})
                <ChevronDown aria-hidden="true" className={cx("ml-auto size-4 transition-transform duration-150 motion-reduce:transition-none", histOpen && "rotate-180")} />
              </button>
              {histOpen && (
                <ul id="wy-history" className="m-0 flex list-none flex-col gap-1 border-t border-line px-3 py-2 text-[13px] text-fg-2 tabular-nums">
                  {pick.history.map((e) => <li key={`${e.kind}-${e.i}`} className="flex justify-between gap-2"><span><Term k={e.kind} /> {fmtDate(e.t)}</span><span>{STATUS_TEXT[e.status] ?? e.status}</span></li>)}
                  <li className="text-xs text-muted">Không thuộc vùng giao dịch hiện tại, chỉ để tham khảo.</li>
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-xs text-muted">Biểu đồ: {fmtInt(Math.min(WINDOW, a.bars.length))} phiên gần nhất; bảng bên phải theo vùng giao dịch hiện tại của engine. Mô tả trạng thái, không phải dự báo hay khuyến nghị mua bán.</span>
        <Link href="/co-phieu/VNINDEX" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-pos/40 px-3 text-[13px] font-medium text-pos no-underline transition-colors duration-150 hover:bg-pos/10">
          Khám phá phân tích Wyckoff chuyên sâu <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  );
}

export function MarketAdvanced({ breadth, d, scope, scopeOf, onRetry }: {
  breadth: Load<MarketBreadth>; d: MarketOverview; scope: DataScope | null; scopeOf: (day: string | null | undefined) => DataScope | null; onRetry: () => void;
}) {
  const [tab, setTab] = useState<Tab>("health");
  const b = breadth.data;
  const tabs = [
    { key: "health", label: <span className="inline-flex items-center gap-1.5"><HeartPulse aria-hidden="true" className="size-4" />Sức khỏe thị trường</span> },
    { key: "breadth", label: <span className="inline-flex items-center gap-1.5"><Activity aria-hidden="true" className="size-4" />Độ rộng lịch sử</span> },
    { key: "wyckoff", label: <span className="inline-flex items-center gap-1.5"><ShieldAlert aria-hidden="true" className="size-4" />Wyckoff</span> },
  ] as const;
  return (
    <section aria-label="Phân tích nâng cao" className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <UnderlineTabs label="Phân tích nâng cao" tabs={tabs.map((t) => ({ key: t.key, label: t.label, active: tab === t.key, id: `adv-${t.key}`, controls: "adv-panel", onClick: () => setTab(t.key) }))}
        tabsClassName="gap-4 overflow-x-auto [scrollbar-width:none] sm:gap-6"
        trailing={tab !== "wyckoff" ? <DataTag scope={scope} /> : null} />
      <div id="adv-panel" role="tabpanel" aria-labelledby={`adv-${tab}`} className="min-h-[280px]">
        {tab === "wyckoff" ? <WyckoffTab scopeOf={scopeOf} /> :
          breadth.loading && !b ? <PanelSkeleton rows={8} /> : breadth.error && !b ? <PanelError message={breadth.error} onRetry={onRetry} /> :
            !b ? null : tab === "breadth" ? <BreadthHistory rows={b.history} /> : <Health b={b} d={d} />}
      </div>
    </section>
  );
}
