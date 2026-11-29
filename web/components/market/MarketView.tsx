import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, CalendarDays, CalendarRange, ChartColumn, ChartColumnDecreasing, Check, Flame, Lightbulb, ListChecks, MoveHorizontal, TrendingUp } from "lucide-react";
import { Banner } from "@/components/dashboard/Banner";
import { TabStatus } from "@/components/layout/TabStatus";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt, fmtPct2, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import type { MarketBar, MarketOverview, TrendCondition, TrendKind } from "@/lib/types";
import { MarketChart } from "./MarketChart";
import { INDEX_NAME, TREND, signColor } from "./trend";

/** Màu theo xu hướng: chữ, nền mờ, viền. */
const TONE: Record<TrendKind, { text: string; soft: string; ring: string }> = {
  uptrend: { text: "text-pos", soft: "from-pos/15", ring: "border-pos/30" },
  downtrend: { text: "text-neg", soft: "from-neg/15", ring: "border-neg/30" },
  sideways: { text: "text-fg-2", soft: "from-raised", ring: "border-line-strong" },
};

/** Đường giá nhỏ (chỉ để nhìn hình dạng), mũi tên tam giác ở điểm cuối. */
function Spark({ values, tone, className }: { values: number[]; tone: string; className?: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const W = 100;
  const H = 36;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (W - 8), 4 + (1 - (v - lo) / span) * (H - 10)] as const);
  const [lx, ly] = pts.at(-1)!;
  const down = values.at(-1)! < values[0];
  const tri = down ? `${lx + 2},${ly + 1} ${lx + 8},${ly + 1} ${lx + 5},${ly + 6}` : `${lx + 2},${ly - 1} ${lx + 8},${ly - 1} ${lx + 5},${ly - 6}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className={cx("overflow-visible", tone, className)}>
      <polyline points={pts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <polygon points={tri} fill="currentColor" />
    </svg>
  );
}

/** Dải nhà cao tầng lúc hoàng hôn ở nền hàng đầu trang: hình trang trí, vẽ bằng token màu, ẩn ở màn hẹp. */
function Skyline() {
  // [x, rộng, cao] của từng tòa; tòa cao nhất ở giữa có chóp
  const blocks: [number, number, number][] = [
    [0, 26, 40], [24, 18, 62], [40, 30, 48], [68, 22, 84], [88, 28, 58], [114, 16, 96], [128, 34, 70], [160, 20, 110],
    [178, 26, 76], [202, 14, 150], [214, 30, 92], [242, 22, 66], [262, 32, 104], [292, 18, 72], [308, 28, 88], [334, 24, 54],
    [356, 30, 80], [384, 20, 60], [402, 36, 46],
  ];
  // Hai dãy nối nhau cho khung rộng (tòa thứ hai thấp hơn để tòa chóp ở giữa nổi bật)
  const city: [number, number, number][] = [...blocks, ...blocks.map(([x, w, h]): [number, number, number] => [x + 440, w, Math.round(h * 0.7)])];
  return (
    <svg viewBox="0 0 880 170" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[62%] max-wide:hidden">
      <defs>
        <linearGradient id="mk-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" className="[stop-color:var(--color-sunken)]" stopOpacity="0" />
          <stop offset="55%" className="[stop-color:var(--color-ceiling)]" stopOpacity="0.18" />
          <stop offset="85%" className="[stop-color:var(--color-event)]" stopOpacity="0.4" />
          <stop offset="100%" className="[stop-color:var(--color-neg)]" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="mk-fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="25%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id="mk-mask"><rect width="880" height="170" fill="url(#mk-fade)" /></mask>
      </defs>
      <g mask="url(#mk-mask)">
        <rect width="880" height="170" fill="url(#mk-sky)" />
        <g className="fill-bg" opacity="0.92">
          {city.map(([x, w, h]) => <rect key={x} x={x} y={170 - h} width={w} height={h} />)}
          <rect x="207" y="2" width="4" height="20" />
        </g>
        <g className="fill-event" opacity="0.55">
          {city.flatMap(([x, w, h]) =>
            Array.from({ length: Math.floor((h - 10) / 12) }, (_, r) =>
              Array.from({ length: Math.floor((w - 4) / 7) }, (_, c) =>
                (r * 7 + c * 3 + x) % 5 === 0 ? <rect key={`${x}-${r}-${c}`} x={x + 4 + c * 7} y={170 - h + 6 + r * 12} width="2.5" height="3" /> : null,
              ),
            ),
          )}
        </g>
        <rect y="160" width="880" height="10" className="fill-bg" opacity="0.9" />
      </g>
    </svg>
  );
}

function Hero({ d, name }: { d: MarketOverview; name: string }) {
  const { kind, since, sessions, required_bars: required } = d.trend;
  const t = kind ? TREND[kind] : null;
  const tone = kind ? TONE[kind] : TONE.sideways;
  const [f, s] = d.sma_periods.map((p) => `SMA${p}`);
  const last = d.bars.at(-1);
  const recent = d.bars.slice(-30).map((b) => b.c);
  return (
    <section aria-label={`Tóm tắt ${name}`}
      className="relative isolate grid grid-cols-1 gap-3 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-surface to-sunken p-3 sm:gap-4 sm:p-4 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]">
      <Skyline />
      <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface/90 p-4 sm:px-5">
        <h1 className="m-0 flex items-center gap-2 text-base font-semibold text-balance text-fg">
          <TrendingUp aria-hidden="true" className="size-5 text-pos" />
          {name}
        </h1>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-4xl font-bold tabular-nums sm:text-[42px] sm:leading-none">{fmtPrice(d.close)}</span>
          {d.change != null && (
            <span className={cx("font-mono text-base font-semibold whitespace-nowrap tabular-nums", signColor(d.change))}>
              {d.change > 0 ? "▲ +" : d.change < 0 ? "▼ " : ""}{fmtPrice(d.change)} ({fmtPct2(d.change_pct)})
            </span>
          )}
        </div>
        {last && (
          <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
            <span>Phiên {fmtDate(d.as_of)}</span>
            <span>KLGD <span className="font-mono text-fg-2 tabular-nums">{fmtVolume(last.v)}</span></span>
            {last.vma ? (
              <span>
                TB{d.volume_ma_period} <span className="font-mono text-fg-2 tabular-nums">{fmtVolume(last.vma)}</span>
                {" "}<span className="font-mono tabular-nums">(×{fmtRatio(last.v / last.vma)})</span>
              </span>
            ) : null}
          </p>
        )}
      </div>
      <div className={cx("flex min-w-0 flex-col justify-center gap-2 rounded-xl border bg-linear-to-br to-surface/90 p-4 sm:px-5", tone.ring, tone.soft)}>
        {t ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <p className={cx("m-0 flex items-center gap-2 text-lg font-bold", tone.text)}>
                  {kind === "sideways" ? <MoveHorizontal aria-hidden="true" className="size-5" /> : <Flame aria-hidden="true" className="size-5" />}
                  {t.label}
                </p>
                <p className="m-0 text-[13px] text-muted">Từ {fmtDate(since)} · {fmtInt(sessions)} phiên</p>
              </div>
              <Spark values={recent} tone={tone.text} className="h-9 w-24 shrink-0 sm:w-28" />
            </div>
            <p className="m-0 text-sm text-pretty text-fg-2">{t.summary(f, s)}</p>
          </>
        ) : (
          <p className="m-0 text-pretty text-fg-2">Chưa đủ dữ liệu để xác định xu hướng: cần ít nhất {fmtInt(required)} phiên.</p>
        )}
      </div>
    </section>
  );
}

function Tile({ icon, title, shortTitle, value, tone, note, shortNote, values }: {
  icon: ReactNode; title: string; shortTitle: string; value: string; tone: string; note: string; shortNote: string; values: number[];
}) {
  const soft = tone === "text-neg" ? "from-neg/10" : tone === "text-pos" ? "from-pos/10" : tone === "text-event" ? "from-event/10" : "from-raised";
  return (
    <div className={cx("relative isolate flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border border-line bg-linear-to-br to-surface px-3.5 py-3 sm:px-4 sm:py-4", soft)}>
      <span aria-hidden="true" className={cx("grid size-9 shrink-0 place-items-center rounded-lg bg-current/10 max-sm:hidden", tone)}>{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="text-[13px] text-fg-2">
          <span className="sm:hidden">{shortTitle}</span>
          <span className="max-sm:hidden">{title}</span>
        </div>
        <div className={cx("font-mono text-[22px] font-bold tabular-nums sm:text-2xl", tone)}>{value}</div>
        <div className="text-xs text-muted">
          <span className="sm:hidden">{shortNote}</span>
          <span className="max-sm:hidden">{note}</span>
        </div>
      </div>
      <Spark values={values} tone={tone} className="mt-3 h-9 w-20 shrink-0 max-[480px]:hidden sm:w-24" />
    </div>
  );
}

const closes = (bars: MarketBar[], n: number) => bars.slice(-(n + 1)).map((b) => b.c);
const TILE_ICON = [ChartColumn, CalendarDays, CalendarRange];

function Tiles({ d }: { d: MarketOverview }) {
  const dd = d.drawdown;
  return (
    <section aria-label="Lợi suất và mức giảm" className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 wide:grid-cols-4">
      {d.returns.map((r, i) => {
        const Icon = TILE_ICON[i] ?? ChartColumn;
        return (
          <Tile
            key={r.window}
            icon={<Icon className="size-5" />}
            title={`Lợi suất ${r.window} phiên`}
            shortTitle={`${r.window} phiên`}
            value={fmtPct2(r.pct)}
            tone={r.pct == null ? "text-fg" : signColor(r.pct)}
            note={r.pct == null ? "Chưa đủ dữ liệu" : `từ ${fmtPrice(r.from_close)} ngày ${fmtDate(r.from_date)}`}
            shortNote={r.pct == null ? "Chưa đủ dữ liệu" : `từ ${fmtPrice(r.from_close)} · ${fmtDateShort(r.from_date)}`}
            values={r.pct == null ? [] : closes(d.bars, r.window)}
          />
        );
      })}
      <Tile
        icon={<ChartColumnDecreasing className="size-5" />}
        title={`Giảm so với đỉnh ${dd.lookback} phiên`}
        shortTitle={`So với đỉnh ${dd.lookback} phiên`}
        value={fmtPct2(dd.pct)}
        tone="text-event"
        note={`đỉnh ${fmtPrice(dd.peak)} ngày ${fmtDate(dd.peak_date)} · ${fmtInt(dd.sessions_since)} phiên trước`}
        shortNote={`${fmtPrice(dd.peak)} · ${fmtDateShort(dd.peak_date)}`}
        values={closes(d.bars, dd.lookback)}
      />
    </section>
  );
}

function conditionDetail(c: TrendCondition): string {
  if (c.met) return `${fmtPrice(c.value)} ${c.op} ${fmtPrice(c.threshold)}${c.slope_pct != null ? ` (${fmtPct2(c.slope_pct)})` : ""}`;
  const need = `Cần ${c.op} ${fmtPrice(c.threshold)}`;
  if (c.id === "close_fast") return `${need} · còn ${fmtPct2(c.gap_pct)}`;
  if (c.id === "fast_slow") return `${need} · còn ${fmtPrice(c.gap_points)} điểm`;
  return `${need} · đang ${fmtPct2(c.slope_pct)}`;
}

/** Vòng đo số điều kiện đạt; giữa vòng là mũi tên và tên xu hướng. Chỉ để nhìn, số đạt đã ghi ở tiêu đề thẻ. */
function Gauge({ met, total, kind }: { met: number; total: number; kind: TrendKind }) {
  const r = 42;
  const arc = 2 * Math.PI * r * 0.75;   // vòng 270°, hở ở đáy
  const tone = TONE[kind].text;
  const Arrow = kind === "uptrend" ? ArrowUp : ArrowDown;
  return (
    <div aria-hidden="true" className={cx("relative size-32 shrink-0 max-[420px]:hidden", tone)}>
      <svg viewBox="0 0 100 100" className="size-full rotate-[135deg]">
        <circle cx="50" cy="50" r={r} fill="none" className="stroke-line-strong" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${arc} 999`} />
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${total ? (arc * met) / total : 0} 999`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <Arrow className="size-5" strokeWidth={2.6} />
        <span className="text-xs text-fg-2">Xu hướng</span>
        <span className="text-lg leading-tight font-bold">{kind === "uptrend" ? "Tăng" : "Giảm"}</span>
      </div>
    </div>
  );
}

function ConditionsCard({ id, title, items, aside, children }: { id: string; title: string; items: TrendCondition[]; aside?: ReactNode; children?: ReactNode }) {
  const met = items.filter((c) => c.met).length;
  return (
    <section aria-labelledby={id} className="relative isolate flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-surface to-sunken p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="m-0 flex items-center gap-2.5 text-[15px] font-semibold text-balance">
          <ListChecks aria-hidden="true" className="size-5 text-pos" />
          {title}
        </h2>
        <span className={cx("flex flex-none items-center gap-1 text-[13px]", met === items.length ? "text-pos" : "text-muted")}>
          đạt {fmtInt(met)}/{fmtInt(items.length)}
          {met === items.length && <Check aria-hidden="true" className="size-4" />}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-3.5 p-0">
          {items.map((c) => (
            <li key={c.id} className="grid grid-cols-[22px_1fr] gap-3">
              {c.met ? (
                <span aria-hidden="true" className="mt-px grid size-[22px] place-items-center rounded-full bg-pos text-on-pos">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              ) : (
                <span aria-hidden="true" className="mt-px size-[22px] rounded-full border-2 border-line-strong" />
              )}
              <div className="min-w-0">
                <div className="text-sm text-fg">{c.label}<span className="sr-only">{c.met ? " (đạt)" : " (chưa đạt)"}</span></div>
                <div className="font-mono text-[13px] text-muted tabular-nums">{conditionDetail(c)}</div>
              </div>
            </li>
          ))}
        </ul>
        {aside}
      </div>
      {children}
    </section>
  );
}

const NOTE = "Đây là quy tắc đặt nhãn, chưa phải tín hiệu mua hoặc bán đã kiểm định. Các mức SMA thay đổi theo từng phiên.";

function Conditions({ d }: { d: MarketOverview }) {
  const c = d.conditions;
  const kind = d.trend.kind;
  if (!c || !kind) return null;
  if (kind === "sideways") {
    return (
      <>
        <ConditionsCard id="cond-up" title="Điều kiện xu hướng tăng" items={c.up} />
        <ConditionsCard id="cond-down" title="Điều kiện xu hướng giảm" items={c.down}>
          <p className="m-0 border-t border-line pt-3 text-xs text-pretty text-faint">{NOTE}</p>
        </ConditionsCard>
      </>
    );
  }
  const up = kind === "uptrend";
  const now = up ? c.up : c.down;
  return (
    <>
      <ConditionsCard id="cond-now" title={up ? "Vì sao là xu hướng tăng" : "Vì sao là xu hướng giảm"} items={now}
        aside={<Gauge met={now.filter((x) => x.met).length} total={now.length} kind={kind} />} />
      <ConditionsCard id="cond-reverse" title={up ? "Điều kiện đảo chiều giảm" : "Điều kiện đảo chiều tăng"} items={up ? c.down : c.up}>
        <div className="flex flex-col gap-2 rounded-xl border border-event/30 bg-event-soft/60 p-3.5">
          <p className="m-0 flex gap-2 text-sm text-pretty text-fg-2">
            <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-event" />
            <span>
              <span className="font-semibold text-event">Mốc gần nhất:</span> đóng cửa {up ? "dưới" : "trên"}{" "}
              <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(d.trend.sma_fast)}</span> thì hết xu hướng {up ? "tăng" : "giảm"}, chuyển sang đi ngang.
            </span>
          </p>
          <p className="m-0 text-xs text-pretty text-faint">{NOTE}</p>
        </div>
      </ConditionsCard>
    </>
  );
}

/** Trang thị trường: hàng đầu (chỉ số, xu hướng, nền thành phố), bốn thẻ số, biểu đồ ≈2/3 | điều kiện xu hướng. Một cột khi ≤ 1080px. */
export function MarketView({ data: d }: { data: MarketOverview }) {
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  return (
    <>
      <TabStatus kind="ok" text={`Dữ liệu đến ${fmtDate(d.as_of)}`} />
      <Banner notices={d.notices} warnings={[]} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Hero d={d} name={name} />
        <Tiles d={d} />
        <div className="grid grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <MarketChart data={d} />
          <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
            <Conditions d={d} />
          </div>
        </div>
      </main>
    </>
  );
}
